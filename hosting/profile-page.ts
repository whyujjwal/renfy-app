/**
 * The public profile page (`/@name`) the gateway serves to anyone, without
 * sign-in. It is the only part of Renfy a stranger can reach, so it is
 * deliberately small: it reads one file the member's app wrote
 * (`profile/public.json`), checks every field as if an attacker wrote it, and
 * returns plain HTML with no script at all.
 *
 * Node built-ins only, and nothing is imported from `src/`: the shape of the
 * file is re-declared here.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { esc } from "./pages.ts";

export type TopicLabel = "solid" | "fading" | "building" | "just-started";

export interface PublicTopic {
	name: string;
	strength: number;
	marker: number | null;
	label: TopicLabel;
	fadesOn: string | null;
	track: number;
	/** The track's title, when the writer includes it. */
	trackName?: string;
	sections: number;
}
export interface PublicTrack {
	title: string;
	done: number;
	total: number;
	line: string;
	lastActiveOn: string | null;
}
export interface PublicTakeaway {
	text: string;
	section: string;
	on: string | null;
}
/** What is left of the file after checking: every field is the right type and size. */
export interface PublicProfileData {
	version: 1;
	builtOn: string;
	name: string;
	bio: string;
	since: string | null;
	hoursPerWeek: number | null;
	topics?: PublicTopic[];
	moreTopics?: number;
	calibration?: string;
	tracks?: PublicTrack[];
	map?: boolean;
	takeaways?: PublicTakeaway[];
	days?: { day: string; level: 1 | 2 }[];
}

/** A file over this many bytes is no profile. */
export const MAX_PROFILE_BYTES = 200 * 1024;
const MAX_TOPICS = 12;
const MAX_TRACKS = 50;
const MAX_TAKEAWAYS = 10;
const MAX_DAYS = 400;
const LABELS: readonly string[] = ["solid", "fading", "building", "just-started"];

// ---- checking the file ---------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day written YYYY-MM-DD, else null. */
function day(v: unknown): string | null {
	if (typeof v !== "string" || !DAY.test(v)) return null;
	const d = new Date(`${v}T00:00:00Z`);
	return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}
/** Text with control characters dropped and a length cap; non-strings become "". */
function text(v: unknown, max: number): string {
	if (typeof v !== "string") return "";
	// Control, bidi and zero-width characters are dropped. Caps count code points, like the writer's.
	const clean = v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\xad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, "");
	return clean.length > max ? Array.from(clean).slice(0, max).join("") : clean;
}
const unit = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const count = (v: unknown, max: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

/** Checks parsed JSON; null when it is not a version 1 profile. Never throws. */
export function checkPublicProfile(raw: unknown): PublicProfileData | null {
	if (!isObject(raw) || raw.version !== 1) return null;
	const builtOn = day(raw.builtOn);
	if (!builtOn) return null;
	const out: PublicProfileData = {
		version: 1,
		builtOn,
		name: text(raw.name, 80).trim(),
		bio: text(raw.bio, 600).trim(),
		since: typeof raw.since === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.since) ? raw.since : null,
		hoursPerWeek: typeof raw.hoursPerWeek === "number" && Number.isFinite(raw.hoursPerWeek) && raw.hoursPerWeek >= 0 ? Math.min(168, raw.hoursPerWeek) : null,
	};

	if (Array.isArray(raw.topics)) {
		const topics: PublicTopic[] = [];
		for (const t of raw.topics.slice(0, MAX_TOPICS)) {
			if (!isObject(t) || typeof t.label !== "string" || !LABELS.includes(t.label)) continue;
			const name = text(t.name, 200).trim();
			const strength = unit(t.strength);
			const trackName = text(t.trackName, 200).trim();
			if (!name || strength === null) continue;
			topics.push({ name, strength, marker: unit(t.marker), label: t.label as TopicLabel, fadesOn: day(t.fadesOn), track: count(t.track, 50), sections: count(t.sections, 10000), ...(trackName ? { trackName } : {}) });
		}
		out.topics = topics;
		const more = count(raw.moreTopics, 100000);
		if (more > 0) out.moreTopics = more;
		if (raw.map === true && topics.length > 0) out.map = true;
	}
	if (typeof raw.calibration === "string") {
		const c = text(raw.calibration, 200).trim();
		if (c) out.calibration = c;
	}
	if (Array.isArray(raw.tracks)) {
		const tracks: PublicTrack[] = [];
		for (const t of raw.tracks.slice(0, MAX_TRACKS)) {
			if (!isObject(t)) continue;
			const title = text(t.title, 200).trim();
			if (!title) continue;
			const total = count(t.total, 100000);
			tracks.push({ title, total, done: Math.min(total, count(t.done, 100000)), line: text(t.line, 200).trim(), lastActiveOn: day(t.lastActiveOn) });
		}
		out.tracks = tracks;
	}
	if (Array.isArray(raw.takeaways)) {
		const list: PublicTakeaway[] = [];
		for (const t of raw.takeaways.slice(0, MAX_TAKEAWAYS)) {
			if (!isObject(t)) continue;
			const body = text(t.text, 500).trim();
			if (body) list.push({ text: body, section: text(t.section, 200).trim(), on: day(t.on) });
		}
		if (list.length > 0) out.takeaways = list;
	}
	if (Array.isArray(raw.days)) {
		const seen = new Map<string, 1 | 2>();
		for (const d of raw.days.slice(0, MAX_DAYS)) {
			if (!isObject(d)) continue;
			const dd = day(d.day);
			if ((d.level === 1 || d.level === 2) && dd) seen.set(dd, d.level);
		}
		out.days = [...seen].map(([dy, level]) => ({ day: dy, level }));
	}
	return out;
}

