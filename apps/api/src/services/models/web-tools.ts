/**
 * Web tools for models other than Claude (Claude has its own server-side search and fetch).
 * web_fetch: a plain page read through the outbound guard, no key and no cost.
 * web_search: only when the learner saved a Tavily, Brave or Exa key; otherwise the model is told it has none.
 * A tool never throws into the turn: every failure comes back as a short sentence the model can use.
 * The search adapters follow LearnHarness's (AGPL-3.0).
 */
import type { SearchEngine } from "@renfy/core/connections";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { rateLimit } from "../../lib/rate-limit.ts";
import { outboundFetch } from "./connections.ts";
import type { ToolSpec } from "./types.ts";

export const WEB_FETCH_TOOL: ToolSpec = {
	name: "web_fetch",
	description: "Fetch a web page and read its text. Use it on the link in the opening message. Public http(s) pages only.",
	schema: { type: "object", properties: { url: { type: "string", description: "The page address, starting with https://." } }, required: ["url"] },
};

export const WEB_SEARCH_TOOL: ToolSpec = {
	name: "web_search",
	description: "Search the web. Returns titles, addresses and short snippets. One search per call.",
	schema: { type: "object", properties: { query: { type: "string", description: "What to search for." } }, required: ["query"] },
};

export const NO_SEARCH_NOTE =
	"\n\n---\n\n## Web tools in this chat\n\nYou have `web_fetch` to read a page. You have no search in this chat: `web_search` is not available, so never call it. If the learner asks you to look something up, say you cannot search and answer from what you know, and say how sure you are.";
export const SEARCH_NOTE = "\n\n---\n\n## Web tools in this chat\n\nYou have `web_fetch` to read a page and `web_search` to look something up, both run by Renfy.";

export interface SearchAccess {
	engine: SearchEngine;
	key: string;
}

const FETCH_PER_HOUR = 60;
const SEARCH_PER_HOUR = 40;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_CHARS = 40_000;
const TIMEOUT_MS = 30_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function htmlToText(html: string): { title: string; text: string } {
	const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
	const body = html
		.replace(/<(script|style|noscript|svg|head|nav|footer)[\s\S]*?<\/\1>/gi, " ")
		.replace(/<!--[\s\S]*?-->/g, " ")
		.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/pre|\/blockquote)[^>]*>/gi, "\n")
		.replace(/<[^>]+>/g, " ")
		.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
			if (e[0] === "#") {
				const n = e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
				return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
			}
			return ENTITIES[e.toLowerCase()] ?? m;
		});
	const text = body
		.split("\n")
		.map((l) => l.replace(/[ \t]+/g, " ").trim())
		.filter(Boolean)
		.join("\n");
	return { title: decodeTitle(title), text };
}

const decodeTitle = (t: string) => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function readCapped(res: Response): Promise<string> {
	if (!res.body) return "";
	const reader = res.body.getReader();
	const parts: Uint8Array[] = [];
	let total = 0;
	while (total < MAX_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value);
		total += value.byteLength;
	}
	void reader.cancel().catch(() => undefined);
	return Buffer.concat(parts).toString("utf8");
}

const truncate = (s: string) => (s.length <= MAX_CHARS ? s : `${s.slice(0, MAX_CHARS)}\n\n[Truncated at ${MAX_CHARS} characters]`);
const fail = (content: string) => ({ content, isError: true as const });
const ok = (content: string) => ({ content, isError: false as const });

