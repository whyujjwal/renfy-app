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
	own_key: "Your own key",
	unlimited: "Unlimited",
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

/** Whether a plan button should be shown: not the current plan, and Stripe is on. */
export function showPlanButton(b: Pick<BillingView, "plan" | "stripeEnabled">, id: string): boolean {
	return b.stripeEnabled && canCheckout(id) && b.plan !== id && b.plan !== "unlimited";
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
