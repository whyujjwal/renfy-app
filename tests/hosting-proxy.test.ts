/** Hosting gateway: the reverse proxy, against a stub upstream over real HTTP. */
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { proxyRequest } from "../hosting/proxy.ts";

const SECRET = "ab".repeat(32);
let upstream: http.Server;
let front: http.Server;
let upstreamPort = 0;
let frontPort = 0;
let upstreamAborted = false;
let seen: { headers: http.IncomingHttpHeaders; body: string; url?: string } | null = null;

before(async () => {
	upstream = http.createServer((req, res) => {
		const chunks: Buffer[] = [];
		req.on("data", (c) => chunks.push(c));
		req.on("end", () => {
			const body = Buffer.concat(chunks).toString("utf8");
			seen = { headers: req.headers, body, url: req.url };
			if (req.url === "/sse") {
				res.writeHead(200, { "content-type": "text/event-stream" });
				res.write("data: one\n\n");
				setTimeout(() => {
					res.write("data: two\n\n");
					res.end();
				}, 600);
				return;
			}
			if (req.url === "/hang") {
				res.writeHead(200, { "content-type": "text/plain" });
				res.write("start");
				res.on("close", () => (upstreamAborted = true));
				return;
			}
			if (req.url === "/cookies") {
				res.setHeader("set-cookie", ["a=1; Path=/", "b=2; Path=/"]);
			}
			res.writeHead(200, { "content-type": "application/json", "x-upstream": "yes" });
			res.end(JSON.stringify({ body }));
		});
	});
	await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", r));
	upstreamPort = (upstream.address() as AddressInfo).port;
	front = http.createServer((req, res) =>
		proxyRequest(req, res, { port: upstreamPort, secret: SECRET }, { stripCookieNames: ["renfy_session"], clientIp: "203.0.113.9", proto: "https" }),
	);
	await new Promise<void>((r) => front.listen(0, "127.0.0.1", r));
	frontPort = (front.address() as AddressInfo).port;
});
after(async () => {
	front.closeAllConnections();
	upstream.closeAllConnections();
	await new Promise((r) => front.close(r));
	await new Promise((r) => upstream.close(r));
});

describe("proxyRequest", () => {
	it("injects the secret, drops the client's copy, and sets forwarding headers", async () => {
		const res = await fetch(`http://127.0.0.1:${frontPort}/page?x=1`, {
			headers: { "x-learnharness-desktop": "client-forged", "x-forwarded-for": "6.6.6.6", connection: "keep-alive" },
		});
		assert.equal(res.status, 200);
		assert.equal(res.headers.get("x-upstream"), "yes");
		assert.equal(seen?.url, "/page?x=1");
		assert.equal(seen?.headers["x-learnharness-desktop"], SECRET);
		assert.equal(seen?.headers["x-forwarded-for"], "203.0.113.9");
		assert.equal(seen?.headers["x-forwarded-proto"], "https");
		assert.equal(seen?.headers["x-forwarded-host"], `127.0.0.1:${frontPort}`);
	});

	it("strips only the renfy_session cookie", async () => {
		await fetch(`http://127.0.0.1:${frontPort}/`, { headers: { cookie: "a=1; renfy_session=secret.value; b=2" } });
		assert.equal(seen?.headers.cookie, "a=1; b=2");
		await fetch(`http://127.0.0.1:${frontPort}/`, { headers: { cookie: "renfy_session=only" } });
		assert.equal(seen?.headers.cookie, undefined);
	});

	it("delivers a POST body intact", async () => {
		const payload = JSON.stringify({ text: "héllo ".repeat(5000) });
		const res = await fetch(`http://127.0.0.1:${frontPort}/api/x`, { method: "POST", body: payload, headers: { "content-type": "application/json" } });
		assert.equal(((await res.json()) as { body: string }).body, payload);
		assert.equal(seen?.body, payload);
	});

	it("passes several set-cookie headers through", async () => {
		const res = await fetch(`http://127.0.0.1:${frontPort}/cookies`);
		assert.deepEqual(res.headers.getSetCookie(), ["a=1; Path=/", "b=2; Path=/"]);
	});

	it("streams server-sent events before the stream ends", async () => {
		const started = Date.now();
		const res = await fetch(`http://127.0.0.1:${frontPort}/sse`);
		const reader = res.body!.getReader();
		const first = await reader.read();
		const firstAt = Date.now() - started;
		assert.match(new TextDecoder().decode(first.value), /one/);
		let rest = "";
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			rest += new TextDecoder().decode(value);
		}
		const endAt = Date.now() - started;
		assert.match(rest, /two/);
		assert.ok(endAt - firstAt > 300, `first chunk at ${firstAt}ms, end at ${endAt}ms`);
	});

	it("ends the upstream request when the client goes away", async () => {
		upstreamAborted = false;
		const ctl = new AbortController();
		const res = await fetch(`http://127.0.0.1:${frontPort}/hang`, { signal: ctl.signal });
		await res.body!.getReader().read();
		ctl.abort();
		for (let i = 0; i < 40 && !upstreamAborted; i++) await new Promise((r) => setTimeout(r, 50));
		assert.equal(upstreamAborted, true);
	});

	it("shows a plain 502 page when the upstream is unreachable", async () => {
		const dead = http.createServer();
		await new Promise<void>((r) => dead.listen(0, "127.0.0.1", r));
		const port = (dead.address() as AddressInfo).port;
		await new Promise((r) => dead.close(r));
		const f = http.createServer((req, res) => proxyRequest(req, res, { port, secret: SECRET }, { stripCookieNames: [] }));
		await new Promise<void>((r) => f.listen(0, "127.0.0.1", r));
		const res = await fetch(`http://127.0.0.1:${(f.address() as AddressInfo).port}/`);
		assert.equal(res.status, 502);
		assert.match(res.headers.get("content-type") ?? "", /text\/html/);
		assert.match(await res.text(), /try again/i);
		f.closeAllConnections();
		await new Promise((r) => f.close(r));
	});
});
