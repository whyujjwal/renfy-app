/**
 * Community tracks: sharing a track, the owner's review, browsing, adding and reporting. The pure rules (who
 * may share, what a snapshot keeps, what a state says) are in @renfy/core/community; this applies them to the
 * database.
 *
 * One rule runs through all of it: only an approved share, by an author who still exists and is not banned, is
 * ever shown to another learner. Every read for another learner goes through `visibleTo`, and every snapshot
 * is read back with parseSnapshot (which checks each link again) before it is served.
 */
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type {
	AdminCommunity,
	AdminShare,
	CommunityPage,
	CommunitySectionView,
	CommunityTrack,
	CommunityTrackDetail,
	OwnShare,
	ShareSnapshot,
	TrackShareInfo,
} from "@renfy/core/community";
import {
	LIVE_SHARES_MAX,
	buildSnapshot,
	canShareTrack,
	checkDecision,
	checkDescription,
	checkReason,
	parseSnapshot,
	snapshotFacts,
} from "@renfy/core/community";
import { parseCourseDefinition, uniqueCourseCode } from "@renfy/core/course";
import { sharedTrackReports, sharedTracks, tracks, user, type Db } from "@renfy/db";
import { track as trackEvent } from "../lib/events.ts";

type ShareRow = typeof sharedTracks.$inferSelect;

export type Failure = { ok: false; status: 400 | 404 | 409; error: string };
const fail = (status: Failure["status"], error: string): Failure => ({ ok: false, status, error });

const iso = (d: Date) => d.toISOString();

// ---------------------------------------------------------------- reading shares

/** An approved share by an author who is still here and not banned: the only kind another learner may see. */
function visibleTo(userId: string): SQL {
	return and(eq(sharedTracks.status, "approved"), ne(sharedTracks.userId, userId), sql`${user.banned} is not true`)!;
}

/** How many different learners hold a copy of any version of each share. */
async function learnersByLineage(db: Db, lineages: string[]): Promise<Map<string, number>> {
	if (lineages.length === 0) return new Map();
	const r = await db
		.select({ lineage: sharedTracks.lineage, n: sql<number>`count(distinct ${tracks.userId})::int` })
		.from(tracks)
		.innerJoin(sharedTracks, eq(sharedTracks.id, tracks.sharedId))
		.where(inArray(sharedTracks.lineage, lineages))
		.groupBy(sharedTracks.lineage);
	return new Map(r.map((x) => [x.lineage, Number(x.n)]));
}

function snapshotOf(row: ShareRow): ShareSnapshot | null {
	const snap = parseSnapshot(row.snapshot);
	if (!snap) console.error(`[community] share ${row.id} has a snapshot that is not a valid track; it is not shown`);
	return snap;
}

const sectionListOf = (snap: ShareSnapshot): CommunitySectionView[] =>
	snap.sections.map((s) => ({ id: s.id, chapter: s.chapter, chapterTitle: s.chapterTitle, title: s.title, url: s.url ?? null }));
const materialListOf = (snap: ShareSnapshot) => snap.materials.map((m) => ({ title: m.title, url: m.url, kind: m.kind }));

function cardOf(row: ShareRow, snap: ShareSnapshot, by: string | null, learners: number, added: string | null): CommunityTrack {
	const facts = snapshotFacts(snap);
	return {
		id: row.id,
		title: row.title,
		description: row.description,
		sections: facts.sections,
		hours: facts.hours,
		unit: facts.unit,
		materials: facts.materials,
		by: by?.trim() || null,
		learners,
		approvedAt: iso(row.decidedAt ?? row.createdAt),
		added,
	};
}

/** The learner's own copy of any version of this share, if they have one. */
async function copyOf(db: Db, userId: string, lineage: string): Promise<string | null> {
	const [r] = await db
		.select({ id: tracks.id })
		.from(tracks)
		.innerJoin(sharedTracks, eq(sharedTracks.id, tracks.sharedId))
		.where(and(eq(tracks.userId, userId), eq(sharedTracks.lineage, lineage)))
		.orderBy(tracks.createdAt)
		.limit(1);
	return r?.id ?? null;
}

