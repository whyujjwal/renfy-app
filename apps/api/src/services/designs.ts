/**
 * Track designs: a learner says what they want to learn, a background job
 * researches it with Claude (web search + web fetch) and proposes a plan, the
 * learner reads it, asks for changes, and accepts it as a track.
 *
 * Everything here is scoped to one learner: another learner's design id is
 * simply "no such design" (null / not found), never a 403.
 *
 * Revising an existing track: startDesign with `reviseTrackId` designs a new
 * plan from that track's current plan, treating `goal` as what the learner
 * wants changed. Accepting it replaces the track's plan in place and carries
 * progress over for every section that is still there (same title and
 * material, wherever it moved to).
 */
import { and, eq, sql } from "drizzle-orm";
import {
	buildCourseView,
	parseCourseDefinition,
	uniqueCourseCode,
	type CourseDefinition,
	type CourseView,
} from "@renfy/core/course";
import {
	designFailureMessage,
	matchSections,
	normalizeUrl,
	planMinutes,
	planToCourse,
	planWeeks,
	PLAN_SCHEMA,
	validatePlan,
	type DesignInput,
	type PlanSubmission,
} from "@renfy/core/course-design";
import type { DesignBody, DesignView } from "@renfy/core/contract";
import { chats, jobs, sectionProgress, sectionReviews, trackDesigns, tracks, type Db } from "@renfy/db";
import { nowOf, type AnthropicLike, type AppDeps } from "../lib/deps.ts";
import { track } from "../lib/events.ts";
import { admit } from "./budget.ts";
import { recordUsage } from "./metering.ts";

export type DesignRow = typeof trackDesigns.$inferSelect;

export const SUBMIT_PLAN_TOOL = "submit_course_plan";
/** The most model calls one design may make. */
export const MAX_MODEL_CALLS = 24;
/** How long the sample design takes when no AI key is set up. */
export const SIMULATED_DELAY_MS = 3000;

// ---------------------------------------------------------------- prompts

export function designerSystemPrompt(): string {
	return `You are an expert curriculum designer and research librarian. A learner has told you what they want to learn. Your job is to find the best material on the web and turn it into a plan this learner can follow, week by week, and finish. Renfy calls a learning path a "track": in the title and summary say "track", never "course".

HOW TO RESEARCH
- Start with web_search. Search from several angles: the best free textbook, a well-regarded university course, the official documentation, the best video lectures, and a source for exercises.
- Open the promising pages with web_fetch. Read the table of contents, the syllabus or the lecture list, so your "where" notes point at real chapters, pages and timestamps.
- A search result only tells you a page exists. Open the pages you plan to build on.

CHOOSING MATERIAL
- Prefer free, high-quality, well-known sources: open textbooks, university courses, official documentation, and the best video lectures. Say whether each is free.
- Prefer sources with a clear structure (chapters, numbered lectures) so a section can point at a precise place.
- Use as few materials as does the job, never more than 8. Two or three strong ones beat eight scattered ones. When unsure about a source, leave it out.
- Match the kinds of material to what the learner prefers. With no preference, mix a main text with one lecture series or practice source. Include exercises when the subject needs practice.
- If the learner already has materials, build the plan around them first. Add others only to fill real gaps.

LINKS: THE RULE THAT MATTERS MOST
- A material's url must be a page that came back in web_search results or that you opened with web_fetch. Use the address of the page you saw.
- Never invent, guess or remember a link. If you cannot confirm it, do not use it. Renfy refuses a plan containing a link you did not see and sends you back to fix it.

SHAPING THE TRACK
- Order the units so prerequisites come first. If the learner's background is thin, start with a short unit that builds the missing foundation. If they already know something, skip it and say so in the summary.
- Fit the learner's hours per week. The total of all section minutes divided by their weekly hours is how many weeks the track takes. Aim for roughly 4 to 12 weeks at their pace unless the subject plainly needs longer. With no hours given, assume 4 a week.
- Each section is one sitting of 5 to 120 minutes of real study time. Split anything bigger.
- Each section has 1 to 5 objectives, each something the learner can do and check, starting with a verb: "Derive the normal equations for least squares", "Write a function that parses a CSV file". Never "Understand" or "Learn about".
- "where" says exactly where to look: "Chapter 2, sections 2.1 to 2.4", "Lecture 4, 0:00 to 45:00". Only name chapters, pages or timestamps you saw in the material.
- Add a practice idea to a section when there is a good exercise. Skip it when there is none.
- Use 1 to 12 units and at most 80 sections in total, named in plain words a learner would use.
- The title is 3 to 80 characters. The code is 2 to 8 letters or digits that start session names ("LA", "RUST", "ML101"). The summary is up to 400 characters: what the track covers, who it suits, roughly how long it takes at their pace, and anything left out.

REVISING A PLAN
- When you are given a plan to change, keep what works. Change only what the feedback asks for and what must follow from it. Keep the same material ids where you keep the same materials. You may reuse the links in the old plan without opening them again.

FINISHING
- Finish by calling ${SUBMIT_PLAN_TOOL} with the whole plan. A text reply does not submit anything.
- If ${SUBMIT_PLAN_TOOL} comes back with problems, fix every one and call it again.`;
}

