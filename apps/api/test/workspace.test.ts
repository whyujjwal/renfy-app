import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DictationToken, DictationView, PromptsView, SideQuestionView, WorkspacePrefs } from "@renfy/core/workspace";
import { aiUsage, dictationKeys, promptOverrides, rateLimits, sideQuestions } from "@renfy/db";
import { recordUsage } from "../src/services/metering.ts";
import { makeTestApp, type TestApp } from "./helpers.ts";
import { addTrack, getChat, say, scriptedClient, startChat, text, turn } from "./tutor-helpers.ts";

afterEach(() => vi.unstubAllGlobals());

const KEY = "dg_live_abcdefghijklmnop1234";

/** Deepgram at the network edge: a fake that answers the token grant and records what it was sent. */
function fakeDeepgram(status = 200) {
	const calls: Array<{ url: string; auth: string | null; body: string }> = [];
	const real = globalThis.fetch;
	vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
		const url = String(input instanceof Request ? input.url : input);
		if (!url.startsWith("https://api.deepgram.com/")) return real(input, init);
		calls.push({ url, auth: new Headers(init?.headers).get("authorization"), body: String(init?.body ?? "") });
		return status === 200 ? Response.json({ access_token: "short-lived-token-xyz", expires_in: 300 }) : new Response("no", { status });
	});
	return calls;
}

const put = (t: TestApp, me: { headers: Record<string, string> }, path: string, json: unknown) => t.request(path, { method: "PUT", headers: me.headers, json });
const patch = (t: TestApp, me: { headers: Record<string, string> }, path: string, json: unknown) => t.request(path, { method: "PATCH", headers: me.headers, json });
const get = (t: TestApp, me: { headers: Record<string, string> }, path: string) => t.request(path, { headers: me.headers });

describe("workspace preferences", () => {
	it("needs a signed-in learner", async () => {
		const t = await makeTestApp();
		expect((await t.request("/api/v1/me/workspace")).status).toBe(401);
		expect((await t.request("/api/v1/me/prompts")).status).toBe(401);
		expect((await t.request("/api/v1/dictation")).status).toBe(401);
	});

	it("starts with the default look, no changed shortcuts and English", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const prefs = await t.json<WorkspacePrefs>(await get(t, me, "/api/v1/me/workspace"));
		expect(prefs.keymap).toEqual({});
		expect(prefs.dictationLanguage).toBe("en");
		expect(prefs.appearance).toMatchObject({ background: null, readingFont: "default", readingSize: 16, headingWeight: 700, customTheme: null });
	});

	it("saves changed shortcuts for the learner and not for anyone else", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const res = await patch(t, a, "/api/v1/me/workspace", { keymap: { find: "Alt+F" } });
		expect(res.status).toBe(200);
		expect((await t.json<WorkspacePrefs>(res)).keymap).toEqual({ find: "alt+f" });
		expect((await t.json<WorkspacePrefs>(await get(t, a, "/api/v1/me/workspace"))).keymap).toEqual({ find: "alt+f" });
		expect((await t.json<WorkspacePrefs>(await get(t, b, "/api/v1/me/workspace"))).keymap).toEqual({});
	});

	it("refuses a shortcut another one already uses, and says which", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await patch(t, me, "/api/v1/me/workspace", { keymap: { find: "mod+b" } });
		expect(res.status).toBe(400);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/Toggle the sidebar/);
		expect((await t.json<WorkspacePrefs>(await get(t, me, "/api/v1/me/workspace"))).keymap).toEqual({});
	});

	it("replaces the whole map, so removing a key resets that shortcut", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await patch(t, me, "/api/v1/me/workspace", { keymap: { find: "alt+f", "new-session": "alt+m" } });
		const res = await patch(t, me, "/api/v1/me/workspace", { keymap: { find: "alt+f" } });
		expect((await t.json<WorkspacePrefs>(res)).keymap).toEqual({ find: "alt+f" });
	});

	it("saves appearance, and an imported theme, and refuses a bad theme by naming the key", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const theme = { name: "Night", mode: "dark", colors: { background: "#101820", surface: "#18222d", border: "#2a3744", text: "#e6edf3", textMuted: "#9aa7b4", accent: "#6aa9ff", bold: "#ffd479", italic: "#ff9ec4", code: "#a5d6a7", error: "#ff7b72", success: "#7ee787", warning: "#e3b341" } };
		const ok = await patch(t, me, "/api/v1/me/workspace", { appearance: { background: "#ABCDEF", bold: null, italic: null, readingFont: "serif", readingSize: 18, headingWeight: 600, customTheme: theme } });
		expect(ok.status).toBe(200);
		const saved = (await t.json<WorkspacePrefs>(ok)).appearance;
		expect(saved).toMatchObject({ background: "#abcdef", readingFont: "serif", readingSize: 18, headingWeight: 600 });
		expect(saved.customTheme?.name).toBe("Night");

		const bad = await patch(t, me, "/api/v1/me/workspace", { appearance: { ...saved, customTheme: { ...theme, colors: { ...theme.colors, border: "red" } } } });
		expect(bad.status).toBe(400);
		expect((await t.json<{ error: string }>(bad)).error).toMatch(/border/);
		expect((await t.json<WorkspacePrefs>(await get(t, me, "/api/v1/me/workspace"))).appearance.customTheme?.name).toBe("Night");
	});

	it("refuses a background that is not a colour", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await patch(t, me, "/api/v1/me/workspace", { appearance: { background: "#fff;} body{display:none", bold: null, italic: null, readingFont: "default", readingSize: 16, headingWeight: 700, customTheme: null } });
		expect(res.status).toBe(400);
	});

	it("keeps the dictation language, and refuses one Deepgram does not hear", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await t.json<WorkspacePrefs>(await patch(t, me, "/api/v1/me/workspace", { dictationLanguage: "en-GB" }))).dictationLanguage).toBe("en-GB");
		expect((await patch(t, me, "/api/v1/me/workspace", { dictationLanguage: "klingon" })).status).toBe(400);
	});
});

