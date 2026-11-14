import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "default" | "secondary" | "ghost" | "destructive" | "link" | "glass";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
	"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,filter] duration-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
	default: "bg-primary text-primary-foreground hover:bg-primary-edge",
	secondary: "border border-input bg-card text-foreground hover:bg-accent active:bg-accent",
	ghost: "text-foreground hover:bg-accent active:bg-accent",
	destructive: "bg-destructive text-white hover:brightness-95",
	glass: "bg-white text-[#062c40] hover:bg-white/90 focus-visible:outline-[var(--rf-on-glass)]",
	link: "h-auto rounded-none p-0 text-primary underline-offset-4 hover:underline",
};

// Phones get 40px or more on every size.
const sizes: Record<ButtonSize, string> = {
	sm: "h-8 rounded-[9px] px-3 text-sm max-md:h-10",
	md: "h-9 rounded-[10px] px-4 text-base max-md:h-10",
	lg: "h-10 rounded-[10px] px-5 text-base max-md:h-11",
	xl: "h-12 rounded-xl px-6 text-lg",
};

export function buttonClass(variant: ButtonVariant = "default", size: ButtonSize = "md", className?: string): string {
	return cn(base, variants[variant], variant === "link" ? "" : sizes[size], variant === "glass" && "rounded-full", className);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	size?: ButtonSize;
	ref?: Ref<HTMLButtonElement>;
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