function previousPlanText(course: CourseDefinition): string {
	const materials = course.materials
		.map((m) => `- ${m.id}: ${m.title}${m.author ? ` by ${m.author}` : ""} (${m.kind}, ${m.free ? "free" : "paid"}) ${m.url}`)
		.join("\n");
	const units = new Map<number, { title: string; lines: string[] }>();
	for (const s of course.sections) {
		const unit = units.get(s.chapter) ?? { title: s.chapterTitle, lines: [] };
		unit.lines.push(`  - ${s.id} ${s.title} (${s.minutes ?? "?"} min, ${s.materialId ?? "no material"}, ${s.where ?? "no place given"})`);
		units.set(s.chapter, unit);
	}
	const outline = [...units.entries()].map(([n, u]) => `Unit ${n}: ${u.title}\n${u.lines.join("\n")}`).join("\n");
	return `Title: ${course.title}\nCode: ${course.code}\nSummary: ${course.summary ?? ""}\n\nMaterials:\n${materials}\n\n${outline}`;
}

export function designerUserPrompt(input: DesignInput, previous?: { course: CourseDefinition; feedback: string }): string {
	const lines = [
		`What I want to learn: ${input.goal}`,
		input.why ? `What I want to be able to do: ${input.why}` : "",
		input.background ? `What I already know: ${input.background}` : "What I already know: (not said; assume a beginner in this subject)",
		input.hoursPerWeek ? `Hours a week I can study: ${input.hoursPerWeek}` : "Hours a week I can study: (not said; assume 4)",
		input.haveMaterials ? `Links or books I already have: ${input.haveMaterials}` : "",
		input.preferences ? `What I prefer: ${input.preferences}` : "",
	].filter(Boolean);
	if (!previous) return `${lines.join("\n")}\n\nDesign my track. Research first, then call ${SUBMIT_PLAN_TOOL}.`;
	return [
		lines.join("\n"),
		`\nHere is the plan you made earlier:\n\n${previousPlanText(previous.course)}`,
		`\nWhat I want changed: ${previous.feedback.trim() || "(nothing specific; look for improvements)"}`,
		`\nRevise the plan. Keep what works, change what I asked, then call ${SUBMIT_PLAN_TOOL}.`,
	].join("\n");
}

// ---------------------------------------------------------------- views

function inputOf(row: DesignRow): DesignInput {
	const i = row.input as Partial<DesignBody>;
	return {
		goal: String(i.goal ?? ""),
		...(i.why ? { why: i.why } : {}),
		...(i.background ? { background: i.background } : {}),
		...(i.hoursPerWeek ? { hoursPerWeek: i.hoursPerWeek } : {}),
		...(i.haveMaterials ? { haveMaterials: i.haveMaterials } : {}),
		...(i.preferences ? { preferences: i.preferences } : {}),
	};
}

