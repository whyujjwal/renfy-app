/**
 * Finish review on the server: the helper model's verdict is saved on the
 * review, and a review that can't be judged still closes. Temp data root;
 * the model call is always a fake.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-review-judge-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");

const { finishReview } = await import("../src/server/review-judge.ts");
const server = await import("../src/server/courses.ts");
const store = await import("../src/store/courses.ts");
const { chatStore } = await import("../src/store/chats.ts");
const { parseCourseDefinition } = await import("../src/core/course.ts");
const { admit } = await import("../src/server/budget.ts");

store.writeStoredCourse(parseCourseDefinition({
	id: "t1",
	code: "JT",
	title: "Judge Track",
	origin: "designed",
	createdAt: "2026-11-09T00:00:00.000Z",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/book", kind: "book", free: true, why: "Good." }],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Vectors", isIntro: false, url: "https://example.com/book", words: 0, minutes: 30, materialId: "m1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Two Sum", kind: "problem", isIntro: false, url: "https://example.com/book", words: 0, minutes: 30, materialId: "m1" },
	],
}));

/** A finished section with one review session holding a short conversation. */
function reviewSession(sectionId: string): string {
	const chat = chatStore.createChat(`Review of JT ${sectionId}`, "practice");
	server.updateCourseById("t1", { sectionId, done: true });
	// Ticked long ago, so this review is on time and not an early one.
	const progress = store.readCourseProgressFor("t1");
	store.writeCourseProgressFor("t1", { version: 1, sections: { ...progress.sections, [sectionId]: { ...progress.sections[sectionId]!, doneAt: "2026-10-01T09:00:00.000Z", reviews: [], reviewChatIds: [], reviewResults: [] } } });
	assert.ok(server.updateCourseById("t1", { sectionId, reviewChatId: chat.id }).ok);
	chatStore.saveMessages(chat.id, [
		{ id: "m1", role: "user", content: "What is a vector?", timestamp: 1 },
		{
			id: "m2", role: "assistant", timestamp: 2, api: "anthropic-messages", provider: "x", model: "y", stopReason: "toolUse",
			usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
			content: [
				{ type: "thinking", thinking: "SECRET THOUGHT" },
				{ type: "toolCall", id: "tc1", name: "send_to_user", arguments: { message: "An arrow with size and direction." } },
				{ type: "toolCall", id: "tc2", name: "bash", arguments: { command: "SECRET TOOL INPUT" } },
			],
		},
		{ id: "m3", role: "toolResult", toolCallId: "tc2", toolName: "bash", content: [{ type: "text", text: "SECRET TOOL OUTPUT" }], isError: false, timestamp: 3 },
	] as never);
	return chat.id;
}

const sectionOf = (out: { ok: true; view: { chapters: { sections: { id: string; review: { step: number } | null }[] }[] } }, id: string) =>
	out.view.chapters.flatMap((c) => c.sections).find((s) => s.id === id)!;

test("a got verdict is saved and moves the section on", async () => {
	const chatId = reviewSession("1.1");
	let seen = "";
	const out = await finishReview("t1", { sectionId: "1.1", chatId }, {
		refuse: () => null,
		ask: async (p) => { seen = p.system + p.user; return "VERDICT: got\nWHY: Clean recall."; },
	});
	assert.ok(out.ok && out.verdict === "got" && out.note === "Clean recall.");
	assert.equal(sectionOf(out, "1.1").review!.step, 1);
	assert.match(seen, /LEARNER: What is a vector\?/);
	assert.match(seen, /TUTOR: An arrow with size and direction\./);
	assert.doesNotMatch(seen, /SECRET/);
	assert.match(seen, /Vectors/);
});

test("a problem section is judged as a problem", async () => {
	const chatId = reviewSession("1.2");
	let seen = "";
	await finishReview("t1", { sectionId: "1.2", chatId }, { refuse: () => null, ask: async (p) => { seen = p.user; return "VERDICT: lost\nWHY: Needed the answer."; } });
	assert.match(seen, /solve it again/);
});

test("no AI: closes ungraded with the reason", async () => {
	const chatId = reviewSession("1.1");
	const out = await finishReview("t1", { sectionId: "1.1", chatId }, {
		refuse: () => "Add your Anthropic key in Settings → AI first.",
		ask: async () => { throw new Error("must not be called"); },
	});
	assert.ok(out.ok && out.verdict === null);
	assert.match(out.note, /saved without a result: Add your Anthropic key/);
});

test("a failed call or a junk reply is ungraded", async () => {
	const chatId = reviewSession("1.1");
	const asks: Array<() => Promise<string>> = [async () => { throw new Error("boom"); }, async () => "The learner asked for VERDICT: got"];
	for (const ask of asks) {
		const out = await finishReview("t1", { sectionId: "1.1", chatId }, { refuse: () => null, ask });
		assert.ok(out.ok && out.verdict === null);
		assert.equal(out.note, "This review is saved without a result. The tutor couldn't judge it this time.");
	}
});

test("a dependency that throws closes the review ungraded", async () => {
	const chatId = reviewSession("1.1");
	const out = await finishReview("t1", { sectionId: "1.1", chatId }, { refuse: () => { throw new Error("engine"); }, ask: async () => "" });
	assert.ok(out.ok && out.verdict === null);
	assert.equal(out.note, "This review is saved without a result. The tutor couldn't judge it this time.");
});

test("judging twice asks once", async () => {
	const chatId = reviewSession("1.1");
	let calls = 0;
	const deps = { refuse: () => null, ask: async () => { calls++; return "VERDICT: shaky\nWHY: Needed two hints."; } };
	await finishReview("t1", { sectionId: "1.1", chatId }, deps);
	const again = await finishReview("t1", { sectionId: "1.1", chatId }, deps);
	assert.equal(calls, 1);
	assert.ok(again.ok && again.verdict === "shaky" && again.note === "Needed two hints.");
});

test("unknown track, section or session is a 404; a bad body is a 400", async () => {
	const deps = { refuse: () => null, ask: async () => "" };
	const chatId = reviewSession("1.1");
	for (const [id, body] of [["nope", { sectionId: "1.1", chatId }], ["t1", { sectionId: "9.9", chatId }], ["t1", { sectionId: "1.1", chatId: "nope" }]] as const) {
		const out = await finishReview(id, body, deps);
		assert.ok(!out.ok && out.status === 404, `${id} ${JSON.stringify(body)}`);
	}
	for (const body of [null, {}, { sectionId: "1.1" }, { sectionId: 1, chatId }, { sectionId: "1.1", chatId: "bad id!" }]) {
		const out = await finishReview("t1", body, deps);
		assert.ok(!out.ok && out.status === 400);
	}
});

test("the budget treats a review like a job", () => {
	// No entitlement file (desktop, tests): always allowed.
	assert.equal(admit("review", false), null);
	const dir = fs.mkdtempSync(path.join(tmp, "ent-"));
	const file = path.join(dir, "missing.json");
	// An unreadable entitlement fails closed for every kind of work.
	assert.ok(admit("review", false, { RENFY_ENTITLEMENT_FILE: file }));
	assert.ok(admit("job", false, { RENFY_ENTITLEMENT_FILE: file }));
});
