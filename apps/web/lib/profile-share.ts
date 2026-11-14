import type { PublicNumbers, PublicProfile, ShelfBook } from "@renfy/core/profile";
import { clip, count, daysGrid, num } from "@/components/profile/model";

/** Text made safe to sit inside an XML text node or attribute: no markup, no characters XML forbids. */
export function xml(text: string): string {
	return text
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/** Text on one line: runs of white space (new lines included) become one space. */
export const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The first word of a name, "" for no name. */
export const firstName = (name: string): string => oneLine(name).split(" ")[0] ?? "";

/** The name to show for a profile: theirs, or their handle. */
export const shownName = (p: PublicProfile, handle?: string | null): string => oneLine(p.name) || handle || "A learner";

/** Up to three figures above zero, in the order a stranger cares: ideas, hours, problems, then sessions. */
export function shareFigures(n: PublicNumbers | undefined): { value: number; label: string }[] {
	if (!n) return [];
	const word = (v: number, one: string, many: string) => (v === 1 ? one : many);
	return [
		{ value: n.ideas, label: word(n.ideas, "idea", "ideas") },
		{ value: n.hours, label: word(n.hours, "hour this year", "hours this year") },
		{ value: n.problems, label: word(n.problems, "problem solved", "problems solved") },
		{ value: n.sessions, label: word(n.sessions, "session", "sessions") },
	]
		.filter((f) => Number.isFinite(f.value) && f.value > 0)
		.slice(0, 3);
}

/** "Learning <track>", else the bio, else "Learning on Renfy". */
export function learningLine(p: PublicProfile): string {
	if (p.now?.title) return `Learning ${oneLine(p.now.title)}`;
	return oneLine(p.bio) || "Learning on Renfy";
}

/** One sentence for a link preview, from the same facts as the picture. */
export function shareDescription(p: PublicProfile, handle?: string | null): string {
	const name = shownName(p, handle);
	const facts = shareFigures(p.numbers).map((f) => `${num(f.value)} ${f.label.replace(" this year", "")}`);
	const so = facts.length > 0 ? `, with ${facts.length > 1 ? `${facts.slice(0, -1).join(", ")} and ${facts.at(-1)}` : facts[0]} so far` : "";
	const bio = oneLine(p.bio);
	if (p.now?.title) return clip(`${name} is learning ${oneLine(p.now.title)} on Renfy${so}.`, 200);
	if (bio) return clip(`${name} is learning on Renfy: ${bio.replace(/[.!?]+$/, "")}.`, 200);
	return clip(`${name} is learning on Renfy${so}.`, 200);
}

// ------------------------------------------------------------------ the badge

export type BadgeTheme = "light" | "dark";

const PALETTE = {
	light: { bg: "#ffffff", line: "#dbe9f0", ink: "#062c40", muted: "#547080", mark: "#0593c6", tiles: ["#eaf3f7", "#bfe6f5", "#6cc4e6", "#0593c6", "#04618a"] },
	dark: { bg: "#04161e", line: "#12384a", ink: "#e8f6fb", muted: "#8fb3c4", mark: "#2aaee0", tiles: ["#0b2a38", "#0d3a4d", "#14698c", "#2aaee0", "#8fd3ee"] },
} as const;

const STACK = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const MARK = '<rect x="22.5" y="29" width="19" height="52" rx="9.5"/><circle cx="62.5" cy="34" r="15"/>';

/** The badge's facts: "7 of 22 · 37 ideas · 2 hours", with a zero left out. */
export function badgeFacts(p: PublicProfile): string {
	const n = p.numbers;
	const parts = [
		p.now && p.now.total > 0 ? `${num(p.now.done)} of ${num(p.now.total)}` : "",
		n && n.ideas > 0 ? count(n.ideas, "idea") : "",
		n && n.hours > 0 ? count(n.hours, "hour") : "",
	];
	return parts.filter(Boolean).join(" · ");
}

const frame = (theme: BadgeTheme, inner: string, label: string): string => {
	const c = PALETTE[theme];
	return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120" role="img" aria-label="${xml(label)}"><title>${xml(label)}</title><rect x="0.5" y="0.5" width="479" height="119" rx="10" fill="${c.bg}" stroke="${c.line}"/>${inner}</svg>`;
};

/** The badge for a README or a personal site: 480 by 120, one file, no fonts or pictures fetched. */
export function badgeSvg(p: PublicProfile, theme: BadgeTheme = "light", handle?: string | null): string {
	const c = PALETTE[theme];
	const title = clip(oneLine(p.now?.title || p.name || handle || ""), 26);
	const facts = clip(badgeFacts(p), 34);
	const grid = daysGrid(p.days, p.builtOn);
	const weeks = p.days && p.days.length > 0 ? grid.weeks.slice(-20) : [];
	const pitch = 10;
	const gridW = weeks.length * pitch - 2;
	const left = 480 - 22 - gridW;
	const tiles = weeks
		.map((w, wi) =>
			w.cells
				.map((cell, ci) => (cell.day === null ? "" : `<rect x="${left + wi * pitch}" y="${26 + ci * pitch}" width="8" height="8" rx="2" fill="${c.tiles[cell.level]}"/>`))
				.join(""),
		)
		.join("");
	// The text keeps to its own column even when a font runs wide.
	const room = weeks.length > 0 ? left - 16 - 22 : 436;
	const text =
		`<defs><clipPath id="t"><rect x="22" y="0" width="${room}" height="120"/></clipPath></defs>` +
		`<g clip-path="url(#t)">` +
		`<g transform="translate(22 17) scale(0.17)" fill="${c.mark}">${MARK}</g>` +
		`<text x="44" y="30" font-family="${STACK}" font-size="12" fill="${c.muted}">Learning on Renfy</text>` +
		`<text x="22" y="66" font-family="${STACK}" font-size="19" font-weight="600" fill="${c.ink}">${xml(title)}</text>` +
		(facts ? `<text x="22" y="90" font-family="${MONO}" font-size="12" fill="${c.muted}">${xml(facts)}</text>` : "") +
		`</g>`;
	return frame(theme, text + tiles, `${clip(oneLine(p.name) || "A learner", 40)} is learning on Renfy`);
}

/** What a private or unknown profile gets: nothing about anyone. */
export function neutralBadgeSvg(theme: BadgeTheme = "light"): string {
	const c = PALETTE[theme];
	const inner =
		`<g transform="translate(22 47) scale(0.26)" fill="${c.mark}">${MARK}</g>` +
		`<text x="56" y="67" font-family="${STACK}" font-size="17" font-weight="600" fill="${c.ink}">Learning on Renfy</text>`;
	return frame(theme, inner, "Learning on Renfy");
}

// ------------------------------------------------------------------ a finished track

/** The shelf book a finished-track page is about: finished, with a public page of its own at that slug. */
export function finishedBook(p: PublicProfile, slug: string): (ShelfBook & { slug: string; finishedOn: string }) | null {
	const b = (p.shelf ?? []).find((x) => x.slug === slug && x.finishedOn);
	return b && b.slug && b.finishedOn ? (b as ShelfBook & { slug: string; finishedOn: string }) : null;
}

/** LinkedIn's "add a licence or certification" form, filled in; every value is encoded. */
export function linkedInUrl(p: { title: string; finishedOn: string; certUrl: string }): string {
	const [year, month] = p.finishedOn.split("-");
	const q = [
		["startTask", "CERTIFICATION_NAME"],
		["name", p.title],
		["organizationName", "Renfy"],
		["issueYear", String(Number(year))],
		["issueMonth", String(Number(month))],
		["certUrl", p.certUrl],
	];
	return `https://www.linkedin.com/profile/add?${q.map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&")}`;
}

/** The Markdown line for a README: the badge as a picture that links to the page. */
export function badgeMarkdown(name: string, pageUrl: string): string {
	const alt = oneLine(name).replace(/[\\[\]]/g, (c) => `\\${c}`);
	return `[![${alt} on Renfy](${pageUrl}/badge.svg)](${pageUrl})`;
}
