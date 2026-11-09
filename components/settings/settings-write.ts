/**
 * The one way the Settings page saves a section: PUT the whole section to
 * /api/settings/<section> and hand back what the server stored (or its
 * error text). Pure apart from the fetch it is given, so tests inject a
 * fake and the page passes the real one.
 */
import type { UserSettings } from "@/src/core";

export type SettingsWriteSection =
	| "general"
	| "agent"
	| "models"
	| "appearance"
	| "graph"
	| "compaction"
	| "dictation"
	| "claudeCode"
	| "study";

export type SettingsWriteResult =
	| { ok: true; settings: UserSettings | null; fileAccessError: string | null }
	| { ok: false; error: string };

export async function putSettingsSection(
	section: SettingsWriteSection,
	body: object,
	fetchImpl: typeof fetch = fetch,
): Promise<SettingsWriteResult> {
	let res: Response;
	try {
		res = await fetchImpl(`/api/settings/${section}`, {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	} catch {
		return { ok: false, error: "Couldn’t reach Renfy. Check your connection and try again." };
	}
	if (!res.ok) {
		const detail = (await res.json().catch(() => ({}))) as { error?: string };
		return { ok: false, error: detail.error ?? `That didn’t save (error ${res.status}).` };
	}
	const reply = (await res.json().catch(() => null)) as { settings?: UserSettings; fileAccessError?: string } | null;
	return { ok: true, settings: reply?.settings ?? null, fileAccessError: reply?.fileAccessError ?? null };
}
