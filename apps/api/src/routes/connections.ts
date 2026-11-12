import { Hono, type Context } from "hono";
import { ChatModelBody, ConnectionBody, ConnectionPatchBody, SearchKeyBody, SlotsBody } from "@renfy/core/connections";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { chatUsage } from "../services/models/usage.ts";
import {
	addConnection,
	chatModelView,
	connectionsView,
	ConnectionError,
	deleteConnection,
	deleteSearchKey,
	saveChatModel,
	saveSearchKey,
	saveSlots,
	testConnection,
	updateConnection,
} from "../services/models/connections.ts";

// Paths are relative to /api/v1.
const router = new Hono<AppEnv>();

async function guard<T>(c: Context<AppEnv>, run: () => Promise<T>): Promise<T | Response> {
	try {
		return await run();
	} catch (err) {
		if (err instanceof ConnectionError) return jsonError(c, err.status, err.message);
		throw err;
	}
}

router.get("/connections", async (c) => {
	const { deps, userId } = ctx(c);
	return c.json(await connectionsView(deps, userId));
});

router.post("/connections", validate(ConnectionBody), async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => addConnection(deps, userId, c.req.valid("json")));
	return out instanceof Response ? out : c.json(out);
});

router.patch("/connections/:id", validate(ConnectionPatchBody), async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => updateConnection(deps, userId, c.req.param("id"), c.req.valid("json")));
	return out instanceof Response ? out : c.json(out);
});

router.delete("/connections/:id", async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => deleteConnection(deps, userId, c.req.param("id")));
	return out instanceof Response ? out : c.json({ ok: true as const });
});

router.post("/connections/:id/test", async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => testConnection(deps, userId, c.req.param("id")));
	return out instanceof Response ? out : c.json(out);
});

router.put("/model-slots", validate(SlotsBody), async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, async () => {
		await saveSlots(deps, userId, c.req.valid("json"));
		return connectionsView(deps, userId);
	});
	return out instanceof Response ? out : c.json(out);
});

router.put("/search-key", validate(SearchKeyBody), async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, async () => {
		await saveSearchKey(deps, userId, c.req.valid("json"));
		return connectionsView(deps, userId);
	});
	return out instanceof Response ? out : c.json(out);
});

router.delete("/search-key", async (c) => {
	const { deps, userId } = ctx(c);
	await deleteSearchKey(deps, userId);
	return c.json(await connectionsView(deps, userId));
});

router.get("/chats/:id/model", async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => chatModelView(deps, userId, c.req.param("id")));
	return out instanceof Response ? out : c.json(out);
});

router.put("/chats/:id/model", validate(ChatModelBody), async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => saveChatModel(deps, userId, c.req.param("id"), c.req.valid("json")));
	return out instanceof Response ? out : c.json(out);
});

router.get("/chats/:id/usage", async (c) => {
	const { deps, userId } = ctx(c);
	const out = await guard(c, () => chatUsage(deps, userId, c.req.param("id")));
	return out instanceof Response ? out : c.json(out);
});

function ctx(c: Context<AppEnv>) {
	return { deps: c.get("deps"), userId: c.get("user").id };
}

export default router;
