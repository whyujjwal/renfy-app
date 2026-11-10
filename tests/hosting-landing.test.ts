/** The public landing page, the /site files and the new sign-in look, over real HTTP. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { createGateway } from "../hosting/gateway.ts";
import { landingPage, safeSourceUrl } from "../hosting/landing-page.ts";
import { errorPage, joinPage, resetPage, signInPage, waking } from "../hosting/pages.ts";

const STUB_DIR = path.resolve(import.meta.dirname, "fixtures", "stub-app");
const OWNER = "owner@renfy.test";
const PASSWORD = "a long password";
const SETUP = "landing-setup-code";

async function start(sourceUrl = "https://example.test/src") {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-land-"));
	const gw = createGateway({ dataDir: dir, ownerEmail: OWNER, signups: "invite", appDir: STUB_DIR, idleMinutes: 30, sharedEnv: {}, sourceUrl, setupCode: SETUP });
	await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
	return { base, stop: async () => { await gw.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

function rawStatus(base: string, rawPath: string): Promise<number> {
	const u = new URL(base);
	return new Promise((resolve, reject) => {
		const req = http.request({ host: u.hostname, port: u.port, path: rawPath, method: "GET" }, (res) => { res.resume(); resolve(res.statusCode ?? 0); });
		req.on("error", reject);
		req.end();
	});
}

describe("before an owner exists", () => {
	let g: Awaited<ReturnType<typeof start>>;
	before(async () => { g = await start(); });
	after(() => g.stop());
	it("sends / to first-time setup", async () => {
		const res = await fetch(`${g.base}/`, { redirect: "manual" });
		assert.equal(res.status, 302);
		assert.equal(res.headers.get("location"), "/auth/join");
	});
});

describe("landing page and site files", () => {
	let g: Awaited<ReturnType<typeof start>>;
	let cookie = "";
	before(async () => {
		g = await start();
		const res = await fetch(`${g.base}/auth/join`, { method: "POST", headers: { origin: g.base, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: SETUP, email: OWNER, name: "Olive", password: PASSWORD }).toString(), redirect: "manual" });
		assert.equal(res.status, 303);
		cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
	});
	after(() => g.stop());

	it("signed out, / is the landing page: 200, no cookie, cached, strict CSP", async () => {
		const res = await fetch(`${g.base}/`, { redirect: "manual" });
		assert.equal(res.status, 200);
		const html = await res.text();
		assert.match(html, /Train your <em>mind<\/em> daily\./);
		assert.match(html, /<title>Renfy, a gym for your mind<\/title>/);
		assert.match(html, /property="og:title"/);
		assert.ok(!/noindex/.test(html));
		assert.equal(res.headers.get("set-cookie"), null);
		assert.equal(res.headers.get("cache-control"), "public, max-age=300");
		assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
		assert.equal(res.headers.get("x-robots-tag"), null);
		assert.match(html, /href="https:\/\/example\.test\/src">Source code/);
		assert.match(html, /@maya/);
		assert.match(html, /60 days/);
		const head = await fetch(`${g.base}/`, { method: "HEAD" });
		assert.equal(head.status, 200);
	});

	it("other signed-out paths still go to sign-in, and POST / is refused", async () => {
		const res = await fetch(`${g.base}/lessons`, { redirect: "manual" });
		assert.equal(res.status, 302);
		assert.match(res.headers.get("location") ?? "", /^\/auth\/sign-in/);
		assert.equal((await fetch(`${g.base}/`, { method: "POST", headers: { origin: g.base } })).status, 401);
	});

	it("signed in, / is the person's Renfy, not the landing page", async () => {
		const res = await fetch(`${g.base}/`, { headers: { cookie }, redirect: "manual" });
		assert.ok(!(await res.text()).includes("Train your <em>mind</em>"));
	});

	it("serves listed files with the right type and cache, and nothing else", async () => {
		for (const [name, type] of [["bricolage.woff2", "font/woff2"], ["instrument.woff2", "font/woff2"], ["today.webp", "image/webp"], ["dumbbell.webp", "image/webp"]] as const) {
			const res = await fetch(`${g.base}/site/${name}`);
			assert.equal(res.status, 200, name);
			assert.equal(res.headers.get("content-type"), type);
			assert.equal(res.headers.get("cache-control"), "public, max-age=86400");
			assert.equal(res.headers.get("x-content-type-options"), "nosniff");
			assert.ok((await res.arrayBuffer()).byteLength > 1000);
		}
		for (const bad of ["nope.webp", "OFL.txt", "", "../gateway.ts", "%2e%2e/gateway.ts", "..%2fgateway.ts", "bricolage.woff2/", "dumbbell.webp%00.png", "%2e%2e%2f%2e%2e%2fpackage.json"]) {
			// A raw request, so the client does not tidy the dots away first.
			// A plain ../ is tidied by the URL parser into some other path, which sign-in then catches.
			assert.ok([404, 302].includes(await rawStatus(g.base, `/site/${bad}`)), bad);
			if (!/^(\.\.|%2e%2e)\//i.test(bad)) assert.equal(await rawStatus(g.base, `/site/${bad}`), 404, bad);
		}
		const post = await fetch(`${g.base}/site/dumbbell.webp`, { method: "POST", headers: { origin: g.base } });
		assert.ok([404, 405].includes(post.status));
		assert.equal((await fetch(`${g.base}/site/today.webp`, { method: "HEAD" })).status, 200);
	});

	it("every picture the pages name is on the list", async () => {
		const pages = [landingPage({}), signInPage(), joinPage({ mode: "invite" })].join("\n");
		const names = [...pages.matchAll(/\/site\/([\w.-]+)/g)].map((m) => m[1]!);
		assert.ok(names.length > 10);
		for (const n of new Set(names)) assert.equal((await fetch(`${g.base}/site/${n}`)).status, 200, n);
	});

	it("the sign-in and join pages keep their fields, script and CSP", async () => {
		const res = await fetch(`${g.base}/auth/sign-in?next=%2Flessons`);
		const html = await res.text();
		for (const frag of ['name="email"', 'name="password"', 'name="next" value="/lessons"', 'name="tz"', 'autocomplete="current-password"', "Welcome back", "Today's workout is ready when you are.", 'href="/auth/join">Use your invite link', "Forgot your password?"]) assert.ok(html.includes(frag), frag);
		const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
		const csp = res.headers.get("content-security-policy") ?? "";
		assert.ok(csp.includes(`script-src 'sha256-${createHash("sha256").update(script).digest("base64")}'`));
		assert.ok(csp.includes("font-src 'self'") && csp.includes("img-src 'self' data:"));
		assert.ok(!/script-src[^;]*unsafe/.test(csp));
		assert.match(await (await fetch(`${g.base}/auth/join`)).text(), /Your first set is waiting\./);
	});
});

describe("page markup", () => {
	it("no page loads from another site, and the old mascot is gone", () => {
		const all = [landingPage({ sourceUrl: "https://example.test" }), signInPage(), joinPage({ mode: "owner" }), joinPage({ mode: "invite" }), resetPage({ token: "t" }), waking(), errorPage({ title: "x", message: "y" })];
		for (const html of all) {
			assert.ok(!/fonts\.(googleapis|gstatic)/.test(html));
			assert.ok(!/(src|href)="https?:\/\/(?!github\.com\/amosblomqvist|example\.test)/.test(html));
			assert.ok(!/#ff6b4a|#ffc53d"\/><\/svg>/i.test(/<svg[^>]*>.*?<\/svg>/s.exec(html.split('class="brand"')[1] ?? "")?.[0] ?? ""), "mascot colours in brand");
			assert.ok(!/<ellipse/.test(html));
			assert.match(html, /<link rel="icon" href="data:image\/svg\+xml,/);
			assert.match(html, /class="brand" href="\/"/);
		}
	});
	it("the landing page has no script", () => assert.ok(!/<script/i.test(landingPage({ sourceUrl: "https://example.test" }))));
	it("the source link is dropped unless http(s), and escaped", () => {
		assert.ok(!landingPage({ sourceUrl: "javascript:alert(1)" }).includes("Source code"));
		assert.ok(!landingPage({}).includes("Source code"));
		assert.equal(safeSourceUrl("ftp://x.test"), null);
		const hostile = landingPage({ sourceUrl: `https://x.test/"><script>alert(1)</script>` });
		assert.ok(!hostile.includes("<script"));
		assert.match(hostile, /Source code/);
	});
	it("six review points up to 60 days", () => {
		const html = landingPage({});
		assert.match(html, /after 1, 3, 7, 14, 30 and 60 days/);
		for (const t of ["1 day", "3 days", "7 days", "14 days", "30 days", "60 days"]) assert.ok(html.includes(`>${t}<`), t);
	});
});