function planOf(row: DesignRow): CourseDefinition | null {
	if (!row.plan) return null;
	try {
		return parseCourseDefinition(row.plan);
	} catch {
		return null;
	}
}

export function designView(row: DesignRow, now: Date): DesignView {
	const plan = planOf(row);
	const view: CourseView | null = plan
		? buildCourseView(plan, { version: 1, sections: {} }, [], now.toISOString().slice(0, 10))
		: null;
	const hours = (row.input as Partial<DesignBody>).hoursPerWeek;
	return {
		id: row.id,
		status: row.status as DesignView["status"],
		input: row.input as DesignBody,
		activity: row.activity,
		plan: view,
		minutes: plan ? planMinutes(plan) : null,
		weeks: plan ? planWeeks(plan, hours) : null,
		error: row.error,
		trackId: row.trackId,
	};
}

export async function getDesign(db: Db, userId: string, id: string): Promise<DesignRow | null> {
	const [row] = await db
		.select()
		.from(trackDesigns)
		.where(and(eq(trackDesigns.id, id), eq(trackDesigns.userId, userId)))
		.limit(1);
	return row ?? null;
}

// ---------------------------------------------------------------- starting, revising, cancelling

export type Refusal = { ok: false; status: 402 | 404 | 409 | 429; error: string; extra?: Record<string, unknown> };

async function enqueue(db: Db, designId: string, now: Date): Promise<void> {
	await db.insert(jobs).values({ id: crypto.randomUUID(), kind: "design", payload: { designId }, status: "queued", runAt: now });
}

async function admitDesign(deps: AppDeps, userId: string, now: Date): Promise<Refusal | null> {
	const a = await admit(deps.db, deps.env, userId, "design", {}, now);
	if (a.ok) return null;
	return { ok: false, status: 402, error: a.notice.title, extra: { code: a.code, notice: a.notice } };
}

async function hasRunning(db: Db, userId: string): Promise<boolean> {
	const rows = await db
		.select({ id: trackDesigns.id })
		.from(trackDesigns)
		.where(and(eq(trackDesigns.userId, userId), eq(trackDesigns.status, "running")))
		.limit(1);
	return rows.length > 0;
}

export async function startDesign(deps: AppDeps, userId: string, body: DesignBody): Promise<{ ok: true; design: DesignRow } | Refusal> {
	const now = nowOf(deps);
	if (body.reviseTrackId) {
		const [t] = await deps.db
			.select({ id: tracks.id })
			.from(tracks)
			.where(and(eq(tracks.id, body.reviseTrackId), eq(tracks.userId, userId)))
			.limit(1);
		if (!t) return { ok: false, status: 404, error: "That track was not found" };
	}
	if (await hasRunning(deps.db, userId)) {
		return { ok: false, status: 409, error: "A plan is already being made. Wait for it to finish, or cancel it first." };
	}
	const refused = await admitDesign(deps, userId, now);
	if (refused) return refused;

	const id = crypto.randomUUID();
	const [row] = await deps.db
		.insert(trackDesigns)
		.values({
			id,
			userId,
			status: "running",
			input: body as Record<string, unknown>,
			reviseTrackId: body.reviseTrackId ?? null,
			// When changing an existing track, the goal box says what to change.
			feedback: body.reviseTrackId ? body.goal : null,
			activity: [],
			createdAt: now,
			updatedAt: now,
		})
		.returning();
	await enqueue(deps.db, id, now);
	return { ok: true, design: row! };
}

export async function reviseDesign(deps: AppDeps, userId: string, id: string, feedback: string): Promise<{ ok: true; design: DesignRow } | Refusal> {
	const now = nowOf(deps);
	const row = await getDesign(deps.db, userId, id);
	if (!row) return { ok: false, status: 404, error: "That plan was not found" };
	if (row.status !== "ready" || !row.plan) return { ok: false, status: 409, error: "This plan is not ready to change." };
	const refused = await admitDesign(deps, userId, now);
	if (refused) return refused;
	const [updated] = await deps.db
		.update(trackDesigns)
		.set({ status: "running", feedback, error: null, activity: [], updatedAt: now })
		.where(and(eq(trackDesigns.id, id), eq(trackDesigns.userId, userId), eq(trackDesigns.status, "ready")))
		.returning();
	if (!updated) return { ok: false, status: 409, error: "This plan is not ready to change." };
	await enqueue(deps.db, id, now);
	return { ok: true, design: updated };
}

