"use client";

import { useState } from "react";
import { newAvatarKey } from "@renfy/core/profile";
import { Avatar, Button, Dialog, type ButtonVariant } from "@/components/ui";
import { cn } from "@/lib/cn";

const PER_PAGE = 8;

/** Eight new picture keys that are not already in `taken`. */
function fresh(taken: readonly string[]): string[] {
	const out: string[] = [];
	while (out.length < PER_PAGE) {
		const key = newAvatarKey();
		if (!taken.includes(key) && !out.includes(key)) out.push(key);
	}
	return out;
}

/**
 * "Change picture": a dialog of generated pictures to choose from, eight at a time. Choosing one saves
 * it and closes the dialog. `onPick` says whether it saved; if it did not, the dialog stays open and says so.
 */
export function AvatarPicker({
	current,
	onPick,
	label = "Change picture",
	variant = "secondary",
	size = "sm",
}: {
	current: string;
	onPick: (key: string) => Promise<boolean>;
	label?: string;
	variant?: ButtonVariant;
	size?: "sm" | "md";
}) {
	const [open, setOpen] = useState(false);
	const [keys, setKeys] = useState<string[]>([]);
	const [busy, setBusy] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);

	async function pick(key: string) {
		setBusy(key);
		setFailed(false);
		const saved = await onPick(key);
		setBusy(null);
		if (saved) setOpen(false);
		else setFailed(true);
	}

	return (
		<>
			<Button
				variant={variant}
				size={size}
				onClick={() => {
					// Made when the dialog opens, in the browser, so the server's page never has random keys in it.
					setKeys(fresh([current]));
					setFailed(false);
					setOpen(true);
				}}
			>
				{label}
			</Button>
			<Dialog open={open} onClose={() => setOpen(false)} title="Choose a picture" description="Pick the one you like, or show more." className="sm:max-w-lg">
				<ul className="grid grid-cols-4 gap-3">
					{keys.map((key, i) => (
						<li key={key}>
							<button
								type="button"
								aria-label={`Use picture ${i + 1}`}
								disabled={busy !== null}
								onClick={() => void pick(key)}
								className={cn("block w-full rounded-full p-1 transition-shadow hover:shadow-[0_0_0_2px_var(--rf-primary)] disabled:opacity-60", busy === key && "shadow-[0_0_0_2px_var(--rf-primary)]")}
							>
								<Avatar avatar={key} size={96} className="!h-auto !w-full aspect-square" />
							</button>
						</li>
					))}
				</ul>
				{failed ? (
					<p role="alert" className="mt-3 text-sm text-destructive">
						That did not save. Please try again.
					</p>
				) : null}
				<div className="mt-5 flex items-center justify-between gap-3">
					<Button variant="secondary" disabled={busy !== null} onClick={() => setKeys((k) => [...k, ...fresh([current, ...k])])}>
						Show more
					</Button>
					<Button variant="ghost" onClick={() => setOpen(false)}>
						Cancel
					</Button>
				</div>
			</Dialog>
		</>
	);
}
