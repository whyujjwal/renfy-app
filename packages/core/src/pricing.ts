/**
 * The plan facts shown on the public pricing page, in one place. No imports:
 * the gateway loads this file directly (Node, no build). Prices are the
 * owner's approved ones; nothing here charges anyone (payments do not exist
 * yet), and session counts are estimates, always worded "about".
 */

export type PricingSetting = "off" | "on";

/** `RENFY_PRICING`: off (the default) hides the pricing page, the teaser and the nav link. */
export function parsePricing(value: string | undefined): PricingSetting {
	const v = (value ?? "").trim().toLowerCase();
	if (v === "" || v === "off") return "off";
	if (v === "on") return "on";
	throw new Error("RENFY_PRICING must be off or on.");
}

export interface PlanFact {
	id: "trial" | "steady" | "daily" | "own_key";
	name: string;
	/** Dollars a month. 0 for the trial. */
	monthly: number;
	/** Dollars a year, or null when there is no yearly price. */
	yearly: number | null;
	/** What you get, in plain words. A session is about half an hour. */
	sessions: string;
	/** One line under the name. */
	for: string;
	points: string[];
	recommended?: boolean;
}

export const PLAN_FACTS: readonly PlanFact[] = [
	{
		id: "trial", name: "Free trial", monthly: 0, yearly: null,
		sessions: "about 4 half-hour sessions over 7 days",
		for: "Try it properly before you decide.",
		points: ["Every feature included", "A real tutor, on your own goal", "Keep everything you write"],
	},
	{
		id: "steady", name: "Steady", monthly: 19, yearly: 180,
		sessions: "about 15 half-hour sessions a month",
		for: "A few sessions a week, at your own pace.",
		points: ["Every feature included", "Everything you write is yours to keep", "Changing plan keeps your place"],
		recommended: true,
	},
	{
		id: "daily", name: "Daily", monthly: 39, yearly: 360,
		sessions: "about 30 half-hour sessions a month",
		for: "A session every day, with room to spare.",
		points: ["Every feature included", "Everything you write is yours to keep", "Changing plan keeps your place"],
	},
	{
		id: "own_key", name: "Your own AI", monthly: 7, yearly: 60,
		sessions: "no limit: you pay your AI provider directly",
		for: "For people who bring a key from any AI provider.",
		points: ["No limit from Renfy", "Any provider, and you choose the models", "Everything else is the same"],
	},
];

export function planFact(id: PlanFact["id"]): PlanFact {
	return PLAN_FACTS.find((p) => p.id === id)!;
}

/** What paying yearly saves over twelve months, in whole dollars. 0 when there is no yearly price. */
export function yearlySaving(p: PlanFact): number {
	return p.yearly === null ? 0 : p.monthly * 12 - p.yearly;
}

/** The biggest yearly saving across the plans, as a whole percent of twelve monthly payments (0 when none). */
export function bestYearlySavingPercent(plans: readonly PlanFact[] = PLAN_FACTS): number {
	let best = 0;
	for (const p of plans) {
		if (p.yearly === null || p.monthly <= 0) continue;
		best = Math.max(best, Math.floor((yearlySaving(p) / (p.monthly * 12)) * 100));
	}
	return best;
}

/** The yearly price per month, rounded to whole dollars. */
export function yearlyPerMonth(p: PlanFact): number | null {
	return p.yearly === null ? null : Math.round(p.yearly / 12);
}

export const PRICING_QUESTIONS: ReadonlyArray<{ q: string; a: string }> = [
	{ q: "Can I cancel?", a: "Yes, any time. You keep everything you have written and can download a full backup." },
	{ q: "What is a session?", a: "One sitting with the tutor, about half an hour: a lesson, a practice or a review. The numbers on this page are estimates: a long, busy session uses more than a short one." },
	{ q: "Which AI teaches me?", a: "A Claude model from Anthropic. A larger one teaches, a smaller one helps with checks and summaries." },
	{ q: "Is my data mine?", a: "Yes. Your notes, tracks and progress are yours, and you can download them all as a backup." },
	{ q: "Is the code open?", a: "Yes. Renfy is open source under the AGPL-3.0 licence." },
];
