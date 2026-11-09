/** Hosting gateway: signed session cookies. Pure functions, no files or servers. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clearSessionCookie, parseCookies, readSession, sessionCookie, signSession } from "../hosting/session.ts";

const SECRET = "test-secret-test-secret-test-secret";
const DAY = 24 * 60 * 60 * 1000;

describe("session cookies", () => {
	it("round-trips a session", () => {
		const now = 1_800_000_000_000;
		const value = signSession({ userId: "u1", epoch: 3 }, SECRET, now);
		const got = readSession(value, SECRET, now + 1000);
		assert.deepEqual(got, { userId: "u1", epoch: 3, issuedAt: now });
	});

	it("rejects a tampered value", () => {
		const now = Date.now();
		const value = signSession({ userId: "u1", epoch: 1 }, SECRET, now);
		const [payload, mac] = value.split(".");
		const forged = Buffer.from(JSON.stringify({ u: "u2", e: 1, i: now })).toString("base64url");
		assert.equal(readSession(`${forged}.${mac}`, SECRET, now), null);
		assert.equal(readSession(`${payload}.${mac}x`, SECRET, now), null);
		assert.equal(readSession(`${payload}`, SECRET, now), null);
		assert.equal(readSession("", SECRET, now), null);
		assert.equal(readSession("a.b.c", SECRET, now), null);
	});

	it("rejects a value signed with another secret", () => {
		const now = Date.now();
		const value = signSession({ userId: "u1", epoch: 1 }, "another-secret-another-secret-1234", now);
		assert.equal(readSession(value, SECRET, now), null);
	});

	it("expires after 30 days", () => {
		const now = 1_800_000_000_000;
		const value = signSession({ userId: "u1", epoch: 1 }, SECRET, now);
		assert.ok(readSession(value, SECRET, now + 29 * DAY));
		assert.equal(readSession(value, SECRET, now + 31 * DAY), null);
	});

	it("rejects a value from the future", () => {
		const now = 1_800_000_000_000;
		const value = signSession({ userId: "u1", epoch: 1 }, SECRET, now + 5 * DAY);
		assert.equal(readSession(value, SECRET, now), null);
	});

	it("builds the cookie with the safe attributes", () => {
		const c = sessionCookie("abc", { secure: false });
		assert.match(c, /^renfy_session=abc;/);
		assert.match(c, /HttpOnly/);
		assert.match(c, /SameSite=Lax/);
		assert.match(c, /Path=\//);
		assert.match(c, /Max-Age=2592000/);
		assert.doesNotMatch(c, /Secure/);
		assert.match(sessionCookie("abc", { secure: true }), /; Secure/);
		const clear = clearSessionCookie({ secure: true });
		assert.match(clear, /^renfy_session=;/);
		assert.match(clear, /Max-Age=0/);
		assert.match(clear, /Secure/);
	});

	it("parses a cookie header", () => {
		assert.deepEqual(parseCookies("a=1; renfy_session=xyz; b=two%20words"), { a: "1", renfy_session: "xyz", b: "two words" });
		assert.deepEqual(parseCookies(undefined), {});
	});
});
