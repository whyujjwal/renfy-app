"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, X } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { SessionsPanel } from "@/components/sessions/sessions-view";
import { QuickSearchButton } from "@/components/workspace/quick-search";
import { Wordmark } from "./logo";
import { BACKGROUND_NAV, isActive, NAV, SETTINGS_NAV, type NavItem } from "./nav";

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
	const active = isActive(pathname, item.href);
	const Icon = item.icon;
	return (
		<Link
			href={item.href}
			aria-current={active ? "page" : undefined}
			className={cn(
				"flex min-h-10 items-center gap-3 rounded-xl px-3 text-base font-medium transition-colors md:min-h-9",
				active ? "bg-card text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
			)}
		>
			<Icon className={cn("size-[18px]", active && "text-primary")} aria-hidden="true" />
			{item.label}
		</Link>
	);
}

function SidebarBody({ name, onClose }: { name: string; onClose?: () => void }) {
	const pathname = usePathname();
	const router = useRouter();
	const qc = useQueryClient();
	async function leave() {
		await signOut();
		qc.clear();
		router.replace("/sign-in");
	}
	return (
		<div className="flex h-full flex-col overflow-y-auto px-3 pb-3 pt-4">
			<div className="flex items-center justify-between px-2 pb-4">
				<Link href="/today" aria-label="Renfy, today">
					<Wordmark />
				</Link>
				{onClose ? (
					<button type="button" onClick={onClose} aria-label="Close the menu" className="flex size-10 items-center justify-center rounded-xl hover:bg-accent">
						<X className="size-5" />
					</button>
				) : null}
			</div>
			<QuickSearchButton className="mb-3" />
			<nav aria-label="Main" className="flex flex-col gap-1">
				{NAV.map((item) => (
					<NavLink key={item.href} item={item} pathname={pathname} />
				))}
			</nav>
			<SessionsPanel />
			{/* Pinned: on a short screen the nav and sessions scroll under it, so Settings and signing out stay in reach. */}
			<div className="sticky bottom-0 -mx-3 mt-auto flex flex-col gap-1 bg-shell px-3 pt-4">
				<NavLink item={BACKGROUND_NAV} pathname={pathname} />
				<NavLink item={SETTINGS_NAV} pathname={pathname} />
				<div className="mt-2 flex items-center gap-2 rounded-xl px-3 py-1.5">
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
			<aside className="hidden w-68 shrink-0 md:block">
				<SidebarBody name={name} />
			</aside>
			<div className={cn("fixed inset-0 z-40 md:hidden", open ? "" : "pointer-events-none")} aria-hidden={!open}>
				<div className={cn("absolute inset-0 bg-black/45 transition-opacity", open ? "opacity-100" : "opacity-0")} onClick={onClose} />
				<aside
					className={cn(
						"absolute inset-y-0 left-0 w-[17rem] max-w-[85vw] bg-shell transition-transform duration-200 motion-reduce:transition-none",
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
