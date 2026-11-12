/**
 * "My computer" as a provider the learner picks like any saved connection: the one row that stands for it,
 * the models it lists, the plan rule, and a whole tutor turn that runs on the learner's own computer.
 */
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ConnectEvent, CreatedConnectDevice } from "@renfy/core/connect";
import type { ChatModelView, ConnectionsView } from "@renfy/core/connections";
import { aiUsage, chatMessages, modelConnections, subscriptions } from "@renfy/db";
import { ConnectModelClient } from "../src/services/models/connect-client.ts";
import { resolveOwnModels } from "../src/services/models/resolve.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";
import { addTrack, startChat, turn } from "./tutor-helpers.ts";

const REPORT = [
	{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-5", name: "GPT-5" }] },
	{ id: "local", label: "Local model server", models: [{ id: "llama3.2", name: "Llama 3.2" }] },
];
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pair(t: TestApp, me: SignedUp, name = "Laptop") {
	return t.json<CreatedConnectDevice>(await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name } }));
}
const poll = (t: TestApp, token: string, providers: unknown = REPORT) => t.request("/api/v1/connect/poll", { method: "POST", headers: bearer(token), json: { providers, waitSeconds: 0 } });
const view = async (t: TestApp, me: SignedUp) => t.json<ConnectionsView>(await t.request("/api/v1/connections", { headers: me.headers }));
const rowOf = async (t: TestApp, me: SignedUp) => (await t.db.select().from(modelConnections).where(eq(modelConnections.userId, me.userId))).find((r) => r.provider === "computer");

async function ownPlan(t: TestApp, me: SignedUp) {
	await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, me.userId));
}

/** Takes the next job from the learner's queue and answers it. */
async function answer(t: TestApp, token: string, events: ConnectEvent[]) {
	for (let i = 0; i < 600; i++) {
		const res = await poll(t, token);
		if (res.status === 200) {
			const job = await t.json<{ jobId: string }>(res);
			await t.request(`/api/v1/connect/jobs/${job.jobId}/events`, { method: "POST", headers: bearer(token), json: { events: events.map((event, seq) => ({ seq, event })) } });
			return;
		}
		await sleep(10);
	}
	throw new Error("no job arrived");
}

