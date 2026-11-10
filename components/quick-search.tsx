"use client";

/**
 * QUICK SEARCH (Renfy mind gym): one box to jump anywhere. Mod+J (or the
 * sidebar's "Search or jump to" row) opens it; type to filter pages, things
 * to start, tracks, sections and sessions; up and down move, Enter opens,
 * Escape closes and puts the focus back where it was.
 *
 * The list is fetched each time the box opens (tracks and sessions change),
 * and searched in the browser (src/core/quick-search.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenIcon, ChartNoAxesColumnIcon, DumbbellIcon, HandIcon, NotebookPenIcon, PlusIcon, SearchIcon, SettingsIcon, SunIcon, UserRoundIcon, WaypointsIcon } from "lucide-react";
import { Equipment } from "@/components/gym/equipment-img";
import { trackEquipment } from "@/components/gym/palette";
import { cn } from "@/lib/utils";
import { groupQuick, kbdEventForAction, QUICK_GROUP_LABEL, searchQuick, type QuickItem } from "@/src/core";

/** Other parts of the app open the box by dispatching this on window. */
export const OPEN_QUICK_SEARCH = "renfy:open-quick-search";

const PAGE_ICON: Record<string, typeof SunIcon> = {
	"/": SunIcon,
	"/tracks": BookOpenIcon,
	"/progress": ChartNoAxesColumnIcon,
	"/notebook": NotebookPenIcon,
	"/profile": UserRoundIcon,
	"/graph": WaypointsIcon,
	"/welcome": HandIcon,
	"/settings": SettingsIcon,
};

function ItemPicture({ item }: { item: QuickItem }) {
	if (item.trackId) {
		const gear = trackEquipment({ id: item.trackId, unit: item.unit });
		return <Equipment kind={gear.kind} color={gear.color} size={32} />;
	}
	const Icon = item.group === "go" ? (PAGE_ICON[item.href] ?? SunIcon) : item.group === "do" ? PlusIcon : item.practice ? DumbbellIcon : BookOpenIcon;
	return (
		<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
			<Icon className="size-4" aria-hidden="true" />
		</span>
	);
}

/** The box itself: pure props in, markup out (the render-test seam). */
export function QuickSearchPanel({
	query,
	results,
	active,
	loading,
	onQuery,
	onActive,
	onPick,
	onKeyDown,
	inputRef,
}: {
	query: string;
	results: readonly QuickItem[];
	/** Index into the results in display order. */
	active: number;
	loading: boolean;
	onQuery: (q: string) => void;
	onActive: (i: number) => void;
	onPick: (item: QuickItem) => void;
	onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
	inputRef?: React.Ref<HTMLInputElement>;
}) {
	const groups = groupQuick(results);
	const flat = groups.flatMap((g) => g.items);
	const current = flat[active];
	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Search or jump to"
			data-testid="quick-search"
			className="w-full max-w-[40rem] overflow-hidden rounded-3xl border border-border bg-popover text-popover-foreground shadow-2xl"
		>
			<div className="flex items-center gap-3 border-b border-border px-5 max-sm:gap-2 max-sm:px-3">
				<SearchIcon className="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
				<input
					ref={inputRef}
					value={query}
					onChange={(e) => onQuery(e.target.value)}
					onKeyDown={onKeyDown}
					role="combobox"
					aria-expanded="true"
					aria-controls="quick-search-list"
					aria-activedescendant={current ? `quick-${current.id}` : undefined}
					aria-label="Search or jump to"
					placeholder="Search tracks, sections and sessions, or jump to a page"
					autoComplete="off"
					spellCheck={false}
					data-testid="quick-search-input"
					className="h-14 min-w-0 flex-1 text-ellipsis bg-transparent text-base outline-none placeholder:text-muted-foreground max-sm:placeholder:text-xs"
				/>
			</div>
			<div id="quick-search-list" role="listbox" aria-label="Results" className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
				{loading ? (
					<p className="px-3 py-6 text-sm text-muted-foreground">Looking…</p>
				) : flat.length === 0 ? (
					<p data-testid="quick-search-empty" className="px-3 py-6 text-sm text-muted-foreground">
						Nothing matches “{query.trim()}”. Try a section number, a word from a title, or a page name.
					</p>
				) : (
					groups.map((g) => (
						<div key={g.group} role="group" aria-label={QUICK_GROUP_LABEL[g.group]} className="pb-1">
							<p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">{QUICK_GROUP_LABEL[g.group]}</p>
							{g.items.map((item) => {
								const i = flat.indexOf(item);
								const on = i === active;
								return (
									<button
										key={item.id}
										id={`quick-${item.id}`}
										type="button"
										role="option"
										aria-selected={on}
										tabIndex={-1}
										data-testid="quick-search-item"
										onPointerMove={() => !on && onActive(i)}
										onClick={() => onPick(item)}
										className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left", on && "bg-accent")}
									>
										<ItemPicture item={item} />
										<span className="min-w-0 flex-1">
											<span className="block truncate text-sm font-semibold">{item.title}</span>
											<span className="block truncate text-[12.5px] text-muted-foreground">{item.hint}</span>
										</span>
									</button>
								);
							})}
						</div>
					))
				)}
			</div>
			<p className="flex items-center gap-3 border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
				<span><kbd className="rounded bg-secondary px-1.5 py-0.5 font-sans">↑</kbd> <kbd className="rounded bg-secondary px-1.5 py-0.5 font-sans">↓</kbd> to move</span>
				<span><kbd className="rounded bg-secondary px-1.5 py-0.5 font-sans">Enter</kbd> to open</span>
				<span><kbd className="rounded bg-secondary px-1.5 py-0.5 font-sans">Esc</kbd> to close</span>
			</p>
		</div>
	);
}

