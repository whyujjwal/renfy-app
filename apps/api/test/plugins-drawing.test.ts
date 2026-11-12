import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { chatMessages, chats } from "@renfy/db";
import { limitImages } from "../src/services/tutor/plugins/drawing.ts";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { makeTestApp } from "./helpers.ts";
import { addTrack, getChat, mcQuestion, say, scriptedClient, startChat, text, turn, use } from "./tutor-helpers.ts";

// A real 1x1 PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const drawing = { mediaType: "image/png", data: PNG };

async function lesson(anthropic?: AnthropicLike) {
	const t = await makeTestApp(anthropic ? { anthropic } : {});
	const me = await t.signUp();
	const trackId = await addTrack(t, me.userId);
	const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
	return { t, me, chatId };
}

describe("sending a drawing", () => {
	it("gives the model the picture as an image block next to the learner's words", async () => {
		const fake = scriptedClient([say(text("Hello.")), say(text("I can see a small dot.")) ]);
		const { t, me, chatId } = await lesson(fake.client);
		await turn(t, me, chatId, { type: "start" });
		const { events } = await turn(t, me, chatId, { type: "text", text: "Here is my sketch", images: [drawing] });
		expect(events.at(-1)).toMatchObject({ type: "done" });
		const last = (fake.calls[1]!.messages as Array<{ role: string; content: Array<Record<string, unknown>> }>).at(-1)!;
		expect(last.role).toBe("user");
		expect(last.content.map((b) => b.type)).toEqual(["text", "text", "image"]);
		expect(last.content[2]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/png", data: PNG } });
	});

	it("shows the learner's own words and a link to the drawing, never the note meant for the model", async () => {
		const fake = scriptedClient([say(text("Hello.")), say(text("Seen."))]);
		const { t, me, chatId } = await lesson(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "text", text: "Here is my sketch", images: [drawing] });
		const view = await getChat(t, me, chatId);
		const learner = view.items.find((i) => i.type === "learner");
		expect(learner).toMatchObject({ text: "Here is my sketch", drawings: [expect.stringMatching(/^[0-9a-f-]+\.\d+$/)] });
		expect(JSON.stringify(view)).not.toContain(PNG);
		expect(JSON.stringify(view)).not.toContain("attached a drawing");
	});

	it("serves the PNG to its owner only", async () => {
		const fake = scriptedClient([say(text("Hello.")), say(text("Seen."))]);
		const { t, me, chatId } = await lesson(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "text", text: "Here is my sketch", images: [drawing] });
		const id = (await getChat(t, me, chatId)).items.find((i) => i.type === "learner" && i.drawings)!;
		const drawingId = (id as { drawings: string[] }).drawings[0]!;
		const res = await t.request(`/api/v1/chats/${chatId}/drawings/${drawingId}`, { headers: me.headers });
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/png");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		expect(Buffer.from(await res.arrayBuffer()).toString("base64")).toBe(PNG);
		const other = await t.signUp();
		expect((await t.request(`/api/v1/chats/${chatId}/drawings/${drawingId}`, { headers: other.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/chats/${chatId}/drawings/${drawingId}`)).status).toBe(401);
		expect((await t.request(`/api/v1/chats/${chatId}/drawings/not-a-drawing`, { headers: me.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/chats/${chatId}/drawings/${chatId}.0`, { headers: me.headers })).status).toBe(404);
	});

	it("sends a drawing with the answer to a question", async () => {
		const fake = scriptedClient([say(use("probe", mcQuestion(), "q1")), say(text("Good."))]);
		const { t, me, chatId } = await lesson(fake.client);
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "b", images: [drawing] });
		const content = (fake.calls[1]!.messages as Array<{ content: Array<Record<string, unknown>> }>).at(-1)!.content;
		expect(content[0]).toMatchObject({ type: "tool_result", tool_use_id: "q1" });
		expect(content.at(-1)).toMatchObject({ type: "image" });
		const q = (await getChat(t, me, chatId)).items.find((i) => i.type === "question");
		expect(q).toMatchObject({ answered: { answer: ["b"], drawings: [expect.any(String)] } });
	});

	it("sends a drawing with practice thinking and with code", async () => {
		const t = await makeTestApp({
			anthropic: scriptedClient([say(use("problem", { statement: "Sketch it", mode: "recall", modelSolution: "x" }, "p1")), say(text("Seen."))]).client,
		});
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "thinking", text: "My working", images: [drawing] });
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "thinking")).toMatchObject({ text: "My working", drawings: [expect.any(String)] });
	});
});

