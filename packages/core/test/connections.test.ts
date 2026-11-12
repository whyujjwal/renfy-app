import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConnectionBody, PROVIDER_PRESETS, clampLevel, computerConnectionId, computerContextWindow, defaultLevel, fuzzyScore, knownContextWindow, modelName, orderModels, readsImages, splitComputerModel, supportedLevels } from "../src/connections.ts";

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

describe("My computer", () => {
	it("has a fixed id per learner and is not a provider that can be added", () => {
		assert.equal(computerConnectionId("u1"), "computer:u1");
		assert.ok(!ConnectionBody.safeParse({ provider: "computer", apiKey: "abcdefgh12" }).success);
	});
	it("splits a model id at the first slash only", () => {
		assert.deepEqual(splitComputerModel("chatgpt/gpt-5"), { provider: "chatgpt", model: "gpt-5" });
		assert.deepEqual(splitComputerModel("local/org/llama3.2"), { provider: "local", model: "org/llama3.2" });
		assert.equal(splitComputerModel("gpt-5"), null);
		assert.equal(splitComputerModel("local/"), null);
	});
	it("reads what Renfy knows, else 32,000 for a local model and 128,000 for the rest", () => {
		assert.equal(computerContextWindow("chatgpt/gpt-5"), 400_000);
		assert.equal(computerContextWindow("local/mystery"), 32_000);
		assert.equal(computerContextWindow("grok/mystery"), 128_000);
	});
	it("has no thinking level and no picture input", () => {
		assert.deepEqual(supportedLevels("computer", "chatgpt/gpt-5"), ["off"]);
		assert.equal(readsImages("computer", "chatgpt/gpt-5"), false);
	});
});

describe("reading the model catalog", () => {
	const entry = (connectionId: string, provider: string, id: string, name: string) => ({ connectionId, provider, id, name, connectionLabel: connectionId, contextWindow: null, input: ["text"], price: null, supportedLevels: ["off"] }) as never;
	const models = [entry("c1", "computer", "chatgpt/gpt-6", "GPT-6 (ChatGPT)"), entry("k1", "anthropic", "claude-a", "Claude A"), entry("k2", "openai", "gpt-4.1", "GPT 4.1")];
	it("lists saved providers as they were added and My computer last", () => {
		assert.deepEqual(orderModels(models).map((m) => m.id), ["claude-a", "gpt-4.1", "chatgpt/gpt-6"]);
	});
	it("names a model, or falls back to its id", () => {
		assert.equal(modelName(models, "c1", "chatgpt/gpt-6"), "GPT-6 (ChatGPT)");
		assert.equal(modelName(models, "zz", "unknown"), "unknown");
		assert.equal(modelName(undefined, "c1", "x"), "x");
	});
});