describe("the My computer connection", () => {
	it("appears when the first computer is paired, once, with no key", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect(await rowOf(t, me)).toBeUndefined();
		await pair(t, me, "Laptop");
		await pair(t, me, "Desktop");
		const rows = (await t.db.select().from(modelConnections).where(eq(modelConnections.userId, me.userId))).filter((r) => r.provider === "computer");
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ id: `computer:${me.userId}`, label: "My computer", baseUrl: "", ciphertext: "", iv: "", tag: "", last4: "", models: [] });
	});

	it("is not listed among the keyed connections, and cannot be added, edited, tested or removed there", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await ownPlan(t, me);
		await pair(t, me);
		const v = await view(t, me);
		expect(v.connections).toEqual([]);
		expect(v.computer).toEqual({ connectionId: `computer:${me.userId}`, paired: 1, online: false });
		const id = `computer:${me.userId}`;
		const add = await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "computer", apiKey: "sk-live-abcdef-1234" } });
		expect(add.status).toBe(400);
		for (const [method, path] of [["PATCH", `/api/v1/connections/${id}`], ["DELETE", `/api/v1/connections/${id}`], ["POST", `/api/v1/connections/${id}/test`]] as const) {
			const res = await t.request(path, { method, headers: me.headers, ...(method === "PATCH" ? { json: { models: ["x/y"] } } : {}) });
			expect(res.status, `${method} ${path}`).toBe(400);
		}
		expect(await rowOf(t, me)).toBeDefined();
	});

	it("lists the models the computers report, and keeps them when the computer goes offline", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await ownPlan(t, me);
		const a = await pair(t, me, "Laptop");
		await poll(t, a.token);
		expect((await rowOf(t, me))!.models).toEqual(["chatgpt/gpt-5", "local/llama3.2"]);

		let v = await view(t, me);
		expect(v.computer).toMatchObject({ paired: 1, online: true });
		const gpt = v.models.find((m) => m.id === "chatgpt/gpt-5")!;
		expect(gpt).toMatchObject({ provider: "computer", connectionLabel: "My computer", name: "GPT-5 on ChatGPT", offline: false, supportedLevels: ["off"], input: ["text"], price: null });
		expect(gpt.contextWindow).toBe(400_000);
		expect(v.models.find((m) => m.id === "local/llama3.2")).toMatchObject({ name: "Llama 3.2 on Local model server", contextWindow: 32_000 });

		t.setNow(new Date(t.deps.now!().getTime() + 5 * 60_000));
		v = await view(t, me);
		expect(v.computer).toMatchObject({ paired: 1, online: false });
		expect(v.models.map((m) => [m.id, m.offline])).toEqual([["chatgpt/gpt-5", true], ["local/llama3.2", true]]);
	});

	it("follows a change in what the computer offers, and writes only when it changed", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const a = await pair(t, me);
		await poll(t, a.token);
		const first = (await rowOf(t, me))!;
		t.setNow(new Date(t.deps.now!().getTime() + 10_000));
		await poll(t, a.token);
		expect((await rowOf(t, me))!.updatedAt.getTime()).toBe(first.updatedAt.getTime());
		await poll(t, a.token, [REPORT[0]]);
		const changed = (await rowOf(t, me))!;
		expect(changed.models).toEqual(["chatgpt/gpt-5"]);
		expect(changed.updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime());
	});

	it("joins the models of several computers and drops a computer's when it is revoked", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const a = await pair(t, me, "Laptop");
		const b = await pair(t, me, "Desktop");
		await poll(t, a.token, [REPORT[0]]);
		await poll(t, b.token, [REPORT[1]]);
		expect((await rowOf(t, me))!.models).toEqual(["chatgpt/gpt-5", "local/llama3.2"]);
		expect((await t.request(`/api/v1/connect/devices/${b.device.id}`, { method: "DELETE", headers: me.headers })).status).toBeLessThan(300);
		expect((await rowOf(t, me))!.models).toEqual(["chatgpt/gpt-5"]);
	});

	it("can be the Strong and Cheap model and a chat's own model, like any connection", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await ownPlan(t, me);
		const a = await pair(t, me);
		await poll(t, a.token);
		const id = `computer:${me.userId}`;
		const saved = await t.request("/api/v1/model-slots", { method: "PUT", headers: me.headers, json: { strong: { connectionId: id, model: "chatgpt/gpt-5" }, cheap: { connectionId: id, model: "local/llama3.2" } } });
		expect(saved.status).toBeLessThan(300);
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" }).catch(() => ({ chatId: "" }));
		const own = await resolveOwnModels(t.deps, me.userId, chatId || undefined);
		expect(own!.strong).toMatchObject({ model: "chatgpt/gpt-5", provider: "computer", connectionId: id });
		expect(own!.strong.client).toBeInstanceOf(ConnectModelClient);
		expect(own!.cheap).toMatchObject({ model: "local/llama3.2" });
		expect(own!.cheap.client.caps.contextTokens).toBe(32_000);
		expect(own!.thinking).toBeNull();

		if (chatId) {
			const pin = await t.request(`/api/v1/chats/${chatId}/model`, { method: "PUT", headers: me.headers, json: { connectionId: id, model: "local/llama3.2" } });
			expect(pin.status).toBeLessThan(300);
			const m = await t.json<ChatModelView>(await t.request(`/api/v1/chats/${chatId}/model`, { headers: me.headers }));
			expect(m).toMatchObject({ connectionId: id, model: "local/llama3.2", pinned: true, supportedLevels: ["off"], contextTokens: 32_000 });
		}
	});

	it("follows the plan rule of the other own connections", async () => {
		const t = await makeTestApp();
		const me = await t.signUp(); // not on Your own AI
		const a = await pair(t, me);
		await poll(t, a.token);
		const id = `computer:${me.userId}`;
		const slots = await t.request("/api/v1/model-slots", { method: "PUT", headers: me.headers, json: { strong: { connectionId: id, model: "chatgpt/gpt-5" } } });
		expect(slots.status).toBe(403);
		expect((await view(t, me)).enabled).toBe(false);
		expect(await resolveOwnModels(t.deps, me.userId)).toBeNull();
	});

	it("is never the fallback ahead of a keyed connection", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await ownPlan(t, me);
		const a = await pair(t, me);
		await poll(t, a.token);
		t.deps.outbound = { lookup: async () => ["93.184.216.34"], fetch: async () => new Response("{}") };
		await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234" } });
		const own = await resolveOwnModels(t.deps, me.userId);
		expect(own!.strong.provider).toBe("openai");
	});
});

describe("a tutor turn on My computer", () => {
	async function setup() {
		const t = await makeTestApp();
		const me = await t.signUp();
		await ownPlan(t, me);
		const dev = await pair(t, me);
		await poll(t, dev.token);
		const id = `computer:${me.userId}`;
		await t.request("/api/v1/model-slots", { method: "PUT", headers: me.headers, json: { strong: { connectionId: id, model: "chatgpt/gpt-5" }, cheap: { connectionId: id, model: "chatgpt/gpt-5" } } });
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		return { t, me, dev, chatId };
	}

	it("streams the answer, saves it, and records the usage once as the learner's own, $0", async () => {
		const { t, me, dev, chatId } = await setup();
		const serving = answer(t, dev.token, [{ type: "text", text: "Hello from " }, { type: "text", text: "my computer." }, { type: "usage", inputTokens: 210, outputTokens: 45 }, { type: "stop", reason: "end_turn" }]);
		const { events } = await turn(t, me, chatId, { type: "start" });
		await serving;
		expect(events.at(-1)).toMatchObject({ type: "done" });
		expect(events.some((e) => e.type === "text" && e.delta.includes("Hello from"))).toBe(true);
		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		expect(JSON.stringify(rows.at(-1)!.content)).toContain("Hello from my computer.");

		const usage = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(usage).toHaveLength(1);
		expect(usage[0]).toMatchObject({ ownKey: true, usd: 0, estimated: false, model: "connect:chatgpt/gpt-5", inputTokens: 210, outputTokens: 45, work: "turn", chatId });
	});

	it("shows the learner Connect's own sentence when the program is not running", async () => {
		const { t, me, chatId } = await setup();
		t.setNow(new Date(t.deps.now!().getTime() + 5 * 60_000)); // the program has been quiet for minutes
		const { events } = await turn(t, me, chatId, { type: "start" });
		const err = events.find((e) => e.type === "error");
		expect(err).toMatchObject({ type: "error", message: "My computer is not connected. Start Renfy Connect on your computer, then try again." });
		expect(await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId))).toHaveLength(0);
	});
});
