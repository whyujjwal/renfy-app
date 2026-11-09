/**
 * The reverse proxy: forwards a signed-in person's request to their own
 * Renfy process and streams the answer back. Node built-ins only.
 */
import http from "node:http";
import { parseCookies } from "./session.ts";
import { badGatewayPage } from "./pages.ts";

export const SECRET_HEADER = "x-learnharness-desktop";

const HOP_BY_HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade"]);

export interface ProxyTarget {
	port: number;
	secret: string;
}
export interface ProxyOptions {
	stripCookieNames: string[];
	/** The visitor's address, for x-forwarded-for. */
	clientIp?: string;
	/** "http" or "https", for x-forwarded-proto. */
	proto?: string;
}

function hopHeaders(headers: http.IncomingHttpHeaders): Set<string> {
	const names = new Set(HOP_BY_HOP);
	const conn = headers.connection;
	for (const token of (Array.isArray(conn) ? conn.join(",") : (conn ?? "")).split(",")) {
		const t = token.trim().toLowerCase();
		if (t) names.add(t);
	}
	return names;
}

export function proxyRequest(req: http.IncomingMessage, res: http.ServerResponse, target: ProxyTarget, opts: ProxyOptions): void {
	const drop = hopHeaders(req.headers);
	const headers: http.OutgoingHttpHeaders = {};
	for (const [name, value] of Object.entries(req.headers)) {
		if (value === undefined || drop.has(name)) continue;
		if (name === SECRET_HEADER || name.startsWith("x-forwarded-") || name === "forwarded") continue;
		headers[name] = value;
	}
	if (req.headers.cookie) {
		const strip = new Set(opts.stripCookieNames);
		const kept = Object.entries(parseCookies(req.headers.cookie)).filter(([n]) => !strip.has(n));
		if (kept.length > 0) headers.cookie = kept.map(([n, v]) => `${n}=${encodeURIComponent(v)}`).join("; ");
		else delete headers.cookie;
	}
	const host = req.headers.host ?? "";
	headers[SECRET_HEADER] = target.secret;
	headers["x-forwarded-host"] = host;
	headers["x-forwarded-proto"] = opts.proto ?? "http";
	headers["x-forwarded-for"] = opts.clientIp ?? req.socket.remoteAddress ?? "";

	const upstream = http.request({ host: "127.0.0.1", port: target.port, method: req.method, path: req.url, headers }, (up) => {
		const out: http.OutgoingHttpHeaders = {};
		const upDrop = hopHeaders(up.headers);
		for (const [name, value] of Object.entries(up.headers)) {
			if (value !== undefined && !upDrop.has(name)) out[name] = value;
		}
		res.writeHead(up.statusCode ?? 502, up.statusMessage, out);
		res.flushHeaders();
		up.pipe(res);
		up.on("error", () => res.destroy());
	});
	upstream.on("error", () => {
		if (res.headersSent) {
			res.destroy();
			return;
		}
		const body = badGatewayPage();
		res.writeHead(502, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(body) });
		res.end(req.method === "HEAD" ? undefined : body);
	});
	res.on("close", () => {
		if (!res.writableEnded) upstream.destroy();
	});
	req.on("error", () => upstream.destroy());
	req.pipe(upstream);
}
