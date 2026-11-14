/**
 * Loads what the public file is built from and builds it (`buildShow` in @renfy/core). The profile
 * service in reflect.ts calls this for the signed-in page and for visitors. Nothing here decides what
 * is private: the builder does, one named field at a time.
 */
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { coverKey } from "@renfy/art";
import type { ProfilePage } from "@renfy/core/contract";
import type { ProfileSettings, ProfileView, PublicProfile } from "@renfy/core/profile";
import { buildShow, type ShowAuthored, type ShowInput, type ShowTrack } from "@renfy/core/profile-show";
import { sharedTracks, tracks, type Db } from "@renfy/db";
import { dayInZone } from "../lib/time.ts";
import { loadGraph, loadPositions } from "./graph/store.ts";
import type { StudyContext } from "./reflect.ts";

/**
 * What a public page calls ideas from sessions outside any track. The app's own name for those
 * sessions is "Off track", which reads as a fault to a visitor; this says what they are.
 */
export const OFF_TRACK_NAME = "Other topics";
const ARGUMENTS_MAX = 100;

/** The learner's approved community tracks, the latest version of each, newest first. Their cover is the one the community pages draw: from the share's own id. */
export async function authoredOf(db: Db, userId: string, timeZone: string): Promise<ShowAuthored[]> {
	const rows = await db
		.select()
		.from(sharedTracks)
		.where(and(eq(sharedTracks.userId, userId), eq(sharedTracks.status, "approved")))
		.orderBy(asc(sharedTracks.version));
	const latest = new Map<string, (typeof rows)[number]>();
	for (const r of rows) latest.set(r.lineage, r);
	if (latest.size === 0) return [];
	const counts = await db
		.select({ lineage: sharedTracks.lineage, n: sql<number>`count(distinct ${tracks.userId})::int` })
		.from(tracks)
		.innerJoin(sharedTracks, eq(sharedTracks.id, tracks.sharedId))
		.where(and(inArray(sharedTracks.lineage, [...latest.keys()]), ne(tracks.userId, userId)))
		.groupBy(sharedTracks.lineage);
	const learners = new Map(counts.map((c) => [c.lineage, Number(c.n)]));
	return [...latest.values()]
		.sort((a, b) => (b.decidedAt ?? b.createdAt).getTime() - (a.decidedAt ?? a.createdAt).getTime())
		.map((r) => ({
			title: r.title,
			description: r.description,
			cover: coverKey(r.id),
			sections: r.sections,
			hours: r.hours,
			learners: learners.get(r.lineage) ?? 0,
			approvedOn: dayInZone(r.decidedAt ?? r.createdAt, timeZone),
		}));
}

/** The note the learner holds, as the builder takes it: its day on the learner's wall clock. */
function noteOf(ctx: StudyContext): ShowInput["note"] {
	const row = ctx.state.profile;
	return row.note === "" ? null : { text: row.note, at: row.noteAt ? ctx.clock.shift(row.noteAt) : null, sessions: row.noteSessions };
}

/** Everything `buildShow` is built from, loaded. Also what the tutor's note is written from. */
export async function showInputOf(
	db: Db,
	ctx: StudyContext,
	settings: ProfileSettings,
	view: ProfileView,
): Promise<{ input: ShowInput; graph: Awaited<ReturnType<typeof loadGraph>> }> {
	const userId = ctx.state.user.id;
	const [graph, positions, authored] = await Promise.all([loadGraph(db, userId), loadPositions(db, userId), authoredOf(db, userId, ctx.state.user.timeZone)]);
	const lastActive = new Map(view.tracks.map((t) => [t.id, t.lastActiveOn]));
	const showTracks: ShowTrack[] = ctx.state.tracks.map((t, i) => ({
		view: ctx.courses[i]!,
		cover: coverKey(t.row.id),
		...(t.definition.area ? { area: t.definition.area } : {}),
		...(t.definition.level ? { level: t.definition.level } : {}),
		...(t.definition.listing?.slug ? { slug: t.definition.listing.slug } : {}),
		lastActiveOn: lastActive.get(t.row.id) ?? null,
	}));
	const input: ShowInput = {
		today: ctx.state.today,
		firstDay: ctx.firstDay,
		settings,
		tracks: showTracks,
		chats: ctx.state.chats.map((c) => ({ id: c.id, trackId: c.trackId, sectionKey: c.sectionKey })),
		sessions: ctx.sessions,
		activity: ctx.activity,
		// Idea days are the learner's: move the stored moments to their wall clock, like the track views.
		graph: { nodes: graph.nodes.map((n) => ({ ...n, createdAt: ctx.clock.shift(n.createdAt) })), chains: graph.chains },
		positions,
		authored,
		offTrackName: OFF_TRACK_NAME,
		note: noteOf(ctx),
	};
	return { input, graph };
}

/** The file visitors see (built whether or not the page is public) and the learner's arguments for choosing one. */
export async function showOf(
	db: Db,
	ctx: StudyContext,
	settings: ProfileSettings,
	view: ProfileView,
): Promise<{ show: PublicProfile; arguments: ProfilePage["arguments"] }> {
	const { input, graph } = await showInputOf(db, ctx, settings, view);
	return { show: buildShow(input), arguments: argumentsOf(graph) };
}

/** The learner's chains, newest first, at most 100, each named by its conclusion. */
export function argumentsOf(graph: Awaited<ReturnType<typeof loadGraph>>): ProfilePage["arguments"] {
	const statement = new Map(graph.nodes.map((n) => [n.id, n.statement]));
	return [...graph.chains]
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || (a.id < b.id ? 1 : -1))
		.flatMap((c) => (statement.has(c.conclusion) ? [{ id: c.id, conclusion: Array.from(statement.get(c.conclusion)!.trim()).slice(0, 200).join("") }] : []))
		.slice(0, ARGUMENTS_MAX);
}
