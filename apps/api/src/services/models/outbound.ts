/**
 * Every request the server makes for a learner (their model endpoint, a page the tutor reads, a search
 * service) goes through here. It refuses private, loopback, link-local and cloud-metadata addresses,
 * and it checks the address each connection really reaches: at the name lookup, so a name that points
 * somewhere private is refused, and again on every redirect.
 * The address ranges follow LearnHarness's safe-fetch (AGPL-3.0).
 */
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

const NON_PUBLIC = new BlockList();
for (const [network, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
] as const) NON_PUBLIC.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
	["::", 128],
	["::1", 128],
	["64:ff9b::", 96],
	["64:ff9b:1::", 48],
	["100::", 64],
	["2001:db8::", 32],
	["2002::", 16],
	["fc00::", 7],
	["fe80::", 10],
	["ff00::", 8],
] as const) NON_PUBLIC.addSubnet(network, prefix, "ipv6");

/** True when an IP address is on the public internet. IPv4-mapped IPv6 is judged as the IPv4 address it carries. */
export function isPublicAddress(address: string): boolean {
	const bare = address.replace(/^\[|\]$/g, "");
	const mapped = bare.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i)?.[1];
	const ip = mapped ?? bare;
	const family = isIP(ip);
	if (family === 4) return !NON_PUBLIC.check(ip, "ipv4");
	if (family === 6) return !NON_PUBLIC.check(ip, "ipv6");
	return false;
}

export class BlockedAddressError extends Error {
	constructor(message = "That address is private or local, so Renfy cannot reach it. Use a public address.") {
		super(message);
		this.name = "BlockedAddressError";
	}
}

export interface GuardOptions {
	/** Decides whether an address may be reached. Tests loosen it; production never does. */
	isAllowed?: (address: string) => boolean;
	/** Resolves a name to its addresses. Tests fake DNS with it. */
	lookup?: (host: string) => Promise<string[]>;
	/** Follow redirects, checking each hop. Off for model endpoints. */
	followRedirects?: boolean;
	/** Stop after this long, in milliseconds. */
	timeoutMs?: number;
}

const MAX_REDIRECTS = 5;

async function resolveAll(host: string, opts: GuardOptions): Promise<string[]> {
	if (opts.lookup) return opts.lookup(host);
	const rows = await dns.promises.lookup(host, { all: true, verbatim: true });
	return rows.map((r) => r.address);
}

/** Checks a URL before any request: scheme, no embedded sign-in, and every address it points at is public. */
export async function assertPublicUrl(raw: string, opts: GuardOptions = {}): Promise<URL> {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error("That is not a web address. Write it in full, starting with https://.");
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("The address must start with http:// or https://.");
	if (url.username || url.password) throw new Error("Leave sign-in details out of the address. Put the key in the key field.");
	const allowed = opts.isAllowed ?? isPublicAddress;
	const host = url.hostname.replace(/^\[|\]$/g, "");
	if (isIP(host)) {
		if (!allowed(host)) throw new BlockedAddressError();
		return url;
	}
	if (host === "localhost" || /\.(localhost|local|internal|localdomain)$/i.test(host)) throw new BlockedAddressError();
	let addresses: string[];
	try {
		addresses = await resolveAll(host, opts);
	} catch {
		throw new Error("That address could not be found. Check the spelling.");
	}
	if (addresses.length === 0) throw new Error("That address could not be found. Check the spelling.");
	if (addresses.some((a) => !allowed(a))) throw new BlockedAddressError();
	return url;
}

/**
 * fetch() limited to public addresses. The check runs inside the connection's own name lookup, so the
 * address that is checked is the address that is used (a name cannot answer differently the second time).
 */
export async function guardedFetch(input: string, init: RequestInit = {}, opts: GuardOptions = {}): Promise<Response> {
	const allowed = opts.isAllowed ?? isPublicAddress;
	let url = await assertPublicUrl(input, opts);
	let method = (init.method ?? "GET").toUpperCase();
	let body: BodyInit | null | undefined = init.body;
	for (let hop = 0; ; hop++) {
		const res = await once(url, { ...init, method, body }, allowed, opts);
		const location = res.headers.get("location");
		if (res.status >= 300 && res.status < 400 && location) {
			void res.body?.cancel().catch(() => undefined);
			if (!opts.followRedirects) throw new Error("The address tried to redirect us, which is not allowed here. Use the address it redirects to.");
			if (hop >= MAX_REDIRECTS) throw new Error("The address redirected too many times.");
			url = await assertPublicUrl(new URL(location, url).toString(), opts);
			if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
				method = "GET";
				body = undefined;
			}
			continue;
		}
		return res;
	}
}

function once(url: URL, init: RequestInit, allowed: (a: string) => boolean, opts: GuardOptions): Promise<Response> {
	return new Promise((resolve, reject) => {
		const lib = url.protocol === "https:" ? https : http;
		const headers: Record<string, string> = {};
		new Headers(init.headers).forEach((v, k) => (headers[k] = v));
		const payload = init.body == null ? null : typeof init.body === "string" ? init.body : Buffer.from(init.body as ArrayBuffer);
		if (payload !== null && !headers["content-length"]) headers["content-length"] = String(Buffer.byteLength(payload));
		const req = lib.request(
			url,
			{
				method: init.method,
				headers,
				// The check that matters: the address that will be connected to.
				lookup: (host, options, callback) => {
					const done = callback as (err: Error | null, address?: unknown, family?: number) => void;
					const wantAll = (options as { all?: boolean }).all === true;
					resolveAll(host, opts)
						.then((addresses) => {
							if (addresses.length === 0 || addresses.some((a) => !allowed(a))) return done(new BlockedAddressError());
							if (wantAll) return done(null, addresses.map((address) => ({ address, family: isIP(address) })));
							return done(null, addresses[0], isIP(addresses[0]!));
						})
						.catch((e) => done(e instanceof Error ? e : new Error("lookup failed")));
				},
			},
			(res) => {
				const out = new Headers();
				for (const [k, v] of Object.entries(res.headers)) {
					if (Array.isArray(v)) for (const x of v) out.append(k, x);
					else if (v !== undefined) out.set(k, v);
				}
				const noBody = res.statusCode === 204 || res.statusCode === 304 || (res.statusCode ?? 200) < 200;
				resolve(new Response(noBody ? null : (Readable.toWeb(res) as unknown as ReadableStream), { status: res.statusCode ?? 200, statusText: res.statusMessage ?? "", headers: out }));
			},
		);
		const abort = () => req.destroy(new Error("The request was cancelled."));
		if (init.signal) {
			if (init.signal.aborted) return abort();
			init.signal.addEventListener("abort", abort, { once: true });
		}
		req.setTimeout(opts.timeoutMs ?? 120_000, () => req.destroy(new Error("The other side took too long to answer.")));
		req.on("error", (err) => {
			const cause = (err as { cause?: unknown }).cause;
			reject(err instanceof BlockedAddressError ? err : cause instanceof BlockedAddressError ? cause : err);
		});
		if (payload !== null) req.write(payload);
		req.end();
	});
}
