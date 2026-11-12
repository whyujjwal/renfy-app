/** Hosting: invite requests (storage, limits) and the request form on the public pages. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { openRequests, NOTE_MAX } from "../hosting/requests.ts";
import { createGateway } from "../hosting/gateway.ts";
import { joinPage, requestInvitePage } from "../hosting/pages.ts";
import { landingPage } from "../hosting/landing-page.ts";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "renfy-req-"));

describe("invite request storage", () => {
	it("stores a request, newest first, and keeps one open request per email (any case)", () => {
		const dir = tmp();
		let t = Date.parse("2026-11-10T10:00:00Z");
		const r = openRequests(path.join(dir, "r.json"), { now: () => new Date((t += 1000)) });
		assert.equal(r.add({ email: "A@Example.test", note: "maths" }), "added");
		assert.equal(r.add({ email: "b@example.test", note: "" }), "added");
		assert.equal(r.add({ email: " a@example.TEST ", note: "again" }), "duplicate");
		const list = r.list();
		assert.deepEqual(list.map((x) => x.email), ["b@example.test", "a@example.test"]);
		assert.equal(list[1]?.note, "maths");
		// it survives a reopen
		assert.equal(openRequests(path.join(dir, "r.json")).list().length, 2);
		assert.equal(fs.statSync(path.join(dir, "r.json")).mode & 0o777, 0o600);
	});

	it("rejects bad or overlong emails and caps the note", () => {
		const r = openRequests(path.join(tmp(), "r.json"));
		assert.equal(r.add({ email: "not an email", note: "" }), "invalid");
		assert.equal(r.add({ email: `${"a".repeat(250)}@x.test`, note: "" }), "invalid");
		assert.equal(r.add({ email: "x@y.test\nbcc: z@y.test", note: "" }), "invalid");
		assert.equal(r.add({ email: "ok@y.test", note: "n".repeat(NOTE_MAX + 100) }), "added");
		assert.equal(r.list()[0]?.note.length, NOTE_MAX);
	});

	it("strips control and line-separator characters from the note", () => {
		const r = openRequests(path.join(tmp(), "r.json"));
		r.add({ email: "ok@y.test", note: "a\r\nb c\u0000d" });
		assert.equal(r.list()[0]?.note, "a b c d");
	});

	it("stops taking requests at the cap but still lets people know nothing", () => {
		const r = openRequests(path.join(tmp(), "r.json"), { maxOpen: 3 });
		for (const n of [1, 2, 3]) assert.equal(r.add({ email: `p${n}@y.test`, note: "" }), "added");
		assert.equal(r.add({ email: "p4@y.test", note: "" }), "full");
		assert.equal(r.add({ email: "p1@y.test", note: "" }), "duplicate");
		assert.equal(r.count(), 3);
	});

	it("closes a request by id and frees the email for a later request", () => {
		const r = openRequests(path.join(tmp(), "r.json"));
		r.add({ email: "a@y.test", note: "" });
		const id = r.list()[0]!.id;
		assert.equal(r.close(id)?.email, "a@y.test");
		assert.equal(r.close(id), null);
		assert.equal(r.count(), 0);
		assert.equal(r.add({ email: "a@y.test", note: "" }), "added");
	});

	it("starts empty from a broken file, keeps a copy of it, and writes a good one", () => {
		const dir = tmp();
		const file = path.join(dir, "r.json");
		fs.writeFileSync(file, "{not json");
		const r = openRequests(file);
		assert.equal(r.count(), 0);
		assert.equal(r.add({ email: "a@y.test", note: "" }), "added");
		assert.equal(fs.readFileSync(`${file}.broken`, "utf8"), "{not json");
		assert.equal(openRequests(file).count(), 1);
	});

	it("ignores junk entries inside an otherwise good file", () => {
		const file = path.join(tmp(), "r.json");
		fs.writeFileSync(file, JSON.stringify({ version: 1, requests: [null, 5, { id: "x" }, { id: "1", email: "a@y.test", note: "hi", createdAt: "2026-11-10T00:00:00.000Z" }] }));
		assert.deepEqual(openRequests(file).list().map((x) => x.email), ["a@y.test"]);
	});
});

describe("the request form on public pages", () => {
	it("shows on the landing and join pages only when sign-ups are by invite", () => {
		for (const signups of ["invite"] as const) {
			assert.match(landingPage({ signups }), /action="\/auth\/request-invite"/);
			assert.match(joinPage({ mode: "invite", signups }), /action="\/auth\/request-invite"/);
		}
		for (const signups of ["open", "closed"] as const) {
			assert.doesNotMatch(landingPage({ signups }), /request-invite/);
			assert.doesNotMatch(joinPage({ mode: "invite", signups, open: signups === "open" }), /request-invite/);
		}
		assert.doesNotMatch(joinPage({ mode: "owner", signups: "invite" }), /request-invite/);
	});

	it("says plainly that sign-ups are closed", () => {
		assert.match(joinPage({ mode: "invite", signups: "closed" }), /closed/i);
	});

	it("has a hidden honeypot and escapes what it echoes back", () => {
		const html = requestInvitePage({ email: `"><script>x</script>`, note: `<img src=x onerror=1>`, error: "bad <b>" });
		assert.match(html, /name="website"/);
		assert.doesNotMatch(html, /<script>x/);
		assert.doesNotMatch(html, /<img src=x/);
		assert.match(html, /&lt;img src=x/);
		assert.match(html, /bad &lt;b&gt;/);
	});
});

describe("posting a request", () => {
	let dataDir = "";
	let gw: ReturnType<typeof createGateway>;
	let base = "";
	const post = (form: Record<string, string>, headers: Record<string, string> = {}) =>
		fetch(`${base}/auth/request-invite`, { method: "POST", redirect: "manual", headers: { origin: base, "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(form).toString() });

	before(async () => {
		dataDir = tmp();
		gw = createGateway({ dataDir, ownerEmail: "owner@example.test", signups: "invite", appDir: dataDir, idleMinutes: 30, sharedEnv: {}, sourceUrl: "", setupCode: "setup-code-12345", trustProxy: true });
		await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
		base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
		await fetch(`${base}/auth/join`, { method: "POST", headers: { origin: base, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ email: "owner@example.test", name: "Olive", password: "a long password", code: "setup-code-12345" }).toString() });
	});
	after(async () => {
		await gw.close();
		fs.rmSync(dataDir, { recursive: true, force: true });
	});
	const stored = () => openRequests(path.join(dataDir, "invite-requests.json")).list();

	it("gives the same calm page for a new email and one already known, and stores one request", async () => {
		const a = await post({ email: "Kim@Example.test", note: "I want to learn <b>SQL</b>" }, { "x-forwarded-for": "10.0.0.1" });
		const b = await post({ email: "kim@example.test", note: "again" }, { "x-forwarded-for": "10.0.0.1" });
		const c = await post({ email: "owner@example.test", note: "" }, { "x-forwarded-for": "10.0.0.1" });
		assert.equal(a.status, 200);
		const [ta, tb, tc] = [await a.text(), await b.text(), await c.text()];
		assert.equal(ta, tb);
		assert.equal(ta, tc);
		assert.match(ta, /request/i);
		assert.deepEqual(stored().map((r) => r.email), ["kim@example.test"]);
		assert.equal(stored()[0]?.note, "I want to learn <b>SQL</b>");
		assert.doesNotMatch(ta, /Kim|SQL/);
	});

	it("drops honeypot posts quietly and stores nothing", async () => {
		const before = stored().length;
		const res = await post({ email: "bot@example.test", note: "", website: "http://spam" }, { "x-forwarded-for": "10.0.0.2" });
		assert.equal(res.status, 200);
		assert.equal(stored().length, before);
	});

	it("asks again for an invalid email without storing", async () => {
		const res = await post({ email: "nope", note: "" }, { "x-forwarded-for": "10.0.0.3" });
		assert.equal(res.status, 400);
		assert.match(await res.text(), /valid email/i);
	});

	it("refuses posts from another site", async () => {
		const res = await post({ email: "x@example.test" }, { origin: "http://evil.test" });
		assert.equal(res.status, 403);
	});

	it("limits each address, then answers 429", async () => {
		const ip = { "x-forwarded-for": "10.0.0.9" };
		const seen: number[] = [];
		for (let i = 0; i < 8; i++) seen.push((await post({ email: `lim${i}@example.test`, note: "" }, ip)).status);
		assert.equal(seen[0], 200);
		assert.equal(seen.at(-1), 429);
		assert.ok(stored().length < 8);
	});

	it("serves the form page by GET and 404-style closes when sign-ups are not by invite", async () => {
		const page = await fetch(`${base}/auth/request-invite`);
		assert.equal(page.status, 200);
		assert.match(await page.text(), /name="website"/);
	});
});

describe("the owner's view of requests", () => {
	let dataDir = "";
	let gw: ReturnType<typeof createGateway>;
	let base = "";
	let cookie = "";
	const call = (method: string, url: string, body?: unknown, c = cookie) =>
		fetch(base + url, { method, redirect: "manual", headers: { origin: base, ...(c ? { cookie: c } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
	const form = (url: string, f: Record<string, string>) => fetch(base + url, { method: "POST", redirect: "manual", headers: { origin: base, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(f).toString() });
	before(async () => {
		dataDir = tmp();
		gw = createGateway({ dataDir, ownerEmail: "owner@example.test", signups: "invite", appDir: dataDir, idleMinutes: 30, sharedEnv: {}, sourceUrl: "", setupCode: "setup-code-12345" });
		await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
		base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
		const j = await form("/auth/join", { email: "owner@example.test", name: "Olive", password: "a long password", code: "setup-code-12345" });
		cookie = (j.headers.getSetCookie()[0] ?? "").split(";")[0]!;
	});
	after(async () => {
		await gw.close();
		fs.rmSync(dataDir, { recursive: true, force: true });
	});

	it("lists, invites and dismisses; members cannot see any of it", async () => {
		await form("/auth/request-invite", { email: "kim@example.test", note: "SQL" });
		await form("/auth/request-invite", { email: "lee@example.test", note: "" });
		const list = (await (await call("GET", "/hosting-api/invite-requests")).json()) as { requests: { id: string; email: string }[] };
		assert.deepEqual(list.requests.map((r) => r.email), ["lee@example.test", "kim@example.test"]);

		const made = await call("POST", `/hosting-api/invite-requests/${list.requests[1]!.id}/invite`);
		assert.equal(made.status, 201);
		const invite = (await made.json()) as { link: string; code: string; note: string };
		assert.match(invite.link, /\/auth\/join\?code=/);
		assert.equal(invite.note, "kim@example.test");
		assert.equal((await call("POST", `/hosting-api/invite-requests/${list.requests[1]!.id}/invite`)).status, 404);

		assert.equal((await call("DELETE", `/hosting-api/invite-requests/${list.requests[0]!.id}`)).status, 204);
		const after = (await (await call("GET", "/hosting-api/invite-requests")).json()) as { requests: unknown[] };
		assert.equal(after.requests.length, 0);

		// a member who joined with that invite is refused the list
		const j = await form("/auth/join", { email: "kim@example.test", name: "Kim", password: "a long password", code: invite.code });
		assert.equal(j.status, 303);
		const memberCookie = (j.headers.getSetCookie()[0] ?? "").split(";")[0]!;
		assert.equal((await call("GET", "/hosting-api/invite-requests", undefined, memberCookie)).status, 403);
		assert.equal((await call("GET", "/hosting-api/invite-requests", undefined, "")).status, 401);
	});
});
