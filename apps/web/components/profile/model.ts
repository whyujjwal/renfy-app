import { TOPIC_LABELS, labelOn, type ProfileView, type PublicProfile, type TopicLabel } from "@renfy/core/profile";

export { TOPIC_LABELS, labelOn };
export type { TopicLabel };

/** What the profile sections draw. The public page and the private view both fit it. */
export type ProfileData = PublicProfile;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-11" -> "Training here since November 2026." */
export function sinceLine(since: string | null): string {
	if (!since) return "";
	const [y, m] = since.split("-");
	const name = MONTHS[Number(m) - 1];
	return name && y ? `Training here since ${name} ${y}.` : "";
}

export function hoursLine(hours: number): string {
	if (hours < 1) return "Under an hour a week.";
	const n = Math.round(hours);
	return `About ${n} ${n === 1 ? "hour" : "hours"} a week.`;
}

function addDays(day: string, n: number): string {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "Showed up 12 of the last 21 days." */
export function showedUpLine(days: readonly { day: string }[], today: string): string {
	const from = addDays(today, -20);
	const n = new Set(days.filter((d) => d.day >= from && d.day <= today).map((d) => d.day)).size;
	return `Showed up ${n} of the last 21 days.`;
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

/** The sentence under the name: showing up, then hours (hours only while the numbers are fresh). */
export function headline(p: ProfileData, today: string): string {
	const age = daysBetween(p.builtOn, today);
	const hours = p.hoursPerWeek !== null && age <= 28 ? hoursLine(p.hoursPerWeek) : "";
	const showed = p.days ? showedUpLine(p.days, today) : "";
	return [showed, hours].filter(Boolean).join(" ");
}

/** Dot size for the map by how many sections a topic holds. */
export function dotSize(sections: number): "s1" | "s2" | "s3" {
	return sections >= 6 ? "s3" : sections >= 3 ? "s2" : "s1";
}

/** The 26 weeks (Monday first) ending with the week that holds today; days after today are blank. */
export function calendarCells(days: readonly { day: string; level: number }[], today: string): Array<{ day: string; level: 0 | 1 | 2 | null }> {
	const levels = new Map(days.map((d) => [d.day, d.level]));
	const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
	const first = addDays(today, -(dow + 25 * 7));
	const cells: Array<{ day: string; level: 0 | 1 | 2 | null }> = [];
	for (let i = 0; i < 26 * 7; i++) {
		const day = addDays(first, i);
		if (day > today) {
			cells.push({ day, level: null });
			continue;
		}
		const l = levels.get(day) ?? 0;
		cells.push({ day, level: l >= 2 ? 2 : l === 1 ? 1 : 0 });
	}
	return cells;
}

/** The learner's own full view, shaped like the public one (nothing hidden, no limits on topics). */
export function dataFromView(view: ProfileView, name: string, bio: string): ProfileData {
	const order: string[] = [];
	for (const t of view.topics) if (!order.includes(t.trackId)) order.push(t.trackId);
	const titleOf = new Map(view.tracks.map((t) => [t.id, t.title]));
	return {
		version: 1,
		builtOn: view.builtOn,
		name,
		bio,
		since: view.since,
		hoursPerWeek: Number.isFinite(view.hoursPerWeek) ? view.hoursPerWeek : null,
		topics: view.topics.map((t) => ({
			name: t.name,
			strength: t.strength,
			marker: t.marker,
			label: t.label,
			fadesOn: t.fadesOn,
			track: order.indexOf(t.trackId),
			trackName: titleOf.get(t.trackId),
			sections: t.sections,
		})),
		...(view.calibration ? { calibration: view.calibration.sentence } : {}),
		tracks: view.tracks.map((t) => ({ title: t.title, done: t.done, total: t.total, line: t.line, lastActiveOn: t.lastActiveOn })),
		map: view.topics.length > 0,
		takeaways: view.takeaways.slice(0, 10).map((t) => ({ text: t.text, section: t.section, on: t.on })),
		days: view.days.filter((d): d is { day: string; level: 1 | 2 } => d.level > 0),
	};
}

/** True when the page has nothing to draw yet. */
export function isEmptyProfile(p: ProfileData): boolean {
	return (p.topics?.length ?? 0) === 0 && (p.tracks?.length ?? 0) === 0 && (p.takeaways?.length ?? 0) === 0 && (p.days?.length ?? 0) === 0;
}

/** Only live in the last 30 days are shown as "right now". */
export function activeTracks(p: ProfileData, today: string): NonNullable<ProfileData["tracks"]> {
	const from = addDays(today, -30);
	return (p.tracks ?? []).filter((t) => t.lastActiveOn !== null && t.lastActiveOn >= from && t.lastActiveOn <= today);
}

/** A handle is 3 to 30 letters, digits or dashes, not starting or ending with a dash. */
export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
export function cleanHandle(raw: string): string {
	return raw.trim().replace(/^@/, "").toLowerCase();
}
export function handleProblem(raw: string): string | null {
	const h = cleanHandle(raw);
	if (h === "") return null;
	return HANDLE_PATTERN.test(h) ? null : "Use 3 to 30 letters, numbers or dashes. It cannot start or end with a dash.";
}
