"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Menu } from "lucide-react";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";
import { crumbsFor, isActive } from "./nav";
import { TrackSwitcher } from "./track-switcher";

interface TopBarState {
	title: string | null;
	setTitle: (t: string | null) => void;
	slot: HTMLElement | null;
	setSlot: (el: HTMLElement | null) => void;
}

const TopBarContext = createContext<TopBarState | null>(null);

export function TopBarProvider({ children }: { children: ReactNode }) {
	const [title, setTitle] = useState<string | null>(null);
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	return <TopBarContext.Provider value={{ title, setTitle, slot, setSlot }}>{children}</TopBarContext.Provider>;
}

function useTopBar(): TopBarState {
	const ctx = useContext(TopBarContext);
	if (!ctx) throw new Error("TopBar helpers need <TopBarProvider>");
	return ctx;
}

/**
 * A page calls this to name itself (a track's title, a lesson's title): in the breadcrumb, and in the
 * browser tab, so open tabs, the history and bookmarks can be told apart.
 */
export function PageTitle({ title }: { title: string | null | undefined }) {
	const { setTitle } = useTopBar();
	useEffect(() => {
		setTitle(title ?? null);
		return () => setTitle(null);
	}, [title, setTitle]);
	useEffect(() => {
		if (!title) return;
		const named = `${title} - ${SITE_NAME}`;
		const path = window.location.pathname;
		// What the page's own metadata names the tab: the section ("Session - Renfy").
		let section = document.title;
		document.title = named;
		// The page's metadata can arrive after this and write the section's name again (it does when the
		// session is already loaded). While this page is the one open, its own name stays.
		const watch = new MutationObserver(() => {
			if (document.title === named || window.location.pathname !== path) return;
			section = document.title;
			document.title = named;
		});
		watch.observe(document.head, { childList: true, subtree: true, characterData: true });
		return () => {
			watch.disconnect();
			// Put the section's name back, unless the app has already named the next page.
			if (document.title === named) document.title = section;
		};
	}, [title]);
	return null;
}

/** A page puts its right-hand buttons in the top bar with this. */
export function TopBarActions({ children }: { children: ReactNode }) {
	const { slot } = useTopBar();
	return slot ? createPortal(children, slot) : null;
}

/** The learner's initial for the avatar: the first letter of their name, or a quiet dot when there is no name. */
export function initialOf(name: string): string {
	const first = Array.from(name.trim())[0];
	return first ? first.toLocaleUpperCase() : "·";
}

/** The round avatar at the top right of every app page: it opens the learner's profile. */
export function ProfileAvatar({ name, pathname }: { name: string; pathname: string }) {
	const here = isActive(pathname, "/profile");
	return (
		<Link
			href="/profile"
			aria-label="Your profile"
			title="Your profile"
			aria-current={here ? "page" : undefined}
			data-testid="profile-avatar"
			// A 32px circle; on phones the link around it is 40px so it is easy to tap.
			className="group/avatar flex size-8 shrink-0 items-center justify-center rounded-full max-md:size-10"
		>
			<span
				aria-hidden="true"
				className={cn(
					"flex size-8 items-center justify-center rounded-full border border-border bg-brand-soft font-display text-sm font-medium leading-none text-primary transition-[filter] group-hover/avatar:brightness-95",
					here && "border-primary",
				)}
			>
				{initialOf(name)}
			</span>
		</Link>
	);
}

export function TopBar({ name = "", onMenu }: { name?: string; onMenu: () => void }) {
	const pathname = usePathname();
	const { title, setSlot } = useTopBar();
	const crumbs = crumbsFor(pathname, title);
	return (
		<header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-border px-3 sm:px-6">
			<button type="button" onClick={onMenu} aria-label="Open the menu" className="-ml-1 flex size-10 items-center justify-center rounded-xl text-foreground hover:bg-accent md:hidden">
				<Menu className="size-5" />
			</button>
			<TrackSwitcher />
			<nav aria-label="Breadcrumb" className="min-w-0 flex-1">
				<ol className="flex min-w-0 items-center gap-1 text-lg">
					{crumbs.map((c, i) => {
						const last = i === crumbs.length - 1;
						return (
							// On a phone only the page's own name fits beside the switcher.
							<li key={`${c.label}-${i}`} className={cn("flex min-w-0 items-center gap-1", !last && "max-sm:hidden")}>
								{i > 0 ? <ChevronRight className="size-4 shrink-0 text-muted-foreground max-sm:hidden" aria-hidden="true" /> : null}
								{last ? (
									<span className="truncate font-display text-lg font-medium tracking-tight" aria-current="page">
										{c.label}
									</span>
								) : c.href ? (
									<Link href={c.href} className="truncate text-muted-foreground hover:text-foreground">
										{c.label}
									</Link>
								) : (
									<span className="truncate text-muted-foreground">{c.label}</span>
								)}
							</li>
						);
					})}
				</ol>
			</nav>
			<div ref={setSlot} className="flex shrink-0 items-center gap-2" />
			<ProfileAvatar name={name} pathname={pathname} />
		</header>
	);
}
