"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Plus, X } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { SessionsPanel } from "@/components/sessions/sessions-view";
import { Button } from "@/components/ui";
import { Wordmark } from "./logo";
import { BACKGROUND_NAV, GRAPH_NAV, isActive, navFor, SETTINGS_NAV, type NavItem } from "./nav";
import { useScope } from "./scope";

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
	const active = isActive(pathname, item.href, item.exact);
	const Icon = item.icon;
	return (
		<Link
			href={item.href}
			aria-current={active ? "page" : undefined}
			className={cn(
				"flex min-h-10 items-center gap-3 rounded-[10px] border px-3 text-base font-medium transition-colors md:min-h-9",
				active ? "border-border bg-card text-foreground" : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
			)}
		>
			<Icon className={cn("size-[18px]", active && "text-brand")} aria-hidden="true" />
			{item.label}
		</Link>
	);
}

function SidebarBody({ name, onClose }: { name: string; onClose?: () => void }) {
	const pathname = usePathname();
	const router = useRouter();
	const qc = useQueryClient();
	const { scope, track } = useScope();
	const openNew = useRef<(() => void) | null>(null);
	async function leave() {
		await signOut();
		qc.clear();
		router.replace("/sign-in");
	}
	return (
		<div className="flex h-full flex-col overflow-y-auto px-3 pb-3 pt-4">
			<div className="flex items-center justify-between px-2 pb-4">
				<Link href="/tracks" aria-label="Renfy, tracks">
					<Wordmark />
				</Link>
				{onClose ? (
					<button type="button" onClick={onClose} aria-label="Close the menu" className="flex size-10 items-center justify-center rounded-xl hover:bg-accent">
						<X className="size-5" />
					</button>
				) : null}
			</div>
			{/* The one primary action, as in LearnHarness: it opens the same form the sessions plus did. */}
			<Button size="md" className="mb-3 w-full justify-start rounded-full px-3.5" onClick={() => openNew.current?.()}>
				<Plus aria-hidden="true" />
				New session
			</Button>
			{/* The menu belongs to the current track (the switcher in the top bar picks it). */}
			<nav aria-label="Main" className="flex flex-col gap-0.5">
				{navFor(scope).map((item) => (
					<NavLink key={item.href} item={item} pathname={pathname} />
				))}
			</nav>
			<SessionsPanel plus={false} opener={openNew} scope={scope} trackTitle={track?.title ?? null} />
			<div className="mt-auto flex flex-col gap-0.5 pt-3">
				<NavLink item={GRAPH_NAV} pathname={pathname} />
				<NavLink item={BACKGROUND_NAV} pathname={pathname} />
				<NavLink item={SETTINGS_NAV} pathname={pathname} />
				<div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-1.5">
					<span className="min-w-0 flex-1 truncate text-base font-medium" title={name}>
						{name}
					</span>
					<button
						type="button"
						onClick={leave}
						aria-label="Sign out"
						title="Sign out"
						className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
					>
						<LogOut className="size-[18px]" />
					</button>
				</div>
			</div>
		</div>
	);
}

/** 17rem on desktop; a drawer under md. */
export function Sidebar({ name, open, onClose }: { name: string; open: boolean; onClose: () => void }) {
	const pathname = usePathname();
	const first = useRef(true);
	// Close the drawer when the page changes.
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		onClose();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pathname]);
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [open, onClose]);
	return (
		<>
			<aside className="hidden w-68 shrink-0 border-r border-border bg-shell md:block">
				<SidebarBody name={name} />
			</aside>
			<div className={cn("fixed inset-0 z-40 md:hidden", open ? "" : "pointer-events-none")} aria-hidden={!open}>
				<div className={cn("absolute inset-0 bg-black/45 transition-opacity", open ? "opacity-100" : "opacity-0")} onClick={onClose} />
				<aside
					className={cn(
						"absolute inset-y-0 left-0 w-[17rem] max-w-[85vw] border-r border-border bg-shell transition-transform duration-200 motion-reduce:transition-none",
						open ? "translate-x-0" : "-translate-x-full",
					)}
					aria-label="Menu"
					{...(open ? {} : { inert: true })}
				>
					<SidebarBody name={name} onClose={onClose} />
				</aside>
			</div>
		</>
	);
}
