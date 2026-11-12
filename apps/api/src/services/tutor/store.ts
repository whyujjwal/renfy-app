/** Reading and writing a chat and its messages. Every read is scoped to the learner, so another learner's id is simply "no such chat". */
import { and, asc, eq } from "drizzle-orm";
import { chatMessages, chats, type Chat, type Db } from "@renfy/db";
import type { Block, MessageMeta, StoredMessage } from "./types.ts";

export async function loadChat(db: Db, userId: string, chatId: string): Promise<Chat | null> {
	const [row] = await db
		.select()
		.from(chats)
		.where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
		.limit(1);
	return row ?? null;
}

export async function loadMessages(db: Db, chatId: string): Promise<StoredMessage[]> {
	const rows = await db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId)).orderBy(asc(chatMessages.seq));
	return rows.map((r) => ({
		id: r.id,
		seq: r.seq,
		role: r.role as "user" | "assistant",
		content: r.content as Block[],
		meta: (r.meta ?? null) as MessageMeta | null,
		createdAt: r.createdAt,
	}));
}

export async function appendMessage(
	db: Db,
	chatId: string,
	message: { id?: string; seq: number; role: "user" | "assistant"; content: Block[]; meta?: MessageMeta | null },
	at: Date,
): Promise<StoredMessage> {
	const id = message.id ?? crypto.randomUUID();
	const meta = message.meta && Object.keys(message.meta).length ? message.meta : null;
	await db.insert(chatMessages).values({ id, chatId, seq: message.seq, role: message.role, content: message.content, meta, createdAt: at });
	return { id, seq: message.seq, role: message.role, content: message.content, meta, createdAt: at };
}

export async function setMessageMeta(db: Db, id: string, meta: MessageMeta): Promise<void> {
	await db.update(chatMessages).set({ meta }).where(eq(chatMessages.id, id));
}

export async function deleteMessage(db: Db, id: string): Promise<void> {
	await db.delete(chatMessages).where(eq(chatMessages.id, id));
}
