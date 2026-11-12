"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { fuzzyScore, type ModelEntry } from "@renfy/core/connections";
import { cn } from "@/lib/cn";
import { formatTokens, priceLabel } from "./format";

/**
 * A button that opens a small menu: closes on Escape, on a click outside, and after a pick.
 * `pill` is the quiet chip under the message box; `field` is a full-width select for settings.
 */
export function MenuButton({
	label,
	ariaLabel,
	variant = "field",
	side = "down",
	disabled,
	width = "w-80",
	children,
}: {
	label: ReactNode;
	ariaLabel: string;
	variant?: "pill" | "field";
	side?: "up" | "down";
	disabled?: boolean;
	width?: string;
	children: (close: () => void) => ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const box = useRef<HTMLDivElement>(null);
	const menuId = useId();
	useEffect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => {
			if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setOpen(false);
				box.current?.querySelector<HTMLButtonElement>("button[aria-haspopup]")?.focus();
			}
		};
		document.addEventListener("pointerdown", away);
		document.addEventListener("keydown", key);
		return () => {
			document.removeEventListener("pointerdown", away);
			document.removeEventListener("keydown", key);
		};
	}, [open]);
	return (
		<div ref={box} className={cn("relative", variant === "field" ? "w-full" : "inline-block")}>
			<button
				type="button"
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={open ? menuId : undefined}
				aria-label={ariaLabel}
				disabled={disabled}
				onClick={() => setOpen((o) => !o)}
				className={cn(
					"inline-flex items-center justify-between gap-2 border border-input bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:pointer-events-none disabled:opacity-60",
					variant === "field" ? "h-11 w-full rounded-xl px-3.5 text-base md:h-10" : "min-h-10 rounded-full px-3 text-sm md:min-h-8",
				)}
			>
				<span className="min-w-0 truncate">{label}</span>
				<ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
			</button>
			{open ? (
				<div
					id={menuId}
					className={cn(
						"absolute z-30 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-2 shadow-lg",
						width,
						side === "up" ? "bottom-full mb-2" : "top-full mt-2",
						variant === "pill" ? "right-0" : "left-0",
					)}
				>
					{children(() => setOpen(false))}
				</div>
			) : null}
		</div>
	);
}

/** A searchable list. Focus stays in the search box: the arrow keys walk the list and Enter picks. */
export function SearchList<T>({
	items,
	itemKey,
	terms,
	selected,
	onPick,
	render,
	placeholder,
	empty,
	footer,
}: {
	items: readonly T[];
	itemKey: (item: T) => string;
	terms: (item: T) => string[];
	selected: (item: T) => boolean;
	onPick: (item: T) => void;
	render: (item: T) => ReactNode;
	placeholder: string;
	empty: string;
	footer?: string;
}) {
	const [query, setQuery] = useState("");
	const [at, setAt] = useState<number | null>(null);
	const listId = useId();
	const results = items
		.map((item) => ({ item, score: fuzzyScore(query, ...terms(item)) }))
		.filter((r) => r.score !== null)
		.sort((a, b) => b.score! - a.score!)
		.map((r) => r.item);
	const active = at === null ? null : results[at];
	return (
		<div>
			<input
				autoFocus
				type="text"
				role="combobox"
				aria-expanded="true"
				aria-controls={listId}
				aria-activedescendant={active ? `${listId}-${itemKey(active)}` : undefined}
				aria-label={placeholder}
				placeholder={placeholder}
				value={query}
				onChange={(e) => {
					setQuery(e.target.value);
					setAt(null);
				}}
				onKeyDown={(e) => {
					if (e.key === "ArrowDown" || e.key === "ArrowUp") {
						e.preventDefault();
						if (results.length === 0) return;
						setAt((i) => (e.key === "ArrowDown" ? Math.min((i ?? -1) + 1, results.length - 1) : Math.max((i ?? results.length) - 1, 0)));
					} else if (e.key === "Enter") {
						const chosen = results[at ?? 0];
						if (chosen) {
							e.preventDefault();
							onPick(chosen);
						}
					}
				}}
				className="h-10 w-full rounded-xl border border-input bg-background px-3 text-base placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px]"
			/>
			<ul id={listId} role="listbox" className="mt-2 max-h-72 overflow-y-auto">
				{results.length === 0 ? (
					<li className="px-3 py-4 text-center text-sm text-muted-foreground">{empty}</li>
				) : (
					results.map((item, i) => (
						<li key={itemKey(item)} id={`${listId}-${itemKey(item)}`} role="option" aria-selected={selected(item)}>
							<button
								type="button"
								onClick={() => onPick(item)}
								className={cn("flex min-h-10 w-full items-start gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-accent", i === at && "bg-accent")}
							>
								<span className="min-w-0 flex-1">{render(item)}</span>
								{selected(item) ? <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" /> : null}
							</button>
						</li>
					))
				)}
			</ul>
			{footer ? <p className="mt-2 border-t border-border px-3 pt-2 text-sm text-muted-foreground">{footer}</p> : null}
		</div>
	);
}

/** Two quiet lines for one model: its name, then where it comes from, its room and its price. */
export function ModelRow({ m, showProvider = true }: { m: ModelEntry; showProvider?: boolean }) {
	return (
		<>
			<span className="block truncate text-base">{m.name}</span>
			<span className="block text-sm text-muted-foreground">
				{showProvider ? `${m.connectionLabel}. ` : ""}
				{m.contextWindow ? `Reads ${formatTokens(m.contextWindow)} tokens. ` : ""}
				{priceLabel(m.price)}
			</span>
		</>
	);
}

export const modelKey = (m: Pick<ModelEntry, "connectionId" | "id">) => `${m.connectionId}:${m.id}`;
