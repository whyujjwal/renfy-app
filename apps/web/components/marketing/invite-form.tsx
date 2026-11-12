"use client";

import { useState, type FormEvent } from "react";
import { useApi } from "@renfy/client/react";
import { ApiError } from "@renfy/client";

/** The "ask for an invite" form (shown when sign-ups are by invitation). */
export function InviteForm() {
	const api = useApi();
	const [busy, setBusy] = useState(false);
	const [done, setDone] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const email = String(form.get("email") ?? "").trim();
		const note = String(form.get("note") ?? "").trim();
		const website = String(form.get("website") ?? "");
		setBusy(true);
		setError(null);
		try {
			await api.call("requestInvite", { body: { email, ...(note ? { note } : {}), ...(website ? { website } : {}) } });
			setDone(true);
		} catch (err) {
			setError(
				err instanceof ApiError && err.status === 429
					? "Too many tries. Wait a minute and try again."
					: err instanceof ApiError && err.status === 400
						? "That email address does not look right."
						: "Renfy could not take your request just now. Please try again in a moment.",
			);
		} finally {
			setBusy(false);
		}
	}

	if (done) {
		return (
			<div className="ask-form" role="status">
				<p className="ask-done">Thank you. Your request is in. If there is a place, you will get an email with a link.</p>
			</div>
		);
	}

	return (
		<form onSubmit={submit} className="ask-form" noValidate={false}>
			<label htmlFor="lrq-email">Your email</label>
			<input id="lrq-email" name="email" type="email" autoComplete="email" required maxLength={254} />
			<label htmlFor="lrq-note">What do you want to learn? (optional)</label>
			<input id="lrq-note" name="note" type="text" maxLength={280} />
			<div className="hp" aria-hidden="true">
				<label htmlFor="lrq-website">Leave this empty</label>
				<input id="lrq-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
			</div>
			{error ? (
				<p role="alert" className="ask-err">
					{error}
				</p>
			) : null}
			<button type="submit" disabled={busy}>
				{busy ? "Sending" : "Request an invite"}
			</button>
			<p className="fine">Nothing is sent to your email until you get a link.</p>
		</form>
	);
}
