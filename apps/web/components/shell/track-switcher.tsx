"use client";

/**
 * The top bar's track switcher: it names the current track and opens "Your tracks", one row per
 * track with its progress, Other topics, then Browse all tracks and Plan a track. Picking a track opens
 * its Overview; picking Other topics keeps the page and scopes the sidebar to sessions on anything outside your tracks.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronsUpDown, Library, MessagesSquare, Plus } from "lucide-react";
import type { CourseSummary } from "@renfy/core/course";
import { TrackCover } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Scope } from "@/lib/current-track";
import { useScope } from "./scope";

/** "3 of 12 sections" (or problems, on a practice track). */
export function progressLine(t: Pick<CourseSummary, "done" | "total" | "unit">): string {
	return `${t.done} of ${t.total} ${t.unit === "problem" ? "problems" : "sections"}`;
}

/** What the switcher's button reads. */
export function scopeLabel(scope: Scope, track: Pick<CourseSummary, "title"> | null, ready: boolean): string {
	if (scope.kind === "free") return "Other topics";
	if (scope.kind === "track") return track?.title ?? (ready ? "Track" : "Your tracks");
	return ready ? "Pick a track" : "Your tracks";
}

const row = "flex min-h-11 w-full items-center gap-3 rounded-[10px] border px-2.5 py-1.5 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary";
const rowIdle = "border-transparent hover:bg-accent";
const rowHere = "border-border bg-card";

