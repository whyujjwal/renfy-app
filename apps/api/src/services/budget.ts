/**
 * What a learner may spend, what they have spent, and whether new work is let in.
 * Learners only ever see PublicBudget (percentages and dates); dollars stay here.
 *
 * Rules (the old hosted mode, kept):
 *   ok       spent is below the period's budget
 *   used     spent has reached the budget: a lesson already in progress may finish,
 *            nothing new starts (new chat, track design)
 *   stopped  spent has reached budget + finish allowance: nothing at all
 * "In progress" means the learner has spoken in the chat and it was active within the grace window.
 */
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { budgetNotice, type BudgetNotice, type BudgetState, type PublicBudget } from "@renfy/core/budget";
import { effectivePlan, periodFor, type Plan } from "@renfy/core/plans";
import { aiUsage, chats, events, subscriptions, user, type Db } from "@renfy/db";
import type { Env } from "../env.ts";
import { track } from "../lib/events.ts";
import { dayAndMonth, isValidTimeZone } from "../lib/time.ts";

export type AdmitWork = "turn" | "design" | "judge" | "graph" | "cards" | "note";

export interface Entitlement {
	plan: Plan;
	/** Dollars of AI in the current period; null = no Renfy limit. */
	budgetUsd: number | null;
	spentUsd: number;
	period: { start: Date; end: Date } | null;
	state: BudgetState;
	publicBudget: PublicBudget;
}

export type Admission =
	| { ok: true }
	| { ok: false; status: 402; code: "budget_used" | "budget_unavailable"; notice: BudgetNotice };

const OWNER = "Renfy";

/** The calm notice, worded for a hosted service: where to go, not whom to ask. */
function noticeFor(plan: Plan, state: BudgetState, ended: boolean, comesBack: string | null): BudgetNotice {
	const base = budgetNotice({ plan, ended, comesBack, ownerName: OWNER, state });
	if (state === "unavailable") return { ...base, ask: "Please try again in a little while." };
	if (plan === "free") return base;
	if (plan === "trial") return { ...base, ask: "To keep going, choose a plan in Settings." };
	if (plan === "daily") return { ...base, ask: "If you need more before then, write to us from Settings." };
	return { ...base, ask: "To keep going now, move up to Daily in Settings." };
}

export function budgetStateOf(spentUsd: number, budgetUsd: number | null, allowanceUsd: number): BudgetState {
	if (budgetUsd === null) return "ok";
	if (spentUsd >= budgetUsd + allowanceUsd) return "stopped";
	if (spentUsd >= budgetUsd) return "used";
	return "ok";
}

