import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { Logo } from "@/components/shell/logo";
import { cn } from "@/lib/cn";
import type { PublicProfile } from "@renfy/core/profile";
import { backdropOf, GUTTER, heroIsDark } from "./hero";

/**
 * The frame of a public profile: the page, then a footer. No sign-in, no script. `narrow` is for a
 * short message (not found, try again) that sits in one plain column instead of the full-width page.
 */
export function PublicShell({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
	return (
		<div className="min-h-dvh bg-background text-foreground">
			<main className={cn("[overflow-wrap:anywhere]", narrow && "mx-auto w-full max-w-2xl px-4 pt-7")}>{children}</main>
			<div className="@container">
				<footer className={cn("mt-12 border-t border-border py-[22px] text-[13.5px] text-muted-foreground @min-[640px]:mt-16", narrow && "mx-auto max-w-2xl px-4")}>
					<div className={cn("mx-auto flex max-w-[1280px] justify-between", !narrow && GUTTER)}>
						<span>
							Made with{" "}
							<Link href="/" className="font-medium text-primary underline underline-offset-2">
								Renfy
							</Link>
						</span>
					</div>
				</footer>
			</div>
		</div>
	);
}

/** The nav's tone for a profile: white type on the dark backgrounds, ink on the light ones. */
export const navTone = (data: Pick<PublicProfile, "backdrop">): "glass" | "page" => (heroIsDark(backdropOf(data)) ? "glass" : "page");

/**
 * The bar across the top of the header: the mark on the left, a way in on the right. `tone` follows
 * what the header sits on: "glass" is white type and a white button, "page" is ink and the blue button.
 */
export function PublicNav({ tone = "page" }: { tone?: "glass" | "page" }) {
	return (
		<>
			<Link href="/" aria-label="Renfy home" className="inline-flex items-center gap-[9px] text-[17px] font-semibold tracking-[-0.02em]">
				<Logo size={22} color="currentColor" />
				Renfy
			</Link>
			<div className="ml-auto flex items-center gap-5 text-[14.5px]">
				<Link href="/learn" className="underline-offset-4 hover:underline @max-[639px]:hidden">
					Browse tracks
				</Link>
				<Link href="/sign-up" className={cn(buttonClass(tone === "glass" ? "glass" : "default", "sm"), "rounded-full")}>
					<span className="@max-[639px]:hidden">Start learning free</span>
					<span className="@min-[640px]:hidden">Start free</span>
				</Link>
			</div>
		</>
	);
}
