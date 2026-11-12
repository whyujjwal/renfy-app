"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { FreeSessionKind } from "@renfy/core/contract";
import { Dialog, Spinner } from "@/components/ui";
import { describeStartError } from "@/components/today/start-error";
import { PickPanel } from "./pick-panel";

type Failure = { message: string; notice: BudgetNotice | null };

/** Start a free session that carries the chosen ideas. Returns what a picker needs. */
export function useStartFromGraph(onStarted?: () => void) {
	const api = useApi();
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<Failure | null>(null);
	async function start(kind: FreeSessionKind, nodeIds: string[]) {
		setBusy(true);
		setError(null);
		try {
			const { chatId } = await api.call("startChat", { body: { purpose: "free", kind, nodeIds } });
			onStarted?.();
			router.push(`/chat/${chatId}`);
		} catch (e) {
			setError(describeStartError(e));
		} finally {
			setBusy(false);
		}
	}
	return { start, busy, error, clearError: () => setError(null) };
}

/** The dialog behind the graph button in the sidebar. */
export function StartFromGraphDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const graph = useEndpoint("graph", {}, { enabled: open });
	const { start, busy, error } = useStartFromGraph(onClose);
	return (
		<Dialog open={open} onClose={onClose} title="Start from your graph" description="Pick the ideas you want to work on. The tutor starts from them.">
			<div className="mt-4">
				{graph.isPending ? (
					<div className="flex justify-center py-6">
						<Spinner className="size-5" />
					</div>
				) : graph.isError ? (
					<p role="alert" className="text-base text-destructive">
						Your graph could not load. Close this and try again.
					</p>
				) : (
					<PickPanel graph={graph.data.graph} onStart={start} busy={busy} error={error} />
				)}
			</div>
		</Dialog>
	);
}
