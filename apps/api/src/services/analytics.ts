/**
 * The numbers behind the admin app. Everything here is read-only except the
 * learner patch and the invite-request update.
 *
 * Days are UTC calendar days (YYYY-MM-DD). A learner is "active" on a day when
 * they did something: a learning event (not signing up, billing or admin
 * changes), a message they sent to the tutor, or a section progress update.
 * A "set completed" is a finished section, an answered review or a solved
 * practice problem.
 * Costs come from ai_usage; rows paid with the learner's own key are left out of
 * every cost total except the byWork split, where they are still shown.
 */
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import type {
	AdminCosts,
	AdminInviteRequest,
	AdminLearning,
	AdminOverview,
	AdminRetention,
	AdminUserDetail,
	AdminUserRow,
	SeriesPoint,
} from "@renfy/core/contract";
import { effectivePlan } from "@renfy/core/plans";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { aiUsage, events, inviteRequests, publicProfiles, sectionProgress, session, subscriptions, tracks, user, type Db } from "@renfy/db";
import type { Env } from "../env.ts";
import { track } from "../lib/events.ts";
import { communityCounts } from "./community.ts";
import { entitlement } from "./budget.ts";

const DAY_MS = 86_400_000;
const PAGE_SIZE = 50;

// ------------------------------------------------------------------ small helpers

export function clampDays(raw: string | undefined): number {
	const n = Math.floor(Number(raw));
	if (!Number.isFinite(n) || raw === undefined || raw === "") return 30;
	return Math.min(365, Math.max(7, n));
}

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const addDay = (day: string, n: number) => dayOf(new Date(dayMs(day) + n * DAY_MS));
/** Monday of the UTC week a day falls in. */
const mondayOf = (day: string) => addDay(day, -((new Date(dayMs(day)).getUTCDay() + 6) % 7));

interface Range {
	from: string;
	to: string;
	/** Inclusive start, exclusive end, as instants. */
	start: Date;
	end: Date;
	days: string[];
}

export function rangeOf(days: number, now: Date): Range {
	const to = dayOf(now);
	const from = addDay(to, -(days - 1));
	return { from, to, start: new Date(dayMs(from)), end: new Date(dayMs(to) + DAY_MS), days: Array.from({ length: days }, (_, i) => addDay(from, i)) };
}

async function rows<T>(db: Db, query: SQL): Promise<T[]> {
	const result = (await db.execute(query)) as unknown as T[] | { rows: T[] };
	return Array.isArray(result) ? result : result.rows;
}

/** Fill every day of the range, zero where nothing happened. */
function series(range: Range, byDay: Map<string, number>, round = false): SeriesPoint[] {
	return range.days.map((day) => {
		const v = byDay.get(day) ?? 0;
		return { day, value: round ? Math.round(v * 1_000_000) / 1_000_000 : v };
	});
}

const DAY_SQL = (col: SQL) => sql`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD')`;
const iso = (d: Date) => d.toISOString();

/** Distinct (learner, day) pairs of activity at or after `since`. */
/** Events that are not the learner doing something (they sign up, pay, or an admin acts). */
const NOT_ACTIVITY = ["signed_up", "email_confirmed", "plan_changed", "checkout_completed", "budget_paused", "account_deleted", "community_track_approved", "community_track_rejected", "community_track_taken_down"];

function activitySql(since: Date, until?: Date): SQL {
	const s = iso(since);
	const u = until ? iso(until) : null;
	const cap = (col: string) => (u ? sql.raw(` and ${col} < '${u}'::timestamptz`) : sql.raw(""));
	return sql`
		select user_id, ${DAY_SQL(sql`created_at`)} as day from events
			where user_id is not null and name not in (${sql.join(NOT_ACTIVITY.map((n) => sql`${n}`), sql`, `)})
			and created_at >= ${s}::timestamptz ${cap("created_at")}
		union
		select c.user_id, ${DAY_SQL(sql`m.created_at`)} as day from chat_messages m join chats c on c.id = m.chat_id
			where m.role = 'user' and m.created_at >= ${s}::timestamptz ${cap("m.created_at")}
		union
		select user_id, ${DAY_SQL(sql`updated_at`)} as day from section_progress
			where updated_at >= ${s}::timestamptz ${cap("updated_at")}`;
}

