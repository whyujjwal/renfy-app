/** Hosting gateway: one private process per person, using the stub app. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createSpawner } from "../hosting/spawner.ts";

const STUB_DIR = path.resolve(import.meta.dirname, "fixtures", "stub-app");
let usersDir = "";
let spawner: ReturnType<typeof createSpawner>;

function make(idleMs = 50, extra: { envFor?: (id: string) => Record<string, string> } = {}) {
	spawner = createSpawner({
		...extra,
		appDir: STUB_DIR,
		usersDir,
		sharedEnv: { SHARED_TEST_KEY: "shared-value" },
		sourceUrl: "https://example.test/src",
		idleMs,
		startTimeoutMs: 15000,
	});
	return spawner;
}
const get = (child: { port: number; secret: string }, p: string) =>
	fetch(`http://127.0.0.1:${child.port}${p}`, { headers: { "x-learnharness-desktop": child.secret } });

beforeEach(() => {
	usersDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-spawner-"));
	process.env.RENFY_TEST_LEAK = "should-not-reach-children";
});
afterEach(async () => {
	await spawner?.stopAll();
	delete process.env.RENFY_TEST_LEAK;
	fs.rmSync(usersDir, { recursive: true, force: true });
});

describe("spawner", () => {
	it("adds the extra environment asked for by envFor, for that person only", async () => {
		const s = make(50, { envFor: (id): Record<string, string> => (id === "u1" ? { TZ: "Asia/Kolkata" } : {}) });
		const a = await s.ensure("u1");
		const b = await s.ensure("u2");
		assert.equal(((await (await get(a, "/echo-env")).json()) as Record<string, unknown>).TZ, "Asia/Kolkata");
		assert.equal(((await (await get(b, "/echo-env")).json()) as Record<string, unknown>).TZ, undefined);
	});

	it("starts a child with its own folders and a clean environment", async () => {
		const s = make();
		assert.equal(s.status("u1"), "stopped");
		const child = await s.ensure("u1");
		assert.equal(s.status("u1"), "running");
		assert.match(child.secret, /^[0-9a-f]{64}$/);
		const env = (await (await get(child, "/echo-env")).json()) as Record<string, unknown>;
		assert.equal(env.LH_DATA_DIR, path.join(usersDir, "u1", "data"));
		assert.equal(env.LH_AUTH_FILE, path.join(usersDir, "u1", "auth.json"));
		assert.equal(env.HOME, path.join(usersDir, "u1", "home"));
		assert.equal(env.RENFY_HOSTED, "1");
		assert.equal(env.RENFY_SOURCE_URL, "https://example.test/src");
		assert.equal(env.HOSTNAME, "127.0.0.1");
		assert.equal(env.NODE_ENV, "production");
		assert.equal(env.PORT, String(child.port));
		assert.equal(env.SHARED, "shared-value");
		assert.equal(env.LEAK, undefined);
		for (const d of ["data", "home", "logs"]) assert.ok(fs.statSync(path.join(usersDir, "u1", d)).isDirectory());
	});

	it("refuses requests without the secret header", async () => {
		const child = await make().ensure("u1");
		assert.equal((await fetch(`http://127.0.0.1:${child.port}/api/platform`)).status, 403);
	});

	it("reuses the same child and port on a second ensure, and gives each person their own", async () => {
		const s = make();
		const [a, b] = await Promise.all([s.ensure("u1"), s.ensure("u1")]);
		assert.equal(a.port, b.port);
		assert.equal((await s.ensure("u1")).port, a.port);
		const other = await s.ensure("u2");
		assert.notEqual(other.port, a.port);
		assert.notEqual(other.secret, a.secret);
	});

	it("restarts a crashed child on the next ensure", async () => {
		const s = make();
		const first = await s.ensure("u1");
		await get(first, "/crash");
		for (let i = 0; i < 50 && s.status("u1") !== "stopped"; i++) await new Promise((r) => setTimeout(r, 50));
		assert.equal(s.status("u1"), "stopped");
		const second = await s.ensure("u1");
		assert.equal((await get(second, "/api/platform")).status, 200);
	});

	it("sweep keeps a busy child and stops an idle one", async () => {
		const s = make(20);
		await s.ensure("busy");
		await s.ensure("idle");
		fs.writeFileSync(path.join(usersDir, "busy", "data", "busy"), "1");
		await new Promise((r) => setTimeout(r, 60));
		const stopped = await s.sweep();
		assert.deepEqual(stopped, ["idle"]);
		assert.equal(s.status("busy"), "running");
		assert.equal(s.status("idle"), "stopped");
		fs.rmSync(path.join(usersDir, "busy", "data", "busy"));
		assert.deepEqual(await s.sweep(), ["busy"]);
	});

	it("sweep leaves a child that was used recently", async () => {
		const s = make(60_000);
		await s.ensure("u1");
		assert.deepEqual(await s.sweep(), []);
	});

	it("stop shuts the process down", async () => {
		const s = make();
		const child = await s.ensure("u1");
		await s.stop("u1");
		assert.equal(s.status("u1"), "stopped");
		await assert.rejects(get(child, "/api/platform"));
	});

	it("reports a start failure instead of hanging", async () => {
		const bad = createSpawner({ appDir: path.join(usersDir, "nope"), usersDir, sharedEnv: {}, idleMs: 1000, startTimeoutMs: 5000 });
		spawner = bad;
		await assert.rejects(bad.ensure("u1"), /start/i);
		assert.equal(bad.status("u1"), "stopped");
		assert.ok(bad.lastFailure("u1"));
	});
});