/**
 * Reads and checks one member's public.json. Null for anything but a small,
 * regular, well-formed version 1 file. A symbolic link is never followed, and
 * when `root` is given the file must really live inside it. Never throws.
 */
export function readPublicProfile(file: string, root?: string): PublicProfileData | null {
	let fd: number | undefined;
	try {
		if (fs.lstatSync(file).isSymbolicLink()) return null;
		if (root !== undefined) {
			const real = fs.realpathSync(file);
			const inside = fs.realpathSync(root);
			if (real !== inside && !real.startsWith(inside + path.sep)) return null;
		}
		fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
		const stat = fs.fstatSync(fd);
		if (!stat.isFile() || stat.size > MAX_PROFILE_BYTES) return null;
		// The folders could have been swapped between the checks above and the open: look again.
		const now = fs.lstatSync(file);
		if (now.isSymbolicLink() || now.dev !== stat.dev || now.ino !== stat.ino) return null;
		if (root !== undefined) {
			const real = fs.realpathSync(file);
			const inside = fs.realpathSync(root);
			if (real !== inside && !real.startsWith(inside + path.sep)) return null;
		}
		const buf = Buffer.alloc(MAX_PROFILE_BYTES + 1);
		let n = 0;
		for (;;) {
			const got = fs.readSync(fd, buf, n, buf.length - n, null);
			if (got === 0) break;
			n += got;
			if (n > MAX_PROFILE_BYTES) return null;
		}
		return checkPublicProfile(JSON.parse(buf.subarray(0, n).toString("utf8")));
	} catch {
		return null;
	} finally {
		if (fd !== undefined) {
			try {
				fs.closeSync(fd);
			} catch {
				// nothing to do
			}
		}
	}
}

// ---- dates ---------------------------------------------------------------------

