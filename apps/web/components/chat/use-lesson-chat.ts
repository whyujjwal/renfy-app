"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { endpointKey, useApi, useEndpoint } from "@renfy/client/react";
import type { BudgetNotice } from "@renfy/core/budget";
import { applyStreamEvent, withLearnerInput } from "./state";
import type { ChatView, TranscriptItem, TurnInput } from "./types";

export type TutorStatus = "thinking" | "searching" | "writing";

export interface LessonChat {
	chat: ChatView | undefined;
	loading: boolean;
	loadError: string | null;
	items: TranscriptItem[];
	pending: string | null;
	/** This browser is receiving a turn right now. */
	streaming: boolean;
	/** A turn is running that this tab is not receiving (a reload, another device). */
	elsewhere: boolean;
	status: TutorStatus | null;
	error: string | null;
	notice: BudgetNotice | null;
	/** A quiet note from the model layer, such as a long chat being trimmed for a smaller model. */
	contextNote: string | null;
	send: (input: TurnInput) => Promise<void>;
	clearError: () => void;
}

const POLL_MS = 2000;

/**
 * One lesson: the saved transcript, plus the turn being streamed. After every
 * turn the saved copy is fetched again and wins, so the page never drifts from
 * what the server kept. If the connection drops, the tutor still finishes and
 * the page keeps asking until it has.
 */
export function useLessonChat(chatId: string): LessonChat {
	const api = useApi();
	const qc = useQueryClient();
	const [streaming, setStreaming] = useState(false);
	const streamingRef = useRef(false);
	const query = useEndpoint(
		"chat",
		{ params: { id: chatId } },
		{
			staleTime: 0,
			refetchOnMount: "always",
			refetchInterval: (q) => ((q.state.data?.running || q.state.data?.items.some((i) => i.type === "work" && (i.status === "queued" || i.status === "running"))) && !streamingRef.current ? POLL_MS : false),
		},
	);
	const data = query.data;

	const [items, setItems] = useState<TranscriptItem[]>([]);
	const [pending, setPending] = useState<string | null>(null);
	const [status, setStatus] = useState<TutorStatus | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<BudgetNotice | null>(null);
	const [contextNote, setContextNote] = useState<string | null>(null);

	// The saved copy is the truth whenever this tab is not in the middle of a turn.
	useEffect(() => {
		if (!data || streamingRef.current) return;
		setItems(data.items);
		setPending(data.pending);
	}, [data]);

	const abortRef = useRef<AbortController | null>(null);
	useEffect(() => () => abortRef.current?.abort(), []);

	const send = useCallback(
		async (input: TurnInput) => {
			if (streamingRef.current) return;
			streamingRef.current = true;
			setStreaming(true);
			setError(null);
			setNotice(null);
			setContextNote(null);
			setStatus("thinking");
			const ctl = new AbortController();
			abortRef.current = ctl;
			setItems((cur) => withLearnerInput(cur, input, `local-${crypto.randomUUID()}`));
			setPending(null);
			let finished = false;
			try {
				await api.streamTurn(
					chatId,
					input,
					(ev) => {
						if (ev.type === "status") setStatus(ev.status);
						else if (ev.type === "notice") setContextNote(ev.message);
						else if (ev.type === "text" || ev.type === "item") setItems((cur) => applyStreamEvent(cur, ev));
						else if (ev.type === "done") {
							finished = true;
							setPending(ev.pending);
						} else if (ev.type === "error") {
							finished = true;
							if (ev.notice) setNotice(ev.notice);
							else setError(ev.message || "Something went wrong with the tutor. Try again.");
						}
					},
					ctl.signal,
				);
				if (!finished) setError("The connection dropped. The tutor will finish on its own, and the lesson will catch up.");
			} catch (e) {
				if (!ctl.signal.aborted) setError("The connection dropped. The tutor will finish on its own, and the lesson will catch up.");
				void e;
			} finally {
				streamingRef.current = false;
				setStreaming(false);
				setStatus(null);
				if (!ctl.signal.aborted) {
					await qc.refetchQueries({ queryKey: endpointKey("chat", { id: chatId }) });
					void qc.invalidateQueries({ queryKey: ["today"] });
				}
			}
		},
		[api, chatId, qc],
	);

	return {
		chat: data,
		loading: query.isLoading,
		loadError: query.error ? (query.error as Error).message : null,
		items,
		pending,
		streaming,
		elsewhere: !!data?.running && !streaming,
		status,
		error,
		notice,
		contextNote,
		send,
		clearError: useCallback(() => {
			setError(null);
			setNotice(null);
		}, []),
	};
}
