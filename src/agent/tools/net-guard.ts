import * as dns from "node:dns";
import * as net from "node:net";

/**
 * Keeps server-side fetches off private networks (Renfy hosted mode). On a
 * shared server the AI's web tools must not reach 127.0.0.1 (another
 * person's Renfy process), the cloud metadata address, or the LAN.
 * Used only when RENFY_HOSTED=1; personal mode fetches as before.
 */

function ipv4Blocked(a = 0, b = 0): boolean {
	return (
		a === 0 || a === 10 || a === 127 || a >= 224 || // 0/8, 10/8, 127/8, multicast + reserved + broadcast
		(a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168)
	);
}

/** Expand an IPv6 literal into 8 16-bit groups; null when malformed. */
function ipv6Groups(ip: string): number[] | null {
	let text = (ip.split("%")[0] ?? "").toLowerCase();
	const lastColon = text.lastIndexOf(":");
	const tail = text.slice(lastColon + 1);
	if (tail.includes(".")) {
		if (!net.isIPv4(tail)) return null;
		const [p = 0, q = 0, r = 0, s = 0] = tail.split(".").map(Number);
		text = `${text.slice(0, lastColon + 1)}${((p << 8) | q).toString(16)}:${((r << 8) | s).toString(16)}`;
	}
	const halves = text.split("::");
	if (halves.length > 2) return null;
	const head = halves[0] ? halves[0].split(":") : [];
	const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
	const missing = 8 - head.length - rest.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
	const all = [...head, ...(halves.length === 2 ? Array(missing).fill("0") : []), ...rest];
	const groups = all.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
	return groups.length === 8 && groups.every((g) => !Number.isNaN(g)) ? groups : null;
}

/** True for loopback, private, link-local, CGNAT, multicast, reserved and
 *  unspecified addresses (IPv4 and IPv6, incl. IPv4-mapped). Anything that
 *  is not a valid IP literal counts as blocked. */
export function isBlockedAddress(ip: string): boolean {
	const host = ip.startsWith("[") && ip.endsWith("]") ? ip.slice(1, -1) : ip;
	if (net.isIPv4(host)) {
		const [a, b] = host.split(".").map(Number);
		return ipv4Blocked(a, b);
	}
	if (!net.isIPv6(host)) return true;
	const groups = ipv6Groups(host);
	if (!groups) return true;
	const g = groups as [number, number, number, number, number, number, number, number];
	if (g.every((x) => x === 0)) return true; // ::
	if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
	if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return ipv4Blocked(g[6] >> 8, g[6] & 255); // ::ffff:a.b.c.d
	if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7
	if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
	if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8
	return false;
}

export interface GuardDeps {
	lookup: (host: string, opts: { all: true }) => Promise<Array<{ address: string; family: number }>>;
	fetch: typeof fetch;
}

const MAX_HOPS = 5;
const blockedMessage = (host: string) => `Blocked: ${host} is a private network address.`;

/** Throws unless the URL is http(s) and every address it resolves to is public. */
export async function assertPublicUrl(
	target: string | URL,
	lookup: GuardDeps["lookup"] = dns.promises.lookup as GuardDeps["lookup"],
): Promise<void> {
	const url = new URL(String(target));
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http(s) URLs are supported");
	const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
	if (net.isIP(host)) {
		if (isBlockedAddress(host)) throw new Error(blockedMessage(host));
		return;
	}
	const found = await lookup(host, { all: true });
	if (found.length === 0 || found.some((entry) => isBlockedAddress(entry.address))) throw new Error(blockedMessage(host));
}

/** fetch() that refuses private-network targets, including through up to 5
 *  redirects (each hop is re-checked). DNS is resolved up front and every
 *  address must be public; the check and the connection resolve separately,
 *  so this is a guard against the AI's requests, not a defence against a
 *  hostile DNS server racing between the two. */
export async function guardedFetch(
	url: string | URL,
	init: RequestInit = {},
	deps: GuardDeps = { lookup: dns.promises.lookup as GuardDeps["lookup"], fetch: (...args) => globalThis.fetch(...args) },
): Promise<Response> {
	let current = new URL(String(url));
	for (let hop = 0; hop <= MAX_HOPS; hop++) {
		await assertPublicUrl(current, deps.lookup);
		const response = await deps.fetch(current.toString(), { ...init, redirect: "manual" });
		const location = response.headers.get("location");
		if (response.status < 300 || response.status >= 400 || !location) return response;
		void response.body?.cancel().catch(() => undefined);
		current = new URL(location, current);
	}
	throw new Error("Too many redirects");
}
