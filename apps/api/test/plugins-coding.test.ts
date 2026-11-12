import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { chatMessages, chats } from "@renfy/db";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { makeTestApp } from "./helpers.ts";
import { addTrack, getChat, say, scriptedClient, startChat, text, turn, use } from "./tutor-helpers.ts";

const PLAN = "graph TD\n  a[One] --> b[Two]";
const TESTS = "const { square } = load(['square']);\nassertEqual(square(3), 9);";
const codingQuestion = (over: Record<string, unknown> = {}) => ({
	question: "Write `square(x)`.",
	language: "javascript",
	starterCode: "function square(x) {\n}\n",
	modelSolution: "SECRET-SOLUTION\n```js\nfunction square(x) { return x * x; }\n```",
	tests: { code: TESTS },
	stage: "check",
	nodeId: "b",
	...over,
});
const codingProblem = (over: Record<string, unknown> = {}) => ({
	statement: "Write `double(x)`.",
	mode: "composition",
	language: "javascript",
	starterCode: "function double(x) {}",
	modelSolution: "SECRET-SOLUTION `x * 2`",
	tests: { code: "const { double } = load(['double']);\nassertEqual(double(2), 4);" },
	...over,
});

async function teaching(anthropic: AnthropicLike) {
	const t = await makeTestApp({ anthropic });
	const me = await t.signUp();
	const trackId = await addTrack(t, me.userId);
	const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
	await t.db.update(chats).set({ agent: "teacher" }).where(eq(chats.id, chatId));
	return { t, me, chatId };
}

async function practising(anthropic: AnthropicLike) {
	const t = await makeTestApp({ anthropic });
	const me = await t.signUp();
	const trackId = await addTrack(t, me.userId);
	const { chatId } = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
	return { t, me, chatId };
}

const names = (c: Record<string, unknown>) => (c.tools as Array<{ name: string }>).map((x) => x.name);

describe("which agent gets the coding tools", () => {
	it("gives coding_question to the teacher and coding_problem to the practitioner, and no one else", async () => {
		const teach = scriptedClient([say(text("Hello."))]);
		const a = await teaching(teach.client);
		await turn(a.t, a.me, a.chatId, { type: "start" });
		expect(names(teach.calls[0]!)).toContain("coding_question");
		expect(names(teach.calls[0]!)).not.toContain("coding_problem");

		const practice = scriptedClient([say(text("Hello."))]);
		const b = await practising(practice.client);
		await turn(b.t, b.me, b.chatId, { type: "start" });
		expect(names(practice.calls[0]!)).toContain("coding_problem");
		expect(names(practice.calls[0]!)).not.toContain("coding_question");

		const probe = scriptedClient([say(text("Hello."))]);
		const t = await makeTestApp({ anthropic: probe.client });
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		expect(names(probe.calls[0]!)).not.toContain("coding_question");
	});

	it("tells the teacher and the practitioner when to use them", async () => {
		const teach = scriptedClient([say(text("Hello."))]);
		const a = await teaching(teach.client);
		await turn(a.t, a.me, a.chatId, { type: "start" });
		const system = JSON.stringify(teach.calls[0]!.system);
		expect(system).toContain("coding_question");
		expect(system).toContain("never runs code on the server");

		const practice = scriptedClient([say(text("Hello."))]);
		const b = await practising(practice.client);
		await turn(b.t, b.me, b.chatId, { type: "start" });
		expect(JSON.stringify(practice.calls[0]!.system)).toContain("coding_problem");
	});
});

