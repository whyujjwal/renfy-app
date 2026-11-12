"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([disabled]), select, [tabindex]:not([tabindex="-1"])';

/** A modal. Escape or a click outside closes it; focus stays inside and goes back when it closes. */
export function Dialog({
	open,
	onClose,
	title,
	description,
	children,
	className,
}: {
	open: boolean;
	onClose: () => void;
	title: string;
	description?: string;
	children?: ReactNode;
	className?: string;
}) {
	const panel = useRef<HTMLDivElement>(null);
	const titleId = useId();
	const descId = useId();
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	useEffect(() => {
		if (!open) return;
		const previous = document.activeElement as HTMLElement | null;
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const el = panel.current;
		(el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				onCloseRef.current();
				return;
			}
			if (e.key !== "Tab" || !el) return;
			const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
			if (items.length === 0) return;
			const first = items[0]!;
			const last = items[items.length - 1]!;
			if (e.shiftKey && document.activeElement === first) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
			}
		};
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("keydown", onKey);
			document.body.style.overflow = overflow;
			previous?.focus?.();
		};
	}, [open]);

	if (!open || typeof document === "undefined") return null;
	return createPortal(
		<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
			<div
				ref={panel}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-describedby={description ? descId : undefined}
				tabIndex={-1}
				className={cn("max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-border bg-card p-6 outline-none sm:max-w-md sm:rounded-3xl", className)}
			>
				<h2 id={titleId} className="text-xl">
					{title}
				</h2>
				{description ? (
					<p id={descId} className="mt-1.5 text-base text-muted-foreground">
						{description}
					</p>
				) : null}
				{children ? <div className="mt-4">{children}</div> : null}
			</div>
		</div>,
		document.body,
	);
}
