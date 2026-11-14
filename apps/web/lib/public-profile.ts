import { cache } from "react";
import type { PublicProfile } from "@renfy/core/profile";
import { cleanHandle, HANDLE_PATTERN } from "@/components/profile/model";

export type Loaded = { kind: "ok"; profile: PublicProfile } | { kind: "missing" } | { kind: "busy" };

/** One fetch per visit, shared by a page, its metadata and its pictures. Private and unknown handles are both "missing". */
export const loadProfile = cache(async (handle: string): Promise<Loaded> => {
	if (!HANDLE_PATTERN.test(handle)) return { kind: "missing" };
	const api = process.env.API_URL ?? "http://localhost:4000";
	try {
		const res = await fetch(`${api}/api/v1/public/profiles/${encodeURIComponent(handle)}`, { cache: "no-store" });
		if (res.status === 404) return { kind: "missing" };
		if (!res.ok) return { kind: "busy" };
		return { kind: "ok", profile: (await res.json()) as PublicProfile };
	} catch {
		return { kind: "busy" };
	}
});

/** The handle in a route's params, cleaned. An address that cannot be decoded is simply a handle that is not there. */
export async function handleOf(params: Promise<{ handle: string }>): Promise<string> {
	const raw = (await params).handle;
	try {
		return cleanHandle(decodeURIComponent(raw));
	} catch {
		return "";
	}
}
