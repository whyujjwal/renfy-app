import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ConnectionsView, ConnectionView, TestConnectionResult } from "@renfy/core/connections";
import { modelConnections, subscriptions } from "@renfy/db";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const PUBLIC = async () => ["93.184.216.34"];
const KEY = "sk-live-abcdef-1234";

async function ownAi(t: TestApp): Promise<SignedUp> {
	const me = await t.signUp();
	await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, me.userId));
	return me;
}

const post = (t: TestApp, me: SignedUp, path: string, json: unknown, method = "POST") => t.request(path, { method, headers: me.headers, json });
const get = async <T>(t: TestApp, me: SignedUp, path: string) => t.json<T>(await t.request(path, { headers: me.headers }));

function fakeNetwork(t: TestApp, handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	t.deps.outbound = {
		lookup: PUBLIC,
		fetch: async (url, init) => {
			calls.push({ url, init: init ?? {} });
			return handler(url, init ?? {});
		},
	};
	return calls;
}

async function addOpenAi(t: TestApp, me: SignedUp, over: Record<string, unknown> = {}) {
	const res = await post(t, me, "/api/v1/connections", { provider: "openai", apiKey: KEY, ...over });
	return { res, view: res.ok ? await t.json<ConnectionView>(res) : null };
}

describe("connections: who can save one", () => {
	it("shows a learner on a Renfy plan that Your own AI is separate, and refuses to save", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const view = await get<ConnectionsView>(t, me, "/api/v1/connections");
		expect(view).toMatchObject({ enabled: false, connections: [] });
		const res = await post(t, me, "/api/v1/connections", { provider: "openai", apiKey: KEY });
		expect(res.status).toBe(403);
		expect(((await res.json()) as { error: string }).error).toMatch(/your own ai/i);
	});

	it("needs a signed-in learner", async () => {
		const t = await makeTestApp();
		expect((await t.request("/api/v1/connections")).status).toBe(401);
	});
});

describe("connections: saving keys", () => {
	it("saves a preset, shows only the last four characters, and stores the key encrypted", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		const { res, view } = await addOpenAi(t, me);
		expect(res.status).toBe(200);
		expect(view).toMatchObject({ provider: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", last4: "1234" });
		const everything = JSON.stringify(await get(t, me, "/api/v1/connections"));
		expect(everything).not.toContain(KEY);
		expect(everything).not.toContain("abcdef");
		const [row] = await t.db.select().from(modelConnections);
		expect(JSON.stringify(row)).not.toContain(KEY);
		expect(row!.ciphertext.length).toBeGreaterThan(10);
	});

	it("replaces the key when the same preset is saved again", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		await addOpenAi(t, me);
		await addOpenAi(t, me, { apiKey: "sk-other-key-9876" });
		const view = await get<ConnectionsView>(t, me, "/api/v1/connections");
		expect(view.connections).toHaveLength(1);
		expect(view.connections[0]!.last4).toBe("9876");
	});

	it("offers every preset provider and a custom one", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		for (const provider of ["google", "xai", "openrouter", "groq", "deepseek", "mistral", "together", "fireworks", "cerebras"]) {
			expect((await post(t, me, "/api/v1/connections", { provider, apiKey: "key-for-" + provider })).status, provider).toBe(200);
		}
	});

	it("checks the shape of an Anthropic key", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		const bad = await post(t, me, "/api/v1/connections", { provider: "anthropic", apiKey: "not-an-anthropic-key" });
		expect(bad.status).toBe(422);
		const ok = await post(t, me, "/api/v1/connections", { provider: "anthropic", apiKey: "sk-ant-api03-abcdefghijkl" });
		expect(ok.status).toBe(200);
	});

	it("takes a custom endpoint and keeps it public", async () => {
		const t = await makeTestApp();
		t.deps.outbound = { lookup: PUBLIC };
		const me = await ownAi(t);
		const ok = await post(t, me, "/api/v1/connections", { provider: "custom", label: "My server", baseUrl: "https://models.example.com/v1/", apiKey: KEY, models: ["llama-3"], contextTokens: 32000 });
		expect(ok.status).toBe(200);
		expect(await t.json<ConnectionView>(ok)).toMatchObject({ label: "My server", baseUrl: "https://models.example.com/v1", models: ["llama-3"], contextTokens: 32000 });
		for (const baseUrl of ["http://169.254.169.254/v1", "http://localhost:11434/v1", "http://10.0.0.4/v1", "https://user:pw@models.example.com/v1", "https://models.example.com/v1?key=1", "ftp://models.example.com"]) {
			const res = await post(t, me, "/api/v1/connections", { provider: "custom", label: "Bad", baseUrl, apiKey: KEY });
			expect(res.status, baseUrl).toBe(400);
		}
		const missing = await post(t, me, "/api/v1/connections", { provider: "custom", label: "No address", apiKey: KEY });
		expect(missing.status).toBe(400);
	});

	it("refuses a custom name that points at a private address", async () => {
		const t = await makeTestApp();
		t.deps.outbound = { lookup: async () => ["192.168.1.20"] };
		const me = await ownAi(t);
		const res = await post(t, me, "/api/v1/connections", { provider: "custom", label: "Sneaky", baseUrl: "https://rebind.example.com/v1", apiKey: KEY });
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toMatch(/private|local/i);
	});
});

