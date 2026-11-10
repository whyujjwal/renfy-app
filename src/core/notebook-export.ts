/**
 * The notebook as one Markdown file (Renfy), pure: every takeaway grouped by
 * track, ready to paste into notes or keep as a file.
 */
import type { NotebookView } from "./notebook.ts";
import { notebookDay } from "./notebook.ts";
import { localDay } from "./study.ts";

export function notebookFileName(now: Date): string {
	return `renfy-notebook-${localDay(now)}.md`;
}

export function notebookMarkdown(view: NotebookView, now: Date): string {
	const out: string[] = ["# My Renfy notebook", "", `Saved on ${localDay(now)}. ${view.items.length === 1 ? "1 takeaway" : `${view.items.length} takeaways`}.`, ""];
	if (view.items.length === 0) {
		out.push("Nothing written yet. Write one line when you finish something, and it shows up here.", "");
		return out.join("\n");
	}
	const line = (i: NotebookView["items"][number]) => {
		const when = notebookDay(i.at);
		const text = i.text.replace(/\s*\n\s*/g, " ");
		return `- ${text} (${[i.source, when].filter(Boolean).join(", ")})`;
	};
	for (const t of view.tracks) {
		out.push(`## ${t.title}`, ...view.items.filter((i) => i.trackId === t.id).map(line), "");
	}
	const loose = view.items.filter((i) => !i.trackId);
	if (loose.length > 0) out.push("## Other study", ...loose.map(line), "");
	return out.join("\n");
}
