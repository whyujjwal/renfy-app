/** Words and small rules for the lesson screen. Pure. */
import type { ChatPurpose, TranscriptItem } from "@renfy/core/contract";

export const CONFIDENCE: ReadonlyArray<{ value: 1 | 2 | 3; label: string }> = [
	{ value: 1, label: "Not sure" },
	{ value: 2, label: "Fairly sure" },
	{ value: 3, label: "Very sure" },
];

export const VERDICT_LABEL = { got: "Got it", shaky: "Shaky", lost: "Lost" } as const;

export const VERDICT_LINE = {
	got: "You had this. It will come back later, a little further out.",
	shaky: "Some of it was there. It will come back sooner.",
	lost: "This one slipped away. It will come back soon, and that is normal.",
} as const;

export const OUTCOME_LABEL = {
	solved: "Solved",
	solvedWithHints: "Solved with hints",
	movedOn: "Moved on",
	surrendered: "Not this time",
	dismissed: "Set aside",
} as const;

/** Which tools ask a graded question (confidence and "I don't know" apply). */
export function isGraded(tool: string): boolean {
	return tool === "probe" || tool === "quiz";
}

/** Check questions wait behind a button; predict questions (and the rest) are open. */
export function isCheckStage(item: Extract<TranscriptItem, { type: "question" }>): boolean {
	return item.tool === "quiz" && item.stage === "check";
}

/** "Set 2 of 3" from the Today route param, or null. */
export function setLabel(param: string | undefined): string | null {
	const n = Number(param);
	return n === 1 || n === 2 || n === 3 ? `Set ${n} of 3` : null;
}

/** The text on the lesson bar's finish button, by what the chat is for. */
export function finishLabel(purpose: ChatPurpose, problem: boolean): string | null {
	if (purpose === "lesson") return problem ? "Finish problem" : "Finish section";
	if (purpose === "review") return "Finish review";
	if (purpose === "workout") return "Finish practice";
	return null;
}

/** The status line under the transcript while the tutor works. */
export function statusLine(status: "thinking" | "searching" | "writing" | null): string {
	if (status === "searching") return "The tutor is looking something up";
	if (status === "writing") return "The tutor is writing";
	return "The tutor is thinking";
}

export function answerText(answer: string | string[]): string {
	return Array.isArray(answer) ? answer.join(", ") : answer;
}

/** Show the option label the learner picked rather than its stored value. */
export function labelsFor(item: Extract<TranscriptItem, { type: "question" }>, answer: string | string[]): string {
	const values = Array.isArray(answer) ? answer : [answer];
	return values.map((v) => item.options?.find((o) => o.value === v)?.label ?? v).join(", ");
}

const GREEK: Record<string, string> = {
	alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω", Delta: "Δ", Sigma: "Σ", Omega: "Ω",
};
const SYMBOLS: Record<string, string> = {
	cdot: "·", times: "×", le: "≤", leq: "≤", ge: "≥", geq: "≥", neq: "≠", approx: "≈", infty: "∞", to: "→", rightarrow: "→", in: "∈", sum: "Σ", prod: "Π", int: "∫", partial: "∂", nabla: "∇", pm: "±", ldots: "...", dots: "...", top: "ᵀ",
};
const SUPER: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", n: "ⁿ", T: "ᵀ" };

/** TeX to readable plain text: enough for the common cases (roots, fractions, powers, Greek letters). */
export function mathToText(tex: string): string {
	let t = tex;
	for (let i = 0; i < 4; i++) {
		t = t.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)");
	}
	t = t
		.replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, "$1")
		.replace(/\\left|\\right|\\,|\;|\\!/g, "")
		.replace(/\\([A-Za-z]+)/g, (m, name: string) => GREEK[name] ?? SYMBOLS[name] ?? m.slice(1))
		.replace(/\^\{?([0-9nT])\}?/g, (_m, c: string) => SUPER[c] ?? `^${c}`)
		.replace(/\^\{([^{}]*)\}/g, "^($1)")
		.replace(/_\{([^{}]*)\}/g, "_$1")
		.replace(/[{}]/g, "");
	return t.trim();
}

/** Characters that mean something to Markdown, escaped so plain math text stays plain. */
function escapeMd(text: string): string {
	return text.replace(/([\\`*_~[\]])/g, "\\$1");
}

/**
 * The tutor writes math with $...$ and $$...$$; a phone has no math renderer here,
 * so show it as readable text (display math as its own block). Fenced code is left alone.
 */
export function prepareMarkdown(src: string): string {
	const parts = src.split(/(```[\s\S]*?```)/g);
	return parts
		.map((part, i) => {
			if (i % 2 === 1) return part;
			return part
				.replace(/\$\$([\s\S]+?)\$\$/g, (_m, body: string) => `\n\n**${escapeMd(mathToText(body))}**\n\n`)
				.replace(/(?<![\\$\w])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?![\w$])/g, (_m, body: string) => escapeMd(mathToText(body)));
		})
		.join("");
}
