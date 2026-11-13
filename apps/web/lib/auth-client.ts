"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient, inferAdditionalFields } from "better-auth/client/plugins";

// The browser talks to its own origin; Next rewrites /api/* to the API server.
// During server rendering there is no window, so a placeholder origin is used (nothing is fetched then).
const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin;

export const authClient = createAuthClient({
	baseURL: origin,
	plugins: [
		adminClient(),
		inferAdditionalFields({
			user: { timeZone: { type: "string", required: false } },
		}),
	],
});

export const { useSession, signIn, signUp, signOut } = authClient;

/** Only follow same-site paths after signing in. */
export function safeNext(next: string | null | undefined, fallback = "/tracks"): string {
	if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
	return next;
}
