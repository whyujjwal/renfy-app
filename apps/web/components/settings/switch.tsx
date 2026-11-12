"use client";

import { cn } from "@/lib/cn";

/** A whole row you can press to turn something on or off. At least 48px tall. */
export function SwitchRow({
	label,
	hint,
	checked,
	onChange,
	disabled,
}: {
	label: string;
	hint?: string;
	checked: boolean;
	onChange: (next: boolean) => void;
	disabled?: boolean;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			disabled={disabled}
			onClick={() => onChange(!checked)}
			className="flex min-h-12 w-full items-center gap-4 rounded-xl py-2 text-left disabled:opacity-60"
		>
			<span className="min-w-0 flex-1">
				<span className="block text-base font-medium">{label}</span>
				{hint ? <span className="block text-sm text-muted-foreground">{hint}</span> : null}
			</span>
			<span aria-hidden="true" className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-input")}>
				<span className={cn("absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform", checked && "translate-x-5")} />
			</span>
		</button>
	);
}
