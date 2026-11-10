/**
 * A tiny stand-in for the Next standalone server, used by the hosting tests.
 * It honours PORT and HOSTNAME, requires the x-renfy-desktop secret,
 * and exposes a few paths the gateway tests lean on.
 *
 *   /api/platform   {mode, sourceUrl, features, busy}; busy is true while the
 *                   file <RENFY_DATA_DIR>/busy exists
 *   /echo-env       the env the gateway gave this process
 *   /sse            two SSE chunks, 600 ms apart
 *   /echo           method, url, headers and body of the request
 *   /crash          exits the process
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const secret = process.env.RENFY_DESKTOP_API_SECRET;
const dataDir = process.env.RENFY_DATA_DIR ?? "";

const server = http.createServer((req, res) => {
	if (secret && req.headers["x-renfy-desktop"] !== secret) {
		res.writeHead(403, { "content-type": "application/json" });
		res.end(JSON.stringify({ error: "forbidden" }));
		return;
	}
	const url = new URL(req.url ?? "/", "http://stub");
	if (url.pathname === "/api/platform") {
		const busy = fs.existsSync(path.join(dataDir, "busy"));
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ mode: "hosted", sourceUrl: process.env.RENFY_SOURCE_URL ?? "", features: {}, busy }));
		return;
	}
	if (url.pathname === "/echo-env") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(
			JSON.stringify({
				RENFY_DATA_DIR: process.env.RENFY_DATA_DIR,
				RENFY_AUTH_FILE: process.env.RENFY_AUTH_FILE,
				HOME: process.env.HOME,
				RENFY_HOSTED: process.env.RENFY_HOSTED,
				RENFY_SOURCE_URL: process.env.RENFY_SOURCE_URL,
				PORT: process.env.PORT,
				HOSTNAME: process.env.HOSTNAME,
				NODE_ENV: process.env.NODE_ENV,
				TZ: process.env.TZ,
				SHARED: process.env.SHARED_TEST_KEY,
				LEAK: process.env.RENFY_TEST_LEAK,
				ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
				TAVILY_API_KEY: process.env.TAVILY_API_KEY,
				RENFY_ENTITLEMENT_FILE: process.env.RENFY_ENTITLEMENT_FILE,
				RENFY_USAGE_FILE: process.env.RENFY_USAGE_FILE,
				SECRET_SET: Boolean(process.env.RENFY_DESKTOP_API_SECRET),
			}),
		);
		return;
	}
	if (url.pathname === "/sse") {
		res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
		res.write("data: one\n\n");
		setTimeout(() => {
			res.write("data: two\n\n");
			res.end();
		}, 600);
		return;
	}
	if (url.pathname === "/crash") {
		res.end("bye");
		setTimeout(() => process.exit(1), 10);
		return;
	}
	const chunks = [];
	req.on("data", (c) => chunks.push(c));
	req.on("end", () => {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString("utf8"), dataDir }));
	});
});

server.listen(Number(process.env.PORT ?? 0), process.env.HOSTNAME ?? "127.0.0.1");
