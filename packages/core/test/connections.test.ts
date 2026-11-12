import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConnectionBody, PROVIDER_PRESETS, clampLevel, defaultLevel, fuzzyScore, knownContextWindow, supportedLevels } from "../src/connections.ts";

describe("provider presets", () => {
	it("covers every provider the owner asked for, plus a custom endpoint", () => {
		const ids = PROVIDER_PRESETS.map((p) => p.id);
		for (const id of ["anthropic", "openai", "google", "xai", "openrouter", "groq", "deepseek", "mistral", "together", "fireworks", "cerebras", "custom"]) assert.ok(ids.includes(id as never), id);
	});
	it("gives each hosted provider an https base and only Anthropic its own kind", () => {
		for (const p of PROVIDER_PRESETS) {
			if (p.id === "custom") continue;
			assert.match(p.baseUrl, /^https:\/\//);
			assert.equal(p.kind, p.id === "anthropic" ? "anthropic" : "openai");
		}
	});
});

describe("thinking levels", () => {
	it("reports only off for a model that does not think", () => {
		assert.deepEqual(supportedLevels("groq", "llama-3.3-70b-versatile"), ["off"]);
		assert.deepEqual(supportedLevels("custom", "my-model"), ["off"]);
		assert.deepEqual(supportedLevels("custom", "my-model", true), ["off", "low", "medium", "high"]);
	});
	it("gives thinking models their levels", () => {
		assert.deepEqual(supportedLevels("openai", "o4-mini"), ["low", "medium", "high"]);
		assert.ok(supportedLevels("anthropic", "claude-sonnet-5-5").includes("off"));
	});
	it("starts at medium and clamps to the nearest supported level", () => {
		assert.equal(defaultLevel(["low", "medium", "high"]), "medium");
		assert.equal(defaultLevel(["off"]), "off");
		assert.equal(clampLevel("off", ["low", "medium", "high"]), "low");
		assert.equal(clampLevel("high", ["off"]), "off");
		assert.equal(clampLevel("medium", ["low", "medium"]), "medium");
	});
});

describe("model facts", () => {
	it("knows common context windows and leaves unknown ones to the connection", () => {
		assert.equal(knownContextWindow("gemini-2.5-pro"), 1_000_000);
		assert.equal(knownContextWindow("some-new-model"), null);
	});
	it("ranks fuzzy matches and drops non-matches", () => {
		assert.ok(fuzzyScore("son", "claude-sonnet")! > fuzzyScore("cde", "claude-sonnet")!);
		assert.equal(fuzzyScore("zzz", "claude-sonnet"), null);
		assert.equal(fuzzyScore("", "anything"), 0);
	});
});

describe("connection body", () => {
	it("needs a key and accepts a custom endpoint address", () => {
		assert.ok(ConnectionBody.safeParse({ provider: "custom", baseUrl: "https://example.com/v1", apiKey: "abcdefgh12" }).success);
		assert.ok(!ConnectionBody.safeParse({ provider: "openai" }).success);
		assert.ok(!ConnectionBody.safeParse({ provider: "nonsense", apiKey: "abcdefgh12" }).success);
	});
});
