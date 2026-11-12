"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ThinkingLevel } from "@renfy/core/connections";
import { ComputerOfflineNote } from "./computer-note";
import { modelName, orderModels } from "@renfy/core/connections";
import { THINKING_HELP, THINKING_WORDS, usageLines } from "./format";
import { MenuButton, ModelRow, modelKey, SearchList } from "./menu";

/**
 * The quiet row under the message box for a learner on their own connection: how much the model has
 * read, what this chat has cost, and two small chips: the model and the thinking level.
 * Learners on Renfy's plans never see it.
 */
export function ModelBar({ chatId, busy }: { chatId: string; busy: boolean }) {
	const model = useEndpoint("chatModel", { params: { id: chatId } });
	const usage = useEndpoint("chatUsage", { params: { id: chatId } }, { enabled: model.data?.own === true });
	const catalog = useEndpoint("connections", {}, { enabled: model.data?.own === true });
	const save = useMutation(useMutate("saveChatModel", { invalidates: ["chatModel", "chatUsage"] }));
	const [error, setError] = useState<string | null>(null);

	// A turn has just finished: read the spend again.
	const refetchUsage = usage.refetch;
	useEffect(() => {
		if (!busy && model.data?.own) void refetchUsage();
	}, [busy, model.data?.own, refetchUsage]);

	const m = model.data;
	if (!m || !m.own || !m.model || !m.connectionId) return null;
	const { connectionId } = m;
	const lines = usage.data ? usageLines(usage.data) : null;
	const current = catalog.data?.models.find((x) => x.connectionId === connectionId && x.id === m.model);
	const computerOffline = current?.provider === "computer" && current.offline === true;

	async function pick(next: { connectionId: string; model: string; thinking: ThinkingLevel | null }) {
		setError(null);
		try {
			await save.mutateAsync({ params: { id: chatId }, body: next });
		} catch {
			setError("That model could not be set for this chat. Try again.");
		}
	}
	const level = m.thinking;

	return (
		<div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted-foreground">
			<div className="min-w-0" aria-live="polite">
				{lines ? (
					<>
						<p>{lines.context}</p>
						<p>{lines.spent}</p>
					</>
				) : null}
				{computerOffline ? (
					<p>
						<ComputerOfflineNote />
					</p>
				) : null}
				{error ? (
					<p role="alert" className="text-destructive">
						{error}
					</p>
				) : null}
			</div>
			<div className="flex items-center gap-2">
				<MenuButton variant="pill" side="up" ariaLabel="Model for this chat" label={modelName(catalog.data?.models, connectionId, m.model)} disabled={busy || save.isPending} width="w-96">
					{(close) => (
						<SearchList
							items={orderModels(catalog.data?.models ?? [])}
							group={(x) => x.connectionLabel}
							itemKey={modelKey}
							terms={(x) => [x.id, x.name, x.connectionLabel]}
							selected={(x) => x.connectionId === connectionId && x.id === m.model}
							placeholder="Search models"
							empty={catalog.isPending ? "Loading models" : "No models yet. Add a provider in Settings, under Connections."}
							render={(x, grouped) => <ModelRow m={x} showProvider={!grouped} />}
							footer={
								<>
									<p>{m.pinned ? "This chat has its own model." : "New picks apply to this chat only. Your saved models stay as they are."}</p>
									{catalog.data?.computer && !catalog.data.computer.online ? (
										<p className="mt-1">
											<ComputerOfflineNote />
										</p>
									) : null}
								</>
							}
							onPick={(x) => {
								void pick({ connectionId: x.connectionId, model: x.id, thinking: level });
								close();
							}}
						/>
					)}
				</MenuButton>
				<MenuButton variant="pill" side="up" ariaLabel="Thinking level" label={level ? THINKING_WORDS[level].toLowerCase() : "default"} disabled={busy || save.isPending || m.supportedLevels.length < 2} width="w-72">
					{(close) => (
						<div className="space-y-0.5">
							{m.supportedLevels.map((l) => (
								<button
									key={l}
									type="button"
									onClick={() => {
										void pick({ connectionId, model: m.model!, thinking: l });
										close();
									}}
									className="flex min-h-10 w-full flex-col rounded-xl px-3 py-1.5 text-left hover:bg-accent"
								>
									<span className="text-base">{THINKING_WORDS[l]}</span>
									<span className="text-sm text-muted-foreground">{THINKING_HELP[l]}</span>
								</button>
							))}
						</div>
					)}
				</MenuButton>
			</div>
		</div>
	);
}
