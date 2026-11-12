import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { FileView } from "@renfy/core/teaching";
import { learnerFiles } from "@renfy/db";
import { makeTestApp } from "./helpers.ts";
import { gif, jpeg, pdf, png, upload, webp } from "./files-fixtures.ts";

async function setup() {
	const t = await makeTestApp();
	const me = await t.signUp();
	const put = (who: { headers: Record<string, string> }, name: string, bytes: Buffer, type?: string) =>
		t.request("/api/v1/files", { method: "POST", headers: who.headers, ...upload(name, bytes, type) });
	return { t, me, put };
}

describe("uploading a file", () => {
	it("keeps an image with its real type and size", async () => {
		const { t, me, put } = await setup();
		for (const [name, bytes, mime, w, h] of [
			["a.png", png(4, 3), "image/png", 4, 3],
			["b.jpg", jpeg(6, 5), "image/jpeg", 6, 5],
			["c.gif", gif(7, 2), "image/gif", 7, 2],
			["d.webp", webp(8, 9), "image/webp", 8, 9],
		] as const) {
			const res = await put(me, name, bytes);
			expect(res.status, name).toBe(200);
			const file = await t.json<FileView>(res);
			expect(file).toMatchObject({ name, kind: "image", mime, width: w, height: h, size: bytes.length });
		}
	});

	it("keeps a PDF and counts its pages", async () => {
		const { t, me, put } = await setup();
		const res = await put(me, "notes.pdf", pdf(["One", "Two", "Three"]));
		expect(res.status).toBe(200);
		expect(await t.json<FileView>(res)).toMatchObject({ kind: "pdf", mime: "application/pdf", pageCount: 3 });
	});

	it("goes by the bytes, not by the name or the type the browser claims", async () => {
		const { t, me, put } = await setup();
		const fake = await put(me, "photo.png", Buffer.from("<html><script>alert(1)</script>"), "image/png");
		expect(fake.status).toBe(400);
		expect((await t.json<{ error: string }>(fake)).error).toMatch(/or WebP\) or a PDF/);
		const svg = await put(me, "x.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml");
		expect(svg.status).toBe(400);
		// A real PNG with a wrong name is still a PNG.
		const odd = await put(me, "notes.txt", png(), "text/plain");
		expect(odd.status).toBe(200);
		expect((await t.json<FileView>(odd)).mime).toBe("image/png");
	});

	it("refuses too-large files and files that are not there", async () => {
		const { t, me, put } = await setup();
		const big = Buffer.concat([png(), Buffer.alloc(5 * 1024 * 1024 + 10)]);
		const res = await put(me, "big.png", big);
		expect(res.status).toBe(413);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/5 MB/);
		const none = await t.request("/api/v1/files", { method: "POST", headers: me.headers, body: new FormData() });
		expect(none.status).toBe(400);
	});

	it("refuses an unreadable PDF and a picture that is absurdly large", async () => {
		const { me, put } = await setup();
		const broken = await put(me, "x.pdf", Buffer.from("%PDF-1.4\nthis is not a pdf"));
		expect(broken.status).toBe(400);
		const huge = await put(me, "huge.png", png(20000, 20000).subarray(0, 60));
		expect(huge.status).toBe(400);
	});

	it("needs a signed-in learner", async () => {
		const { t } = await setup();
		const res = await t.request("/api/v1/files", { method: "POST", ...upload("a.png", png()) });
		expect(res.status).toBe(401);
	});

	it("stops a learner who keeps their quota full, and who uploads too fast", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		// Fill the quota directly, then try one more.
		await t.db.insert(learnerFiles).values({ id: "filler", userId: me.userId, name: "f.png", mime: "image/png", kind: "image", size: 200 * 1024 * 1024, bytes: Buffer.alloc(1) });
		const over = await t.request("/api/v1/files", { method: "POST", headers: me.headers, ...upload("a.png", png()) });
		expect(over.status).toBe(413);
		expect((await t.json<{ error: string }>(over)).error).toMatch(/Delete some files/);

		const other = await t.signUp();
		let last = 200;
		for (let i = 0; i < 40 && last === 200; i++) last = (await t.request("/api/v1/files", { method: "POST", headers: other.headers, ...upload("a.png", png()) })).status;
		expect(last).toBe(429);
	});
});

describe("reading and removing a file", () => {
	it("serves the bytes to their owner, with safe headers", async () => {
		const { t, me, put } = await setup();
		const bytes = png(4, 3);
		const file = await t.json<FileView>(await put(me, "a.png", bytes));
		const res = await t.request(`/api/v1/files/${file.id}/content`, { headers: me.headers });
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/png");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
		expect(res.headers.get("cache-control")).toContain("private");
		expect(Buffer.from(await res.arrayBuffer()).equals(bytes)).toBe(true);
		const pdfFile = await t.json<FileView>(await put(me, "n.pdf", pdf(["Hi"])));
		const pdfRes = await t.request(`/api/v1/files/${pdfFile.id}/content`, { headers: me.headers });
		expect(pdfRes.headers.get("content-disposition")).toMatch(/^attachment/);
	});

	it("answers 404 for another learner's file, for metadata, bytes and delete", async () => {
		const { t, me, put } = await setup();
		const file = await t.json<FileView>(await put(me, "a.png", png()));
		const eve = await t.signUp();
		for (const [method, path] of [["GET", `/api/v1/files/${file.id}`], ["GET", `/api/v1/files/${file.id}/content`], ["DELETE", `/api/v1/files/${file.id}`]] as const) {
			const res = await t.request(path, { method, headers: eve.headers });
			expect(res.status, `${method} ${path}`).toBe(404);
		}
		const still = await t.request(`/api/v1/files/${file.id}`, { headers: me.headers });
		expect(still.status).toBe(200);
	});

	it("deletes a file for its owner", async () => {
		const { t, me, put } = await setup();
		const file = await t.json<FileView>(await put(me, "a.png", png()));
		expect((await t.request(`/api/v1/files/${file.id}`, { method: "DELETE", headers: me.headers })).status).toBe(200);
		expect((await t.request(`/api/v1/files/${file.id}`, { headers: me.headers })).status).toBe(404);
		expect(await t.db.select().from(learnerFiles).where(eq(learnerFiles.id, file.id))).toHaveLength(0);
	});
});
