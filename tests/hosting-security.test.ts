/** Hosting gateway: limits on joining and resetting, and headers on every answer. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { createGateway } from "../hosting/gateway.ts";

let dataDir = "";
let gw: ReturnType<typeof createGateway>;
let base = "";
const form = (url: string, f: Record<string, string>, ip: string) =>
	fetch(base + url, { method: "POST", redirect: "manual", headers: { origin: base, "x-forwarded-for": ip, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(f).toString() });

before(async () => {
	dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-sec-"));
	gw = createGateway({ dataDir, ownerEmail: "owner@example.test", signups: "invite", appDir: dataDir, idleMinutes: 30, sharedEnv: {}, sourceUrl: "", setupCode: "setup-code-12345", trustProxy: true });
	await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
	base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
	await form("/auth/join", { email: "owner@example.test", name: "Olive", password: "a long password", code: "setup-code-12345" }, "10.1.1.1");
});
after(async () => {
	await gw.close();
	fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("gateway limits", () => {
	it("slows down someone guessing invite codes on the join page", async () => {
		const seen: number[] = [];
		for (let i = 0; i < 25; i++) seen.push((await form("/auth/join", { email: `g${i}@example.test`, name: "G", password: "a long password", code: `guess-${i}` }, "10.2.2.2")).status);
		assert.equal(seen[0], 403);
		assert.equal(seen.at(-1), 429);
	});

	it("slows down someone guessing reset tokens", async () => {
		const seen: number[] = [];
		for (let i = 0; i < 25; i++) seen.push((await form("/auth/reset", { token: `nope-${i}`, password: "a long password" }, "10.3.3.3")).status);
		assert.equal(seen[0], 400);
		assert.equal(seen.at(-1), 429);
		// another address is not affected
		assert.equal((await form("/auth/reset", { token: "nope", password: "a long password" }, "10.3.3.4")).status, 400);
	});
});

describe("gateway headers", () => {
	it("marks JSON answers nosniff", async () => {
		const res = await fetch(`${base}/healthz`);
		assert.equal(res.headers.get("x-content-type-options"), "nosniff");
		const denied = await fetch(`${base}/hosting-api/me`);
		assert.equal(denied.headers.get("x-content-type-options"), "nosniff");
	});

	it("never answers with a server path, even for a malformed request body", async () => {
		const res = await fetch(`${base}/auth/sign-in`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: "{bad" });
		const text = await res.text();
		assert.equal(res.status, 400);
		assert.doesNotMatch(text, new RegExp(dataDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
	});
});
