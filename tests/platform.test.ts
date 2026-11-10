import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, describe, it } from "node:test";
import { NextRequest } from "next/server";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-platform-"));
const home = path.join(dir, "home");
fs.mkdirSync(home, { recursive: true });
const prior = Object.fromEntries(["HOME", "USERPROFILE", "RENFY_DATA_DIR", "RENFY_AUTH_FILE", "RENFY_HOSTED", "RENFY_DESKTOP_API_SECRET", "RENFY_DESKTOP_SERVER"].map((k) => [k, process.env[k]]));
Object.assign(process.env, { HOME: home, USERPROFILE: home, RENFY_DATA_DIR: path.join(dir, "data"), RENFY_AUTH_FILE: path.join(dir, "auth.json") });
delete process.env.RENFY_HOSTED;
delete process.env.RENFY_DESKTOP_API_SECRET;
delete process.env.RENFY_DESKTOP_SERVER;
after(() => {
	for (const [k, v] of Object.entries(prior)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
	fs.rmSync(dir, { recursive: true, force: true });
});

const { requiresCapability, proxy, config } = await import("../proxy.ts");
const { platformInfo, platformMode, hostedFileAccessPolicy } = await import("../src/server/platform.ts");
const { setFileAccessPolicy, resolvePolicy, guardSourcePath } = await import("../src/agent/tools/file-access.ts");
const { resolveSourcePath } = await import("../src/agent/tools/fs-shared.ts");

const SECRET = "b".repeat(64);

describe("requiresCapability", () => {
	it("gates /api always", () => {
		assert.equal(requiresCapability("/api/x", {}), true);
		assert.equal(requiresCapability("/api/x", { RENFY_HOSTED: "1" }), true);
	});
	it("gates pages only when hosted", () => {
		assert.equal(requiresCapability("/", { RENFY_HOSTED: "1" }), true);
		assert.equal(requiresCapability("/chat/new", { RENFY_HOSTED: "1" }), true);
		assert.equal(requiresCapability("/", {}), false);
		assert.equal(requiresCapability("/", { RENFY_HOSTED: "0" }), false);
	});
	it("uses a static literal matcher that skips static assets", () => {
		assert.deepEqual(config.matcher, ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon.png).*)"]);
	});
});

describe("proxy", () => {
	const req = (p: string, secret?: string) => new NextRequest(`http://127.0.0.1:3000${p}`, secret ? { headers: { "x-renfy-desktop": secret } } : {});
	it("personal mode: pages open, api open without a configured secret", () => {
		assert.equal(proxy(req("/")).status, 200);
		assert.equal(proxy(req("/api/x")).status, 200);
	});
	it("personal mode with a desktop secret: only /api is gated", () => {
		Object.assign(process.env, { RENFY_DESKTOP_SERVER: "1", RENFY_DESKTOP_API_SECRET: SECRET });
		try {
			assert.equal(proxy(req("/chat/new")).status, 200);
			assert.equal(proxy(req("/api/x")).status, 403);
			assert.equal(proxy(req("/api/x", SECRET)).status, 200);
		} finally { delete process.env.RENFY_DESKTOP_SERVER; delete process.env.RENFY_DESKTOP_API_SECRET; }
	});
	it("hosted: every path needs the secret", () => {
		Object.assign(process.env, { RENFY_HOSTED: "1", RENFY_DESKTOP_API_SECRET: SECRET });
		try {
			assert.equal(proxy(req("/")).status, 403);
			assert.equal(proxy(req("/", "wrong")).status, 403);
			assert.equal(proxy(req("/", SECRET)).status, 200);
			assert.equal(proxy(req("/api/platform")).status, 403);
		} finally { delete process.env.RENFY_HOSTED; delete process.env.RENFY_DESKTOP_API_SECRET; }
	});
	it("hosted without any secret fails closed", () => {
		process.env.RENFY_HOSTED = "1";
		try { assert.equal(proxy(req("/")).status, 403); assert.equal(proxy(req("/api/x")).status, 403); }
		finally { delete process.env.RENFY_HOSTED; }
	});
});

