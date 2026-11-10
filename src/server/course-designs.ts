/**
 * Course design jobs (Renfy): a learner asks for a course, a background run
 * researches and plans it, the learner reviews the plan and accepts it.
 *
 * Records are saved files (src/store/course-designs.ts), so a design survives
 * a page reload. The live runs sit in a registry on globalThis (Next compiles
 * each route as its own module instance). A record that says "running" but
 * has no live run was cut off by a restart and reads as failed.
 */
import { AUTH_PROVIDER_KEYS } from "../core/auth-keys.ts";
import { CLAUDE_CODE_PROVIDER } from "../core/contracts/claude-code.ts";
import { isCourseId, uniqueCourseCode, type CourseDefinition, type SectionProgress } from "../core/course.ts";
import { designFailureMessage, matchSections, parseDesignInput, planToCourse, type DesignInput } from "../core/course-design.ts";
import { providerKeyMissing } from "../core/settings.ts";
import { connectionBackgroundAllowed, isSubscriptionProvider } from "../agent/subscription-connections.ts";
import { runCourseDesigner } from "../agent/subagents/course-designer.ts";
import type { PiEngine } from "../agent/models.ts";
import type { ModelRole } from "../../config.ts";
import type { SearchProvider } from "../core/search.ts";
import { readDesign, writeDesign, type DesignRecord } from "../store/course-designs.ts";
import { readCourseProgressFor, readStoredCourse, writeCourseProgressFor, writeStoredCourse } from "../store/courses.ts";
import { admit, refusalText } from "./budget.ts";
import { resolveEngine } from "./chat-handler.ts";
import { availableCourses, newCourseId } from "./courses.ts";
import { providerKeyPresent } from "./keys.ts";
import { searchProvider } from "./search.ts";

export type { DesignRecord } from "../store/course-designs.ts";

/** At most this many designs run at once. */
const MAX_RUNNING = 2;
const ACTIVITY_LIMIT = 40;
const RESTARTED = "Renfy restarted while designing this track. Try again.";

export interface DesignDeps {
	run: typeof runCourseDesigner;
	/** The engine to design with, undefined when no model is chosen, or {error} when it can't run. */
	engine(): PiEngine | undefined | { error: string };
	search(): SearchProvider | null;
	now(): Date;
	newId(): string;
}

/** The live runs, by design id. */
interface DesignRegistry {
	runs: Map<string, AbortController>;
}

function registry(): DesignRegistry {
	const g = globalThis as typeof globalThis & { __renfyDesigns?: DesignRegistry };
	return (g.__renfyDesigns ??= { runs: new Map() });
}

/** The engine for a new design, or the plain reason it can't run (the job runner's gate). */
export function engineWithGate(role: ModelRole): PiEngine | undefined | { error: string } {
	const engine = resolveEngine(role);
	if (!engine) return undefined;
	const provider = engine.model.provider;
	const label = AUTH_PROVIDER_KEYS.find((p) => p.id === provider)?.label ?? provider;
	if (!providerKeyPresent(provider)) {
		if (provider === CLAUDE_CODE_PROVIDER) return { error: providerKeyMissing(provider, ["strong"]).error };
		if (isSubscriptionProvider(provider)) return { error: `Connect your ${label} account in Settings → AI first.` };
		return { error: `Add your ${label} key in Settings → AI first.` };
	}
	if (!connectionBackgroundAllowed(provider)) {
		return { error: `Allow background work for your ${label} sign-in in Settings → AI first.` };
	}
	return engine;
}

export const defaultDeps: DesignDeps = {
	run: runCourseDesigner,
	engine: () => engineWithGate("courseDesigner"),
	search: searchProvider,
	now: () => new Date(),
	newId: () => newCourseId("d", 8),
};

export type StartOutcome = { ok: true; design: DesignRecord } | { ok: false; status: 400 | 402 | 409 | 412; error: string };

/** A failure the route turns into a status code. */
export class DesignError extends Error {
	readonly status: 404 | 409;
	constructor(status: 404 | 409, message: string) {
		super(message);
		this.name = "DesignError";
		this.status = status;
	}
}

export function runningDesignCount(): number {
	return registry().runs.size;
}

function save(record: DesignRecord, now: Date): DesignRecord {
	const next = { ...record, updatedAt: now.toISOString() };
	writeDesign(next);
	return next;
}

function isEngineError(e: PiEngine | undefined | { error: string }): e is { error: string } {
	return e !== undefined && "error" in e;
}

