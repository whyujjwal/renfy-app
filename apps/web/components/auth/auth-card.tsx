import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/shell/logo";

export function AuthCard({ title, intro, children, footer }: { title: string; intro?: string; children: ReactNode; footer?: ReactNode }) {
	return (
		<div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
			<Link href="/" className="mb-8 self-center" aria-label="Renfy home">
				<Wordmark />
			</Link>
			<div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
				<h1 className="text-[28px] leading-tight">{title}</h1>
				{intro ? <p className="mt-2 text-base text-muted-foreground">{intro}</p> : null}
				<div className="mt-6">{children}</div>
			</div>
			{footer ? <p className="mt-5 text-center text-base text-muted-foreground">{footer}</p> : null}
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