describe("platformInfo", () => {
	it("personal", () => {
		const info = platformInfo({});
		assert.equal(info.mode, "personal");
		assert.equal(info.sourceUrl, "https://github.com/whyujjwal/renfy-app");
		assert.deepEqual(info.features, { subscriptions: true, claudeCode: true, customProvider: true, fileAccess: true });
		assert.equal(typeof info.busy, "boolean");
	});
	it("hosted", () => {
		const info = platformInfo({ RENFY_HOSTED: "1", RENFY_SOURCE_URL: "https://example.org/src" });
		assert.equal(platformMode({ RENFY_HOSTED: "1" }), "hosted");
		assert.equal(info.mode, "hosted");
		assert.equal(info.sourceUrl, "https://example.org/src");
		assert.deepEqual(info.features, { subscriptions: false, claudeCode: false, customProvider: false, fileAccess: false });
	});
});

describe("hosted file policy", () => {
	it("is restricted to HOME and refuses /etc/hosts", () => {
		assert.deepEqual(hostedFileAccessPolicy(), { restricted: true, folders: [os.homedir()] });
		setFileAccessPolicy(hostedFileAccessPolicy);
		try {
			assert.throws(() => resolveSourcePath("/etc/hosts"), /Access denied|denied/);
			assert.throws(() => guardSourcePath("/etc/hosts", resolvePolicy()), /Access denied/);
			assert.doesNotThrow(() => resolveSourcePath(path.join(home, "notes.md")));
		} finally { setFileAccessPolicy(() => ({ restricted: false, folders: [] })); }
	});
});

describe("hosted refusals", () => {
	const hosted = async <T>(fn: () => Promise<T>) => {
		process.env.RENFY_HOSTED = "1";
		try { return await fn(); } finally { delete process.env.RENFY_HOSTED; }
	};
	const expectRefused = async (res: Response) => {
		assert.equal(res.status, 403);
		assert.deepEqual(await res.json(), { error: "Not available on the hosted Renfy." });
	};
	it("custom-provider refuses writes", async () => {
		const route = await import("../app/api/custom-provider/route.ts");
		await hosted(async () => {
			for (const m of [route.POST, route.PATCH, route.DELETE]) await expectRefused(await m(new Request("http://x/api/custom-provider", { method: "POST", body: "{}" })));
		});
	});
	it("subscriptions and claude-code refuse", async () => {
		const subs = await import("../app/api/subscriptions/route.ts");
		const browser = await import("../app/api/subscriptions/browser/route.ts");
		const cc = await import("../app/api/claude-code/route.ts");
		await hosted(async () => {
			await expectRefused(await subs.POST(new Request("http://x/api/subscriptions", { method: "POST", body: "{}" })));
			await expectRefused(await subs.GET(new Request("http://x/api/subscriptions")));
			await expectRefused(await browser.POST(new Request("http://x/api/subscriptions/browser", { method: "POST", body: "{}" })));
			await expectRefused(await cc.GET(new Request("http://x/api/claude-code")));
		});
	});
	it("settings refuse claudeCode and allow other writes, Ollama search included (it is a public web API)", async () => {
		const route = await import("../app/api/settings/[section]/route.ts");
		const put = (section: string, body: unknown) => route.PUT(new Request(`http://x/api/settings/${section}`, { method: "PUT", body: JSON.stringify(body) }), { params: Promise.resolve({ section }) });
		await hosted(async () => {
			await expectRefused(await put("claudeCode", { enabled: true }));
			assert.equal((await put("agent", { search: { engine: "ollama" } })).status, 200);
			assert.equal((await put("agent", { search: { engine: "tavily" } })).status, 200);
		});
	});
});
