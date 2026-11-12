/**
 * Payments. Only active when STRIPE_SECRET_KEY is set (deps.stripe exists); without it nobody can buy
 * a plan and every learner stays on the trial or whatever an admin set.
 *
 * Stripe is the source of truth for paid plans. The webhook copies what Stripe says into `subscriptions`;
 * the browser never tells us a payment worked.
 */
import { and, eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import type { BillingView, CheckoutBody } from "@renfy/core/contract";
import { anchorAfterChange, planOf, type Plan } from "@renfy/core/plans";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { events, subscriptions, user, type Db } from "@renfy/db";
import type { z } from "zod";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { track } from "../lib/events.ts";
import { entitlement } from "./budget.ts";
import { ownKeyLast4 } from "./own-key.ts";

export class BillingError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 404 | 409 | 502 = 409,
	) {
		super(message);
	}
}

export const PAYMENTS_OFF = "Payments are not switched on yet.";

export function stripeEnabled(deps: Pick<AppDeps, "stripe">): boolean {
	return deps.stripe !== undefined;
}

export async function billingView(deps: AppDeps, userId: string): Promise<BillingView> {
	const now = nowOf(deps);
	const [[sub], ent, last4] = await Promise.all([
		deps.db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
		entitlement(deps.db, deps.env, userId, now),
		ownKeyLast4(deps.db, userId),
	]);
	const interval = sub?.interval === "month" || sub?.interval === "year" ? sub.interval : null;
	const status = sub?.status === "active" || sub?.status === "past_due" || sub?.status === "canceled" ? sub.status : "trialing";
	return {
		plan: ent.plan,
		interval,
		status,
		periodEnd: sub?.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
		cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
		budget: ent.publicBudget,
		stripeEnabled: stripeEnabled(deps),
		ownKeyLast4: last4,
		plans: [...PLAN_FACTS],
	};
}

const returnUrl = (deps: AppDeps, flag?: string) => `${deps.env.WEB_ORIGIN}/settings/billing${flag ? `?checkout=${flag}` : ""}`;

async function customerFor(deps: AppDeps, userId: string): Promise<string> {
	const stripe = deps.stripe!;
	const [sub] = await deps.db.select({ customer: subscriptions.stripeCustomerId }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	if (sub?.customer) return sub.customer;
	const [u] = await deps.db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, userId)).limit(1);
	if (!u) throw new BillingError("Account not found", 404);
	const customer = await stripe.customers.create({ email: u.email, name: u.name, metadata: { userId } }, { idempotencyKey: `renfy-customer-${userId}` });
	await deps.db.update(subscriptions).set({ stripeCustomerId: customer.id as string, updatedAt: nowOf(deps) }).where(eq(subscriptions.userId, userId));
	return customer.id as string;
}

export async function createPortal(deps: AppDeps, userId: string): Promise<{ url: string }> {
	if (!deps.stripe) throw new BillingError(PAYMENTS_OFF);
	const [sub] = await deps.db.select({ customer: subscriptions.stripeCustomerId }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	if (!sub?.customer) throw new BillingError("There is no billing to manage yet.");
	const session = await deps.stripe.billingPortal.sessions.create({ customer: sub.customer, return_url: returnUrl(deps) });
	return { url: session.url as string };
}

export async function createCheckout(deps: AppDeps, userId: string, body: z.infer<typeof CheckoutBody>): Promise<{ url: string }> {
	if (!deps.stripe) throw new BillingError(PAYMENTS_OFF);
	const price = deps.env.STRIPE_PRICES[`${body.plan}:${body.interval}`];
	if (!price) throw new BillingError("That plan cannot be bought yet.");
	const [sub] = await deps.db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	// Someone who already pays changes plan in the billing portal, so they are never charged twice.
	if (sub?.stripeSubscriptionId && (sub.status === "active" || sub.status === "past_due")) return createPortal(deps, userId);
	const customer = await customerFor(deps, userId);
	const session = await deps.stripe.checkout.sessions.create({
		mode: "subscription",
		customer,
		client_reference_id: userId,
		line_items: [{ price, quantity: 1 }],
		success_url: returnUrl(deps, "success"),
		cancel_url: returnUrl(deps, "cancelled"),
		metadata: { userId, plan: body.plan, interval: body.interval },
		subscription_data: { metadata: { userId, plan: body.plan, interval: body.interval } },
	});
	if (!session.url) throw new BillingError("We could not start checkout. Please try again.", 502);
	return { url: session.url as string };
}

// ------------------------------------------------------------------ webhook

function planFromSubscription(deps: AppDeps, sub: Stripe.Subscription): { plan: Plan; interval: "month" | "year" | null } {
	const item = sub.items?.data?.[0];
	const priceId = item?.price?.id;
	const fromPrice = item?.price?.metadata?.plan;
	const fromConfig = priceId ? Object.entries(deps.env.STRIPE_PRICES).find(([, id]) => id === priceId)?.[0].split(":")[0] : undefined;
	const raw = fromPrice ?? fromConfig ?? sub.metadata?.plan;
	const plan = planOf(raw);
	const recurring: string | undefined = item?.price?.recurring?.interval;
	const interval: "month" | "year" | null = recurring === "month" ? "month" : recurring === "year" ? "year" : null;
	return { plan, interval };
}

function statusOf(stripeStatus: string): "active" | "past_due" | "canceled" {
	if (stripeStatus === "past_due" || stripeStatus === "unpaid") return "past_due";
	if (stripeStatus === "canceled" || stripeStatus === "incomplete_expired") return "canceled";
	return "active";
}

async function userIdFor(db: Db, ref: { userId?: string | null; subscriptionId?: string | null; customerId?: string | null }): Promise<string | null> {
	if (ref.subscriptionId) {
		const [r] = await db.select({ id: subscriptions.userId }).from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, ref.subscriptionId)).limit(1);
		if (r) return r.id;
	}
	if (ref.customerId) {
		const [r] = await db.select({ id: subscriptions.userId }).from(subscriptions).where(eq(subscriptions.stripeCustomerId, ref.customerId)).limit(1);
		if (r) return r.id;
	}
	if (ref.userId) {
		const [r] = await db.select({ id: user.id }).from(user).where(eq(user.id, ref.userId)).limit(1);
		if (r) return r.id;
	}
	return null;
}

