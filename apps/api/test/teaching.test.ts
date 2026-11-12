import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { BackgroundView, FileView } from "@renfy/core/teaching";
import { aiUsage, chats, jobMeta } from "@renfy/db";
import { runJobsOnce } from "../src/services/jobs.ts";
import { makeTestApp } from "./helpers.ts";
import { pdf, png, upload } from "./files-fixtures.ts";
import { getChat, say, scriptedClient, startChat, text, turn, use } from "./tutor-helpers.ts";

type Steps = Parameters<typeof scriptedClient>[0];

/** An app whose tutor follows `steps`, and a teacher chat to talk in. Step functions can read `ids`. */
async function setup(steps: Steps = []) {
	const fake = scriptedClient(steps);
	const t = await makeTestApp({ anthropic: fake.client });
	const me = await t.signUp();
	const { chatId } = await startChat(t, me, { purpose: "free", topic: "Slopes" });
	await t.db.update(chats).set({ agent: "teacher" }).where(eq(chats.id, chatId));
	const put = async (name: string, bytes: Buffer, who = me) =>
		(await (await t.request("/api/v1/files", { method: "POST", headers: who.headers, ...upload(name, bytes) })).json()) as FileView;
	// Open the chat so the next turn is a normal one.
	return { t, me, chatId, fake, put };
}
const lastUser = (call: Record<string, unknown>) => (call.messages as Array<{ role: string; content: unknown }>).at(-1)!;
const say1 = (t: string) => say(text(t));

describe("attaching files to a message", () => {
	it("sends the picture to the model and shows the learner their attachment", async () => {
		const { t, me, chatId, fake, put } = await setup([say1("I see it.")]);
		const bytes = png(4, 3);
		const f = await put("graph.png", bytes);
		const { events } = await turn(t, me, chatId, { type: "text", text: "What is this?", fileIds: [f.id] });
		expect(events.at(-1)?.type).toBe("done");
		const content = JSON.stringify(lastUser(fake.calls[0]!).content);
		expect(content).toContain(f.id);
		expect(content).toContain(bytes.toString("base64"));
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "learner")).toMatchObject({ text: "What is this?", files: [{ id: f.id, name: "graph.png", kind: "image" }] });
	});

	it("accepts a message of only a file, and refuses an empty one", async () => {
		const { t, me, chatId, put } = await setup([say1("Got it.")]);
		const f = await put("a.png", png());
		expect((await turn(t, me, chatId, { type: "text", text: "", fileIds: [f.id] })).res.status).toBe(200);
		expect((await turn(t, me, chatId, { type: "text", text: "" })).res.status).toBe(400);
	});

	it("refuses another learner's file as not found", async () => {
		const { t, me, chatId, put } = await setup([say1("x")]);
		const eve = await t.signUp();
		const theirs = await put("eve.png", png(), eve);
		const { res } = await turn(t, me, chatId, { type: "text", text: "look", fileIds: [theirs.id] });
		expect(res.status).toBe(404);
	});

	it("tells the model when an attached file was later deleted", async () => {
		const { t, me, chatId, fake, put } = await setup([say1("one"), say1("two")]);
		const f = await put("a.png", png());
		await turn(t, me, chatId, { type: "text", text: "see", fileIds: [f.id] });
		await t.request(`/api/v1/files/${f.id}`, { method: "DELETE", headers: me.headers });
		await turn(t, me, chatId, { type: "text", text: "again" });
		expect(JSON.stringify(fake.calls[1]!.messages)).toContain("no longer available");
	});
});

