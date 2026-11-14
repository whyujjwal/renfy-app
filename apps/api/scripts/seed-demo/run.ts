/**
 * The demo data itself. See ../seed-demo.ts for how to run it and what it refuses.
 *
 * Where the app has a function for a thing, this uses it (adding the track, the plan, the connection, the paired
 * computer, the graph merge, the checks on findings). Where the data normally comes from the AI or from time passing
 * (a tutor transcript, a finished background job, a review done last week), it is inserted directly, in the shape the
 * app stores, and checked with the app's own parsers: the transcripts are built by a builder that keeps the runner's
 * rules, findings go through parseFindings and mergeFindings, a figure through checkSvg, a page through demoProblem.
 */
import vm from "node:vm";
import { and, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { libraryTrack } from "@renfy/content";
import type { ConnectProviderReport } from "@renfy/core/connect";
import { parseCourseDefinition, type CourseDefinition } from "@renfy/core/course";
import { mergeFindings, newSourceId, type GraphState, type SessionFindings } from "@renfy/core/graph";
import { coverageOf, parseFindings } from "@renfy/core/graph-extract";
import { layoutGraph } from "@renfy/core/graph-layout";
import { RECALL_STEPS } from "@renfy/core/recall";
import { addDays } from "@renfy/core/study";
import { checkSvg, demoProblem } from "@renfy/core/teaching";
import { weekStartOf } from "@renfy/core/week-review";
import {
	chatMessages,
	chats,
	connectDevices,
	flashcards,
	graphChains,
	graphCheckpoints,
	graphCoverage,
	graphNodes,
	graphPositions,
	graphSettings,
	graphSources,
	jobMeta,
	jobs,
	learnerSettings,
	learningLog,
	modelConnections,
	modelSlots,
	publicProfiles,
	recallCards,
	sectionProgress,
	sectionReviews,
	sideQuestions,
	subscriptions,
	trackDesigns,
	tracks,
	user,
	weekReflections,
	type Db,
} from "@renfy/db";
import type { Env } from "../../src/env.ts";
import type { AppDeps } from "../../src/lib/deps.ts";
import { sha256, extractableMessages } from "../../src/services/graph/extract.ts";
import { graphPage, loadGraph, saveMerge, savePositions, addCoverage, setCheckpoint } from "../../src/services/graph/store.ts";
import { createDevice } from "../../src/services/connect.ts";
import { ensureLearnerRows, loadLearner } from "../../src/services/learner.ts";
import { addConnection, saveSlots, updateConnection } from "../../src/services/models/connections.ts";
import { syncComputerConnection } from "../../src/services/models/computer.ts";
import { encryptKey } from "../../src/services/own-key.ts";
import { progressViewOf, RESERVED_HANDLES, studyContext, weekView, notebookView, recallView, profilePage } from "../../src/services/reflect.ts";
import { addLibraryTrack, todayPage } from "../../src/services/tracks.ts";
import { listFlashcards } from "../../src/services/flashcards.ts";
import { listBackground } from "../../src/services/background.ts";
import type { StoredMessage } from "../../src/services/tutor/types.ts";
import { Clock } from "./clock.ts";
import { CLOSURE_SIDE_QUESTIONS, closures, eventLoop, promises, recursionPractice, type FreeChat } from "./content/chats-free.ts";
import { lesson11, lesson13, lesson15, lesson16, type LessonChat } from "./content/chats-lessons.ts";
import { SOURCES, NOTES } from "./content/graph.ts";
import { DEMO_HTML, DEMO_NOTES, DEMO_TITLE, DESIGN, RESEARCH_CONTEXT, RESEARCH_QUESTION, RESEARCH_TEXT, VISUAL_BRIEF, VISUAL_NOTES, VISUAL_SVG, VISUAL_TITLE, DEMO_BRIEF } from "./content/jobs.ts";
import { CARDS, DONE_SECTIONS, DRILLS, LOG, REFLECTIONS, TAKEAWAY_RECALL } from "./content/learning.ts";
import { SeedRefusal } from "./safety.ts";
import type { BuiltJob, Transcript } from "./transcript.ts";

export interface SeedOptions {
	email: string;
	/** Also switch the learner to Your own AI, with one clearly fake connection and one paired computer. */
	ownAi?: boolean;
	/** Clear this learner's rows in the tables the script fills first. */
	reset?: boolean;
	/** The moment "now" means. Default: the real clock. */
	now?: Date;
	/** The API's settings: the encryption key for the saved connection comes from here. */
	env: Env;
	/** Called with each summary line as it is written. */
	log?: (line: string) => void;
}

export interface SeedResult {
	userId: string;
	trackId: string;
	/** One line per page: what it now shows. */
	lines: string[];
	counts: Record<string, number>;
}

/** Plainly not a key. The last four characters are what Settings shows. */
export const FAKE_API_KEY = "sk-demo-not-a-real-key-0000";

/** How far the saved layout is spread, so that the sessions' regions do not overlap when the map is first fitted. */
const SPREAD = 1.9;

/** The curated track the demo learner already has. */
export const JS_LIBRARY_ID = "js";
const DEMO_CHAT_PREFIX = "demo-";

type Slot = { key: string; when: { daysAgo: number; at: [number, number] } | "now"; chat: LessonChat | FreeChat };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------------ clearing

/** Deletes this learner's rows in the tables the script fills. Nobody else's. */
async function clearLearner(db: Db, userId: string, ownAi: boolean): Promise<Record<string, number>> {
	const counts: Record<string, number> = {};
	await db.transaction(async (tx) => {
		// The queue rows behind the learner's background work go too; job_meta follows them.
		const metas = await tx.select({ jobId: jobMeta.jobId }).from(jobMeta).where(eq(jobMeta.userId, userId));
		if (metas.length) await tx.delete(jobs).where(inArray(jobs.id, metas.map((m) => m.jobId)));
		const gone = async (name: string, rows: Promise<unknown[]>) => {
			counts[name] = (await rows).length;
		};
		await gone("sessions", tx.delete(chats).where(eq(chats.userId, userId)).returning({ id: chats.id }));
		await gone("designs", tx.delete(trackDesigns).where(eq(trackDesigns.userId, userId)).returning({ id: trackDesigns.id }));
		await gone("log entries", tx.delete(learningLog).where(eq(learningLog.userId, userId)).returning({ id: learningLog.id }));
		await gone("recall answers", tx.delete(recallCards).where(eq(recallCards.userId, userId)).returning({ k: recallCards.cardKey }));
		await gone("reflections", tx.delete(weekReflections).where(eq(weekReflections.userId, userId)).returning({ w: weekReflections.week }));
		await gone("cards", tx.delete(flashcards).where(eq(flashcards.userId, userId)).returning({ id: flashcards.id }));
		await gone("reviews", tx.delete(sectionReviews).where(eq(sectionReviews.userId, userId)).returning({ id: sectionReviews.id }));
		await gone("section records", tx.delete(sectionProgress).where(eq(sectionProgress.userId, userId)).returning({ k: sectionProgress.sectionKey }));
		await gone("ideas", tx.delete(graphNodes).where(eq(graphNodes.userId, userId)).returning({ id: graphNodes.id }));
		await gone("arguments", tx.delete(graphChains).where(eq(graphChains.userId, userId)).returning({ id: graphChains.id }));
		await gone("notes", tx.delete(graphSources).where(eq(graphSources.userId, userId)).returning({ id: graphSources.id }));
		await tx.delete(graphCheckpoints).where(eq(graphCheckpoints.userId, userId));
		await tx.delete(graphCoverage).where(eq(graphCoverage.userId, userId));
		await tx.delete(graphPositions).where(eq(graphPositions.userId, userId));
		await tx.delete(graphSettings).where(eq(graphSettings.userId, userId));
		if (ownAi) {
			await gone("connections", tx.delete(modelConnections).where(eq(modelConnections.userId, userId)).returning({ id: modelConnections.id }));
			await tx.delete(modelSlots).where(eq(modelSlots.userId, userId));
			await gone("computers", tx.delete(connectDevices).where(eq(connectDevices.userId, userId)).returning({ id: connectDevices.id }));
		}
	});
	return counts;
}

// ------------------------------------------------------------------ checks on what the AI would have written

function assertFigureAndPage(): void {
	const svg = checkSvg(VISUAL_SVG);
	if (!svg.ok) throw new Error(`the demo figure is not allowed: ${svg.problem}`);
	const problem = demoProblem(DEMO_HTML);
	if (problem) throw new Error(`the demo page is not allowed: ${problem}`);
	for (const m of DEMO_HTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(m[1] ?? "", { filename: "demo-page.js" });
}

/** The demo learner's note, in the two parts the tutor is asked for. */
const DEMO_NOTE = [
	"Maya can trace how a JavaScript function finds its variables through lexical scope, and explain why a closure keeps them alive after the outer call returns. She uses map, filter and reduce to say what should happen to a collection, and can show why a loop variable declared with var is shared by every callback.",
	"Still building: asynchronous code. She can say that then returns a promise and that microtasks run before timers, and has not yet written a program that depends on that order.",
];

const readyBody = (notes: string) => `It is ready and is now shown to the learner in the lesson. Notes from the builder: ${notes} Build on it; do not describe it again at length.`;

function resultOf(job: BuiltJob): { result: Record<string, unknown>; payload: Record<string, unknown>; body: string } {
	if (job.kind === "research") return { result: { text: RESEARCH_TEXT }, payload: { question: RESEARCH_QUESTION, context: RESEARCH_CONTEXT }, body: RESEARCH_TEXT };
	if (job.kind === "visual") return { result: { svg: VISUAL_SVG, notes: VISUAL_NOTES }, payload: { title: VISUAL_TITLE, brief: VISUAL_BRIEF }, body: readyBody(VISUAL_NOTES) };
	return { result: { html: DEMO_HTML, notes: DEMO_NOTES }, payload: { title: DEMO_TITLE, brief: DEMO_BRIEF }, body: readyBody(DEMO_NOTES) };
}

// ------------------------------------------------------------------ the run

export async function run(db: Db, options: SeedOptions): Promise<SeedResult> {
	const email = options.email.trim().toLowerCase();
	const now = options.now ?? new Date();
	const lines: string[] = [];
	const say = (line: string) => {
		lines.push(line);
		options.log?.(line);
	};

	const [learner] = await db.select().from(user).where(sql`lower(${user.email}) = ${email}`).limit(1);
	if (!learner) throw new SeedRefusal(`There is no learner with the email ${email}. Sign up in the app first, then run this again.`, "no-learner");
	const userId = learner.id;

	const [already] = await db.select({ id: chats.id }).from(chats).where(and(eq(chats.userId, userId), like(chats.id, `${DEMO_CHAT_PREFIX}%`))).limit(1);
	if (already && !options.reset) {
		throw new SeedRefusal(`${email} already has demo data. Run again with --reset to clear this learner's rows in the tables it fills and fill them again.`, "already-seeded");
	}

	assertFigureAndPage();
	try {
		return await fill(db, options, { learner, userId, email, now, say, lines });
	} catch (err) {
		if (err instanceof SeedRefusal) throw err;
		const message = err instanceof Error ? err.message : String(err);
		const wrapped = new Error(`${message}\nSome rows may have been written before this stopped. Run again with --reset to clear them.`, { cause: err });
		if (err instanceof Error && err.stack) wrapped.stack = `${wrapped.message}\n${err.stack}`;
		throw wrapped;
	}
}

interface Ctx {
	learner: typeof user.$inferSelect;
	userId: string;
	email: string;
	now: Date;
	say: (line: string) => void;
	lines: string[];
}

async function fill(db: Db, options: SeedOptions, ctx: Ctx): Promise<SeedResult> {
	const { learner, userId, now, say } = ctx;
	const clock = new Clock(now, learner.timeZone);
	const counts: Record<string, number> = {};
	const idPart = userId.slice(0, 10);

	await ensureLearnerRows(db, userId, now);
	if (options.reset) {
		const cleared = await clearLearner(db, userId, options.ownAi === true);
		const forms: Record<string, [string, string]> = {
			sessions: ["session", "sessions"],
			designs: ["track being planned", "tracks being planned"],
			"log entries": ["log entry", "log entries"],
			"recall answers": ["recall answer", "recall answers"],
			reflections: ["reflection", "reflections"],
			cards: ["card", "cards"],
			reviews: ["review", "reviews"],
			"section records": ["section record", "section records"],
			ideas: ["idea", "ideas"],
			arguments: ["argument", "arguments"],
			notes: ["set of notes", "sets of notes"],
			connections: ["connection", "connections"],
			computers: ["computer", "computers"],
		};
		const bits = Object.entries(cleared)
			.filter(([, n]) => n > 0)
			.map(([name, n]) => `${n} ${(forms[name] ?? [name, name])[n === 1 ? 0 : 1]}`);
		say(`Cleared ${bits.length ? bits.join(", ") : "nothing"} that this learner had.`);
	}

	// ---------------------------------------------------------------- the track
	const [existing] = await db
		.select()
		.from(tracks)
		.where(and(eq(tracks.userId, userId), eq(tracks.libraryId, JS_LIBRARY_ID), isNull(tracks.archivedAt)))
		.orderBy(tracks.createdAt)
		.limit(1);
	let trackId = existing?.id ?? null;
	if (!trackId) trackId = await addLibraryTrack(db, userId, JS_LIBRARY_ID, clock.at(23, 9, 30));
	if (!trackId) throw new Error(`the library has no track "${JS_LIBRARY_ID}"`);
	const [trackRow] = await db.select().from(tracks).where(eq(tracks.id, trackId)).limit(1);
	const definition: CourseDefinition = parseCourseDefinition({ ...trackRow!.definition, id: trackRow!.id, code: trackRow!.code, title: trackRow!.title });
	if (!libraryTrack(JS_LIBRARY_ID) || definition.sections.length < 10) throw new Error("the JavaScript track could not be read");
	const sectionIds = new Set(definition.sections.map((s) => s.id));
	for (const s of DONE_SECTIONS) if (!sectionIds.has(s.id)) throw new Error(`the track has no section ${s.id}`);

	const [settings] = await db.select().from(learnerSettings).where(eq(learnerSettings.userId, userId)).limit(1);
	await db
		.update(learnerSettings)
		.set({ focusTrackId: trackId, onboardedAt: settings?.onboardedAt ?? clock.at(23, 9, 40), updatedAt: now })
		.where(eq(learnerSettings.userId, userId));

	// ---------------------------------------------------------------- sessions
	const lessons = [lesson11(definition), lesson13(definition), lesson15(definition), lesson16(definition)];
	const frees = [closures(), promises(), eventLoop(), recursionPractice()];
	const when: Record<string, Slot["when"]> = {
		"lesson-1-1": { daysAgo: 19, at: [19, 40] },
		"lesson-1-3": { daysAgo: 14, at: [20, 5] },
		recursion: { daysAgo: 11, at: [18, 30] },
		closures: { daysAgo: 9, at: [19, 30] },
		promises: { daysAgo: 7, at: [20, 15] },
		"lesson-1-5": { daysAgo: 5, at: [21, 0] },
		"event-loop": { daysAgo: 3, at: [20, 40] },
		"lesson-1-6": "now",
	};
	const slots: Slot[] = [...lessons, ...frees].map((chat) => ({ key: chat.key, chat, when: when[chat.key] ?? (() => { throw new Error(`no time for ${chat.key}`); })() }));
	const chatIdOf = new Map(slots.map((s) => [s.key, `${DEMO_CHAT_PREFIX}${s.key}-${idPart}`]));

	const times = new Map<string, Date[]>();
	for (const slot of slots) {
		const t = slot.chat.transcript;
		if (t.waiting && slot.key !== "lesson-1-6") throw new Error(`${slot.key} ends on an open question`);
		let schedule: Date[];
		if (slot.when === "now") {
			// Today's session ends a few minutes ago and begins no earlier than today's first minute.
			const floor = clock.startOfToday.getTime() + 30_000;
			const end = Math.max(floor + 60_000, now.getTime() - 3 * 60_000);
			const length = t.lastOffset * 1000;
			const start = Math.max(floor, end - length);
			const scale = Math.min(1, (end - start) / Math.max(length, 1));
			schedule = t.schedule(new Date(start), scale);
			if (schedule.at(-1)!.getTime() > now.getTime()) throw new Error("today's session would end in the future");
		} else {
			schedule = t.schedule(clock.at(slot.when.daysAgo, slot.when.at[0], slot.when.at[1]));
			const first = schedule[0]!;
			const last = schedule.at(-1)!;
			if (last.getTime() > now.getTime() || clock.day(slot.when.daysAgo) !== dayOfZone(last, clock) || dayOfZone(first, clock) !== dayOfZone(last, clock)) {
				throw new Error(`${slot.key} does not fit inside its day`);
			}
		}
		times.set(slot.key, schedule);
	}

	const jobIdOf = new Map<string, string>();
	for (const slot of slots) for (const job of slot.chat.transcript.jobs) jobIdOf.set(job.toolUseId, crypto.randomUUID());

	for (const slot of slots) {
		const t: Transcript = slot.chat.transcript;
		const schedule = times.get(slot.key)!;
		const lesson = "sectionKey" in slot.chat ? (slot.chat as LessonChat) : null;
		const id = chatIdOf.get(slot.key)!;
		const last = schedule.at(-1)!;
		const lastLearner = [...t.messages].reverse().find((m) => m.role === "user" && m.meta?.kind !== "job-result" && m.meta?.kind !== "tool-result" && m.meta?.kind !== "handoff");
		await db.insert(chats).values({
			id,
			userId,
			trackId: lesson ? trackId : null,
			sectionKey: lesson ? lesson.sectionKey : null,
			purpose: lesson ? "lesson" : "free",
			agent: t.agent,
			title: slot.chat.title,
			plan: t.plan ? (t.plan as unknown as Record<string, unknown>) : null,
			running: false,
			lastLearnerAt: lastLearner ? schedule[t.messages.indexOf(lastLearner)]! : null,
			createdAt: schedule[0]!,
			updatedAt: last,
		});
		const deliveryOf = new Map(t.deliveries.map((d) => [d.messageId, d]));
		await db.insert(chatMessages).values(
			t.messages.map((m, i) => {
				const delivery = deliveryOf.get(m.id);
				const meta = delivery ? { ...m.meta, jobIds: delivery.toolUseIds.map((u) => jobIdOf.get(u)!) } : m.meta;
				return { id: m.id, chatId: id, seq: m.seq, role: m.role, content: m.content, meta, createdAt: schedule[i]! };
			}),
		);
	}
	counts.sessions = slots.length;

	// ---------------------------------------------------------------- background work behind those sessions
	let finishedJobs = 0;
	for (const slot of slots) {
		const t = slot.chat.transcript;
		const schedule = times.get(slot.key)!;
		const at = (messageId: string) => schedule[t.messages.findIndex((m) => m.id === messageId)]!;
		for (const job of t.jobs) {
			const delivery = t.deliveries.find((d) => d.toolUseIds.includes(job.toolUseId));
			if (!delivery) throw new Error(`the ${job.kind} in ${slot.key} was never handed back`);
			const out = resultOf(job);
			const started = at(job.messageId);
			const delivered = at(delivery.messageId);
			const finished = new Date(delivered.getTime() - 30_000);
			const jobId = jobIdOf.get(job.toolUseId)!;
			// Done, so the job runner never picks it up and spends anyone's money.
			await db.insert(jobs).values({ id: jobId, kind: job.kind, payload: out.payload, status: "done", attempts: 1, runAt: started, createdAt: started, updatedAt: finished });
			await db.insert(jobMeta).values({
				jobId,
				userId,
				chatId: chatIdOf.get(slot.key)!,
				toolUseId: job.toolUseId,
				kind: job.kind,
				title: job.title.slice(0, 160),
				activity: null,
				result: out.result,
				deliveredAt: delivered,
				createdAt: started,
				updatedAt: finished,
			});
			finishedJobs++;
		}
	}
	// The body each delivery carried was written by the content module; make sure it is what a finished job hands over.
	for (const slot of slots) {
		for (const d of slot.chat.transcript.deliveries) {
			const m = slot.chat.transcript.messages.find((x) => x.id === d.messageId)!;
			const body = String((m.content[0] as { text?: unknown }).text ?? "");
			for (const u of d.toolUseIds) {
				const job = slot.chat.transcript.jobs.find((j) => j.toolUseId === u)!;
				if (!body.includes(resultOf(job).body.slice(0, 80))) throw new Error(`the hand-back for the ${job.kind} in ${slot.key} does not match the job's result`);
			}
		}
	}

	// A track being planned: a design that is still running.
	await db.insert(trackDesigns).values({
		id: crypto.randomUUID(),
		userId,
		status: "running",
		input: DESIGN.input,
		activity: DESIGN.activity.map((a) => ({ at: new Date(now.getTime() - a.minutesAgo * 60_000).toISOString(), text: a.text })),
		createdAt: new Date(now.getTime() - 9 * 60_000),
		updatedAt: new Date(now.getTime() - 60_000),
	});
	counts.jobs = finishedJobs;

	// ---------------------------------------------------------------- side questions
	const closuresSlot = slots.find((s) => s.key === "closures")!;
	const closuresTimes = times.get("closures")!;
	for (const q of CLOSURE_SIDE_QUESTIONS) {
		const anchor = closuresSlot.chat.transcript.labels.get(q.after);
		const index = closuresSlot.chat.transcript.messages.findIndex((m) => m.id === anchor);
		if (index < 0) throw new Error(`no message labelled ${q.after} in the closures session`);
		await db.insert(sideQuestions).values({
			id: crypto.randomUUID(),
			userId,
			chatId: chatIdOf.get("closures")!,
			question: q.question,
			quote: q.quote,
			answer: q.answer,
			createdAt: new Date(closuresTimes[index]!.getTime() + q.secsAfter * 1000),
		});
	}

	// ---------------------------------------------------------------- sections: done, takeaways, reviews
	const lessonEnd = new Map<string, Date>();
	for (const l of lessons) lessonEnd.set(l.sectionKey, times.get(l.key)!.at(-1)!);
	let reviews = 0;
	for (const s of DONE_SECTIONS) {
		const end = lessonEnd.get(s.id);
		const doneAt = end ? new Date(end.getTime() + 5 * 60_000) : clock.at(s.daysAgo, s.at[0], s.at[1]);
		await db.insert(sectionProgress).values({ userId, trackId, sectionKey: s.id, done: true, doneAt, takeaway: s.takeaway, takeawayAt: new Date(doneAt.getTime() + 2 * 60_000), updatedAt: doneAt });
		for (const r of s.reviews) {
			await db.insert(sectionReviews).values({
				id: crypto.randomUUID(),
				userId,
				trackId,
				sectionKey: s.id,
				chatId: null,
				startedAt: clock.at(r.daysAgo, r.at[0], r.at[1]),
				sure: r.sure,
				verdict: r.verdict,
				note: r.note ?? null,
				early: false,
			});
			reviews++;
		}
	}
	counts.sections = DONE_SECTIONS.length;
	counts.reviews = reviews;

	// ---------------------------------------------------------------- learning log
	const logRows = [
		...LOG.map((l) => ({ at: clock.at(l.daysAgo, l.at[0], l.at[1]), day: clock.day(l.daysAgo), kind: l.kind, what: l.what, minutes: l.minutes, trackId: l.track ? trackId : null, takeaway: l.takeaway ?? null })),
		...DRILLS.map((d) => ({ at: clock.at(d.daysAgo, d.at[0], d.at[1]), day: clock.day(d.daysAgo), kind: "practice" as const, what: `Recalled ${plural(d.answered, "takeaway")}`, minutes: 2, trackId: null, takeaway: null })),
	];
	await db.insert(learningLog).values(logRows.map((r) => ({ id: crypto.randomUUID(), userId, ...r })));
	counts.log = logRows.length;

	// ---------------------------------------------------------------- flashcards and recall
	const cardRows = CARDS.map((c, i) => ({ id: crypto.randomUUID(), spec: c, at: clock.at(c.madeDaysAgo, 19, 30 + i) }));
	await db.insert(flashcards).values(cardRows.map(({ id, spec, at }) => ({ id, userId, front: spec.front, back: spec.back, source: spec.source, day: clock.day(spec.madeDaysAgo), createdAt: at, updatedAt: at })));
	const recall = [
		...cardRows.flatMap(({ id, spec }, i) =>
			spec.recall
				? [{ userId, cardKey: `card:${id}`, step: spec.recall.step, due: addDays(clock.day(spec.recall.answeredDaysAgo), RECALL_STEPS[spec.recall.step]!), lastAt: clock.at(spec.recall.answeredDaysAgo, 20, 15 + i) }]
				: [],
		),
		...TAKEAWAY_RECALL.map((r) => ({ userId, cardKey: `${trackId}:${r.section}`, step: r.step, due: addDays(clock.day(r.answeredDaysAgo), RECALL_STEPS[r.step]!), lastAt: clock.at(r.answeredDaysAgo, r.at[0], r.at[1]) })),
	];
	await db.insert(recallCards).values(recall);
	counts.cards = cardRows.length;
	counts.recall = recall.length;

	for (const r of REFLECTIONS) {
		await db.insert(weekReflections).values({ userId, week: weekStartOf(clock.day(7 * r.weeksAgo)), text: r.text, updatedAt: clock.at(7 * r.weeksAgo - 6 > 0 ? 7 * r.weeksAgo - 6 : 0, 18, 0) });
	}

	// ---------------------------------------------------------------- profile
	const [profile] = await db.select().from(publicProfiles).where(eq(publicProfiles.userId, userId)).limit(1);
	const handle = profile?.handle ?? (await freeHandle(db, userId, learner.name));
	const shared = ["1.1", "1.3", "1.5"].map((id) => `${trackId}:${id}`);
	await db
		.update(publicProfiles)
		.set({
			handle,
			displayName: profile?.displayName || learner.name,
			bio: profile?.bio || "Learning JavaScript the slow way, with the book open and a console beside it.",
			isPublic: handle !== null,
			hiddenBlocks: [],
			hiddenTrackIds: [],
			sharedTakeaways: shared,
			links: ["https://github.com/mayaok"],
			updatedAt: now,
		})
		.where(eq(publicProfiles.userId, userId));

	// ---------------------------------------------------------------- the knowledge graph
	await db.insert(graphSettings).values({ userId, enabled: true, graphTools: true, extractionTokens: 4096, render: {}, updatedAt: now });
	const sourceIdOf = new Map<string, string>(chatIdOf);
	const foldedAt = new Map<string, Date>();
	for (const slot of slots) foldedAt.set(slot.key, new Date(times.get(slot.key)!.at(-1)!.getTime() + 3 * 60_000));
	for (const n of NOTES) {
		const id = newSourceId();
		const importedAt = clock.at(n.daysAgo, n.at[0], n.at[1]);
		await db.insert(graphSources).values({ id, userId, title: n.title, kind: n.kind, characters: n.characters, importedAt });
		sourceIdOf.set(n.key, id);
		foldedAt.set(n.key, new Date(importedAt.getTime() + 4 * 60_000));
	}

	const nodeOf = new Map<string, string>();
	let graphState: GraphState = await loadGraph(db, userId);
	let folded = 0;
	for (const source of SOURCES) {
		const sourceId = sourceIdOf.get(source.source);
		if (!sourceId) throw new Error(`no session or notes called ${source.source}`);
		const slot = slots.find((s) => s.key === source.source);
		let anchors: Set<string> | null = null;
		let covered: Array<{ fp: string; tokens: number }> = [];
		const labels = slot?.chat.transcript.labels;
		if (slot) {
			const t = slot.chat.transcript;
			const stored: StoredMessage[] = t.messages.map((m, i) => ({ id: m.id, seq: m.seq, role: m.role, content: m.content, meta: m.meta, createdAt: times.get(slot.key)![i]! }));
			const readable = extractableMessages({ agent: t.agent, purpose: "lesson" }, stored);
			if (!readable) throw new Error(`${source.source} is never read into the graph`);
			const cover = coverageOf(readable, [], sha256);
			anchors = new Set(cover.slots.filter((s) => s.tokens > 0).map((s) => s.message.id));
			covered = cover.slots.filter((s) => s.tokens > 0).map((s) => ({ fp: s.fp, tokens: s.tokens }));
		}
		const submission = {
			propositions: source.ideas.map((i) => {
				const messageId = i.at ? labels?.get(i.at) : undefined;
				if (i.at && !messageId) throw new Error(`${source.source}: no message labelled ${i.at} for ${i.name}`);
				return { id: i.key, name: i.name, statement: i.statement, aliases: i.aliases ?? [], ...(messageId ? { messageId } : {}) };
			}),
			chains: source.chains.map((c) => ({ premises: c.premises, conclusion: c.conclusion })),
		};
		const parsed = parseFindings(submission, { anchors, existingIds: new Set() });
		if (!parsed.ok) throw new Error(`${source.source}: ${parsed.error}`);
		const links = Object.entries(source.links ?? {}).map(([key, to]) => {
			const linkTo = nodeOf.get(`${to.session}:${to.key}`);
			if (!linkTo) throw new Error(`${source.source}: ${key} links to ${to.session}:${to.key}, which is not in the graph yet`);
			return { id: key, linkTo };
		});
		const made: string[] = [];
		const merged = mergeFindings(graphState, sourceId, parsed.findings as SessionFindings, { links }, { now: foldedAt.get(source.source)!.toISOString(), newNodeId: () => {
			const id = `n_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
			made.push(id);
			return id;
		} });
		if (merged.stats.droppedChains > 0 || merged.stats.chains !== source.chains.length) throw new Error(`${source.source}: the graph kept ${merged.stats.chains} of ${source.chains.length} arguments`);
		let next = 0;
		const linkedKeys = new Set(links.map((l) => l.id));
		for (const idea of source.ideas) nodeOf.set(`${source.source}:${idea.key}`, linkedKeys.has(idea.key) ? links.find((l) => l.id === idea.key)!.linkTo : made[next++]!);
		await saveMerge(db, userId, merged);
		graphState = merged.state;
		if (covered.length) await addCoverage(db, userId, sourceId, covered, foldedAt.get(source.source)!);
		await setCheckpoint(db, userId, sourceId, foldedAt.get(source.source)!);
		folded++;
	}
	// Where the learner left each idea: a layout the app's own code works out, saved as if they had arranged it.
	const page = await graphPage(db, userId, now);
	const laidOut = layoutGraph({ ids: page.graph.nodes.map((n) => n.id), edges: page.graph.edges, clusters: page.graph.clusters });
	// The map starts fitted to the window, so a looser layout reads better than a tight one: spread it out a little.
	const positions = Object.fromEntries(Object.entries(laidOut).map(([id, p]) => [id, { x: Math.round(p.x * SPREAD * 100) / 100, y: Math.round(p.y * SPREAD * 100) / 100 }]));
	await savePositions(db, userId, positions, graphState, now);
	counts.ideas = graphState.nodes.length;
	counts.arguments = graphState.chains.length;
	counts.notes = NOTES.length;
	// The one argument the demo learner shows on the page: the one with the most premises.
	const showcase = [...graphState.chains].sort((a, b) => b.premises.length - a.premises.length || (a.id < b.id ? -1 : 1))[0];
	if (showcase) await db.update(publicProfiles).set({ argumentId: showcase.id }).where(eq(publicProfiles.userId, userId));

	// The tutor's note, written and shown, so the block can be looked at without an AI key. It says only what the seeded sessions cover.
	const [seen] = await db.select({ n: sql<number>`count(*)::int` }).from(chats).where(eq(chats.userId, userId));
	await db
		.update(publicProfiles)
		.set({ note: DEMO_NOTE.join("\n\n"), noteAt: clock.at(1, 19, 30), noteSessions: seen?.n ?? 0, showNote: true })
		.where(eq(publicProfiles.userId, userId));

	// ---------------------------------------------------------------- Settings: Your own AI, one fake connection, one computer
	if (options.ownAi) {
		const deps = { db, env: options.env, now: () => now } as AppDeps;
		encryptKey(options.env, FAKE_API_KEY); // fails early, with the app's own message, when no key can be made
		await db.update(subscriptions).set({ plan: "own_key", status: "active", interval: null, updatedAt: now }).where(eq(subscriptions.userId, userId));
		const connection = await addConnection(deps, userId, { provider: "openai", apiKey: FAKE_API_KEY });
		await updateConnection(deps, userId, connection.id, { models: ["gpt-4.1", "gpt-4.1-mini", "o4-mini", "gpt-4o"] });
		await saveSlots(deps, userId, {
			strong: { connectionId: connection.id, model: "gpt-4.1" },
			cheap: { connectionId: connection.id, model: "gpt-4.1-mini" },
			vision: { connectionId: connection.id, model: "gpt-4o" },
		});
		const { device } = await createDevice(db, userId, "MacBook Pro", now);
		const providers: ConnectProviderReport[] = [
			{ id: "claude-code", label: "Claude Code", models: [{ id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" }, { id: "claude-haiku-5-5", name: "Claude Haiku 5.5" }] },
			{ id: "local", label: "Local model server", models: [{ id: "qwen2.5-coder:14b", name: "Qwen2.5 Coder 14B" }, { id: "llama3.1:8b", name: "Llama 3.1 8B" }] },
		];
		await db.update(connectDevices).set({ providers, lastUsedAt: now, createdAt: clock.at(6, 18, 5) }).where(eq(connectDevices.id, device.id));
		await syncComputerConnection(db, userId, now);
		counts.connections = 1;
		counts.computers = 1;
	}

	// ---------------------------------------------------------------- the summary, read back through the app's own views
	const state = await loadLearner(db, userId, now);
	const today = await todayPage(db, state, now);
	const ctx2 = await studyContext(db, userId, now);
	const progress = progressViewOf(ctx2);
	const thisWeek = await weekView(db, userId, now);
	const lastWeek = await weekView(db, userId, now, clock.day(7));
	const notebook = await notebookView(db, userId, now);
	const recallNow = await recallView(db, userId, now);
	const cardList = await listFlashcards(db, userId, now);
	const profilePageNow = await profilePage(db, userId, now, options.env.WEB_ORIGIN);
	const background = await listBackground(db, userId);
	const studyDays = progress.calendar.weeks.flat().filter((d) => d.level > 0).length;
	const summary = state.tracks.find((t) => t.row.id === trackId)!.view;

	say(`Today: ${today.sets.sets.map((s) => `${s.title.toLowerCase()} ${s.state}`).join(", ")}; ${plural(today.recallDue, "takeaway")} to recall; "${today.continueSession?.title ?? "no session"}" is ${today.continueSession?.pendingQuestion ? "waiting for an answer" : "open"}.`);
	say(`Tracks: ${summary.title}, ${summary.done} of ${summary.total} sections done, section ${summary.next?.id ?? "-"} in progress, ${plural(summary.dueReviews.length, "review")} due.`);
	say(`Progress: ${plural(studyDays, "study day")} on the calendar, streak ${progress.streak.current} (longest ${progress.streak.longest}), about ${progress.week.minutes} minutes in the last 7 days.`);
	say(`Week in review: ${thisWeek.range} (${plural(thisWeek.studyDays, "day")}, about ${thisWeek.minutes} minutes), ${lastWeek.range} (${plural(lastWeek.studyDays, "day")}, about ${lastWeek.minutes} minutes), each with takeaways; a reflection on the two weeks before.`);
	say(`Notebook: ${plural(notebook.items.length, "takeaway")}, ${notebook.items.filter((i) => i.kind === "section").length} from sections and ${notebook.items.filter((i) => i.kind === "log").length} from the learning log.`);
	say(`Recall: ${plural(recallNow.dueCount, "card")} due now, more coming back later (next on ${recallNow.nextDue ?? "no day yet"}); ${plural(recall.length, "answer")} on record.`);
	say(`Cards: ${plural(cardList.cards.length, "flashcard")}, ${cardList.cards.filter((c) => c.source === "Written by hand").length} written by hand and ${cardList.cards.filter((c) => c.source !== "Written by hand").length} made from lessons, ${cardList.dueCount} due.`);
	say(`Profile: ${plural(profilePageNow.view.topics.length, "topic")} the learner knows, ${profilePageNow.view.calibration ? "a calibration line" : "no calibration yet"}, ${profilePageNow.url ? `a public page at ${profilePageNow.url}` : "a private page"}.`);
	say(`Knowledge graph: ${plural(graphState.nodes.length, "idea")} joined by ${plural(graphState.chains.length, "argument")} from ${plural(folded - NOTES.length, "session")} and ${plural(NOTES.length, "set of notes", "sets of notes")}, with saved positions for every idea.`);
	say(`Background agents: ${plural(background.filter((j) => j.status === "done").length, "finished job")} (research note, figure, demonstration) and ${background.filter((j) => j.status === "running").length} track being planned. The planned track stays "running" until it is cancelled from its page, which also stops a new design from starting.`);
	say(`Sessions: ${plural(slots.length, "chat")} in the sidebar (${lessons.length} lessons and ${frees.length} free sessions, one of them practice), two side questions on the closures session, one session waiting on an answer.`);
	if (options.ownAi) say("Settings: Your own AI plan with one saved connection (OpenAI, key ending 0000, obviously fake) and Strong, Cheap and Vision slots set, and one paired computer (MacBook Pro) with Claude Code and a local model server. Model calls on this plan will fail, because the key is not real.");
	else say("Settings: unchanged. Add --own-ai to fill Connections and My computer.");

	return { userId, trackId, lines: ctx.lines, counts };
}

function dayOfZone(at: Date, clock: Clock): string {
	return new Intl.DateTimeFormat("en-CA", { timeZone: clock.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** A public address for the learner that is free: their name, kept to a-z, 0-9 and inner hyphens. */
async function freeHandle(db: Db, userId: string, name: string): Promise<string | null> {
	const base = name
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 24);
	const candidates = [base, `${base}-${userId.slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, "x")}`, `learner-${userId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, "x")}`].filter((h) => /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(h));
	for (const handle of candidates) {
		if (RESERVED_HANDLES.has(handle)) continue;
		const [taken] = await db.select({ userId: publicProfiles.userId }).from(publicProfiles).where(eq(publicProfiles.handle, handle)).limit(1);
		if (!taken) return handle;
	}
	return null;
}
