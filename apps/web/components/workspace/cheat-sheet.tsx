"use client";

import { useEffect, useId } from "react";
import { effectiveBindings, formatBinding, KEYBOARD_ACTIONS, type KeymapOverrides } from "@renfy/core/keyboard";
import { Dialog } from "@/components/ui";
import { IS_MAC } from "./use-workspace";

const GROUPS = [
	["global", "Anywhere"],
	["chat", "In a session"],
] as const;

/** The shortcuts, with the learner's own changes applied. Opens on ?. */
export function CheatSheet({ open, onClose, overrides }: { open: boolean; onClose: () => void; overrides: KeymapOverrides }) {
	const all = effectiveBindings(overrides);
	const mac = IS_MAC();
	const id = useId();
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [open, onClose]);
	return (
		<Dialog open={open} onClose={onClose} title="Keyboard shortcuts" description="Change any of these in Settings, under Keyboard." className="sm:max-w-2xl">
			<div className="grid gap-6 sm:grid-cols-2">
				{GROUPS.map(([scope, label]) => (
					<section key={scope} aria-labelledby={`${id}-${scope}`}>
						<h3 id={`${id}-${scope}`} className="mb-2 text-sm font-medium text-muted-foreground">
							{label}
						</h3>
						<ul className="space-y-2">
							{KEYBOARD_ACTIONS.filter((a) => a.scope === scope).map((a) => (
								<li key={a.id} className="flex min-h-8 items-center justify-between gap-3 text-base">
									<span>{a.label}</span>
									<kbd className="rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-sm">{formatBinding(all[a.id], mac)}</kbd>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</Dialog>
	);
}