async function eventSeries(db: Db, range: Range, name: string | string[]): Promise<SeriesPoint[]> {
	const names = Array.isArray(name) ? name : [name];
	const r = await rows<{ day: string; n: number }>(
		db,
		sql`select ${DAY_SQL(sql`created_at`)} as day, count(*)::int as n from events
			where name in (${sql.join(names.map((n) => sql`${n}`), sql`, `)}) and created_at >= ${iso(range.start)}::timestamptz and created_at < ${iso(range.end)}::timestamptz group by 1`,
	);
	return series(range, new Map(r.map((x) => [x.day, Number(x.n)])));
}

// ------------------------------------------------------------------ overview

export function revenueOf(subs: Array<{ plan: string; interval: string | null; status: string }>): number {
	let total = 0;
	for (const s of subs) {
		if (s.status !== "active") continue;
		const fact = PLAN_FACTS.find((p) => p.id === s.plan);
		if (!fact) continue;
		if (s.interval === "year" && fact.yearly !== null) total += fact.yearly / 12;
		else total += fact.monthly;
	}
	return Math.round(total * 100) / 100;
}

export async function overview(db: Db, stripeOn: boolean, days: number, now: Date, freeMode = false): Promise<AdminOverview> {
	const range = rangeOf(days, now);
	const startIso = iso(range.start);
	const endIso = iso(range.end);
	const today = range.to;
	const weekStart = new Date(dayMs(addDay(today, -6)));

	const [[learnerRow], [newRow], signupRows, activeRows, [todayRow], [weekRow], costRows, planRows, platformRows, subs, activation, setsCompleted, sources, community] = await Promise.all([
		db.select({ n: count() }).from(user),
		db.select({ n: count() }).from(user).where(and(sql`${user.createdAt} >= ${startIso}::timestamptz`, sql`${user.createdAt} < ${endIso}::timestamptz`)),
		rows<{ day: string; n: number }>(db, sql`select ${DAY_SQL(sql`created_at`)} as day, count(*)::int as n from "user" where created_at >= ${startIso}::timestamptz and created_at < ${endIso}::timestamptz group by 1`),
		rows<{ day: string; n: number }>(db, sql`select day, count(distinct user_id)::int as n from (${activitySql(range.start, range.end)}) a group by day`),
		rows<{ n: number }>(db, sql`select count(distinct user_id)::int as n from (${activitySql(new Date(dayMs(today)), range.end)}) a`),
		rows<{ n: number }>(db, sql`select count(distinct user_id)::int as n from (${activitySql(weekStart, range.end)}) a`),
		rows<{ day: string; usd: string }>(
			db,
			sql`select ${DAY_SQL(sql`created_at`)} as day, coalesce(sum(usd), 0) as usd from ai_usage where own_key = false and created_at >= ${startIso}::timestamptz and created_at < ${endIso}::timestamptz group by 1`,
		),
		rows<{ plan: string; n: number }>(db, sql`select coalesce(s.plan, 'trial') as plan, count(*)::int as n from "user" u left join subscriptions s on s.user_id = u.id group by 1`),
		rows<{ platform: string; n: number }>(
			db,
			sql`select platform, count(distinct user_id)::int as n from events where user_id is not null and platform <> 'server' and created_at >= ${startIso}::timestamptz and created_at < ${endIso}::timestamptz group by 1`,
		),
		db.select({ plan: subscriptions.plan, interval: subscriptions.interval, status: subscriptions.status }).from(subscriptions),
		activationRate(db, range),
		eventSeries(db, range, ["section_finished", "review_answered", "practice_solved"]),
		signupSources(db, range),
		communityCounts(db),
	]);
	const costByDay = new Map(costRows.map((x) => [x.day, Number(x.usd)]));
	const aiCostTotal = costRows.reduce((sum, x) => sum + Number(x.usd), 0);
	const paying = subs.filter((s) => s.status === "active" && (s.plan === "steady" || s.plan === "daily" || s.plan === "own_key")).length;

	return {
		range: { from: range.from, to: range.to },
		totals: {
			learners: Number(learnerRow?.n ?? 0),
			newLearners: Number(newRow?.n ?? 0),
			activeToday: Number(todayRow?.n ?? 0),
			activeThisWeek: Number(weekRow?.n ?? 0),
			payingLearners: paying,
			aiCostUsd: Math.round(aiCostTotal * 1_000_000) / 1_000_000,
			revenueUsd: stripeOn ? revenueOf(subs) : null,
		},
		signups: series(range, new Map(signupRows.map((x) => [x.day, Number(x.n)]))),
		dailyActive: series(range, new Map(activeRows.map((x) => [x.day, Number(x.n)]))),
		setsCompleted,
		aiCostUsd: series(range, costByDay, true),
		activationRate: activation,
		planMix: sumByPlan(planRows.map((x) => [x.plan, Number(x.n)]), freeMode),
		platforms: Object.fromEntries(platformRows.map((x) => [x.platform, Number(x.n)])),
		signupSources: sources,
		community,
	};
}

