/**
 * Where a sign-up came from. The web app notes it once, on a visitor's first
 * public page, in a small first-party cookie. The API reads that cookie when the
 * account is created and keeps it on the "signed_up" event, so the admin app can
 * show which channels bring learners. No identifier is stored: only the source,
 * what kind of source it is, a campaign name and the first page seen.
 *
 * No imports: the web app, the API and the tests all load this file.
 */
export const SOURCE_COOKIE = "renfy_src";
export const SOURCE_COOKIE_DAYS = 30;

export const SOURCE_MEDIUMS = ["search", "ai", "social", "referral", "campaign", "direct"] as const;
export type SourceMedium = (typeof SOURCE_MEDIUMS)[number];

export interface SignupSource {
	/** A site ("google.com", "chatgpt.com"), a tag from a link ("newsletter"), or "direct". */
	source: string;
	medium: SourceMedium;
	/** utm_campaign from the link, or "". */
	campaign: string;
	/** The first page the visitor saw, as a path ("/learn/javascript"). */
	landing: string;
}

/** AI assistants that send people to sites. Checked before search, because gemini.google.com is both. */
const AI_HOSTS = ["chatgpt.com", "chat.openai.com", "openai.com", "perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com", "you.com", "phind.com", "poe.com", "meta.ai", "grok.com", "chat.mistral.ai", "chat.deepseek.com"];
/** Search engines. A name ending in a dot matches any country address ("google." covers google.co.uk). */
const SEARCH_HOSTS = ["google.", "bing.com", "duckduckgo.com", "yahoo.", "ecosia.org", "search.brave.com", "kagi.com", "yandex.", "baidu.com", "startpage.com"];
const SOCIAL_HOSTS = ["reddit.com", "x.com", "twitter.com", "t.co", "news.ycombinator.com", "youtube.com", "youtu.be", "linkedin.com", "lnkd.in", "facebook.com", "instagram.com", "threads.net", "tiktok.com", "bsky.app", "discord.com", "producthunt.com", "github.com", "lobste.rs", "medium.com", "substack.com", "dev.to"];

function matches(host: string, list: readonly string[]): boolean {
	return list.some((d) => (d.endsWith(".") ? host.startsWith(d) || host.includes(`.${d}`) : host === d || host.endsWith(`.${d}`)));
}

/** What kind of place a site is. Anything unknown is a plain referral. */
export function mediumOfHost(host: string): SourceMedium {
	const h = host.toLowerCase().replace(/^www\./, "");
	if (!h) return "direct";
	if (matches(h, AI_HOSTS)) return "ai";
	if (matches(h, SEARCH_HOSTS)) return "search";
	if (matches(h, SOCIAL_HOSTS)) return "social";
	return "referral";
}

/** Lower-case, a short safe alphabet, at most `max` characters. The cookie is the visitor's to edit, so nothing else gets through. */
function clean(value: string | null | undefined, max = 80): string {
	return (value ?? "")
		.toLowerCase()
		.replace(/[^a-z0-9._\- ]+/g, "")
		.trim()
		.slice(0, max);
}

/** A path on this site. Doubled leading slashes are collapsed so it can never read as another site's address. */
function cleanPath(value: string | null | undefined): string {
	const text = (value ?? "")
		.replace(/[^A-Za-z0-9/_\-.@]+/g, "")
		.replace(/^\/+/, "/")
		.slice(0, 120);
	return text.startsWith("/") ? text : "/";
}

function hostOf(url: string | null | undefined): string {
	try {
		return new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, "");
	} catch {
		return "";
	}
}

/**
 * Work out the source from the first page a visitor lands on.
 * A tagged link (utm_source, or ref) wins; then the site that linked here; else "direct".
 */
export function sourceFrom(input: { search: string; referrer: string; host: string; path: string }): SignupSource {
	const query = new URLSearchParams(input.search);
	const tag = clean(query.get("utm_source") ?? query.get("ref"));
	const campaign = clean(query.get("utm_campaign"));
	const landing = cleanPath(input.path);
	if (tag) {
		// Assistants and search engines tag their own links (ChatGPT adds utm_source=chatgpt.com), so recognise them here too.
		const known = mediumOfHost(tag);
		return { source: tag, medium: known === "referral" || known === "direct" ? "campaign" : known, campaign, landing };
	}
	const from = clean(hostOf(input.referrer));
	const own = input.host.toLowerCase().replace(/^www\./, "");
	if (from && from !== own) return { source: from, medium: mediumOfHost(from), campaign, landing };
	return { source: "direct", medium: "direct", campaign, landing };
}

/**
 * Whether the source already noted should stay when a visitor arrives again.
 * The first known source wins; a "direct" note gives way to a later known one.
 */
export function keepsOver(noted: SignupSource | null, arriving: SignupSource): boolean {
	if (!noted) return false;
	return noted.medium !== "direct" || arriving.medium === "direct";
}

/** The cookie's value. Short keys keep it small. */
export function encodeSource(s: SignupSource): string {
	return new URLSearchParams({ s: s.source, m: s.medium, c: s.campaign, l: s.landing }).toString();
}

/** Read a cookie value back. Anything malformed or empty gives null, and every field is cleaned again. */
export function decodeSource(raw: string | null | undefined): SignupSource | null {
	if (!raw || raw.length > 600) return null;
	let text = raw;
	try {
		text = decodeURIComponent(raw);
	} catch {
		return null;
	}
	const q = new URLSearchParams(text);
	const source = clean(q.get("s"));
	if (!source) return null;
	const medium = q.get("m") ?? "";
	return {
		source,
		medium: (SOURCE_MEDIUMS as readonly string[]).includes(medium) ? (medium as SourceMedium) : "referral",
		campaign: clean(q.get("c")),
		landing: cleanPath(q.get("l")),
	};
}

/** Find the source cookie in a request's Cookie header. */
export function sourceFromCookieHeader(header: string | null | undefined): SignupSource | null {
	for (const part of (header ?? "").split(";")) {
		const i = part.indexOf("=");
		if (i > 0 && part.slice(0, i).trim() === SOURCE_COOKIE) return decodeSource(part.slice(i + 1).trim());
	}
	return null;
}
