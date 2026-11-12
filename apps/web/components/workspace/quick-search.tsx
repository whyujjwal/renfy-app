"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useEndpoint } from "@renfy/client/react";
import { keyEventName } from "@renfy/core/keyboard";
import { buildQuickIndex, groupQuick, QUICK_GROUP_LABEL, searchQuick, type QuickItem } from "@renfy/core/quick-search";
import { cn } from "@/lib/cn";

/** Other parts of the app open the box by sending this on window. */
export const OPEN_QUICK_SEARCH = keyEventName("quick-search");

/** The sidebar's "Search or jump to" row. */
export function QuickSearchButton({ className }: { className?: string }) {
	return (
		<button
			type="button"
			onClick={() => window.dispatchEvent(new Event(OPEN_QUICK_SEARCH))}
			className={cn("flex min-h-10 w-full items-center gap-2 rounded-full border border-input bg-card px-3.5 text-left text-base text-muted-foreground transition-colors hover:bg-accent", className)}
		>
			<Search className="size-4 shrink-0" aria-hidden="true" />
			Search or jump to
		</button>
	);
}

/** Mounted once in the app. Renders nothing until it is opened. */
export function QuickSearch() {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const input = useRef<HTMLInputElement>(null);
	const tracks = useEndpoint("tracks", {}, { enabled: open, staleTime: 0 });
	const chats = useEndpoint("chats", { query: { limit: 100 } }, { enabled: open, staleTime: 0 });

	useEffect(() => {
		const toggle = () => setOpen((o) => !o);
		window.addEventListener(OPEN_QUICK_SEARCH, toggle);
		return () => window.removeEventListener(OPEN_QUICK_SEARCH, toggle);
	}, []);

	useEffect(() => {
		if (!open) return;
		setQuery("");
		setActive(0);
		const previous = document.activeElement as HTMLElement | null;
		requestAnimationFrame(() => input.current?.focus());
		return () => previous?.focus?.();
	}, [open]);

	const index = useMemo(
		() => buildQuickIndex({ tracks: (tracks.data?.active ?? []).map((t) => ({ ...t, archived: false })), sessions: chats.data ?? [] }),
		[tracks.data, chats.data],
	);
	const results = useMemo(() => searchQuick(index, query), [index, query]);
	const groups = useMemo(() => groupQuick(results), [results]);
	const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

	if (!open) return null;
	const loading = tracks.isPending || chats.isPending;

	const pick = (item: QuickItem) => {
		setOpen(false);
		if (item.action === "new-session") {
			router.push(item.href);
			// The sessions block in the sidebar owns the form.
			setTimeout(() => window.dispatchEvent(new Event(keyEventName("new-session"))), 0);
			return;
		}
		router.push(item.href);
	};
	const current = flat[active];

	return (
		<div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
			<div role="dialog" aria-modal="true" aria-label="Search or jump to" className="w-full max-w-[40rem] overflow-hidden rounded-3xl border border-border bg-card text-foreground shadow-2xl">
				<div className="flex items-center gap-3 border-b border-border px-5">
					<Search className="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
					<input
						ref={input}
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setActive(0);
						}}
						onKeyDown={(e) => {
							if (e.key === "Escape") {
								e.preventDefault();
								e.stopPropagation();
								setOpen(false);
							} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
								e.preventDefault();
								if (flat.length) setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + flat.length) % flat.length);
							} else if (e.key === "Enter") {
								e.preventDefault();
								if (current) pick(current);
							} else if (e.key === "Tab") e.preventDefault();
						}}
						role="combobox"
						aria-expanded="true"
						aria-controls="quick-search-list"
						aria-activedescendant={current ? `quick-${current.id}` : undefined}
						aria-label="Search or jump to"
						placeholder="Search tracks, sessions and pages"
						autoComplete="off"
						spellCheck={false}
						className="h-14 min-w-0 flex-1 text-ellipsis bg-transparent text-lg outline-none placeholder:text-muted-foreground max-sm:text-[16px]"
					/>
				</div>
				<div id="quick-search-list" role="listbox" aria-label="Results" className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
					{loading && flat.length === 0 ? (
						<p className="px-3 py-6 text-base text-muted-foreground">Looking.</p>
					) : flat.length === 0 ? (
						<p data-testid="quick-search-empty" className="px-3 py-6 text-base text-muted-foreground">
							Nothing matches &ldquo;{query.trim()}&rdquo;. Try a word from a title, or a page name.
						</p>
					) : (
						groups.map((g) => (
							<div key={g.group} role="group" aria-label={QUICK_GROUP_LABEL[g.group]} className="pb-1">
								<p className="px-3 pb-1 pt-2 text-sm font-medium text-muted-foreground">{QUICK_GROUP_LABEL[g.group]}</p>
								{g.items.map((item) => {
									const on = item === current;
									return (
										<button
											key={item.id}
											id={`quick-${item.id}`}
											type="button"
											role="option"
											aria-selected={on}
											tabIndex={-1}
											onPointerMove={() => !on && setActive(flat.indexOf(item))}
											onClick={() => pick(item)}
											className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left", on && "bg-accent")}
										>
											<span className="min-w-0 flex-1">
												<span className="block truncate text-base font-medium">{item.title}</span>
												<span className="block truncate text-sm text-muted-foreground">{item.hint}</span>
											</span>
										</button>
									);
								})}
							</div>
						))
					)}
				</div>
				<p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-5 py-2.5 text-sm text-muted-foreground max-md:hidden">
					<span>Up and down to move</span>
					<span>Enter to open</span>
					<span>Esc to close</span>
				</p>
			</div>
		</div>
	);
}
