import { Hono } from "hono";
import { CheckoutBody, OwnKeyBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { BillingError, billingView, createCheckout, createPortal, handleWebhook } from "../services/stripe.ts";
import { deleteOwnKey, OwnKeyError, saveOwnKey } from "../services/own-key.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/billing", async (c) => c.json(await billingView(c.get("deps"), c.get("user").id)));

router.post("/billing/checkout", validate(CheckoutBody), async (c) => {
	try {
		return c.json(await createCheckout(c.get("deps"), c.get("user").id, c.req.valid("json")));
	} catch (err) {
		if (err instanceof BillingError) return jsonError(c, err.status, err.message);
		throw err;
	}
});

router.post("/billing/portal", async (c) => {
	try {
		return c.json(await createPortal(c.get("deps"), c.get("user").id));
	} catch (err) {
		if (err instanceof BillingError) return jsonError(c, err.status, err.message);
		throw err;
	}
});

router.put("/billing/own-key", validate(OwnKeyBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	try {
		await saveOwnKey(deps, userId, c.req.valid("json").key);
	} catch (err) {
		if (err instanceof OwnKeyError) return jsonError(c, err.status, err.message);
		throw err;
	}
	return c.json(await billingView(deps, userId));
});

router.delete("/billing/own-key", async (c) => {
	const deps = c.get("deps");
	await deleteOwnKey(deps.db, c.get("user").id);
	return c.json(await billingView(deps, c.get("user").id));
});

// Called by Stripe, not by a signed-in person: the signature is the proof. Not in the contract on purpose.
router.post("/billing/webhook", async (c) => {
	try {
		return c.json(await handleWebhook(c.get("deps"), await c.req.text(), c.req.header("stripe-signature")));
	} catch (err) {
		if (err instanceof BillingError) return jsonError(c, err.status === 409 ? 404 : err.status, err.message);
		throw err;
	}
});

export default router;