async function fetchPage(deps: AppDeps, raw: string) {
	let url: URL;
	try {
		const { assertPublicUrl } = await import("./outbound.ts");
		url = await assertPublicUrl(raw, deps.outbound ?? {});
	} catch (err) {
		return fail(`web_fetch failed: ${err instanceof Error ? err.message : "that address cannot be read"}`);
	}
	try {
		const res = await outboundFetch(deps, { followRedirects: true })(url.toString(), {
			headers: { "user-agent": "Mozilla/5.0 (compatible; RenfyTutor/1.0)", accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) return fail(`web_fetch failed for ${raw}: the page answered with HTTP ${res.status}.`);
		const type = res.headers.get("content-type") ?? "";
		if (/image\/|audio\/|video\/|zip|octet-stream|pdf/.test(type)) return fail(`web_fetch failed for ${raw}: it is not a text page (${type.split(";")[0]}).`);
		const raw2 = await readCapped(res);
		const source = `Source: ${res.url || raw} (HTTP ${res.status})`;
		if (!type.includes("html")) return ok(`${source}\n\n${truncate(raw2)}`);
		const { title, text } = htmlToText(raw2);
		if (!text) return fail(`web_fetch failed for ${raw}: no readable text (the page may need JavaScript).`);
		return ok(`${title ? `# ${title}\n\n` : ""}${source}\n\n---\n\n${truncate(text)}`);
	} catch (err) {
		return fail(`web_fetch failed for ${raw}: ${err instanceof Error ? err.message : "could not be read"}`);
	}
}

interface Hit {
	title: string;
	url: string;
	snippet: string;
}
const flat = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 500);

async function search(deps: AppDeps, access: SearchAccess, query: string): Promise<Hit[]> {
	const f = outboundFetch(deps);
	const signal = AbortSignal.timeout(TIMEOUT_MS);
	if (access.engine === "tavily") {
		const res = await f("https://api.tavily.com/search", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${access.key}` }, body: JSON.stringify({ query, max_results: 5 }), signal });
		if (!res.ok) throw new Error(`Tavily answered with HTTP ${res.status}`);
		const d = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
		return (d.results ?? []).filter((r) => r.url).map((r) => ({ title: flat(r.title || r.url), url: r.url!, snippet: flat(r.content) }));
	}
	if (access.engine === "brave") {
		const u = new URL("https://api.search.brave.com/res/v1/web/search");
		u.searchParams.set("q", query);
		u.searchParams.set("count", "5");
		const res = await f(u.toString(), { headers: { accept: "application/json", "x-subscription-token": access.key }, signal });
		if (!res.ok) throw new Error(`Brave answered with HTTP ${res.status}`);
		const d = (await res.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
		return (d.web?.results ?? []).filter((r) => r.url).map((r) => ({ title: flat(r.title || r.url), url: r.url!, snippet: flat(r.description) }));
	}
	const res = await f("https://api.exa.ai/search", { method: "POST", headers: { "content-type": "application/json", "x-api-key": access.key }, body: JSON.stringify({ query, type: "auto", numResults: 5, contents: { highlights: true } }), signal });
	if (!res.ok) throw new Error(`Exa answered with HTTP ${res.status}`);
	const d = (await res.json()) as { results?: Array<{ title?: string; url?: string; highlights?: string[]; text?: string }> };
	return (d.results ?? []).filter((r) => r.url).map((r) => ({ title: flat(r.title || r.url), url: r.url!, snippet: flat((r.highlights ?? []).join(" ") || r.text) }));
}

export async function runWebTool(deps: AppDeps, userId: string, name: string, input: Record<string, unknown>, access: SearchAccess | null): Promise<{ content: string; isError: boolean }> {
	const now = nowOf(deps);
	if (name === "web_fetch") {
		if (!(await rateLimit(deps.db, `web-fetch:${userId}`, FETCH_PER_HOUR, 3600, now))) return fail("web_fetch failed: too many pages read in the last hour. Carry on without it.");
		return fetchPage(deps, String(input.url ?? ""));
	}
	if (name === "web_search") {
		if (!access) return fail("web_search is not available: there is no search key. Say you cannot search, and answer from what you know.");
		if (!(await rateLimit(deps.db, `web-search:${userId}`, SEARCH_PER_HOUR, 3600, now))) return fail("web_search failed: too many searches in the last hour. Carry on without it.");
		const query = String(input.query ?? "").trim().slice(0, 300);
		if (!query) return fail("web_search failed: write what to search for.");
		try {
			const hits = await search(deps, access, query);
			if (hits.length === 0) return ok("No results.");
			return ok(hits.map((h, i) => `${i + 1}. ${h.title}\n${h.url}\n${h.snippet}`).join("\n\n"));
		} catch (err) {
			return fail(`web_search failed: ${err instanceof Error ? err.message.replace(access.key, "***") : "the search service did not answer"}`);
		}
	}
	return fail(`${name} is not available.`);
}
