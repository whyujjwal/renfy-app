export function int(n: number): string {
	return Math.round(n).toLocaleString("en-US");
}

export function usd(n: number): string {
	const digits = Math.abs(n) >= 100 ? 0 : 2;
	return `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** 0..1 -> "42%" */
export function pct(share: number, digits = 0): string {
	return `${(share * 100).toFixed(digits)}%`;
}

/** "2026-11-12" -> "12 Nov" */
export function shortDay(day: string): string {
	const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
	if (Number.isNaN(d.getTime())) return day;
	return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function dateTime(iso: string | null): string {
	if (!iso) return "Never";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Plan ids to words. */
export function planName(plan: string): string {
	const names: Record<string, string> = { trial: "Trial", steady: "Steady", daily: "Daily", own_key: "Your own AI", unlimited: "Unlimited", free: "Free" };
	return names[plan] ?? plan.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}
