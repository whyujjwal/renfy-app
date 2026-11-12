"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

// Same origin: Next rewrites /api to the API server.
export const authClient = createAuthClient({
	baseURL: typeof window !== "undefined" ? window.location.origin : "http://localhost:3001",
	plugins: [adminClient()],
});

export const { useSession, signIn, signOut } = authClient;

export function isAdminUser(user: unknown): boolean {
	return (user as { role?: string } | null | undefined)?.role === "admin";
}
