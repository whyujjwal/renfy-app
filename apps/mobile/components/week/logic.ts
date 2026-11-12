/** The `of` date inside a week link such as "/week?of=2026-11-02", or undefined. */
export function weekOf(href: string | null | undefined): string | undefined {
	if (!href) return undefined;
	const m = /[?&]of=(\d{4}-\d{2}-\d{2})/.exec(href);
	return m?.[1];
}

export function goalLine(w: { minutes: number; goalMinutes: number; studyDays: number }): string {
	const days = w.studyDays === 1 ? "1 day" : `${w.studyDays} days`;
	return `${days} studied, ${w.minutes} of ${w.goalMinutes} minutes.`;
}

/** The reflection can be saved when it differs from what is stored. */
export function reflectionChanged(stored: string, draft: string): boolean {
	return stored.trim() !== draft.trim();
}

/** The week as plain text, for the share sheet. */
export function weekAsText(w: { range: string; summary: string; groups: { trackTitle: string | null; items: { label: string; title: string }[] }[]; takeaways: { text: string }[]; reflection: string }): string {
	const lines = [`Week of ${w.range}`, w.summary];
	for (const g of w.groups) {
		lines.push("", g.trackTitle ?? "Other");
		for (const i of g.items) lines.push(`- ${i.label}: ${i.title}`);
	}
	if (w.takeaways.length) {
		lines.push("", "What I wrote down");
		for (const t of w.takeaways) lines.push(`- ${t.text}`);
	}
	if (w.reflection.trim()) lines.push("", "Reflection", w.reflection.trim());
	return lines.join("\n");
}