/** The calendar day it is now in an IANA time zone; UTC when the zone is missing or unknown. */
export function dayIn(timeZone: string | undefined, now: Date = new Date()): string {
	try {
		const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
		const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
		return day(`${get("year")}-${get("month")}-${get("day")}`) ?? now.toISOString().slice(0, 10);
	} catch {
		return now.toISOString().slice(0, 10);
	}
}
function addDays(d: string, n: number): string {
	const t = new Date(`${d}T00:00:00Z`);
	t.setUTCDate(t.getUTCDate() + n);
	return t.toISOString().slice(0, 10);
}
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The label as of today: "fading" once the fade day has come, unless the topic has just started. */
export function labelOn(t: Pick<PublicTopic, "label" | "fadesOn">, today: string): TopicLabel {
	if (t.label !== "just-started" && t.fadesOn !== null && today >= t.fadesOn) return "fading";
	return t.label;
}
const LABEL_TEXT: Record<TopicLabel, string> = { solid: "Solid", building: "Building", fading: "Fading", "just-started": "Just started" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function hoursLine(hours: number): string {
	if (hours < 1) return "Under an hour a week.";
	const n = Math.round(hours);
	return `About ${n} ${n === 1 ? "hour" : "hours"} a week.`;
}

// ---- the page ------------------------------------------------------------------

const CSS = `
:root{--page:#fbfbf9;--card:#fff;--ink:#15161b;--muted:#5b5e6a;--line:#e7e5de;--blue:#2f5bff;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#131419;--card:#1a1c23;--ink:#f1f1f4;--muted:#a4a8b6;--line:#272a33;--blue:#4268f5}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;overflow-wrap:anywhere}
main{width:100%;max-width:42rem;margin:0 auto;padding:28px 16px 40px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px 18px;margin:0 0 14px}
h1{margin:0 0 6px;font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.02em}
h2{margin:0 0 12px;font-size:18px;line-height:1.3;font-weight:700}
p{margin:0 0 8px}
.muted{color:var(--muted)}
.small{font-size:14px}
ul{list-style:none;margin:0;padding:0}
.topic{padding:10px 0;border-top:1px solid var(--line)}
.topic:first-child{border-top:0;padding-top:0}
.row{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.bar{position:relative;height:8px;margin:8px 0 0;border-radius:4px;background:var(--line)}
.fill{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--blue)}
.tick{position:absolute;top:-3px;width:2px;height:14px;margin-left:-1px;border-radius:1px;background:var(--ink)}
.take{padding:10px 0;border-top:1px solid var(--line)}
.take:first-child{border-top:0;padding-top:0}
.map{display:flex;flex-wrap:wrap;gap:8px}
.grp{display:flex;flex-wrap:wrap;gap:6px;padding:8px;border:1px solid var(--line);border-radius:12px;max-width:100%}
.chip{display:inline-flex;align-items:center;gap:6px;max-width:100%;font-size:14px}
.dot{flex:none;width:10px;height:10px;border-radius:50%;background:var(--blue)}
.head{display:flex;gap:14px;align-items:flex-start}
.initial{flex:none;width:48px;height:48px;border-radius:50%;background:var(--blue);color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700}
.trk{margin:0 0 12px}
.trk:last-child{margin:0}
.trk p{margin:0 0 6px;font-size:14px}
.dots{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.d{display:block;flex:none;border-radius:50%;background:var(--blue)}
.d.s1{width:10px;height:10px}.d.s2{width:16px;height:16px}.d.s3{width:24px;height:24px}
.d.building{background:var(--blue);opacity:.5}
.d.fading{background:#b45309}
.d.just-started{background:var(--muted);opacity:.6}
@media (prefers-color-scheme:dark){.d.fading{background:#f59e0b}}
.cal{display:grid;grid-template-columns:repeat(26,minmax(0,1fr));grid-auto-flow:column;grid-template-rows:repeat(7,auto);gap:2px;margin-top:10px}
.cal i{display:block;aspect-ratio:1;border-radius:2px;background:var(--line)}
.cal i.l1{background:var(--blue);opacity:.45}
.cal i.l2{background:var(--blue)}
.cal i.x{background:transparent}
footer{margin:22px 0 0;text-align:center;font-size:14px;color:var(--muted)}
a{color:var(--blue);text-decoration:underline;text-underline-offset:2px}
a:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
`;

const shell = (title: string, body: string): string =>
	`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${body}<footer>Made with <a href="/">Renfy</a></footer></main></body></html>`;

/** Shown for every case where there is nothing to show: one body, so nobody can tell the cases apart. */
export function noProfilePage(): string {
	return shell("No profile here", `<div class="card"><h1>No profile here</h1><p class="muted">There is no public profile at this address.</p></div>`);
}
/** Plain page for too many requests. */
export function tooManyPage(): string {
	return shell("Too many requests", `<div class="card"><h1>Too many requests</h1><p class="muted">Please wait a minute and try again.</p></div>`);
}

const pct = (n: number): string => (Math.round(Math.min(1, Math.max(0, n)) * 1000) / 10).toFixed(1);

function topicsBlock(p: PublicProfileData, today: string): string {
	const topics = p.topics;
	if (!topics || topics.length === 0) return "";
	const rows = topics
		.map((t) => {
			const tick = t.marker === null ? "" : `<span class="tick" style="left:${pct(t.marker)}%" title="How sure I felt"></span>`;
			return `<li class="topic"><div class="row"><span>${esc(t.name)}</span><span class="muted small">${LABEL_TEXT[labelOn(t, today)]}</span></div><div class="bar"><span class="fill" style="width:${pct(t.strength)}%"></span>${tick}</div></li>`;
		})
		.join("");
	const more = p.moreTopics ? `<p class="muted small">and ${p.moreTopics} more</p>` : "";
	const hint = topics.some((t) => t.marker !== null) ? `<p class="muted small">The thin dark tick is how sure I felt.</p>` : "";
	const calibration = p.calibration ? `<p>${esc(p.calibration)}</p>` : "";
	return `<section class="card"><h2>What I know, and how well it has stuck</h2><ul>${rows}</ul>${more}${hint}${calibration}</section>`;
}

function mapBlock(p: PublicProfileData, today: string): string {
	if (!p.map || !p.topics || p.topics.length === 0) return "";
	const groups = new Map<number, PublicTopic[]>();
	for (const t of p.topics) groups.set(t.track, [...(groups.get(t.track) ?? []), t]);
	const rows = [...groups.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([, list]) => {
			const name = list.find((t) => t.trackName)?.trackName;
			const dots = list
				.map((t) => {
					const label = labelOn(t, today);
					const size = t.sections >= 6 ? "s3" : t.sections >= 3 ? "s2" : "s1";
					const tip = esc(`${t.name}: ${LABEL_TEXT[label]}`);
					return `<span class="d ${size} ${label}" role="img" title="${tip}" aria-label="${tip}"></span>`;
				})
				.join("");
			return `<div class="trk">${name ? `<p>${esc(name)}</p>` : ""}<div class="dots">${dots}</div></div>`;
		})
		.join("");
	return `<section class="card"><h2>My map</h2>${rows}</section>`;
}

function tracksBlock(p: PublicProfileData, today: string): string {
	const from = addDays(today, -30);
	const live = (p.tracks ?? []).filter((t) => t.lastActiveOn !== null && t.lastActiveOn >= from && t.lastActiveOn <= today);
	if (live.length === 0) return "";
	const items = live
		.map((t) => {
			const share = t.total > 0 ? t.done / t.total : 0;
			const line = t.line ? `<p class="muted small">${esc(t.line)}</p>` : "";
			return `<li class="topic"><div class="row"><span>${esc(t.title)}</span><span class="muted small">${t.done} of ${t.total}</span></div><div class="bar"><span class="fill" style="width:${pct(share)}%"></span></div>${line}</li>`;
		})
		.join("");
	return `<section class="card"><h2>In the gym right now</h2><ul>${items}</ul></section>`;
}

/** "today", "yesterday", "3 days ago", "2 weeks ago", "4 months ago". */
export function relativeDay(on: string, today: string): string {
	const n = daysBetween(on, today);
	if (n <= 0) return "today";
	if (n === 1) return "yesterday";
	if (n < 14) return `${n} days ago`;
	if (n < 60) return `${Math.floor(n / 7)} weeks ago`;
	if (n < 365) return `${Math.floor(n / 30)} months ago`;
	const y = Math.floor(n / 365);
	return y === 1 ? "a year ago" : `${y} years ago`;
}

function takeawaysBlock(p: PublicProfileData, today: string): string {
	if (!p.takeaways || p.takeaways.length === 0) return "";
	const items = p.takeaways
		.map((t) => {
			const meta = [t.section, t.on ? relativeDay(t.on, today) : ""].filter(Boolean).map(esc).join(" · ");
			return `<li class="take"><p>${esc(t.text)}</p>${meta ? `<p class="muted small">${meta}</p>` : ""}</li>`;
		})
		.join("");
	return `<section class="card"><h2>In my own words</h2><ul>${items}</ul></section>`;
}

function showedUp(days: { day: string }[], today: string): string {
	const from = addDays(today, -20);
	return `Showed up ${new Set(days.filter((d) => d.day >= from && d.day <= today).map((d) => d.day)).size} of the last 21 days.`;
}

function calendarBlock(p: PublicProfileData, today: string): string {
	if (!p.days) return "";
	const levels = new Map(p.days.map((d) => [d.day, d.level]));
	// Weeks run Monday to Sunday; 26 of them, the last one holding today.
	const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
	const first = addDays(today, -(dow + 25 * 7));
	const cells: string[] = [];
	for (let i = 0; i < 26 * 7; i++) {
		const d = addDays(first, i);
		cells.push(d > today ? `<i class="x"></i>` : `<i class="l${levels.get(d) ?? 0}"></i>`);
	}
	return `<section class="card"><h2>Showing up</h2><div class="cal" role="img" aria-label="Calendar of the last 26 weeks">${cells.join("")}</div></section>`;
}

/** The whole page. `p` should come from `readPublicProfile`; `today` is the member's own day; `handle` is already checked. */
export function profilePage(p: PublicProfileData, today: string, handle: string): string {
	const name = p.name || handle;
	let since = "";
	if (p.since) {
		const [y, m] = p.since.split("-");
		since = `Training here since ${MONTHS[Number(m) - 1]} ${y}.`;
	}
	// A page that has not been refreshed in four weeks says nothing about hours.
	const age = daysBetween(p.builtOn, today);
	const hours = p.hoursPerWeek !== null && age <= 28 ? hoursLine(p.hoursPerWeek) : "";
	const showed = p.days ? showedUp(p.days, today) : "";
	const words = [showed, hours].filter(Boolean).join(" ");
	const bio = p.bio ? `<p>${esc(p.bio)}</p>` : "";
	const initial = esc(Array.from(name)[0]?.toUpperCase() ?? "R");
	const head = `<section class="card head"><span class="initial" aria-hidden="true">${initial}</span><div><h1>${esc(name)}</h1><p class="muted small">@${esc(handle)}</p>${bio}${since ? `<p class="muted">${esc(since)}</p>` : ""}${words ? `<p class="muted">${esc(words)}</p>` : ""}</div></section>`;
	return shell(`${name} on Renfy`, head + topicsBlock(p, today) + mapBlock(p, today) + tracksBlock(p, today) + takeawaysBlock(p, today) + calendarBlock(p, today));
}
