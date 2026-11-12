import { useState } from "react";
import { View } from "react-native";
import { Link } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { AuthFrame } from "@/components/AuthFrame";
import { Button, Input, Text } from "@/components/ui";
import { authClient } from "@/lib/auth";
import { timeZone } from "@/lib/session";

export default function SignUp() {
	const qc = useQueryClient();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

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
			const body = { name: name.trim(), email: email.trim(), password, timeZone: timeZone() };
			const res = await authClient.signUp.email(body);
			if (res.error) setError(res.error.message ?? "That account could not be created.");
			else await qc.invalidateQueries();
		} catch {
			setError("Renfy could not be reached. Check your connection and try again.");
		} finally {
			setBusy(false);
		}
	}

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
