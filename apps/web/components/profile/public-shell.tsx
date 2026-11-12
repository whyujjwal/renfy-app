import Link from "next/link";
import type { ReactNode } from "react";

/** The plain frame of a public profile: one narrow column and a footer. No sign-in, no script. */
export function PublicShell({ children }: { children: ReactNode }) {
	return (
		<div className="min-h-dvh bg-background text-foreground">
			<main className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-10 pt-7 [overflow-wrap:anywhere]">
				{children}
				<footer className="pt-4 text-center text-base text-muted-foreground">
					Made with{" "}
					<Link href="/" className="font-medium text-primary underline underline-offset-2">
						Renfy
					</Link>
				</footer>
			</main>
		</div>
	);
}