/** The range's sign-ups by where they came from: how many, how many finished a section, how many pay today. */
async function signupSources(db: Db, range: Range): Promise<AdminOverview["signupSources"]> {
	const r = await rows<{ source: string; medium: string; signups: number; activated: number; paying: number }>(
		db,
		sql`select coalesce(nullif(s.props->>'source', ''), 'unknown') as source,
				coalesce(nullif(s.props->>'medium', ''), 'unknown') as medium,
				count(*)::int as signups,
				count(*) filter (where exists (select 1 from events f where f.user_id = s.user_id and f.name = 'section_finished'))::int as activated,
				count(*) filter (where exists (
					select 1 from subscriptions p where p.user_id = s.user_id and p.status = 'active' and p.plan in ('steady', 'daily', 'own_key')
				))::int as paying
			from events s
			where s.name = 'signed_up' and s.user_id is not null
				and s.created_at >= ${iso(range.start)}::timestamptz and s.created_at < ${iso(range.end)}::timestamptz
			group by 1, 2 order by 3 desc, 1 asc limit 25`,
	);
	return r.map((x) => ({ source: x.source, medium: x.medium, signups: Number(x.signups), activated: Number(x.activated), paying: Number(x.paying) }));
}

/** Share of the range's sign-ups who finished a first section within 7 days of signing up. */
async function activationRate(db: Db, range: Range): Promise<number> {
	const [row] = await rows<{ total: number; activated: number }>(
		db,
		sql`select count(*)::int as total,
				count(*) filter (where exists (
					select 1 from events f where f.user_id = s.user_id and f.name = 'section_finished'
						and f.created_at >= s.at and f.created_at < s.at + interval '7 days'
				))::int as activated
			from (select user_id, min(created_at) as at from events where name = 'signed_up' and user_id is not null
					and created_at >= ${iso(range.start)}::timestamptz and created_at < ${iso(range.end)}::timestamptz group by user_id) s`,
	);
	const total = Number(row?.total ?? 0);
	return total === 0 ? 0 : Math.round((Number(row?.activated ?? 0) / total) * 10_000) / 10_000;
}

// ------------------------------------------------------------------ retention

