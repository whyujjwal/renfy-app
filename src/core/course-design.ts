/**
 * COURSE DESIGN (Renfy): what a learner asks the course designer for, the
 * shape of the plan the designer must submit, the checks that keep it honest
 * (no invented links, no dangling material, no oversized plan), and the step
 * that turns an accepted plan into a saved course. Pure: no I/O.
 * (The agent run: src/agent/subagents/course-designer.ts; the background job
 * and its records: src/server/course-designs.ts.)
 */
import { Type, type Static } from "typebox";
import { MATERIAL_KINDS, parseCourseDefinition, uniqueCourseCode, type CourseDefinition, type CourseSection, type MaterialKind } from "./course.ts";

/** Longest plan the designer may submit, in sections across all units. */
export const MAX_PLAN_SECTIONS = 80;

/** What the learner tells the designer. */
export interface DesignInput {
	/** What they want to learn (3 to 300 characters). */
	goal: string;
	/** What they want to be able to do. */
	why?: string;
	/** What they already know. */
	background?: string;
	hoursPerWeek?: number;
	/** Links or books they already have. */
	haveMaterials?: string;
	/** Kinds of material they like, anything else the designer should know. */
	preferences?: string;
}

const TEXT_FIELDS = ["why", "background", "haveMaterials", "preferences"] as const;

/** Read a request body into a DesignInput, or say in plain words what is wrong. */
export function parseDesignInput(raw: unknown): DesignInput | { error: string } {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { error: "Say what you want to learn." };
	const r = raw as Record<string, unknown>;
	if (r.goal !== undefined && typeof r.goal !== "string") return { error: "Say what you want to learn." };
	const goal = typeof r.goal === "string" ? r.goal.trim() : "";
	if (goal === "") return { error: "Say what you want to learn." };
	if (goal.length < 3) return { error: "Say a little more about what you want to learn." };
	if (goal.length > 300) return { error: "Keep what you want to learn under 300 characters. You can add detail in the other boxes." };
	const input: DesignInput = { goal };
	for (const key of TEXT_FIELDS) {
		const value = r[key];
		if (value === undefined || value === null) continue;
		if (typeof value !== "string") return { error: "Those answers need to be text." };
		const text = value.trim();
		if (text === "") continue;
		if (text.length > 1000) return { error: "Keep each answer under 1000 characters." };
		input[key] = text;
	}
	const hours = r.hoursPerWeek;
	if (hours !== undefined && hours !== null) {
		if (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0 || hours > 80) {
			return { error: "Hours a week must be a number from 1 to 80." };
		}
		input.hoursPerWeek = hours;
	}
	return input;
}

// ─── the plan the designer submits ────────────────────────────────────────────

const materialSchema = Type.Object({
	id: Type.String({ minLength: 1, maxLength: 40, description: "A short id other parts of the plan point at, such as \"mml\"." }),
	title: Type.String({ minLength: 1, maxLength: 200 }),
	author: Type.Optional(Type.String({ maxLength: 200 })),
	url: Type.String({ description: "The page you found or opened. Never a link you did not see." }),
	kind: Type.Unsafe<MaterialKind>({ type: "string", enum: [...MATERIAL_KINDS] }),
	free: Type.Boolean({ description: "True when the learner can use it without paying." }),
	why: Type.String({ minLength: 1, maxLength: 240, description: "One sentence on why this material suits this learner." }),
});

const sectionSchema = Type.Object({
	title: Type.String({ minLength: 1, maxLength: 160 }),
	minutes: Type.Integer({ minimum: 5, maximum: 120, description: "Realistic study time for this section, 5 to 120." }),
	objectives: Type.Array(Type.String({ minLength: 1, maxLength: 300 }), {
		minItems: 1,
		maxItems: 5,
		description: "What the learner can do afterwards. Concrete and checkable.",
	}),
	materialId: Type.String({ description: "The id of one of the plan's materials." }),
	where: Type.String({ maxLength: 160, description: "Where to look: chapters, pages or timestamps." }),
	practice: Type.Optional(Type.String({ maxLength: 600, description: "An idea for practice problems." })),
});

const unitSchema = Type.Object({
	title: Type.String({ minLength: 1, maxLength: 160 }),
	sections: Type.Array(sectionSchema, { minItems: 1, maxItems: 12 }),
});

export const PLAN_SCHEMA = Type.Object({
	title: Type.String({ minLength: 3, maxLength: 80 }),
	code: Type.String({ pattern: "^[A-Za-z0-9]{2,8}$", description: "A short label for session titles, 2 to 8 letters or digits, such as \"LA\"." }),
	summary: Type.String({ maxLength: 400 }),
	materials: Type.Array(materialSchema, { minItems: 1, maxItems: 8 }),
	units: Type.Array(unitSchema, { minItems: 1, maxItems: 12 }),
});

export type PlanSubmission = Static<typeof PLAN_SCHEMA>;

/** A web address in one comparable form: lowercase host, no hash, no trailing slash. */
export function normalizeUrl(url: string): string {
	let u: URL;
	try {
		u = new URL(url.trim());
	} catch {
		return url.trim();
	}
	return `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`;
}

/**
 * Check a submitted plan against what the designer actually saw. Returns a
 * message for the model naming every problem (so one retry can fix them all),
 * or null when the plan is sound.
 */
