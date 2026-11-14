/**
 * The demo data script (apps/api/scripts/seed-demo.ts). One learner is seeded on a throwaway PGlite, and every page
 * the owner wants to see full is read back through the same endpoints the web app calls.
 */
import vm from "node:vm";
import { and, count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { ChatSummary, ChatView, ProfilePage, RecallView } from "@renfy/core/contract";
import type { ConnectDeviceView } from "@renfy/core/connect";
import type { ConnectionsView } from "@renfy/core/connections";
import type { CourseSummary, CourseView } from "@renfy/core/course";
import type { FlashcardList } from "@renfy/core/flashcards";
import type { GraphPage } from "@renfy/core/contract";
import { simplifyChains } from "@renfy/core/graph";
import type { NotebookView } from "@renfy/core/notebook";
import type { ProgressView } from "@renfy/core/progress";
import type { SideQuestionView } from "@renfy/core/workspace";
import { checkSvg, demoProblem, type BackgroundView } from "@renfy/core/teaching";
import type { WeekReview } from "@renfy/core/week-review";
import {
	chatMessages,
	chats,
	connectDevices,
	flashcards,
	graphNodes,
	jobMeta,
	jobs,
	learningLog,
	modelConnections,
	recallCards,
	sectionProgress,
	subscriptions,
	trackDesigns,
	tracks,
} from "@renfy/db";
import { main, SeedRefusal, type SeedResult } from "../scripts/seed-demo.ts";
import { JS_LIBRARY_ID } from "../scripts/seed-demo/run.ts";
import { decryptKey } from "../src/services/own-key.ts";
import { loadMessages } from "../src/services/tutor/store.ts";
import { toTranscript } from "../src/services/tutor/transcript.ts";
import type { StoredMessage } from "../src/services/tutor/types.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const NOW = new Date("2026-03-10T12:00:00Z");
const FAKE_KEY = "sk-demo-not-a-real-key-0000";

const quiet = () => undefined;
const opts = (t: TestApp, who: SignedUp, extra: Record<string, unknown> = {}) => ({ email: who.email, now: t.deps.now!(), env: t.env, log: quiet, nodeEnv: "development", ...extra });

async function read<T>(t: TestApp, who: SignedUp, path: string): Promise<T> {
	const res = await t.request(path, { headers: who.headers });
	expect(res.status, `${path} -> ${res.status}`).toBe(200);
	return (await res.json()) as T;
}

/** Every tool call must be answered by the very next learner message, or the chat could not be replayed to the model. */
function unansweredToolCalls(messages: StoredMessage[]): string[] {
	const bad: string[] = [];
	messages.forEach((m, i) => {
		if (m.role !== "assistant") return;
		const uses = m.content.filter((b) => b.type === "tool_use").map((b) => String(b.id));
		if (uses.length === 0) return;
		const next = messages[i + 1];
		// Only a question may be left open, and only at the very end.
		if (!next) return;
		const answered = new Set(next.content.filter((b) => b.type === "tool_result").map((b) => String(b.tool_use_id)));
		for (const id of uses) if (!answered.has(id)) bad.push(id);
	});
	return bad;
}

describe("seed-demo: one learner's pages", () => {
	let t: TestApp;
	let me: SignedUp;
	let other: SignedUp;
	let result: SeedResult;

	beforeAll(async () => {
		t = await makeTestApp({ now: NOW });
		me = await t.signUp(undefined, "Maya Okafor", { timeZone: "Asia/Kolkata" });
		other = await t.signUp(undefined, "Someone Else");
		result = await main(t.db, opts(t, me, { ownAi: true }));
	}, 120_000);

	it("prints a short summary of what each page got", () => {
		expect(result.lines.length).toBeGreaterThan(8);
		expect(result.lines.join("\n")).toMatch(/Knowledge graph/);
		expect(result.lines.join("\n")).toMatch(/Today/);
	});

	it("fills Today: reviews due, a session in progress, and a streak", async () => {
		const today = await read<{ sets: { sets: Array<{ key: string; state: string }>; current: string | null }; recallDue: number; continueSession: { title: string; pendingQuestion: boolean } | null; streak: { current: number; longest: number }; workout: { warmup: { items: unknown[] }; main: { section: { id: string } } | null }; weekMinutes: number }>(t, me, "/api/v1/today");
		expect(today.sets.sets.map((s) => s.key)).toEqual(["warmup", "main", "cooldown"]);
		expect(today.sets.current).toBe("warmup");
		expect(today.workout.warmup.items.length).toBeGreaterThanOrEqual(2);
		expect(today.workout.main?.section.id).toBe("1.6");
		expect(today.continueSession?.title).toBe("JS 1.6: The Secret Life of Objects");
		expect(today.continueSession?.pendingQuestion).toBe(true);
		expect(today.recallDue).toBeGreaterThanOrEqual(5);
		expect(today.streak.current).toBeGreaterThanOrEqual(3);
		expect(today.streak.longest).toBeGreaterThanOrEqual(7);
		expect(today.weekMinutes).toBeGreaterThan(60);
	});

	it("fills Tracks: the JavaScript track with sections done and the current one in progress", async () => {
		const list = await read<{ active: CourseSummary[]; archived: CourseSummary[] }>(t, me, "/api/v1/tracks");
		expect(list.active).toHaveLength(1);
		const summary = list.active[0]!;
		expect(summary.title).toBe("JavaScript with Eloquent JavaScript");
		expect(summary.done).toBe(6);
		expect(summary.total).toBe(22);
		const track = await read<CourseView>(t, me, `/api/v1/tracks/${summary.id}`);
		expect(track.next?.id).toBe("1.6");
		expect(track.next?.sessions).toHaveLength(1);
		const done = track.chapters.flatMap((c) => c.sections).filter((s) => s.done);
		expect(done.map((s) => s.id)).toEqual(["0.1", "1.1", "1.2", "1.3", "1.4", "1.5"]);
		expect(done.every((s) => (s.takeaway ?? "").length > 20)).toBe(true);
		expect(track.dueReviews.length).toBeGreaterThanOrEqual(2);
	});

	it("fills Progress with about three weeks of study", async () => {
		const p = await read<ProgressView>(t, me, "/api/v1/progress");
		expect(p.empty).toBe(false);
		const days = p.calendar.weeks.flat().filter((d) => d.level > 0);
		expect(days.length).toBeGreaterThanOrEqual(16);
		expect(Math.min(...days.map((d) => d.day.length))).toBe(10);
		expect(p.streak.longest).toBeGreaterThanOrEqual(7);
		expect(p.week.minutes).toBeGreaterThan(60);
		expect(p.tracks).toHaveLength(1);
		expect(p.timeline.length).toBeGreaterThanOrEqual(10);
		const kinds = new Set(p.timeline.flatMap((d) => d.items.map((i) => i.kind)));
		for (const k of ["lesson", "finished", "log"]) expect(kinds.has(k as never), k).toBe(true);
	});

	it("fills Week in review for this week and the weeks before", async () => {
		const week = await read<WeekReview>(t, me, "/api/v1/week");
		// The test clock is a Tuesday, so this week so far is Monday and today.
		expect(week.empty).toBe(false);
		expect(week.studyDays).toBeGreaterThanOrEqual(2);
		const last = await read<WeekReview>(t, me, `/api/v1/week?of=${week.prevHref.split("=")[1]}`);
		expect(last.empty).toBe(false);
		expect(last.groups.length).toBeGreaterThan(0);
		expect(last.minutes).toBeGreaterThan(30);
		expect(last.reflection.length).toBeGreaterThan(40);
		const before = await read<WeekReview>(t, me, `/api/v1/week?of=${last.prevHref.split("=")[1]}`);
		expect(before.empty).toBe(false);
	});

	it("fills the Notebook with about a dozen takeaways", async () => {
		const nb = await read<NotebookView>(t, me, "/api/v1/notebook");
		expect(nb.items.length).toBeGreaterThanOrEqual(12);
		expect(nb.items.filter((i) => i.kind === "section")).toHaveLength(6);
		expect(nb.items.filter((i) => i.kind === "log").length).toBeGreaterThanOrEqual(6);
		expect(nb.items.every((i) => i.text.length > 25 && i.at !== null)).toBe(true);
		expect(nb.tracks).toHaveLength(1);
	});

	it("fills Recall with items due today and later, some answered before", async () => {
		const recall = await read<RecallView>(t, me, "/api/v1/recall");
		expect(recall.dueCount).toBeGreaterThanOrEqual(5);
		expect(recall.cards.length).toBeGreaterThanOrEqual(5);
		expect(recall.cards.some((c) => c.kind === "card")).toBe(true);
		expect(recall.cards.some((c) => c.kind !== "card")).toBe(true);
		expect(recall.nextDue).not.toBeNull();
		const history = await t.db.select().from(recallCards).where(eq(recallCards.userId, me.userId));
		expect(history.length).toBeGreaterThanOrEqual(8);
		expect(history.some((h) => h.step >= 2)).toBe(true);
	});

	it("fills Cards: about 15, written by hand and made from lessons, some due", async () => {
		const list = await read<FlashcardList>(t, me, "/api/v1/flashcards");
		expect(list.cards).toHaveLength(15);
		const sources = new Set(list.cards.map((c) => c.source));
		expect(sources.has("Written by hand")).toBe(true);
		expect([...sources].some((s) => s.startsWith("JS "))).toBe(true);
		expect(list.dueCount).toBeGreaterThanOrEqual(3);
		expect(list.cards.some((c) => c.due > "2026-03-10")).toBe(true);
		for (const c of list.cards) {
			expect(c.front.endsWith("?")).toBe(true);
			expect(c.back.length).toBeGreaterThan(10);
		}
	});

	it("fills Profile: what the learner knows, calibration and a public page", async () => {
		const page = await read<ProfilePage>(t, me, "/api/v1/profile");
		expect(page.view.topics.length).toBeGreaterThanOrEqual(2);
		expect(page.view.calibration?.sentence).toMatch(/very sure/);
		expect(page.view.tracks).toHaveLength(1);
		expect(page.view.takeaways.length).toBe(6);
		expect(page.settings.public).toBe(true);
		expect(page.settings.name).toBe("Maya Okafor");
		expect(page.settings.handle).toMatch(/^[a-z0-9-]{3,30}$/);
		expect(page.url).toContain(`/u/${page.settings.handle}`);
		expect(page.preview?.takeaways?.length).toBeGreaterThan(0);
		const pub = await t.request(`/api/v1/public/profiles/${page.settings.handle}`);
		expect(pub.status).toBe(200);
	});

	it("fills the public file, version 2: numbers, days, shelf, graph, an argument, and no ids", async () => {
		const page = await read<ProfilePage>(t, me, "/api/v1/profile");
		const show = page.show;
		expect(show.version).toBe(2);
		expect(show.avatar).toMatch(/^[a-z0-9]{6,16}$/);
		expect(show.links).toEqual(["https://github.com/mayaok"]);
		expect(show.numbers!.ideas).toBeGreaterThanOrEqual(30);
		expect(show.numbers!.sessions).toBeGreaterThan(5);
		expect(show.days!.length).toBeGreaterThan(5);
		expect(show.shelf).toHaveLength(1);
		expect(show.now?.title).toBe(show.shelf![0]!.title);
		expect(show.graph!.nodes.length).toBe(show.graph!.ideas);
		expect(show.graph!.edges.length).toBeGreaterThan(5);
		expect(show.graph!.labels.length).toBeGreaterThan(0);
		expect(show.argument!.premises.length).toBeGreaterThan(0);
		// The demo learner has a tutor's note and shows it, so the block can be looked at without an AI key.
		expect(page.note!.paragraphs).toHaveLength(2);
		expect(page.settings.showNote).toBe(true);
		expect(show.note!.paragraphs[1]).toMatch(/^Still building:/);
		expect(show.note!.sessions).toBe(show.numbers!.sessions);
		expect(show.areas!.length).toBeGreaterThan(0);
		expect(show.takeaways!.length).toBeGreaterThan(0);
		expect(page.arguments.length).toBe(show.graph!.arguments);
		const text = JSON.stringify(show);
		expect(text).not.toMatch(/n_[0-9a-f]{12}|arg_[0-9a-f]{12}/);
	});

	it("fills the Knowledge graph: ideas, arguments, notes, regions and saved positions", async () => {
		const g = await read<GraphPage>(t, me, "/api/v1/graph");
		const ideas = g.graph.propositions;
		expect(ideas.length).toBeGreaterThanOrEqual(30);
		expect(g.graph.chains.length).toBeGreaterThanOrEqual(12);
		expect(g.graph.impLinks.length).toBeGreaterThanOrEqual(5);
		expect(g.graph.clusters.length).toBeGreaterThanOrEqual(5);
		expect(g.sources).toHaveLength(2);
		expect(g.sources.every((s) => s.ideas > 0)).toBe(true);
		expect(g.work).toEqual({ pending: 0, waiting: false });
		// Invariants of the graph: ids, endpoints, no self-reference, nothing redundant, provenance that exists.
		const ids = new Set(ideas.map((n) => n.id));
		for (const n of ideas) {
			expect(n.id).toMatch(/^n_[0-9a-f]{12}$/);
			expect(n.name.length).toBeGreaterThan(2);
			expect(n.statement.length).toBeGreaterThan(30);
			expect(n.provenance.length).toBeGreaterThan(0);
		}
		for (const c of g.graph.chains) {
			expect(c.id).toMatch(/^arg_[0-9a-f]{12}$/);
			expect(c.premises.length).toBeGreaterThan(0);
			expect(c.premises.includes(c.conclusion)).toBe(false);
			expect(ids.has(c.conclusion)).toBe(true);
			for (const p of c.premises) expect(ids.has(p)).toBe(true);
		}
		expect(simplifyChains(g.graph.chains)).toHaveLength(g.graph.chains.length);
		const known = new Set([...Object.keys(g.graph.sessions), ...Object.keys(g.graph.fileSources)]);
		for (const n of ideas) for (const p of n.provenance) expect(known.has(p.chatId), `${n.name} came from ${p.chatId}`).toBe(true);
		// Every idea and every junction has a saved place.
		const placed = g.graph.positions ?? {};
		for (const n of g.graph.nodes) expect(placed[n.id], `place of ${n.name}`).toBeDefined();
		// An idea taught twice keeps one node with both sessions behind it.
		expect(ideas.some((n) => n.provenance.length >= 2 && n.aliases.length >= 1)).toBe(true);
		// Folded sessions are marked as read.
		const checkpoints = await t.db.query.graphCheckpoints.findMany({ where: (c, { eq: is }) => is(c.userId, me.userId) });
		expect(checkpoints.length).toBeGreaterThanOrEqual(8);
		expect((await t.db.query.graphCoverage.findMany({ where: (c, { eq: is }) => is(c.userId, me.userId) })).length).toBeGreaterThan(10);
	});

	it("fills Background agents: finished research, a figure and a demonstration, and a track being planned", async () => {
		const bg = await read<BackgroundView>(t, me, "/api/v1/background");
		const byKind = (k: string) => bg.jobs.filter((j) => j.kind === k);
		const research = byKind("research")[0]!;
		expect(research.status).toBe("done");
		expect(research.text).toMatch(/Promise\.allSettled/);
		expect(research.text).toMatch(/developer\.mozilla\.org/);
		expect(byKind("visual")[0]).toMatchObject({ status: "done" });
		expect(byKind("demo")[0]).toMatchObject({ status: "done" });
		const design = byKind("design")[0]!;
		expect(design.status).toBe("running");
		expect(design.activity).toBeTruthy();
		// Nothing is left in the queue for the job runner to pick up and spend money on.
		const open = await t.db.select().from(jobs).where(eq(jobs.status, "queued"));
		expect(open).toEqual([]);
		// What was stored passes the checks the app applies to model-written pictures and pages.
		const metas = await t.db.select().from(jobMeta).where(eq(jobMeta.userId, me.userId));
		for (const m of metas) {
			const r = m.result as { svg?: string; html?: string; text?: string };
			if (r.svg) expect(checkSvg(r.svg)).toMatchObject({ ok: true });
			if (r.html) {
				expect(demoProblem(r.html)).toBeNull();
				for (const s of r.html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) expect(() => new vm.Script(s[1] ?? "")).not.toThrow();
			}
			expect(m.deliveredAt).not.toBeNull();
		}
	});

	it("fills the sessions list with eight chats of every kind", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		expect(list).toHaveLength(8);
		expect(list.filter((c) => c.purpose === "lesson")).toHaveLength(4);
		expect(list.filter((c) => c.purpose === "free")).toHaveLength(4);
		expect(list.filter((c) => c.agent === "practitioner")).toHaveLength(1);
		expect(list[0]!.title).toBe("JS 1.6: The Secret Life of Objects");
		for (const c of list) expect(c.title).not.toMatch(/sample|lorem|test/i);
	});

	it("gives every chat a transcript that parses and can be replayed", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		const kinds = new Set<string>();
		for (const c of list) {
			const view = await read<ChatView>(t, me, `/api/v1/chats/${c.id}`);
			expect(view.items.length, c.title).toBeGreaterThan(4);
			expect(view.running).toBe(false);
			const stored = await loadMessages(t.db, c.id);
			expect(unansweredToolCalls(stored), c.title).toEqual([]);
			expect(toTranscript(stored).pending).toBe(view.pending);
			// Messages are in order, with real times, one learner message first.
			expect(stored[0]!.role).toBe("user");
			expect(stored[0]!.meta?.kind).toBe("opening");
			for (let i = 1; i < stored.length; i++) {
				expect(stored[i]!.seq).toBe(stored[i - 1]!.seq + 1);
				expect(stored[i]!.createdAt.getTime()).toBeGreaterThanOrEqual(stored[i - 1]!.createdAt.getTime());
				expect(stored[i]!.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
			}
			for (const i of view.items) {
				kinds.add(i.type === "question" ? `question:${i.tool}` : i.type);
				if (i.type === "question" && i.answered) {
					expect(i.answered.answer === "" ? "dontKnow" : "answer").toBe("answer");
				}
			}
		}
		for (const k of ["plan", "question:probe", "question:quiz", "question:explain", "question:code", "problem", "conclusion", "work", "learner"]) expect(kinds.has(k), k).toBe(true);
	});

	it("leaves the finished lessons with no open question, and the section lesson waiting on an answer", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		const byTitle = new Map(list.map((c) => [c.title, c.id]));
		const closures = await read<ChatView>(t, me, `/api/v1/chats/${byTitle.get("Closures in JavaScript")}`);
		expect(closures.pending).toBeNull();
		expect(closures.items.at(-1)?.type).toBe("tutor");
		expect(closures.agent).toBe("teacher");
		const functions = await read<ChatView>(t, me, `/api/v1/chats/${byTitle.get("JS 1.3: Functions")}`);
		expect(functions.pending).toBeNull();
		expect(functions.section).toMatchObject({ key: "1.3", done: true });
		const current = await read<ChatView>(t, me, `/api/v1/chats/${byTitle.get("JS 1.6: The Secret Life of Objects")}`);
		expect(current.pending).not.toBeNull();
		expect(current.section).toMatchObject({ key: "1.6", done: false });
		const plan = current.items.find((i) => i.type === "plan");
		expect(plan?.type === "plan" && plan.current).toBeTruthy();
		const practice = await read<ChatView>(t, me, `/api/v1/chats/${byTitle.get("Practice: recursion in JavaScript")}`);
		expect(practice.agent).toBe("practitioner");
		expect(practice.pending).toBeNull();
		expect(practice.items.some((i) => i.type === "conclusion" && i.outcome === "solvedWithHints")).toBe(true);
	});

	it("shows graded answers with their verdicts, and a coding question with its test run", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		const first = await read<ChatView>(t, me, `/api/v1/chats/${list.find((c) => c.title === "JS 1.1: Values, Types, and Operators")!.id}`);
		const graded = first.items.filter((i) => i.type === "question" && i.answered && typeof i.answered.correct === "boolean");
		expect(graded.length).toBeGreaterThanOrEqual(4);
		expect(graded.some((i) => i.type === "question" && i.answered?.correct === true)).toBe(true);
		expect(graded.some((i) => i.type === "question" && i.answered?.correct === false)).toBe(true);
		const fns = await read<ChatView>(t, me, `/api/v1/chats/${list.find((c) => c.title === "JS 1.3: Functions")!.id}`);
		const code = fns.items.find((i) => i.type === "question" && i.tool === "code");
		expect(code?.type === "question" && code.code?.runnable).toBe(true);
		expect(code?.type === "question" && code.answered?.run?.status).toBe("passed");
		// The tests stay on the server, and are served only while the question is open: this one is answered.
		const q = code as Extract<typeof code, { type: "question" }>;
		expect((await t.request(`/api/v1/chats/${fns.id}/tests/${q.id}`, { headers: me.headers })).status).toBe(404);
		const stored = (await loadMessages(t.db, fns.id)).flatMap((m) => m.content).find((b) => b.type === "tool_use" && b.id === q.id);
		const testCode = String(((stored!.input as { tests: { code: string } }).tests).code);
		expect(testCode).toMatch(/load\(\['makeCounter'\]\)/);
		// They compile as the body of the async function the browser sandbox builds, and its first checks pass on the model solution.
		const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...a: unknown[]) => Promise<void>;
		expect(() => new AsyncFunction("load", "assert", "assertEqual", "test", "console", testCode)).not.toThrow();
		const solution = String((stored!.input as { modelSolution: string }).modelSolution).match(/```js\n([\s\S]*?)```/)![1]!;
		const failures: string[] = [];
		const registered: Array<() => void> = [];
		const body = new AsyncFunction("load", "assert", "assertEqual", "test", "console", testCode);
		await body(
			(names: string[]) => new Function(`${solution}\nreturn {${names.join(",")}};`)(),
			(c: unknown, m?: string) => { if (!c) throw new Error(m ?? "a check did not hold"); },
			(a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
			(_name: string, fn: () => void) => registered.push(fn),
			console,
		);
		for (const fn of registered) {
			try {
				fn();
			} catch (e) {
				failures.push((e as Error).message);
			}
		}
		expect(registered).toHaveLength(3);
		expect(failures).toEqual([]);
	});

	it("puts a figure, a demonstration and research into the sessions that asked for them", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		const loop = await read<ChatView>(t, me, `/api/v1/chats/${list.find((c) => c.title === "The event loop")!.id}`);
		const work = loop.items.filter((i) => i.type === "work");
		expect(work.map((w) => w.type === "work" && w.kind).sort()).toEqual(["demo", "visual"]);
		expect(work.every((w) => w.type === "work" && w.status === "done" && w.jobId)).toBe(true);
		const promises = await read<ChatView>(t, me, `/api/v1/chats/${list.find((c) => c.title === "Promises")!.id}`);
		expect(promises.items.find((i) => i.type === "work")).toMatchObject({ kind: "research", status: "done" });
		expect(promises.pending).toBeNull();
	});

	it("keeps two side questions on one chat", async () => {
		const list = await read<ChatSummary[]>(t, me, "/api/v1/chats?limit=100");
		const closures = list.find((c) => c.title === "Closures in JavaScript")!;
		const side = await read<SideQuestionView[]>(t, me, `/api/v1/chats/${closures.id}/side-questions`);
		expect(side).toHaveLength(2);
		expect(side[0]!.quote).toBeTruthy();
		expect(side.every((s) => s.question.endsWith("?") && s.answer.length > 80)).toBe(true);
		for (const c of list) {
			if (c.id === closures.id) continue;
			expect(await read<SideQuestionView[]>(t, me, `/api/v1/chats/${c.id}/side-questions`)).toEqual([]);
		}
	});

	it("fills Settings: Connections on Your own AI, and My computer with a paired device", async () => {
		const view = await read<ConnectionsView>(t, me, "/api/v1/connections");
		expect(view.enabled).toBe(true);
		expect(view.connections).toHaveLength(1);
		const conn = view.connections[0]!;
		expect(conn).toMatchObject({ provider: "openai", last4: "0000" });
		expect(conn.models.length).toBeGreaterThanOrEqual(3);
		expect(JSON.stringify(view)).not.toContain(FAKE_KEY);
		expect(view.slots.strong).toMatchObject({ connectionId: conn.id });
		expect(view.slots.cheap).toMatchObject({ connectionId: conn.id });
		expect(view.computer).toMatchObject({ paired: 1 });
		expect(view.models.some((m) => m.provider === "computer")).toBe(true);
		const devices = await read<ConnectDeviceView[]>(t, me, "/api/v1/connect/devices");
		expect(devices).toHaveLength(1);
		expect(devices[0]!.providers.length).toBeGreaterThanOrEqual(2);
		expect(devices[0]!.providers.every((p) => p.models.length > 0)).toBe(true);
		// The key is stored the way real keys are: encrypted, readable only with the app's key, never in the clear.
		const [row] = await t.db.select().from(modelConnections).where(and(eq(modelConnections.userId, me.userId), eq(modelConnections.provider, "openai")));
		expect(row!.ciphertext).not.toContain("demo");
		expect(decryptKey(t.env, row!)).toBe(FAKE_KEY);
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, me.userId));
		expect(sub!.plan).toBe("own_key");
		// The pairing token is not kept anywhere, only its hash.
		const [device] = await t.db.select().from(connectDevices).where(eq(connectDevices.userId, me.userId));
		expect(device!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
	});

	it("writes dates relative to now, on the learner's own days", async () => {
		const log = await t.db.select().from(learningLog).where(eq(learningLog.userId, me.userId));
		const oldest = log.map((l) => l.day).sort()[0]!;
		expect(oldest >= "2026-02-14" && oldest <= "2026-02-22").toBe(true);
		const progress = await t.db.select().from(sectionProgress).where(eq(sectionProgress.userId, me.userId));
		expect(progress.every((p) => p.doneAt && p.doneAt.getTime() < NOW.getTime())).toBe(true);
		const design = await t.db.select().from(trackDesigns).where(eq(trackDesigns.userId, me.userId));
		expect(design[0]!.createdAt.getTime()).toBeLessThan(NOW.getTime());
		const ownerless = await t.db.select().from(chats).where(eq(chats.userId, other.userId));
		expect(ownerless).toEqual([]);
	});

	it("leaves the other learner alone", async () => {
		const theirs = await Promise.all([
			t.db.select({ n: count() }).from(chats).where(eq(chats.userId, other.userId)),
			t.db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, other.userId)),
			t.db.select({ n: count() }).from(graphNodes).where(eq(graphNodes.userId, other.userId)),
			t.db.select({ n: count() }).from(tracks).where(eq(tracks.userId, other.userId)),
		]);
		expect(theirs.map((r) => r[0]!.n)).toEqual([0, 0, 0, 0]);
		const today = await read<{ courses: unknown[]; recallDue: number }>(t, other, "/api/v1/today");
		expect(today.courses).toEqual([]);
		expect(today.recallDue).toBe(0);
		const conns = await read<ConnectionsView>(t, other, "/api/v1/connections");
		expect(conns.enabled).toBe(false);
	});
});