export function TrackSwitcher() {
	const { scope, tracks, archived, track, ready, choose } = useScope();
	const [open, setOpen] = useState(false);
	const wrap = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const id = useId();
	const label = scopeLabel(scope, track, ready);

	function close(refocus = true) {
		setOpen(false);
		if (refocus) button.current?.focus();
	}

	// Escape and a click outside close it.
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== "Escape") return;
			e.stopPropagation();
			setOpen(false);
			button.current?.focus();
		};
		const onDown = (e: MouseEvent | TouchEvent) => {
			if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("keydown", onKey, true);
		document.addEventListener("mousedown", onDown);
		document.addEventListener("touchstart", onDown);
		return () => {
			document.removeEventListener("keydown", onKey, true);
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("touchstart", onDown);
		};
	}, [open]);

	// Focus moves into the list when it opens: onto the current row, or the first.
	useEffect(() => {
		if (!open) return;
		const el = panel.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? panel.current?.querySelector<HTMLElement>("a,button");
		el?.focus();
	}, [open]);

	/** Up and down move between the rows. */
	function onPanelKey(e: ReactKeyboardEvent<HTMLDivElement>) {
		if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
		const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("a,button") ?? []);
		if (items.length === 0) return;
		e.preventDefault();
		const at = items.indexOf(document.activeElement as HTMLElement);
		const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
		items[next]?.focus();
	}

	const free = scope.kind === "free";
	return (
		<div
			ref={wrap}
			className="relative min-w-0 shrink"
			// Tabbing out of the list closes it (a click on a quiet part of the list moves focus nowhere, so it stays open).
			onBlur={(e) => {
				const to = e.relatedTarget as Node | null;
				if (open && to && !wrap.current?.contains(to)) setOpen(false);
			}}
		>
			<button
				ref={button}
				type="button"
				aria-haspopup="dialog"
				aria-expanded={open}
				aria-controls={open ? `${id}-panel` : undefined}
				aria-label={`Current track: ${label}. Switch track`}
				onClick={() => setOpen((o) => !o)}
				className="flex h-10 min-w-0 max-w-[9rem] items-center gap-1.5 rounded-[10px] border border-border bg-card px-2.5 text-base font-medium transition-colors hover:bg-accent sm:max-w-[16rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
			>
				<span className="min-w-0 truncate" title={label}>
					{label}
				</span>
				<ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			</button>
			{open ? (
				<div
					ref={panel}
					id={`${id}-panel`}
					role="dialog"
					aria-labelledby={`${id}-h`}
					onKeyDown={onPanelKey}
					// On a phone it spans the screen inside the 16px gutters; wider, it hangs under the button.
					className="z-50 rounded-[14px] border border-border bg-card p-1.5 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:top-[58px] sm:absolute sm:left-0 sm:top-[calc(100%+6px)] sm:w-80"
				>
					<h2 id={`${id}-h`} className="px-2.5 pb-1 pt-1.5 text-sm font-medium text-muted-foreground">
						Your tracks
					</h2>
					<ul className="max-h-[min(22rem,60vh)] space-y-0.5 overflow-y-auto">
						{tracks.length === 0 ? <li className="px-2.5 py-2 text-sm text-muted-foreground">{ready ? "You have not added a track yet." : "Loading your tracks."}</li> : null}
						{tracks.map((t) => {
							const here = scope.kind === "track" && scope.id === t.id;
							return (
								<li key={t.id}>
									<Link
										href={`/tracks/${encodeURIComponent(t.id)}`}
										aria-current={here ? "true" : undefined}
										onClick={() => {
											choose({ kind: "track", id: t.id });
											close(false);
										}}
										className={cn(row, here ? rowHere : rowIdle)}
									>
										<TrackCover id={t.id} variant="thumb" size={{ w: 26, h: 34 }} />
										<span className="min-w-0 flex-1">
											<span className="block truncate font-medium leading-snug">{t.title}</span>
											<span className="block text-sm text-muted-foreground">{progressLine(t)}</span>
										</span>
										{here ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
									</Link>
								</li>
							);
						})}
						<li>
							<button
								type="button"
								aria-current={free ? "true" : undefined}
								onClick={() => {
									choose({ kind: "free" });
									close();
								}}
								className={cn(row, free ? rowHere : rowIdle)}
							>
								<span className="flex h-[34px] w-[26px] shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground" aria-hidden="true">
									<MessagesSquare className="size-4" />
								</span>
								<span className="min-w-0 flex-1">
									<span className="block font-medium leading-snug">Other topics</span>
									<span className="block text-sm text-muted-foreground">Sessions on anything outside your tracks</span>
								</span>
								{free ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
							</button>
						</li>
					</ul>
					{archived.length > 0 ? (
						<div className="mt-1 border-t border-border pt-1">
							<h3 id={`${id}-archived`} className="px-2.5 pb-1 pt-1.5 text-sm font-medium text-muted-foreground">
								Archived
							</h3>
							<ul aria-labelledby={`${id}-archived`} className="max-h-40 space-y-0.5 overflow-y-auto">
								{archived.map((t) => {
									const here = scope.kind === "track" && scope.id === t.id;
									return (
										<li key={t.id}>
											<Link
												href={`/tracks/${encodeURIComponent(t.id)}`}
												aria-current={here ? "true" : undefined}
												onClick={() => {
													choose({ kind: "track", id: t.id });
													close(false);
												}}
												className={cn(row, here ? rowHere : rowIdle, "text-muted-foreground")}
											>
												<TrackCover id={t.id} variant="thumb" size={{ w: 26, h: 34 }} />
												<span className="min-w-0 flex-1">
													<span className="block truncate font-medium leading-snug">{t.title}</span>
													<span className="block text-sm">{progressLine(t)}</span>
												</span>
												{here ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
											</Link>
										</li>
									);
								})}
							</ul>
						</div>
					) : null}
					<div className="my-1.5 border-t border-border" role="separator" />
					<Link href="/tracks" onClick={() => close(false)} className={cn(row, rowIdle, "text-muted-foreground hover:text-foreground")}>
						<Library className="size-4 shrink-0" aria-hidden="true" />
						Browse all tracks
					</Link>
					<Link href="/tracks/new" onClick={() => close(false)} className={cn(row, rowIdle, "text-muted-foreground hover:text-foreground")}>
						<Plus className="size-4 shrink-0" aria-hidden="true" />
						Plan a track
					</Link>
				</div>
			) : null}
		</div>
	);
}