describe("read_file and show_image", () => {
	it("lets the tutor look at a picture, read part of a PDF, and be told when a file is not the learner's", async () => {
		const ids: Record<string, string> = {};
		const steps: Steps = [
			() => say(use("read_file", { fileId: ids.img }, "t1")),
			() => say(use("read_file", { fileId: ids.doc, fromPage: 2, toPage: 2 }, "t2")),
			() => say(use("read_file", { fileId: ids.theirs }, "t3")),
			() => say1("Done."),
		];
		const { t, me, chatId, fake, put } = await setup(steps);
		const eve = await t.signUp();
		const bytes = png(5, 5);
		ids.img = (await put("a.png", bytes)).id;
		ids.doc = (await put("n.pdf", pdf(["Photosynthesis makes sugar", "Second page about roots"]))).id;
		ids.theirs = (await put("e.png", png(), eve)).id;
		await turn(t, me, chatId, { type: "text", text: "go" });
		const resultOf = (call: number) => (lastUser(fake.calls[call]!).content as Array<{ type: string; content: unknown; is_error?: boolean }>)[0]!;
		expect(JSON.stringify(resultOf(1).content)).toContain(bytes.toString("base64"));
		const page = JSON.stringify(resultOf(2).content);
		expect(page).toContain("Second page about roots");
		expect(page).not.toContain("Photosynthesis");
		expect(resultOf(3)).toMatchObject({ is_error: true });
		expect(JSON.stringify(resultOf(3).content)).toContain("no such file");
	});

	it("shows the learner's picture with the marks that are valid", async () => {
		const ids: Record<string, string> = {};
		const marks = [
			{ type: "arrow", x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.5, label: "here" },
			{ type: "arrow", x1: 9, y1: 0, x2: 0, y2: 0 },
		];
		const { t, me, chatId, fake, put } = await setup([() => say(use("show_image", { fileId: ids.img, caption: "The slope", marks }, "s1")), () => say1("Look at the arrow.")]);
		ids.img = (await put("a.png", png(6, 4))).id;
		await turn(t, me, chatId, { type: "text", text: "show me" });
		const result = JSON.stringify(lastUser(fake.calls[1]!).content);
		expect(result).toContain("1 mark");
		expect(result).toContain("1 mark was not valid");
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "image")).toMatchObject({ fileId: ids.img, name: "a.png", caption: "The slope", width: 6, height: 4, marks: [{ type: "arrow" }] });
		// Deleting the file leaves the lesson readable.
		await t.request(`/api/v1/files/${ids.img}`, { method: "DELETE", headers: me.headers });
		expect((await getChat(t, me, chatId)).items.find((i) => i.type === "image")).toMatchObject({ gone: true });
	});

	it("does not show a PDF as a picture", async () => {
		const ids: Record<string, string> = {};
		const { t, me, chatId, fake, put } = await setup([() => say(use("show_image", { fileId: ids.doc }, "s1")), () => say1("ok")]);
		ids.doc = (await put("n.pdf", pdf(["x"]))).id;
		await turn(t, me, chatId, { type: "text", text: "show" });
		expect((lastUser(fake.calls[1]!).content as Array<{ is_error?: boolean }>)[0]!.is_error).toBe(true);
	});
});