describe("seed-demo: without --own-ai", () => {
	it("leaves the plan, the connections and the computers alone", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		await main(t.db, opts(t, me));
		const view = await read<ConnectionsView>(t, me, "/api/v1/connections");
		expect(view.enabled).toBe(false);
		expect(view.connections).toEqual([]);
		expect(view.computer).toBeNull();
		expect(await read<ConnectDeviceView[]>(t, me, "/api/v1/connect/devices")).toEqual([]);
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, me.userId));
		expect(sub!.plan).toBe("trial");
	}, 120_000);

	it("works for a learner whose time zone is far from UTC and keeps today's session on today", async () => {
		const t = await makeTestApp({ now: new Date("2026-03-10T19:30:00Z") });
		const me = await t.signUp(undefined, "Aroha Ngata", { timeZone: "Pacific/Auckland" });
		await main(t.db, { ...opts(t, me) });
		const today = await read<{ today: string; continueSession: { updatedAt: string } | null; sets: { sets: Array<{ key: string; state: string }> } }>(t, me, "/api/v1/today");
		// 19:30 UTC is 08:30 on 11 March in Auckland.
		expect(today.today).toBe("2026-03-11");
		expect(today.continueSession).not.toBeNull();
		expect(today.sets.sets.find((s) => s.key === "main")?.state).toBe("done");
		const progress = await read<ProgressView>(t, me, "/api/v1/progress");
		expect(progress.streak.current).toBeGreaterThanOrEqual(3);
	}, 120_000);

	it("still reads well when the clock is just after midnight", async () => {
		const t = await makeTestApp({ now: new Date("2026-03-10T00:07:00Z") });
		const me = await t.signUp();
		await main(t.db, opts(t, me));
		const stored = await t.db.select().from(chatMessages);
		expect(stored.every((m) => m.createdAt.getTime() <= new Date("2026-03-10T00:07:00Z").getTime())).toBe(true);
		const today = await read<{ continueSession: unknown }>(t, me, "/api/v1/today");
		expect(today.continueSession).not.toBeNull();
	}, 120_000);
});

