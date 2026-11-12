"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { signUp } from "@/lib/auth-client";
import { authMessage } from "@/lib/auth-errors";
import { Button, Field, Input } from "@/components/ui";
import { AuthCard, FormError } from "./auth-card";

export function SignUpForm() {
	const router = useRouter();
	const qc = useQueryClient();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const password = String(form.get("password") ?? "");
		if (password.length < 8) {
			setError("Use a password with at least 8 characters.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			let timeZone = "UTC";
			try {
				timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
			} catch {
				// keep UTC
			}
			const res = await signUp.email({
				name: String(form.get("name") ?? "").trim(),
				email: String(form.get("email") ?? "").trim(),
				password,
				timeZone,
			});
			if (res.error) {
				setError(authMessage(res.error));
				return;
			}
			await qc.invalidateQueries();
			router.replace("/welcome");
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	return (
		<AuthCard
			title="Start learning"
			intro="Your first week is free. No card needed."
			footer={
				<>
					Already have an account?{" "}
					<Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
						Sign in
					</Link>
				</>
			}
		>
			<form onSubmit={submit} className="space-y-4">
				{error ? <FormError>{error}</FormError> : null}
				<Field label="Your name">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={60} autoFocus />}</Field>
				<Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}</Field>
				<Field label="Password" hint="At least 8 characters.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required minLength={8} />}</Field>
				<Button type="submit" size="lg" className="w-full" disabled={busy}>
					{busy ? "Creating your account" : "Create account"}
				</Button>
			</form>
		</AuthCard>
	);
}