/** Escape a search word for ilike. */
const likeOf = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export async function communityList(db: Db, userId: string, o: { q?: string; limit?: number; offset?: number }): Promise<CommunityPage> {
	const limit = Math.min(Math.max(Math.trunc(o.limit ?? 24) || 24, 1), 60);
	const offset = Math.max(Math.trunc(o.offset ?? 0) || 0, 0);
	const q = o.q?.trim().slice(0, 100);
	const where = and(visibleTo(userId), q ? or(sql`${sharedTracks.title} ilike ${likeOf(q)}`, sql`${sharedTracks.description} ilike ${likeOf(q)}`) : undefined)!;
	const learners = sql<number>`(select count(distinct t.user_id) from tracks t join shared_tracks s2 on s2.id = t.shared_id where s2.lineage = ${sharedTracks.lineage})`;
	const [rows, [count]] = await Promise.all([
		db
			.select({ row: sharedTracks, by: user.name, n: learners })
			.from(sharedTracks)
			.innerJoin(user, eq(user.id, sharedTracks.userId))
			.where(where)
			.orderBy(desc(learners), desc(sharedTracks.decidedAt), desc(sharedTracks.createdAt))
			.limit(limit)
			.offset(offset),
		db.select({ n: sql<number>`count(*)::int` }).from(sharedTracks).innerJoin(user, eq(user.id, sharedTracks.userId)).where(where),
	]);
	const items: CommunityTrack[] = [];
	for (const r of rows) {
		const snap = snapshotOf(r.row);
		if (!snap) continue;
		items.push(cardOf(r.row, snap, r.by, Number(r.n), await copyOf(db, userId, r.row.lineage)));
	}
	return { items, total: Number(count?.n ?? 0) };
}

/** One community track, for the preview. The author may read their own at any stage; nobody else may read one that is not approved. */
export async function communityDetail(db: Db, userId: string, id: string): Promise<CommunityTrackDetail | null> {
	const [r] = await db
		.select({ row: sharedTracks, by: user.name, banned: user.banned })
		.from(sharedTracks)
		.innerJoin(user, eq(user.id, sharedTracks.userId))
		.where(eq(sharedTracks.id, id))
		.limit(1);
	if (!r) return null;
	const own = r.row.userId === userId;
	if (!own && (r.row.status !== "approved" || r.banned === true)) return null;
	const snap = snapshotOf(r.row);
	if (!snap) return null;
	const [n, added, report] = await Promise.all([
		learnersByLineage(db, [r.row.lineage]),
		copyOf(db, userId, r.row.lineage),
		db.select({ id: sharedTrackReports.id }).from(sharedTrackReports).where(and(eq(sharedTrackReports.userId, userId), eq(sharedTrackReports.lineage, r.row.lineage))).limit(1),
	]);
	return { ...cardOf(r.row, snap, r.by, n.get(r.row.lineage) ?? 0, added), sectionList: sectionListOf(snap), materialList: materialListOf(snap), reported: report.length > 0 };
}

// ---------------------------------------------------------------- a learner's own shares

function ownShareOf(latest: ShareRow, versions: ShareRow[], learners: number, trackExists: boolean): OwnShare {
	return {
		id: latest.lineage,
		trackId: trackExists ? latest.sourceTrackId : null,
		title: latest.title,
		description: latest.description,
		sections: latest.sections,
		hours: latest.hours,
		version: latest.version,
		status: latest.status as OwnShare["status"],
		reason: latest.reason,
		sentAt: iso(latest.createdAt),
		learners,
		live: versions.some((v) => v.status === "approved"),
	};
}

