/** Learner files: upload, read the bytes back, delete. Everything is scoped to the signed-in learner. */
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { FILE_LIMITS } from "@renfy/core/teaching";
import { jsonError, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { deleteFile, getFile, storeFile, viewOf } from "../services/files.ts";

const router = new Hono<AppEnv>();

/** Uploads a learner may make in an hour. */
const UPLOADS_PER_HOUR = 30;

router.post(
	"/files",
	bodyLimit({
		maxSize: FILE_LIMITS.pdfBytes + 64 * 1024,
		onError: (c) => jsonError(c, 413, "That file is too large. Pictures can be up to 5 MB and PDFs up to 20 MB."),
	}),
	async (c) => {
		const deps = c.get("deps");
		const user = c.get("user");
		const now = nowOf(deps);
		if (!(await rateLimit(deps.db, `file-upload:${user.id}`, UPLOADS_PER_HOUR, 3600, now))) {
			return jsonError(c, 429, "You have sent many files in the last hour. Wait a little, then try again.");
		}
		let form: Record<string, unknown>;
		try {
			form = await c.req.parseBody();
		} catch {
			return jsonError(c, 400, "That upload could not be read. Try again.");
		}
		const file = form.file;
		if (!(file instanceof File)) return jsonError(c, 400, "Choose a file to attach.");
		const stored = await storeFile(deps.db, user.id, file.name, new Uint8Array(await file.arrayBuffer()), now);
		if (!stored.ok) return jsonError(c, stored.status, stored.error);
		return c.json(viewOf(stored.file));
	},
);

router.get("/files/:id", async (c) => {
	const row = await getFile(c.get("deps").db, c.get("user").id, c.req.param("id"));
	if (!row) return jsonError(c, 404, "No such file");
	return c.json(viewOf(row));
});

router.get("/files/:id/content", async (c) => {
	const row = await getFile(c.get("deps").db, c.get("user").id, c.req.param("id"));
	if (!row) return jsonError(c, 404, "No such file");
	const name = encodeURIComponent(row.name);
	return new Response(new Uint8Array(row.bytes), {
		status: 200,
		headers: {
			// The type is the one we sniffed when it was uploaded, never the one the learner sent.
			"content-type": row.mime,
			"content-length": String(row.size),
			"x-content-type-options": "nosniff",
			"cache-control": "private, max-age=3600",
			"content-disposition": `${row.kind === "pdf" ? "attachment" : "inline"}; filename*=UTF-8''${name}`,
		},
	});
});

router.delete("/files/:id", async (c) => {
	const gone = await deleteFile(c.get("deps").db, c.get("user").id, c.req.param("id"));
	if (!gone) return jsonError(c, 404, "No such file");
	return c.json({ ok: true as const });
});

export default router;
