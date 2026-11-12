/** What the learner is told about their monthly tutoring. Client-safe: types and words only, never dollars. */
export type BudgetState = "ok" | "used" | "stopped" | "unavailable";

export interface BudgetNotice {
	title: string;
	body: string;
	/** The last sentence: who to ask and for what. */
	ask: string;
}

export interface PublicBudget {
	state: BudgetState;
	plan: string;
	/** True when the owner's two models are the only ones allowed. */
	locked: boolean;
	/** Whole percent of this period's tutoring used, 0 to 100. Null when the plan has no limit. */
	percentUsed: number | null;
	/** "12 December", or null when there is no refill (own key, an ended or running trial). Free refills monthly. */
	comesBack: string | null;
	ownerName: string;
	/** "17 November": the last day of a running free trial. Absent otherwise. */
	trialEnds?: string;
	/** The two models this plan uses (provider:id), when locked. */
	models?: { tutor: string; helper: string };
	/** Present once tutoring is paused for new sessions. */
	notice?: BudgetNotice;
}

export function budgetNotice(input: { plan: string; ended: boolean; comesBack: string | null; ownerName: string; state: BudgetState }): BudgetNotice {
	const who = input.ownerName || "the person who invited you";
	if (input.state === "unavailable") {
		return { title: "Tutoring is not available right now", body: "Everything you've done is still here: you can read your lessons and see your progress.", ask: `Please tell ${who}.` };
	}
	const kept = "Everything you've done is still here: you can read your lessons and see your progress.";
	if (input.plan === "free") {
		const back = input.comesBack ? `Your free tutoring comes back on ${input.comesBack}. ` : "";
		return { title: "You've used this month's free tutoring", body: `${back}${kept}`, ask: "To keep going now, add your own AI in Settings, Connections, or use My computer." };
	}
	if (input.plan === "trial") {
		return input.ended
			? { title: "Your free trial has ended", body: kept, ask: `To keep going, ask ${who} to put you on a plan.` }
			: { title: "You've used your trial tutoring", body: kept, ask: `To keep going, ask ${who} to put you on a plan.` };
	}
	const back = input.comesBack ? `Your tutoring comes back on ${input.comesBack}. ` : "";
	const ask = input.plan === "daily" ? `If you need more before then, ask ${who}.` : `To keep going now, ask ${who} to move you up to Daily.`;
	return { title: "You've used this month's tutoring", body: `${back}${kept}`, ask };
}

const NOTICE_TITLES = ["You've used this month's free tutoring", "You've used this month's tutoring", "You've used your trial tutoring", "Your free trial has ended", "Tutoring is not available right now"];

/** The notice inside a refused send: the 402 body the transport throws verbatim, or the plain text a mid-turn stop leaves. */
export function parseBudgetRefusal(message: string | undefined): BudgetNotice | null {
	if (!message) return null;
	try {
		const body = JSON.parse(message) as { code?: unknown; notice?: BudgetNotice };
		if ((body.code === "budget_used" || body.code === "budget_unavailable") && body.notice && typeof body.notice.title === "string") return body.notice;
	} catch {
		// plain text
	}
	const title = NOTICE_TITLES.find((t) => message.startsWith(t));
	return title ? { title, body: message.slice(title.length).replace(/^\.\s*/, "").trim(), ask: "" } : null;
}
