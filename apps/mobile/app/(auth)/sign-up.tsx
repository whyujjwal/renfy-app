import { useState } from "react";
import { View } from "react-native";
import { Link, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { AuthFrame } from "@/components/AuthFrame";
import { AFTER_CONFIRMING, afterSignUp, authProblem } from "@/components/auth/logic";
import { Button, Input, Text } from "@/components/ui";
import { authClient } from "@/lib/auth";
import { timeZone } from "@/lib/session";

const UNREACHABLE = "Renfy could not be reached. Check your connection and try again.";

export default function SignUp() {
	const qc = useQueryClient();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	/** Set once the server has emailed a confirmation link instead of signing the account in. */
	const [sentTo, setSentTo] = useState<string | null>(null);

	async function submit() {
		if (!name.trim() || !email.trim()) {
			setError("Enter your name and email.");
			return;
		}
		if (password.length < 10) {
			setError("Use a password of at least 10 characters.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			// timeZone is an extra field on the user; it is saved so "today" ends at the learner's midnight.
			const body = { name: name.trim(), email: email.trim(), password, timeZone: timeZone(), callbackURL: AFTER_CONFIRMING };
			const res = await authClient.signUp.email(body);
			if (res.error) setError(authProblem(res.error, "That account could not be created."));
			else if (afterSignUp(res.data) === "confirm") setSentTo(body.email);
			else await qc.invalidateQueries();
		} catch {
			setError(UNREACHABLE);
		} finally {
			setBusy(false);
		}
	}

	if (sentTo) return <CheckInbox email={sentTo} onStartAgain={() => setSentTo(null)} />;

	return (
		<AuthFrame title="Start learning" body="Make an account. Your first week of tutoring is free.">
			<View style={{ gap: 14 }}>
				<Input label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" returnKeyType="next" />
				<Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" />
				<Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={submit} />
				<Text variant="small" tone="muted">
					At least 10 characters.
				</Text>
				{error ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						{error}
					</Text>
				) : null}
				<Button title="Create account" size="lg" full loading={busy} onPress={submit} />
			</View>
			<View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
				<Text variant="muted">Already have an account?</Text>
				<Link href="/sign-in" style={{ minHeight: 40 }}>
					<Text variant="muted" tone="primary" style={{ fontWeight: "600" }}>
						Sign in
					</Text>
				</Link>
			</View>
		</AuthFrame>
	);
}

/** Shown in place of the form while the account waits for its email to be confirmed. The link opens in a browser, so the learner signs in here afterwards. */
function CheckInbox({ email, onStartAgain }: { email: string; onStartAgain: () => void }) {
	const router = useRouter();
	const [sending, setSending] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function sendAgain() {
		setSending(true);
		setSent(false);
		setError(null);
		try {
			const res = await authClient.sendVerificationEmail({ email, callbackURL: AFTER_CONFIRMING });
			if (res.error) setError(authProblem(res.error, "The link could not be sent. Try again in a minute."));
			else setSent(true);
		} catch {
			setError(UNREACHABLE);
		} finally {
			setSending(false);
		}
	}

	return (
		<AuthFrame title="Check your inbox" body={`We sent a link to ${email}. Open it to confirm your address, then come back here and sign in.`}>
			<View style={{ gap: 14 }}>
				<Text variant="small" tone="muted">
					The link works for 24 hours. If nothing arrives in a minute, look in your spam folder.
				</Text>
				{sent ? (
					<Text variant="small" tone="success" accessibilityRole="alert">
						Sent again. Give it a minute.
					</Text>
				) : null}
				{error ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						{error}
					</Text>
				) : null}
				<Button title="I have confirmed, sign in" size="lg" full onPress={() => router.replace("/sign-in")} />
				<Button title="Send it again" variant="secondary" size="lg" full loading={sending} onPress={sendAgain} />
				<Button title="Use a different email" variant="link" onPress={onStartAgain} />
			</View>
		</AuthFrame>
	);
}
