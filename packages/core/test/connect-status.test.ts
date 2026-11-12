import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ConnectDeviceView } from "../src/connect.ts";
import { lastSeenText, summarize } from "../src/connect-status.ts";

const NOW = new Date("2026-11-12T12:00:00Z");
const device = (over: Partial<ConnectDeviceView> = {}): ConnectDeviceView => ({ id: "d1", name: "Laptop", createdAt: "2026-11-01T00:00:00Z", lastUsedAt: "2026-11-12T11:59:50Z", online: true, providers: [], ...over });

describe("paired computers in words", () => {
	it("says when a computer was last seen", () => {
		assert.equal(lastSeenText(null, NOW), "Never");
		assert.equal(lastSeenText("2026-11-12T11:59:40Z", NOW), "Just now");
		assert.equal(lastSeenText("2026-11-12T11:57:00Z", NOW), "3m ago");
		assert.equal(lastSeenText("2026-11-11T11:00:00Z", NOW), "Yesterday");
	});
	it("sums up the computers: online, last seen, and the models only online ones offer", () => {
		const s = summarize([device({ providers: [{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-6", name: "GPT-6" }] }] }), device({ id: "d2", online: false, lastUsedAt: "2026-11-01T00:00:00Z", providers: [{ id: "local", label: "Local", models: [{ id: "x", name: "x" }] }] })]);
		assert.equal(s.online, true);
		assert.equal(s.lastSeen, "2026-11-12T11:59:50Z");
		assert.deepEqual(s.providers.map((p) => p.id), ["chatgpt"]);
		assert.deepEqual(summarize([]), { online: false, lastSeen: null, providers: [] });
	});
});
