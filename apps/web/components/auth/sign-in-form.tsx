"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { safeNext, signIn } from "@/lib/auth-client";
import { authMessage } from "@/lib/auth-errors";
import { Button, Field, Input } from "@/components/ui";
import { AuthCard, FormError } from "./auth-card";

export function SignInForm() {
	const router = useRouter();
	const qc = useQueryClient();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		setBusy(true);
		setError(null);
		try {
			const res = await signIn.email({ email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? "") });
			if (res.error) {
				setError(authMessage(res.error));
				return;
			}
			await qc.invalidateQueries();
			router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	return (
		<AuthCard
			title="Welcome back"
			intro="Sign in to pick up where you left off."
			footer={
				<>
					New to Renfy?{" "}
					<Link href="/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">
						Create an account
					</Link>
				</>
			}
		>
			<form onSubmit={submit} className="space-y-4" noValidate={false}>
				{error ? <FormError>{error}</FormError> : null}
				<Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required autoFocus />}</Field>
				<Field label="Password">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
				<div className="flex items-center justify-between gap-3 pt-1">
					<Link href="/forgot-password" className="inline-flex min-h-10 items-center text-base text-primary underline-offset-4 hover:underline">
						Forgot your password?
					</Link>
					<Button type="submit" size="lg" disabled={busy}>
						{busy ? "Signing in" : "Sign in"}
					</Button>
				</div>
			</form>
		</AuthCard>
	);
}
