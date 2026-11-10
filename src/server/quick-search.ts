/** Quick search (Renfy mind gym): the index of everything a learner can jump to. */
import { buildQuickIndex, type QuickItem } from "../core/quick-search.ts";
import { listChats } from "./chats.ts";
import { courseViews } from "./courses.ts";

export function quickSearchIndex(): QuickItem[] {
	const chats = listChats();
	return buildQuickIndex({
		courses: courseViews(),
		sessions: chats.map((c) => ({ id: c.id, title: c.title, kind: c.kind, updatedAt: c.updatedAt })),
	});
}