const idOf = (v: string | { id: string } | null | undefined): string | null => (typeof v === "string" ? v : (v?.id ?? null));

/** Copy a Stripe subscription into our row. */
async function applySubscription(deps: AppDeps, userId: string, sub: Stripe.Subscription): Promise<void> {
	const now = nowOf(deps);
	const [current] = await deps.db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	const status = statusOf(sub.status);
	const customerId = idOf(sub.customer as string | { id: string });

	if (status === "canceled") {
		// A cancelled subscription ends the paid plan. The learner keeps their work; tutoring waits for a new plan.
		// An old, replaced subscription ending must not undo a newer one.
		if (current?.stripeSubscriptionId && current.stripeSubscriptionId !== sub.id) return;
		await deps.db
			.update(subscriptions)
			.set({ plan: "trial", interval: null, status: "canceled", cancelAtPeriodEnd: false, currentPeriodStart: null, currentPeriodEnd: null, stripeSubscriptionId: null, updatedAt: now })
			.where(eq(subscriptions.userId, userId));
		if (current && current.plan !== "trial") await track(deps.db, { userId, name: "plan_changed", props: { from: current.plan, to: "trial", reason: "cancelled" } });
		return;
	}

	const { plan, interval } = planFromSubscription(deps, sub);
	const item = sub.items?.data?.[0];
	const from = planOf(current?.plan);
	const anchor = anchorAfterChange(from, plan, (current?.startedAt ?? now).toISOString(), now.toISOString());
	await deps.db
		.update(subscriptions)
		.set({
			plan,
			interval,
			status,
			startedAt: new Date(anchor),
			currentPeriodStart: item?.current_period_start ? new Date(item.current_period_start * 1000) : null,
			currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
			cancelAtPeriodEnd: sub.cancel_at_period_end === true,
			stripeSubscriptionId: sub.id,
			...(customerId ? { stripeCustomerId: customerId } : {}),
			updatedAt: now,
		})
		.where(eq(subscriptions.userId, userId));
	if (from !== plan) await track(deps.db, { userId, name: "plan_changed", props: { from, to: plan, interval } });
}

export interface WebhookResult {
	received: true;
	handled: boolean;
}

/** Verify and apply one Stripe event. Throws BillingError(400) for a bad signature. */
export async function handleWebhook(deps: AppDeps, rawBody: string, signature: string | undefined): Promise<WebhookResult> {
	const secret = deps.env.STRIPE_WEBHOOK_SECRET;
	if (!deps.stripe || !secret) throw new BillingError(PAYMENTS_OFF);
	if (!signature) throw new BillingError("Missing signature", 400);
	let event: Stripe.Event;
	try {
		event = deps.stripe.webhooks.constructEvent(rawBody, signature, secret) as Stripe.Event;
	} catch {
		throw new BillingError("Bad signature", 400);
	}

	switch (event.type) {
		case "checkout.session.completed": {
			const session = event.data.object as Stripe.Checkout.Session;
			const subId = idOf(session.subscription);
			const userId = await userIdFor(deps.db, { userId: session.client_reference_id ?? session.metadata?.userId, subscriptionId: subId, customerId: idOf(session.customer as string | null) });
			if (!userId || !subId) return { received: true, handled: false };
			const sub = (await deps.stripe.subscriptions.retrieve(subId)) as Stripe.Subscription;
			// Make sure we know the customer even if the session came from a link we did not create.
			await applySubscription(deps, userId, sub);
			const seen = await deps.db
				.select({ id: events.id })
				.from(events)
				.where(and(eq(events.name, "checkout_completed"), sql`${events.props}->>'sessionId' = ${session.id}`))
				.limit(1);
			if (seen.length === 0) await track(deps.db, { userId, name: "checkout_completed", props: { sessionId: session.id, plan: planFromSubscription(deps, sub).plan } });
			return { received: true, handled: true };
		}
		case "customer.subscription.updated":
		case "customer.subscription.deleted": {
			const sub = event.data.object as Stripe.Subscription;
			const userId = await userIdFor(deps.db, { userId: sub.metadata?.userId, subscriptionId: sub.id, customerId: idOf(sub.customer as string | { id: string }) });
			if (!userId) return { received: true, handled: false };
			if (event.type === "customer.subscription.deleted") await applySubscription(deps, userId, { ...sub, status: "canceled" } as Stripe.Subscription);
			else await applySubscription(deps, userId, sub);
			return { received: true, handled: true };
		}
		case "invoice.payment_failed": {
			const invoice = event.data.object as Stripe.Invoice;
			const userId = await userIdFor(deps.db, { customerId: idOf(invoice.customer as string | { id: string } | null) });
			if (!userId) return { received: true, handled: false };
			await deps.db.update(subscriptions).set({ status: "past_due", updatedAt: nowOf(deps) }).where(eq(subscriptions.userId, userId));
			return { received: true, handled: true };
		}
		default:
			return { received: true, handled: false };
	}
}
