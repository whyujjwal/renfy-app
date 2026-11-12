/**
 * "Search or jump to": everything a learner can open from one box. Pages, things to start, active tracks
 * and sessions. Pure: the tracks and sessions in, a flat index and a ranked search out.
 * Ported from the old Renfy app's `src/core/quick-search.ts`.
 */
import type { ChatSummary } from "./contract.ts";
import { fuzzyScore } from "./fuzzy.ts";

export type QuickGroup = "go" | "do" | "track" | "session";

export interface QuickItem {
	id: string;
	group: QuickGroup;
	title: string;
	/** One quiet line beside the title. */
	hint: string;
	href: string;
	/** Set for things to start that open a dialog on the page instead of a page of their own. */
	action?: "new-session";
	/** Sessions only: a practice session rather than a lesson. */
	practice?: boolean;
}

export interface QuickTrack {
	id: string;
	title: string;
	done: number;
	total: number;
	unit: "section" | "problem";
	archived: boolean;
}

export type QuickSession = Pick<ChatSummary, "id" | "title" | "agent" | "updatedAt">;

const PAGES: Array<[string, string, string]> = [
	["Today", "/today", "Your workout for today"],
	["Tracks", "/tracks", "Everything you are learning"],
	["Progress", "/progress", "Your week, calendar and pace"],
	["Week in review", "/week", "What you did this week"],
	["Notebook", "/notebook", "Every takeaway you wrote"],
	["Recall", "/recall", "A few minutes with your takeaways"],
	["Profile", "/profile", "What you know and how well it has stuck"],
	["Settings", "/settings", "Your account and how Renfy works"],
	["Dictation settings", "/settings/dictation", "Your speech key and language"],
	["Keyboard settings", "/settings/keyboard", "See and change the shortcuts"],
	["Tutor settings", "/settings/tutor", "See and change the tutor's instructions"],
	["Appearance settings", "/settings/appearance", "Theme, colors, reading font and size"],
];

const ACTIONS: Array<[string, string, string, QuickItem["action"]?]> = [
	["New session", "/today", "Ask the tutor to teach you something, or set you problems", "new-session"],
	["Add a track", "/tracks/new", "Have a track designed for you"],
	["Import a list", "/tracks/import", "Turn a list of problems or topics into a track"],
];

export function buildQuickIndex(input: { tracks: readonly QuickTrack[]; sessions: readonly QuickSession[] }): QuickItem[] {
	const items: QuickItem[] = [];
	for (const [title, href, hint] of PAGES) items.push({ id: `go:${href}`, group: "go", title, hint, href });
	for (const [title, href, hint, action] of ACTIONS) items.push({ id: `do:${action ?? href}`, group: "do", title, hint, href, ...(action ? { action } : {}) });
	for (const t of input.tracks) {
		if (t.archived) continue;
		items.push({ id: `track:${t.id}`, group: "track", title: t.title, hint: `${t.done} of ${t.total} ${t.unit === "problem" ? "problems" : "sections"}`, href: `/tracks/${encodeURIComponent(t.id)}` });
	}
	for (const s of [...input.sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
		const practice = s.agent === "practitioner";
		items.push({ id: `session:${s.id}`, group: "session", title: s.title, hint: practice ? "Practice session" : "Lesson", href: `/chat/${s.id}`, ...(practice ? { practice } : {}) });
	}
	return items;
}

const CAP: Record<QuickGroup, number> = { go: 6, do: 4, track: 6, session: 8 };
const RANK: Record<QuickGroup, number> = { go: 0, do: 1, track: 2, session: 3 };

/**
 * What to show for a query. Nothing typed: the pages, the things to start, the tracks and the six newest
 * sessions. Something typed: the best matches from every group, a few per group.
 */
export function searchQuick(items: readonly QuickItem[], query: string): QuickItem[] {
	const q = query.trim();
	if (q === "") {
		const pages = items.filter((i) => i.group === "go").slice(0, 8);
		return [...pages, ...items.filter((i) => i.group === "do" || i.group === "track"), ...items.filter((i) => i.group === "session").slice(0, 6)];
	}
	const scored: Array<{ item: QuickItem; score: number; at: number }> = [];
	items.forEach((item, at) => {
		const onTitle = fuzzyScore(q, item.title);
		const score = onTitle !== null ? onTitle + 40 : fuzzyScore(q, item.title, item.hint);
		if (score !== null) scored.push({ item, score, at });
	});
	scored.sort((a, b) => b.score - a.score || RANK[a.item.group] - RANK[b.item.group] || a.at - b.at);
	const taken: Record<QuickGroup, number> = { go: 0, do: 0, track: 0, session: 0 };
	const out: QuickItem[] = [];
	for (const { item } of scored) {
		if (taken[item.group] >= CAP[item.group]) continue;
		taken[item.group] += 1;
		out.push(item);
	}
	return out;
}

export const QUICK_GROUP_LABEL: Record<QuickGroup, string> = { go: "Go to", do: "Start", track: "Tracks", session: "Sessions" };

/** Results in display order: groups in a fixed order, best match first inside each. */
export function groupQuick(results: readonly QuickItem[]): Array<{ group: QuickGroup; items: QuickItem[] }> {
	const order: QuickGroup[] = ["go", "do", "track", "session"];
	return order.map((group) => ({ group, items: results.filter((r) => r.group === group) })).filter((g) => g.items.length > 0);
}
