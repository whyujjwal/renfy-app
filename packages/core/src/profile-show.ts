/**
 * THE PUBLIC FILE, version 2, built. Pure: no clock, no database, no ids go out.
 *
 * Every field of the result is written by name below; nothing is copied from the input and then
 * trimmed, so a field added to a private type later cannot leak. Text is cut to
 * PUBLIC_TEXT_MAX code points. Hidden tracks never name anything: not the shelf, not the graph, not
 * the areas, topics, takeaways, problems, papers or the "lately" rows. They still count in the effort
 * totals (sessions, hours, days), which say how much and never what.
 *
 * Days. Every timestamp that reaches this file is on the learner's wall clock (the API moves them
 * there), so a day is the first ten characters. `today` is the learner's day: the days grid ends on it
 * and nothing after it is ever drawn.
 */
import { sectionLabel, TRACK_AREA_LABEL, TRACK_LEVEL_LABEL, type CourseSectionView, type CourseView, type TrackArea, type TrackLevel } from "./course.ts";
import { deriveView, type GraphEdge, type GraphNode, type GraphState, type Position } from "./graph.ts";
import { layoutGraph } from "./graph-layout.ts";
import {
	cleanLink,
	AVATAR_PATTERN,
	IDEA_MILESTONES,
	LINKS_MAX,
	PUBLIC_AREAS_MAX,
	PUBLIC_DAYS,
	PUBLIC_GRAPH_H,
	PUBLIC_GRAPH_NODES_MAX,
	PUBLIC_GRAPH_W,
	PUBLIC_ITEMS_MAX,
	PUBLIC_LATELY_DAYS,
	PUBLIC_LATELY_MAX,
	PUBLIC_SHELF_MAX,
	PUBLIC_TAKEAWAYS_MAX,
	PUBLIC_TAKEAWAY_TEXT_MAX,
	PUBLIC_TEXT_MAX,
	PUBLIC_TOPICS_MAX,
	type ProfileBlock,
	type ProfileSettings,
	type PublicGraph,
	type PublicNow,
	type PublicNumbers,
	type PublicProfile,
	type ShelfBook,
	isBackdrop,
} from "./profile.ts";
import { noteParagraphs } from "./profile-note.ts";
import { studyLevel, type ProgressSession } from "./progress.ts";
import { addDays } from "./study.ts";

/** `cover` is already a publishable key: the API makes it with `coverKey(trackId)` from `@renfy/art`. */
export interface ShowTrack {
	view: CourseView;
	cover: string;
	area?: TrackArea;
	level?: TrackLevel;
	slug?: string;
	lastActiveOn: string | null;
}
export interface ShowChat {
	id: string;
	trackId: string | null;
	sectionKey: string | null;
}
export interface ShowAuthored {
	title: string;
	description: string;
	cover: string;
	sections: number;
	hours: number;
	learners: number;
	/** The learner's day it was approved, "2026-11-02" (a longer timestamp is cut to its day). */
	approvedOn: string | null;
}
export interface ShowInput {
	/** The learner's day. */
	today: string;
	firstDay: string | null;
	settings: ProfileSettings;
	/** Every track; the builder keeps the live, visible ones. `view` timestamps are on the learner's wall clock. */
	tracks: readonly ShowTrack[];
	/** Every session the learner has. */
	chats: readonly ShowChat[];
	/** The last 365 days: minutes per day per session. */
	sessions: readonly ProgressSession[];
	/** Other learner actions per day. */
	activity: ReadonlyMap<string, number>;
	/** Idea `createdAt` values are on the learner's wall clock, like the track views. */
	graph: GraphState;
	/** The learner's own arrangement of the graph; may be empty. */
	positions: Readonly<Record<string, Position>>;
	authored: readonly ShowAuthored[];
	/** What the app calls sessions outside any track. */
	offTrackName: string;
	/** The note the tutor wrote, `at` on the learner's wall clock, or null. Published only when `settings.showNote` is on. */
	note: { text: string; at: string | null; sessions: number } | null;
}

