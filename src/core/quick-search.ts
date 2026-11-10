/**
 * QUICK SEARCH (Renfy mind gym): everything a learner can jump to from the
 * keyboard: pages, things to start, tracks, every section of every track, and
 * sessions. Pure: the tracks and the session list in, a flat index and a
 * ranked search over it out.
 */
import type { CourseView } from "./course.ts";
import { fuzzyScore } from "./fuzzy.ts";

export type QuickGroup = "go" | "do" | "track" | "section" | "session";

export interface QuickItem {
	id: string;
	group: QuickGroup;
	title: string;
	/** One quiet line beside the title. */
	hint: string;
	href: string;
	/** The track an item belongs to (for its picture), when it has one. */
	trackId?: string;
	unit?: "section" | "problem";
	/** Sessions only: a practice session rather than a lesson. */
	practice?: boolean;
}

export interface QuickSession {
	id: string;
	title: string;
	kind?: "teach" | "practice";
	updatedAt: string;
}

const PAGES: [string, string, string][] = [
	["Today", "/", "Your workout for today"],
	["Tracks", "/tracks", "Everything you are learning"],
	["Progress", "/progress", "Your week, calendar and pace"],
	["Week in review", "/week", "What you did this week and what to change"],
	["Notebook", "/notebook", "Every takeaway you wrote"],
	["Recall", "/recall", "Two minutes with your takeaways, no tutor needed"],
	["Profile", "/profile", "What you know and how well it has stuck"],
	["Knowledge graph", "/graph", "What you know and how it links"],
	["Welcome", "/welcome", "The three-step start: your name, a first track, your workout length"],
	["Settings", "/settings", "AI, study, appearance"],
];
const ACTIONS: [string, string, string][] = [
	["New lesson", "/chat/new", "Ask the tutor to teach you anything"],
	["New practice session", "/chat/new?mode=practice", "Problems on a topic you choose"],
	["Add a track", "/tracks/new", "Have a track designed for you"],
	["Import a list", "/tracks/import", "Turn a list of problems or topics into a track"],
];

/** "4.1 Softmax Regression", "Chapter 3, Linear Neural Networks", "Preface". */
function sectionTitle(s: { id: string; chapter: number; title: string; isIntro: boolean }): string {
	if (s.chapter === 0) return s.title;
	return s.isIntro ? `Chapter ${s.chapter}, ${s.title}` : `${s.id} ${s.title}`;
}

export function buildQuickIndex(input: { courses: readonly CourseView[]; sessions: readonly QuickSession[] }): QuickItem[] {
	const items: QuickItem[] = [];
	for (const [title, href, hint] of PAGES) items.push({ id: `go:${href}`, group: "go", title, hint, href });
	for (const [title, href, hint] of ACTIONS) items.push({ id: `do:${href}`, group: "do", title, hint, href });
	for (const c of input.courses) {
		if (!c.available || c.archived) continue;
		const sections = c.chapters.flatMap((ch) => ch.sections);
		const unit = sections.length > 0 && sections.every((s) => s.kind === "problem") ? "problem" : "section";
		const href = `/tracks/${encodeURIComponent(c.id)}`;
		items.push({ id: `track:${c.id}`, group: "track", title: c.title, hint: `${c.done} of ${c.total}`, href, trackId: c.id, unit });
		for (const s of sections) {
			const open = s.sessions[0];
			items.push({
				id: `section:${c.id}:${s.id}`,
				group: "section",
				title: sectionTitle(s),
				hint: `${c.title}${s.done ? ", done" : open ? ", lesson open" : ""}`,
				// A section with a lesson open goes straight back into it.
				href: open && !s.done ? `/chat/${open.id}` : href,
				trackId: c.id,
				unit,
			});
		}
	}
	for (const s of [...input.sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
		const practice = s.kind === "practice";
		items.push({ id: `session:${s.id}`, group: "session", title: s.title, hint: practice ? "Practice session" : "Lesson", href: `/chat/${s.id}`, ...(practice ? { practice } : {}) });
	}
	return items;
}

/** The most results shown from each group when the learner has typed something. */
const CAP: Record<QuickGroup, number> = { go: 6, do: 4, track: 6, section: 10, session: 8 };
/** Ties go to the kinds a learner jumps to most. */
const RANK: Record<QuickGroup, number> = { go: 0, do: 1, track: 2, section: 3, session: 4 };

/**
 * What to show for a query. Nothing typed: the pages, the things to start,
 * the tracks and the six most recent sessions. Something typed: the best
 * matches from every group (title first, then the hint), a few per group.
 */
export function searchQuick(items: readonly QuickItem[], query: string): QuickItem[] {
	const q = query.trim();
	if (q === "") {
		const recent = items.filter((i) => i.group === "session").slice(0, 6);
		return [...items.filter((i) => i.group === "go" || i.group === "do" || i.group === "track"), ...recent];
	}
	const scored: { item: QuickItem; score: number; at: number }[] = [];
	items.forEach((item, at) => {
		const onTitle = fuzzyScore(q, item.title);
		const score = onTitle !== null ? onTitle + 40 : fuzzyScore(q, item.title, item.hint);
		if (score !== null) scored.push({ item, score, at });
	});
	scored.sort((a, b) => b.score - a.score || RANK[a.item.group] - RANK[b.item.group] || a.at - b.at);
	const taken: Record<QuickGroup, number> = { go: 0, do: 0, track: 0, section: 0, session: 0 };
	const out: QuickItem[] = [];
	for (const { item } of scored) {
		if (taken[item.group] >= CAP[item.group]) continue;
		taken[item.group] += 1;
		out.push(item);
	}
	return out;
}

/** The heading each group is listed under. */
export const QUICK_GROUP_LABEL: Record<QuickGroup, string> = {
	go: "Go to",
	do: "Start",
	track: "Tracks",
	section: "Sections",
	session: "Sessions",
};

/** Results in display order: grouped, groups in a fixed order, best match first inside each. */
export function groupQuick(results: readonly QuickItem[]): { group: QuickGroup; items: QuickItem[] }[] {
	const order: QuickGroup[] = ["go", "do", "track", "section", "session"];
	return order.map((group) => ({ group, items: results.filter((r) => r.group === group) })).filter((g) => g.items.length > 0);
}
