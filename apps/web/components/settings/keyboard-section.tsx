"use client";

import { useEffect, useState } from "react";
import { bindingProblem, effectiveBindings, eventBinding, formatBinding, KEYBOARD_ACTIONS, type KeyAction } from "@renfy/core/keyboard";
import { Button, Dialog, Spinner } from "@/components/ui";
import { IS_MAC, useSaveWorkspace, useWorkspace } from "@/components/workspace/use-workspace";
import { Panel, Status } from "./ui";

const MODIFIER_KEYS = new Set(["Control", "Meta", "Alt", "Shift"]);
const GROUPS = [
	["global", "Anywhere", "Work from any page."],
	["chat", "In a session", "Work while a lesson or practice session is open."],
] as const;

/** Show every shortcut and let the learner change it. Saved on the server, so it follows them to every browser. */
export function KeyboardSection() {
	const prefs = useWorkspace();
	const { save, saved, error: saveError, busy } = useSaveWorkspace();
	const [capturing, setCapturing] = useState<KeyAction | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [confirm, setConfirm] = useState(false);
	const mac = IS_MAC();
	useEffect(() => setProblem(null), [capturing]);

	if (!prefs) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" label="Loading shortcuts" />
			</div>
		);
	}
	const overrides = prefs.keymap;
	const bindings = effectiveBindings(overrides);
	const changed = Object.keys(overrides).length > 0;

	async function change(id: KeyAction, binding: string | null) {
		const next = { ...overrides } as Record<string, string>;
		if (binding === null) delete next[id];
		else next[id] = binding;
		await save({ keymap: next });
	}

	function onCapture(id: KeyAction, e: React.KeyboardEvent) {
		if (e.key === "Escape") {
			e.preventDefault();
			setCapturing(null);
			return;
		}
		if (MODIFIER_KEYS.has(e.key) || e.key === "Dead" || e.key === "Process") return;
		e.preventDefault();
		e.stopPropagation();
		const binding = eventBinding(e.nativeEvent);
		const why = bindingProblem(binding, overrides, id);
		if (why) {
			setProblem(why);
			return;
		}
		setCapturing(null);
		void change(id, binding);
	}

	return (
		<div className="space-y-4">
			{GROUPS.map(([scope, title, intro]) => (
				<Panel key={scope} title={title} intro={intro}>
					<ul className="divide-y divide-border">
						{KEYBOARD_ACTIONS.filter((a) => a.scope === scope).map((a) => {
							const on = capturing === a.id;
							const mine = overrides[a.id] !== undefined;
							return (
								<li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
									<span className="min-w-0 flex-1 text-base">{a.label}</span>
									{on ? (
										<button
											type="button"
											autoFocus
											onKeyDown={(e) => onCapture(a.id, e)}
											onBlur={() => setCapturing(null)}
											className="min-h-10 rounded-[10px] border border-primary bg-brand-soft px-3 text-base text-primary md:min-h-9"
										>
											Press the new keys, or Esc to stop
										</button>
									) : (
										<>
											<kbd className="rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-sm">{formatBinding(bindings[a.id], mac)}</kbd>
											<Button variant="secondary" size="sm" disabled={busy} aria-label={`Change ${a.label}`} onClick={() => setCapturing(a.id)}>
												Change
											</Button>
											{mine ? (
												<Button variant="ghost" size="sm" disabled={busy} aria-label={`Reset ${a.label}`} onClick={() => void change(a.id, null)}>
													Reset
												</Button>
											) : null}
										</>
									)}
									{on && problem ? (
										<p role="alert" className="basis-full text-sm text-destructive">
											{problem}
										</p>
									) : null}
								</li>
							);
						})}
					</ul>
				</Panel>
			))}
			<div className="flex flex-wrap items-center gap-3">
				<Button variant="secondary" disabled={!changed || busy} onClick={() => setConfirm(true)}>
					Reset all shortcuts
				</Button>
				<p className="text-sm text-muted-foreground">Press ? on any page to see them. They are saved to your account.</p>
			</div>
			<Status saved={saved} error={saveError} />
			<Dialog open={confirm} onClose={() => setConfirm(false)} title="Reset all shortcuts?" description="Every shortcut goes back to the one Renfy starts with.">
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setConfirm(false)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							setConfirm(false);
							void save({ keymap: {} });
						}}
					>
						Reset all shortcuts
					</Button>
				</div>
			</Dialog>
		</div>
	);
}