describe("a coding question", () => {
	it("shows the editor setup but never the tests or the model solution before it is answered", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion(), "cq1"))]);
		const { t, me, chatId } = await teaching(fake.client);
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done", pending: "cq1" });
		const view = await getChat(t, me, chatId);
		const q = view.items.find((i) => i.type === "question");
		expect(q).toMatchObject({ id: "cq1", tool: "code", stage: "check", code: { language: "javascript", starterCode: "function square(x) {\n}\n", runnable: true } });
		const wire = JSON.stringify(view) + JSON.stringify(events);
		expect(wire).not.toContain("SECRET-SOLUTION");
		expect(wire).not.toContain("assertEqual");
		expect(view.pending).toBe("cq1");
	});

	it("is not runnable when the language is not JavaScript, and the tutor is told tests need JavaScript", async () => {
		const fake = scriptedClient([
			say(use("plan_init", { mermaid: PLAN }, "p1")),
			say(use("coding_question", codingQuestion({ language: "python" }), "bad")),
			say(use("coding_question", codingQuestion({ language: "python", tests: undefined }), "good")),
		]);
		const { t, me, chatId } = await teaching(fake.client);
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(JSON.stringify(fake.calls[2]!.messages)).toContain("Only JavaScript tests can run");
		expect(events.at(-1)).toMatchObject({ pending: "good" });
		const q = (await getChat(t, me, chatId)).items.find((i) => i.type === "question");
		expect(q).toMatchObject({ id: "good", code: { language: "python", runnable: false } });
	});

	it("asks the tutor to try again when the call is incomplete", async () => {
		const fake = scriptedClient([
			say(use("plan_init", { mermaid: PLAN }, "p1")),
			say(use("coding_question", codingQuestion({ modelSolution: "  " }), "a")),
			say(use("coding_question", codingQuestion({ nodeId: "zzz" }), "b")),
			say(use("coding_question", codingQuestion({ language: "  " }), "c")),
			say(use("coding_question", codingQuestion(), "ok")),
		]);
		const { t, me, chatId } = await teaching(fake.client);
		const { events } = await turn(t, me, chatId, { type: "start" });
		const sent = JSON.stringify(fake.calls.at(-1)!.messages);
		expect(sent).toContain("Commit the model solution");
		expect(sent).toContain("nodeId must be one of");
		expect(sent).toContain("Say which language");
		expect(events.at(-1)).toMatchObject({ pending: "ok" });
	});

	it("gives the model the code and the run the learner's browser reported, then reveals the solution and run", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion(), "cq1")), say(text("Nice work."))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		const run = { status: "passed", summary: "1 of 1 tests passed", output: "" };
		const { events } = await turn(t, me, chatId, { type: "answer", toolUseId: "cq1", answer: "function square(x) { return x * x; }", run });
		expect(events.at(-1)).toMatchObject({ type: "done", pending: null });
		const sent = JSON.stringify(fake.calls[1]!.messages);
		expect(sent).toContain("function square(x) { return x * x; }");
		expect(sent).toContain("learner's own browser");
		expect(sent).toContain("1 of 1 tests passed");
		const q = (await getChat(t, me, chatId)).items.find((i) => i.type === "question");
		expect(q).toMatchObject({ answered: { answer: "function square(x) { return x * x; }", run, modelSolution: expect.stringContaining("SECRET-SOLUTION") } });
	});

	it("takes an answer with no run, and says no tests were run", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion({ language: "c", tests: undefined }), "cq1")), say(text("Ok."))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "answer", toolUseId: "cq1", answer: "int main(){}" });
		expect(JSON.stringify(fake.calls[1]!.messages)).toContain("No tests were run");
	});

	it("refuses an empty answer and a bad run", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion(), "cq1"))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		expect((await turn(t, me, chatId, { type: "answer", toolUseId: "cq1", answer: "   " })).res.status).toBe(400);
		expect((await turn(t, me, chatId, { type: "answer", toolUseId: "cq1", answer: "x", run: { status: "great", summary: "", output: "" } })).res.status).toBe(400);
	});

	it("lets the learner type instead of coding", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion(), "cq1")), say(text("Ok."))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		const { events } = await turn(t, me, chatId, { type: "text", text: "I do not know where to start" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
	});
});