// ------------------------------------------------------------------ small helpers

/** Cut by code points, whitespace collapsed and control characters removed, so an emoji is never split. */
function clip(s: unknown, max = PUBLIC_TEXT_MAX): string {
	if (typeof s !== "string") return "";
	const plain = s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
	return Array.from(plain).slice(0, max).join("").trim();
}

const DAY = /^\d{4}-\d{2}-\d{2}/;
/** The learner's day of a wall-clock timestamp (or a day), or null. */
function dayOf(at: string | undefined | null): string | null {
	return typeof at === "string" && DAY.test(at) ? at.slice(0, 10) : null;
}
const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);
const byDayDesc = (a: string | null, b: string | null) => (b ?? "").localeCompare(a ?? "");
const sectionsOf = (v: CourseView) => v.chapters.flatMap((c) => c.sections);

/** Finished problems in the given tracks; one that was imported already done and never worked does not count. */
export function solvedProblems(tracks: readonly ShowTrack[]): { t: ShowTrack; s: CourseSectionView }[] {
	return tracks.flatMap((t) => sectionsOf(t.view).filter((s) => s.done && s.kind === "problem" && !(s.imported && !s.worked)).map((s) => ({ t, s })));
}

/** The tracks that may be named: live, not archived, not hidden by the learner. Shared with the tutor's note. */
export function visibleTracks(input: Pick<ShowInput, "tracks" | "settings">): ShowTrack[] {
	const hidden = new Set(input.settings.hiddenTracks);
	return input.tracks.filter((t) => t.view.available && !t.view.archived && !hidden.has(t.view.id));
}

