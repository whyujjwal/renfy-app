import { useCallback, useState } from "react";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@renfy/client";
import { useApi } from "@renfy/client/react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { StartChatBody } from "@renfy/core/contract";

/** The reasons a start can fail, in plain words. */
export const START_FAILURE = "That did not start. Check your connection and try again.";

export interface StartProblem {
	message: string;
	notice?: BudgetNotice;
}

export function problemFrom(err: unknown): StartProblem {
	if (err instanceof ApiError) return { message: err.message, notice: err.notice };
	return { message: START_FAILURE };
}

/** Start (or open) a chat and go to it. `busy` names what is starting so its button can say so. */
export function useStartChat() {
	const api = useApi();
	const router = useRouter();
	const qc = useQueryClient();
	const [busy, setBusy] = useState<string | null>(null);
	const [problem, setProblem] = useState<StartProblem | null>(null);

	const open = useCallback(
		(chatId: string) => {
			router.push({ pathname: "/chat/[id]", params: { id: chatId } });
		},
		[router],
	);

	const start = useCallback(
		/** Resolves true once the chat is open, false when it could not start (`problem` says why). */
		async (key: string, body: StartChatBody): Promise<boolean> => {
			setBusy(key);
			setProblem(null);
			try {
				const { chatId } = await api.call("startChat", { body });
				await qc.invalidateQueries({ queryKey: ["chats"] });
				open(chatId);
				return true;
			} catch (err) {
				setProblem(problemFrom(err));
				return false;
			} finally {
				setBusy(null);
			}
		},
		[api, qc, open],
	);

	return { start, open, busy, problem, clearProblem: () => setProblem(null) };
}