describe("connections: one learner never reaches another's", () => {
	it("answers 404 for another learner's connection on every action", async () => {
		const t = await makeTestApp();
		const owner = await ownAi(t);
		const other = await ownAi(t);
		const { view } = await addOpenAi(t, owner);
		const id = view!.id;
		expect((await post(t, other, `/api/v1/connections/${id}/test`, {})).status).toBe(404);
		expect((await post(t, other, `/api/v1/connections/${id}`, { apiKey: "sk-stolen-key-0000" }, "PATCH")).status).toBe(404);
		expect((await t.request(`/api/v1/connections/${id}`, { method: "DELETE", headers: other.headers })).status).toBe(404);
		expect((await post(t, other, "/api/v1/model-slots", { strong: { connectionId: id, model: "gpt-4.1" } }, "PUT")).status).toBe(404);
		expect((await get<ConnectionsView>(t, other, "/api/v1/connections")).connections).toEqual([]);
	});
});

describe("connections: test connection", () => {
	it("lists the provider's models, saves them, and reports success", async () => {
		const t = await makeTestApp();
		const calls = fakeNetwork(t, () => Response.json({ data: [{ id: "gpt-4.1" }, { id: "o4-mini" }] }));
		const me = await ownAi(t);
		const { view } = await addOpenAi(t, me);
		const res = await post(t, me, `/api/v1/connections/${view!.id}/test`, {});
		const result = await t.json<TestConnectionResult>(res);
		expect(result).toMatchObject({ ok: true, models: ["gpt-4.1", "o4-mini"] });
		expect(calls[0]!.url).toBe("https://api.openai.com/v1/models");
		expect(new Headers(calls[0]!.init.headers).get("authorization")).toBe(`Bearer ${KEY}`);
		const after = await get<ConnectionsView>(t, me, "/api/v1/connections");
		expect(after.connections[0]!.models).toEqual(["gpt-4.1", "o4-mini"]);
		expect(after.models.map((m) => m.id)).toContain("o4-mini");
		expect(JSON.stringify(result)).not.toContain(KEY);
	});

	it("says what happened and what to do when the key is refused", async () => {
		const t = await makeTestApp();
		fakeNetwork(t, () => new Response("{}", { status: 401 }));
		const me = await ownAi(t);
		const { view } = await addOpenAi(t, me);
		const result = await t.json<TestConnectionResult>(await post(t, me, `/api/v1/connections/${view!.id}/test`, {}));
		expect(result.ok).toBe(false);
		expect(result.message).toMatch(/key/i);
		expect(result.message).toMatch(/check|try/i);
	});

	it("falls back to one tiny call on a typed-in model when the provider cannot list models", async () => {
		const t = await makeTestApp();
		fakeNetwork(t, (url) => (url.endsWith("/models") ? new Response("nope", { status: 404 }) : Response.json({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 3, completion_tokens: 1 } })));
		t.deps.outbound!.lookup = PUBLIC;
		const me = await ownAi(t);
		const created = await post(t, me, "/api/v1/connections", { provider: "custom", label: "Mine", baseUrl: "https://models.example.com/v1", apiKey: KEY, models: ["my-model"] });
		const view = await t.json<ConnectionView>(created);
		const result = await t.json<TestConnectionResult>(await post(t, me, `/api/v1/connections/${view.id}/test`, {}));
		expect(result.ok).toBe(true);
	});

	it("tests an Anthropic key with one tiny call", async () => {
		let sent: unknown;
		const t = await makeTestApp({ makeAnthropic: () => ({ messages: { create: async (p: unknown) => ((sent = p), { content: [] }), stream: () => null } }) });
		const me = await ownAi(t);
		const created = await post(t, me, "/api/v1/connections", { provider: "anthropic", apiKey: "sk-ant-api03-abcdefghijkl" });
		const view = await t.json<ConnectionView>(created);
		const result = await t.json<TestConnectionResult>(await post(t, me, `/api/v1/connections/${view.id}/test`, {}));
		expect(result.ok).toBe(true);
		expect(sent).toMatchObject({ max_tokens: 1 });
	});

	it("limits how often a learner can test", async () => {
		const t = await makeTestApp();
		fakeNetwork(t, () => Response.json({ data: [] }));
		const me = await ownAi(t);
		const { view } = await addOpenAi(t, me);
		let last = 200;
		for (let i = 0; i < 12; i++) last = (await post(t, me, `/api/v1/connections/${view!.id}/test`, {})).status;
		expect(last).toBe(429);
	});
});