describe("fetching the tests", () => {
	it("serves the tests for the open question to its owner only, and not after it is answered", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion(), "cq1")), say(text("Ok."))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		const mine = await t.request(`/api/v1/chats/${chatId}/tests/cq1`, { headers: me.headers });
		expect(mine.status).toBe(200);
		expect(await mine.json()).toEqual({ language: "javascript", code: TESTS });
		const other = await t.signUp();
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cq1`, { headers: other.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/chats/${chatId}/tests/nope`, { headers: me.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cq1`)).status).toBe(401);
		await turn(t, me, chatId, { type: "answer", toolUseId: "cq1", answer: "function square(x) { return x * x; }" });
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cq1`, { headers: me.headers })).status).toBe(404);
	});

	it("is 404 when the question has no tests", async () => {
		const fake = scriptedClient([say(use("plan_init", { mermaid: PLAN }, "p1"), use("coding_question", codingQuestion({ language: "c", tests: undefined }), "cq1"))]);
		const { t, me, chatId } = await teaching(fake.client);
		await turn(t, me, chatId, { type: "start" });
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cq1`, { headers: me.headers })).status).toBe(404);
	});
});

describe("a coding problem", () => {
	it("opens as a problem with an editor, takes repeated submissions, and shows the solution at the end", async () => {
		const fake = scriptedClient([
			say(text("Here you go."), use("coding_problem", codingProblem(), "cp1")),
			say(text("Close. What happens with a negative?")),
			say(use("conclude", { outcome: "solved", verdict: "You doubled it." }, "c1"), text("Well done.")),
		]);
		const { t, me, chatId } = await practising(fake.client);
		const first = await turn(t, me, chatId, { type: "start" });
		expect(first.events.at(-1)).toMatchObject({ type: "done", pending: "cp1" });
		let view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ id: "cp1", open: true, code: { language: "javascript", runnable: true, starterCode: "function double(x) {}" } });
		expect(JSON.stringify(view)).not.toContain("SECRET-SOLUTION");
		expect(JSON.stringify(view)).not.toContain("assertEqual");

		const run = { status: "failed", summary: "1 of 1 tests failed", output: "expected 4, got 3" };
		await turn(t, me, chatId, { type: "code", code: "function double(x) { return x + 1; }", text: "I added one", run });
		expect(JSON.stringify(fake.calls[1]!.messages)).toContain("expected 4, got 3");
		view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "submission")).toMatchObject({ language: "javascript", code: "function double(x) { return x + 1; }", thinking: "I added one", run });
		expect(view.pending).toBe("cp1");

		await turn(t, me, chatId, { type: "code", code: "function double(x) { return x * 2; }", run: { status: "passed", summary: "1 of 1 tests passed", output: "" } });
		view = await getChat(t, me, chatId);
		expect(view.items.filter((i) => i.type === "submission")).toHaveLength(2);
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ open: false });
		expect(view.items.find((i) => i.type === "conclusion")).toMatchObject({ outcome: "solved", modelSolution: expect.stringContaining("SECRET-SOLUTION") });
	});

	it("serves the tests while the problem is open, and not once it is concluded", async () => {
		const fake = scriptedClient([say(use("coding_problem", codingProblem(), "cp1")), say(use("conclude", { outcome: "movedOn", verdict: "Fine." }, "c1"))]);
		const { t, me, chatId } = await practising(fake.client);
		await turn(t, me, chatId, { type: "start" });
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cp1`, { headers: me.headers })).status).toBe(200);
		await turn(t, me, chatId, { type: "code", code: "x" });
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cp1`, { headers: me.headers })).status).toBe(404);
	});

	it("refuses code when no coding problem is open", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		// The sample tutor posed a plain problem: it has no editor.
		const res = await turn(t, me, chatId, { type: "code", code: "x" });
		expect(res.res.status).toBe(400);
		const lesson = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		expect((await turn(t, me, lesson.chatId, { type: "code", code: "x" })).res.status).toBe(400);
	});

	it("dismisses an open coding problem on next", async () => {
		const fake = scriptedClient([say(use("coding_problem", codingProblem(), "cp1")), say(text("Another."))]);
		const { t, me, chatId } = await practising(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "next" });
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "conclusion")).toMatchObject({ outcome: "dismissed" });
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ open: false });
	});

	it("allows only one problem open, plain or coding", async () => {
		const fake = scriptedClient([
			say(use("coding_problem", codingProblem(), "cp1")),
			say(use("problem", { statement: "Another", mode: "recall", modelSolution: "x" }, "p2")),
			say(text("Ok.")),
		]);
		const { t, me, chatId } = await practising(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "thinking", text: "Hmm" });
		expect(JSON.stringify(fake.calls[1]!.messages)).toContain("tool_use");
		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		expect(JSON.stringify(rows.map((r) => r.content))).toContain("A problem is already open");
	});

	it("keeps another learner out", async () => {
		const fake = scriptedClient([say(use("coding_problem", codingProblem(), "cp1"))]);
		const { t, chatId } = await practising(fake.client);
		const other = await t.signUp();
		expect((await t.request(`/api/v1/chats/${chatId}/tests/cp1`, { headers: other.headers })).status).toBe(404);
		expect((await turn(t, other, chatId, { type: "code", code: "x" })).res.status).toBe(404);
	});
});
