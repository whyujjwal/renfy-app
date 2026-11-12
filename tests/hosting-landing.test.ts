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

	it("signed out, / is the landing page: 200, no cookie, revalidated per cookie, strict CSP", async () => {
		const res = await fetch(`${g.base}/`, { redirect: "manual" });
		assert.equal(res.status, 200);
		const html = await res.text();
		assert.match(html, /<h1>Three sets a day\.<br><em>What you learn stays\.<\/em><\/h1>/);
		assert.match(html, /<main>/);
		assert.match(html, /<title>Renfy: three sets a day, and what you learn stays<\/title>/);
		assert.match(html, /property="og:title"/);
		assert.ok(!/noindex/.test(html));
		assert.equal(res.headers.get("set-cookie"), null);
		assert.equal(res.headers.get("cache-control"), "no-cache");
		assert.equal(res.headers.get("vary"), "Cookie");
		assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
		assert.equal(res.headers.get("x-robots-tag"), null);
		assert.match(html, /href="https:\/\/example\.test\/src">Source code/);
		assert.match(html, /@maya/);
		assert.match(html, /60 days/);
		assert.match(html, /Example profile/);
	});

	it("HEAD / has an empty body and the same headers as GET", async () => {
		const get = await fetch(`${g.base}/`);
		const getBody = await get.text();
		const head = await fetch(`${g.base}/`, { method: "HEAD" });
		assert.equal(head.status, 200);
		assert.equal(await head.text(), "");
		assert.equal(head.headers.get("cache-control"), "no-cache");
		assert.match(head.headers.get("vary") ?? "", /Cookie/);
		assert.equal(head.headers.get("content-type"), get.headers.get("content-type"));
		assert.equal(Number(head.headers.get("content-length")), Buffer.byteLength(getBody));
		assert.equal(head.headers.get("content-security-policy"), get.headers.get("content-security-policy"));
	});

	it("other signed-out paths still go to sign-in, and POST / is refused", async () => {
		const res = await fetch(`${g.base}/lessons`, { redirect: "manual" });
		assert.equal(res.status, 302);
		assert.match(res.headers.get("location") ?? "", /^\/auth\/sign-in/);
		assert.equal((await fetch(`${g.base}/`, { method: "POST", headers: { origin: g.base } })).status, 401);
	});

	it("signed in, / is the person's Renfy, not the landing page", async () => {
		const res = await fetch(`${g.base}/`, { headers: { cookie }, redirect: "manual" });
		assert.equal(res.status, 200);
		const text = await res.text();
		const echoed = JSON.parse(text) as { method: string; url: string; dataDir?: string };
		assert.ok("dataDir" in echoed, "a field only the stub app adds");
		assert.deepEqual([echoed.method, echoed.url], ["GET", "/"], "the stub app's own answer");
		assert.ok(!text.includes('class="slot"') && !text.includes("<!doctype") && !text.includes("Three sets a day"));
		assert.ok(!/public/.test(res.headers.get("cache-control") ?? ""));
	});

	it("serves listed files with the right type and cache, and nothing else", async () => {
		for (const [name, type] of [["bricolage.woff2", "font/woff2"], ["instrument.woff2", "font/woff2"], ["mono.woff2", "font/woff2"], ["app-today-light.webp", "image/webp"], ["dumbbell.webp", "image/webp"]] as const) {
			const res = await fetch(`${g.base}/site/${name}`);
			assert.equal(res.status, 200, name);
			assert.equal(res.headers.get("content-type"), type);
			assert.equal(res.headers.get("cache-control"), "public, max-age=86400");
			assert.equal(res.headers.get("x-content-type-options"), "nosniff");
			assert.ok((await res.arrayBuffer()).byteLength > 1000);
		}
		for (const bad of ["nope.webp", "OFL.txt", "", "../gateway.ts", "%2e%2e/gateway.ts", "..%2fgateway.ts", "bricolage.woff2/", "dumbbell.webp%00.png", "%2e%2e%2f%2e%2e%2fpackage.json", "..%5cgateway.ts", "%252e%252e/gateway.ts", "app-today-light.webp?/../x", "app-today-light.webp%2f..%2fOFL.txt"]) {
			// A raw request, so the client does not tidy the dots away first.
			// A plain ../ is tidied by the URL parser into some other path, which sign-in then catches.
			const status = await rawStatus(g.base, `/site/${bad}`);
			if (bad === "app-today-light.webp?/../x") assert.equal(status, 200, "a query string is not part of the name");
			else if (/^(\.\.\/|%2e%2e\/)/i.test(bad)) assert.ok([404, 302].includes(status), bad);
			else assert.equal(status, 404, bad);
		}
		const post = await fetch(`${g.base}/site/dumbbell.webp`, { method: "POST", headers: { origin: g.base } });
		assert.ok([404, 405].includes(post.status));
		const siteHead = await fetch(`${g.base}/site/app-today-light.webp`, { method: "HEAD" });
		assert.equal(siteHead.status, 200);
		assert.equal(await siteHead.text(), "");
		assert.equal(siteHead.headers.get("content-type"), "image/webp");
		assert.ok(Number(siteHead.headers.get("content-length")) > 1000);
		for (const bad of ["..%2fgateway.ts", "%2e%2e%2f%2e%2e%2fpackage.json"]) assert.equal(await rawStatus(g.base, `/site/${bad}`), 404, bad);
	});

	it("every picture the pages name is on the list", async () => {
		const pages = [landingPage({}), signInPage(), joinPage({ mode: "invite" })].join("\n");
		const names = [...pages.matchAll(/\/site\/([\w.-]+)/g)].map((m) => m[1]!);
		assert.ok(names.length > 10);
		for (const n of new Set(names)) assert.equal((await fetch(`${g.base}/site/${n}`)).status, 200, n);
	});

	it("the join page never prints the owner email, and hostile values come back escaped", async () => {
		const owner = await (await fetch(`${g.base}/auth/join`)).text();
		assert.ok(!owner.includes(OWNER));
		const evil = `"><img src=x onerror=alert(1)><script>alert(2)</script>`;
		const pages = [
			signInPage({ email: evil, next: evil, error: evil, notice: evil }),
			joinPage({ mode: "invite", code: evil, name: evil, email: evil, error: evil }),
			joinPage({ mode: "owner", name: evil, email: evil }),
			resetPage({ token: evil, error: evil }),
			await (await fetch(`${g.base}/auth/sign-in?next=${encodeURIComponent(evil)}`)).text(),
			await (await fetch(`${g.base}/auth/join?code=${encodeURIComponent(evil)}`)).text(),
		];
		for (const html of pages) {
			assert.ok(!html.includes("<img src=x"), "raw tag");
			assert.ok(!html.includes("<script>alert"), "raw script");
			assert.ok(!/value=""><img/.test(html));
		}
		assert.ok(pages[0]!.includes("&lt;img src=x onerror=alert(1)&gt;"));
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
			assert.ok(!/(src|href)="https?:\/\/(?!example\.test)/.test(html));
			assert.ok(!/#ff6b4a|#ffc53d"\/><\/svg>/i.test(/<svg[^>]*>.*?<\/svg>/s.exec(html.split('class="brand"')[1] ?? "")?.[0] ?? ""), "mascot colours in brand");
			assert.ok(!/<ellipse/.test(html));
			assert.match(html, /<link rel="icon" href="data:image\/svg\+xml,/);
			assert.match(html, /class="brand" href="\/"/);
		}
	});
	it("no hosting page uses all-caps labels", () => {
		const all = [landingPage({ sourceUrl: "https://example.test" }), signInPage(), joinPage({ mode: "owner" }), joinPage({ mode: "invite" }), resetPage({ token: "t" }), waking(), errorPage({ title: "x", message: "y" })];
		for (const html of all) assert.ok(!/text-transform\s*:\s*uppercase/i.test(html));
		for (const f of fs.readdirSync(path.resolve(import.meta.dirname, "..", "hosting")).filter((n) => n.endsWith(".ts"))) {
			assert.ok(!/text-transform\s*:\s*uppercase/i.test(fs.readFileSync(path.resolve(import.meta.dirname, "..", "hosting", f), "utf8")), f);
		}
	});
	it("every animation sits inside prefers-reduced-motion: no-preference", () => {
		const css = /<style>([\s\S]*?)<\/style>/.exec(landingPage({}))?.[1] ?? "";
		const outside = css.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}\n/, "");
		assert.ok(!/animation\s*:\s*(?!none)|animation-name|scroll-behavior/.test(outside));
	});
	it("the landing page has a main landmark and no script", () => {
		const html = landingPage({ sourceUrl: "https://example.test" });
		assert.ok(!/<script/i.test(html));
		assert.equal((html.match(/<main[ >]/g) ?? []).length, 1);
	});
	it("the source link is dropped unless http(s), and escaped", () => {
		assert.ok(!landingPage({ sourceUrl: "javascript:alert(1)" }).includes("Source code"));
		assert.ok(!landingPage({}).includes("Source code"));
		assert.equal(safeSourceUrl("ftp://x.test"), null);
		const hostile = landingPage({ sourceUrl: `https://x.test/"><script>alert(1)</script>` });
		assert.ok(!hostile.includes("<script"));
		assert.match(hostile, /Source code/);
		const quoted = landingPage({ sourceUrl: `https://x.test/a"onmouseover="alert(1)` });
		const href = /<li><a href="([^"]*)">Source code/.exec(quoted)?.[1] ?? "";
		assert.ok(href.startsWith("https://x.test/a") && !/["<>]/.test(href), href);
		assert.ok(!/onmouseover="/.test(quoted));
	});
	it("six review points up to 60 days", () => {
		const html = landingPage({});
		assert.match(html, /after 1, 3, 7, 14, 30 and 60 days/);
		for (const t of ["1 day", "3 days", "7 days", "14 days", "30 days", "60 days"]) assert.ok(html.includes(`>${t}<`), t);
	});
});