export async function cancelDesign(deps: AppDeps, userId: string, id: string): Promise<boolean> {
	const row = await getDesign(deps.db, userId, id);
	if (!row) return false;
	if (row.status === "running" || row.status === "ready") {
		await deps.db
			.update(trackDesigns)
			.set({ status: "cancelled", updatedAt: nowOf(deps) })
			.where(and(eq(trackDesigns.id, id), sql`${trackDesigns.status} in ('running','ready')`));
		await deps.db
			.update(jobs)
			.set({ status: "done", updatedAt: nowOf(deps) })
			.where(and(eq(jobs.kind, "design"), eq(jobs.status, "queued"), sql`${jobs.payload}->>'designId' = ${id}`));
	}
	return true;
}

// ---------------------------------------------------------------- accepting

function newTrackId(): string {
	return `designed-${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

export async function acceptDesign(deps: AppDeps, userId: string, id: string): Promise<{ ok: true; trackId: string } | Refusal> {
	const now = nowOf(deps);
	const row = await getDesign(deps.db, userId, id);
	if (!row) return { ok: false, status: 404, error: "That plan was not found" };
	if (row.status === "accepted" && row.trackId) return { ok: true, trackId: row.trackId };
	if (row.status !== "ready") return { ok: false, status: 409, error: "This plan is not ready yet." };
	const plan = planOf(row);
	if (!plan) return { ok: false, status: 409, error: "This plan is not ready yet." };

	// Claim it, so two quick taps make one track.
	const claimed = await deps.db
		.update(trackDesigns)
		.set({ status: "accepted", updatedAt: now })
		.where(and(eq(trackDesigns.id, id), eq(trackDesigns.userId, userId), eq(trackDesigns.status, "ready")))
		.returning({ id: trackDesigns.id });
	if (claimed.length === 0) {
		const again = await getDesign(deps.db, userId, id);
		if (again?.status === "accepted" && again.trackId) return { ok: true, trackId: again.trackId };
		return { ok: false, status: 409, error: "This plan is not ready yet." };
	}

	try {
		const existing = row.reviseTrackId
			? (await deps.db.select().from(tracks).where(and(eq(tracks.id, row.reviseTrackId), eq(tracks.userId, userId))).limit(1))[0]
			: undefined;
		let trackId: string;
		if (existing) {
			trackId = existing.id;
			await replaceTrackPlan(deps.db, userId, existing, plan, now);
		} else {
			const codes = (await deps.db.select({ code: tracks.code }).from(tracks).where(eq(tracks.userId, userId))).map((r) => r.code);
			trackId = newTrackId();
			const code = uniqueCourseCode(plan.code, codes);
			const definition = { ...plan, id: trackId, code, origin: "designed" as const };
			await deps.db.insert(tracks).values({
				id: trackId,
				userId,
				code,
				title: definition.title,
				origin: "designed",
				libraryId: null,
				definition: definition as unknown as Record<string, unknown>,
			});
			await track(deps.db, { userId, name: "track_added", props: { origin: "designed" } });
		}
		await deps.db.update(trackDesigns).set({ trackId, updatedAt: now }).where(eq(trackDesigns.id, id));
		return { ok: true, trackId };
	} catch (err) {
		await deps.db.update(trackDesigns).set({ status: "ready", updatedAt: now }).where(eq(trackDesigns.id, id));
		throw err;
	}
}

/** Swap an existing track's plan and move its progress onto the sections that are still there. */
async function replaceTrackPlan(db: Db, userId: string, existing: typeof tracks.$inferSelect, plan: CourseDefinition, now: Date): Promise<void> {
	let oldSections: Array<{ id: string; title: string; materialId?: string }> = [];
	try {
		oldSections = parseCourseDefinition({ ...existing.definition, id: existing.id, code: existing.code, title: existing.title }).sections;
	} catch {
		oldSections = [];
	}
	const map = matchSections(oldSections, plan.sections);
	const definition = { ...plan, id: existing.id, code: existing.code, origin: existing.origin === "designed" ? "designed" : existing.origin };

	await db.transaction(async (tx) => {
		await tx
			.update(tracks)
			.set({ title: plan.title, definition: definition as unknown as Record<string, unknown>, updatedAt: now })
			.where(eq(tracks.id, existing.id));

		const progress = await tx.select().from(sectionProgress).where(eq(sectionProgress.trackId, existing.id));
		await tx.delete(sectionProgress).where(eq(sectionProgress.trackId, existing.id));
		const moved = progress.flatMap((p) => {
			const key = map.get(p.sectionKey);
			return key ? [{ ...p, sectionKey: key }] : [];
		});
		if (moved.length > 0) await tx.insert(sectionProgress).values(moved);

		const reviews = await tx.select().from(sectionReviews).where(eq(sectionReviews.trackId, existing.id));
		for (const r of reviews) {
			const key = map.get(r.sectionKey);
			if (key) {
				if (key !== r.sectionKey) await tx.update(sectionReviews).set({ sectionKey: key }).where(eq(sectionReviews.id, r.id));
			} else {
				await tx.delete(sectionReviews).where(eq(sectionReviews.id, r.id));
			}
		}

		// Sessions about a section that is gone stay as plain history, off the track.
		const sessions = await tx.select({ id: chats.id, sectionKey: chats.sectionKey }).from(chats).where(eq(chats.trackId, existing.id));
		for (const c of sessions) {
			if (!c.sectionKey) continue;
			const key = map.get(c.sectionKey);
			if (key) {
				if (key !== c.sectionKey) await tx.update(chats).set({ sectionKey: key }).where(eq(chats.id, c.id));
			} else {
				await tx.update(chats).set({ trackId: null, sectionKey: null }).where(eq(chats.id, c.id));
			}
		}
	});
}

// ---------------------------------------------------------------- the job

export interface DesignJobOptions {
	/** How long the sample design takes with no AI key. Tests pass 0. */
	simulatedDelayMs?: number;
}

type Block = { type: string; id?: string; tool_use_id?: string; name?: string; input?: unknown; content?: unknown; [k: string]: unknown };

function hostOf(url: string): string {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return url.slice(0, 60);
	}
}

function slugOf(text: string): string {
	return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "topic";
}

function titleCase(text: string): string {
	const t = text.trim().replace(/\s+/g, " ");
	return t.charAt(0).toUpperCase() + t.slice(1);
}

/** A small valid plan built from the goal text alone. Used when no AI key is set up. */
export function simulatedPlan(input: DesignInput): PlanSubmission {
	const goal = input.goal.trim().replace(/\s+/g, " ");
	const words = goal.split(" ").filter((w) => /[A-Za-z0-9]/.test(w));
	const initials = words.map((w) => w.replace(/[^A-Za-z0-9]/g, "").charAt(0).toUpperCase()).join("").slice(0, 4);
	const code = initials.length >= 2 ? initials : (words[0]?.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "TRK").padEnd(2, "X");
	const title = titleCase(goal.length > 70 ? `${goal.slice(0, 67)}...` : goal);
	const url = `https://example.org/${slugOf(goal)}`;
	const subject = goal.length > 60 ? "this subject" : goal;
	const section = (name: string, minutes: number, what: string) => ({
		title: name,
		minutes,
		objectives: [what],
		materialId: "sample",
		where: "Start of the sample page",
		practice: "Write a few lines in your own words.",
	});
	return {
		title: title.length >= 3 ? title : `${title}...`,
		code,
		summary: "A small sample track made without web research, because no AI key is set up. It shows how a track looks. Ask the Renfy team to switch on research.",
		materials: [{ id: "sample", title: `Sample material on ${subject}`, url, kind: "article", free: true, why: "A placeholder so you can see how a track looks." }] as unknown as PlanSubmission["materials"],
		units: [
			{
				title: "First ideas",
				sections: [
					section("What this is about", 30, `Say in your own words what ${subject} covers`),
					section("The main words", 30, "List the main terms and what each one means"),
					section("A first small example", 45, "Work one small example from start to finish"),
				],
			},
			{
				title: "Going further",
				sections: [
					section("Putting ideas together", 40, "Connect two ideas and explain how they relate"),
					section("Common mistakes", 30, "Name three mistakes beginners make and how to avoid them"),
					section("A small project", 60, "Finish a small piece of work that uses what you learned"),
				],
			},
		],
	};
}

