import { useState } from "react";
import { View } from "react-native";
import { Link } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { AuthFrame } from "@/components/AuthFrame";
import { authProblem } from "@/components/auth/logic";
import { Button, Input, Text } from "@/components/ui";
import { authClient } from "@/lib/auth";

export default function SignIn() {
	const qc = useQueryClient();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	async function submit() {
		if (!email.trim() || !password) {
			setError("Enter your email and password.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			const res = await authClient.signIn.email({ email: email.trim(), password });
			if (res.error) setError(authProblem(res.error, "That email and password did not match."));
			else await qc.invalidateQueries();
		} catch {
			setError("Renfy could not be reached. Check your connection and try again.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<AuthFrame title="Welcome back" body="Sign in to pick up where you left off.">
			<View style={{ gap: 14 }}>
				<Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" />
				<Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
				{error ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						{error}
					</Text>
				) : null}
				<Button title="Sign in" size="lg" full loading={busy} onPress={submit} />
			</View>
			<View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
				<Text variant="muted">New to Renfy?</Text>
				<Link href="/sign-up" style={{ minHeight: 40 }}>
					<Text variant="muted" tone="primary" style={{ fontWeight: "600" }}>
						Create an account
					</Text>
				</Link>
			</View>
		</AuthFrame>
	);
}
