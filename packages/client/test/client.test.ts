import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError, createApiClient } from "../src/index.ts";

function fakeFetch(handler: (url: string, init: RequestInit) => Response) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const f = (async (url: string, init: RequestInit) => {
		calls.push({ url, init });
		return handler(url, init);
	}) as unknown as typeof fetch;
	return { f, calls };
}

describe("api client", () => {
	it("fills params, adds the platform header and parses JSON", async () => {
		const { f, calls } = fakeFetch(() => Response.json({ ok: true }));
		const api = createApiClient({ baseUrl: "https://api.test", platform: "ios", fetch: f, headers: () => ({ authorization: "Bearer t" }) });
		await api.call("updateSection", { params: { id: "py-1a2b", key: "1.3" }, body: { done: true } });
		assert.equal(calls[0]!.url, "https://api.test/api/v1/tracks/py-1a2b/sections/1.3");
		const h = calls[0]!.init.headers as Record<string, string>;
		assert.equal(h["x-renfy-platform"], "ios");
		assert.equal(h.authorization, "Bearer t");
		assert.equal(calls[0]!.init.method, "PUT");
		assert.equal(calls[0]!.init.body, JSON.stringify({ done: true }));
	});

	it("turns an error body into an ApiError with the budget notice", async () => {
		const notice = { title: "You've used this month's tutoring", body: "b", ask: "a" };
		const { f } = fakeFetch(() => Response.json({ error: notice.title, code: "budget_used", notice }, { status: 402 }));
		const api = createApiClient({ baseUrl: "", platform: "web", fetch: f });
		await assert.rejects(api.call("today"), (e: unknown) => e instanceof ApiError && e.status === 402 && e.code === "budget_used" && e.notice?.title === notice.title);
	});

	it("streams tutor events split across chunks", async () => {
		const frames = ['data: {"type":"status","status":"thinking"}\n\n', 'data: {"type":"text","itemId":"a","del', 'ta":"Hi"}\n\ndata: {"type":"done","agent":"prober","pending":null}\n\n'];
		const body = new ReadableStream<Uint8Array>({
			start(c) {
				for (const fr of frames) c.enqueue(new TextEncoder().encode(fr));
				c.close();
			},
		});
		const { f } = fakeFetch(() => new Response(body, { headers: { "content-type": "text/event-stream" } }));
		const api = createApiClient({ baseUrl: "", platform: "web", fetch: f });
		const seen: string[] = [];
		await api.streamTurn("c1", { type: "start" }, (ev) => seen.push(ev.type === "text" ? `text:${ev.delta}` : ev.type));
		assert.deepEqual(seen, ["status", "text:Hi", "done"]);
	});
});