describe("dictation key", () => {
	it("says no key is saved at first", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect(await t.json<DictationView>(await get(t, me, "/api/v1/dictation"))).toEqual({ saved: false, last4: null, language: "en" });
	});

	it("checks the key with Deepgram, stores it encrypted, and only ever shows the last four characters", async () => {
		const calls = fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await put(t, me, "/api/v1/dictation/key", { key: KEY });
		expect(res.status).toBe(200);
		const raw = await res.clone().text();
		expect(raw).not.toContain(KEY);
		expect(await t.json<DictationView>(res)).toMatchObject({ saved: true, last4: KEY.slice(-4) });
		expect(calls[0]!.auth).toBe(`Token ${KEY}`);

		const [row] = await t.db.select().from(dictationKeys).where(eq(dictationKeys.userId, me.userId));
		expect(row!.ciphertext).not.toContain(KEY);
		expect(JSON.stringify(row)).not.toContain(KEY);
		expect((await get(t, me, "/api/v1/dictation").then((r) => r.text()))).not.toContain(KEY);
		expect((await get(t, me, "/api/v1/me").then((r) => r.text()))).not.toContain(KEY);
		expect((await get(t, me, "/api/v1/me/export").then((r) => r.text()))).not.toContain(KEY);
	});

	it("works on any plan, including the free trial", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await get(t, me, "/api/v1/billing").then((r) => r.json())) as { plan: string }).toMatchObject({ plan: "trial" });
		expect((await put(t, me, "/api/v1/dictation/key", { key: KEY })).status).toBe(200);
	});

	it("does not save a key Deepgram refuses, and says what to do", async () => {
		fakeDeepgram(401);
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await put(t, me, "/api/v1/dictation/key", { key: KEY });
		expect(res.status).toBe(422);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/Member|not accepted/i);
		expect(await t.db.select().from(dictationKeys)).toHaveLength(0);
	});

	it("says it could not check when Deepgram cannot be reached", async () => {
		const real = globalThis.fetch;
		vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
			if (String(input).startsWith("https://api.deepgram.com/")) throw new TypeError("offline");
			return real(input, init);
		});
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await put(t, me, "/api/v1/dictation/key", { key: KEY });
		expect(res.status).toBe(422);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/try again/i);
	});

	it("mints a short-lived token and never returns the key", async () => {
		const calls = fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		await put(t, me, "/api/v1/dictation/key", { key: KEY });
		const res = await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers });
		expect(res.status).toBe(200);
		const body = await res.clone().text();
		expect(body).not.toContain(KEY);
		expect(await t.json<DictationToken>(res)).toEqual({ token: "short-lived-token-xyz", expiresIn: 300 });
		const grant = calls.at(-1)!;
		expect(grant.url).toBe("https://api.deepgram.com/v1/auth/grant");
		expect(JSON.parse(grant.body)).toEqual({ ttl_seconds: 300 });
	});

	it("will not mint a token without a saved key", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers });
		expect(res.status).toBe(409);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/Settings/);
	});

	it("uses only the signed-in learner's own key", async () => {
		const calls = fakeDeepgram();
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		await put(t, a, "/api/v1/dictation/key", { key: KEY });
		const before = calls.length;
		expect((await t.request("/api/v1/dictation/token", { method: "POST", headers: b.headers })).status).toBe(409);
		expect(calls).toHaveLength(before);
		expect(await t.json<DictationView>(await get(t, b, "/api/v1/dictation"))).toMatchObject({ saved: false });
	});

	it("asks the learner to save the key again when it can no longer be read", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		await put(t, me, "/api/v1/dictation/key", { key: KEY });
		await t.db.update(dictationKeys).set({ tag: Buffer.alloc(16).toString("base64") }).where(eq(dictationKeys.userId, me.userId));
		const res = await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers });
		expect(res.status).toBe(409);
	});

	it("asks for a new key when Deepgram stops accepting the saved one, and says try again when it is down", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		await put(t, me, "/api/v1/dictation/key", { key: KEY });
		fakeDeepgram(403);
		const refused = await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers });
		expect(refused.status).toBe(409);
		const text403 = await refused.text();
		expect(text403).not.toContain(KEY);
		expect(text403).toMatch(/Settings/);
		fakeDeepgram(500);
		const down = await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers });
		expect(down.status).toBe(502);
		expect(await down.text()).toMatch(/try again/i);
	});

	it("rate-limits tokens", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		await put(t, me, "/api/v1/dictation/key", { key: KEY });
		let last = 200;
		for (let i = 0; i < 40; i++) last = (await t.request("/api/v1/dictation/token", { method: "POST", headers: me.headers })).status;
		expect(last).toBe(429);
		expect((await t.db.select().from(rateLimits)).some((r) => r.key.includes(me.userId))).toBe(true);
	});

	it("deletes the key", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		await put(t, me, "/api/v1/dictation/key", { key: KEY });
		const res = await t.request("/api/v1/dictation/key", { method: "DELETE", headers: me.headers });
		expect(await t.json<DictationView>(res)).toMatchObject({ saved: false, last4: null });
		expect(await t.db.select().from(dictationKeys)).toHaveLength(0);
	});

	it("refuses a key that is plainly too short", async () => {
		fakeDeepgram();
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await put(t, me, "/api/v1/dictation/key", { key: "abc" })).status).toBe(400);
	});
});

