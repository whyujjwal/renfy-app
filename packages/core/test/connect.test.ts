/** The Renfy Connect wire protocol: what a well-formed model request and event look like, and the limits. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONNECT_LIMITS, ConnectEvent, ConnectModelRequest, ConnectPollBody, isOnline, requestBytes, ONLINE_WINDOW_MS } from "../src/connect.ts";

const ok = {
	provider: "chatgpt",
	model: "gpt-5",
	system: "You are a tutor.",
	messages: [
		{ role: "user", content: [{ type: "text", text: "Hi" }] },
		{ role: "assistant", content: [{ type: "tool_use", id: "t1", name: "ask", input: { q: 1 } }] },
		{ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "done" }] },
	],
	tools: [{ name: "ask", description: "Ask a question", input_schema: { type: "object", properties: {} } }],
	maxTokens: 1000,
};

describe("ConnectModelRequest", () => {
	it("accepts a well-formed request", () => {
		assert.equal(ConnectModelRequest.safeParse(ok).success, true);
	});
	it("refuses an unknown provider, an empty message list and unknown block types", () => {
		assert.equal(ConnectModelRequest.safeParse({ ...ok, provider: "bash" }).success, false);
		assert.equal(ConnectModelRequest.safeParse({ ...ok, messages: [] }).success, false);
		assert.equal(ConnectModelRequest.safeParse({ ...ok, messages: [{ role: "user", content: [{ type: "shell", cmd: "ls" }] }] }).success, false);
	});
	it("refuses extra fields so nothing can ride along", () => {
		assert.equal(ConnectModelRequest.safeParse({ ...ok, command: "rm -rf /" }).success, false);
	});
	it("bounds tools, tokens and text", () => {
		assert.equal(ConnectModelRequest.safeParse({ ...ok, maxTokens: CONNECT_LIMITS.maxOutputTokens + 1 }).success, false);
		assert.equal(ConnectModelRequest.safeParse({ ...ok, tools: Array.from({ length: CONNECT_LIMITS.maxTools + 1 }, (_, i) => ({ name: `t${i}`, input_schema: {} })) }).success, false);
		assert.equal(ConnectModelRequest.safeParse({ ...ok, system: "x".repeat(CONNECT_LIMITS.maxSystemChars + 1) }).success, false);
	});
	it("measures a request's size", () => {
		assert.ok(requestBytes(ConnectModelRequest.parse(ok)) > 100);
	});
});

describe("ConnectEvent", () => {
	it("knows the five events", () => {
		for (const ev of [
			{ type: "text", text: "hi" },
			{ type: "tool_call", id: "a", name: "ask", input: {} },
			{ type: "usage", inputTokens: 1, outputTokens: 2 },
			{ type: "stop", reason: "end_turn" },
			{ type: "error", message: "boom" },
		]) assert.equal(ConnectEvent.safeParse(ev).success, true, JSON.stringify(ev));
		assert.equal(ConnectEvent.safeParse({ type: "exec", cmd: "ls" }).success, false);
		assert.equal(ConnectEvent.safeParse({ type: "stop", reason: "whatever" }).success, false);
	});
});

describe("ConnectPollBody and presence", () => {
	it("takes a providers report and a bounded wait", () => {
		assert.equal(ConnectPollBody.safeParse({ providers: [{ id: "local", label: "Local server", models: [{ id: "llama3", name: "Llama 3" }] }] }).success, true);
		assert.equal(ConnectPollBody.safeParse({ providers: [], waitSeconds: 26 }).success, false);
	});
	it("is online when the last poll was within 60 seconds", () => {
		const now = new Date("2026-03-10T12:00:00Z");
		assert.equal(ONLINE_WINDOW_MS, 60_000);
		assert.equal(isOnline(new Date(now.getTime() - 59_000), now), true);
		assert.equal(isOnline(new Date(now.getTime() - 61_000), now), false);
		assert.equal(isOnline(null, now), false);
	});
});
