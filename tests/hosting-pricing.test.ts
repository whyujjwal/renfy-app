/** Plan facts, the pricing page, the one-set sample on the landing page and the /pricing switch. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { createGateway } from "../hosting/gateway.ts";
import { landingPage } from "../hosting/landing-page.ts";
import { pricingPage } from "../hosting/pricing-page.ts";
import { PLAN_FACTS, PRICING_QUESTIONS, bestYearlySavingPercent, parsePricing, planFact, yearlyPerMonth, yearlySaving } from "../hosting/pricing.ts";
import { sampleSetHtml } from "../hosting/sample-set.ts";

describe("plan facts", () => {
	it("are the approved prices", () => {
		assert.deepEqual(PLAN_FACTS.map((p) => [p.id, p.monthly, p.yearly]), [["trial", 0, null], ["steady", 19, 180], ["daily", 39, 360], ["own_key", 7, 60]]);
	});
	it("count sessions as estimates, and recommend exactly one plan", () => {
		for (const p of PLAN_FACTS.filter((x) => x.id !== "own_key")) assert.match(p.sessions, /^about /);
		assert.equal(planFact("steady").sessions, "about 15 half-hour sessions a month");
		assert.equal(planFact("daily").sessions, "about 30 half-hour sessions a month");
		assert.match(planFact("trial").sessions, /about 4 half-hour sessions/);
		assert.deepEqual(PLAN_FACTS.filter((p) => p.recommended).map((p) => p.id), ["steady"]);
	});
	it("yearly is always cheaper, and the savings are right", () => {
		for (const p of PLAN_FACTS.filter((x) => x.yearly !== null)) assert.ok(p.yearly! < p.monthly * 12, p.id);
		assert.equal(yearlySaving(planFact("steady")), 48);
		assert.equal(yearlySaving(planFact("daily")), 108);
		assert.equal(yearlySaving(planFact("own_key")), 24);
		assert.equal(yearlySaving(planFact("trial")), 0);
		assert.equal(yearlyPerMonth(planFact("steady")), 15);
		assert.equal(yearlyPerMonth(planFact("trial")), null);
		// Own key: $24 of $84 is 28.6%. Rounded down, so the switch never promises more than any plan saves.
		assert.equal(bestYearlySavingPercent(), 28);
		assert.equal(bestYearlySavingPercent([planFact("steady")]), 21);
		assert.equal(bestYearlySavingPercent([planFact("trial")]), 0);
	});
	it("never put dollars of AI or invented claims in plain words", () => {
		const text = JSON.stringify([PLAN_FACTS, PRICING_QUESTIONS]);
		assert.ok(!/testimonial|rated|\d+ ?(learners|users|people)|countdown|limited time|only \d+ left/i.test(text));
		assert.ok(!/charged|we will bill|credit card/i.test(text));
	});
});

describe("RENFY_PRICING", () => {
	it("is off unless it says on", () => {
		assert.equal(parsePricing(undefined), "off");
		assert.equal(parsePricing(""), "off");
		assert.equal(parsePricing("off"), "off");
		assert.equal(parsePricing(" ON "), "on");
		assert.throws(() => parsePricing("yes"), /off or on/);
	});
});

describe("pricing page", () => {
	const html = pricingPage({ signups: "invite", pricing: true, sourceUrl: "https://example.test/src" });
	it("shows every plan with monthly and yearly prices and about-counts", () => {
		for (const t of ["Free trial", "Steady", "Daily", "Own key", "$19", "$180", "$39", "$360", "$7", "$60", "About 15 half-hour sessions a month", "About 30 half-hour sessions a month", "About $15 a month, so you save $48"]) assert.ok(html.includes(t), t);
		assert.match(html, /<span class="tag">A good place to start<\/span>/);
		assert.equal((html.match(/class="pl rec"/g) ?? []).length, 1);
		// A recommendation, not a claim about what other people do.
		assert.ok(!/most people|popular/i.test(html));
	});
	it("does not repeat the session count as a bullet", () => {
		for (const p of PLAN_FACTS) assert.ok(!p.points.some((t) => /session/i.test(t)), p.id);
	});
	it("has a CSS-only monthly and yearly switch, defaulting to monthly", () => {
		assert.match(html, /<input type="radio" name="bill" id="bill-m" value="monthly" checked>/);
		assert.match(html, /<input type="radio" name="bill" id="bill-y" value="yearly">/);
		// The id inside :has() outranks `.pl .per{display:block}`, so a yearly line never shows under Monthly.
		assert.ok(html.includes(".pp:not(:has(#bill-y:checked)) .y,.pp:has(#bill-y:checked) .m{display:none}"));
		assert.match(html, /Yearly <small>save up to 28%<\/small>/);
		assert.ok(!/<script/i.test(html));
	});
	it("explains what happens when tutoring runs out, and answers the plain questions", () => {
		assert.match(html, /You finish the session you are in/);
		assert.match(html, /Tutoring comes back on your date each month, or you can move up a plan/);
		assert.equal((html.match(/<details>/g) ?? []).length, PRICING_QUESTIONS.length);
		for (const q of ["Can I cancel?", "What is a session?", "Which AI teaches me?", "Is my data mine?", "Is the code open?"]) assert.ok(html.includes(q), q);
		assert.match(html, /href="https:\/\/example\.test\/src">Read the source code/);
		assert.ok(!pricingPage({ pricing: true }).includes("Read the source code"));
	});
	it("does not claim a card is charged, and says no card is asked for", () => {
		assert.ok(!/charged|billed|credit card|subscribe now/i.test(html));
		assert.match(html, /No card is asked for when you start/);
	});
	it("sends every plan button into the sign-up flow that RENFY_SIGNUPS allows", () => {
		const hrefs = (h: string) => [...h.matchAll(/<div class="go"><a class="btn big(?: blue)?" href="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]]);
		assert.deepEqual(hrefs(html).map((x) => x[0]), ["/#request", "/#request", "/#request", "/#request"]);
		assert.equal(hrefs(html)[0]![1], "Ask for an invite");
		assert.deepEqual(hrefs(pricingPage({ signups: "open", pricing: true })).map((x) => x[0]), ["/auth/join", "/auth/join", "/auth/join", "/auth/join"]);
		assert.equal(hrefs(pricingPage({ signups: "open", pricing: true }))[0]![1], "Start the free trial");
		assert.equal(hrefs(pricingPage({ signups: "open", trial: false, pricing: true }))[0]![1], "Create an account");
		assert.equal(hrefs(pricingPage({ signups: "closed", pricing: true }))[0]![0], "/auth/sign-in");
	});
	it("has one main landmark, a nav link to itself and no all-caps labels", () => {
		assert.equal((html.match(/<main[ >]/g) ?? []).length, 1);
		assert.match(html, /<a href="\/pricing" aria-current="page">Pricing<\/a>/);
		assert.ok(!/text-transform\s*:\s*uppercase/i.test(html));
	});
});

describe("the landing page sells", () => {
	it("leads with the promise and a Try one set button that scrolls to the sample", () => {
		const html = landingPage({});
		assert.match(html, /<h1>Three sets a day\.<br><em>What you learn stays\.<\/em><\/h1>/);
		assert.match(html, /<a class="btn blue big" href="#try">Try one set<\/a>/);
		assert.match(html, /<section class="sec try" id="try"/);
	});
	it("shows pricing only when the owner switched it on", () => {
		const off = landingPage({});
		assert.ok(!off.includes("/pricing") && !off.includes("Simple prices") && !off.includes("$19"));
		const on = landingPage({ pricing: true });
		assert.ok(on.includes('href="/pricing"') && on.includes("Simple prices") && on.includes("$39"));
		assert.match(on, /class="tz-c rec"/);
		assert.ok(!/most people|popular/i.test(on));
	});
	it("names real screenshots with a dark version, and says they are sample data", () => {
		const html = landingPage({});
		assert.match(html, /srcset="\/site\/app-notebook-dark\.webp"/);
		assert.match(html, /Screenshots on this page use sample data/);
	});
	it("makes up no testimonials, counts or ratings", () => {
		const text = landingPage({ pricing: true }).replace(/<style>[\s\S]*?<\/style>/, "");
		assert.ok(!/testimonial|★|stars?\b|rated|as seen in|trusted by|join \d|\d[\d,]* (learners|users|members)|countdown|spots left|limited time/i.test(text));
	});
});

describe("the one-set sample", () => {
	const html = sampleSetHtml({ href: "/auth/join", label: "Start the free trial" });
	it("has three steps, three answers with a reply each, and a takeaway to reveal", () => {
		for (const id of ["try-learn", "try-recall", "try-done"]) assert.ok(html.includes(`id="${id}"`), id);
		assert.equal((html.match(/name="answer"/g) ?? []).length, 3);
		assert.equal((html.match(/class="ts-reply/g) ?? []).length, 3);
		assert.match(html, /<details class="ts-peek"><summary>Show a takeaway<\/summary>/);
		assert.match(html, /What did you just take away\?/);
		assert.match(html, />Had it</);
		assert.match(html, />Not yet</);
		assert.match(html, /tomorrow, then in 3 days, then 7/);
	});
	it("labels each reply as the tutor's, naming the answer for screen readers and CSS-off reading", () => {
		assert.match(html, /<span class="lead">Tutor<span class="vh">, on the answer Straight away:<\/span><\/span>/);
		assert.match(html, /on the answer A day or so later:/);
		assert.ok(!/If you chose [A-C]\./.test(html), "the answers show no letters");
		assert.match(html, /Pick one to see what the tutor says\./);
	});
	it("says it is a sample and ends with the real call to action", () => {
		assert.match(html, /This is a sample, so nothing here is saved/);
		assert.match(html, /The real tutor adapts to you/);
		assert.match(html, /<a class="ts-btn" href="\/auth\/join">Start the free trial<\/a>/);
	});
	it("works with the keyboard: native radios, a details element and plain links, no script", () => {
		assert.ok(!/<script|onclick|tabindex="-1"/i.test(html));
		assert.match(html, /<a class="ts-btn" href="#try-recall">/);
		assert.match(html, /<a class="ts-btn" href="#try-done">/);
		assert.ok(!/display:none[^}]*}[^]*outline:none/.test(html));
	});
	it("escapes the call to action", () => {
		assert.ok(!sampleSetHtml({ href: `/x"><script>`, label: "<b>" }).includes("<script>"));
	});
});

describe("/pricing over HTTP", () => {
	async function boot(pricing: boolean) {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-price-"));
		const gw = createGateway({ dataDir: dir, ownerEmail: "o@renfy.test", signups: "invite", appDir: path.resolve(import.meta.dirname, "fixtures", "stub-app"), idleMinutes: 30, sharedEnv: {}, sourceUrl: "", setupCode: "pricing-setup-code", pricing });
		await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
		const base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
		const join = await fetch(`${base}/auth/join`, { method: "POST", headers: { origin: base, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: "pricing-setup-code", email: "o@renfy.test", name: "Olive", password: "a long password" }).toString(), redirect: "manual" });
		assert.equal(join.status, 303);
		return { base, stop: async () => { await gw.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
	}
	let on: Awaited<ReturnType<typeof boot>>;
	let off: Awaited<ReturnType<typeof boot>>;
	before(async () => { on = await boot(true); off = await boot(false); });
	after(async () => { await on.stop(); await off.stop(); });

	it("is a public page with the strict no-script policy when switched on", async () => {
		const res = await fetch(`${on.base}/pricing`, { redirect: "manual" });
		assert.equal(res.status, 200);
		assert.match(await res.text(), /Try it free\. Then pick your pace\./);
		assert.ok(!/script-src/.test(res.headers.get("content-security-policy") ?? ""));
		assert.equal(res.headers.get("set-cookie"), null);
		const head = await fetch(`${on.base}/pricing`, { method: "HEAD" });
		assert.equal(head.status, 200);
		assert.equal(await head.text(), "");
		const landing = await (await fetch(`${on.base}/`)).text();
		assert.match(landing, /href="\/pricing"/);
	});
	it("does not exist when off: no page, no teaser, no nav link", async () => {
		const res = await fetch(`${off.base}/pricing`, { redirect: "manual" });
		assert.equal(res.status, 302);
		assert.match(res.headers.get("location") ?? "", /^\/auth\/sign-in/);
		const landing = await (await fetch(`${off.base}/`)).text();
		assert.ok(!landing.includes("/pricing") && !landing.includes("Simple prices"));
	});
	it("serves every picture the new pages name", async () => {
		const pages = [landingPage({ pricing: true }), pricingPage({ pricing: true })].join("\n");
		const names = new Set([...pages.matchAll(/\/site\/([\w.-]+)/g)].map((m) => m[1]!));
		for (const n of names) assert.equal((await fetch(`${on.base}/site/${n}`)).status, 200, n);
	});
});
