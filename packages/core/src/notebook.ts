/**
 * THE NOTEBOOK (Renfy mind gym), pure: every takeaway the learner wrote, in
 * one list. Takeaways come from two places: the line written when a section
 * is finished, and the line written on a learning-log entry. Newest first;
 * the page searches and narrows the list with `filterNotebook` and groups it
 * by month with `notebookMonths`.
 */
import { sectionLabel, summarizeCourse, type CourseView } from "./course.ts";
import type { LogEntry } from "./learning-log.ts";
import { shortDayLabel } from "./progress.ts";
import { localDay } from "./study.ts";

export interface NotebookItem {
	/** Stable: `<trackId>:<sectionId>` for a section, `log:<entryId>` for a log entry. */
	id: string;
	/** The takeaway. */
	text: string;
	/** When it was written (ISO), or null when nobody knows. */
	at: string | null;
	trackId: string | null;
	trackTitle: string | null;
	/** What the track is made of, for its picture. */
	unit: "section" | "problem" | null;
	/** "Section 2.5: Automatic Differentiation", "Problem 1.1: Two Sum", or what the log entry says was done. */
	source: string;
	kind: "section" | "log";
	/** The track's page for a section; null for a log entry. */
	href: string | null;
}

export interface NotebookView {
	items: NotebookItem[];
	/** Tracks with at least one takeaway, the most takeaways first. */
	tracks: { id: string; title: string; count: number }[];
}

/** A time the list can sort by, or null when it is missing or unreadable. */
function stamp(at: string | undefined): string | null {
	return at && !Number.isNaN(Date.parse(at)) ? at : null;
}

export function buildNotebook(input: { courses: readonly CourseView[]; log: readonly LogEntry[] }): NotebookView {
	const items: NotebookItem[] = [];
	const trackOf = new Map<string, { title: string; unit: "section" | "problem" }>();

	for (const course of input.courses) {
		const unit = summarizeCourse(course).unit;
		trackOf.set(course.id, { title: course.title, unit });
		for (const chapter of course.chapters) {
			for (const s of chapter.sections) {
				const text = s.takeaway?.trim();
				if (!text) continue;
				items.push({
					id: `${course.id}:${s.id}`,
					text,
					// A takeaway is written when the section is finished, so an older
					// file with no time of its own still has that day.
					at: stamp(s.takeawayAt) ?? stamp(s.doneAt),
					trackId: course.id,
					trackTitle: course.title,
					unit,
					source: sectionLabel(s),
					kind: "section",
					href: `/tracks/${encodeURIComponent(course.id)}`,
				});
			}
		}
	}

	for (const e of input.log) {
		const text = e.takeaway?.trim();
		if (!text) continue;
		// A track that was deleted since leaves the entry without one.
		const track = e.trackId ? trackOf.get(e.trackId) : undefined;
		items.push({
			id: `log:${e.id}`,
			text,
			at: stamp(e.at),
			trackId: track ? e.trackId! : null,
			trackTitle: track?.title ?? null,
			unit: track?.unit ?? null,
			source: e.what,
			kind: "log",
			href: null,
		});
	}

	// Newest first; undated last. Array.prototype.sort is stable, so items
	// with the same time (or none) keep the order they were given.
	const time = (i: NotebookItem) => (i.at ? Date.parse(i.at) : Number.NEGATIVE_INFINITY);
	items.sort((a, b) => (time(a) === time(b) ? 0 : time(b) > time(a) ? 1 : -1));

	const counts = new Map<string, number>();
	for (const i of items) if (i.trackId) counts.set(i.trackId, (counts.get(i.trackId) ?? 0) + 1);
	const tracks = input.courses
		.filter((c) => counts.has(c.id))
		.map((c) => ({ id: c.id, title: c.title, count: counts.get(c.id)! }))
		.sort((a, b) => b.count - a.count);

	return { items, tracks };
}

/**
 * The list cut to one track and to a search. Every word of the query must be
 * somewhere in the takeaway, its source or its track's title, whatever the
 * case. An empty query keeps everything; the order is kept.
 */
export function filterNotebook(items: readonly NotebookItem[], f: { query?: string; trackId?: string | null }): NotebookItem[] {
	const words = (f.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
	return items.filter((i) => {
		if (f.trackId && i.trackId !== f.trackId) return false;
		if (words.length === 0) return true;
		const text = `${i.text}\n${i.source}\n${i.trackTitle ?? ""}`.toLowerCase();
		return words.every((w) => text.includes(w));
	});
}

export interface NotebookMonth {
	/** "2026-11", or "earlier" for takeaways with no date. */
	key: string;
	/** "November 2026", or "Earlier". */
	label: string;
	items: NotebookItem[];
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The list split by the local month each takeaway was written in, in the order given. */
export function notebookMonths(items: readonly NotebookItem[]): NotebookMonth[] {
	const months: NotebookMonth[] = [];
	const byKey = new Map<string, NotebookMonth>();
	for (const item of items) {
		const key = item.at ? localDay(item.at).slice(0, 7) : "earlier";
		let month = byKey.get(key);
		if (!month) {
			const label = key === "earlier" ? "Earlier" : `${MONTH_NAMES[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
			month = { key, label, items: [] };
			byKey.set(key, month);
			months.push(month);
		}
		month.items.push(item);
	}
	return months;
}

/** "Tue 4 Nov" for the time a takeaway was written; "" when it has none. */
export function notebookDay(at: string | null): string {
	return at ? shortDayLabel(localDay(at)) : "";
}
