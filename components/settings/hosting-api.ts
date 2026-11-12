/**
 * The sign-in gateway's API, as the hosted Settings sections call it (same
 * origin, /hosting-api/*). Every call answers { ok, data } or { ok: false,
 * error } with the gateway's own {error} text, so the page can show it.
 */
export type HostingResult<T> = { ok: true; data: T } | { ok: false; error: string };

export type HostingRole = "owner" | "member";

export interface HostingMe {
	id: string;
	email: string;
	name: string;
	role: HostingRole;
}

export interface HostingInvite {
	code: string;
	link: string;
	note?: string;
	createdAt: string;
	expiresAt: string;
	usedAt?: string;
	usedByEmail?: string;
}

export interface HostingInviteRequest {
	id: string;
	email: string;
	/** Written by a stranger: show it as plain text only. */
	note: string;
	createdAt: string;
}

export interface HostingMember {
	id: string;
	email: string;
	name: string;
	role: HostingRole;
	createdAt: string;
	lastActiveAt?: string;
	disabled: boolean;
	/** The public address, or null when none. */
	handle: string | null;
	/** The owner has switched this person's public profile off. */
	profileBlocked: boolean;
	status: "running" | "starting" | "stopped";
	plan: HostingPlan;
	/** Dollars the person may spend on AI in a period; null for no limit. */
	budgetUsd: number | null;
	spentUsd: number;
	periodEnd: string | null;
}

export type HostingPlan = "trial" | "steady" | "daily" | "own_key" | "unlimited";
export const PLAN_LABELS: Record<HostingPlan, string> = { trial: "Free trial", steady: "Steady", daily: "Daily", own_key: "Own key", unlimited: "Unlimited" };

export async function hostingCall<T = null>(
	path: string,
	init: { method?: string; body?: unknown } = {},
	fetchImpl: typeof fetch = fetch,
): Promise<HostingResult<T>> {
	let res: Response;
	try {
		res = await fetchImpl(`/hosting-api${path}`, {
			method: init.method ?? "GET",
			headers: init.body === undefined ? undefined : { "content-type": "application/json" },
			body: init.body === undefined ? undefined : JSON.stringify(init.body),
		});
	} catch {
		return { ok: false, error: "Couldn’t reach the server. Check your connection and try again." };
	}
	if (res.status === 204) return { ok: true, data: null as T };
	const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
	if (!res.ok) return { ok: false, error: body?.error ?? `Something went wrong (error ${res.status}).` };
	return { ok: true, data: body as T };
}

/** Compact local date for a timestamp. */
export function shortDate(iso: string | undefined): string {
	if (!iso) return "";
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