async function lineagesOf(db: Db, userId: string, where?: SQL): Promise<Array<{ latest: ShareRow; versions: ShareRow[] }>> {
	const rows = await db
		.select()
		.from(sharedTracks)
		.where(and(eq(sharedTracks.userId, userId), where))
		.orderBy(asc(sharedTracks.version));
	const groups = new Map<string, ShareRow[]>();
	for (const r of rows) groups.set(r.lineage, [...(groups.get(r.lineage) ?? []), r]);
	return [...groups.values()].map((versions) => ({ latest: versions[versions.length - 1]!, versions }));
}

/** "Tracks you shared": every share that is not withdrawn, newest first. */
export async function mySharedTracks(db: Db, userId: string): Promise<OwnShare[]> {
	const groups = (await lineagesOf(db, userId)).filter((g) => g.latest.status !== "withdrawn");
	if (groups.length === 0) return [];
	const [n, existing] = await Promise.all([
		learnersByLineage(db, groups.map((g) => g.latest.lineage)),
		db
			.select({ id: tracks.id })
			.from(tracks)
			.where(and(eq(tracks.userId, userId), inArray(tracks.id, groups.flatMap((g) => (g.latest.sourceTrackId ? [g.latest.sourceTrackId] : []))))),
	]);
	const have = new Set(existing.map((x) => x.id));
	return groups
		.map((g) => ownShareOf(g.latest, g.versions, n.get(g.latest.lineage) ?? 0, g.latest.sourceTrackId != null && have.has(g.latest.sourceTrackId)))
		.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

async function ownTrackRow(db: Db, userId: string, trackId: string) {
	const [row] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	return row ?? null;
}

function definitionOf(row: typeof tracks.$inferSelect) {
	try {
		return parseCourseDefinition({ ...row.definition, id: row.id, code: row.code, title: row.title, archived: row.archivedAt ? true : undefined });
	} catch {
		return null;
	}
}

/** What the track page needs: may this track be shared, its share, and where it came from. Null when it is not the learner's. */
export async function trackShareInfo(db: Db, userId: string, trackId: string): Promise<TrackShareInfo | null> {
	const row = await ownTrackRow(db, userId, trackId);
	if (!row) return null;
	const def = definitionOf(row);
	const check = def
		? canShareTrack({ origin: def.origin, archived: row.archivedAt != null, sections: def.sections.length, fromCommunity: row.sharedId != null })
		: ({ ok: false, reason: "This track could not be read, so it cannot be shared." } as const);
	const groups = (await lineagesOf(db, userId, eq(sharedTracks.sourceTrackId, trackId))).filter((g) => g.latest.status !== "withdrawn");
	const g = groups[0];
	const share = g ? ownShareOf(g.latest, g.versions, (await learnersByLineage(db, [g.latest.lineage])).get(g.latest.lineage) ?? 0, true) : null;
	let from: TrackShareInfo["from"] = null;
	if (row.sharedId) {
		const [src] = await db.select({ by: user.name }).from(sharedTracks).innerJoin(user, eq(user.id, sharedTracks.userId)).where(eq(sharedTracks.id, row.sharedId)).limit(1);
		from = src ? { id: row.sharedId, by: src.by.trim() || null } : null;
	}
	return { canShare: check, share, from };
}

/** How many of the learner's shares are waiting or live, not counting the one in `except`. */
async function liveShares(db: Db, userId: string, except?: string): Promise<number> {
	const [r] = await db
		.select({ n: sql<number>`count(distinct ${sharedTracks.lineage})::int` })
		.from(sharedTracks)
		.where(and(eq(sharedTracks.userId, userId), inArray(sharedTracks.status, ["pending", "approved"]), except ? ne(sharedTracks.lineage, except) : undefined));
	return Number(r?.n ?? 0);
}

export type ShareResult = { ok: true; info: TrackShareInfo } | Failure;

/** What stands between a learner and a share, before anything is counted against their limit. */
export async function checkShare(db: Db, userId: string, trackId: string, description: string): Promise<{ ok: true; text: string } | Failure> {
	const row = await ownTrackRow(db, userId, trackId);
	if (!row) return fail(404, "That track was not found");
	const def = definitionOf(row);
	if (!def) return fail(400, "This track could not be read, so it cannot be shared.");
	const can = canShareTrack({ origin: def.origin, archived: row.archivedAt != null, sections: def.sections.length, fromCommunity: row.sharedId != null });
	if (!can.ok) return fail(400, can.reason);
	const text = checkDescription(description);
	if (!text.ok) return fail(400, text.error);
	const lineage = (await lineagesOf(db, userId, eq(sharedTracks.sourceTrackId, trackId)))[0]?.latest.lineage;
	if ((await liveShares(db, userId, lineage)) >= LIVE_SHARES_MAX) return fail(409, `You can have ${LIVE_SHARES_MAX} tracks shared at once. Withdraw one to share another.`);
	return { ok: true, text: text.text };
}

/** Send a new version of a track for review. A version still waiting is replaced; an approved one stays visible. */
export async function shareTrack(db: Db, userId: string, trackId: string, text: string, now: Date): Promise<ShareResult> {
	const row = await ownTrackRow(db, userId, trackId);
	const def = row ? definitionOf(row) : null;
	if (!row || !def) return fail(404, "That track was not found");
	const snapshot = buildSnapshot(def, text);
	// What is stored is what will be served: it must read back as a track.
	if (!parseSnapshot(snapshot)) return fail(400, "This track has a link that is not a web link, so it cannot be shared. Fix the link and try again.");
	const facts = snapshotFacts(snapshot);
	const id = randomUUID();
	await db.transaction(async (tx) => {
		const [prev] = await tx
			.select()
			.from(sharedTracks)
			.where(and(eq(sharedTracks.userId, userId), eq(sharedTracks.sourceTrackId, trackId)))
			.orderBy(desc(sharedTracks.version))
			.limit(1);
		if (prev) await tx.update(sharedTracks).set({ status: "superseded", decidedAt: now }).where(and(eq(sharedTracks.lineage, prev.lineage), eq(sharedTracks.status, "pending")));
		await tx.insert(sharedTracks).values({
			id,
			lineage: prev?.lineage ?? id,
			version: (prev?.version ?? 0) + 1,
			userId,
			sourceTrackId: trackId,
			title: snapshot.title,
			description: text,
			snapshot: snapshot as unknown as Record<string, unknown>,
			sections: facts.sections,
			hours: facts.hours,
			status: "pending",
			createdAt: now,
		});
	});
	await trackEvent(db, { userId, name: "track_shared", props: { sharedId: id, sections: facts.sections } });
	const info = await trackShareInfo(db, userId, trackId);
	return { ok: true, info: info! };
}

/** Stop sharing: nothing of it is shown to anyone else. Learners who already added it keep their copy. False when it is not this learner's. */
export async function withdrawShare(db: Db, userId: string, lineage: string, now: Date): Promise<boolean> {
	const rows = await db.select().from(sharedTracks).where(and(eq(sharedTracks.userId, userId), eq(sharedTracks.lineage, lineage)));
	if (rows.length === 0) return false;
	await db.update(sharedTracks).set({ status: "withdrawn", decidedAt: now }).where(and(eq(sharedTracks.userId, userId), eq(sharedTracks.lineage, lineage), inArray(sharedTracks.status, ["pending", "approved"])));
	await trackEvent(db, { userId, name: "track_share_withdrawn", props: { sharedId: lineage } });
	return true;
}

// ---------------------------------------------------------------- adding and reporting

export type AddResult = { ok: true; trackId: string; existing: boolean } | Failure;

export async function addCommunityTrack(db: Db, userId: string, id: string, now: Date): Promise<AddResult> {
	const [r] = await db.select({ row: sharedTracks, banned: user.banned }).from(sharedTracks).innerJoin(user, eq(user.id, sharedTracks.userId)).where(eq(sharedTracks.id, id)).limit(1);
	if (!r || r.row.status !== "approved" || r.banned === true) return fail(404, "That track is not shared any more");
	if (r.row.userId === userId) return fail(400, "This is your own track.");
	const snap = snapshotOf(r.row);
	if (!snap) return fail(404, "That track is not shared any more");
	const have = await copyOf(db, userId, r.row.lineage);
	if (have) return { ok: true, trackId: have, existing: true };
	const codes = (await db.select({ code: tracks.code }).from(tracks).where(eq(tracks.userId, userId))).map((c) => c.code);
	const code = uniqueCourseCode(snap.code, codes);
	const trackId = `community-${randomUUID().replace(/-/g, "").slice(0, 4)}`;
	const definition = { ...snap, id: trackId, code, createdAt: now.toISOString() };
	await db.insert(tracks).values({ id: trackId, userId, code, title: snap.title, origin: snap.origin, libraryId: null, sharedId: r.row.id, definition: definition as unknown as Record<string, unknown>, createdAt: now, updatedAt: now });
	await trackEvent(db, { userId, name: "community_track_added", props: { sharedId: r.row.id, origin: snap.origin } });
	return { ok: true, trackId, existing: false };
}

export type ReportResult = { ok: true } | Failure;

/** Check a report before it counts against the learner's daily limit. */
export async function checkReport(db: Db, userId: string, id: string, reason: string): Promise<{ ok: true; text: string } | Failure> {
	const [r] = await db.select({ row: sharedTracks, banned: user.banned }).from(sharedTracks).innerJoin(user, eq(user.id, sharedTracks.userId)).where(eq(sharedTracks.id, id)).limit(1);
	if (!r || r.row.status !== "approved" || r.banned === true) return fail(404, "That track is not shared any more");
	if (r.row.userId === userId) return fail(400, "This is your own track.");
	const text = checkReason(reason);
	if (!text.ok) return fail(400, text.error);
	const [dup] = await db.select({ id: sharedTrackReports.id }).from(sharedTrackReports).where(and(eq(sharedTrackReports.userId, userId), eq(sharedTrackReports.lineage, r.row.lineage))).limit(1);
	if (dup) return fail(409, "You already reported this track. The owner will look at it.");
	return { ok: true, text: text.text };
}

export async function reportCommunityTrack(db: Db, userId: string, id: string, text: string, now: Date): Promise<ReportResult> {
	const [row] = await db.select().from(sharedTracks).where(eq(sharedTracks.id, id)).limit(1);
	if (!row) return fail(404, "That track is not shared any more");
	const inserted = await db
		.insert(sharedTrackReports)
		.values({ id: randomUUID(), sharedId: id, lineage: row.lineage, userId, reason: text, createdAt: now })
		.onConflictDoNothing()
		.returning({ id: sharedTrackReports.id });
	if (inserted.length === 0) return fail(409, "You already reported this track. The owner will look at it.");
	await trackEvent(db, { userId, name: "community_track_reported", props: { sharedId: id } });
	return { ok: true };
}

// ---------------------------------------------------------------- the owner's review

async function adminShares(db: Db, rows: ShareRow[]): Promise<AdminShare[]> {
	if (rows.length === 0) return [];
	const [authors, n, reports] = await Promise.all([
		db.select({ id: user.id, name: user.name, email: user.email }).from(user).where(inArray(user.id, [...new Set(rows.map((r) => r.userId))])),
		learnersByLineage(db, rows.map((r) => r.lineage)),
		db
			.select({ r: sharedTrackReports, by: user.name })
			.from(sharedTrackReports)
			.innerJoin(user, eq(user.id, sharedTrackReports.userId))
			.where(inArray(sharedTrackReports.lineage, rows.map((r) => r.lineage)))
			.orderBy(asc(sharedTrackReports.createdAt)),
	]);
	const out: AdminShare[] = [];
	for (const row of rows) {
		const snap = snapshotOf(row);
		const a = authors.find((x) => x.id === row.userId);
		if (!snap || !a) continue;
		out.push({
			id: row.id,
			shareId: row.lineage,
			version: row.version,
			status: row.status as AdminShare["status"],
			title: row.title,
			description: row.description,
			sections: row.sections,
			hours: row.hours,
			author: { id: a.id, name: a.name, email: a.email },
			sentAt: iso(row.createdAt),
			decidedAt: row.decidedAt ? iso(row.decidedAt) : null,
			reason: row.reason,
			learners: n.get(row.lineage) ?? 0,
			materialList: materialListOf(snap),
			sectionList: sectionListOf(snap),
			reports: row.status === "approved" ? reports.filter((x) => x.r.lineage === row.lineage).map((x) => ({ id: x.r.id, reason: x.r.reason, at: iso(x.r.createdAt), by: x.by })) : [],
		});
	}
	return out;
}

export async function adminCommunity(db: Db): Promise<AdminCommunity> {
	const [waiting, live] = await Promise.all([
		db.select().from(sharedTracks).where(eq(sharedTracks.status, "pending")).orderBy(asc(sharedTracks.createdAt)),
		db.select().from(sharedTracks).where(eq(sharedTracks.status, "approved")).orderBy(desc(sharedTracks.decidedAt)),
	]);
	const queue = await adminShares(db, waiting);
	const approved = (await adminShares(db, live)).sort((a, b) => b.reports.length - a.reports.length || b.learners - a.learners || (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
	return { queue, approved, counts: { waiting: queue.length, approved: approved.length, reported: approved.filter((s) => s.reports.length > 0).length } };
}

/** Waiting, approved and reported, for the admin overview. */
export async function communityCounts(db: Db): Promise<{ waiting: number; approved: number; reported: number }> {
	const [r] = await db
		.select({
			waiting: sql<number>`count(*) filter (where ${sharedTracks.status} = 'pending')::int`,
			approved: sql<number>`count(*) filter (where ${sharedTracks.status} = 'approved')::int`,
			reported: sql<number>`count(*) filter (where ${sharedTracks.status} = 'approved' and exists (select 1 from shared_track_reports x where x.lineage = ${sharedTracks.lineage}))::int`,
		})
		.from(sharedTracks);
	return { waiting: Number(r?.waiting ?? 0), approved: Number(r?.approved ?? 0), reported: Number(r?.reported ?? 0) };
}

export type DecisionResult = { ok: true } | Failure;

async function decide(db: Db, adminId: string, id: string, from: "pending" | "approved", to: "approved" | "rejected" | "taken_down", reason: string | null, now: Date): Promise<DecisionResult> {
	const [row] = await db.select().from(sharedTracks).where(eq(sharedTracks.id, id)).limit(1);
	if (!row) return fail(404, "No such shared track");
	if (row.status !== from) return fail(409, from === "pending" ? "This track is not waiting for review any more." : "This track is not shared any more.");
	await db.transaction(async (tx) => {
		if (to === "approved") await tx.update(sharedTracks).set({ status: "superseded" }).where(and(eq(sharedTracks.lineage, row.lineage), eq(sharedTracks.status, "approved")));
		await tx.update(sharedTracks).set({ status: to, reason, decidedBy: adminId, decidedAt: now }).where(eq(sharedTracks.id, id));
	});
	const name = to === "approved" ? "community_track_approved" : to === "rejected" ? "community_track_rejected" : "community_track_taken_down";
	await trackEvent(db, { userId: row.userId, name, props: { sharedId: id, by: adminId } });
	return { ok: true };
}

export const approveShare = (db: Db, adminId: string, id: string, now: Date) => decide(db, adminId, id, "pending", "approved", null, now);

export async function rejectShare(db: Db, adminId: string, id: string, reason: string, now: Date): Promise<DecisionResult> {
	const r = checkDecision(reason);
	if (!r.ok) return fail(400, r.error);
	return decide(db, adminId, id, "pending", "rejected", r.text, now);
}

export async function takeDownShare(db: Db, adminId: string, id: string, reason: string, now: Date): Promise<DecisionResult> {
	const r = checkDecision(reason);
	if (!r.ok) return fail(400, r.error);
	return decide(db, adminId, id, "approved", "taken_down", r.text, now);
}
