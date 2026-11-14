"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authClient, signUp } from "@/lib/auth-client";
import { MIN_PASSWORD, authMessage } from "@/lib/auth-errors";
import { Button, Field, Input } from "@/components/ui";
import { AuthCard, FormError } from "./auth-card";

/** Where a new learner lands: straight after signing up, or after opening the link in the confirmation email. */
const AFTER_JOINING = "/welcome";

/** `legal`: the terms and privacy pages are public, so say what creating an account agrees to. */
export function SignUpForm({ legal = false }: { legal?: boolean } = {}) {
	const router = useRouter();
	const qc = useQueryClient();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/** Set once the server has emailed a confirmation link instead of signing the account in. */
	const [sentTo, setSentTo] = useState<string | null>(null);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const password = String(form.get("password") ?? "");
		if (password.length < MIN_PASSWORD) {
			setError(`Use a password with at least ${MIN_PASSWORD} characters.`);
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
			const email = String(form.get("email") ?? "").trim();
			const res = await signUp.email({
				name: String(form.get("name") ?? "").trim(),
				email,
				password,
				timeZone,
				callbackURL: AFTER_JOINING,
			});
			if (res.error) {
				setError(authMessage(res.error));
				return;
			}
			// No session means the server wants the email confirmed first, and has sent the link.
			if (!res.data?.token) {
				setSentTo(email);
				return;
			}
			await qc.invalidateQueries();
			router.replace(AFTER_JOINING);
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	if (sentTo) return <CheckInbox email={sentTo} onStartAgain={() => setSentTo(null)} />;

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
				<Field label="Password" hint={`At least ${MIN_PASSWORD} characters.`}>
					{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} />}
				</Field>
				<Button type="submit" size="lg" className="w-full" disabled={busy}>
					{busy ? "Creating your account" : "Create account"}
				</Button>
				{legal ? (
					<p className="text-center text-sm text-muted-foreground">
						By creating an account you agree to the{" "}
						<Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
							Terms
						</Link>{" "}
						and the{" "}
						<Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
							Privacy
						</Link>{" "}
						page.
					</p>
				) : null}
			</form>
		</AuthCard>
	);
}

/** Shown in place of the form while the account waits for its email to be confirmed. */
function CheckInbox({ email, onStartAgain }: { email: string; onStartAgain: () => void }) {
	const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
	const [error, setError] = useState<string | null>(null);

	async function sendAgain() {
		setState("sending");
		setError(null);
		try {
			const res = await authClient.sendVerificationEmail({ email, callbackURL: AFTER_JOINING });
			if (res.error) {
				setError(authMessage(res.error));
				setState("idle");
				return;
			}
			setState("sent");
		} catch {
			setError(authMessage(null));
			setState("idle");
		}
	}

	return (
		<AuthCard
			title="Check your inbox"
			intro={`We sent a link to ${email}. Open it to confirm your address and start your first session.`}
			footer={
				<>
					Wrong address?{" "}
					<button type="button" onClick={onStartAgain} className="font-medium text-primary underline-offset-4 hover:underline">
						Use a different email
					</button>
				</>
			}
		>
			<div className="space-y-4">
				{error ? <FormError>{error}</FormError> : null}
				<p className="text-base text-muted-foreground">The link works for 24 hours. If nothing arrives in a minute, look in your spam folder.</p>
				{state === "sent" ? (
					<p role="status" className="rounded-xl bg-secondary px-3.5 py-2.5 text-base">
						Sent again. Give it a minute.
					</p>
				) : null}
				<Button variant="secondary" size="lg" className="w-full" disabled={state === "sending"} onClick={sendAgain}>
					{state === "sending" ? "Sending" : "Send it again"}
				</Button>
			</div>
		</AuthCard>
	);
}
