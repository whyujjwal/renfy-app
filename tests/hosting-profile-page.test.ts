/** The public profile page on the gateway: served to strangers, escaped, identical 404s, limited. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { createGateway } from "../hosting/gateway.ts";
import { MAX_PROFILE_BYTES, checkPublicProfile, dayIn, noProfilePage, profilePage, readPublicProfile, type PublicProfileData } from "../hosting/profile-page.ts";

const sample: PublicProfileData = {
	version: 1,
	builtOn: "2026-11-10",
	name: "Ujjwal",
	bio: "Learning in public.",
	since: "2026-03",
	hoursPerWeek: 5.2,
	topics: [
		{ name: "Python basics", strength: 0.8, marker: 0.6, label: "solid", fadesOn: "2026-12-01", track: 0, sections: 4 },
		{ name: "SQL joins", strength: 0.3, marker: null, label: "building", fadesOn: null, track: 1, sections: 2 },
	],
	moreTopics: 3,
	calibration: "Fairly well calibrated: when I say I'm very sure, I'm right about 6 times in 10.",
	tracks: [{ title: "Python", done: 3, total: 10, line: "About 2 sections a week lately.", lastActiveOn: "2026-11-08" }],
	map: true,
	takeaways: [{ text: "Joins keep rows that match.", section: "Joins", on: "2026-11-05" }],
	days: [{ day: "2026-11-09", level: 2 }, { day: "2026-11-05", level: 1 }],
};
const NASTY = `<script>alert(1)</script> "q" & 'a'`;

describe("profilePage", () => {
	it("renders the blocks that are present", () => {
		const html = profilePage(sample, "2026-11-10", "ujjwal");
		assert.match(html, /What I know, and how well it has stuck/);
		assert.match(html, /Python basics/);
		assert.match(html, /Solid/);
		assert.match(html, /Building/);
		assert.match(html, /class="tick"/);
		assert.match(html, /About 5 hours a week\./);
		assert.match(html, /Showed up 2 of the last 21 days\./);
		assert.match(html, /and 3 more/);
		assert.match(html, /Made with <a href="\/">Renfy<\/a>/);
		assert.match(html, /<meta name="robots" content="noindex">/);
		assert.ok(!/<script|\son[a-z]+=|https?:\/\//i.test(html));
	});
	it("a topic past its fade day reads Fading, but a just-started one does not", () => {
		const t = sample.topics![0]!;
		assert.match(profilePage({ ...sample, topics: [{ ...t, fadesOn: "2026-11-01" }] }, "2026-11-10", "u"), /Fading/);
		assert.ok(!/Fading/.test(profilePage({ ...sample, topics: [{ ...t, label: "just-started", fadesOn: "2026-11-01" }] }, "2026-11-10", "u")));
	});
	it("a stale file drops the hours line and old tracks", () => {
		const html = profilePage({ ...sample, builtOn: "2026-10-01", tracks: [{ ...sample.tracks![0]!, lastActiveOn: "2026-09-01" }] }, "2026-11-10", "u");
		assert.ok(!/hours a week/.test(html));
		assert.ok(!/In the gym right now/.test(html));
	});
	it("leaves out absent optional blocks", () => {
		const html = profilePage({ version: 1, builtOn: "2026-11-10", name: "Bare", bio: "", since: null, hoursPerWeek: null }, "2026-11-10", "bare");
		assert.match(html, /Bare/);
		for (const gone of ["What I know", "My map", "In the gym right now", "In my own words", "Showing up", "Showed up", "hours a week", "Training here"]) assert.ok(!html.includes(gone), gone);
	});
	it("escapes every string", () => {
		const bad = checkPublicProfile({
			...sample,
			name: NASTY,
			bio: NASTY,
			calibration: NASTY,
			topics: [{ ...sample.topics![0]!, name: NASTY }],
			tracks: [{ ...sample.tracks![0]!, title: NASTY, line: NASTY }],
			takeaways: [{ text: NASTY, section: NASTY, on: null }],
		})!;
		const html = profilePage(bad, "2026-11-10", "u");
		assert.ok(!html.includes("<script>alert(1)"));
		assert.ok(!html.includes('"q"'));
		assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &quot;q&quot; &amp; &#39;a&#39;/);
	});
	it("draws 26 weeks of cells", () => {
		assert.equal((profilePage(sample, "2026-11-10", "u").match(/<i class=/g) ?? []).length, 26 * 7);
	});
});

describe("page wording and the map", () => {
	it("header has the initial, the training month, and the showed-up and hours lines together", () => {
		const html = profilePage(sample, "2026-11-10", "ujjwal");
		assert.match(html, /<span class="initial" aria-hidden="true">U<\/span>/);
		assert.match(html, /Training here since March 2026\./);
		assert.match(html, /Showed up 2 of the last 21 days\. About 5 hours a week\./);
		assert.match(html, /In the gym right now/);
		assert.match(html, /In my own words/);
		assert.match(html, /My map/);
		assert.match(html, /Joins<\/p>|Joins · 5 days ago/);
	});
	it("the initial is escaped", () => {
		assert.match(profilePage({ ...sample, name: "<b>" }, "2026-11-10", "u"), /class="initial" aria-hidden="true">&lt;<\/span>/);
	});
	it("takeaway dates are relative", () => {
		const html = profilePage({ ...sample, takeaways: [{ text: "a", section: "S", on: "2026-11-10" }, { text: "b", section: "S", on: "2026-11-09" }, { text: "c", section: "S", on: "2026-10-01" }] }, "2026-11-10", "u");
		assert.match(html, /S · today/);
		assert.match(html, /S · yesterday/);
		assert.match(html, /S · 5 weeks ago/);
	});
	it("the map has one row per track, a size class, a label class and an accessible name per dot", () => {
		const topics = [
			{ name: "A", strength: 0.9, marker: null, label: "solid" as const, fadesOn: null, track: 0, sections: 1, trackName: "Python <x>" },
			{ name: 'B"', strength: 0.5, marker: null, label: "building" as const, fadesOn: null, track: 0, sections: 4, trackName: "Python <x>" },
			{ name: "C", strength: 0.2, marker: null, label: "solid" as const, fadesOn: "2026-11-01", track: 1, sections: 9 },
			{ name: "D", strength: 0, marker: null, label: "just-started" as const, fadesOn: null, track: 1, sections: 3 },
		];
		const html = profilePage(checkPublicProfile({ ...sample, topics })!, "2026-11-10", "u");
		assert.equal((html.match(/class="trk"/g) ?? []).length, 2);
		assert.match(html, /<p>Python &lt;x&gt;<\/p>/);
		assert.match(html, /class="d s1 solid"[^>]*aria-label="A: Solid"/);
		assert.match(html, /class="d s2 building"[^>]*aria-label="B&quot;: Building"/);
		assert.match(html, /class="d s3 fading"[^>]*aria-label="C: Fading"/);
		assert.match(html, /class="d s2 just-started"/);
		assert.ok(html.indexOf(">A:") < 0 && html.indexOf('aria-label="A: Solid"') < html.indexOf('aria-label="B&quot;: Building"'));
	});
	it("a hostile number or string in a style field is clamped or dropped, never printed", () => {
		const topics = [
			{ name: "x", strength: 1e99, marker: 1e99, label: "solid", fadesOn: null, track: 0, sections: 1 },
			{ name: "y", strength: "50%;background:url(x)", marker: 0.5, label: "solid", fadesOn: null, track: 0, sections: 1 },
			{ name: "z", strength: 0.5, marker: "9px;x:url(y)", label: "solid", fadesOn: null, track: 0, sections: 1 },
			{ name: "w", strength: -5, marker: -1e99, label: "solid", fadesOn: null, track: 0, sections: 1 },
		];
		const html = profilePage(checkPublicProfile({ ...sample, topics })!, "2026-11-10", "u");
		assert.ok(!html.includes("url("));
		assert.ok(!html.includes("1e+99") && !html.includes("1e99"));
		assert.match(html, /style="width:100\.0%"/);
		assert.match(html, /style="width:0\.0%"/);
		for (const m of html.matchAll(/style="([^"]*)"/g)) assert.match(m[1]!, /^(width|left):\d{1,3}\.\d%$/);
		assert.ok(html.includes(">z<") && !html.includes(">y<"));
	});
});

describe("checkPublicProfile", () => {
	it("strips bidi and zero-width characters and counts code points", () => {
		const p = checkPublicProfile({ ...sample, name: "Ev\u202Eil\u200B\uFEFF\u2066x\u2069" })!;
		assert.equal(p.name, "Evilx");
		assert.equal(checkPublicProfile({ ...sample, name: "a\u061Cb\u2060c\u2064d\u00ADe" })!.name, "abcde");
		assert.equal(checkPublicProfile({ ...sample, name: "\u2060".repeat(500) + "ok" })!.name, "ok");
		const long = "😀".repeat(200);
		const q = checkPublicProfile({ ...sample, topics: [{ ...sample.topics![0]!, name: long + "x" }], takeaways: [{ text: "t".repeat(600), section: long + "x", on: null }], tracks: [{ title: long + "x", done: 1, total: 2, line: long + "x", lastActiveOn: null }] })!;
		assert.equal(Array.from(q.topics![0]!.name).length, 200);
		assert.equal(Array.from(q.tracks![0]!.title).length, 200);
		assert.equal(Array.from(q.tracks![0]!.line).length, 200);
		assert.equal(Array.from(q.takeaways![0]!.section).length, 200);
		assert.equal(q.takeaways![0]!.text.length, 500);
	});
	it("refuses non-objects, other versions and bad dates", () => {
		for (const v of [null, 5, "x", [], {}, { ...sample, version: 2 }, { ...sample, builtOn: "2026-02-31" }, { ...sample, builtOn: 5 }]) assert.equal(checkPublicProfile(v), null);
	});
	it("drops wrong-typed and absurd values instead of throwing", () => {
		const p = checkPublicProfile({
			...sample,
			name: 5,
			bio: "x".repeat(100000),
			hoursPerWeek: 1e99,
			since: "<b>",
			topics: [null, 5, { name: "ok", strength: 9, marker: "x", label: "solid", fadesOn: "nope", track: -4, sections: 1e99 }, { name: "bad", strength: 0.5, label: "evil" }, ...Array(50).fill(sample.topics![0])],
			tracks: "nope",
			takeaways: [{ text: 7 }],
			days: [{ day: "2026-11-09", level: 9 }, { day: "x", level: 1 }],
			extra: "ignored",
		})!;
		assert.equal(p.name, "");
		assert.equal(p.bio.length, 600);
		assert.equal(p.hoursPerWeek, 168);
		assert.equal(p.since, null);
		assert.equal(p.topics!.length, 9);
		assert.deepEqual(p.topics![0], { name: "ok", strength: 1, marker: null, label: "solid", fadesOn: null, track: 0, sections: 10000 });
		assert.equal(p.tracks, undefined);
		assert.equal(p.takeaways, undefined);
		assert.deepEqual(p.days, []);
		assert.ok(!("extra" in p));
	});
});

describe("readPublicProfile", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-pp-"));
	after(() => fs.rmSync(dir, { recursive: true, force: true }));
	it("reads a good file and refuses missing, malformed, oversized and symlinked ones", () => {
		const good = path.join(dir, "good.json");
		fs.writeFileSync(good, JSON.stringify(sample));
		assert.equal(readPublicProfile(good, dir)?.name, "Ujjwal");
		assert.equal(readPublicProfile(path.join(dir, "missing.json")), null);
		const broken = path.join(dir, "broken.json");
		fs.writeFileSync(broken, "{nope");
		assert.equal(readPublicProfile(broken), null);
		const big = path.join(dir, "big.json");
		fs.writeFileSync(big, JSON.stringify({ ...sample, bio: "x".repeat(MAX_PROFILE_BYTES) }));
		assert.equal(readPublicProfile(big), null);
		const link = path.join(dir, "link.json");
		fs.symlinkSync(good, link);
		assert.equal(readPublicProfile(link), null);
		assert.equal(readPublicProfile(dir), null);
	});
	it("refuses a file that is reached through a linked folder out of the root", () => {
		const inside = path.join(dir, "inside");
		const outside = path.join(dir, "outside");
		fs.mkdirSync(inside);
		fs.mkdirSync(outside);
		fs.writeFileSync(path.join(outside, "public.json"), JSON.stringify(sample));
		fs.symlinkSync(outside, path.join(inside, "profile"));
		assert.equal(readPublicProfile(path.join(inside, "profile", "public.json"), inside), null);
	});
});

describe("dayIn", () => {
	it("uses the zone, and UTC for a missing or unknown one", () => {
		const t = new Date("2026-11-10T20:00:00Z");
		assert.equal(dayIn("Asia/Kolkata", t), "2026-11-11");
		assert.equal(dayIn(undefined, t), "2026-11-10");
		assert.equal(dayIn("Not/AZone", t), "2026-11-10");
	});
});

describe("gateway /@name", () => {
	let dataDir = "";
	let gw: ReturnType<typeof createGateway>;
	let base = "";
	const SETUP = "test-setup-code-1234";
	const PW = "a long password";
	let cookie = "";
	const ids: Record<string, string> = {};

	const raw = (url: string, method = "GET", headers: Record<string, string> = {}) =>
		new Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
			const u = new URL(base);
			const req = http.request({ host: u.hostname, port: u.port, path: url, method, headers }, (res) => {
				const chunks: Buffer[] = [];
				res.on("data", (c: Buffer) => chunks.push(c));
				res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8"), headers: res.headers }));
			});
			req.on("error", reject);
			req.end();
		});
	const get = (url: string, headers?: Record<string, string>) => raw(url, "GET", headers);
	const publish = (id: string, content: string | object) => {
		const d = path.join(dataDir, "users", id, "data", "profile");
		fs.mkdirSync(d, { recursive: true });
		fs.writeFileSync(path.join(d, "public.json"), typeof content === "string" ? content : JSON.stringify(content));
	};
	const api = async (method: string, url: string, body?: unknown) => {
		const res = await fetch(base + url, { method, headers: { origin: base, cookie, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
		const t = await res.text();
		return { status: res.status, body: t ? JSON.parse(t) : undefined };
	};
	const join = async (email: string, code: string) => {
		const res = await fetch(`${base}/auth/join`, { method: "POST", headers: { origin: base, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, email, name: email, password: PW }).toString(), redirect: "manual" });
		cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
		return res.status;
	};

	before(async () => {
		dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-pp-"));
		gw = createGateway({ dataDir, ownerEmail: "owner@renfy.test", signups: "invite", appDir: path.resolve(import.meta.dirname, "fixtures", "stub-app"), idleMinutes: 30, sharedEnv: {}, sourceUrl: "https://example.test/src", setupCode: SETUP });
		await new Promise<void>((r) => gw.server.listen(0, "127.0.0.1", r));
		base = `http://127.0.0.1:${(gw.server.address() as AddressInfo).port}`;
		assert.equal(await join("owner@renfy.test", SETUP), 303);
		const ownerCookie = cookie;
		for (const [key, handle] of [["ujjwal", "ujjwal"], ["off", "off-person"], ["blocked", "blocked-person"], ["markup", "markup"], ["broken", "broken"], ["big", "big-one"], ["linked", "linked"], ["nofile", "no-file"], ["disabled", "disabled-one"]] as const) {
			cookie = ownerCookie;
			const inv = await api("POST", "/hosting-api/invites", {});
			assert.equal(await join(`${key}@x.test`, inv.body.code), 303);
			ids[key] = (await api("GET", "/hosting-api/me")).body.id;
			assert.equal((await api("PUT", "/hosting-api/profile", { handle })).status, 200);
		}
		cookie = ownerCookie;
		publish(ids.ujjwal!, { ...sample, builtOn: dayIn(undefined), since: "2026-03", tracks: [{ ...sample.tracks![0]!, lastActiveOn: dayIn(undefined) }] });
		publish(ids.blocked!, sample);
		publish(ids.disabled!, sample);
		publish(ids.markup!, { ...sample, builtOn: dayIn(undefined), name: NASTY, bio: NASTY, topics: [{ ...sample.topics![0]!, name: NASTY }], takeaways: [{ text: NASTY, section: NASTY, on: null }] });
		publish(ids.broken!, "{not json");
		publish(ids.big!, JSON.stringify({ ...sample, bio: "x".repeat(MAX_PROFILE_BYTES) }));
		const real = path.join(dataDir, "elsewhere.json");
		fs.writeFileSync(real, JSON.stringify(sample));
		fs.mkdirSync(path.join(dataDir, "users", ids.linked!, "data", "profile"), { recursive: true });
		fs.symlinkSync(real, path.join(dataDir, "users", ids.linked!, "data", "profile", "public.json"));
		// owner switches one person's profile off and one account off
		assert.equal((await api("PATCH", `/hosting-api/members/${ids.blocked}`, { profileBlocked: true })).status, 200);
		assert.equal((await api("PATCH", `/hosting-api/members/${ids.disabled}`, { disabled: true })).status, 200);
	});
	after(async () => {
		await gw.close();
		fs.rmSync(dataDir, { recursive: true, force: true });
	});

	it("a public profile is served without signing in", async () => {
		const res = await get("/@ujjwal");
		assert.equal(res.status, 200);
		assert.equal(res.headers["cache-control"], "public, max-age=300");
		assert.equal(res.headers["content-security-policy"], "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
		assert.equal(res.headers["x-robots-tag"], "noindex");
		assert.equal(res.headers["x-content-type-options"], "nosniff");
		assert.equal(res.headers["set-cookie"], undefined);
		assert.equal(res.headers.vary, undefined);
		assert.match(res.body, /What I know, and how well it has stuck/);
		assert.match(res.body, /noindex/);
		assert.ok(!res.body.includes("<script"));
	});
	it("capitals find the same page", async () => assert.equal((await get("/@Ujjwal")).body, (await get("/@ujjwal")).body));
	it("a signed-in visitor, or one with a junk cookie, gets the same bytes and no cookie", async () => {
		const anon = await get("/@ujjwal");
		for (const c of [cookie, "renfy_session=junk"]) {
			const r = await get("/@ujjwal", { cookie: c });
			assert.equal(r.status, 200);
			assert.equal(r.body, anon.body);
			assert.deepEqual({ ...r.headers, date: "" }, { ...anon.headers, date: "" });
		}
	});
	it("HEAD has the headers and no body", async () => {
		const get1 = await get("/@ujjwal");
		const head = await raw("/@ujjwal", "HEAD");
		assert.equal(head.status, 200);
		assert.equal(head.body, "");
		assert.equal(head.headers["content-length"], get1.headers["content-length"]);
		assert.equal(head.headers["cache-control"], "public, max-age=300");
		const head404 = await raw("/@nobody", "HEAD");
		assert.equal(head404.status, 404);
		assert.equal(head404.body, "");
	});
	it("other methods are refused", async () => {
		const r = await raw("/@ujjwal", "POST");
		assert.equal(r.status, 405);
		assert.equal(r.headers["set-cookie"], undefined);
	});
	it("unknown, switched off, blocked, disabled, broken, huge, linked and odd names look identical, byte for byte", async () => {
		const urls = ["/@nobody", "/@off-person", "/@blocked-person", "/@disabled-one", "/@no-file", "/@broken", "/@big-one", "/@linked", "/@../x", "/@api", "/@" + "a".repeat(31), "/@", "/@a/b", "/@%2e%2e", "/@ujjwal/extra", "/@ujjwal%00"];
		const results = await Promise.all(urls.map((u) => get(u)));
		const first = results[0]!;
		assert.equal(first.status, 404);
		assert.match(first.body, /No profile here/);
		for (const [i, r] of results.entries()) {
			assert.equal(r.status, 404, urls[i]);
			assert.equal(r.body, first.body, urls[i]);
			assert.deepEqual({ ...r.headers, date: "" }, { ...first.headers, date: "" }, urls[i]);
		}
		assert.equal(first.headers["x-robots-tag"], "noindex");
		assert.equal(first.headers["cache-control"], "no-store");
	});
	it("markup in a name, bio, topic or takeaway is escaped", async () => {
		const res = await get("/@markup");
		assert.equal(res.status, 200);
		assert.ok(!res.body.includes("<script>alert(1)"));
		assert.match(res.body, /&lt;script&gt;alert\(1\)/);
	});
	it("the sign-in gate still guards everything else", async () => {
		const r = await get("/settings");
		assert.equal(r.status, 302);
		assert.equal(r.headers["cache-control"], "no-store");
	});
});

describe("gateway /@name rate limit", () => {
	it("exactly 60 requests a minute pass and the 61st is refused", async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-gw-rl-"));
		const g = createGateway({ dataDir: dir, ownerEmail: "owner@renfy.test", signups: "invite", appDir: path.resolve(import.meta.dirname, "fixtures", "stub-app"), idleMinutes: 30, sharedEnv: {}, sourceUrl: "https://example.test/src", setupCode: "test-setup-code-1234" });
		await new Promise<void>((r) => g.server.listen(0, "127.0.0.1", r));
		const url = `http://127.0.0.1:${(g.server.address() as AddressInfo).port}/@nobody`;
		try {
			for (let i = 1; i <= 60; i++) assert.equal((await fetch(url)).status, 404, `request ${i}`);
			const blocked = await fetch(url);
			assert.equal(blocked.status, 429);
			assert.equal(blocked.headers.get("retry-after"), "60");
			assert.equal((await fetch(url)).status, 429);
		} finally {
			await g.close();
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});
});
