"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { parseDays } from "@/lib/range";
import { Button, cn } from "@/components/ui";

export function useDays(): number {
	return parseDays(useSearchParams().get("days"));
}

export const fieldClass =
	"h-10 rounded-xl border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground";

/** Grid of panels: one column on phones, two from tablet width. */
export function Grid({ children, className }: { children: ReactNode; className?: string }) {
	return <div className={cn("grid gap-4 lg:grid-cols-2", className)}>{children}</div>;
}

export function ConfirmDialog({
	title,
	children,
	action,
	destructive,
	busy,
	error,
	onConfirm,
	onCancel,
}: {
	title: string;
	children: ReactNode;
	action: string;
	destructive?: boolean;
	busy?: boolean;
	error?: string | null;
	onConfirm: () => void;
	onCancel: () => void;
}) {
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onCancel]);
	return (
		<div className="fixed inset-0 z-50 grid place-items-center px-4">
			<button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onCancel} />
			<div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
				<h2 className="font-display text-lg font-semibold">{title}</h2>
				<p className="mt-2 text-base text-muted-foreground">{children}</p>
				{error ? (
					<p role="alert" className="mt-3 text-sm text-destructive">
						{error}
					</p>
				) : null}
				<div className="mt-5 flex justify-end gap-2">
					<Button autoFocus variant="secondary" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
					<Button variant={destructive ? "destructive" : "default"} onClick={onConfirm} disabled={busy}>
						{busy ? "Working" : action}
					</Button>
				</div>
			</div>
		</div>
	);
}
