/**
 * How a learner's paired computers are doing, in words. Pure. Moved from the web so the phone says the same things.
 */
import type { ConnectDeviceView, ConnectProviderReport } from "./connect.ts";

/** "just now", "3m ago", "2h ago", "5 days ago". Never a clock time, so server and browser agree. */
export function lastSeenText(iso: string | null, now: Date): string {
	if (!iso) return "Never";
	const sec = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
	if (sec < 45) return "Just now";
	const min = Math.round(sec / 60);
	if (min < 60) return `${min}m ago`;
	const hr = Math.round(min / 60);
	if (hr < 24) return `${hr}h ago`;
	const days = Math.round(hr / 24);
	return days === 1 ? "Yesterday" : `${days} days ago`;
}

export interface ComputerSummary {
	online: boolean;
	/** The most recent contact across all paired computers. */
	lastSeen: string | null;
	/** Providers and models offered by computers that are online now. */
	providers: ConnectProviderReport[];
}

export function summarize(devices: ConnectDeviceView[]): ComputerSummary {
	const lastSeen = devices.map((d) => d.lastUsedAt).filter((x): x is string => x !== null).sort().at(-1) ?? null;
	const merged = new Map<string, ConnectProviderReport>();
	for (const d of devices.filter((d) => d.online)) {
		for (const p of d.providers) {
			const have = merged.get(p.id);
			const models = new Map((have?.models ?? []).map((m) => [m.id, m]));
			for (const m of p.models) models.set(m.id, m);
			merged.set(p.id, { ...p, models: [...models.values()] });
		}
	}
	return { online: devices.some((d) => d.online), lastSeen, providers: [...merged.values()] };
}
