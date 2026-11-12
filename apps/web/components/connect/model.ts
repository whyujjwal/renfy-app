import type { ConnectDeviceView, ConnectProviderReport } from "@renfy/core/connect";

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

/** The commands for the setup steps. Until the program is packaged, it runs from the Renfy folder with pnpm. */
export function setupCommands(origin: string) {
	const run = "pnpm --filter @renfy/connect start";
	return {
		install: "pnpm install",
		login: `${run} login chatgpt`,
		pair: `${run} pair --server ${origin}`,
		run: `${run} run`,
	};
}

export function tokenProblem(name: string): string | null {
	const n = name.trim();
	if (!n) return "Give this computer a name.";
	if (n.length > 40) return "Use 40 characters or fewer.";
	return null;
}
