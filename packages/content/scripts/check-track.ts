/**
 * Checks one curated track file before it joins the library:
 *
 *   pnpm --filter @renfy/content exec tsx scripts/check-track.ts library/ostep.json
 *
 * 1. The file is a valid track with everything a curated track needs (level, area, listing, what to
 *    know first, a material for every section, a time for every section).
 * 2. Every web address in it answers. A track is built on someone else's free material, section by
 *    section, so a made-up or dead link is a broken lesson.
 *
 * Options:
 *   --no-network          skip step 2 (the content tests use this; they must not need the internet)
 *   --allow-host <host>   do not fail on this host's answers (some sites refuse scripts; say why in the PR)
 *
 * Exits 1 when anything is wrong, and says what.
 */
import { readFileSync } from "node:fs";
import { parseCourseDefinition, TRACK_AREA_LABEL, TRACK_LEVEL_LABEL, type CourseDefinition } from "@renfy/core/course";

export interface TrackProblem {
	where: string;
	what: string;
}

/** The rules a curated track meets beyond being a valid track. Pure: no network. */
export function catalogueProblems(t: CourseDefinition): TrackProblem[] {
	const out: TrackProblem[] = [];
	const bad = (where: string, what: string) => out.push({ where, what });
	if (t.origin !== "library") bad("origin", 'a curated track has origin "library"');
	if (!t.level) bad("level", "say how hard it is: foundations, intermediate or advanced");
	if (!t.area) bad("area", "say which shelf it sits on");
	if (!t.listing) bad("listing", "give its public page: slug, subject, heading, owner");
	if (!t.url) bad("url", "give the home page of the main material");
	if (!t.summary || t.summary.length < 80) bad("summary", "say who it is for and what they will be able to do, in a sentence or two");
	if (t.level && t.level !== "foundations" && !t.prerequisites) bad("prerequisites", "say what a learner should know first");
	if (t.materials.length === 0) bad("materials", "name the material it is built on");
	for (const m of t.materials) {
		if (!m.why) bad(`material ${m.id}`, "say why this material, in a sentence");
		if (m.free !== true) bad(`material ${m.id}`, "curated tracks are built on material that is free to read or watch");
	}
	const used = new Set<string>();
	let lastChapter = 0;
	for (const s of t.sections) {
		if (!s.url) bad(`section ${s.id}`, "has no link");
		if (!s.materialId) bad(`section ${s.id}`, "does not say which material it comes from");
		else used.add(s.materialId);
		if (!s.chapterTitle) bad(`section ${s.id}`, "has no chapter title");
		if (!(typeof s.minutes === "number" && s.minutes > 0) && !(s.words > 0)) bad(`section ${s.id}`, "has no time: give minutes, or words to work it out from");
		if (typeof s.minutes === "number" && s.minutes > 240) bad(`section ${s.id}`, "is over four hours: split it");
		// A chapter's opening page (isIntro) is id'd by the chapter number alone, as in "3".
		if (s.isIntro && /^\d+$/.test(s.id)) {
			if (Number(s.id) !== s.chapter) bad(`section ${s.id}`, `its id says chapter ${s.id} but its chapter is ${s.chapter}`);
		} else if (!/^\d+\.\d+$/.test(s.id)) bad(`section ${s.id}`, 'ids look like "3.2": chapter, then place in the chapter');
		else if (Number(s.id.split(".")[0]) !== s.chapter) bad(`section ${s.id}`, `its id says chapter ${s.id.split(".")[0]} but its chapter is ${s.chapter}`);
		if (s.chapter < lastChapter) bad(`section ${s.id}`, "chapters go in order");
		lastChapter = Math.max(lastChapter, s.chapter);
	}
	for (const m of t.materials) if (!used.has(m.id)) bad(`material ${m.id}`, "no section uses it");
	if (t.sections.length < 8) bad("sections", "a curated track has at least eight sections");
	return out;
}

/** Every different web address in the track, with the first place it is used. */
export function linksOf(t: CourseDefinition): Array<{ url: string; where: string }> {
	const seen = new Map<string, string>();
	const add = (url: string | undefined, where: string) => {
		if (!url) return;
		const bare = url.split("#")[0]!;
		if (!seen.has(bare)) seen.set(bare, where);
	};
	add(t.url, "the track");
	for (const m of t.materials) add(m.url, `material ${m.id}`);
	for (const s of t.sections) add(s.url, `section ${s.id}`);
	return [...seen].map(([url, where]) => ({ url, where }));
}

const AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

async function answers(url: string): Promise<string | null> {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			const res = await fetch(url, { redirect: "follow", headers: { "user-agent": AGENT, accept: "text/html,application/pdf,*/*" }, signal: AbortSignal.timeout(25_000) });
			await res.body?.cancel();
			if (res.ok) return null;
			if (attempt === 1 || (res.status !== 429 && res.status < 500)) return `answered ${res.status}`;
		} catch (err) {
			if (attempt === 1) return `did not answer (${err instanceof Error ? err.message : String(err)})`;
		}
		await new Promise((r) => setTimeout(r, 1500));
	}
	return "did not answer";
}

async function deadLinks(t: CourseDefinition, allow: ReadonlySet<string>): Promise<TrackProblem[]> {
	const links = linksOf(t).filter((l) => !allow.has(new URL(l.url).host));
	const out: TrackProblem[] = [];
	let next = 0;
	// A few at a time, so one site is not asked for forty pages at once.
	await Promise.all(
		Array.from({ length: 4 }, async () => {
			while (next < links.length) {
				const link = links[next++]!;
				const problem = await answers(link.url);
				if (problem) out.push({ where: link.where, what: `${link.url} ${problem}` });
			}
		}),
	);
	return out;
}

async function main(argv: string[]): Promise<number> {
	const files = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--allow-host");
	const network = !argv.includes("--no-network");
	const allow = new Set(argv.flatMap((a, i) => (a === "--allow-host" && argv[i + 1] ? [argv[i + 1]!] : [])));
	if (files.length === 0) {
		console.error("Give a track file: tsx scripts/check-track.ts library/<id>.json");
		return 1;
	}
	let failed = false;
	for (const file of files) {
		let track: CourseDefinition;
		try {
			track = parseCourseDefinition(JSON.parse(readFileSync(file, "utf8")));
		} catch (err) {
			console.error(`${file}: not a valid track: ${err instanceof Error ? err.message : String(err)}`);
			failed = true;
			continue;
		}
		const problems = catalogueProblems(track);
		const links = linksOf(track);
		if (network) problems.push(...(await deadLinks(track, allow)));
		const minutes = track.sections.reduce((sum, s) => sum + (s.minutes ?? Math.max(1, Math.round(s.words / 200))), 0);
		const chapters = new Set(track.sections.map((s) => s.chapter)).size;
		const shelf = `${track.level ? TRACK_LEVEL_LABEL[track.level] : "no level"}, ${track.area ? TRACK_AREA_LABEL[track.area] : "no area"}`;
		console.log(`${file}: ${track.title} (${shelf}). ${track.sections.length} sections in ${chapters} chapters, about ${Math.round(minutes / 60)} hours, ${links.length} links${network ? " checked" : " not checked"}.`);
		for (const p of problems) console.error(`  ${p.where}: ${p.what}`);
		if (problems.length > 0) failed = true;
	}
	return failed ? 1 : 0;
}

// Run only as a script: the content tests import catalogueProblems from this file.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()!)) {
	main(process.argv.slice(2)).then((code) => process.exit(code));
}