export async function retention(db: Db, days: number, now: Date): Promise<AdminRetention> {
	const range = rangeOf(days, now);
	const signed = await db
		.select({ id: user.id, createdAt: user.createdAt })
		.from(user)
		.where(and(sql`${user.createdAt} >= ${iso(range.start)}::timestamptz`, sql`${user.createdAt} < ${iso(range.end)}::timestamptz`));
	if (signed.length === 0) return { cohorts: [] };

	const cohortOf = new Map<string, string>(); // user -> Monday of sign-up week
	const members = new Map<string, string[]>();
	for (const u of signed) {
		const week = mondayOf(dayOf(u.createdAt));
		cohortOf.set(u.id, week);
		members.set(week, [...(members.get(week) ?? []), u.id]);
	}
	const earliest = [...members.keys()].sort()[0]!;
	const active = await rows<{ user_id: string; day: string }>(db, sql`select user_id, day from (${activitySql(new Date(dayMs(earliest)))}) a`);

	// weeks (Monday) each learner was active in
	const activeWeeks = new Map<string, Set<string>>();
	for (const a of active) {
		const set = activeWeeks.get(a.user_id) ?? new Set<string>();
		set.add(mondayOf(a.day));
		activeWeeks.set(a.user_id, set);
	}
	const thisWeek = mondayOf(dayOf(now));
	const cohorts = [...members.entries()]
		.sort((a, b) => (a[0] < b[0] ? 1 : -1))
		.map(([week, ids]) => {
			const elapsed = Math.min(8, Math.round((dayMs(thisWeek) - dayMs(week)) / (7 * DAY_MS)));
			const retained: number[] = [];
			for (let k = 0; k <= elapsed; k++) {
				const target = addDay(week, k * 7);
				const n = ids.filter((id) => activeWeeks.get(id)?.has(target)).length;
				retained.push(Math.round((n / ids.length) * 10_000) / 10_000);
			}
			return { week, size: ids.length, retained };
		});
	return { cohorts };
}

// ------------------------------------------------------------------ learning

export async function learning(db: Db, days: number, now: Date): Promise<AdminLearning> {
	const range = rangeOf(days, now);
	const s = iso(range.start);
	const e = iso(range.end);
	const [sectionsFinished, reviewsAnswered, recallDrills, passRows, topRows, funnelRows] = await Promise.all([
		eventSeries(db, range, "section_finished"),
		eventSeries(db, range, "review_answered"),
		eventSeries(db, range, "recall_completed"),
		rows<{ day: string; got: number; judged: number }>(
			db,
			sql`select ${DAY_SQL(sql`started_at`)} as day, count(*) filter (where verdict = 'got')::int as got, count(*)::int as judged
				from section_reviews where verdict is not null and started_at >= ${s}::timestamptz and started_at < ${e}::timestamptz group by 1`,
		),
		rows<{ library_id: string | null; title: string; learners: number; sections: number }>(
			db,
			sql`select t.library_id, case when t.library_id is null then 'Designed and imported tracks' else max(t.title) end as title,
					count(distinct t.user_id)::int as learners,
					count(p.section_key) filter (where p.done and p.done_at >= ${s}::timestamptz and p.done_at < ${e}::timestamptz)::int as sections
				from tracks t left join section_progress p on p.track_id = t.id
				group by t.library_id order by sections desc, learners desc limit 10`,
		),
		rows<{ step: string; learners: number }>(
			db,
			sql`select e.name as step, count(distinct e.user_id)::int as learners
				from events e join "user" u on u.id = e.user_id
				where u.created_at >= ${s}::timestamptz and u.created_at < ${e}::timestamptz
					and e.name in ('onboarding_completed','track_added','lesson_started','section_finished','review_answered') group by e.name`,
		),
	]);
	const [signedUp] = await db.select({ n: count() }).from(user).where(and(sql`${user.createdAt} >= ${s}::timestamptz`, sql`${user.createdAt} < ${e}::timestamptz`));

	const pass = new Map(passRows.map((x) => [x.day, Number(x.judged) === 0 ? 0 : Number(x.got) / Number(x.judged)]));
	const stepNames: Array<[string, string]> = [
		["onboarding_completed", "Finished setting up"],
		["track_added", "Added a track"],
		["lesson_started", "Started a lesson"],
		["section_finished", "Finished a section"],
		["review_answered", "Answered a review"],
	];
	const byStep = new Map(funnelRows.map((x) => [x.step, Number(x.learners)]));

	return {
		sectionsFinished,
		reviewsAnswered,
		reviewPassRate: series(range, pass, true),
		recallDrills,
		topTracks: topRows.map((x) => ({ libraryId: x.library_id, title: x.title, learners: Number(x.learners), sectionsFinished: Number(x.sections) })),
		funnel: [{ step: "Signed up", learners: Number(signedUp?.n ?? 0) }, ...stepNames.map(([key, step]) => ({ step, learners: byStep.get(key) ?? 0 }))],
	};
}

// ------------------------------------------------------------------ costs