function shapeProblem(x: unknown): string | null {
	const r = x as Record<string, unknown> | null;
	if (!r || typeof r !== "object") return "The plan must be an object.";
	if (typeof r.title !== "string" || typeof r.code !== "string" || typeof r.summary !== "string") return "The plan needs a title, a code and a summary, all text.";
	if (!Array.isArray(r.materials) || r.materials.length === 0) return "The plan needs a list of materials.";
	if (!Array.isArray(r.units) || r.units.length === 0) return "The plan needs a list of units.";
	for (const m of r.materials) {
		const mm = m as Record<string, unknown>;
		if (!mm || typeof mm.id !== "string" || typeof mm.url !== "string" || typeof mm.title !== "string") return "Every material needs an id, a title and a url.";
	}
	for (const u of r.units) {
		const uu = u as Record<string, unknown>;
		if (!uu || typeof uu.title !== "string" || !Array.isArray(uu.sections)) return "Every unit needs a title and a list of sections.";
		for (const s of uu.sections) {
			const ss = s as Record<string, unknown>;
			if (!ss || typeof ss.title !== "string" || typeof ss.materialId !== "string" || !Array.isArray(ss.objectives)) {
				return "Every section needs a title, a materialId and a list of objectives.";
			}
		}
	}
	return null;
}

