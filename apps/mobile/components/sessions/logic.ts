import type { ChatSummary } from "@renfy/core/contract";
import { agoLabel, filterSessions, kindLabel, type SessionFilter } from "@renfy/core/sessions";

/** The rows of the phone's session list: the tab applied, each with what kind it is and how long ago. */
export function sessionRows(chats: readonly ChatSummary[], filter: SessionFilter, now: Date): Array<{ id: string; title: string; detail: string }> {
	return filterSessions(chats, filter).map((c) => ({ id: c.id, title: c.title, detail: `${kindLabel(c)}, ${agoLabel(c.updatedAt, now)}` }));
}