export async function costs(db: Db, days: number, now: Date, freeMode = false): Promise<AdminCosts> {
	const range = rangeOf(days, now);
	const s = iso(range.start);
	const e = iso(range.end);
	const window = sql`created_at >= ${s}::timestamptz and created_at < ${e}::timestamptz`;
	const [dayRows, planRows, workRows, topRows] = await Promise.all([
		rows<{ day: string; usd: string }>(db, sql`select ${DAY_SQL(sql`created_at`)} as day, sum(usd) as usd from ai_usage where own_key = false and ${window} group by 1`),
		rows<{ plan: string; usd: string }>(
			db,
			sql`select coalesce(s.plan, 'trial') as plan, sum(a.usd) as usd from ai_usage a left join subscriptions s on s.user_id = a.user_id
				where a.own_key = false and a.created_at >= ${s}::timestamptz and a.created_at < ${e}::timestamptz group by 1`,
		),
		rows<{ work: string; usd: string }>(db, sql`select work, sum(usd) as usd from ai_usage where ${window} group by 1`),
		rows<{ user_id: string; email: string; plan: string; usd: string }>(
			db,
			sql`select a.user_id, u.email, coalesce(s.plan, 'trial') as plan, sum(a.usd) as usd
				from ai_usage a join "user" u on u.id = a.user_id left join subscriptions s on s.user_id = a.user_id
				where a.own_key = false and a.created_at >= ${s}::timestamptz and a.created_at < ${e}::timestamptz
				group by a.user_id, u.email, s.plan order by sum(a.usd) desc limit 10`,
		),
	]);
	const r6 = (n: number) => Math.round(n * 1_000_000) / 1_000_000;
	return {
		byDay: series(range, new Map(dayRows.map((x) => [x.day, Number(x.usd)])), true),
		byPlan: Object.fromEntries(Object.entries(sumByPlan(planRows.map((x) => [x.plan, Number(x.usd)]), freeMode)).map(([k, v]) => [k, r6(v)])),
		byWork: Object.fromEntries(workRows.map((x) => [x.work, r6(Number(x.usd))])),
		topLearners: topRows.map((x) => ({ userId: x.user_id, email: x.email, plan: effectivePlan(x.plan, freeMode), usd: r6(Number(x.usd)) })),
	};
}

// ------------------------------------------------------------------ learners

type UserRecord = typeof user.$inferSelect;
type SubRecord = typeof subscriptions.$inferSelect;

async function lastActive(db: Db, ids: string[]): Promise<Map<string, Date>> {
	if (ids.length === 0) return new Map();
	const list = sql.join(ids.map((id) => sql`${id}`), sql`, `);
	const r = await rows<{ user_id: string; at: string | Date }>(
		db,
		sql`select user_id, max(at) as at from (
				select user_id, created_at as at from events where user_id in (${list}) and name not in (${sql.join(NOT_ACTIVITY.map((n) => sql`${n}`), sql`, `)})
				union all select c.user_id, m.created_at from chat_messages m join chats c on c.id = m.chat_id where c.user_id in (${list})
				union all select user_id, updated_at from section_progress where user_id in (${list})
			) a group by user_id`,
	);
	return new Map(r.map((x) => [x.user_id, new Date(x.at)]));
}

async function usdThisPeriod(db: Db, env: Env, userId: string, now: Date): Promise<number> {
	const ent = await entitlement(db, env, userId, now);
	const start = ent.period?.start ?? new Date(now.getTime() - 30 * DAY_MS);
	const end = ent.period?.end ?? now;
	const [row] = await db
		.select({ total: sql<string>`coalesce(sum(${aiUsage.usd}), 0)` })
		.from(aiUsage)
		.where(and(eq(aiUsage.userId, userId), eq(aiUsage.ownKey, false), sql`${aiUsage.createdAt} >= ${iso(start)}::timestamptz`, sql`${aiUsage.createdAt} < ${iso(new Date(Math.max(end.getTime(), now.getTime())))}::timestamptz`));
	return Math.round(Number(row?.total ?? 0) * 1_000_000) / 1_000_000;
}

