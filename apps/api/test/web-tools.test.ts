import { describe, expect, it } from "vitest";
import { htmlToText, runWebTool, WEB_FETCH_TOOL, WEB_SEARCH_TOOL } from "../src/services/models/web-tools.ts";
import { makeTestApp } from "./helpers.ts";

const page = "<html><head><title>Softmax</title><style>.x{}</style></head><body><nav>menu</nav><script>alert(1)</script><h1>Softmax</h1><p>It turns scores into shares &amp; sums to one.</p></body></html>";

describe("htmlToText", () => {
	it("keeps the words, drops scripts and styles, and finds the title", () => {
		const r = htmlToText(page);
		expect(r.title).toBe("Softmax");
		expect(r.text).toContain("It turns scores into shares & sums to one.");
		expect(r.text).not.toContain("alert");
		expect(r.text).not.toContain(".x{}");
	});
});

describe("runWebTool", () => {
	it("fetches a page through the guarded fetch and returns readable text", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const seen: string[] = [];
		t.deps.outbound = { lookup: async () => ["93.184.216.34"], fetch: async (url) => (seen.push(url), new Response(page, { headers: { "content-type": "text/html" } })) };
		const r = await runWebTool(t.deps, me.userId, "web_fetch", { url: "https://example.com/softmax" }, null);
		expect(r.isError).toBe(false);
		expect(r.content).toContain("Source: https://example.com/softmax");
		expect(r.content).toContain("sums to one");
		expect(seen).toEqual(["https://example.com/softmax"]);
	});

	it("refuses private addresses without making a request, and says so plainly", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		let called = false;
		t.deps.outbound = { fetch: async () => ((called = true), new Response("x")) };
		for (const url of ["http://169.254.169.254/latest/meta-data/", "http://127.0.0.1:4000/api/v1/me", "http://localhost/x", "file:///etc/passwd"]) {
			const r = await runWebTool(t.deps, me.userId, "web_fetch", { url }, null);
			expect(r.isError, url).toBe(true);
			expect(r.content).toMatch(/web_fetch failed/);
		}
		expect(called).toBe(false);
	});

	it("truncates a very long page and refuses binary content", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		t.deps.outbound = { lookup: async () => ["93.184.216.34"], fetch: async (url) => (url.endsWith(".png") ? new Response("x", { headers: { "content-type": "image/png" } }) : new Response("word ".repeat(30000), { headers: { "content-type": "text/plain" } })) };
		const long = await runWebTool(t.deps, me.userId, "web_fetch", { url: "https://example.com/long" }, null);
		expect(long.content).toContain("[Truncated");
		const img = await runWebTool(t.deps, me.userId, "web_fetch", { url: "https://example.com/a.png" }, null);
		expect(img.isError).toBe(true);
	});

	it("searches with the learner's own key on Tavily, Brave or Exa", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const calls: Array<{ url: string; init: RequestInit }> = [];
		t.deps.outbound = {
			lookup: async () => ["93.184.216.34"],
			fetch: async (url, init) => {
				calls.push({ url, init: init ?? {} });
				if (url.includes("tavily")) return Response.json({ results: [{ title: "T", url: "https://t.example/a", content: "tavily snippet" }] });
				if (url.includes("brave")) return Response.json({ web: { results: [{ title: "B", url: "https://b.example/a", description: "brave snippet" }] } });
				return Response.json({ results: [{ title: "E", url: "https://e.example/a", highlights: ["exa snippet"] }] });
			},
		};
		const a = await runWebTool(t.deps, me.userId, "web_search", { query: "softmax" }, { engine: "tavily", key: "k-tavily" });
		expect(a.content).toContain("tavily snippet");
		expect(new Headers(calls[0]!.init.headers).get("authorization")).toBe("Bearer k-tavily");
		const b = await runWebTool(t.deps, me.userId, "web_search", { query: "softmax" }, { engine: "brave", key: "k-brave" });
		expect(b.content).toContain("brave snippet");
		expect(new Headers(calls[1]!.init.headers).get("x-subscription-token")).toBe("k-brave");
		const e = await runWebTool(t.deps, me.userId, "web_search", { query: "softmax" }, { engine: "exa", key: "k-exa" });
		expect(e.content).toContain("exa snippet");
		expect(new Headers(calls[2]!.init.headers).get("x-api-key")).toBe("k-exa");
		expect(JSON.stringify([a, b, e])).not.toContain("k-tavily");
	});

	it("tells the model plainly when there is no search key", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const r = await runWebTool(t.deps, me.userId, "web_search", { query: "x" }, null);
		expect(r.isError).toBe(true);
		expect(r.content).toMatch(/no search/i);
	});

	it("limits how much one learner can fetch in an hour", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		t.deps.outbound = { lookup: async () => ["93.184.216.34"], fetch: async () => new Response("ok", { headers: { "content-type": "text/plain" } }) };
		let last = { isError: false, content: "" };
		for (let i = 0; i < 65; i++) last = await runWebTool(t.deps, me.userId, "web_fetch", { url: "https://example.com/p" }, null);
		expect(last.isError).toBe(true);
		expect(last.content).toMatch(/too many|limit/i);
	});

	it("defines both tools with the same names Claude's own tools use", () => {
		expect(WEB_FETCH_TOOL.name).toBe("web_fetch");
		expect(WEB_SEARCH_TOOL.name).toBe("web_search");
	});
});
