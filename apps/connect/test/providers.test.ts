/** The translation and sign-in helpers, with fake servers. Nothing here reaches a real provider. */
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import { chatGPTPayload, chatgptProvider, hasPlanScopes, ISSUER, SCOPES, tokenSet, verifyIdToken } from "../src/providers/chatgpt.ts";
import { localProvider } from "../src/providers/local.ts";
import { piEvents, plainProblem, toPiContext } from "../src/providers/pi-context.ts";
import { piSubscriptionProvider, validEndpoint } from "../src/providers/pi-subscription.ts";
import { toChatMessages, toResponsesInput } from "../src/providers/translate.ts";
import { writePrivateJson } from "../src/files.ts";

const REQ: ConnectModelRequest = {
	provider: "local",
	model: "llama3",
	system: "Be brief.",
	messages: [
		{ role: "user", content: [{ type: "text", text: "Hi" }] },
		{ role: "assistant", content: [{ type: "text", text: "Checking" }, { type: "tool_use", id: "t1", name: "ask", input: { q: 1 } }] },
		{ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "done" }] },
	],
	tools: [{ name: "ask", description: "Ask", input_schema: { type: "object" } }],
	maxTokens: 50,
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rc-test-"));
const sse = (...chunks: unknown[]) => new Response(chunks.map((c) => `data: ${typeof c === "string" ? c : JSON.stringify(c)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });

describe("message translation", () => {
	it("chat completions", () => {
		assert.deepEqual(toChatMessages(REQ), [
			{ role: "system", content: "Be brief." },
			{ role: "user", content: "Hi" },
			{ role: "assistant", content: "Checking", tool_calls: [{ id: "t1", type: "function", function: { name: "ask", arguments: '{"q":1}' } }] },
			{ role: "tool", tool_call_id: "t1", content: "done" },
		]);
	});
	it("responses", () => {
		assert.deepEqual(toResponsesInput(REQ.messages), [
			{ role: "user", content: [{ type: "input_text", text: "Hi" }] },
			{ role: "assistant", content: [{ type: "output_text", text: "Checking" }] },
			{ type: "function_call", call_id: "t1", name: "ask", arguments: '{"q":1}' },
			{ type: "function_call_output", call_id: "t1", output: "done" },
		]);
	});
	it("pi-ai context keeps tool names on results", () => {
		const ctx = toPiContext(REQ, { api: "openai-responses", provider: "openai", id: "m" }, 1);
		assert.equal(ctx.messages[2]!.role, "toolResult");
		assert.equal((ctx.messages[2] as { toolName: string }).toolName, "ask");
		assert.equal(ctx.tools?.[0]?.name, "ask");
	});
});

describe("local server", () => {
	it("lists models, streams text and a tool call, and drops tools Renfy did not declare", async () => {
		const calls: string[] = [];
		const fetch = async (url: string) => {
			calls.push(url);
			if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "llama3" }] }));
			return sse(
				{ choices: [{ delta: { content: "Hel" } }] },
				{ choices: [{ delta: { content: "lo" } }] },
				{ choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "ask", arguments: '{"q":' } }] } }] },
				{ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "2}" } }, { index: 1, id: "c2", function: { name: "rm", arguments: "{}" } }] } }] },
				{ choices: [{ delta: {}, finish_reason: "tool_calls" }] },
				{ choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } },
				"[DONE]",
			);
		};
		const p = localProvider({ urls: ["http://127.0.0.1:11434/v1"], fetch });
		assert.deepEqual(await p.models(), [{ id: "llama3", name: "llama3" }]);
		const out: ConnectEvent[] = [];
		for await (const e of p.stream(REQ, new AbortController().signal)) out.push(e);
		assert.deepEqual(out, [
			{ type: "text", text: "Hel" },
			{ type: "text", text: "lo" },
			{ type: "tool_call", id: "c1", name: "ask", input: { q: 2 } },
			{ type: "usage", inputTokens: 9, outputTokens: 4 },
			{ type: "stop", reason: "tool_use" },
		]);
	});
	it("turns a failed call into a plain error without the server's own words", async () => {
		const p = localProvider({ urls: ["http://127.0.0.1:1/v1"], fetch: async (u) => (u.endsWith("/models") ? new Response(JSON.stringify({ data: [{ id: "llama3" }] })) : new Response("secret details", { status: 500 })) });
		const out: ConnectEvent[] = [];
		for await (const e of p.stream(REQ, new AbortController().signal)) out.push(e);
		assert.equal(out.length, 1);
		assert.ok(!JSON.stringify(out).includes("secret details"));
	});
});

describe("ChatGPT", () => {
	it("limits the request body to the allowed fields and namespaces tools", () => {
		const body = chatGPTPayload({ model: "other", input: [{ role: "system", content: "s" }], instructions: "i", tools: [{ type: "function", name: "ask" }], metadata: { x: 1 }, previous_response_id: "r", store: true }, "gpt-5");
		assert.deepEqual(Object.keys(body).sort(), ["input", "instructions", "model", "store", "stream", "tools"]);
		assert.equal(body.model, "gpt-5");
		assert.equal(body.store, false);
		assert.equal((body.input as Array<{ role: string }>)[0]!.role, "developer");
		assert.throws(() => chatGPTPayload({ input: [], tools: [{ type: "web_search" }] }, "m"), /not allowed/);
		assert.throws(() => chatGPTPayload({}, "m"));
	});
	it("accepts a plan token set and refuses an API key", () => {
		const good = tokenSet({ access_token: "at", refresh_token: "rt", id_token: "id", token_type: "Bearer", expires_in: 3600, scope: SCOPES.join(" ") }, undefined, 1000);
		assert.equal(good.expiresAt, 3_601_000);
		assert.equal(hasPlanScopes(good), true);
		assert.throws(() => tokenSet({ access_token: "sk-live", refresh_token: "rt", id_token: "id", token_type: "Bearer", expires_in: 1, scope: SCOPES.join(" ") }));
		assert.equal(hasPlanScopes(tokenSet({ id_token: "id", scope: "openid" })), false);
	});
	it("verifies an id token against the published keys", async () => {
		const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
		const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1" };
		const mk = (claims: Record<string, unknown>, key = privateKey) => {
			const h = Buffer.from(JSON.stringify({ alg: "RS256", kid: "k1" })).toString("base64url");
			const b = Buffer.from(JSON.stringify(claims)).toString("base64url");
			return `${h}.${b}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${b}`), key).toString("base64url")}`;
		};
		const now = 1_700_000_000_000;
		const claims = { iss: ISSUER, aud: "cid", sub: "user1", exp: now / 1000 + 600, iat: now / 1000, nonce: "n1", email: "a@b.c" };
		assert.deepEqual(await verifyIdToken(mk(claims), { keys: [jwk] }, { clientId: "cid", nonce: "n1", now }), { subject: "user1", email: "a@b.c" });
		await assert.rejects(verifyIdToken(mk({ ...claims, nonce: "other" }), { keys: [jwk] }, { clientId: "cid", nonce: "n1", now }));
		await assert.rejects(verifyIdToken(mk({ ...claims, iss: "https://evil.example" }), { keys: [jwk] }, { clientId: "cid", now }));
		await assert.rejects(verifyIdToken(mk({ ...claims, exp: now / 1000 - 600 }), { keys: [jwk] }, { clientId: "cid", now }));
		const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
		await assert.rejects(verifyIdToken(mk(claims, other), { keys: [jwk] }, { clientId: "cid", now }));
	});
	it("is not signed in without a saved sign-in, and reads models only from the account's own list", async () => {
		const dir = tmp();
		const p = chatgptProvider({ dir, catalog: async () => [{ id: "gpt-5" } as never, { id: "gpt-x" } as never], fetch: async () => new Response("{}") });
		assert.equal((await p.status()).signedIn, false);
		assert.deepEqual(await p.models(), []);
		await writePrivateJson(path.join(dir, "chatgpt-credentials.json"), {
			version: 1,
			hostId: "urn:uuid:1",
			registration: { clientId: "cid", issuer: ISSUER, subject: "s", email: "me@example.com", tokens: { accessToken: "at", refreshToken: "rt", idToken: "id", scopes: SCOPES, expiresAt: Date.now() + 3_600_000 } },
		});
		let auth = "";
		const q = chatgptProvider({
			dir,
			catalog: async () => [{ id: "gpt-5" } as never, { id: "gpt-x" } as never],
			fetch: async (url, init) => {
				auth = String((init?.headers as Record<string, string>).authorization);
				assert.equal(url, "https://api.openai.com/v1/models");
				return new Response(JSON.stringify({ models: [{ slug: "gpt-5", display_name: "GPT-5", visibility: "list" }, { slug: "hidden", display_name: "H", visibility: "hide" }, { slug: "unknown", display_name: "U", visibility: "list" }] }));
			},
		});
		assert.equal((await q.status()).detail, "Signed in as me@example.com.");
		assert.deepEqual(await q.models(), [{ id: "gpt-5", name: "GPT-5" }]);
		assert.equal(auth, "Bearer at");
		assert.ok(q.secrets!().includes("at"));
		if (process.platform !== "win32") assert.equal(fs.statSync(path.join(dir, "chatgpt-credentials.json")).mode & 0o777, 0o600);
	});
});