describe("connections: slots and the web search key", () => {
	it("saves the three slots, the thinking level and cache preference, and clamps a level the model lacks", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		const { view } = await addOpenAi(t, me);
		const id = view!.id;
		const res = await post(t, me, "/api/v1/model-slots", { strong: { connectionId: id, model: "o4-mini" }, cheap: { connectionId: id, model: "gpt-4.1-mini" }, vision: { connectionId: id, model: "gpt-4.1" }, strongThinking: "off", cacheStrong: "long" }, "PUT");
		expect(res.status).toBe(200);
		const slots = (await get<ConnectionsView>(t, me, "/api/v1/connections")).slots;
		expect(slots.strong).toEqual({ connectionId: id, model: "o4-mini" });
		expect(slots.vision?.model).toBe("gpt-4.1");
		expect(slots.strongThinking).toBe("low"); // o4-mini has no "off"
		expect(slots.cacheStrong).toBe("long");
	});

	it("forgets a slot when its connection is removed", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		const { view } = await addOpenAi(t, me);
		await post(t, me, "/api/v1/model-slots", { strong: { connectionId: view!.id, model: "gpt-4.1" } }, "PUT");
		await t.request(`/api/v1/connections/${view!.id}`, { method: "DELETE", headers: me.headers });
		const after = await get<ConnectionsView>(t, me, "/api/v1/connections");
		expect(after.connections).toEqual([]);
		expect(after.slots.strong).toBeNull();
	});

	it("keeps a web search key encrypted and shows its last four characters", async () => {
		const t = await makeTestApp();
		const me = await ownAi(t);
		const res = await post(t, me, "/api/v1/search-key", { engine: "tavily", apiKey: "tvly-secret-key-7788" }, "PUT");
		expect(res.status).toBe(200);
		const view = await get<ConnectionsView>(t, me, "/api/v1/connections");
		expect(view.search).toEqual({ engine: "tavily", last4: "7788" });
		expect(JSON.stringify(view)).not.toContain("tvly-secret");
		await t.request("/api/v1/search-key", { method: "DELETE", headers: me.headers });
		expect((await get<ConnectionsView>(t, me, "/api/v1/connections")).search).toBeNull();
	});
});
