import type { PublicBudget } from "@renfy/core/budget";
import type { BillingView, StudySettingsDto } from "@renfy/core/contract";

export const WORKOUT_MINUTES = [15, 30, 45, 60] as const;
export const WEEKLY_HOURS = [2, 3, 5, 7, 10, 15] as const;
export const THEMES = [
	{ value: "system", label: "Match my phone" },
	{ value: "light", label: "Light" },
	{ value: "dark", label: "Dark" },
] as const;

export const PLAN_NAMES: Record<BillingView["plan"], string> = {
	trial: "Free trial",
	steady: "Steady",
	daily: "Daily",
	own_key: "Your own AI",
	unlimited: "Unlimited",
	free: "Free",
};

export function planName(plan: string): string {
	return PLAN_NAMES[plan as BillingView["plan"]] ?? plan;
}

/** One sentence about where the plan stands, never money used. */
export function planSentence(b: Pick<BillingView, "plan" | "status" | "periodEnd" | "cancelAtPeriodEnd">, now: Date = new Date()): string {
	const name = planName(b.plan);
	const end = b.periodEnd ? new Date(b.periodEnd) : null;
	const date = end && !Number.isNaN(end.getTime()) ? end.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
	if (b.status === "past_due") return `${name}. The last payment did not go through. Manage your plan to fix it.`;
	if (b.status === "canceled") return `${name} has ended.`;
	if (b.plan === "free") return "Renfy is free for you.";
	if (b.plan === "trial") {
		if (end && end <= now) return "Your free trial has ended.";
		return date ? `Free trial, until ${date}.` : "Free trial.";
	}
	if (b.plan === "unlimited" || b.plan === "own_key") return `${name}.`;
	if (date) return b.cancelAtPeriodEnd ? `${name}. Ends on ${date}.` : `${name}. Renews on ${date}.`;
	return `${name}.`;
}

export function priceLine(plan: { monthly: number; yearly: number | null }, interval: "month" | "year"): string {
	if (interval === "year" && plan.yearly !== null) return `$${plan.yearly} a year`;
	return `$${plan.monthly} a month`;
}

export type Upgradable = "steady" | "daily" | "own_key";
export function canCheckout(id: string): id is Upgradable {
	return id === "steady" || id === "daily" || id === "own_key";
}

/** Whether a plan button should be shown: pricing is on, Stripe is on, and it is not the current plan. */
export function showPlanButton(b: Pick<BillingView, "plan" | "stripeEnabled">, id: string, pricing = true): boolean {
	return pricing && b.stripeEnabled && canCheckout(id) && b.plan !== id && b.plan !== "unlimited";
}

/** Plans, prices and the key box show only while pricing is on. While Renfy is free there is nothing to buy. */
export function billingVisible(pricing: boolean): boolean {
	return pricing;
}

/** The words of the tutoring meter. Null when the learner has no limit from Renfy. Percent and dates only. */
export function meterWords(budget: PublicBudget): { title: string; sentence: string } | null {
	if (budget.percentUsed === null) return null;
	const trial = budget.plan === "trial";
	const title = budget.plan === "free" ? "This month's free tutoring" : trial ? "Tutoring in your trial" : "Tutoring this month";
	const sentence = budget.comesBack
		? `${budget.percentUsed}% used. Comes back ${budget.comesBack}.`
		: trial && budget.trialEnds
			? `${budget.percentUsed}% used. Your trial ends ${budget.trialEnds}.`
			: `${budget.percentUsed}% used.`;
	return { title, sentence };
}

export function settingsPatch(before: StudySettingsDto, key: keyof StudySettingsDto, value: unknown): Partial<StudySettingsDto> | null {
	return before[key] === value ? null : ({ [key]: value } as Partial<StudySettingsDto>);
}

export function keyError(raw: string): string | null {
	const k = raw.trim();
	if (k.length < 20) return "That key looks too short. Paste the whole key.";
	if (k.length > 300) return "That key looks too long.";
	return null;
}

export function last4Line(last4: string | null): string {
	return last4 ? `Saved key ends in ${last4}.` : "No key saved.";
}

/** Delete account needs the learner to type this word. */
export const DELETE_WORD = "delete";
export function deleteReady(typed: string): boolean {
	return typed.trim().toLowerCase() === DELETE_WORD;
}

/** The Your own AI row in Settings: what it is, and whether it needs a plan. */
export function ownAiRow(pricing: boolean): { title: string; detail: string } {
	return {
		title: "Your own AI",
		detail: pricing ? "Run the tutor on your own keys or your own computer. Needs the Your own AI plan." : "Renfy is free. You can also run the tutor on your own keys or your own computer.",
	};
}