describe("the tutor's instructions", () => {
	it("lists every fragment with its default text and the agents that use it", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const view = await t.json<PromptsView>(await get(t, me, "/api/v1/me/prompts"));
		const keys = view.segments.map((s) => s.key);
		expect(keys).toContain("system");
		expect(keys).toContain("teacher:20-teaching");
		expect(keys).toContain("shared:10-voice");
		expect(new Set(keys).size).toBe(keys.length);
		const voice = view.segments.find((s) => s.key === "shared:10-voice")!;
		expect(voice.agents.sort()).toEqual(["practitioner", "prober", "teacher"]);
		expect(voice.text.length).toBeGreaterThan(100);
		expect(voice).toMatchObject({ override: null, enabled: false });
		expect(view.segments.find((s) => s.key === "teacher:20-teaching")!.agents).toEqual(["teacher"]);
	});

	it("applies a learner's wording to that learner's sessions only", async () => {
		const mine = "MY-OWN-VOICE-RULE: always answer in two sentences.";
		const fake = scriptedClient([say(text("One.")), say(text("Two."))]);
		const t = await makeTestApp({ anthropic: fake.client });
		const a = await t.signUp();
		const b = await t.signUp();
		const saved = await put(t, a, "/api/v1/me/prompts/shared%3A10-voice", { text: mine });
		expect(saved.status).toBe(200);
		expect((await t.json<PromptsView>(saved)).segments.find((s) => s.key === "shared:10-voice")).toMatchObject({ override: mine, enabled: true });

		const chatA = (await startChat(t, a, { purpose: "free", topic: "Anything" })).chatId;
		const chatB = (await startChat(t, b, { purpose: "free", topic: "Anything" })).chatId;
		await turn(t, a, chatA, { type: "start" });
		await turn(t, b, chatB, { type: "start" });
		const systemOf = (i: number) => JSON.stringify((fake.calls[i]!.system as Array<{ text: string }>)[0]!.text);
		expect(systemOf(0)).toContain("MY-OWN-VOICE-RULE");
		expect(systemOf(1)).not.toContain("MY-OWN-VOICE-RULE");
	});

	it("replaces the default text rather than adding to it, and keeps the other fragments", async () => {
		const fake = scriptedClient([say(text("Hi.")), say(text("Hi again."))]);
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		const view = await t.json<PromptsView>(await get(t, me, "/api/v1/me/prompts"));
		const original = view.segments.find((s) => s.key === "shared:15-accuracy")!.text;
		await put(t, me, "/api/v1/me/prompts/shared%3A15-accuracy", { text: "REPLACED-ACCURACY" });
		const chatId = (await startChat(t, me, { purpose: "free", topic: "Anything" })).chatId;
		await turn(t, me, chatId, { type: "start" });
		const sys = (fake.calls[0]!.system as Array<{ text: string }>)[0]!.text;
		expect(sys).toContain("REPLACED-ACCURACY");
		expect(sys).not.toContain(original);
		expect(sys).toContain("\n\n---\n\n");
	});

	it("goes back to the default when switched off, keeping the text, and when reset", async () => {
		const fake = scriptedClient([say(text("1")), say(text("2")), say(text("3"))]);
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		const run = async () => {
			const chatId = (await startChat(t, me, { purpose: "free", topic: "Anything" })).chatId;
			await turn(t, me, chatId, { type: "start" });
			return (fake.calls.at(-1)!.system as Array<{ text: string }>)[0]!.text;
		};
		await put(t, me, "/api/v1/me/prompts/shared%3A10-voice", { text: "CUSTOM-VOICE" });
		expect(await run()).toContain("CUSTOM-VOICE");
		const off = await put(t, me, "/api/v1/me/prompts/shared%3A10-voice", { text: "CUSTOM-VOICE", enabled: false });
		expect((await t.json<PromptsView>(off)).segments.find((s) => s.key === "shared:10-voice")).toMatchObject({ override: "CUSTOM-VOICE", enabled: false });
		expect(await run()).not.toContain("CUSTOM-VOICE");
		await put(t, me, "/api/v1/me/prompts/shared%3A10-voice", { text: "CUSTOM-VOICE", enabled: true });
		const reset = await t.request("/api/v1/me/prompts/shared%3A10-voice", { method: "DELETE", headers: me.headers });
		expect((await t.json<PromptsView>(reset)).segments.find((s) => s.key === "shared:10-voice")).toMatchObject({ override: null, enabled: false });
		expect(await run()).not.toContain("CUSTOM-VOICE");
		expect(await t.db.select().from(promptOverrides)).toHaveLength(0);
	});

	it("an empty override leaves that fragment out, as upstream does", async () => {
		const fake = scriptedClient([say(text("Hi."))]);
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		const original = (await t.json<PromptsView>(await get(t, me, "/api/v1/me/prompts"))).segments.find((s) => s.key === "shared:16-mental-model")!.text;
		await put(t, me, "/api/v1/me/prompts/shared%3A16-mental-model", { text: "" });
		const chatId = (await startChat(t, me, { purpose: "free", topic: "Anything" })).chatId;
		await turn(t, me, chatId, { type: "start" });
		expect((fake.calls[0]!.system as Array<{ text: string }>)[0]!.text).not.toContain(original.slice(0, 80));
	});

	it("refuses an unknown fragment and a fragment that is too long", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await put(t, me, "/api/v1/me/prompts/teacher%3Anope", { text: "x" })).status).toBe(404);
		expect((await put(t, me, "/api/v1/me/prompts/shared%3A10-voice", { text: "x".repeat(12_001) })).status).toBe(400);
		expect((await t.request("/api/v1/me/prompts/nope", { method: "DELETE", headers: me.headers })).status).toBe(404);
	});

	it("keeps one learner's wording out of another's list", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		await put(t, a, "/api/v1/me/prompts/system", { text: "ONLY-A" });
		const view = await t.json<PromptsView>(await get(t, b, "/api/v1/me/prompts"));
		expect(view.segments.find((s) => s.key === "system")).toMatchObject({ override: null, enabled: false });
		expect(JSON.stringify(view)).not.toContain("ONLY-A");
	});
});

