/** Hosting gateway: sign-in, invites, members and proxying, over real HTTP with the stub app as each person's Renfy. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { createGateway } from "../hosting/gateway.ts";

const STUB_DIR = path.resolve(import.meta.dirname, "fixtures", "stub-app");
const OWNER = "owner@renfy.test";
const PASSWORD = "a long password";

let dataDir = "";
let gw: ReturnType<typeof createGateway>;
let base = "";

class Client {
	cookie = "";
	async req(method: string, url: string, opts: { body?: unknown; form?: Record<string, string>; headers?: Record<string, string>; origin?: string | null } = {}) {
		const headers: Record<string, string> = { ...opts.headers };
		if (this.cookie) headers.cookie = this.cookie;
		if (opts.origin !== null) headers.origin = opts.origin ?? base;
		let body: string | undefined;
		if (opts.form) {
			headers["content-type"] = "application/x-www-form-urlencoded";
			body = new URLSearchParams(opts.form).toString();
		} else if (opts.body !== undefined) {
			headers["content-type"] = "application/json";
			body = JSON.stringify(opts.body);
		}
		const res = await fetch(base + url, { method, headers, body, redirect: "manual" });
		for (const c of res.headers.getSetCookie()) {
			const [pair] = c.split(";");
			const [name, value] = (pair ?? "").split("=");
			if (name === "renfy_session") this.cookie = value ? `renfy_session=${value}` : "";
		}
		return res;
	}
	json = async (method: string, url: string, body?: unknown) => {
		const res = await this.req(method, url, { body });
		const text = await res.text();
		return { status: res.status, body: text ? JSON.parse(text) : undefined, headers: res.headers };
	};
}

before(async () => {
	dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-"));
	gw = createGateway({
		dataDir,
		ownerEmail: OWNER,
		signups: "invite",
		appDir: STUB_DIR,
		idleMinutes: 30,
		sharedEnv: {},
		sourceUrl: "https://example.test/src",
	});
	await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
	base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
});
after(async () => {
	await gw.close();
	fs.rmSync(dataDir, { recursive: true, force: true });
});

const owner = new Client();
const sam = new Client();
let samId = "";
let inviteCode = "";

describe("gateway", () => {
	it("answers /healthz without signing in, and serves the sign-in page", async () => {
		const h = await fetch(`${base}/healthz`);
		assert.equal(h.status, 200);
		const page = await fetch(`${base}/auth/sign-in`);
		assert.equal(page.status, 200);
		assert.match(page.headers.get("content-type") ?? "", /text\/html/);
		assert.match(await page.text(), /Sign in/);
	});

	it("sends signed-out pages to sign-in and signed-out API calls to 401", async () => {
		const page = await fetch(`${base}/lessons?x=1`, { redirect: "manual" });
		assert.equal(page.status, 302);
		assert.equal(page.headers.get("location"), `/auth/sign-in?next=${encodeURIComponent("/lessons?x=1")}`);
		const api = await fetch(`${base}/api/chats`);
		assert.equal(api.status, 401);
		assert.ok(((await api.json()) as { error: string }).error);
		assert.equal((await fetch(`${base}/hosting-api/me`)).status, 401);
	});

	it("lets the owner join without a code, and refuses a stranger without one", async () => {
		const stranger = await new Client().req("POST", "/auth/join", { form: { email: "stranger@x.test", name: "S", password: PASSWORD } });
		assert.equal(stranger.status, 403);
		const wrongEmail = await new Client().req("POST", "/auth/join", { form: { email: "other@x.test", name: "O", password: PASSWORD, code: "nope" } });
		assert.equal(wrongEmail.status, 403);
		const res = await owner.req("POST", "/auth/join", { form: { email: OWNER.toUpperCase(), name: "Olive", password: PASSWORD } });
		assert.equal(res.status, 303);
		assert.equal(res.headers.get("location"), "/");
		const set = res.headers.getSetCookie().join("\n");
		assert.match(set, /HttpOnly/);
		assert.match(set, /SameSite=Lax/);
		const me = await owner.json("GET", "/hosting-api/me");
		assert.equal(me.status, 200);
		assert.equal(me.body.email, OWNER);
		assert.equal(me.body.role, "owner");
		assert.equal(me.body.name, "Olive");
		assert.equal(me.body.passwordHash, undefined);
		// the owner spot is now taken
		const again = await new Client().req("POST", "/auth/join", { form: { email: OWNER, name: "Twin", password: PASSWORD } });
		assert.equal(again.status, 403);
	});

	it("lets the owner create, list and revoke invites; members cannot", async () => {
		const created = await owner.json("POST", "/hosting-api/invites", { note: "for Sam" });
		assert.equal(created.status, 201);
		inviteCode = created.body.code;
		assert.equal(created.body.link, `${base}/auth/join?code=${inviteCode}`);
		assert.equal(created.body.note, "for Sam");
		assert.ok(created.body.createdAt && created.body.expiresAt);
		const extra = await owner.json("POST", "/hosting-api/invites", {});
		assert.equal((await owner.json("DELETE", `/hosting-api/invites/${extra.body.code}`)).status, 204);
		assert.equal((await owner.json("DELETE", `/hosting-api/invites/${extra.body.code}`)).status, 404);
		const list = await owner.json("GET", "/hosting-api/invites");
		assert.equal(list.body.invites.length, 1);
		assert.equal(list.body.invites[0].code, inviteCode);
	});

	it("lets a member join with the invite, once, and the code then reads as used", async () => {
		const page = await fetch(`${base}/auth/join?code=${inviteCode}`);
		assert.equal(page.status, 200);
		const res = await sam.req("POST", "/auth/join", { form: { code: inviteCode, email: "sam@x.test", name: "Sam", password: PASSWORD } });
		assert.equal(res.status, 303);
		const me = await sam.json("GET", "/hosting-api/me");
		assert.equal(me.body.role, "member");
		samId = me.body.id;
		const second = await new Client().req("POST", "/auth/join", { form: { code: inviteCode, email: "sam2@x.test", name: "Sam2", password: PASSWORD } });
		assert.equal(second.status, 403);
		const list = await owner.json("GET", "/hosting-api/invites");
		assert.equal(list.body.invites[0].usedByEmail, "sam@x.test");
		assert.ok(list.body.invites[0].usedAt);
		assert.equal((await sam.json("GET", "/hosting-api/invites")).status, 403);
		assert.deepEqual((await sam.json("GET", "/hosting-api/members")).body, { error: "Only the owner can do that." });
	});

	it("sends the owner's and the member's requests to different processes", async () => {
		const o = await (await owner.req("GET", "/echo-env", { headers: { accept: "application/json" } })).json();
		const s = await (await sam.req("GET", "/echo-env", { headers: { accept: "application/json" } })).json();
		assert.notEqual(o.LH_DATA_DIR, s.LH_DATA_DIR);
		assert.match(s.LH_DATA_DIR, new RegExp(`${samId}/data$`));
		assert.equal(s.RENFY_HOSTED, "1");
		const members = await owner.json("GET", "/hosting-api/members");
		assert.equal(members.body.members.length, 2);
		assert.equal(members.body.members.find((m: { id: string }) => m.id === samId).status, "running");
	});

	it("does not pass the session cookie or a forged secret header to the person's process", async () => {
		const res = await owner.req("GET", "/echo", { headers: { "x-learnharness-desktop": "forged", accept: "application/json" } });
		const seen = await res.json();
		assert.notEqual(seen.headers["x-learnharness-desktop"], "forged");
		assert.match(seen.headers["x-learnharness-desktop"], /^[0-9a-f]{64}$/);
		assert.equal(seen.headers.cookie, undefined);
		assert.equal(seen.headers["x-forwarded-proto"], "http");
	});

	it("sends POST bodies to the person's process", async () => {
		const res = await owner.req("POST", "/api/echo", { body: { hello: "there" } });
		assert.equal((await res.json()).body, JSON.stringify({ hello: "there" }));
	});

	it("streams server-sent events through the gateway", async () => {
		const res = await owner.req("GET", "/sse");
		const reader = res.body!.getReader();
		const t0 = Date.now();
		await reader.read();
		const first = Date.now() - t0;
		let n = 0;
		for (;;) {
			const { done } = await reader.read();
			if (done) break;
			n++;
		}
		assert.ok(n >= 1);
		assert.ok(Date.now() - t0 - first > 300);
	});

	it("redirects a forged or garbled cookie to sign-in", async () => {
		for (const cookie of ["renfy_session=garbage", `renfy_session=${(owner.cookie.split("=")[1] ?? "").slice(0, -3)}abc`]) {
			const res = await fetch(`${base}/`, { headers: { cookie }, redirect: "manual" });
			assert.equal(res.status, 302);
		}
	});

	it("refuses a POST whose Origin is another site, and PATCH/DELETE too", async () => {
		const bad = await owner.req("POST", "/hosting-api/invites", { body: {}, origin: "https://evil.example" });
		assert.equal(bad.status, 403);
		const proxied = await owner.req("POST", "/api/echo", { body: {}, origin: "https://evil.example" });
		assert.equal(proxied.status, 403);
		assert.equal((await owner.req("PATCH", "/hosting-api/me", { body: { name: "X" }, origin: "https://evil.example" })).status, 403);
		assert.equal((await owner.req("POST", "/auth/sign-out", { form: {}, origin: "https://evil.example" })).status, 403);
		assert.equal((await owner.json("GET", "/hosting-api/me")).status, 200);
	});

	it("changes the name, and refuses an empty or very long one", async () => {
		assert.equal((await sam.json("PATCH", "/hosting-api/me", { name: "Samuel" })).body.name, "Samuel");
		assert.equal((await sam.json("PATCH", "/hosting-api/me", { name: "   " })).status, 400);
		assert.equal((await sam.json("PATCH", "/hosting-api/me", { name: "x".repeat(81) })).status, 400);
	});

	it("changes the password, signs out other devices and keeps this one", async () => {
		const other = new Client();
		await other.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: PASSWORD } });
		assert.equal((await other.json("GET", "/hosting-api/me")).status, 200);
		const wrong = await sam.json("POST", "/hosting-api/password", { current: "not it at all", next: "brand new password" });
		assert.equal(wrong.status, 400);
		assert.equal(wrong.body.error, "That's not your current password.");
		const short = await sam.json("POST", "/hosting-api/password", { current: PASSWORD, next: "short" });
		assert.equal(short.body.error, "Use at least 10 characters.");
		const ok = await sam.json("POST", "/hosting-api/password", { current: PASSWORD, next: "brand new password" });
		assert.equal(ok.status, 204);
		assert.equal((await sam.json("GET", "/hosting-api/me")).status, 200);
		assert.equal((await other.json("GET", "/hosting-api/me")).status, 401);
		const back = new Client();
		assert.equal((await back.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } })).status, 303);
	});

	it("signs out everywhere and clears the cookie", async () => {
		const a = new Client();
		const b = new Client();
		await a.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } });
		await b.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } });
		const res = await a.json("POST", "/hosting-api/sign-out-everywhere");
		assert.equal(res.status, 204);
		assert.match(res.headers.getSetCookie().join("\n"), /renfy_session=;/);
		assert.equal((await b.json("GET", "/hosting-api/me")).status, 401);
	});

	it("signs out with a form post", async () => {
		const c = new Client();
		await c.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } });
		const res = await c.req("POST", "/auth/sign-out", { form: {} });
		assert.equal(res.status, 303);
		assert.equal(res.headers.get("location"), "/auth/sign-in");
		assert.equal((await c.json("GET", "/hosting-api/me")).status, 401);
	});

	it("follows a safe next address after sign-in and ignores an outside one", async () => {
		const ok = await new Client().req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password", next: "/lessons?a=1" } });
		assert.equal(ok.headers.get("location"), "/lessons?a=1");
		const evil = await new Client().req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password", next: "//evil.example" } });
		assert.equal(evil.headers.get("location"), "/");
	});

	it("keeps the owner from disabling or removing themselves", async () => {
		const me = (await owner.json("GET", "/hosting-api/me")).body;
		assert.equal((await owner.json("PATCH", `/hosting-api/members/${me.id}`, { disabled: true })).status, 400);
		assert.equal((await owner.json("DELETE", `/hosting-api/members/${me.id}`)).status, 400);
		assert.equal((await owner.json("PATCH", `/hosting-api/members/nope`, { disabled: true })).status, 404);
	});

	it("signs a disabled member out and stops their process", async () => {
		const d = new Client();
		await d.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } });
		await d.req("GET", "/echo-env", { headers: { accept: "application/json" } });
		assert.equal((await d.json("GET", "/hosting-api/me")).status, 200);
		const res = await owner.json("PATCH", `/hosting-api/members/${samId}`, { disabled: true });
		assert.equal(res.status, 200);
		assert.equal(res.body.disabled, true);
		assert.equal((await d.json("GET", "/hosting-api/me")).status, 401);
		const members = await owner.json("GET", "/hosting-api/members");
		assert.equal(members.body.members.find((m: { id: string }) => m.id === samId).status, "stopped");
		const attempt = await new Client().req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "brand new password" } });
		assert.equal(attempt.status, 401);
		await owner.json("PATCH", `/hosting-api/members/${samId}`, { disabled: false });
	});

	it("gives the reset link once, and it sets a new password once", async () => {
		const link = (await owner.json("POST", `/hosting-api/members/${samId}/reset`)).body.link as string;
		assert.match(link, new RegExp(`^${base}/auth/reset\\?token=`));
		const token = new URL(link).searchParams.get("token")!;
		assert.equal((await fetch(link)).status, 200);
		const short = await new Client().req("POST", "/auth/reset", { form: { token, password: "short" } });
		assert.equal(short.status, 400);
		const done = await new Client().req("POST", "/auth/reset", { form: { token, password: "the reset password" } });
		assert.equal(done.status, 303);
		assert.match(done.headers.get("location") ?? "", /^\/auth\/sign-in/);
		const reuse = await new Client().req("POST", "/auth/reset", { form: { token, password: "another password 1" } });
		assert.equal(reuse.status, 400);
		assert.equal((await fetch(link)).status, 400);
		assert.equal((await new Client().req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "the reset password" } })).status, 303);
	});

	it("removes a member, their process and their folder", async () => {
		const c = new Client();
		await c.req("POST", "/auth/sign-in", { form: { email: "sam@x.test", password: "the reset password" } });
		await c.req("GET", "/echo-env", { headers: { accept: "application/json" } });
		const folder = path.join(dataDir, "users", samId);
		assert.ok(fs.existsSync(folder));
		assert.equal((await owner.json("DELETE", `/hosting-api/members/${samId}`)).status, 204);
		assert.equal(fs.existsSync(folder), false);
		assert.equal((await c.json("GET", "/hosting-api/me")).status, 401);
		assert.equal((await owner.json("GET", "/hosting-api/members")).body.members.length, 1);
	});

	it("shows the waking page to a page request while the process starts", async () => {
		const o = await owner.json("GET", "/hosting-api/me");
		await fetch(`${base}/healthz`);
		await gw.spawner.stop(o.body.id);
		const res = await owner.req("GET", "/", { headers: { accept: "text/html" } });
		assert.equal(res.status, 200);
		const html = await res.text();
		assert.match(html, /http-equiv="refresh" content="1.5"/);
		for (let i = 0; i < 100 && gw.spawner.status(o.body.id) !== "running"; i++) await new Promise((r) => setTimeout(r, 50));
		const next = await owner.req("GET", "/echo-env", { headers: { accept: "text/html" } });
		assert.equal(next.status, 200);
		assert.match(await next.text(), /LH_DATA_DIR/);
	});

	it("answers WebSocket upgrades with 501", async () => {
		const { default: http } = await import("node:http");
		const status = await new Promise<number>((resolve, reject) => {
			const url = new URL(base);
			const req = http.request({ host: url.hostname, port: url.port, headers: { connection: "Upgrade", upgrade: "websocket" } });
			req.on("upgrade", (res) => resolve(res.statusCode ?? 0));
			req.on("response", (res) => resolve(res.statusCode ?? 0));
			req.on("error", reject);
			req.end();
		});
		assert.equal(status, 501);
	});

	it("limits sign-in tries: the 11th wrong password gets 429", async () => {
		const c = new Client();
		for (let i = 0; i < 10; i++) {
			const r = await c.req("POST", "/auth/sign-in", { form: { email: OWNER, password: `wrong password ${i}` } });
			assert.equal(r.status, 401, `try ${i + 1}`);
		}
		const blocked = await c.req("POST", "/auth/sign-in", { form: { email: OWNER, password: PASSWORD } });
		assert.equal(blocked.status, 429);
		assert.match(await blocked.text(), /Too many tries\. Wait 15 minutes\./);
	});
});

describe("gateway start-up", () => {
	it("refuses to start without an owner email, in plain words", async () => {
		const { main } = await import("../hosting/gateway.ts");
		await assert.rejects(main({ RENFY_DATA: dataDir }), /RENFY_OWNER_EMAIL/);
	});
});
