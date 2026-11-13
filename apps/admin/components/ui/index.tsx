import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cn(...parts: Array<string | false | null | undefined>) {
	return clsx(parts);
}

type Variant = "default" | "secondary" | "ghost" | "destructive";

export function Button({
	variant = "default",
	size = "md",
	className,
	...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
	const styles: Record<Variant, string> = {
		default: "bg-primary text-white shadow-[0_2px_0_var(--rf-primary-edge)] active:translate-y-[2px] active:shadow-none hover:brightness-105",
		secondary: "bg-secondary text-foreground hover:bg-accent",
		ghost: "text-muted-foreground hover:bg-secondary hover:text-foreground",
		destructive: "bg-destructive text-white hover:brightness-105",
	};
	return (
		<button
			type="button"
			{...props}
			className={cn(
				"inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:pointer-events-none disabled:opacity-50",
				size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-base",
				styles[variant],
				className,
			)}
		/>
	);
}

export function Card({ className, children, "aria-label": label }: { className?: string; children: ReactNode; "aria-label"?: string }) {
	return (
		<section aria-label={label} className={cn("rounded-2xl border border-border bg-card p-4 sm:p-5", className)}>
			{children}
		</section>
	);
}

export function CardTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
	return (
		<div className="mb-3 flex items-baseline justify-between gap-3">
			<h2 className="font-display text-lg font-semibold">{children}</h2>
			{hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
		</div>
	);
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<header className="mb-5">
			<h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
			{children ? <p className="mt-1 max-w-[60ch] text-base text-muted-foreground">{children}</p> : null}
		</header>
	);
}

export function Spinner({ label = "Loading" }: { label?: string }) {
	return (
		<span role="status" className="inline-flex items-center gap-2 text-muted-foreground">
			<span className="size-4 animate-spin rounded-full border-2 border-border border-t-primary" />
			<span className="text-sm">{label}</span>
		</span>
	);
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
	return (
		<div className="flex flex-col items-start gap-1 rounded-xl bg-secondary/60 px-4 py-6 text-left">
			<p className="font-medium">{title}</p>
			{children ? <p className="max-w-[60ch] text-sm text-muted-foreground">{children}</p> : null}
			{action ? <div className="mt-2">{action}</div> : null}
		</div>
	);
}

export function ErrorNote({ children }: { children: ReactNode }) {
	return (
		<div role="alert" className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-destructive">
			{children}
		</div>
	);
}

/** Loading, error, then content. */
export function Query({
	query,
	children,
}: {
	query: { isPending: boolean; isError: boolean; error?: unknown; data?: unknown };
	children: ReactNode;
}) {
	if (query.isPending) return <Spinner />;
	if (query.isError) return <ErrorNote>{query.error instanceof Error ? query.error.message : "Could not load this page. Try again in a moment."}</ErrorNote>;
	return <>{children}</>;
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "brand" }) {
	const tones = {
		neutral: "bg-secondary text-muted-foreground",
		good: "bg-secondary text-success",
		warn: "bg-secondary text-warning",
		bad: "bg-secondary text-destructive",
		brand: "bg-brand-soft text-primary",
	};
	return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-sm", tones[tone])}>{children}</span>;
}
