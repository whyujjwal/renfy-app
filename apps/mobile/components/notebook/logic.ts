import { filterNotebook, notebookDay, notebookMonths, type NotebookItem } from "@renfy/core/notebook";

export type NotebookRow = { type: "month"; key: string; label: string } | { type: "item"; key: string; item: NotebookItem; day: string };

/** Search and track filter, then month headings between the takeaways, as one flat list. */
export function notebookRows(items: readonly NotebookItem[], f: { query?: string; trackId?: string | null }): NotebookRow[] {
	const rows: NotebookRow[] = [];
	for (const m of notebookMonths(filterNotebook(items, f))) {
		rows.push({ type: "month", key: `m:${m.key}`, label: m.label });
		for (const item of m.items) rows.push({ type: "item", key: item.id, item, day: notebookDay(item.at) });
	}
	return rows;
}

export function countLine(n: number): string {
	return n === 1 ? "1 takeaway" : `${n} takeaways`;
}