describe("side questions", () => {
	async function lessonWith(client: ReturnType<typeof scriptedClient>) {
		const t = await makeTestApp({ anthropic: client.client });
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		return { t, me, chatId };
	}
	const ask = (t: TestApp, me: { headers: Record<string, string> }, chatId: string, body: Record<string, unknown>) =>
		t.request(`/api/v1/chats/${chatId}/side-questions`, { method: "POST", headers: me.headers, json: body });

	it("answers on the side without touching the lesson", async () => {
		const fake = scriptedClient([], () => ({ content: [text("It means the slope at one point.")] }));
		const { t, me, chatId } = await lessonWith(fake);
		const before = await getChat(t, me, chatId);
		const res = await ask(t, me, chatId, { question: "What does slope mean here?", quote: "the derivative" });
		expect(res.status).toBe(200);
		const view = await t.json<SideQuestionView>(res);
		expect(view).toMatchObject({ question: "What does slope mean here?", quote: "the derivative", answer: "It means the slope at one point." });
		expect(await getChat(t, me, chatId)).toEqual(before);
		expect(fake.used).toBe(0);
		const sent = JSON.stringify(fake.judged[0]);
		expect(sent).toContain("the derivative");
		expect(sent).toContain("What does slope mean here?");
		expect(fake.judged[0]!.tools).toBeUndefined();
		const list = await t.json<SideQuestionView[]>(await get(t, me, `/api/v1/chats/${chatId}/side-questions`));
		expect(list.map((q) => q.id)).toEqual([view.id]);
	});

	it("gives the model the lesson so far as a quoted document, and applies the learner's voice wording", async () => {
		const fake = scriptedClient([say(text("A first line from the tutor."))], () => ({ content: [text("Fine.")] }));
		const { t, me, chatId } = await lessonWith(fake);
		await put(t, me, "/api/v1/me/prompts/shared%3A10-voice", { text: "SIDE-VOICE-CUSTOM" });
		await turn(t, me, chatId, { type: "start" });
		await ask(t, me, chatId, { question: "Why?" });
		const params = fake.judged[0]!;
		expect(JSON.stringify(params.messages)).toContain("A first line from the tutor.");
		expect(String(params.system)).toContain("SIDE-VOICE-CUSTOM");
		expect(params.model).toBe(t.env.TUTOR_MODEL);
	});

	it("is a 404 for another learner's lesson", async () => {
		const fake = scriptedClient([], () => ({ content: [text("x")] }));
		const { t, chatId } = await lessonWith(fake);
		const other = await t.signUp();
		expect((await ask(t, other, chatId, { question: "Hi?" })).status).toBe(404);
		expect((await get(t, other, `/api/v1/chats/${chatId}/side-questions`)).status).toBe(404);
		expect(fake.judged).toHaveLength(0);
		expect(await t.db.select().from(sideQuestions)).toHaveLength(0);
	});

	it("asks for a question, and keeps it short", async () => {
		const fake = scriptedClient([], () => ({ content: [text("x")] }));
		const { t, me, chatId } = await lessonWith(fake);
		expect((await ask(t, me, chatId, { question: "   " })).status).toBe(400);
		expect((await ask(t, me, chatId, { question: "x".repeat(1001) })).status).toBe(400);
	});

	it("is metered like tutoring, and refused calmly when the budget is used up", async () => {
		const fake = scriptedClient([], () => ({ content: [text("ok")], usage: { input_tokens: 10, output_tokens: 5 }, model: "claude-sonnet-5-5" }));
		const { t, me, chatId } = await lessonWith(fake);
		expect((await ask(t, me, chatId, { question: "One?" })).status).toBe(200);
		const [row] = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(row).toMatchObject({ work: "turn", chatId, ownKey: false });

		// 10 million output tokens of the tutor model is $100: far past the trial and its allowance.
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 10_000_000 }, ownKey: false, now: new Date("2026-03-10T12:00:00Z") });
		const calls = fake.judged.length;
		const res = await ask(t, me, chatId, { question: "Still there?" });
		expect(res.status).toBe(402);
		const body = await t.json<{ error: string; notice?: { title: string } }>(res);
		expect(body.notice).toBeTruthy();
		expect(JSON.stringify(body)).not.toMatch(/\$|token|claude/i);
		expect(fake.judged.length).toBe(calls);
	});

	it("rate-limits side questions", async () => {
		const fake = scriptedClient([], () => ({ content: [text("ok")] }));
		const { t, me, chatId } = await lessonWith(fake);
		let last = 200;
		for (let i = 0; i < 40; i++) last = (await ask(t, me, chatId, { question: `Q${i}?` })).status;
		expect(last).toBe(429);
	});

	it("says it is a sample when no AI key is set up, and still answers", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { chatId } = await startChat(t, me, { purpose: "free", topic: "Anything" });
		const res = await ask(t, me, chatId, { question: "Hello?" });
		expect(res.status).toBe(200);
		expect((await t.json<SideQuestionView>(res)).answer).toMatch(/sample/i);
	});

	it("goes when the lesson goes", async () => {
		const fake = scriptedClient([], () => ({ content: [text("ok")] }));
		const { t, me, chatId } = await lessonWith(fake);
		await ask(t, me, chatId, { question: "One?" });
		await t.request(`/api/v1/chats/${chatId}`, { method: "DELETE", headers: me.headers });
		expect(await t.db.select().from(sideQuestions)).toHaveLength(0);
	});
});
