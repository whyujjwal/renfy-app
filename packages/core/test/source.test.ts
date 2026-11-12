import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SOURCE_COOKIE, decodeSource, encodeSource, keepsOver, mediumOfHost, sourceFrom, sourceFromCookieHeader } from "../src/source.ts";

const land = (search: string, referrer: string, path = "/") => sourceFrom({ search, referrer, host: "renfy.org", path });

describe("where a visitor came from", () => {
	it("knows search engines, AI assistants and social sites apart", () => {
		assert.equal(mediumOfHost("www.google.co.uk"), "search");
		assert.equal(mediumOfHost("duckduckgo.com"), "search");
		assert.equal(mediumOfHost("gemini.google.com"), "ai");
		assert.equal(mediumOfHost("chatgpt.com"), "ai");
		assert.equal(mediumOfHost("www.perplexity.ai"), "ai");
		assert.equal(mediumOfHost("old.reddit.com"), "social");
		assert.equal(mediumOfHost("someblog.example"), "referral");
		assert.equal(mediumOfHost("notgoogle.example"), "referral");
	});

	it("uses the linking site when the link has no tag", () => {
		assert.deepEqual(land("", "https://www.google.com/search?q=learn+python", "/learn/python"), { source: "google.com", medium: "search", campaign: "", landing: "/learn/python" });
		assert.deepEqual(land("", "https://news.ycombinator.com/item?id=1"), { source: "news.ycombinator.com", medium: "social", campaign: "", landing: "/" });
	});

	it("lets a tagged link win, and still recognises an assistant's own tag", () => {
		assert.deepEqual(land("?utm_source=Newsletter&utm_campaign=Launch+Week", "https://mail.example.com/"), { source: "newsletter", medium: "campaign", campaign: "launch week", landing: "/" });
		assert.equal(land("?utm_source=chatgpt.com", "").medium, "ai");
		assert.equal(land("?ref=producthunt.com", "").medium, "social");
	});

	it("calls it direct with no tag and no outside site", () => {
		assert.deepEqual(land("", ""), { source: "direct", medium: "direct", campaign: "", landing: "/" });
		assert.equal(land("", "https://renfy.org/pricing").source, "direct");
		assert.equal(land("", "https://www.renfy.org/pricing").source, "direct");
		assert.equal(land("", "not a url").source, "direct");
	});

	it("keeps the first known source, and lets a known one replace a direct visit", () => {
		const direct = land("", "");
		const search = land("", "https://www.google.com/");
		const assistant = land("?utm_source=chatgpt.com", "");
		assert.equal(keepsOver(null, direct), false);
		assert.equal(keepsOver(direct, search), false);
		assert.equal(keepsOver(direct, direct), true);
		assert.equal(keepsOver(search, assistant), true);
		assert.equal(keepsOver(search, direct), true);
	});

	it("survives the cookie round trip", () => {
		const s = land("?utm_campaign=spring", "https://www.bing.com/", "/learn/sql");
		assert.deepEqual(decodeSource(encodeURIComponent(encodeSource(s))), s);
		assert.deepEqual(sourceFromCookieHeader(`theme=dark; ${SOURCE_COOKIE}=${encodeURIComponent(encodeSource(s))}; other=1`), s);
	});

	it("cleans whatever a visitor puts in the cookie", () => {
		const forged = decodeSource(encodeURIComponent("s=<script>alert(1)</script>&m=nonsense&c=" + "x".repeat(100) + "&l=javascript:alert(1)"));
		assert.deepEqual(forged, { source: "scriptalert1script", medium: "referral", campaign: "x".repeat(80), landing: "/" });
		assert.equal(decodeSource(""), null);
		assert.equal(decodeSource("s="), null);
		assert.equal(decodeSource("%E0%A4%A"), null);
		assert.equal(decodeSource("s=a&" + "c=".padEnd(700, "y")), null);
		assert.equal(sourceFromCookieHeader(null), null);
		assert.equal(sourceFromCookieHeader("theme=dark"), null);
	});
});
