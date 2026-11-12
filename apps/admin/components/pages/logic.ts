import type { AdminRetention, SeriesPoint } from "@renfy/core/contract";
import { planName } from "@/lib/format";

export function sum(series: SeriesPoint[]): number {
	return series.reduce((a, p) => a + p.value, 0);
}

/** Mean of the days that have a value; 0 when there are none. */
export function mean(series: SeriesPoint[]): number {
	return series.length === 0 ? 0 : sum(series) / series.length;
}

/** "section_finished" -> "Section finished" */
export function humanize(name: string): string {
	const s = name.replace(/[_-]+/g, " ").trim();
	return s ? s[0]!.toUpperCase() + s.slice(1) : name;
}

export function platformName(p: string): string {
	const names: Record<string, string> = { web: "Web", ios: "iPhone", android: "Android", mobile: "Phone", api: "API" };
	return names[p] ?? humanize(p);
}

/** A record of counts to donut slices, biggest first, zero slices dropped. */
export function toSlices(rec: Record<string, number>, label: (k: string) => string = humanize): Array<{ name: string; value: number }> {
	return Object.entries(rec)
		.filter(([, v]) => v > 0)
		.sort((a, b) => b[1] - a[1])
		.map(([k, v]) => ({ name: label(k), value: v }));
}

/** "graph" is the knowledge graph reading sessions and notes; it gets its own line so its real cost shows. */
export function workName(work: string): string {
	return work === "graph" ? "Graph extraction" : humanize(work);
}
export { planName };

/** Shade for a retention cell: how much of the primary colour to mix in, 0..1 -> percent. */
export function shadePercent(share: number): number {
	const s = Math.max(0, Math.min(1, share));
	return Math.round(8 + s * 62);
}

/** Weighted average retention per week across cohorts that reached that week. */
export function cohortAverage(cohorts: AdminRetention["cohorts"]): Array<number | null> {
	const weeks = Math.max(0, ...cohorts.map((c) => c.retained.length));
	const out: Array<number | null> = [];
	for (let k = 0; k < weeks; k++) {
		let people = 0;
		let kept = 0;
		for (const c of cohorts) {
			const v = c.retained[k];
			if (v === undefined || c.size === 0) continue;
			people += c.size;
			kept += v * c.size;
		}
		out.push(people === 0 ? null : kept / people);
	}
	return out;
}

/** "2026-11-09" -> "Week of 9 Nov" */
export function weekLabel(week: string): string {
	const d = new Date(`${week.slice(0, 10)}T00:00:00Z`);
	if (Number.isNaN(d.getTime())) return week;
	return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Funnel steps to bars, with the share of the first step. */
export function funnelBars(funnel: Array<{ step: string; learners: number }>): Array<{ label: string; value: number }> {
	return funnel.map((f) => ({ label: humanize(f.step), value: f.learners }));
}

/** A short one-line summary of event props. */
export function propsSummary(props: Record<string, unknown>): string {
	const parts: string[] = [];
	for (const [k, v] of Object.entries(props)) {
		if (v === null || v === undefined || typeof v === "object") continue;
		parts.push(`${humanize(k).toLowerCase()} ${String(v)}`);
		if (parts.length === 3) break;
	}
	return parts.join(", ");
}

/** What a patch asks, in words, for the confirmation. */
export function describePatch(patch: { plan?: string; role?: string; banned?: boolean; profileBlocked?: boolean }, who: string): { title: string; body: string; action: string; destructive: boolean } {
	if (patch.plan !== undefined) return { title: `Change plan to ${planName(patch.plan)}?`, body: `${who} moves to the ${planName(patch.plan)} plan straight away.`, action: "Change plan", destructive: false };
	if (patch.role === "admin") return { title: "Make this person an admin?", body: `${who} will be able to see everything in this area and change other learners.`, action: "Make admin", destructive: false };
	if (patch.role === "learner") return { title: "Remove admin access?", body: `${who} will no longer be able to open this area.`, action: "Remove admin", destructive: true };
	if (patch.banned === true) return { title: "Ban this learner?", body: `${who} is signed out everywhere and cannot sign in until you unban them.`, action: "Ban", destructive: true };
	if (patch.banned === false) return { title: "Unban this learner?", body: `${who} can sign in again.`, action: "Unban", destructive: false };
	if (patch.profileBlocked === true) return { title: "Block the public profile?", body: `The public page for ${who} stops showing.`, action: "Block profile", destructive: true };
	return { title: "Unblock the public profile?", body: `The public page for ${who} can show again.`, action: "Unblock profile", destructive: false };
}

/** A sign-up source as the overview shows it. */
export function sourceName(source: string): string {
	if (source === "unknown") return "Not recorded";
	if (source === "direct") return "Direct";
	return source;
}

const MEDIUM_NAMES: Record<string, string> = {
	search: "Search engine",
	ai: "AI assistant",
	social: "Social or community",
	referral: "Another site",
	campaign: "Tagged link",
	direct: "Typed or bookmarked",
	unknown: "Phone app or no cookie",
};

export function mediumName(medium: string): string {
	return MEDIUM_NAMES[medium] ?? humanize(medium);
}

/** Share of a source's sign-ups that reached a step, 0..1 (0 when nobody signed up). */
export function shareOf(part: number, whole: number): number {
	return whole > 0 ? part / whole : 0;
}
