/** What a curated track's screen says: its header, its main button, its materials, chapters and section rows. No React Native imports, so Node can test them. */
import { MATERIAL_KIND_WORDS, type LibraryChapterView, type LibraryEntry, type LibraryMaterialView, type LibrarySectionView } from "@renfy/core/course-library";
import { libraryCard, sectionTimeLine, unitWord, webLink } from "./logic.ts";

export function curatedHeader(e: LibraryEntry): { title: string; summary: string; shelf: string; scale: string; knowFirst: string | null } {
	const card = libraryCard(e);
	return { title: e.title, summary: e.summary, shelf: card.shelf, scale: card.scale, knowFirst: card.knowFirst ? `Know first: ${card.knowFirst}` : null };
}

export type CuratedAction = { kind: "add"; label: string; disabled: boolean } | { kind: "open"; label: string; disabled: false; trackId: string };

/** The main button: add the track, or open the learner's copy when they already have one. */
export function curatedAction(o: { copyId: string | null; adding: boolean; checking: boolean }): CuratedAction {
	if (o.copyId) return { kind: "open", label: "Open your copy", disabled: false, trackId: o.copyId };
	return { kind: "add", label: o.adding ? "Adding" : "Add to my tracks", disabled: o.adding || o.checking };
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function materialRow(m: LibraryMaterialView): { title: string; line: string; why: string | null; link: string | null } {
	return {
		title: m.title,
		line: [capital(MATERIAL_KIND_WORDS[m.kind] ?? "material"), m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", "),
		why: m.why || null,
		link: webLink(m.url),
	};
}

export function chapterHeading(c: LibraryChapterView, unit: "section" | "problem"): { number: string; title: string; count: string } {
	return { number: c.chapter === 0 ? "-" : String(c.chapter), title: c.title, count: `${c.sections.length} ${unitWord(unit, c.sections.length)}` };
}

const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

export function sectionRow(
	s: LibrarySectionView,
	chapter: number,
): { number: string | null; title: string; time: string; where: string | null; difficulty: string | null; link: string | null; openLabel: string } {
	const problem = s.kind === "problem";
	const title = s.isIntro ? "Introduction" : s.title;
	return {
		number: chapter === 0 ? null : s.id,
		title,
		time: sectionTimeLine(s.minutes),
		where: s.where ?? null,
		difficulty: problem && s.difficulty ? DIFFICULTY[s.difficulty] : null,
		link: webLink(s.url),
		openLabel: `Open ${problem ? "problem" : "material"}: ${title}`,
	};
}
