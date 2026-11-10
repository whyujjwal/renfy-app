/** Hosting: plans in accounts, the entitlement file, Own key environment and the owner's plan control. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { openAccounts } from "../hosting/accounts.ts";
import { createGateway } from "../hosting/gateway.ts";
import { createSpawner } from "../hosting/spawner.ts";
import { appendLedger } from "../hosting/ledger.ts";

const STUB_DIR = path.resolve(import.meta.dirname, "fixtures", "stub-app");
const PASSWORD = "a long password";
const SETUP = "test-setup-code-1234";
let dataDir = "";
let gw: ReturnType<typeof createGateway>;
let base = "";

function client() {
	let cookie = "";
	return async (method: string, url: string, body?: unknown, form?: Record<string, string>) => {
		const headers: Record<string, string> = { origin: base };
		if (cookie) headers.cookie = cookie;
		let payload: string | undefined;
		if (form) {
			headers["content-type"] = "application/x-www-form-urlencoded";
			payload = new URLSearchParams(form).toString();
		} else if (body !== undefined) {
			headers["content-type"] = "application/json";
			payload = JSON.stringify(body);
		}
		const res = await fetch(base + url, { method, headers, body: payload, redirect: "manual" });
		for (const c of res.headers.getSetCookie()) {
			const [pair] = (c.split(";")[0] ?? "").split(/=(.*)/s);
			if (pair === "renfy_session") cookie = `renfy_session=${c.split(";")[0]!.split("=")[1] ?? ""}`;
		}
		const text = await res.text();
		return { status: res.status, body: text && text.startsWith("{") ? JSON.parse(text) : text };
	};
}
const owner = client();
const sam = client();
let samId = "";

before(async () => {
	dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-limits-"));
	gw = createGateway({
		dataDir, ownerEmail: "owner@renfy.test", signups: "invite", appDir: STUB_DIR, idleMinutes: 30,
		sharedEnv: { ANTHROPIC_API_KEY: "shared-ai", TAVILY_API_KEY: "shared-search" }, sourceUrl: "", setupCode: SETUP,
	});
	await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
	base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
});
after(async () => {
	await gw.close();
	fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("accounts and plans", () => {
	it("turns accounts from before plans into trial members, and the owner unlimited", () => {
		const file = path.join(dataDir, "old-accounts.json");
		const base = { passwordHash: "x", createdAt: "2026-01-01T00:00:00Z", epoch: 0 };
		fs.writeFileSync(file, JSON.stringify({ version: 1, invites: [], resets: [], users: [
			{ id: "o", email: "o@x.test", name: "O", role: "owner", ...base },
			{ id: "m", email: "m@x.test", name: "M", role: "member", ...base },
		] }));
		const now = new Date("2026-11-10T09:00:00Z");
		const a = openAccounts(file, { now: () => now });
		assert.equal(a.byId("o")!.plan, "unlimited");
		assert.equal(a.byId("m")!.plan, "trial");
		assert.equal(a.byId("m")!.planStartedAt, now.toISOString());
		assert.equal(openAccounts(file).byId("m")!.plan, "trial");
	});
	it("keeps the refill date between Steady and Daily and restarts it otherwise", () => {
		const file = path.join(dataDir, "plans-accounts.json");
		let now = new Date("2026-10-12T08:00:00Z");
		const a = openAccounts(file, { now: () => now });
		return a.createUser({ email: "p@x.test", name: "P", password: PASSWORD, role: "member" }).then((u) => {
			assert.equal(u.plan, "trial");
			now = new Date("2026-10-20T00:00:00Z");
			assert.equal(a.setPlan(u.id, "steady")!.planStartedAt, "2026-10-20T00:00:00.000Z");
			now = new Date("2026-11-02T00:00:00Z");
			assert.equal(a.setPlan(u.id, "daily")!.planStartedAt, "2026-10-20T00:00:00.000Z");
			assert.equal(a.setPlan(u.id, "own_key")!.planStartedAt, "2026-11-02T00:00:00.000Z");
		});
	});
});

describe("gateway limits", () => {
	it("signs the owner and a member up, and starts the member on a trial", async () => {
		assert.equal((await owner("POST", "/auth/join", undefined, { email: "owner@renfy.test", name: "Olive", password: PASSWORD, code: SETUP })).status, 303);
		const invite = await owner("POST", "/hosting-api/invites", {});
		assert.equal((await sam("POST", "/auth/join", undefined, { email: "sam@x.test", name: "Sam", password: PASSWORD, code: invite.body.code })).status, 303);
		const list = (await owner("GET", "/hosting-api/members")).body.members as Array<{ id: string; email: string; plan: string; budgetUsd: number | null; spentUsd: number }>;
		const m = list.find((x) => x.email === "sam@x.test")!;
		samId = m.id;
		assert.equal(m.plan, "trial");
		assert.equal(m.budgetUsd, 3);
		assert.equal(list.find((x) => x.email === "owner@renfy.test")!.plan, "unlimited");
	});
	it("writes the entitlement file and the shared keys for a Steady member, and shows the owner dollars", async () => {
		const set = await owner("PATCH", `/hosting-api/members/${samId}`, { plan: "steady" });
		assert.equal(set.status, 200);
		assert.equal(set.body.plan, "steady");
		assert.equal(set.body.budgetUsd, 10);
		const ent = JSON.parse(fs.readFileSync(path.join(dataDir, "users", samId, "entitlement.json"), "utf8"));
		assert.equal(ent.plan, "steady");
		assert.equal(ent.sharedKey, true);
		assert.equal(ent.ownerName, "Olive");
		assert.deepEqual(ent.allowedModels, { tutor: "anthropic:claude-sonnet-5-5", helper: "anthropic:claude-haiku-5-5" });
		appendLedger(path.join(dataDir, "users", samId, "usage.jsonl"), { id: "z", at: new Date().toISOString(), kind: "model", model: "m", usd: 1.234 });
		const m = (await owner("GET", "/hosting-api/members")).body.members.find((x: { id: string }) => x.id === samId);
		assert.equal(m.spentUsd, 1.23);
	});
	it("refuses a plan that does not exist, and members cannot change plans", async () => {
		assert.equal((await owner("PATCH", `/hosting-api/members/${samId}`, { plan: "gold" })).status, 400);
		assert.equal((await sam("PATCH", `/hosting-api/members/${samId}`, { plan: "daily" })).status, 403);
	});
	it("starts the process with the limits files, and drops only AI keys for Own key", async () => {
		const readEnv = async (id: string) => {
			const child = await (gw as unknown as { spawner: { ensure(id: string): Promise<{ port: number; secret: string }> } }).spawner.ensure(id);
			return (await (await fetch(`http://127.0.0.1:${child.port}/echo-env`, { headers: { "x-learnharness-desktop": child.secret } })).json()) as Record<string, string>;
		};
		const steady = await readEnv(samId);
		assert.equal(steady.ANTHROPIC_API_KEY, "shared-ai");
		assert.equal(steady.RENFY_ENTITLEMENT_FILE, path.join(dataDir, "users", samId, "entitlement.json"));
		assert.equal(steady.RENFY_USAGE_FILE, path.join(dataDir, "users", samId, "usage.jsonl"));
		await owner("PATCH", `/hosting-api/members/${samId}`, { plan: "own_key" });
		await (gw as unknown as { spawner: { stop(id: string): Promise<void> } }).spawner.stop(samId);
		const own = await readEnv(samId);
		assert.equal(own.ANTHROPIC_API_KEY, undefined);
		assert.equal(own.TAVILY_API_KEY, "shared-search");
	});
});

describe("spawner without limits", () => {
	it("gives a process no limit files when no entitlement is configured", async () => {
		const sp = createSpawner({ appDir: STUB_DIR, usersDir: path.join(dataDir, "plain"), sharedEnv: { ANTHROPIC_API_KEY: "k" }, idleMs: 1000, startTimeoutMs: 15000 });
		try {
			const child = await sp.ensure("u");
			const env = (await (await fetch(`http://127.0.0.1:${child.port}/echo-env`, { headers: { "x-learnharness-desktop": child.secret } })).json()) as Record<string, string>;
			assert.equal(env.RENFY_ENTITLEMENT_FILE, undefined);
			assert.equal(env.ANTHROPIC_API_KEY, "k");
		} finally {
			await sp.stopAll();
		}
	});
});