describe("seed-demo: refusals", () => {
	it("refuses to run in production", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		await expect(main(t.db, opts(t, me, { nodeEnv: "production" }))).rejects.toThrow(SeedRefusal);
		await expect(main(t.db, opts(t, me, { nodeEnv: "production" }))).rejects.toThrow(/production/);
		expect(await t.db.select().from(chats)).toEqual([]);
	});

	it("refuses a database that is not on this computer, and says which host", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		const remote = main(t.db, opts(t, me, { databaseUrl: "postgres://renfy:secret@db.example.com:5432/renfy" }));
		await expect(remote).rejects.toThrow(SeedRefusal);
		await expect(main(t.db, opts(t, me, { databaseUrl: "postgres://renfy:secret@db.example.com:5432/renfy" }))).rejects.toThrow(/db\.example\.com/);
		// The password is never echoed back.
		await expect(main(t.db, opts(t, me, { databaseUrl: "postgres://renfy:secret@db.example.com:5432/renfy" }))).rejects.not.toThrow(/secret/);
		await expect(main(t.db, opts(t, me, { databaseUrl: "not a url" }))).rejects.toThrow(SeedRefusal);
		expect(await t.db.select().from(chats)).toEqual([]);
	});

	it("accepts localhost, 127.0.0.1 and ::1", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		for (const url of ["postgres://u:p@localhost:5433/renfy", "postgres://u:p@127.0.0.1/renfy", "postgresql://u:p@[::1]:5432/renfy"]) {
			await expect(main(t.db, opts(t, me, { databaseUrl: url, reset: true, email: "nobody@example.com" }))).rejects.toThrow(/Sign up/);
		}
	});

	it("asks the learner to sign up first when there is no such learner", async () => {
		const t = await makeTestApp({ now: NOW });
		const err = await main(t.db, { email: "nobody@example.com", now: NOW, env: t.env, log: quiet }).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(SeedRefusal);
		expect((err as Error).message).toMatch(/Sign up/);
		expect((err as Error).message).toMatch(/nobody@example\.com/);
	});

	it("refuses a second run without --reset, and does nothing to the first", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		await main(t.db, opts(t, me));
		const before = (await t.db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, me.userId)))[0]!.n;
		const err = await main(t.db, opts(t, me)).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(SeedRefusal);
		expect((err as Error).message).toMatch(/--reset/);
		expect((await t.db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, me.userId)))[0]!.n).toBe(before);
	}, 120_000);

	it("matches the email without regard to case", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp(undefined, "Case Test");
		await main(t.db, opts(t, me, { email: me.email.toUpperCase() }));
		expect((await t.db.select({ n: count() }).from(chats).where(eq(chats.userId, me.userId)))[0]!.n).toBe(8);
	}, 120_000);
});

