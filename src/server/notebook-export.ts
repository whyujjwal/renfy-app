/** The notebook as a Markdown file (Renfy): the same takeaways the Notebook page lists. */
import { notebookFileName, notebookMarkdown } from "../core/notebook-export.ts";
import { notebookView } from "./notebook.ts";

export function notebookDownload(now = new Date()): { name: string; text: string } {
	return { name: notebookFileName(now), text: notebookMarkdown(notebookView(), now) };
}