class Cancelled extends Error {}

async function stillRunning(db: Db, id: string): Promise<boolean> {
	const [r] = await db.select({ status: trackDesigns.status }).from(trackDesigns).where(eq(trackDesigns.id, id)).limit(1);
	return r?.status === "running";
}

export async function runDesignJob(deps: AppDeps, job: { payload: Record<string, unknown>; attempts: number }, opts: DesignJobOptions = {}): Promise<void> {
	const { db } = deps;
	const designId = String(job.payload.designId ?? "");
	const [row] = await db.select().from(trackDesigns).where(eq(trackDesigns.id, designId)).limit(1);
	if (!row || row.status !== "running") return;
	const userId = row.userId;
	const final = job.attempts >= 2;

	const fail = async (message: string) => {
		await db
			.update(trackDesigns)
			.set({ status: "error", error: message, updatedAt: nowOf(deps) })
			.where(and(eq(trackDesigns.id, designId), eq(trackDesigns.status, "running")));
	};

	// Activity lines are written in order, one at a time.
	let chain: Promise<unknown> = Promise.resolve();
	const say = (text: string) => {
		chain = chain
			.then(() =>
				db
					.update(trackDesigns)
					.set({ activity: sql`${trackDesigns.activity} || ${JSON.stringify([{ at: nowOf(deps).toISOString(), text }])}::jsonb`, updatedAt: nowOf(deps) })
					.where(and(eq(trackDesigns.id, designId), eq(trackDesigns.status, "running"))),
			)
			.catch((err) => console.error("[designs] could not write activity:", err instanceof Error ? err.message : err));
	};

	try {
		const a = await admit(db, deps.env, userId, "design", {}, nowOf(deps));
		if (!a.ok) {
			await fail(`${a.notice.title}. ${a.notice.body}`);
			return;
		}
		const input = inputOf(row);
		let previous: CourseDefinition | null = planOf(row);
		if (!previous && row.reviseTrackId) {
			const [t] = await db.select().from(tracks).where(and(eq(tracks.id, row.reviseTrackId), eq(tracks.userId, userId))).limit(1);
			if (t) {
				try {
					previous = parseCourseDefinition({ ...t.definition, id: t.id, code: t.code, title: t.title });
				} catch {
					previous = null;
				}
			}
		}

		let submitted: PlanSubmission;
		let seen: Set<string>;
		if (deps.anthropic) {
			({ plan: submitted, seen } = await researchPlan(deps, deps.anthropic, { designId, userId, input, previous, feedback: row.feedback ?? "", say, flush: () => chain }));
		} else {
			({ plan: submitted, seen } = await simulate(deps, input, say, opts.simulatedDelayMs ?? SIMULATED_DELAY_MS, designId));
		}
		await chain;
		if (!(await stillRunning(db, designId))) return;

		const problem = validatePlan(submitted, seen);
		if (problem) throw new Error(`plan has problems: ${problem}`);
		const codes = (await db.select({ code: tracks.code }).from(tracks).where(eq(tracks.userId, userId))).map((r) => r.code);
		const course = planToCourse(submitted, input, {
			id: `d-${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`,
			existingCodes: codes,
			now: nowOf(deps),
		});
		say("The plan is ready to read");
		await chain;
		await db
			.update(trackDesigns)
			.set({ status: "ready", plan: course as unknown as Record<string, unknown>, error: null, updatedAt: nowOf(deps) })
			.where(and(eq(trackDesigns.id, designId), eq(trackDesigns.status, "running")));
	} catch (err) {
		await chain;
		if (err instanceof Cancelled) return;
		const reason = err instanceof Error ? err.message : String(err);
		console.error(`[designs] ${designId} failed (attempt ${job.attempts}):`, reason);
		if (!final) throw err;
		await fail(designFailureMessage(reason));
		throw err;
	}
}

