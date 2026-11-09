import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guardedFetch, isBlockedAddress } from "../src/agent/tools/net-guard.ts";

describe("isBlockedAddress", () => {
	const blocked = [
		"0.0.0.0", "0.1.2.3", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.127.255.255", "127.0.0.1", "127.8.8.8",
		"169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "224.0.0.1", "239.255.255.255", "240.0.0.1",
		"255.255.255.255", "::", "::1", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "ff02::1", "::ffff:127.0.0.1",
		"::ffff:10.1.2.3", "::ffff:7f00:1", "0:0:0:0:0:ffff:192.168.0.1",
	];
	for (const ip of blocked) it(`blocks ${ip}`, () => assert.equal(isBlockedAddress(ip), true));
	const allowed = ["93.184.216.34", "2606:4700::1", "8.8.8.8", "100.63.255.255", "100.128.0.1", "172.15.0.1", "172.32.0.1", "169.253.0.1", "::ffff:93.184.216.34"];
	for (const ip of allowed) it(`allows ${ip}`, () => assert.equal(isBlockedAddress(ip), false));
	it("blocks anything that is not an address", () => assert.equal(isBlockedAddress("not-an-ip"), true));
});

function deps(table: Record<string, string[]>, responses: Array<Response | ((url: string) => Response)>) {
	const fetched: Array<{ url: string; init?: RequestInit }> = [];
	return {
		fetched,
		deps: {
			lookup: async (host: string) => {
				const list = table[host];
				if (!list) throw new Error(`ENOTFOUND ${host}`);
				return list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
			},
			fetch: (async (url: string | URL | Request, init?: RequestInit) => {
				fetched.push({ url: String(url), init });
				const next = responses.shift();
				if (!next) throw new Error("no more responses");
				return typeof next === "function" ? next(String(url)) : next;
			}) as typeof fetch,
		},
	};
}
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

describe("guardedFetch", () => {
	it("fetches a public host with redirect: manual", async () => {
		const t = deps({ "example.com": ["93.184.216.34"] }, [new Response("ok")]);
		const res = await guardedFetch("https://example.com/a", { headers: { a: "b" } }, t.deps);
		assert.equal(await res.text(), "ok");
		assert.equal(t.fetched[0]?.init?.redirect, "manual");
	});
	it("refuses non-http schemes", async () => {
		const t = deps({}, []);
		await assert.rejects(guardedFetch("file:///etc/hosts", undefined, t.deps), /http/i);
		assert.equal(t.fetched.length, 0);
	});
	it("refuses IP literals in private ranges without a lookup", async () => {
		const t = deps({}, []);
		await assert.rejects(guardedFetch("http://127.0.0.1:3000/api/x", undefined, t.deps), /Blocked: 127\.0\.0\.1 is a private network address\./);
		await assert.rejects(guardedFetch("http://[::1]/", undefined, t.deps), /private network address/);
		await assert.rejects(guardedFetch("http://[::ffff:10.0.0.1]/", undefined, t.deps), /private network address/);
		assert.equal(t.fetched.length, 0);
	});
	it("refuses a hostname when any resolved address is blocked", async () => {
		const t = deps({ "evil.test": ["93.184.216.34", "10.0.0.5"] }, [new Response("no")]);
		await assert.rejects(guardedFetch("https://evil.test/", undefined, t.deps), /Blocked: evil\.test is a private network address\./);
		assert.equal(t.fetched.length, 0);
	});
	it("blocks a redirect to http://127.0.0.1/", async () => {
		const t = deps({ "example.com": ["93.184.216.34"] }, [redirect("http://127.0.0.1/"), new Response("secret")]);
		await assert.rejects(guardedFetch("https://example.com/", undefined, t.deps), /Blocked: 127\.0\.0\.1 is a private network address\./);
		assert.equal(t.fetched.length, 1);
	});
	it("follows a safe redirect and re-checks a relative one", async () => {
		const t = deps({ "example.com": ["93.184.216.34"], "other.test": ["2606:4700::1"] }, [redirect("https://other.test/x"), redirect("/y"), new Response("done")]);
		const res = await guardedFetch("https://example.com/", undefined, t.deps);
		assert.equal(await res.text(), "done");
		assert.deepEqual(t.fetched.map((f) => f.url), ["https://example.com/", "https://other.test/x", "https://other.test/y"]);
	});
	it("stops after 5 redirects", async () => {
		const t = deps({ "example.com": ["93.184.216.34"] }, Array.from({ length: 8 }, () => redirect("https://example.com/again")));
		await assert.rejects(guardedFetch("https://example.com/", undefined, t.deps), /too many redirects/i);
		assert.equal(t.fetched.length, 6);
	});
});