describe("background work", () => {
	const research = (q = "What is the slope of y = 2x?") => say(use("research", { question: q, context: "teaching slope" }, `r-${q.length}-${q}`));

	it("starts research, shows it as working, and hands the notes over when the learner writes next", async () => {
		const { t, me, chatId, fake } = await setup([
			research(),
			say1("I asked a researcher. Meanwhile, think about rise over run."),
			// the researcher
			{ content: [text("The slope is 2. Source: https://example.org/slope")], stop_reason: "end_turn" },
			say1("The notes say it is 2."),
		]);
		await turn(t, me, chatId, { type: "text", text: "teach me slope" });
		expect(await t.db.select().from(jobMeta)).toHaveLength(1);
		let view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "work")).toMatchObject({ kind: "research", status: "queued" });

		// The chat is mid-lesson with an unanswered nothing, so the finished job wakes the tutor on its own.
		expect(await runJobsOnce(t.deps)).toBe(1);
		view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "work")).toMatchObject({ status: "done", text: expect.stringContaining("The slope is 2") });
		const wake = fake.calls.at(-1)!;
		expect(JSON.stringify(lastUser(wake).content)).toContain("<background_result");
		expect(JSON.stringify(lastUser(wake).content)).toContain("The slope is 2");
		expect(view.items.some((i) => i.type === "tutor" && i.markdown.includes("The notes say it is 2"))).toBe(true);
		// Delivered once only.
		expect((await t.db.select().from(jobMeta))[0]!.deliveredAt).not.toBeNull();
	});

	it("keeps the notes for the next message when a question is waiting", async () => {
		const { t, me, chatId, fake } = await setup([
			research(),
			say(text("A question first."), use("ask_user_question", { question: "What do you know about slope?" }, "q1")),
			{ content: [text("Notes: slope is 2.")], stop_reason: "end_turn" },
			say1("Thanks, and the notes say 2."),
		]);
		await turn(t, me, chatId, { type: "text", text: "start" });
		// Step 2 asked a question (research ran first and the model carried on to the question).
		const callsBefore = fake.calls.length;
		await runJobsOnce(t.deps);
		expect(fake.calls.length).toBe(callsBefore + 1); // only the researcher ran; the tutor was not woken
		expect((await t.db.select().from(jobMeta))[0]!.deliveredAt).toBeNull();
		const { res } = await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "not much" });
		expect(res.status).toBe(200);
		const sent = JSON.stringify(lastUser(fake.calls.at(-1)!).content);
		expect(sent).toContain("not much");
		expect(sent).toContain("Notes: slope is 2.");
	});

	it("draws a figure, sends it back for fixes when it is unsafe, and shows the checked SVG", async () => {
		const good = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><line x1="0" y1="10" x2="10" y2="0" stroke="#333"/></svg>';
		const bad = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
		const { t, me, chatId, fake } = await setup([
			say(use("visual", { title: "A line", brief: "y = x" }, "v1")),
			say1("Figure coming."),
			say(use("submit_figure", { svg: bad, notes: "first" }, "f1")),
			say(use("submit_figure", { svg: good, notes: "A line." }, "f2")),
			say1("Here is the line."),
		]);
		await turn(t, me, chatId, { type: "text", text: "draw" });
		await runJobsOnce(t.deps);
		const fix = JSON.stringify(fake.calls[3]!.messages);
		expect(fix).toContain("script");
		const item = (await getChat(t, me, chatId)).items.find((i) => i.type === "work");
		expect(item).toMatchObject({ kind: "visual", status: "done", svg: good, notes: "A line." });
		expect(JSON.stringify(item)).not.toContain("alert(1)");
	});

	it("rejects a demo that loads from outside or has a syntax error, then accepts a good one", async () => {
		const outside = '<!doctype html><script src="https://evil.example/x.js"></script><script>1</script>';
		const broken = "<!doctype html><script>function (</script>";
		const good = "<!doctype html><html><body><input id=r type=range><script>document.getElementById('r').oninput=function(){}</script></body></html>";
		const { t, me, chatId, fake } = await setup([
			say(use("demo", { title: "Slider", brief: "a slider" }, "d1")),
			say1("Building."),
			say(use("submit_demo", { html: outside, notes: "" }, "x1")),
			say(use("submit_demo", { html: broken, notes: "" }, "x2")),
			say(use("submit_demo", { html: good, notes: "A slider." }, "x3")),
			say1("Try the slider."),
		]);
		await turn(t, me, chatId, { type: "text", text: "demo" });
		await runJobsOnce(t.deps);
		expect(JSON.stringify(fake.calls[3]!.messages)).toContain("from outside");
		expect(JSON.stringify(fake.calls[4]!.messages)).toContain("syntax error");
		expect((await getChat(t, me, chatId)).items.find((i) => i.type === "work")).toMatchObject({ kind: "demo", status: "done", html: good });
	});

	it("tells the tutor, and the learner, when the work could not be finished", async () => {
		const failing = { content: [], stop_reason: "end_turn" as const, throws: Object.assign(new Error("down"), { status: 500 }) };
		const { t, me, chatId } = await setup([research(), say1("Asked."), failing, failing, say1("Without the notes then.")]);
		await turn(t, me, chatId, { type: "text", text: "go" });
		await runJobsOnce(t.deps);
		await t.db.update((await import("@renfy/db")).jobs).set({ runAt: new Date("2026-03-10T11:00:00Z") });
		await runJobsOnce(t.deps);
		const bg = await t.json<BackgroundView>(await t.request("/api/v1/background", { headers: me.headers }));
		expect(bg.jobs[0]).toMatchObject({ kind: "research", status: "error" });
		expect(bg.jobs[0]!.error).toMatch(/could not be finished/);
	});

	it("starts at most three pieces of work at once", async () => {
		const { t, me, chatId, fake } = await setup([
			research("one"), research("two"), research("three"), research("four"), say1("ok"),
		]);
		await turn(t, me, chatId, { type: "text", text: "go" });
		const results = fake.calls.map((c) => JSON.stringify(lastUser(c).content));
		expect(results[4]).toContain("Three pieces of background work");
		expect(await t.db.select().from(jobMeta)).toHaveLength(3);
	});

	it("starts nothing once the budget is used, and says so calmly", async () => {
		const { t, me, chatId, fake } = await setup([research(), say1("ok")]);
		await t.db.insert(aiUsage).values({ id: crypto.randomUUID(), userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd: 3.2, createdAt: new Date("2026-03-10T12:00:00Z") });
		await t.db.update(chats).set({ lastLearnerAt: new Date("2026-03-10T11:59:00Z") }).where(eq(chats.id, chatId));
		await turn(t, me, chatId, { type: "text", text: "go" });
		expect(await t.db.select().from(jobMeta)).toHaveLength(0);
		expect(JSON.stringify(lastUser(fake.calls[1]!).content)).toContain("paused");
	});

	it("lists a learner's own work only, and lets them stop it", async () => {
		const { t, me, chatId } = await setup([research(), say1("ok")]);
		await turn(t, me, chatId, { type: "text", text: "go" });
		const eve = await t.signUp();
		const mine = await t.json<BackgroundView>(await t.request("/api/v1/background", { headers: me.headers }));
		expect(mine.jobs).toHaveLength(1);
		expect(mine.jobs[0]).toMatchObject({ label: "Research", status: "queued", chatId });
		expect((await t.json<BackgroundView>(await t.request("/api/v1/background", { headers: eve.headers }))).jobs).toHaveLength(0);
		expect((await t.request(`/api/v1/background/${mine.jobs[0]!.id}`, { method: "DELETE", headers: eve.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/background/${mine.jobs[0]!.id}`, { method: "DELETE", headers: me.headers })).status).toBe(200);
		expect(await runJobsOnce(t.deps)).toBe(0);
		const after = await t.json<BackgroundView>(await t.request("/api/v1/background", { headers: me.headers }));
		expect(after.jobs[0]).toMatchObject({ status: "error" });
	});

	it("lists track designs beside the tutor's work", async () => {
		const { t, me } = await setup();
		const res = await t.request("/api/v1/designs", { method: "POST", headers: me.headers, json: { goal: "Learn linear algebra" } });
		expect(res.status).toBe(200);
		const bg = await t.json<BackgroundView>(await t.request("/api/v1/background", { headers: me.headers }));
		expect(bg.jobs[0]).toMatchObject({ kind: "design", label: "Track design", status: "running" });
	});
});
