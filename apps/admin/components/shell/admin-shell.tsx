"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { isAdminUser, signOut, useSession } from "@/lib/auth-client";
import { parseDays, RANGES } from "@/lib/range";
import { Button, cn, Spinner } from "@/components/ui";
import { isActive, NAV, titleFor } from "./nav";

export function Logo({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 32 32" className={className} aria-hidden>
			<rect x="7" y="6" width="6" height="20" rx="2" fill="var(--rf-primary)" />
			<circle cx="21" cy="12" r="5.5" fill="var(--rf-primary)" />
		</svg>
	);
}

function useDaysParam() {
	const search = useSearchParams();
	return parseDays(search.get("days"));
}

function Sidebar({ onNavigate, name }: { onNavigate?: () => void; name: string }) {
	const pathname = usePathname();
	const days = useDaysParam();
	const router = useRouter();
	return (
		<div className="flex h-full flex-col gap-4 p-4">
			<Link href="/" onClick={onNavigate} className="flex items-center gap-2 px-2 py-1">
				<Logo className="size-7" />
				<span className="font-display text-xl font-semibold">Renfy</span>
				<span className="ml-1 rounded-md bg-secondary px-1.5 py-0.5 font-mono text-xs text-muted-foreground">admin</span>
			</Link>
			<nav aria-label="Admin" className="flex flex-col gap-0.5">
				{NAV.map((n) => {
					const active = isActive(pathname, n.href);
					return (
						<Link
							key={n.href}
							href={{ pathname: n.href, query: { days } }}
							onClick={onNavigate}
							aria-current={active ? "page" : undefined}
							className={cn(
								"flex min-h-10 items-center rounded-xl px-3 text-base transition",
								active ? "bg-brand-soft font-medium text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
							)}
						>
							{n.label}
						</Link>
					);
				})}
			</nav>
			<div className="mt-auto border-t border-border pt-3">
				<p className="truncate px-2 text-sm text-muted-foreground">{name}</p>
				<Button
					variant="ghost"
					size="sm"
					className="mt-1 w-full justify-start"
					onClick={async () => {
						await signOut();
						router.replace("/sign-in");
					}}
				>
					Sign out
				</Button>
			</div>
		</div>
	);
}

function RangePicker() {
	const days = useDaysParam();
	const router = useRouter();
	const pathname = usePathname();
	const search = useSearchParams();
	return (
		<div role="group" aria-label="Date range" className="inline-flex rounded-xl bg-secondary p-0.5">
			{RANGES.map((d) => (
				<button
					key={d}
					type="button"
					aria-pressed={d === days}
					onClick={() => {
						const next = new URLSearchParams(search.toString());
						next.set("days", String(d));
						router.replace(`${pathname}?${next.toString()}`);
					}}
					className={cn(
						"min-h-9 min-w-10 rounded-[10px] px-2.5 text-sm transition sm:min-w-12",
						d === days ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
					)}
				>
					{d}
					<span className="hidden sm:inline">{" days"}</span>
					<span className="sm:hidden">d</span>
				</button>
			))}
		</div>
	);
}

function ThemeToggle() {
	const [dark, setDark] = useState(false);
	useEffect(() => {
		const root = document.documentElement;
		setDark(root.classList.contains("dark") || (!root.classList.contains("light") && matchMedia("(prefers-color-scheme: dark)").matches));
	}, []);
	return (
		<Button
			variant="ghost"
			size="sm"
			aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
			className="size-10 px-0"
			onClick={() => {
				const root = document.documentElement;
				const next = !dark;
				root.classList.remove("light", "dark");
				root.classList.add(next ? "dark" : "light");
				try {
					localStorage.setItem("renfy-admin-theme", next ? "dark" : "light");
				} catch {}
				setDark(next);
			}}
		>
			{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
		</Button>
	);
}

function Frame({ children, name }: { children: ReactNode; name: string }) {
	const [open, setOpen] = useState(false);
	const pathname = usePathname();
	useEffect(() => setOpen(false), [pathname]);
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open]);
	return (
		<div className="min-h-dvh bg-shell md:flex">
			<aside className="sticky top-0 hidden h-dvh w-60 shrink-0 md:block">
				<Suspense>
					<Sidebar name={name} />
				</Suspense>
			</aside>
			{open ? (
				<div className="fixed inset-0 z-40 md:hidden">
					<button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
					<div role="dialog" aria-label="Menu" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-shell shadow-xl">
						<Suspense>
							<Sidebar name={name} onNavigate={() => setOpen(false)} />
						</Suspense>
					</div>
				</div>
			) : null}
			<div className="min-w-0 flex-1 md:py-2 md:pr-2">
				<div className="flex min-h-dvh flex-col bg-background md:min-h-[calc(100dvh-1rem)] md:rounded-2xl md:border md:border-border">
					<header className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur-none sm:px-6 md:rounded-t-2xl">
						<Button variant="ghost" size="sm" aria-label="Open menu" className="size-10 px-0 md:hidden" onClick={() => setOpen(true)}>
							{open ? <X className="size-5" /> : <Menu className="size-5" />}
						</Button>
						<div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
							<Logo className="size-6" />
							<span className="truncate font-display text-lg font-semibold">
								<Suspense>
									<Title />
								</Suspense>
							</span>
						</div>
						<div className="hidden flex-1 md:block" />
						<Suspense>
							<RangePicker />
						</Suspense>
						<ThemeToggle />
					</header>
					<main className="mx-auto w-full max-w-[72rem] flex-1 px-4 pb-12 pt-5 sm:px-6">{children}</main>
				</div>
			</div>
		</div>
	);
}

function Title() {
	return <>{titleFor(usePathname())}</>;
}

/** Signed out -> /sign-in. Signed in but not an admin -> a plain notice. */
export function AdminGate({ children }: { children: ReactNode }) {
	const session = useSession();
	const router = useRouter();
	const user = session.data?.user;
	const signedOut = !session.isPending && !user;
	useEffect(() => {
		if (signedOut) router.replace("/sign-in");
	}, [signedOut, router]);

	if (session.isPending || signedOut) {
		return (
			<div className="grid min-h-dvh place-items-center">
				<Spinner />
			</div>
		);
	}
	if (!isAdminUser(user)) return <NotAdmin />;
	return <Frame name={user?.email ?? ""}>{children}</Frame>;
}

export function NotAdmin() {
	const router = useRouter();
	return (
		<div className="grid min-h-dvh place-items-center bg-shell px-4">
			<div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6">
				<Logo className="mb-4 size-8" />
				<h1 className="font-display text-xl font-semibold">This area is for the Renfy team.</h1>
				<p className="mt-2 text-base text-muted-foreground">You are signed in, but this account does not have admin access.</p>
				<Button
					className="mt-5 w-full"
					onClick={async () => {
						await signOut();
						router.replace("/sign-in");
					}}
				>
					Sign out
				</Button>
			</div>
		</div>
	);
}
