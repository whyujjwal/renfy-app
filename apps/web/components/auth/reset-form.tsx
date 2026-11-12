"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { MIN_PASSWORD, authMessage } from "@/lib/auth-errors";
import { Button, Field, Input } from "@/components/ui";
import { AuthCard, FormError } from "./auth-card";

export function ResetForm() {
	const router = useRouter();
	const [token, setToken] = useState<string | null | undefined>(undefined);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		setToken(params.get("error") ? null : params.get("token"));
	}, []);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const password = String(new FormData(e.currentTarget).get("password") ?? "");
		if (password.length < MIN_PASSWORD) {
			setError(`Use a password with at least ${MIN_PASSWORD} characters.`);
			return;
		}
		if (!token) return;
		setBusy(true);
		setError(null);
		try {
			const res = await authClient.resetPassword({ newPassword: password, token });
			if (res.error) setError(authMessage(res.error));
			else router.replace("/sign-in");
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	return (
		<AuthCard
			title="Choose a new password"
			footer={
				<Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
					Back to sign in
				</Link>
			}
		>
			{token === null ? (
				<div className="space-y-3">
					<FormError>This link has expired or was already used.</FormError>
					<Link href="/forgot-password" className="inline-flex min-h-10 items-center text-base font-medium text-primary underline-offset-4 hover:underline">
						Ask for a new link
					</Link>
				</div>
			) : (
				<form onSubmit={submit} className="space-y-4">
					{error ? <FormError>{error}</FormError> : null}
					<Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`}>
						{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} autoFocus />}
					</Field>
					<Button type="submit" size="lg" className="w-full" disabled={busy || token === undefined}>
						{busy ? "Saving" : "Save password"}
					</Button>
				</form>
			)}
		</AuthCard>
	);
}
