import type { BillingView } from "@renfy/core/contract";
import type { PlanFact } from "@renfy/core/pricing";
import { MIN_PASSWORD } from "@/lib/auth-errors";

export const SECTIONS = [
	// You
	{ id: "account", label: "Account" },
	{ id: "profile", label: "Profile" },
	// How the app works for you
	{ id: "appearance", label: "Appearance" },
	{ id: "keyboard", label: "Keyboard" },
	{ id: "dictation", label: "Dictation" },
	// The tutor and the AI behind it
	{ id: "tutor", label: "Tutor" },
	{ id: "connections", label: "Connections" },
	{ id: "computer", label: "My computer" },
	// Money and your records
	{ id: "billing", label: "Plan and billing" },
	{ id: "data", label: "Your data" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

/** The headings the section list is grouped under, in order. */
export const SECTION_GROUPS: readonly { label: string; ids: readonly SectionId[] }[] = [
	{ label: "You", ids: ["account", "profile"] },
	{ label: "The app", ids: ["appearance", "keyboard", "dictation"] },
	{ label: "The tutor and AI", ids: ["tutor", "connections", "computer"] },
	{ label: "Your records", ids: ["billing", "data"] },
];

/** The section list as groups, without the sections that are off (billing while Renfy is free). No group is left empty. */
export function groupedSections(pricing: boolean): { label: string; sections: { id: SectionId; label: string }[] }[] {
	const shown = sectionsFor(pricing);
	return SECTION_GROUPS.map((g) => ({ label: g.label, sections: shown.filter((s) => g.ids.includes(s.id)).map((s) => ({ id: s.id, label: s.label })) })).filter((g) => g.sections.length > 0);
}

/** The sections to list. With pricing off (Renfy is free) there is no Plan and billing section. */
export function sectionsFor(pricing: boolean): readonly (typeof SECTIONS)[number][] {
	return SECTIONS.filter((s) => pricing || s.id !== "billing");
}

/** `/settings` is Account; an unknown name, or billing while pricing is off, is not a section. */
export function sectionOf(param: string[] | undefined, pricing = true): SectionId | null {
	const first = param?.[0];
	if (first === undefined) return "account";
	if (param!.length > 1) return null;
	return sectionsFor(pricing).find((s) => s.id === first)?.id ?? null;
}

export const DELETE_PHRASE = "delete my account";
export function confirmsDelete(typed: string): boolean {
	return typed.trim().toLowerCase() === DELETE_PHRASE;
}

export { MIN_PASSWORD };
/** Null when the new password can be sent. */
export function passwordProblem(current: string, next: string): string | null {
	if (current === "") return "Enter your current password.";
	if (next.length < MIN_PASSWORD) return `Use a new password with at least ${MIN_PASSWORD} characters.`;
	if (next.length > 128) return "That password is too long. Use 128 characters or fewer.";
	if (next === current) return "Choose a password that is different from the current one.";
	return null;
}

/** What the address will look like. */
/** Where a public page lives, as a person reads it: "renfy.org/u/maya". `site` is this site's own address (`siteUrl()`). */
export function profileAddress(handle: string, site: string): string {
	const h = handle.trim().replace(/^@/, "").toLowerCase();
	const host = site.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
	return `${host}/u/${h === "" ? "your-name" : h}`;
}

export function priceLine(plan: PlanFact, interval: "month" | "year"): { main: string; note: string | null } {
	if (plan.id === "trial") return { main: "Free", note: "for 7 days" };
	if (interval === "year" && plan.yearly !== null) {
		return { main: `$${plan.yearly} a year`, note: `$${Math.round((plan.yearly / 12) * 100) / 100} a month, billed once a year` };
	}
	return { main: `$${plan.monthly} a month`, note: null };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "12 December 2026" from an ISO time, in UTC so server and browser agree. */
export function longDate(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const PLAN_NAMES: Record<BillingView["plan"], string> = { trial: "Free trial", steady: "Steady", daily: "Daily", own_key: "Your own AI", unlimited: "Unlimited", free: "Free" };
export function planName(plan: BillingView["plan"]): string {
	return PLAN_NAMES[plan];
}

/** One calm sentence about where the plan stands. */
export function planSentence(b: BillingView): string {
	const name = planName(b.plan);
	const end = b.periodEnd ? longDate(b.periodEnd) : "";
	if (b.plan === "unlimited") return "You have an unlimited plan.";
	if (b.plan === "free") return "Renfy is free for you.";
	if (b.plan === "trial") {
		if (b.status === "canceled") return "Your free trial has ended.";
		return b.budget.trialEnds ? `You are on the free trial. It ends ${b.budget.trialEnds}.` : "You are on the free trial.";
	}
	if (b.status === "past_due") return `Your ${name} plan has a payment that did not go through. Open billing to fix it.`;
	if (b.status === "canceled") return `Your ${name} plan has ended.`;
	if (b.cancelAtPeriodEnd && end) return `You are on ${name}. It ends on ${end} and will not renew.`;
	if (end) return `You are on ${name}${b.interval === "year" ? ", paid yearly" : ""}. It renews on ${end}.`;
	return `You are on ${name}.`;
}

/** Hand a string to the browser as a file. */
export function downloadText(name: string, text: string, type: string): void {
	const url = URL.createObjectURL(new Blob([text], { type }));
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The error text from an API call, in the API's own plain words. */
export function errorText(e: unknown, fallback = "Something went wrong. Please try again."): string {
	const m = e instanceof Error ? e.message : "";
	return m && !/^Request failed/.test(m) && !/fetch/i.test(m) ? m : fallback;
}