describe("sign-up wording follows RENFY_SIGNUPS", () => {
	it("invite (the default) keeps the invite wording", () => {
		const html = landingPage({});
		assert.ok(html.includes("I have an invite") && html.includes("Ask for an invite") && !html.includes("Create an account"));
		assert.match(signInPage(), /invite only/);
		assert.match(joinPage({ mode: "invite" }), /Invite code/);
	});
	it("open says Create an account and Join, and drops the invite code", () => {
		const html = landingPage({ signups: "open" });
		assert.ok(html.includes("Create an account") && html.includes(">Join<") && !html.includes("invite"));
		const si = signInPage({ signups: "open" });
		assert.ok(si.includes("Create an account") && !/invite only/.test(si));
		assert.ok(!joinPage({ mode: "invite", open: true }).includes("Invite code"));
	});
	it("the landing CSS gives every color-mix border and image a plain line before it", () => {
		const css = /<style>([\s\S]*?)<\/style>/.exec(landingPage({}))?.[1] ?? "";
		assert.match(css, /border-bottom:1px solid var\(--line\);border-bottom:1px solid color-mix/);
		assert.match(css, /\.tk\.own\{[^}]*dashed var\(--line\);border:1\.5px dashed color-mix/);
		assert.match(css, /\.p2 \.face\{background-image:radial-gradient\(var\(--line\)/);
	});
});
