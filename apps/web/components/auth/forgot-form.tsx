"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { authMessage } from "@/lib/auth-errors";
import { Button, Field, Input } from "@/components/ui";
import { AuthCard, FormError } from "./auth-card";

export function ForgotForm() {
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
		setBusy(true);
		setError(null);
		try {
			const res = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
			if (res.error) setError(authMessage(res.error));
			else setSent(true);
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	const back = (
		<Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
			Back to sign in
		</Link>
	);

	return (
		<AuthCard title="Reset your password" intro="Enter your email and we will send you a link to choose a new password." footer={back}>
			{sent ? (
				<p role="status" className="text-base">
					If there is an account for that email, a link is on its way. It works for one hour.
				</p>
			) : (
				<form onSubmit={submit} className="space-y-4">
					{error ? <FormError>{error}</FormError> : null}
					<Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required autoFocus />}</Field>
					<Button type="submit" size="lg" className="w-full" disabled={busy}>
						{busy ? "Sending" : "Send the link"}
					</Button>
				</form>
			)}
		</AuthCard>
	);
}