describe("seed-demo: --reset", () => {
	it("fills the learner again without doubling anything, and never touches another learner", async () => {
		const t = await makeTestApp({ now: NOW });
		const a = await t.signUp(undefined, "Reset Me");
		const b = await t.signUp(undefined, "Keep Me");
		await main(t.db, opts(t, a, { ownAi: true }));
		await main(t.db, opts(t, b, { ownAi: true }));

		const counts = async (who: SignedUp) => ({
			chats: (await t.db.select({ n: count() }).from(chats).where(eq(chats.userId, who.userId)))[0]!.n,
			messages: (await t.db.select().from(chatMessages)).filter((m) => m.chatId.startsWith("demo-") && m.chatId.endsWith(who.userId.slice(0, 10))).length,
			cards: (await t.db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, who.userId)))[0]!.n,
			nodes: (await t.db.select({ n: count() }).from(graphNodes).where(eq(graphNodes.userId, who.userId)))[0]!.n,
			log: (await t.db.select({ n: count() }).from(learningLog).where(eq(learningLog.userId, who.userId)))[0]!.n,
			recall: (await t.db.select({ n: count() }).from(recallCards).where(eq(recallCards.userId, who.userId)))[0]!.n,
			jobs: (await t.db.select({ n: count() }).from(jobMeta).where(eq(jobMeta.userId, who.userId)))[0]!.n,
			conns: (await t.db.select({ n: count() }).from(modelConnections).where(eq(modelConnections.userId, who.userId)))[0]!.n,
			devices: (await t.db.select({ n: count() }).from(connectDevices).where(eq(connectDevices.userId, who.userId)))[0]!.n,
			tracks: (await t.db.select({ n: count() }).from(tracks).where(eq(tracks.userId, who.userId)))[0]!.n,
		});
		// B writes a card of their own after being seeded. Resetting A must not remove it.
		await t.db.insert(flashcards).values({ id: crypto.randomUUID(), userId: b.userId, front: "Mine?", back: "Yes, mine.", source: "Written by hand", day: "2026-03-01" });
		const aBefore = await counts(a);
		const bBefore = await counts(b);
		expect(aBefore.chats).toBe(8);
		expect(aBefore.tracks).toBe(1);
		expect(bBefore.cards).toBe(16);
		const bSnapshot = await t.json(await t.request("/api/v1/today", { headers: b.headers }));
		const bGraph = await t.json(await t.request("/api/v1/graph", { headers: b.headers }));
		const bCards = await t.json(await t.request("/api/v1/flashcards", { headers: b.headers }));

		const result = await main(t.db, opts(t, a, { ownAi: true, reset: true }));
		expect(result.lines.join("\n")).toMatch(/Cleared/);
		expect(await counts(a)).toEqual(aBefore);
		const bAfter = await counts(b);
		expect(bAfter).toEqual(bBefore);
		expect(await t.json(await t.request("/api/v1/today", { headers: b.headers }))).toEqual(bSnapshot);
		expect(await t.json(await t.request("/api/v1/graph", { headers: b.headers }))).toEqual(bGraph);
		expect(await t.json(await t.request("/api/v1/flashcards", { headers: b.headers }))).toEqual(bCards);

		// And A is fully readable again.
		const list = await read<ChatSummary[]>(t, a, "/api/v1/chats?limit=100");
		expect(list).toHaveLength(8);
		const queued = await t.db.select().from(jobs).where(eq(jobs.status, "queued"));
		expect(queued).toEqual([]);
	}, 240_000);

	it("replaces the learner's own chats too, since they are rows of the tables it fills", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		await main(t.db, opts(t, me));
		await t.db.insert(chats).values({ id: "mine-1", userId: me.userId, purpose: "free", agent: "prober", title: "Something real" });
		await main(t.db, opts(t, me, { reset: true }));
		expect(await t.db.select().from(chats).where(eq(chats.id, "mine-1"))).toEqual([]);
	}, 240_000);

	it("works as a first run too", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		await main(t.db, opts(t, me, { reset: true }));
		expect((await t.db.select({ n: count() }).from(chats).where(eq(chats.userId, me.userId)))[0]!.n).toBe(8);
	}, 120_000);
});

describe("seed-demo: the learner's own track", () => {
	it("uses the JavaScript track the learner already has, and starts it fresh on reset", async () => {
		const t = await makeTestApp({ now: NOW });
		const me = await t.signUp();
		const onboard = await t.request("/api/v1/me/onboarding", { method: "POST", headers: me.headers, json: { libraryId: JS_LIBRARY_ID, workoutMinutes: 30, name: "Maya Okafor" } });
		expect(onboard.status).toBe(200);
		const { trackId } = (await onboard.json()) as { trackId: string };
		await main(t.db, opts(t, me));
		expect((await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).map((r) => r.id)).toEqual([trackId]);
		await main(t.db, opts(t, me, { reset: true }));
		expect((await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).map((r) => r.id)).toEqual([trackId]);
		const view = await read<CourseView>(t, me, `/api/v1/tracks/${trackId}`);
		expect(view.done).toBe(6);
	}, 240_000);
});