export function startDesign(body: unknown, deps: DesignDeps = defaultDeps): StartOutcome {
	const b = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
	const input = parseDesignInput(b.input);
	if ("error" in input) return { ok: false, status: 400, error: input.error };
	let previous: { course: CourseDefinition; feedback: string } | undefined;
	let reviseCourseId: string | undefined;
	if (b.reviseCourseId !== undefined) {
		const old = isCourseId(b.reviseCourseId) ? readStoredCourse(b.reviseCourseId) : null;
		if (!old || old.origin !== "designed") return { ok: false, status: 400, error: "That track can't be changed here." };
		const feedback = typeof b.feedback === "string" ? b.feedback.trim().slice(0, 1000) : "";
		reviseCourseId = old.id;
		previous = { course: old, feedback };
	}
	if (b.reviseDesignId !== undefined) {
		// A change to a plan that isn't a saved course yet: the old plan comes from its design.
		const earlier = typeof b.reviseDesignId === "string" ? readDesign(b.reviseDesignId) : null;
		if (!earlier?.plan) return { ok: false, status: 400, error: "That plan can't be changed any more. Start over." };
		const feedback = typeof b.feedback === "string" ? b.feedback.trim().slice(0, 1000) : "";
		previous = { course: earlier.plan, feedback };
		// A second change to a plan that was itself a change to a saved course still replaces that course.
		reviseCourseId ??= earlier.reviseCourseId;
	}
	const engine = deps.engine();
	if (engine === undefined) return { ok: false, status: 412, error: "Choose a tutor model in Settings → AI first." };
	if (isEngineError(engine)) return { ok: false, status: 412, error: engine.error };
	const budgetRefusal = admit("design", false);
	if (budgetRefusal) return { ok: false, status: 402, error: refusalText(budgetRefusal) };
	if (runningDesignCount() >= MAX_RUNNING) {
		return { ok: false, status: 409, error: "Renfy is already designing two tracks. Wait for one to finish." };
	}

	const now = deps.now();
	const id = deps.newId();
	const record: DesignRecord = {
		id,
		status: "running",
		input,
		...(reviseCourseId ? { reviseCourseId } : {}),
		...(previous?.feedback ? { feedback: previous.feedback } : {}),
		activity: [],
		createdAt: now.toISOString(),
		updatedAt: now.toISOString(),
	};
	writeDesign(record);
	const controller = new AbortController();
	registry().runs.set(id, controller);
	void execute(id, input, previous, engine, controller, deps, reviseCourseId);
	return { ok: true, design: record };
}

/** The background run: activity lines as they come, then ready or error. */
async function execute(
	id: string,
	input: DesignInput,
	previous: { course: CourseDefinition; feedback: string } | undefined,
	engine: PiEngine,
	controller: AbortController,
	deps: DesignDeps,
	reviseCourseId?: string,
): Promise<void> {
	// Only a still-running record may be rewritten: a cancel must stay cancelled.
	const update = (change: (r: DesignRecord) => DesignRecord): void => {
		const current = readDesign(id);
		if (current?.status === "running") save(change(current), deps.now());
	};
	try {
		const { plan } = await deps.run({
			input,
			...(previous ? { previous } : {}),
			engine,
			search: deps.search,
			signal: controller.signal,
			onActivity: (text) =>
				update((r) => ({ ...r, activity: [...r.activity, { at: deps.now().toISOString(), text }].slice(-ACTIVITY_LIMIT) })),
		});
		if (controller.signal.aborted) return;
		const others = availableCourses({ includeArchived: true }).filter((c) => c.id !== reviseCourseId);
		let course: CourseDefinition;
		try {
			course = planToCourse(plan, input, {
				id: reviseCourseId ?? newCourseId("c", 8),
				existingCodes: others.map((c) => c.code),
				now: deps.now(),
			});
		} catch (err) {
			throw new Error(`not a valid course: ${err instanceof Error ? err.message : String(err)}`);
		}
		// A revision keeps the course's original start date.
		const finished = reviseCourseId && previous?.course.createdAt ? { ...course, createdAt: previous.course.createdAt } : course;
		update((r) => ({ ...r, status: "ready", plan: finished }));
	} catch (err) {
		if (controller.signal.aborted) return;
		const reason = err instanceof Error ? err.message : String(err ?? "");
		// The raw reason stays in the server log; the learner gets a plain message.
		console.error(`[renfy] course design ${id} failed: ${reason}`);
		update((r) => ({ ...r, status: "error", error: designFailureMessage(reason) }));
	} finally {
		registry().runs.delete(id);
	}
}

/** One design. A "running" record with no live run was cut off by a restart. */
export function designById(id: string): DesignRecord | null {
	const record = readDesign(id);
	if (!record) return null;
	if (record.status === "running" && !registry().runs.has(id)) {
		return save({ ...record, status: "error", error: RESTARTED }, new Date());
	}
	return record;
}

/** Stop a running design. Returns the record, or null when there is no such design. */
export function cancelDesign(id: string): DesignRecord | null {
	const record = readDesign(id);
	if (!record) return null;
	if (record.status !== "running") return designById(id);
	registry().runs.get(id)?.abort();
	registry().runs.delete(id);
	return save({ ...record, status: "cancelled" }, new Date());
}

/**
 * Save a ready plan as a course. A new course is written as is. A revision
 * replaces the definition and moves progress to the matching sections.
 */
export function acceptDesign(id: string): CourseDefinition {
	const record = designById(id);
	if (!record) throw new DesignError(404, "No such design");
	if (record.status === "accepted") throw new DesignError(409, "This plan was already started as a track.");
	if (record.status !== "ready" || !record.plan) throw new DesignError(409, "This plan isn't ready yet.");
	const old = record.reviseCourseId ? readStoredCourse(record.reviseCourseId) : null;
	// The code is settled now, against the courses saved by now (a revision keeps its own).
	const taken = availableCourses({ includeArchived: true }).filter((c) => c.id !== record.reviseCourseId).map((c) => c.code);
	const code = old ? old.code : uniqueCourseCode(record.plan.code, taken);
	const course = { ...record.plan, code };
	writeStoredCourse(course);
	if (record.reviseCourseId) {
		// Progress follows a section to wherever the same title and material landed.
		const moved = old ? matchSections(old.sections, course.sections) : new Map<string, string>();
		const progress = readCourseProgressFor(course.id);
		const sections: Record<string, SectionProgress> = {};
		for (const [oldId, entry] of Object.entries(progress.sections)) {
			const to = moved.get(oldId);
			if (to) sections[to] = entry;
		}
		writeCourseProgressFor(course.id, { version: 1, sections });
	}
	save({ ...record, status: "accepted", courseId: course.id }, new Date());
	return course;
}