/** Add up figures by plan name; in free mode a learner on the trial row is on "free". */
function sumByPlan(entries: Array<[string, number]>, freeMode: boolean): Record<string, number> {
	const out: Record<string, number> = {};
	for (const [plan, n] of entries) {
		const key = effectivePlan(plan, freeMode);
		out[key] = (out[key] ?? 0) + n;
	}
	return out;
}

function rowOf(u: UserRecord, sub: SubRecord | undefined, last: Date | undefined, usd: number, freeMode = false): AdminUserRow {
	return {
		id: u.id,
		name: u.name,
		email: u.email,
		role: (u.role ?? "").split(",").includes("admin") ? "admin" : "learner",
		plan: effectivePlan(sub?.plan, freeMode),
		status: sub?.status ?? "trialing",
		createdAt: u.createdAt.toISOString(),
		lastActiveAt: last ? last.toISOString() : null,
		usdThisPeriod: usd,
		banned: u.banned === true,
	};
}

const encodeCursor = (createdAt: Date, id: string) => Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
function decodeCursor(raw: string | undefined): { at: string; id: string } | null {
	if (!raw) return null;
	try {
		const [at, id] = Buffer.from(raw, "base64url").toString().split("|");
		if (!at || !id || !Number.isFinite(Date.parse(at))) return null;
		return { at, id };
	} catch {
		return null;
	}
}

export async function listUsers(
	db: Db,
	env: Env,
	query: { q?: string; plan?: string; cursor?: string },
	now: Date,
): Promise<{ items: AdminUserRow[]; nextCursor: string | null }> {
	const conditions: SQL[] = [];
	const q = query.q?.trim();
	if (q) {
		const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
		conditions.push(sql`(${user.email} ilike ${like} or ${user.name} ilike ${like})`);
	}
	if (query.plan) {
		// With pricing off a learner who is not on a paid, own key or unlimited plan is on "free".
		if (!env.PRICING && query.plan === "free") conditions.push(sql`coalesce(${subscriptions.plan}, 'trial') in ('trial', 'free')`);
		else if (!env.PRICING && query.plan === "trial") conditions.push(sql`false`);
		else conditions.push(sql`coalesce(${subscriptions.plan}, 'trial') = ${query.plan}`);
	}
	const cursor = decodeCursor(query.cursor);
	if (cursor) conditions.push(sql`(${user.createdAt}, ${user.id}) < (${cursor.at}::timestamptz, ${cursor.id})`);

	const found = await db
		.select({ u: user, s: subscriptions })
		.from(user)
		.leftJoin(subscriptions, eq(subscriptions.userId, user.id))
		.where(conditions.length ? and(...conditions) : undefined)
		.orderBy(desc(user.createdAt), desc(user.id))
		.limit(PAGE_SIZE + 1);

	const page = found.slice(0, PAGE_SIZE);
	const last = await lastActive(db, page.map((r) => r.u.id));
	const spent = await Promise.all(page.map((r) => usdThisPeriod(db, env, r.u.id, now)));
	const items = page.map((r, i) => rowOf(r.u, r.s ?? undefined, last.get(r.u.id), spent[i]!, !env.PRICING));
	const tail = page[page.length - 1];
	return { items, nextCursor: found.length > PAGE_SIZE && tail ? encodeCursor(tail.u.createdAt, tail.u.id) : null };
}