export async function entitlement(db: Db, env: Env, userId: string, now: Date): Promise<Entitlement> {
	const [[sub], [u]] = await Promise.all([
		db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
		db.select({ createdAt: user.createdAt, timeZone: user.timeZone }).from(user).where(eq(user.id, userId)).limit(1),
	]);
	if (!u) throw new Error(`no learner ${userId}`);
	const tz = isValidTimeZone(u.timeZone) ? u.timeZone : "UTC";
	const freeMode = !env.PRICING;
	const plan = effectivePlan(sub?.plan, freeMode);
	// A learner's subscription row starts on the day they sign up, so free refills monthly from sign-up.
	const anchor = (sub?.startedAt ?? u.createdAt).toISOString();
	const cfg = { budgets: env.PLAN_BUDGETS, trialDays: env.TRIAL_DAYS };
	const p = periodFor(plan, anchor, now.getTime(), cfg);

	// A paid plan with Stripe period dates follows Stripe's calendar, not ours.
	let start = p.start;
	let end = p.end;
	if ((plan === "steady" || plan === "daily") && sub?.currentPeriodStart && sub.currentPeriodEnd && sub.currentPeriodEnd > now) {
		start = sub.currentPeriodStart.getTime();
		end = sub.currentPeriodEnd.getTime();
	}

	const budgetUsd = p.budgetUsd;
	let spentUsd = 0;
	if (budgetUsd !== null) {
		const [row] = await db
			.select({ total: sql<string>`coalesce(sum(${aiUsage.usd}), 0)` })
			.from(aiUsage)
			.where(
				and(
					eq(aiUsage.userId, userId),
					eq(aiUsage.ownKey, false),
					gte(aiUsage.createdAt, new Date(start)),
					Number.isFinite(end) ? lt(aiUsage.createdAt, new Date(end)) : undefined,
				),
			);
		spentUsd = Number(row?.total ?? 0);
	}

	const state = budgetStateOf(spentUsd, budgetUsd, env.FINISH_ALLOWANCE_USD);
	const period = budgetUsd === null ? null : { start: new Date(start), end: new Date(end) };
	const refills = plan === "steady" || plan === "daily" || plan === "free";
	const comesBack = refills && period ? dayAndMonth(period.end, tz) : null;
	const publicBudget: PublicBudget = {
		state,
		plan,
		// Free mode lets everyone bring their own AI, so the two-model lock never applies there.
		locked: !freeMode && plan !== "own_key",
		percentUsed: budgetUsd === null ? null : budgetUsd <= 0 ? 100 : Math.min(100, Math.round((spentUsd / budgetUsd) * 100)),
		comesBack,
		ownerName: OWNER,
		...(plan === "trial" && !p.ended && period ? { trialEnds: dayAndMonth(new Date(period.end.getTime() - 1), tz) } : {}),
		...(state !== "ok" ? { notice: noticeFor(plan, state, p.ended, comesBack) } : {}),
	};
	return { plan, budgetUsd, spentUsd, period, state, publicBudget };
}

/** True when the learner has spoken in this chat and it was active within the grace window. */
async function inProgress(db: Db, env: Env, userId: string, chatId: string, now: Date): Promise<boolean> {
	const [row] = await db
		.select({ lastLearnerAt: chats.lastLearnerAt, updatedAt: chats.updatedAt })
		.from(chats)
		.where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
		.limit(1);
	if (!row?.lastLearnerAt) return false;
	return now.getTime() - row.updatedAt.getTime() <= env.SESSION_GRACE_MINUTES * 60_000;
}

/**
 * Record `budget_paused` the first time a billing period runs out. Safe to call as often as you like:
 * it looks for an earlier one inside the same period first. Never throws.
 */
export async function notePaused(db: Db, env: Env, userId: string, now: Date): Promise<void> {
	try {
		const ent = await entitlement(db, env, userId, now);
		if (ent.state === "ok" || !ent.period) return;
		const [seen] = await db
			.select({ id: events.id })
			.from(events)
			.where(and(eq(events.userId, userId), eq(events.name, "budget_paused"), gte(events.createdAt, ent.period.start)))
			.limit(1);
		if (!seen) await track(db, { userId, name: "budget_paused", props: { plan: ent.plan, state: ent.state } });
	} catch (err) {
		console.error("[budget] could not note a paused budget:", err instanceof Error ? err.message : err);
	}
}

/**
 * May this learner start this piece of AI work now? A "turn" or "judge" with a `chatId` of a
 * session in progress is the only work let through once the budget is used.
 */
export async function admit(
	db: Db,
	env: Env,
	userId: string,
	work: AdmitWork,
	opts: { chatId?: string },
	now: Date,
): Promise<Admission> {
	try {
		const ent = await entitlement(db, env, userId, now);
		if (ent.state === "ok") return { ok: true };
		await notePaused(db, env, userId, now);
		const notice = ent.publicBudget.notice!;
		if (ent.state === "used" && work !== "design" && opts.chatId && (await inProgress(db, env, userId, opts.chatId, now))) return { ok: true };
		return { ok: false, status: 402, code: "budget_used", notice };
	} catch (err) {
		console.error("[budget] could not work out the budget:", err instanceof Error ? err.message : err);
		return { ok: false, status: 402, code: "budget_unavailable", notice: noticeFor("trial", "unavailable", false, null) };
	}
}
