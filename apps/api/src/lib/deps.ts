/**
 * The outside world the app uses, as small interfaces so tests can pass fakes.
 * The real Anthropic and Stripe clients satisfy these; callers cast the loosely
 * typed results to the SDK types they need.
 */
import type { Db } from "@renfy/db";
import type { Env } from "../env.ts";
import type { GuardOptions } from "../services/models/outbound.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface AnthropicLike {
	messages: {
		create(params: any, options?: any): Promise<any>;
		stream(params: any, options?: any): any;
	};
}

export interface StripeLike {
	customers: { create(params: any, options?: any): Promise<any> };
	checkout: { sessions: { create(params: any, options?: any): Promise<any> } };
	billingPortal: { sessions: { create(params: any, options?: any): Promise<any> } };
	subscriptions: { retrieve(id: string, params?: any): Promise<any>; update?(id: string, params: any): Promise<any> };
	webhooks: { constructEvent(payload: string | Uint8Array, signature: string, secret: string): any };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface AppDeps {
	db: Db;
	env: Env;
	/** The shared Anthropic client (the owner's key). Absent when ANTHROPIC_API_KEY is unset. */
	anthropic?: AnthropicLike;
	/** Builds a client for a learner's own key (Own key plan). Tests fake it. */
	makeAnthropic?: (apiKey: string) => AnthropicLike;
	stripe?: StripeLike;
	/** How the server reaches a learner's chosen endpoints and the web. Tests fake the network edge here. */
	outbound?: GuardOptions & { fetch?: (url: string, init?: RequestInit) => Promise<Response> };
	/** The clock. Tests control it. */
	now?: () => Date;
}

export function nowOf(deps: Pick<AppDeps, "now">): Date {
	return deps.now ? deps.now() : new Date();
}