describe("what is refused", () => {
	it("refuses bytes that are not a PNG, a different label, too many drawings and a huge body", async () => {
		const { t, me, chatId } = await lesson(scriptedClient([say(text("Hello."))]).client);
		const fake = Buffer.from("this is not a png at all, it is plain text").toString("base64");
		expect((await turn(t, me, chatId, { type: "text", text: "x", images: [{ mediaType: "image/png", data: fake }] })).res.status).toBe(400);
		expect((await turn(t, me, chatId, { type: "text", text: "x", images: [{ mediaType: "image/svg+xml", data: PNG }] })).res.status).toBe(400);
		expect((await turn(t, me, chatId, { type: "text", text: "x", images: [drawing, drawing, drawing] })).res.status).toBe(400);
		const huge = await t.request(`/api/v1/chats/${chatId}/turns`, { method: "POST", headers: me.headers, json: { type: "text", text: "x".repeat(5 * 1024 * 1024) } });
		expect(huge.status).toBe(413);
		expect((await huge.json()) as { error: string }).toMatchObject({ error: expect.stringContaining("too big") });
		expect((await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId))).length).toBe(1);
	});

	it("limits drawings per learner per hour, calmly, and counts only turns that carry one", async () => {
		const steps = Array.from({ length: 45 }, () => say(text("Seen.")));
		const { t, me, chatId } = await lesson(scriptedClient(steps).client);
		await turn(t, me, chatId, { type: "start" });
		for (let i = 0; i < 40; i++) expect((await turn(t, me, chatId, { type: "text", text: `n${i}` })).res.status).toBe(200);
		let refused = 0;
		for (let i = 0; i < 40; i++) {
			const r = await turn(t, me, chatId, { type: "text", text: `d${i}`, images: [drawing] });
			if (r.res.status === 429) {
				refused++;
				expect(((await r.res.json()) as { error: string }).error).toMatch(/Wait a little/);
			}
		}
		expect(refused).toBe(0);
		const more = await turn(t, me, chatId, { type: "text", text: "one more", images: [drawing] });
		expect(more.res.status).toBe(429);
		const [row] = await t.db.select().from(chats).where(eq(chats.id, chatId));
		expect(row!.running).toBe(false);
	}, 120_000);
});

describe("replaying drawings", () => {
	const msg = (n: number) => ({ role: "user", content: [{ type: "text", text: `m${n}` }, { type: "image", source: { type: "base64", media_type: "image/png", data: PNG } }] });
	it("keeps the newest four drawings and turns older ones into a short note", () => {
		const out = limitImages([msg(1), msg(2), { role: "assistant", content: [{ type: "text", text: "ok" }] }, msg(3), msg(4), msg(5), msg(6)]);
		const kinds = out.map((m) => (m.content as Array<{ type: string }>).map((b) => b.type).join("+"));
		expect(kinds).toEqual(["text+text", "text+text", "text", "text+image", "text+image", "text+image", "text+image"]);
		expect(JSON.stringify(out[0])).toContain("not shown again");
	});
	it("leaves messages without drawings, and string content, alone", () => {
		const same = [{ role: "user", content: "plain" }, { role: "assistant", content: [{ type: "text", text: "a" }] }];
		expect(limitImages(same)).toEqual(same);
	});
});
