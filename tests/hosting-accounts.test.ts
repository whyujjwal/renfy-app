/** Hosting gateway: passwords, accounts, invites and reset links, on temp folders. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { openAccounts } from "../hosting/accounts.ts";
import { hashPassword, passwordProblem, verifyPasswordHash } from "../hosting/passwords.ts";

let dir = "";
let file = "";
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-accounts-"));
	file = path.join(dir, "accounts.json");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("passwords", () => {
	it("hashes and verifies", async () => {
		const h = await hashPassword("correct horse battery");
		assert.match(h, /^scrypt\$16384\$8\$1\$[^$]+\$[^$]+$/);
		assert.equal(await verifyPasswordHash("correct horse battery", h), true);
		assert.equal(await verifyPasswordHash("wrong horse battery", h), false);
		assert.equal(await verifyPasswordHash("anything", "garbage"), false);
	});
	it("uses a fresh salt each time", async () => {
		assert.notEqual(await hashPassword("same password 1"), await hashPassword("same password 1"));
	});
	it("asks for at least 10 characters", () => {
		assert.equal(passwordProblem("short"), "Use at least 10 characters.");
		assert.equal(passwordProblem("0123456789"), null);
	});
});

describe("accounts", () => {
	it("creates and finds users, refusing a duplicate email in any case", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "Ann@Example.com", name: "Ann", password: "a long password", role: "owner" });
		assert.equal(u.email, "ann@example.com");
		assert.equal(u.epoch, 0);
		assert.equal(a.byEmail("ANN@example.com")?.id, u.id);
		assert.equal(a.byId(u.id)?.name, "Ann");
		await assert.rejects(a.createUser({ email: "ann@EXAMPLE.com", name: "x", password: "another long one", role: "member" }), /already/i);
		assert.equal(a.list().length, 1);
	});

	it("persists to the file with owner-only permissions", async () => {
		const a = openAccounts(file);
		await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "owner" });
		const b = openAccounts(file);
		assert.equal(b.list().length, 1);
		assert.equal(fs.statSync(file).mode & 0o777, 0o600);
		assert.doesNotMatch(fs.readFileSync(file, "utf8"), /a long password/);
	});

	it("authenticates, and refuses a wrong password, an unknown email and a disabled user", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "member" });
		assert.equal((await a.authenticate("A@B.co", "a long password"))?.id, u.id);
		assert.equal(await a.authenticate("a@b.co", "nope nope nope"), null);
		assert.equal(await a.authenticate("who@b.co", "a long password"), null);
		a.setDisabled(u.id, true);
		assert.equal(await a.authenticate("a@b.co", "a long password"), null);
		a.setDisabled(u.id, false);
		assert.ok(await a.authenticate("a@b.co", "a long password"));
	});

	it("changes name and password, bumps the epoch, touches and removes", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "member" });
		assert.equal(a.setName(u.id, "Alex")?.name, "Alex");
		assert.equal(a.bumpEpoch(u.id)?.epoch, 1);
		const changed = await a.setPassword(u.id, "brand new password");
		assert.equal(changed?.epoch, 2);
		assert.equal(await a.authenticate("a@b.co", "a long password"), null);
		assert.ok(await a.authenticate("a@b.co", "brand new password"));
		assert.equal(a.byId(u.id)?.lastActiveAt, undefined);
		a.touch(u.id);
		assert.ok(a.byId(u.id)?.lastActiveAt);
		assert.equal(a.remove(u.id), true);
		assert.equal(a.byId(u.id), undefined);
		assert.equal(a.remove(u.id), false);
	});

	it("invites are single use and expire", async () => {
		const a = openAccounts(file);
		const owner = await a.createUser({ email: "o@b.co", name: "O", password: "a long password", role: "owner" });
		const inv = a.createInvite({ createdBy: owner.id, note: "for Sam" });
		assert.equal(inv.note, "for Sam");
		const now = Date.now();
		assert.equal(a.inviteUsable(inv.code, now), true);
		assert.equal(a.inviteUsable("nope", now), false);
		assert.equal(a.inviteUsable(inv.code, now + 15 * 24 * 3600 * 1000), false);
		const sam = await a.createUser({ email: "s@b.co", name: "Sam", password: "a long password", role: "member" });
		assert.equal(a.useInvite(inv.code, sam.id, now), true);
		assert.equal(a.inviteUsable(inv.code, now), false);
		assert.equal(a.useInvite(inv.code, sam.id, now), false);
		const listed = a.invites().find((i) => i.code === inv.code);
		assert.ok(listed?.usedAt);
		assert.equal(listed?.usedBy, sam.id);
	});

	it("lists invites newest first and revokes", async () => {
		const a = openAccounts(file);
		const i1 = a.createInvite({ createdBy: "x" });
		await new Promise((r) => setTimeout(r, 5));
		const i2 = a.createInvite({ createdBy: "x" });
		assert.deepEqual(a.invites().map((i) => i.code), [i2.code, i1.code]);
		assert.equal(a.revokeInvite(i1.code), true);
		assert.equal(a.revokeInvite(i1.code), false);
		assert.equal(a.invites().length, 1);
	});

	it("reset tokens work once, and the file holds no plain token", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "member" });
		const token = a.createReset(u.id);
		assert.ok(token.length >= 32);
		assert.doesNotMatch(fs.readFileSync(file, "utf8"), new RegExp(token));
		assert.equal(a.resetUsable(token, Date.now()), true);
		assert.equal(a.consumeReset(token, Date.now()), u.id);
		assert.equal(a.consumeReset(token, Date.now()), null);
		assert.equal(a.resetUsable(token, Date.now()), false);
		const late = a.createReset(u.id, 24);
		assert.equal(a.consumeReset(late, Date.now() + 25 * 3600 * 1000), null);
	});

	it("a new reset link replaces the older ones for that person", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "member" });
		const t1 = a.createReset(u.id);
		const t2 = a.createReset(u.id);
		assert.equal(a.consumeReset(t1, Date.now()), null);
		assert.equal(a.consumeReset(t2, Date.now()), u.id);
	});

	it("starts empty when the file does not exist yet", () => {
		assert.deepEqual(openAccounts(file).list(), []);
	});

	it("refuses an unreadable accounts file and leaves it byte for byte alone", () => {
		for (const content of ["{ not json", "", "null", "[]"]) {
			fs.writeFileSync(file, content);
			assert.throws(() => openAccounts(file), (err: Error) => err.message.includes(file) && /restore/i.test(err.message), `content ${JSON.stringify(content)}`);
			assert.equal(fs.readFileSync(file, "utf8"), content);
		}
	});

	it("refuses a file it has no permission to read", { skip: process.getuid?.() === 0 }, () => {
		fs.writeFileSync(file, JSON.stringify({ version: 1, users: [], invites: [], resets: [] }));
		fs.chmodSync(file, 0o000);
		try {
			assert.throws(() => openAccounts(file), (err: Error) => err.message.includes(file));
		} finally {
			fs.chmodSync(file, 0o600);
		}
	});

	it("remembers a person's time zone", async () => {
		const a = openAccounts(file);
		const u = await a.createUser({ email: "a@b.co", name: "A", password: "a long password", role: "member" });
		assert.equal(u.timeZone, undefined);
		assert.equal(a.setTimeZone(u.id, "Asia/Kolkata")?.timeZone, "Asia/Kolkata");
		assert.equal(openAccounts(file).byId(u.id)?.timeZone, "Asia/Kolkata");
	});
});
