"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { signIn, useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui";
import { Logo } from "@/components/shell/admin-shell";

const field = "mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus:border-primary";

export default function SignInPage() {
	const router = useRouter();
	const session = useSession();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (session.data?.user) router.replace("/");
	}, [session.data, router]);

	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(null);
		setBusy(true);
		const res = await signIn.email({ email, password });
		setBusy(false);
		if (res.error) {
			// The API emails a new link whenever an unconfirmed account tries to sign in.
			if ((res.error.code ?? "").toUpperCase().includes("EMAIL_NOT_VERIFIED")) setError("Confirm your email first. We have just sent a fresh link to your inbox.");
			else setError(res.error.status === 401 || res.error.status === 400 ? "That email and password do not match." : "Could not sign in. Try again in a moment.");
			return;
		}
		router.replace("/");
	}

	return (
		<div className="grid min-h-dvh place-items-center bg-shell px-4 py-10">
			<form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-border bg-card p-6">
				<Logo className="mb-4 size-8" />
				<h1 className="font-display text-2xl font-semibold">Renfy admin</h1>
				<p className="mt-1 text-base text-muted-foreground">Sign in with your team account.</p>
				<label className="mt-5 block text-sm font-medium">
					Email
					<input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
				</label>
				<label className="mt-3 block text-sm font-medium">
					Password
					<input className={field} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
				</label>
				{error ? (
					<p role="alert" className="mt-3 text-sm text-destructive">
						{error}
					</p>
				) : null}
				<Button type="submit" size="md" className="mt-5 w-full" disabled={busy}>
					{busy ? "Signing in" : "Sign in"}
				</Button>
			</form>
		</div>
	);
}
