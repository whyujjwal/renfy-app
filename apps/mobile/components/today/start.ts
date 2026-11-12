import { useCallback, useState } from "react";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@renfy/client";
import { useApi } from "@renfy/client/react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { StartChatBody } from "@renfy/core/contract";
import { START_FAILURE } from "./words";

export interface StartProblem {
	message: string;
	notice?: BudgetNotice;
}

export function problemFrom(err: unknown): StartProblem {
	if (err instanceof ApiError) return { message: err.message, notice: err.notice };
	return { message: START_FAILURE };
}

/** The lesson the welcome screen starts for a brand-new learner: Today opens it once the learner is signed in and set up. */
let afterWelcome: string | null = null;
export function holdChatForToday(chatId: string): void {
	afterWelcome = chatId;
}
export function takeChatForToday(): string | null {
	const id = afterWelcome;
	afterWelcome = null;
	return id;
}

/** Start (or open) a chat and go to it. `busy` names what is starting so its button can say so. */
export function useStartChat() {
	const api = useApi();
	const router = useRouter();
	const qc = useQueryClient();
	const [busy, setBusy] = useState<string | null>(null);
	const [problem, setProblem] = useState<StartProblem | null>(null);

	const open = useCallback(
		(chatId: string, set?: 1 | 2 | 3) => {
			router.push({ pathname: "/chat/[id]", params: set ? { id: chatId, set: String(set) } : { id: chatId } });
		},
		[router],
	);

	const start = useCallback(
		async (key: string, body: StartChatBody, set?: 1 | 2 | 3) => {
			setBusy(key);
			setProblem(null);
			try {
				const { chatId } = await api.call("startChat", { body });
				await qc.invalidateQueries({ queryKey: ["today"] });
				open(chatId, set);
			} catch (err) {
				setProblem(problemFrom(err));
			} finally {
				setBusy(null);
			}
		},
		[api, qc, open],
	);

	return { start, open, busy, problem, clearProblem: () => setProblem(null) };
}
