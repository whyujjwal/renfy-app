/**
 * The Notebook page's data (Renfy mind gym): the takeaways on finished
 * sections and on learning-log entries, composed into the pure view
 * (src/core/notebook.ts). Archived tracks are included: putting a track away
 * does not throw away what the learner wrote in it.
 */
import { buildNotebook, type NotebookView } from "../core/notebook.ts";
import { courseViews } from "./courses.ts";
import { listLogEntries } from "./learning-log.ts";

export function notebookView(): NotebookView {
	return buildNotebook({ courses: courseViews({ includeArchived: true }), log: listLogEntries() });
}
