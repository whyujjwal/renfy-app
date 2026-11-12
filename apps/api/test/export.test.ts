import { beforeAll, describe, expect, it } from "vitest";
import { dictationKeys, learnerFiles, promptOverrides, workspacePrefs } from "@renfy/db";
import { main } from "../scripts/seed-demo.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const NOW = new Date("2026-03-10T12:00:00Z");
const FAKE_KEY = "sk-demo-not-a-real-key-0000";

/**
 * "Download my data" gives the learner everything Renfy keeps for them, including what the restored
 * features added: cards, the knowledge graph, side questions, background work, files, settings and
 * their own-AI setup. Secrets never leave: no keys, no key ciphertext, no device tokens.
 */
describe("the learner's data export", () => {
	let t: TestApp;
	let me: SignedUp;
	let other: SignedUp;
	let body: Record<string, any>;
	let text: string;

	beforeAll(async () => {
		t = await makeTestApp({ now: NOW });
		me = await t.signUp(undefined, "Maya Okafor");
		other = await t.signUp(undefined, "Someone Else");
		await main(t.db, { email: me.email, now: t.deps.now!(), env: t.env, log: () => undefined, nodeEnv: "development", ownAi: true });
		await t.db.insert(learnerFiles).values({ id: "file-1", userId: me.userId, name: "notes.png", mime: "image/png", kind: "image", size: 9, width: 3, height: 3, bytes: Buffer.from("PNG-BYTES") });
		await t.db.insert(learnerFiles).values({ id: "file-other", userId: other.userId, name: "theirs.png", mime: "image/png", kind: "image", size: 5, width: 1, height: 1, bytes: Buffer.from("OTHER") });
		await t.db.insert(workspacePrefs).values({ userId: me.userId, keymap: { find: "alt+f" }, appearance: { readingSize: 18 }, dictationLanguage: "en" });
		await t.db.insert(promptOverrides).values({ userId: me.userId, segment: "shared:10-voice", body: "Be brief with me.", enabled: true });
		await t.db.insert(dictationKeys).values({ userId: me.userId, ciphertext: "DICTATION-CIPHER", iv: "iv", tag: "tag", last4: "9876" });
		const res = await t.request("/api/v1/me/export", { headers: me.headers });
		expect(res.status).toBe(200);
		text = await res.text();
		body = JSON.parse(text);
	}, 120_000);

	it("includes cards, side questions and background work", () => {
		expect(body.flashcards.length).toBe(15);
		expect(body.flashcards[0]).toMatchObject({ front: expect.any(String), back: expect.any(String) });
		expect(body.sideQuestions.length).toBe(2);
		expect(body.sideQuestions[0]).toMatchObject({ question: expect.any(String), answer: expect.any(String) });
		expect(body.backgroundWork.length).toBeGreaterThanOrEqual(3);
		expect(body.backgroundWork[0]).toMatchObject({ kind: expect.any(String), title: expect.any(String) });
	});

	it("includes the knowledge graph: ideas, arguments and where they came from", () => {
		expect(body.graph.ideas.length).toBe(39);
		expect(body.graph.ideas[0]).toMatchObject({ name: expect.any(String), statement: expect.any(String) });
		expect(body.graph.arguments.length).toBe(14);
		// The two sets of imported notes. Ideas from sessions point at the sessions, which are already in the export.
		expect(body.graph.sources.length).toBe(2);
	});

	it("lists the learner's files by name and size, without their contents", () => {
		expect(body.files).toEqual([expect.objectContaining({ id: "file-1", name: "notes.png", mime: "image/png", size: 9 })]);
		expect(body.files[0]).not.toHaveProperty("bytes");
		expect(text).not.toContain(Buffer.from("PNG-BYTES").toString("base64"));
	});

	it("includes saved preferences and the learner's own tutor wording", () => {
		expect(body.preferences).toMatchObject({ keymap: { find: "alt+f" }, appearance: { readingSize: 18 }, dictationLanguage: "en" });
		expect(body.tutorWording).toEqual([expect.objectContaining({ segment: "shared:10-voice", body: "Be brief with me.", enabled: true })]);
	});

	it("describes the own-AI setup without any key, ciphertext or device token", () => {
		expect(body.ownAi.connections.some((c: { provider: string; keyEndsIn: string }) => c.provider === "openai" && c.keyEndsIn === "0000")).toBe(true);
		expect(body.ownAi.computers).toEqual([expect.objectContaining({ name: "MacBook Pro" })]);
		expect(body.ownAi.dictationKey).toEqual({ keyEndsIn: "9876" });
		expect(text).not.toContain(FAKE_KEY);
		expect(text).not.toContain("DICTATION-CIPHER");
		expect(text).not.toMatch(/ciphertext|tokenHash|token_hash|"iv"|"tag"/);
	});

	it("is only ever the signed-in learner's own data", () => {
		expect(text).not.toContain("theirs.png");
		expect(text).not.toContain(other.userId);
	});
});