export async function userDetail(db: Db, env: Env, id: string, now: Date): Promise<AdminUserDetail | null> {
	const [found] = await db.select({ u: user, s: subscriptions }).from(user).leftJoin(subscriptions, eq(subscriptions.userId, user.id)).where(eq(user.id, id)).limit(1);
	if (!found) return null;
	const [last, spent, ent, trackRows, doneRows, eventRows] = await Promise.all([
		lastActive(db, [id]),
		usdThisPeriod(db, env, id, now),
		entitlement(db, env, id, now),
		db.select({ id: tracks.id, title: tracks.title, definition: tracks.definition }).from(tracks).where(and(eq(tracks.userId, id), sql`${tracks.archivedAt} is null`)).orderBy(tracks.createdAt),
		db.select({ trackId: sectionProgress.trackId, n: count() }).from(sectionProgress).where(and(eq(sectionProgress.userId, id), eq(sectionProgress.done, true))).groupBy(sectionProgress.trackId),
		db.select().from(events).where(eq(events.userId, id)).orderBy(desc(events.createdAt), desc(events.id)).limit(100),
	]);
	const done = new Map(doneRows.map((r) => [r.trackId, Number(r.n)]));
	return {
		...rowOf(found.u, found.s ?? undefined, last.get(id), spent, !env.PRICING),
		timeZone: found.u.timeZone,
		budget: ent.publicBudget,
		budgetUsd: ent.budgetUsd,
		tracks: trackRows.map((t) => {
			const sections = (t.definition as { sections?: unknown[] }).sections;
			return { id: t.id, title: t.title, done: done.get(t.id) ?? 0, total: Array.isArray(sections) ? sections.length : 0 };
		}),
		events: eventRows.map((r) => ({ id: r.id, name: r.name, props: r.props, platform: r.platform, at: r.createdAt.toISOString() })),
	};
}

export interface UserPatch {
	plan?: "trial" | "steady" | "daily" | "own_key" | "unlimited" | "free";
	role?: "learner" | "admin";
	banned?: boolean;
	profileBlocked?: boolean;
}

export type PatchResult = { ok: true } | { ok: false; status: 400 | 404; error: string };

export async function patchUser(db: Db, actorId: string, id: string, patch: UserPatch, now: Date): Promise<PatchResult> {
	const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.id, id)).limit(1);
	if (!existing) return { ok: false, status: 404, error: "No such learner" };
	if (id === actorId && (patch.banned === true || patch.role === "learner")) {
		return { ok: false, status: 400, error: "You cannot lock yourself out. Ask another admin." };
	}

	if (patch.plan !== undefined) {
		const [before] = await db.select().from(subscriptions).where(eq(subscriptions.userId, id)).limit(1);
		const values = {
			plan: patch.plan,
			interval: null,
			status: patch.plan === "trial" ? "trialing" : "active",
			startedAt: now,
			currentPeriodStart: null,
			currentPeriodEnd: null,
			cancelAtPeriodEnd: false,
			updatedAt: now,
		};
		await db.insert(subscriptions).values({ userId: id, ...values }).onConflictDoUpdate({ target: subscriptions.userId, set: values });
		await track(db, { userId: id, name: "plan_changed", props: { from: before?.plan ?? "trial", to: patch.plan, by: "admin" } });
	}
	if (patch.role !== undefined) await db.update(user).set({ role: patch.role, updatedAt: now }).where(eq(user.id, id));
	if (patch.banned !== undefined) {
		await db
			.update(user)
			.set({ banned: patch.banned, banReason: patch.banned ? "Disabled by an admin" : null, banExpires: null, updatedAt: now })
			.where(eq(user.id, id));
		if (patch.banned) await db.delete(session).where(eq(session.userId, id));
	}
	if (patch.profileBlocked !== undefined) {
		await db
			.insert(publicProfiles)
			.values({ userId: id, blocked: patch.profileBlocked })
			.onConflictDoUpdate({ target: publicProfiles.userId, set: { blocked: patch.profileBlocked, updatedAt: now } });
	}
	return { ok: true };
}

// ------------------------------------------------------------------ invite requests

const inviteOf = (r: typeof inviteRequests.$inferSelect): AdminInviteRequest => ({
	id: r.id,
	email: r.email,
	note: r.note,
	status: r.status === "invited" || r.status === "dismissed" ? r.status : "open",
	createdAt: r.createdAt.toISOString(),
});

export async function listInviteRequests(db: Db): Promise<AdminInviteRequest[]> {
	const found = await db.select().from(inviteRequests).orderBy(desc(inviteRequests.createdAt)).limit(500);
	return found.map(inviteOf);
}

export async function handleInviteRequest(db: Db, id: string, status: "invited" | "dismissed", now: Date): Promise<AdminInviteRequest | null> {
	const [row] = await db.update(inviteRequests).set({ status, handledAt: now }).where(eq(inviteRequests.id, id)).returning();
	return row ? inviteOf(row) : null;
}
