import assert from "node:assert/strict";
import { test } from "node:test";
import type { ConnectDeviceView } from "@renfy/core/connect";
import type { ConnectionsView, ConnectionView, ModelEntry } from "@renfy/core/connections";
import { PAIR_LINE, NOT_ON_PLAN, addBody, addError, computerCard, deviceRows, keyLine, ownAiOpen, providerOptions, providerRows, slotBody, slotLabel, slotOptions, testLine } from "../components/own-ai/logic.ts";

const NOW = new Date("2026-11-12T12:00:00Z");
const conn = (over: Partial<ConnectionView>): ConnectionView => ({ id: "k1", provider: "anthropic", label: "Anthropic", baseUrl: "https://api.anthropic.com", last4: "wxyz", models: [], contextTokens: null, reasoning: false, createdAt: "2026-11-01T00:00:00Z", ...over });
const model = (connectionId: string, provider: ModelEntry["provider"], id: string, name: string, connectionLabel: string): ModelEntry => ({ connectionId, provider, connectionLabel, id, name, contextWindow: null, input: ["text"], price: null, supportedLevels: ["off"] });
const view = (over: Partial<ConnectionsView> = {}): ConnectionsView => ({
	enabled: true,
	connections: [conn({})],
	computer: null,
	slots: { strong: null, cheap: null, vision: null, strongThinking: null, cacheStrong: "default", cacheCheap: "default", cacheVision: "default" },
	search: null,
	models: [model("c1", "computer", "chatgpt/gpt-6", "GPT-6", "My computer"), model("k1", "anthropic", "claude-a", "Claude A", "Anthropic")],
	...over,
});
const device = (over: Partial<ConnectDeviceView> = {}): ConnectDeviceView => ({ id: "d1", name: "Laptop", createdAt: "2026-11-01T00:00:00Z", lastUsedAt: "2026-11-12T11:59:50Z", online: true, providers: [], ...over });

test("own AI is open when the server says so, in either mode", () => {
	assert.equal(ownAiOpen(view()), true);
	assert.equal(ownAiOpen(view({ enabled: false })), false);
	assert.match(NOT_ON_PLAN, /Your own AI plan/);
});

test("a saved provider shows only the last four characters of its key", () => {
	const rows = providerRows([conn({}), conn({ id: "k2", provider: "custom", label: "Home server", baseUrl: "https://llm.example.com/v1", last4: "1234" })]);
	assert.deepEqual(rows.map((r) => [r.title, r.detail]), [
		["Anthropic", "Key ending in wxyz"],
		["Home server", "https://llm.example.com/v1. Key ending in 1234"],
	]);
	assert.equal(keyLine("abcd"), "Key ending in abcd");
});

test("the providers left to add are the ones not saved yet, and a custom endpoint is always offered", () => {
	const ids = providerOptions([conn({})]).map((p) => p.id);
	assert.equal(ids.includes("anthropic"), false);
	assert.equal(ids.includes("openai"), true);
	assert.equal(ids.at(-1), "custom");
});

test("adding a key needs at least 8 characters; a custom endpoint also needs a name and an address", () => {
	const empty = { key: "", label: "", baseUrl: "", models: "" };
	assert.match(addError("openai", empty) ?? "", /key/i);
	assert.equal(addError("openai", { ...empty, key: "sk-12345678" }), null);
	assert.match(addError("custom", { ...empty, key: "sk-12345678" }) ?? "", /name/i);
	assert.match(addError("custom", { ...empty, key: "sk-12345678", label: "Home" }) ?? "", /address/i);
	assert.match(addError("custom", { ...empty, key: "sk-12345678", label: "Home", baseUrl: "llm.example.com" }) ?? "", /https/);
	assert.equal(addError("custom", { ...empty, key: "sk-12345678", label: "Home", baseUrl: "https://llm.example.com/v1" }), null);
});

test("the request body for a provider trims the key and carries custom fields only for a custom endpoint", () => {
	assert.deepEqual(addBody("openai", { key: "  sk-12345678 ", label: "x", baseUrl: "y", models: "z" }), { provider: "openai", apiKey: "sk-12345678" });
	assert.deepEqual(addBody("custom", { key: "sk-12345678", label: " Home ", baseUrl: " https://a.b/v1 ", models: "m1, m2  m3" }), { provider: "custom", apiKey: "sk-12345678", label: "Home", baseUrl: "https://a.b/v1", models: ["m1", "m2", "m3"] });
});

test("the connection test reports in one line", () => {
	assert.equal(testLine({ ok: true, message: "Connected. 3 models.", models: [] }), "Connected. 3 models.");
	assert.match(testLine({ ok: false, message: "The key was refused.", models: [] }), /refused/);
});

test("Strong and Cheap show the chosen model, or ask for one", () => {
	assert.equal(slotLabel(view(), "strong"), "Choose a model");
	const v = view({ slots: { ...view().slots, strong: { connectionId: "k1", model: "claude-a" } } });
	assert.equal(slotLabel(v, "strong"), "Claude A");
});

test("model choices are grouped by connection with My computer last", () => {
	const groups = slotOptions(view());
	assert.deepEqual(groups.map((g) => g.label), ["Anthropic", "My computer"]);
	assert.deepEqual(groups[1]?.models.map((m) => m.id), ["chatgpt/gpt-6"]);
});

test("picking or clearing a model sends only that slot", () => {
	assert.deepEqual(slotBody("cheap", { connectionId: "k1", model: "claude-a" }), { cheap: { connectionId: "k1", model: "claude-a" } });
	assert.deepEqual(slotBody("strong", null), { strong: null });
});

test("My computer: not set up, not running, or running", () => {
	assert.equal(computerCard(view()).state, "none");
	assert.match(computerCard(view()).line, /pairing your computer/);
	const off = computerCard(view({ computer: { connectionId: "c1", paired: 1, online: false } }));
	assert.equal(off.state, "off");
	assert.equal(off.chip, "Not running");
	assert.match(off.line, /not running/);
	const on = computerCard(view({ computer: { connectionId: "c1", paired: 2, online: true } }));
	assert.equal(on.chip, "Running");
	assert.match(on.line, /Its models are in the lists/);
});

test("each paired computer says whether it is running and when it was last seen", () => {
	assert.deepEqual(deviceRows([device(), device({ id: "d2", name: "Desk", online: false, lastUsedAt: null })], NOW), [
		{ id: "d1", title: "Laptop", detail: "Running. Last seen just now." },
		{ id: "d2", title: "Desk", detail: "Not running. Last seen never." },
	]);
	assert.match(PAIR_LINE, /Pairing is done from your computer/);
});

test("the Settings row says own AI is open while Renfy is free, and needs a plan once pricing is on", async () => {
	const { ownAiRow } = await import("../components/settings/logic.ts");
	assert.match(ownAiRow(false).detail, /Renfy is free/);
	assert.doesNotMatch(ownAiRow(false).detail, /plan/);
	assert.match(ownAiRow(true).detail, /Needs the Your own AI plan/);
});
