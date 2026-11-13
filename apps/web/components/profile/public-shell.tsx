import Link from "next/link";
import type { ReactNode } from "react";
import { Glass } from "@/components/ui/glass";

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

/** Who this is: a glass band with the name, handle and a line or two, white on the deep left of the field. */
export function ProfileBand({ name, handle, bio, since, line }: { name: string; handle: string; bio: string; since: string; line: string }) {
	return (
		<Glass field="band" className="rounded-[22px] max-sm:[--rf-band-shade:linear-gradient(180deg,rgb(3_80_134/.7)_0%,rgb(3_80_134/.68)_80%,rgb(3_80_134/0)_100%)]">
			<div className="flex max-w-[22rem] sm:max-w-[26rem] items-start gap-4 px-5 pb-12 pt-6 sm:px-7 sm:pb-8 sm:pt-7">
				<span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#fcffff] font-display text-2xl font-medium text-[#062c40]">
					{Array.from(name)[0]?.toUpperCase() ?? "R"}
				</span>
				<div className="min-w-0">
					<h1 className="text-[32px] font-medium leading-tight tracking-tight">{name}</h1>
					<p className="text-sm">{`@${handle}`}</p>
					{bio ? <p className="mt-2 text-base">{bio}</p> : null}
					{since ? <p className="mt-1 text-base">{since}</p> : null}
					{line ? <p className="text-base">{line}</p> : null}
				</div>
			</div>
		</Glass>
	);
}