describe("pi-ai based sign-ins", () => {
	it("sends requests only to the provider's own address", () => {
		const cred = { type: "oauth" as const, access: "a", refresh: "r", expires: 1 };
		assert.equal(validEndpoint("xai", { apiKey: "k", baseUrl: "https://api.x.ai/v1" }, cred), true);
		assert.equal(validEndpoint("xai", { apiKey: "k", baseUrl: "https://evil.example/v1" }, cred), false);
		assert.equal(validEndpoint("xai", { baseUrl: "https://api.x.ai/v1" }, cred), false);
		assert.equal(validEndpoint("github-copilot", { apiKey: "k", baseUrl: "https://api.individual.githubcopilot.com" }, cred), true);
		assert.equal(validEndpoint("github-copilot", { apiKey: "k", baseUrl: "https://githubcopilot.com.evil.example" }, cred), false);
		assert.equal(validEndpoint("github-copilot", { apiKey: "k", baseUrl: "http://api.individual.githubcopilot.com" }, cred), false);
	});
	it("turns a pi-ai stream into protocol events and never shows the provider's own error text", async () => {
		async function* ok() {
			yield { type: "text_delta", delta: "Hi" };
			yield { type: "toolcall_end", toolCall: { id: "1", name: "ask", arguments: { q: 1 } } };
			yield { type: "toolcall_end", toolCall: { id: "2", name: "rm", arguments: {} } };
			yield { type: "done", reason: "toolUse", message: { usage: { input: 5, cacheRead: 2, output: 3 } } };
		}
		const out: ConnectEvent[] = [];
		for await (const e of piEvents(ok() as never, REQ, "Grok")) out.push(e);
		assert.deepEqual(out, [{ type: "text", text: "Hi" }, { type: "tool_call", id: "1", name: "ask", input: { q: 1 } }, { type: "usage", inputTokens: 7, outputTokens: 3 }, { type: "stop", reason: "tool_use" }]);
		async function* bad() {
			yield { type: "error", reason: "error", error: { errorMessage: "401 token=abc123SECRET" } };
		}
		const errs: ConnectEvent[] = [];
		for await (const e of piEvents(bad() as never, REQ, "Grok")) errs.push(e);
		assert.ok(!JSON.stringify(errs).includes("abc123SECRET"));
		assert.match(plainProblem("Grok", "429 quota"), /usage limit/);
	});
	it("signs in through the SDK, saves the result owner-only, and streams with its auth", async () => {
		const dir = tmp();
		const cred = { type: "oauth" as const, access: "acc-token", refresh: "ref-token", expires: Date.now() + 3600_000, availableModelIds: ["m1"] };
		const model = { id: "m1", name: "M1", api: "openai-responses", provider: "xai", baseUrl: "https://api.x.ai/v1" };
		let streamed: { apiKey?: string; model?: { baseUrl: string } } = {};
		const native = {
			getModels: () => [model],
			auth: { oauth: { toAuth: async () => ({ apiKey: "acc-token", baseUrl: "https://api.x.ai/v1" }) } },
			streamSimple: (m: { baseUrl: string }, _c: unknown, o: { apiKey?: string }) => {
				streamed = { apiKey: o.apiKey, model: m };
				return (async function* () {
					yield { type: "text_delta", delta: "ok" };
					yield { type: "done", reason: "stop", message: { usage: { input: 1, cacheRead: 0, output: 1 } } };
				})();
			},
		};
		const sdk = {
			createModels: () => ({
				setProvider() {},
				login: async (_id: string, _t: string, i: { notify(e: unknown): void }) => (i.notify({ type: "device_code", verificationUri: "https://x.ai/device", userCode: "ABCD" }), cred),
				getAuth: async () => ({ auth: { apiKey: "acc-token", baseUrl: "https://api.x.ai/v1" } }),
				logout: async () => {},
			}),
			normalizeContext: (c: unknown) => c,
			githubCopilotProvider: () => native as never,
			xaiProvider: () => native as never,
		};
		const p = piSubscriptionProvider({ id: "grok", dir, sdk: sdk as never });
		const shown: unknown[] = [];
		await p.login({ show: (i) => shown.push(i) });
		assert.deepEqual(shown, [{ url: "https://x.ai/device", code: "ABCD" }]);
		const file = path.join(dir, "xai-credentials.json");
		assert.ok(fs.existsSync(file));
		if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o600);
		assert.deepEqual(await p.models(), [{ id: "m1", name: "M1" }]);
		const out: ConnectEvent[] = [];
		for await (const e of p.stream({ ...REQ, provider: "grok", model: "m1" }, new AbortController().signal)) out.push(e);
		assert.equal(streamed.apiKey, "acc-token");
		assert.deepEqual(out.map((e) => e.type), ["text", "usage", "stop"]);
		assert.ok(p.secrets!().includes("acc-token"));
		await p.logout();
		assert.equal(fs.existsSync(file), false);
	});
});