function ordinal(n: number): string {
	const t = n % 100;
	if (t >= 11 && t <= 13) return `${n}th`;
	return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

// ------------------------------------------------------------------ the graph

interface IdeaFacts {
	node: GraphNode;
	/** The first session this idea came from that is known and not in a hidden track, or null. */
	home: string | null;
}

function placeGraph(
	input: ShowInput,
	ideas: readonly IdeaFacts[],
	groupOf: (home: string | null) => { key: string; text: string } | null,
	edgesAmong: (ids: ReadonlySet<string>) => GraphEdge[],
	argumentCount: number,
	totalIdeas: number,
): PublicGraph {
	// The newest, at most 400, oldest first so the newest idea is last.
	const picked = [...ideas]
		.sort((a, b) => b.node.createdAt.localeCompare(a.node.createdAt) || (a.node.id < b.node.id ? 1 : -1))
		.slice(0, PUBLIC_GRAPH_NODES_MAX)
		.reverse();
	const ids = picked.map((p) => p.node.id);
	const idSet = new Set(ids);
	const edges = edgesAmong(idSet);

	// Where each idea sits: the learner's own arrangement when it covers every one, else a fresh layout.
	const saved = (id: string): Position | null => {
		const p = input.positions[id];
		return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
	};
	let raw: Record<string, Position>;
	if (ids.length > 0 && ids.every((id) => saved(id) !== null)) {
		raw = Object.fromEntries(ids.map((id) => [id, saved(id)!]));
	} else {
		const members = new Map<string, string[]>();
		for (const p of picked) if (p.home !== null) members.set(p.home, [...(members.get(p.home) ?? []), p.node.id]);
		const anchors: Record<string, Position> = {};
		for (const id of ids) {
			const s = saved(id);
			if (s) anchors[id] = s;
		}
		raw = layoutGraph({ ids, edges, clusters: [...members.entries()].map(([id, m]) => ({ id, members: m })), anchors });
	}

	// Scale into the box with a margin, keeping the aspect ratio; never blow a tiny graph up past 3 times.
	const margin = 40;
	const xs = ids.map((id) => raw[id]!.x);
	const ys = ids.map((id) => raw[id]!.y);
	const minX = Math.min(...xs);
	const maxX = Math.max(...xs);
	const minY = Math.min(...ys);
	const maxY = Math.max(...ys);
	const sx = maxX > minX ? (PUBLIC_GRAPH_W - 2 * margin) / (maxX - minX) : Infinity;
	const sy = maxY > minY ? (PUBLIC_GRAPH_H - 2 * margin) / (maxY - minY) : Infinity;
	const scale = Math.min(sx, sy, 3);
	const k = Number.isFinite(scale) ? scale : 1;
	const cx = (minX + maxX) / 2;
	const cy = (minY + maxY) / 2;
	const clampTo = (v: number, hi: number) => Math.min(hi, Math.max(0, Math.round(v)));
	const pos = ids.map((id) => ({
		x: clampTo(PUBLIC_GRAPH_W / 2 + (raw[id]!.x - cx) * k, PUBLIC_GRAPH_W),
		y: clampTo(PUBLIC_GRAPH_H / 2 + (raw[id]!.y - cy) * k, PUBLIC_GRAPH_H),
	}));

	const index = new Map(ids.map((id, i) => [id, i]));
	const pairs = new Map<string, [number, number]>();
	for (const e of edges) {
		const a = index.get(e.from);
		const b = index.get(e.to);
		if (a === undefined || b === undefined || a === b) continue;
		const [lo, hi] = a < b ? [a, b] : [b, a];
		pairs.set(`${lo}:${hi}`, [lo, hi]);
	}
	const edgeList = [...pairs.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const links = new Array<number>(ids.length).fill(0);
	for (const [a, b] of edgeList) {
		links[a]!++;
		links[b]!++;
	}

	// Chapter groups, numbered in label order: the biggest group first, then by title.
	const groups = new Map<string, { text: string; members: number[] }>();
	picked.forEach((p, i) => {
		const g = groupOf(p.home);
		if (!g) return;
		const found = groups.get(g.key);
		if (found) found.members.push(i);
		else groups.set(g.key, { text: g.text, members: [i] });
	});
	const ordered = [...groups.entries()].sort((a, b) => b[1].members.length - a[1].members.length || a[1].text.localeCompare(b[1].text) || (a[0] < b[0] ? -1 : 1));
	const clusterOf = new Array<number>(ids.length).fill(-1);
	const labels: PublicGraph["labels"] = [];
	ordered.forEach(([, g], c) => {
		for (const m of g.members) clusterOf[m] = c;
		const top = Math.min(...g.members.map((m) => pos[m]!.y));
		const mid = g.members.reduce((s, m) => s + pos[m]!.x, 0) / g.members.length;
		labels.push({ text: g.text, x: clampTo(mid, PUBLIC_GRAPH_W), y: clampTo(top - 18, PUBLIC_GRAPH_H) });
	});

	const nodes = picked.map((p, i) => ({ x: pos[i]!.x, y: pos[i]!.y, d: Math.min(3, links[i]!), n: clip(p.node.name), c: clusterOf[i]! }));
	return {
		w: PUBLIC_GRAPH_W,
		h: PUBLIC_GRAPH_H,
		nodes,
		edges: edgeList,
		labels,
		ideas: totalIdeas,
		arguments: argumentCount,
		newest: nodes.length > 0 ? nodes.length - 1 : null,
	};
}

// ------------------------------------------------------------------ the file

export function buildShow(input: ShowInput): PublicProfile {
	const { today, settings } = input;
	const off = new Set<ProfileBlock>(settings.hide);
	const hiddenTrackIds = new Set(settings.hiddenTracks);

	// --- the header: always there
	const links: string[] = [];
	for (const raw of settings.links) {
		const l = cleanLink(raw);
		if (l !== null && !links.includes(l)) links.push(l);
	}
	// --- effort, which counts everything
	const lastWeeks = addDays(today, -27);
	const yearFrom = addDays(today, -364);
	const minutesByDay = new Map<string, number>();
	const sessionDays = new Set<string>();
	let yearMinutes = 0;
	let monthMinutes = 0;
	for (const s of input.sessions) {
		for (const d of s.days) {
			if (d.day > today) continue;
			sessionDays.add(d.day);
			minutesByDay.set(d.day, (minutesByDay.get(d.day) ?? 0) + d.minutes);
			if (d.day >= yearFrom) yearMinutes += d.minutes;
			if (d.day >= lastWeeks) monthMinutes += d.minutes;
		}
	}
	const perWeek = Math.round((monthMinutes / 4 / 60) * 100) / 100;

	const out: PublicProfile = {
		version: 2,
		builtOn: today,
		name: clip(settings.name, 60),
		bio: clip(settings.bio, 140),
		avatar: AVATAR_PATTERN.test(settings.avatar) ? settings.avatar : "",
		links: links.slice(0, LINKS_MAX),
		since: input.firstDay && /^\d{4}-\d{2}/.test(input.firstDay) ? input.firstDay.slice(0, 7) : null,
		hoursPerWeek: perWeek > 0 ? perWeek : null,
	};
	// The header's background is the learner's choice; the plain page is the default and is not spelled out.
	if (isBackdrop(settings.backdrop) && settings.backdrop !== "plain") out.backdrop = settings.backdrop;

	// --- which tracks may be named
	const trackById = new Map(input.tracks.map((t) => [t.view.id, t]));
	const visible = visibleTracks(input);
	const visibleIds = new Set(visible.map((t) => t.view.id));
	const chatById = new Map(input.chats.map((c) => [c.id, c]));
	/** A session in a track the learner hid. */
	const inHidden = (chatId: string): boolean => {
		const c = chatById.get(chatId);
		return !!c && c.trackId !== null && hiddenTrackIds.has(c.trackId);
	};
	const sectionOf = (chatId: string): { track: ShowTrack; section: CourseSectionView } | null => {
		const c = chatById.get(chatId);
		if (!c || c.trackId === null || c.sectionKey === null || !visibleIds.has(c.trackId)) return null;
		const track = trackById.get(c.trackId)!;
		const section = sectionsOf(track.view).find((s) => s.id === c.sectionKey);
		return section ? { track, section } : null;
	};

	// --- ideas: an idea whose every known session is in a hidden track is dropped
	const facts: IdeaFacts[] = [];
	for (const node of input.graph.nodes) {
		const known = [...new Set(node.provenance.map((p) => p.chatId))].filter((id) => chatById.has(id));
		if (known.length > 0 && known.every(inHidden)) continue;
		facts.push({ node, home: known.find((id) => !inHidden(id)) ?? null });
	}
	const keptIds = new Set(facts.map((f) => f.node.id));

	// --- the shelf and what is on it
	const sectionsFinished = (v: CourseView) => sectionsOf(v).filter((s) => s.done);
	const shelfAll: ShelfBook[] = visible
		.filter((t) => t.view.total > 0)
		.map((t) => {
			const v = t.view;
			const secs = sectionsOf(v);
			const complete = v.done >= v.total;
			const finishedOn = complete ? secs.map((s) => dayOf(s.doneAt)).filter((d): d is string => d !== null).sort().at(-1) ?? null : null;
			return {
				title: clip(v.title),
				cover: t.cover,
				...(t.area ? { area: TRACK_AREA_LABEL[t.area] } : {}),
				...(t.level ? { level: TRACK_LEVEL_LABEL[t.level] } : {}),
				...(t.slug ? { slug: t.slug } : {}),
				done: whole(v.done),
				total: whole(v.total),
				unit: secs.length > 0 && secs.every((s) => s.kind === "problem") ? "problem" : "section",
				lastActiveOn: dayOf(t.lastActiveOn),
				finishedOn,
				hours: whole(secs.reduce((a, s) => a + s.minutes, 0) / 60),
			};
		});
	const finishedBooks = shelfAll.filter((b) => b.done >= b.total);
	const activeBooks = shelfAll.filter((b) => b.done < b.total);
	activeBooks.sort((a, b) => byDayDesc(a.lastActiveOn, b.lastActiveOn) || a.title.localeCompare(b.title));
	finishedBooks.sort((a, b) => byDayDesc(a.finishedOn, b.finishedOn) || a.title.localeCompare(b.title));
	const shelf: ShelfBook[] = [...activeBooks, ...finishedBooks].slice(0, PUBLIC_SHELF_MAX);

	// --- counts
	const problemSections = solvedProblems(visible);
	const paperSections = visible.flatMap((t) =>
		sectionsFinished(t.view)
			.filter((s) => t.view.materials.find((m) => m.id === s.materialId)?.kind === "paper")
			.map((s) => ({ t, s, material: t.view.materials.find((m) => m.id === s.materialId)! })),
	);
	const numbers: PublicNumbers = {
		ideas: facts.length,
		sessions: input.chats.length,
		hours: whole(yearMinutes / 60),
		problems: problemSections.length,
		papers: paperSections.length,
		finished: visible.filter((t) => t.view.total > 0 && t.view.done >= t.view.total).length,
	};
	if (!off.has("numbers") && Object.values(numbers).some((n) => n > 0)) out.numbers = numbers;

	// --- now, on the shelf block
	if (!off.has("shelf") && shelfAll.length > 0) {
		const recent = visible
			.filter((t) => t.view.total > 0 && dayOf(t.lastActiveOn) !== null)
			.sort((a, b) => byDayDesc(dayOf(a.lastActiveOn), dayOf(b.lastActiveOn)) || Number(a.view.done >= a.view.total) - Number(b.view.done >= b.view.total) || a.view.title.localeCompare(b.view.title));
		const first = recent[0];
		if (first) {
			const secs = sectionsOf(first.view);
			const at = first.view.next ?? secs.at(-1);
			const now: PublicNow = {
				title: clip(first.view.title),
				cover: first.cover,
				at: at ? clip(sectionLabel(at)) : "",
				done: whole(first.view.done),
				total: whole(first.view.total),
				lastStudiedOn: dayOf(first.lastActiveOn),
			};
			const second = recent.slice(1).find((t) => (dayOf(t.lastActiveOn) ?? "") >= addDays(today, -(PUBLIC_LATELY_DAYS - 1)));
			if (second) now.also = { title: clip(second.view.title), done: whole(second.view.done), total: whole(second.view.total) };
			out.now = now;
		}
		out.shelf = shelf;
	}

	// --- days
	if (!off.has("days")) {
		const from = addDays(today, -(PUBLIC_DAYS - 1));
		const days: NonNullable<PublicProfile["days"]> = [];
		for (let i = 0; i < PUBLIC_DAYS; i++) {
			const day = addDays(from, i);
			const minutes = minutesByDay.get(day) ?? 0;
			if (!sessionDays.has(day) && !((input.activity.get(day) ?? 0) > 0)) continue;
			days.push({ day, level: studyLevel(true, minutes) as 1 | 2 | 3 | 4 });
		}
		if (days.length > 0) out.days = days;
	}

	// --- the graph, areas, argument
	const areaName = (home: string | null): string => {
		const c = home ? chatById.get(home) : undefined;
		const t = c?.trackId && visibleIds.has(c.trackId) ? trackById.get(c.trackId) : undefined;
		return t ? clip(t.area ? TRACK_AREA_LABEL[t.area] : t.view.title) : clip(input.offTrackName);
	};
	if (!off.has("graph") && facts.length > 0) {
		const view = deriveView(input.graph);
		const edgesAmong = (ids: ReadonlySet<string>) => view.logicalEdges.filter((e) => ids.has(e.from) && ids.has(e.to));
		const argumentCount = input.graph.chains.filter((c) => keptIds.has(c.conclusion) && c.premises.every((p) => keptIds.has(p))).length;
		out.graph = placeGraph(
			input,
			facts,
			(home) => {
				if (home === null) return null;
				const found = sectionOf(home);
				if (!found) return null;
				const ch = found.track.view.chapters.find((c) => c.sections.some((s) => s.id === found.section.id));
				// Chapter 0 is front matter: a preface is not a subject, so its ideas sit under the track's own name.
				const text = clip((ch && ch.chapter !== 0 && ch.title) || found.track.view.title);
				return text === "" ? null : { key: `${found.track.view.id}:${ch?.chapter ?? 0}`, text };
			},
			edgesAmong,
			argumentCount,
			facts.length,
		);
		const chosen = settings.argumentId ? input.graph.chains.find((c) => c.id === settings.argumentId) : undefined;
		if (chosen && keptIds.has(chosen.conclusion) && chosen.premises.every((p) => keptIds.has(p))) {
			const statement = (id: string) => clip(input.graph.nodes.find((n) => n.id === id)?.statement);
			out.argument = { premises: chosen.premises.map(statement), conclusion: statement(chosen.conclusion) };
		}
	}

	// --- areas and topics
	if (!off.has("topics")) {
		const byArea = new Map<string, number>();
		for (const f of facts) byArea.set(areaName(f.home), (byArea.get(areaName(f.home)) ?? 0) + 1);
		const areas = [...byArea.entries()]
			.filter(([name]) => name !== "")
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.slice(0, PUBLIC_AREAS_MAX)
			.map(([name, ideas]) => ({ name, ideas }));
		if (areas.length > 0) out.areas = areas;
		const byTopic = new Map<string, number>();
		for (const t of visible) {
			for (const ch of t.view.chapters) {
				// Front matter is not a topic, unless it is all the track has.
				if (ch.chapter === 0 && t.view.chapters.length > 1) continue;
				const name = clip(ch.title || t.view.title);
				const done = ch.sections.filter((s) => s.done).length;
				if (name !== "" && done > 0) byTopic.set(name, (byTopic.get(name) ?? 0) + done);
			}
		}
		const topics = [...byTopic.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, PUBLIC_TOPICS_MAX).map(([name]) => name);
		if (topics.length > 0) out.topics = topics;
	}

	// --- in their own words: only what the learner chose to share
	if (!off.has("takeaways")) {
		const shared = new Set(settings.sharedTakeaways);
		const rows = visible
			.flatMap((t) =>
				sectionsOf(t.view)
					.filter((s) => s.takeaway && shared.has(`${t.view.id}:${s.id}`))
					.map((s) => ({ text: clip(s.takeaway, PUBLIC_TAKEAWAY_TEXT_MAX), section: clip(s.title), track: clip(t.view.title), on: dayOf(s.takeawayAt) ?? dayOf(s.doneAt) })),
			)
			.filter((r) => r.text !== "")
			.sort((a, b) => byDayDesc(a.on, b.on) || a.text.localeCompare(b.text))
			.slice(0, PUBLIC_TAKEAWAYS_MAX);
		if (rows.length > 0) out.takeaways = rows;
	}

	// --- problems and papers
	const recentFirst = <T extends { s: CourseSectionView }>(a: T, b: T) => byDayDesc(dayOf(a.s.doneAt), dayOf(b.s.doneAt)) || a.s.title.localeCompare(b.s.title);
	if (!off.has("problems") && problemSections.length > 0) {
		const again = (s: CourseSectionView) => s.reviewResults.some((r) => r?.verdict === "got");
		out.problems = {
			items: [...problemSections].sort(recentFirst).slice(0, PUBLIC_ITEMS_MAX).map(({ t, s }) => ({ title: clip(s.title), track: clip(t.view.title), on: dayOf(s.doneAt), again: again(s) })),
			solved: problemSections.length,
			again: problemSections.filter(({ s }) => again(s)).length,
		};
	}
	if (!off.has("papers") && paperSections.length > 0) {
		out.papers = {
			items: [...paperSections].sort(recentFirst).slice(0, PUBLIC_ITEMS_MAX).map(({ s, material }) => ({
				title: clip(s.title),
				...(clip(material.author) !== "" ? { by: clip(material.author) } : {}),
				on: dayOf(s.doneAt),
			})),
			total: paperSections.length,
		};
	}

	// --- tracks they wrote
	const authored = input.authored.slice(0, PUBLIC_SHELF_MAX).map((a) => ({
		title: clip(a.title),
		description: clip(a.description),
		cover: a.cover,
		sections: whole(a.sections),
		hours: whole(a.hours),
		learners: whole(a.learners),
	}));
	if (!off.has("authored") && authored.length > 0) out.authored = authored;

	// --- lately
	if (!off.has("lately")) {
		const from = addDays(today, -(PUBLIC_LATELY_DAYS - 1));
		const inWindow = (d: string | null): d is string => d !== null && d >= from && d <= today;
		interface Row { day: string; at: string; title: string; sub: string; big: boolean }
		const rows: Row[] = [];
		const lessons = new Map<string, Row[]>();
		for (const t of visible) {
			for (const s of sectionsOf(t.view)) {
				const day = dayOf(s.doneAt);
				if (!s.done || !inWindow(day)) continue;
				const isProblem = s.kind === "problem";
				const isPaper = t.view.materials.find((m) => m.id === s.materialId)?.kind === "paper";
				const row: Row = {
					day,
					at: s.doneAt!,
					title: `${isProblem ? "Solved" : isPaper ? "Read" : "Finished"} ${clip(s.title)}`,
					sub: clip(t.view.title),
					big: false,
				};
				if (isProblem || isPaper) rows.push(row);
				else lessons.set(day, [...(lessons.get(day) ?? []), row]);
			}
		}
		for (const list of lessons.values()) rows.push(...list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3));
		const big: Row[] = [];
		for (const b of finishedBooks) {
			if (inWindow(b.finishedOn)) big.push({ day: b.finishedOn, at: `${b.finishedOn}T23:59:59`, title: `Finished the track ${b.title}`, sub: `${b.total} ${b.total === 1 ? "section" : "sections"}`, big: true });
		}
		for (const a of input.authored) {
			const day = dayOf(a.approvedOn);
			if (inWindow(day)) big.push({ day, at: `${day}T23:59:58`, title: `Published ${clip(a.title)}`, sub: "Added to the community catalogue", big: true });
		}
		const oldest = [...facts].sort((a, b) => a.node.createdAt.localeCompare(b.node.createdAt) || (a.node.id < b.node.id ? -1 : 1));
		for (const m of IDEA_MILESTONES) {
			const idea = oldest[m - 1];
			const day = idea ? dayOf(idea.node.createdAt) : null;
			if (idea && inWindow(day)) big.push({ day, at: `${day}T23:59:57`, title: `${m} ideas in the graph`, sub: `The ${ordinal(m)} was ${clip(idea.node.name)}`, big: true });
		}
		const newest = (a: Row, b: Row) => b.at.localeCompare(a.at) || a.title.localeCompare(b.title);
		const keepBig = big.sort(newest).slice(0, PUBLIC_LATELY_MAX);
		const keepRest = rows.sort(newest).slice(0, PUBLIC_LATELY_MAX - keepBig.length);
		const lately = [...keepBig, ...keepRest].sort(newest).map((r) => ({ day: r.day, title: r.title, sub: r.sub, big: r.big }));
		if (lately.length > 0) out.lately = lately;
	}

	// --- the tutor's note: only when the learner chose to show it, and cleaned again on the way out
	if (settings.showNote && input.note) {
		const paragraphs = noteParagraphs(input.note.text);
		if (paragraphs.length > 0) out.note = { paragraphs, sessions: whole(input.note.sessions), on: dayOf(input.note.at) };
	}

	return out;
}