async function simulate(
	deps: AppDeps,
	input: DesignInput,
	say: (t: string) => void,
	delayMs: number,
	designId: string,
): Promise<{ plan: PlanSubmission; seen: Set<string> }> {
	const step = delayMs / 3;
	const pause = async () => {
		if (step > 0) await new Promise((r) => setTimeout(r, step));
		if (!(await stillRunning(deps.db, designId))) throw new Cancelled();
	};
	say("Reading what you asked for");
	await pause();
	say(`Searching for ${input.goal.slice(0, 80)}`);
	await pause();
	say("Putting the plan together");
	await pause();
	const plan = simulatedPlan(input);
	// Simulated mode is the only place a link nobody opened is accepted.
	return { plan, seen: new Set(plan.materials.map((m) => normalizeUrl(m.url))) };
}

const SUBMIT_DESCRIPTION =
	"Submit the finished track plan. Call this once, when the plan is complete, with the whole plan. Every material url must be a page you saw in search results or opened.";

async function researchPlan(
	deps: AppDeps,
	client: AnthropicLike,
	ctx: {
		designId: string;
		userId: string;
		input: DesignInput;
		previous: CourseDefinition | null;
		feedback: string;
		say: (t: string) => void;
		flush: () => Promise<unknown>;
	},
): Promise<{ plan: PlanSubmission; seen: Set<string> }> {
	const { db, env } = deps;
	const seen = new Set<string>();
	if (ctx.previous) for (const m of ctx.previous.materials) seen.add(normalizeUrl(m.url));

	const tools = [
		{ type: "web_search_20260209", name: "web_search" },
		{ type: "web_fetch_20260209", name: "web_fetch" },
		{
			name: SUBMIT_PLAN_TOOL,
			description: SUBMIT_DESCRIPTION,
			input_schema: JSON.parse(JSON.stringify(PLAN_SCHEMA)),
			eager_input_streaming: true,
		},
	];
	const system = [{ type: "text", text: designerSystemPrompt(), cache_control: { type: "ephemeral" } }];
	const messages: Array<{ role: "user" | "assistant"; content: unknown }> = [
		{ role: "user", content: designerUserPrompt(ctx.input, ctx.previous ? { course: ctx.previous, feedback: ctx.feedback } : undefined) },
	];
	ctx.say(ctx.previous ? "Reading your plan and what you want changed" : "Reading what you asked for");

	const handled = new Set<string>();
	const note = (b: Block) => {
		const key = `${b.type}:${b.id ?? b.tool_use_id ?? ""}`;
		if (handled.has(key)) return;
		handled.add(key);
		if (b.type === "server_tool_use" && b.name === "web_search") {
			const q = String((b.input as { query?: unknown } | undefined)?.query ?? "").trim();
			if (q) ctx.say(`Searching for ${q.slice(0, 100)}`);
		} else if (b.type === "server_tool_use" && b.name === "web_fetch") {
			const u = String((b.input as { url?: unknown } | undefined)?.url ?? "");
			if (u) ctx.say(`Reading ${hostOf(u)}`);
		} else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
			for (const hit of b.content as Array<{ url?: unknown }>) if (typeof hit?.url === "string") seen.add(normalizeUrl(hit.url));
		} else if (b.type === "web_fetch_tool_result" && b.content && typeof b.content === "object" && !Array.isArray(b.content)) {
			const c = b.content as { type?: string; url?: unknown };
			if (c.type === "web_fetch_result" && typeof c.url === "string") seen.add(normalizeUrl(c.url));
		}
	};

	for (let call = 0; call < MAX_MODEL_CALLS; call++) {
		if (!(await stillRunning(db, ctx.designId))) throw new Cancelled();
		const stream = client.messages.stream({
			model: env.TUTOR_MODEL,
			max_tokens: 16000,
			system,
			tools,
			messages,
			output_config: { effort: env.TUTOR_EFFORT },
		});
		if (typeof stream.on === "function") stream.on("contentBlock", (b: Block) => note(b));
		const message = (await stream.finalMessage()) as {
			content: Block[];
			stop_reason: string | null;
			usage?: Record<string, unknown>;
			model?: string;
		};
		await recordUsage(db, {
			userId: ctx.userId,
			work: "design",
			model: env.TUTOR_MODEL,
			usage: (message.usage ?? {}) as never,
			ownKey: false,
			now: nowOf(deps),
		});
		for (const b of message.content) note(b);
		if (!(await stillRunning(db, ctx.designId))) throw new Cancelled();
		messages.push({ role: "assistant", content: message.content });

		if (message.stop_reason === "refusal") throw new Error("the model declined this request");
		if (message.stop_reason === "pause_turn") continue;

		const uses = message.content.filter((b) => b.type === "tool_use");
		if (uses.length === 0) {
			messages.push({ role: "user", content: `You have not submitted a plan. Call ${SUBMIT_PLAN_TOOL} now with the whole plan.` });
			continue;
		}

		const results: Array<Record<string, unknown>> = [];
		let accepted: PlanSubmission | null = null;
		for (const use of uses) {
			if (use.name !== SUBMIT_PLAN_TOOL) {
				results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `There is no tool called ${use.name}.` });
				continue;
			}
			if (accepted) {
				results.push({ type: "tool_result", tool_use_id: use.id, content: "Already submitted." });
				continue;
			}
			const shape = shapeProblem(use.input);
			if (shape) {
				results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: shape });
				continue;
			}
			const plan = use.input as PlanSubmission;
			const problem = validatePlan(plan, seen);
			if (problem) {
				ctx.say("Checking the links and fixing the plan");
				results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: problem });
				continue;
			}
			try {
				planToCourse(plan, ctx.input, { id: "check", existingCodes: [], now: nowOf(deps) });
			} catch (err) {
				ctx.say("Fixing the plan");
				results.push({
					type: "tool_result",
					tool_use_id: use.id,
					is_error: true,
					content: `That is not a valid plan: ${err instanceof Error ? err.message : String(err)}. Fix it and call ${SUBMIT_PLAN_TOOL} again.`,
				});
				continue;
			}
			accepted = plan;
			results.push({ type: "tool_result", tool_use_id: use.id, content: "Plan received." });
		}
		if (accepted) return { plan: accepted, seen };
		messages.push({ role: "user", content: results });
	}
	throw new Error("the designer never submitted a plan");
}
