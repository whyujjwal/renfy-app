import { Hono } from "hono";
import { AddTrackBody, ImportTrackBody, PatchTrackBody, SectionUpdateBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { courseViewFor, loadLearner } from "../services/learner.ts";
import {
	addLibraryTrack,
	deleteTrackRow,
	importTrackFromText,
	libraryContents,
	libraryList,
	patchTrackRow,
	trackLists,
	updateSectionFor,
} from "../services/tracks.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

const notFound = (c: Parameters<typeof jsonError>[0]) => jsonError(c, 404, "That track was not found");

router.get("/library", (c) => c.json(libraryList()));

router.get("/library/:id", (c) => {
	const contents = libraryContents(c.req.param("id"));
	return contents ? c.json(contents) : jsonError(c, 404, "That track is not in the library");
});

router.get("/tracks", async (c) => {
	const deps = c.get("deps");
	const state = await loadLearner(deps.db, c.get("user").id, nowOf(deps));
	return c.json(trackLists(state));
});

router.post("/tracks", validate(AddTrackBody), async (c) => {
	const deps = c.get("deps");
	const { libraryId } = c.req.valid("json");
	const trackId = await addLibraryTrack(deps.db, c.get("user").id, libraryId, nowOf(deps));
	if (!trackId) return jsonError(c, 404, "That track is not in the library");
	return c.json({ trackId }, 201);
});

router.post("/tracks/import", validate(ImportTrackBody), async (c) => {
	const deps = c.get("deps");
	const result = await importTrackFromText(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps));
	if (!result.ok) return jsonError(c, 400, result.error);
	return c.json({ trackId: result.trackId }, 201);
});

router.get("/tracks/:id", async (c) => {
	const deps = c.get("deps");
	const view = await courseViewFor(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps));
	return view ? c.json(view) : notFound(c);
});

router.patch("/tracks/:id", validate(PatchTrackBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const id = c.req.param("id");
	const now = nowOf(deps);
	const found = await patchTrackRow(deps.db, userId, id, c.req.valid("json"), now);
	if (!found) return notFound(c);
	const view = await courseViewFor(deps.db, userId, id, now);
	return view ? c.json(view) : notFound(c);
});

router.delete("/tracks/:id", async (c) => {
	const deps = c.get("deps");
	const found = await deleteTrackRow(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps));
	return found ? c.json({ ok: true as const }) : notFound(c);
});

router.put("/tracks/:id/sections/:key", validate(SectionUpdateBody), async (c) => {
	const deps = c.get("deps");
	const view = await updateSectionFor(deps.db, c.get("user").id, c.req.param("id"), c.req.param("key"), c.req.valid("json"), nowOf(deps));
	return view ? c.json(view) : jsonError(c, 404, "That section was not found");
});

export default router;
