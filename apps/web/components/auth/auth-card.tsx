import Link from "next/link";
import type { ReactNode } from "react";
import { Glass } from "@/components/ui";
import { Wordmark } from "@/components/shell/logo";

export function AuthCard({ title, intro, children, footer }: { title: string; intro?: string; children: ReactNode; footer?: ReactNode }) {
	return (
		<div className="mx-auto grid min-h-dvh w-full max-w-5xl content-center gap-4 px-4 py-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-stretch md:gap-6">
			<Glass field="band" className="rounded-[22px] px-6 py-7 max-sm:[--rf-band-shade:linear-gradient(180deg,rgb(3_80_134/.7)_0%,rgb(3_80_134/.68)_80%,rgb(3_80_134/0)_100%)] md:[--rf-band-shade:linear-gradient(90deg,rgb(3_80_134/.64)_0%,rgb(3_80_134/.62)_64%,rgb(3_80_134/.26)_76%,rgb(3_80_134/0)_86%)] md:flex md:flex-col md:justify-between md:p-9">
				<Link href="/" aria-label="Renfy home" className="inline-flex" style={{ color: "var(--rf-on-glass)" }}>
					<Wordmark color="var(--rf-on-glass)" />
				</Link>
				<p className="mt-6 max-w-[16rem] md:max-w-[13rem] font-display text-[22px] font-medium leading-snug md:mt-24">Three sets a day. What you learn stays.</p>
			</Glass>
			<div className="flex flex-col justify-center">
				<div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
					<h1 className="text-[28px] leading-tight">{title}</h1>
					{intro ? <p className="mt-2 text-base text-muted-foreground">{intro}</p> : null}
					<div className="mt-6">{children}</div>
				</div>
				{footer ? <p className="mt-5 text-center text-base text-muted-foreground">{footer}</p> : null}
			</div>
		</div>
	);
}

export function FormError({ children }: { children: ReactNode }) {
	return (
		<p role="alert" className="rounded-xl bg-secondary px-3.5 py-2.5 text-base text-destructive">
			{children}
		</p>
	);
}
