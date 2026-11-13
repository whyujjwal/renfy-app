import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const fieldClass =
	"w-full rounded-[9px] border border-input bg-card px-3.5 text-base text-foreground placeholder:text-muted-foreground/70 transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60 aria-[invalid=true]:border-destructive";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
	// 16px text on phones stops iOS from zooming into the field.
	return <input className={cn(fieldClass, "h-11 max-md:text-[16px] md:h-10", className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	return <textarea rows={rows} className={cn(fieldClass, "min-h-24 resize-y py-2.5 leading-relaxed max-md:text-[16px]", className)} {...props} />;
}

/** A label above a field, with an optional hint and error. */
export function Field({
	label,
	hint,
	error,
	children,
}: {
	label: string;
	hint?: string;
	error?: string | null;
	children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode;
}) {
	const id = useId();
	const note = error ?? hint;
	return (
		<div className="space-y-1.5">
			<label htmlFor={id} className="block text-base font-medium">
				{label}
			</label>
			{children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined })}
			{note ? (
				<p id={`${id}-note`} className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}>
					{note}
				</p>
			) : null}
		</div>
	);
}
