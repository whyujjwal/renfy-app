/** Hosted profile addresses ("handles"): validation, uniqueness, who may set what. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { RESERVED_HANDLES, checkHandle, openAccounts } from "../hosting/accounts.ts";
import { createGateway } from "../hosting/gateway.ts";

describe("checkHandle", () => {
	it("lowercases and trims", () => {
		assert.deepEqual(checkHandle("  Ujjwal-1 "), { ok: true, handle: "ujjwal-1" });
	});
	it("refuses bad shapes with the one length message", () => {
		const bad = ["ab", "x".repeat(31), "-abc", "abc-", "a_b", "a b", "../x", "/", ".", "a/b", "", "abıc", "a.b"];
		for (const raw of bad) assert.deepEqual(checkHandle(raw), { ok: false, error: "Use 3 to 30 letters, numbers or hyphens." }, raw);
		assert.equal(checkHandle("x".repeat(30)).ok, true);
		assert.equal(checkHandle("abc").ok, true);
	});
	it("refuses every reserved word, in any case, with the unavailable message", () => {
		for (const w of RESERVED_HANDLES.filter((x) => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(x))) {
			assert.deepEqual(checkHandle(w.toUpperCase()), { ok: false, error: "That address isn't available." }, w);
		}
		assert.ok(["api", "auth", "hosting-api", "healthz", "settings", "admin", "renfy", "tracks", "profile", "_next", "static", "www"].every((w) => RESERVED_HANDLES.includes(w)));
	});
});

describe("accounts handles", () => {
	let dir = "";
	const make = () => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-handles-"));
		return openAccounts(path.join(dir, "accounts.json"));
	};
	it("claims, finds, refuses a second claimant in any case, and frees the old name on change", async () => {
		const a = make();
		const ann = await a.createUser({ email: "ann@x.test", name: "Ann", password: "a long password", role: "member" });
		const bob = await a.createUser({ email: "bob@x.test", name: "Bob", password: "a long password", role: "member" });
		const r = a.setHandle(ann.id, "Ann-Reads");
		assert.equal(r.ok && r.user.handle, "ann-reads");
		assert.equal(a.userByHandle("ANN-READS")?.id, ann.id);
		assert.deepEqual(a.setHandle(bob.id, "ann-READS"), { ok: false, error: "That address isn't available." });
		assert.equal(a.setHandle(ann.id, "ann-reads").ok, true); // your own again is fine
		assert.equal(a.setHandle(ann.id, "ann-two").ok, true);
		assert.equal(a.userByHandle("ann-reads"), null);
		assert.equal(a.setHandle(bob.id, "ann-reads").ok, true);
		assert.deepEqual(a.setHandle(bob.id, "api"), { ok: false, error: "That address isn't available." });
		assert.deepEqual(a.setHandle(bob.id, "../x"), { ok: false, error: "Use 3 to 30 letters, numbers or hyphens." });
		assert.deepEqual(a.setHandle("nobody", "fine-name"), { ok: false, error: "That address isn't available." });
		// it survives a reopen
		const again = openAccounts(path.join(dir, "accounts.json"));
		assert.equal(again.userByHandle("ann-reads")?.id, bob.id);
		fs.rmSync(dir, { recursive: true, force: true });
	});
	it("setProfileBlocked sets and clears the flag", async () => {
		const a = make();
		const ann = await a.createUser({ email: "ann@x.test", name: "Ann", password: "a long password", role: "member" });
		assert.equal(a.setProfileBlocked(ann.id, true)?.profileBlocked, true);
		assert.equal(a.setProfileBlocked(ann.id, false)?.profileBlocked, undefined);
		assert.equal(a.setProfileBlocked("nobody", true), null);
		fs.rmSync(dir, { recursive: true, force: true });
	});
});

describe("gateway /hosting-api/profile", () => {
	let dataDir = "";
	let gw: ReturnType<typeof createGateway>;
	let base = "";
	const SETUP = "test-setup-code-1234";
	const PW = "a long password";
	const mk = () => {
		let cookie = "";
		return {
			async call(method: string, url: string, body?: unknown) {
				const headers: Record<string, string> = { origin: base };
				if (cookie) headers.cookie = cookie;
				if (body !== undefined) headers["content-type"] = "application/json";
				const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
				for (const c of res.headers.getSetCookie()) {
					const [pair] = c.split(";");
					const [n, v] = (pair ?? "").split("=");
					if (n === "renfy_session") cookie = v ? `renfy_session=${v}` : "";
				}
				const text = await res.text();
				return { status: res.status, body: text ? JSON.parse(text) : undefined };
			},
			async join(form: Record<string, string>) {
				const res = await fetch(`${base}/auth/join`, {
					method: "POST",
					headers: { origin: base, "content-type": "application/x-www-form-urlencoded" },
					body: new URLSearchParams(form).toString(),
					redirect: "manual",
				});
				const [pair] = (res.headers.getSetCookie()[0] ?? "").split(";");
				cookie = pair ?? "";
				return res.status;
			},
		};
	};
	const owner = mk();
	const sam = mk();
	const pat = mk();
	let samId = "";

	before(async () => {
		dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-handles-"));
		gw = createGateway({
			dataDir,
			ownerEmail: "owner@renfy.test",
			signups: "invite",
			appDir: path.resolve(import.meta.dirname, "fixtures", "stub-app"),
			idleMinutes: 30,
			sharedEnv: {},
			sourceUrl: "https://example.test/src",
			setupCode: SETUP,
		});
		await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
		base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
		assert.equal(await owner.join({ email: "owner@renfy.test", name: "Olive", password: PW, code: SETUP }), 303);
		for (const [c, email] of [[sam, "sam@x.test"], [pat, "pat@x.test"]] as const) {
			const inv = await owner.call("POST", "/hosting-api/invites", {});
			assert.equal(await c.join({ code: inv.body.code, email, name: email, password: PW }), 303);
		}
		samId = (await sam.call("GET", "/hosting-api/me")).body.id;
	});
	after(async () => {
		await gw.close();
		fs.rmSync(dataDir, { recursive: true, force: true });
	});

	it("needs sign-in", async () => {
		const res = await fetch(`${base}/hosting-api/profile`);
		assert.equal(res.status, 401);
	});
	it("starts empty, claims a name lowercased, and reads it back", async () => {
		assert.deepEqual((await sam.call("GET", "/hosting-api/profile")).body, { handle: null, blocked: false });
		const put = await sam.call("PUT", "/hosting-api/profile", { handle: "Sam-Learns" });
		assert.equal(put.status, 200);
		assert.deepEqual(put.body, { handle: "sam-learns", blocked: false });
		assert.deepEqual((await sam.call("GET", "/hosting-api/profile")).body, { handle: "sam-learns", blocked: false });
	});
	it("refuses another person's name, reserved words and path-like names with 400 and an error", async () => {
		const taken = await pat.call("PUT", "/hosting-api/profile", { handle: "SAM-learns" });
		assert.equal(taken.status, 400);
		assert.equal(taken.body.error, "That address isn't available.");
		for (const h of ["api", "Admin", "hosting-api", "_next"]) assert.equal((await pat.call("PUT", "/hosting-api/profile", { handle: h })).status, 400, h);
		for (const h of ["../x", "/", ".", "a/b", "ab", 12, null, ["abc"]]) {
			const r = await pat.call("PUT", "/hosting-api/profile", { handle: h });
			assert.equal(r.status, 400, String(h));
			assert.ok(r.body.error);
		}
		assert.equal((await pat.call("GET", "/hosting-api/profile")).body.handle, null);
	});
	it("changing a name frees the old one at once", async () => {
		assert.equal((await sam.call("PUT", "/hosting-api/profile", { handle: "sam-two" })).status, 200);
		assert.equal((await pat.call("PUT", "/hosting-api/profile", { handle: "sam-learns" })).body.handle, "sam-learns");
	});
	it("ignores a member's profileBlocked, and a member cannot reach the owner's route", async () => {
		const put = await sam.call("PUT", "/hosting-api/profile", { handle: "sam-two", profileBlocked: true });
		assert.equal(put.status, 200);
		assert.equal(put.body.blocked, false);
		assert.equal((await sam.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: true })).status, 403);
		assert.equal((await sam.call("GET", "/hosting-api/profile")).body.blocked, false);
	});
	it("lets the owner switch a member's profile off and on, and shows it in the member list", async () => {
		const off = await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: true });
		assert.equal(off.status, 200);
		assert.equal(off.body.profileBlocked, true);
		assert.equal(off.body.handle, "sam-two");
		assert.deepEqual((await sam.call("GET", "/hosting-api/profile")).body, { handle: "sam-two", blocked: true });
		// still can rename while blocked, but the flag stays
		assert.equal((await sam.call("PUT", "/hosting-api/profile", { handle: "sam-three" })).body.blocked, true);
		assert.equal((await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: "yes" })).status, 400);
		const list = await owner.call("GET", "/hosting-api/members");
		assert.equal(list.body.members.find((m: { id: string }) => m.id === samId).profileBlocked, true);
		const on = await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: false });
		assert.equal(on.body.profileBlocked, false);
		assert.equal((await sam.call("GET", "/hosting-api/profile")).body.blocked, false);
	});
	it("leaves plan and disabled changes working", async () => {
		assert.equal((await owner.call("PATCH", `/hosting-api/members/${samId}`, { plan: "steady" })).body.plan, "steady");
		assert.equal((await owner.call("PATCH", `/hosting-api/members/${samId}`, { disabled: true })).body.disabled, true);
		assert.equal((await owner.call("PATCH", `/hosting-api/members/${samId}`, { disabled: false })).body.disabled, false);
	});
	it("applies every field in one PATCH", async () => {
		const both = await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: true, disabled: true, plan: "daily" });
		assert.equal(both.status, 200);
		assert.equal(both.body.profileBlocked, true);
		assert.equal(both.body.disabled, true);
		assert.equal(both.body.plan, "daily");
		const bad = await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: false, plan: "gold" });
		assert.equal(bad.status, 400);
		const back = await owner.call("PATCH", `/hosting-api/members/${samId}`, { profileBlocked: false, disabled: false });
		assert.equal(back.body.profileBlocked, false);
		assert.equal(back.body.disabled, false);
	});
	it("allows ten address changes an hour and then answers 429", async () => {
		for (let i = 0; i < 10; i++) assert.equal((await owner.call("PUT", "/hosting-api/profile", { handle: `olive-${i}` })).status, 200, String(i));
		const over = await owner.call("PUT", "/hosting-api/profile", { handle: "olive-last" });
		assert.equal(over.status, 429);
		assert.ok(over.body.error);
	});
});
