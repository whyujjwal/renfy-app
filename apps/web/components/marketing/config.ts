import { PLAN_FACTS } from "@renfy/core/pricing";
import type { PublicConfig } from "@renfy/core/contract";

/**
 * What the public pages need to know about this Renfy: whether people can join,
 * and which plans exist. Read on the server from the API. If the API cannot be
 * reached the pages still render, and the main button says "Sign in" because
 * we cannot promise a sign-up that may not work.
 */
export const FALLBACK_CONFIG: PublicConfig = {
	signups: "closed",
	pricing: false,
	stripeEnabled: false,
	googleSignIn: false,
	sourceUrl: null,
	plans: [...PLAN_FACTS],
};

export async function fetchPublicConfig(): Promise<PublicConfig> {
	const base = process.env.API_URL ?? "http://localhost:4000";
	try {
		const res = await fetch(`${base}/api/v1/public/config`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
		if (!res.ok) return FALLBACK_CONFIG;
		const body = (await res.json()) as Partial<PublicConfig>;
		return {
			...FALLBACK_CONFIG,
			...body,
			plans: Array.isArray(body.plans) && body.plans.length > 0 ? body.plans : FALLBACK_CONFIG.plans,
		};
	} catch {
		return FALLBACK_CONFIG;
	}
}

export type Signups = PublicConfig["signups"];

export interface Cta {
	href: string;
	label: string;
}

/** The one main call to action, worded for how people can join. `page` is where it is shown, so "#request" works. */
export function primaryCta(signups: Signups, page: "landing" | "pricing" = "landing", pricing = true): Cta {
	if (signups === "open") return { href: "/sign-up", label: pricing ? "Start the free trial" : "Start learning, free" };
	if (signups === "closed") return { href: "/sign-in", label: "Sign in" };
	return { href: page === "landing" ? "#request" : "/#request", label: "Ask for an invite" };
}

/** Only a plain http(s) address is accepted as the source link; anything else is dropped. */
export function safeSourceUrl(raw: string | null | undefined): string | null {
	const text = (raw ?? "").trim();
	if (!text || text.length > 500) return null;
	try {
		const u = new URL(text);
		return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
	} catch {
		return null;
	}
}