export function validatePlan(plan: PlanSubmission, seen: ReadonlySet<string>): string | null {
	const problems: string[] = [];
	const ids = new Set<string>();
	for (const m of plan.materials) {
		if (ids.has(m.id)) problems.push(`Material id "${m.id}" is used twice. Give every material its own id.`);
		ids.add(m.id);
		if (!seen.has(normalizeUrl(m.url))) {
			problems.push(
				`Material "${m.id}" (${m.url}) was never returned by web_search or opened with web_fetch, so it cannot be trusted. ` +
					"Open it with web_fetch to check it, swap in a page you did see, or drop the material and every section that uses it.",
			);
		}
	}
	let total = 0;
	for (const unit of plan.units) {
		for (const section of unit.sections) {
			total++;
			if (!ids.has(section.materialId)) {
				problems.push(`Unit "${unit.title}", section "${section.title}" uses materialId "${section.materialId}", which is not in materials. Use one of: ${[...ids].join(", ") || "(none)"}.`);
			}
		}
	}
	if (total > MAX_PLAN_SECTIONS) {
		problems.push(`The plan has ${total} sections. The most allowed is ${MAX_PLAN_SECTIONS}. Cut it down, keeping the units that matter most for the learner's goal.`);
	}
	if (problems.length === 0) return null;
	return `The plan has ${problems.length === 1 ? "a problem" : "problems"}. Fix ${problems.length === 1 ? "it" : "all of them"} and call submit_course_plan again:\n${problems.map((p) => `- ${p}`).join("\n")}`;
}

/** Turn a checked plan into a saved course. Throws only if the plan is not a valid course. */
export function planToCourse(
	plan: PlanSubmission,
	input: DesignInput,
	opts: { id: string; existingCodes: readonly string[]; now: Date },
): CourseDefinition {
	const urlOf = new Map(plan.materials.map((m) => [m.id, m.url]));
	const sections: CourseSection[] = plan.units.flatMap((unit, u) =>
		unit.sections.map((s, i): CourseSection => {
			const url = urlOf.get(s.materialId);
			return {
				id: `${u + 1}.${i + 1}`,
				chapter: u + 1,
				chapterTitle: unit.title,
				title: s.title,
				isIntro: false,
				...(url ? { url } : {}),
				words: 0,
				minutes: s.minutes,
				objectives: s.objectives,
				where: s.where,
				materialId: s.materialId,
				...(s.practice ? { practice: s.practice } : {}),
			};
		}),
	);
	return parseCourseDefinition({
		id: opts.id,
		code: uniqueCourseCode(plan.code, opts.existingCodes),
		title: plan.title,
		url: plan.materials[0]?.url,
		summary: plan.summary,
		goal: input.goal,
		background: input.background,
		hoursPerWeek: input.hoursPerWeek,
		materials: plan.materials,
		sections,
		origin: "designed",
		createdAt: opts.now.toISOString(),
	});
}

/** Total study minutes of a course plan (sections without minutes count as zero). */
export function planMinutes(course: Pick<CourseDefinition, "sections">): number {
	return course.sections.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
}

/** Weeks the plan takes at the given hours a week (at least 1), or null with no hours. */
export function planWeeks(course: Pick<CourseDefinition, "sections">, hoursPerWeek: number | undefined): number | null {
	if (!hoursPerWeek || hoursPerWeek <= 0) return null;
	return Math.max(1, Math.ceil(planMinutes(course) / 60 / hoursPerWeek));
}

const PLAN_PROBLEM = "Renfy couldn't build a plan for this. Try again, or change what you asked for.";
const OTHER_PROBLEM = "Something went wrong while designing your course. Try again.";

/**
 * The plain message for a failed design run. Never repeats the provider's own
 * text (it can name keys or accounts); the server logs that instead.
 */
export function designFailureMessage(reason: string): string {
	const r = reason.toLowerCase();
	if (/never submitted|plan has (a problem|problems)|not a valid course/.test(r)) return PLAN_PROBLEM;
	if (/\b40[13]\b|invalid api key|invalid x-api-key|unauthori[sz]ed|authentication/.test(r)) {
		return "Your AI provider refused the key. Check it in Settings → AI.";
	}
	if (/\b402\b|insufficient|credit|quota|billing/.test(r)) {
		return "Your AI account is out of credit or over its limit. Check it with your provider.";
	}
	if (/\b429\b|rate.?limit/.test(r)) return "Your AI provider is busy right now. Try again in a minute.";
	if (/model.{0,40}not found|not found.{0,40}model|\b404\b.{0,60}model|model.{0,60}\b404\b|no such model/.test(r)) {
		return "The tutor model isn't available. Choose another in Settings → AI.";
	}
	if (/enotfound|econnrefused|etimedout|econnreset|fetch failed|aborterror|timed? ?out|timeout|network/.test(r)) {
		return "Renfy couldn't reach your AI provider. Check your internet and try again.";
	}
	return OTHER_PROBLEM;
}

function titleKey(title: string): string {
	return title.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Pair each old section with the new section that is the same one: same
 * title (case, spacing ignored) and same material, wherever it moved to.
 * Repeated titles pair one to one, the same position first. Old ids with no
 * partner are left out.
 */
export function matchSections(
	oldSections: readonly { id: string; title: string; materialId?: string }[],
	newSections: readonly { id: string; title: string; materialId?: string }[],
): Map<string, string> {
	const key = (s: { title: string; materialId?: string }) => `${titleKey(s.title)}\u0000${s.materialId ?? ""}`;
	const result = new Map<string, string>();
	const taken = new Set<string>();
	for (const o of oldSections) {
		const same = newSections.find((n) => n.id === o.id && key(n) === key(o));
		if (same) {
			result.set(o.id, same.id);
			taken.add(same.id);
		}
	}
	for (const o of oldSections) {
		if (result.has(o.id)) continue;
		const moved = newSections.find((n) => !taken.has(n.id) && key(n) === key(o));
		if (moved) {
			result.set(o.id, moved.id);
			taken.add(moved.id);
		}
	}
	return new Map(oldSections.filter((o) => result.has(o.id)).map((o) => [o.id, result.get(o.id)!]));
}
