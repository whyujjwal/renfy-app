import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "default" | "secondary" | "ghost" | "destructive" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
	"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,box-shadow,transform,color] duration-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
	// The 2px lip under the button flattens when it is pressed.
	default:
		"bg-primary text-white shadow-[0_2px_0_var(--rf-primary-edge)] hover:brightness-105 active:translate-y-[2px] active:shadow-none",
	secondary: "border border-input bg-card text-foreground hover:bg-accent active:bg-accent",
	ghost: "text-foreground hover:bg-accent active:bg-accent",
	destructive:
		"bg-destructive text-white shadow-[0_2px_0_color-mix(in_srgb,var(--rf-destructive)_70%,black)] hover:brightness-105 active:translate-y-[2px] active:shadow-none",
	link: "h-auto rounded-none p-0 text-primary underline-offset-4 hover:underline",
};

// Phones get 40px or more on every size.
const sizes: Record<ButtonSize, string> = {
	sm: "h-8 rounded-lg px-3 text-sm max-md:h-10",
	md: "h-9 rounded-xl px-4 text-base max-md:h-10",
	lg: "h-10 rounded-xl px-5 text-base max-md:h-11",
	xl: "h-12 rounded-2xl px-6 text-lg",
};

export function buttonClass(variant: ButtonVariant = "default", size: ButtonSize = "md", className?: string): string {
	return cn(base, variants[variant], variant === "link" ? "" : sizes[size], className);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	size?: ButtonSize;
}

export function Button({ variant = "default", size = "md", className, type = "button", ...props }: ButtonProps) {
	return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
	href: string;
	variant?: ButtonVariant;
	size?: ButtonSize;
}

export function LinkButton({ variant = "default", size = "md", className, href, ...props }: LinkButtonProps) {
	return <Link href={href} className={buttonClass(variant, size, className)} {...props} />;
}
