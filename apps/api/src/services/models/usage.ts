/** What a learner on their own connection has used in one chat: the live meter. Renfy-plan learners never see this. */
import { and, desc, eq } from "drizzle-orm";
import type { ChatUsageView } from "@renfy/core/connections";
import { aiUsage, chats } from "@renfy/db";
import type { AppDeps } from "../../lib/deps.ts";
import { ConnectionError, chatModelView } from "./connections.ts";

export async function chatUsage(deps: AppDeps, userId: string, chatId: string): Promise<ChatUsageView> {
	const [chat] = await deps.db.select({ id: chats.id }).from(chats).where(and(eq(chats.id, chatId), eq(chats.userId, userId))).limit(1);
	if (!chat) throw new ConnectionError(404, "No such chat");
	const rows = await deps.db
		.select()
		.from(aiUsage)
		.where(and(eq(aiUsage.chatId, chatId), eq(aiUsage.userId, userId), eq(aiUsage.ownKey, true)))
		.orderBy(desc(aiUsage.createdAt));
	const priced = rows.filter((r) => !r.estimated);
	const last = rows.find((r) => r.work === "turn");
	const model = await chatModelView(deps, userId, chatId);
	return {
		calls: rows.length,
		inputTokens: rows.reduce((n, r) => n + r.inputTokens, 0),
		outputTokens: rows.reduce((n, r) => n + r.outputTokens, 0),
		cacheReadTokens: rows.reduce((n, r) => n + r.cacheReadTokens, 0),
		lastContextTokens: last ? last.inputTokens + last.outputTokens + last.cacheReadTokens + last.cacheWriteTokens : null,
		contextWindow: model.contextTokens,
		usd: priced.length ? priced.reduce((n, r) => n + r.usd, 0) : null,
		partlyUnpriced: rows.some((r) => r.estimated),
	};
}