/** Mounted once in the app frame. Renders nothing until it is opened. */
export function QuickSearch() {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [items, setItems] = useState<QuickItem[] | null>(null);
	const [active, setActive] = useState(0);
	const input = useRef<HTMLInputElement>(null);
	const returnTo = useRef<HTMLElement | null>(null);

	useEffect(() => {
		const toggle = () => setOpen((o) => !o);
		const keyEvent = kbdEventForAction("quick-search");
		window.addEventListener(keyEvent, toggle);
		window.addEventListener(OPEN_QUICK_SEARCH, toggle);
		return () => {
			window.removeEventListener(keyEvent, toggle);
			window.removeEventListener(OPEN_QUICK_SEARCH, toggle);
		};
	}, []);

	useEffect(() => {
		if (!open) {
			returnTo.current?.focus?.();
			returnTo.current = null;
			return;
		}
		returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		setQuery("");
		setActive(0);
		setItems(null);
		let live = true;
		fetch("/api/quick-search", { cache: "no-store" })
			.then((r) => (r.ok ? r.json() : { items: [] }))
			.then((d: { items?: QuickItem[] }) => live && setItems(d.items ?? []))
			.catch(() => live && setItems([]));
		requestAnimationFrame(() => input.current?.focus());
		return () => {
			live = false;
		};
	}, [open]);

	const results = useMemo(() => (items ? searchQuick(items, query) : []), [items, query]);
	const flat = useMemo(() => groupQuick(results).flatMap((g) => g.items), [results]);

	useEffect(() => {
		document.getElementById(flat[active] ? `quick-${flat[active].id}` : "")?.scrollIntoView({ block: "nearest" });
	}, [active, flat]);

	if (!open) return null;

	const pick = (item: QuickItem) => {
		// Navigating away: do not pull the focus back to where it was.
		returnTo.current = null;
		setOpen(false);
		router.push(item.href);
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
			onMouseDown={(e) => {
				if (e.target === e.currentTarget) setOpen(false);
			}}
		>
			<QuickSearchPanel
				query={query}
				results={results}
				active={active}
				loading={items === null}
				inputRef={input}
				onQuery={(q) => {
					setQuery(q);
					setActive(0);
				}}
				onActive={setActive}
				onPick={pick}
				onKeyDown={(e) => {
					if (e.key === "Escape") {
						// Claimed: Escape here never also aborts a turn or closes the sidebar.
						e.preventDefault();
						e.stopPropagation();
						setOpen(false);
						return;
					}
					if (e.key === "ArrowDown" || e.key === "ArrowUp") {
						e.preventDefault();
						if (flat.length === 0) return;
						const step = e.key === "ArrowDown" ? 1 : -1;
						setActive((i) => (i + step + flat.length) % flat.length);
						return;
					}
					if (e.key === "Enter") {
						e.preventDefault();
						const item = flat[active];
						if (item) pick(item);
						return;
					}
					if (e.key === "Tab") e.preventDefault(); // focus stays in the box
				}}
			/>
		</div>
	);
}
