import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BillingView, Me, StudySettingsDto } from "@renfy/core/contract";
import { Button, Card, Input, Row, Screen, Text, TutoringMeter } from "@/components/ui";
import { ChevronRight } from "lucide-react-native";
import { Chip, ChipRow, ConfirmSheet, SectionTitle, SwitchRow } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { DELETE_WORD, THEMES, WEEKLY_HOURS, WORKOUT_MINUTES, billingVisible, deleteReady, keyError, last4Line, ownAiRow, planName, planSentence, priceLine, settingsPatch, showPlanButton } from "@/components/settings/logic";
import { authClient } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

const REFRESH_ME: ("me" | "today" | "billing")[] = ["me", "today", "billing"];

function Study({ me }: { me: Me }) {
	const s = me.settings;
	const [name, setName] = useState(me.user.name);
	const [error, setError] = useState<string | null>(null);
	const [saved, setSaved] = useState(false);
	const update = useMutation(useMutate("updateSettings", { invalidates: REFRESH_ME }));

	async function change(key: keyof StudySettingsDto | "name", value: unknown) {
		const body = key === "name" ? (name.trim() && name.trim() !== me.user.name ? { name: name.trim() } : null) : settingsPatch(s, key, value);
		if (!body) return;
		setError(null);
		setSaved(false);
		try {
			await update.mutateAsync({ body });
			setSaved(true);
		} catch {
			setError("That did not save. Try again.");
		}
	}

	return (
		<>
			<SectionTitle>Study</SectionTitle>
			<Card style={{ gap: 16 }}>
				<View style={{ gap: 8 }}>
					<Input label="Your name" value={name} onChangeText={setName} maxLength={60} onBlur={() => void change("name", name)} onSubmitEditing={() => void change("name", name)} />
				</View>
				<View style={{ gap: 8 }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						Minutes in a daily workout
					</Text>
					<ChipRow>
						{WORKOUT_MINUTES.map((m) => (
							<Chip key={m} label={`${m}`} selected={s.workoutMinutes === m} onPress={() => change("workoutMinutes", m)} />
						))}
					</ChipRow>
				</View>
				<View style={{ gap: 8 }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						Hours you want to study each week
					</Text>
					<ChipRow>
						{WEEKLY_HOURS.map((h) => (
							<Chip key={h} label={`${h}`} selected={s.weeklyHours === h} onPress={() => change("weeklyHours", h)} />
						))}
					</ChipRow>
				</View>
				<SwitchRow label="Spaced reviews" hint="Bring finished sections back at the right time." value={s.reviewsEnabled} onValueChange={(v) => change("reviewsEnabled", v)} />
				{error ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						{error}
					</Text>
				) : saved ? (
					<Text variant="small" tone="success">
						Saved
					</Text>
				) : null}
			</Card>

			<SectionTitle>Appearance</SectionTitle>
			<Card style={{ gap: 8 }}>
				<ChipRow>
					{THEMES.map((t) => (
						<Chip key={t.value} label={t.label} selected={s.theme === t.value} onPress={() => change("theme", t.value)} />
					))}
				</ChipRow>
			</Card>
		</>
	);
}

function Plan({ b }: { b: BillingView }) {
	const [interval, setInterval] = useState<"month" | "year">("month");
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [key, setKey] = useState("");
	const [keyMsg, setKeyMsg] = useState<string | null>(null);
	const checkout = useMutation(useMutate("checkout"));
	const portal = useMutation(useMutate("portal"));
	const saveKey = useMutation(useMutate("saveOwnKey", { invalidates: REFRESH_ME }));
	const dropKey = useMutation(useMutate("deleteOwnKey", { invalidates: REFRESH_ME }));
	const qc = useQueryClient();

	async function open(url: string) {
		await WebBrowser.openBrowserAsync(url);
		// Back from the browser: the plan may have changed.
		await qc.invalidateQueries({ queryKey: ["billing"] });
		await qc.invalidateQueries({ queryKey: ["me"] });
	}

	async function upgrade(plan: "steady" | "daily" | "own_key") {
		setBusy(plan);
		setError(null);
		try {
			const res = await checkout.mutateAsync({ body: { plan, interval } });
			await open(res.url);
		} catch {
			setError("The payment page could not open. Try again in a moment.");
		} finally {
			setBusy(null);
		}
	}

	async function manage() {
		setBusy("portal");
		setError(null);
		try {
			const res = await portal.mutateAsync({});
			await open(res.url);
		} catch {
			setError("Your plan page could not open. Try again in a moment.");
		} finally {
			setBusy(null);
		}
	}

	async function storeKey() {
		const err = keyError(key);
		if (err) {
			setKeyMsg(err);
			return;
		}
		setKeyMsg(null);
		try {
			await saveKey.mutateAsync({ body: { key: key.trim() } });
			setKey("");
			setKeyMsg("Key saved.");
		} catch {
			setKeyMsg("That key was not accepted. Check it and try again.");
		}
	}

	const paid = b.plan === "steady" || b.plan === "daily";
	return (
		<>
			<SectionTitle>Plan and billing</SectionTitle>
			<Card style={{ gap: 12 }}>
				<Text variant="body" style={{ fontWeight: "600" }}>
					{planName(b.plan)}
				</Text>
				<Text variant="muted">{planSentence(b)}</Text>
				<TutoringMeter budget={b.budget} />
				{paid ? <Button title="Manage your plan" variant="secondary" loading={busy === "portal"} onPress={manage} /> : null}
			</Card>

			{b.stripeEnabled ? (
				<>
					<ChipRow>
						<Chip label="Pay monthly" selected={interval === "month"} onPress={() => setInterval("month")} />
						<Chip label="Pay yearly" selected={interval === "year"} onPress={() => setInterval("year")} />
					</ChipRow>
					{b.plans
						.filter((p) => showPlanButton(b, p.id))
						.map((p) => (
							<Card key={p.id} style={{ gap: 6 }}>
								<Text variant="heading">{p.name}</Text>
								<Text variant="muted">{p.for}</Text>
								<Text variant="small">{p.sessions}</Text>
								<Text variant="small" style={{ fontWeight: "600" }}>
									{priceLine(p, interval)}
								</Text>
								<Button title={`Choose ${p.name}`} loading={busy === p.id} disabled={busy !== null} onPress={() => upgrade(p.id as "steady" | "daily" | "own_key")} />
							</Card>
						))}
				</>
			) : (
				<Text variant="muted">Paid plans are not open yet. Your trial has everything in it.</Text>
			)}
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}

			<Card style={{ gap: 10 }}>
				<Text variant="heading">Use your own key</Text>
				<Text variant="muted">If you have your own Claude key, tutoring runs on it and has no monthly limit. The key is stored safely and only its last four characters are shown.</Text>
				<Text variant="small">{last4Line(b.ownKeyLast4)}</Text>
				<Input label="Paste a key" value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} />
				{keyMsg ? (
					<Text variant="small" tone={keyMsg === "Key saved." ? "success" : "destructive"} accessibilityRole="alert">
						{keyMsg}
					</Text>
				) : null}
				<ChipRow>
					<Button title="Save key" size="sm" loading={saveKey.isPending} disabled={!key.trim()} onPress={storeKey} />
					{b.ownKeyLast4 ? <Button title="Remove key" size="sm" variant="secondary" loading={dropKey.isPending} onPress={() => dropKey.mutate({})} /> : null}
				</ChipRow>
			</Card>
		</>
	);
}

function Account({ me }: { me: Me }) {
	const qc = useQueryClient();
	const router = useRouter();
	const [confirmOut, setConfirmOut] = useState(false);
	const [confirmDel, setConfirmDel] = useState(false);
	const [typed, setTyped] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const del = useMutation(useMutate("deleteAccount"));

	async function signOut() {
		setBusy(true);
		try {
			await authClient.signOut();
		} catch {
			// The local session is cleared below either way.
		}
		qc.clear();
		setBusy(false);
		setConfirmOut(false);
	}

	async function deleteIt() {
		setBusy(true);
		setError(null);
		try {
			await del.mutateAsync({});
			try {
				await authClient.signOut();
			} catch {
				// The account is gone; the session ends with it.
			}
			qc.clear();
		} catch {
			setError("Your account could not be deleted. Try again.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<SectionTitle>Account</SectionTitle>
			<Card style={{ gap: 12 }}>
				<Text variant="muted">Signed in as {me.user.email}.</Text>
				<ChipRow>
					<Button title="Sign out" variant="secondary" onPress={() => setConfirmOut(true)} />
					<Button title="Delete account" variant="destructive" onPress={() => { setTyped(""); setError(null); setConfirmDel(true); }} />
				</ChipRow>
			</Card>
			<Button title="Back to profile" variant="link" onPress={() => (router.canGoBack() ? router.back() : router.replace("/profile"))} />

			<ConfirmSheet visible={confirmOut} title="Sign out?" confirmLabel="Sign out" busy={busy} onClose={() => setConfirmOut(false)} onConfirm={signOut} />
			<ConfirmSheet
				visible={confirmDel}
				title="Delete your account?"
				body={`Your tracks, takeaways and progress will be removed for good. This cannot be undone. Type ${DELETE_WORD} to confirm.`}
				confirmLabel="Delete everything"
				destructive
				busy={busy}
				disabled={!deleteReady(typed)}
				error={error}
				onClose={() => setConfirmDel(false)}
				onConfirm={deleteIt}
			>
				<Input label="Type the word" value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} />
			</ConfirmSheet>
		</>
	);
}

/** While Renfy is free there is no plan to show: only how much of this month's free tutoring is used. */
function FreeTutoring({ b }: { b: BillingView }) {
	return (
		<>
			<SectionTitle>Tutoring</SectionTitle>
			<Card style={{ gap: 12 }}>
				<TutoringMeter budget={b.budget} />
			</Card>
		</>
	);
}

/** The way into connections, models and My computer. Open to everyone while Renfy is free; a plan decides it once pricing is on. */
function OwnAiEntry({ pricing }: { pricing: boolean }) {
	const router = useRouter();
	const { colors } = useTheme();
	const row = ownAiRow(pricing);
	return (
		<>
			<SectionTitle>Your own AI</SectionTitle>
			<Card style={{ paddingVertical: 4 }}>
				<Row title={row.title} detail={row.detail} last onPress={() => router.push("/own-ai")} right={<ChevronRight size={20} color={colors.mutedForeground} />} />
			</Card>
		</>
	);
}

export default function SettingsScreen() {
	const me = useEndpoint("me");
	const billing = useEndpoint("billing");
	const config = useEndpoint("config", {}, { staleTime: 5 * 60_000 });
	// Until the API has said pricing is on, Renfy is free: nothing about plans or prices flashes up.
	const pricing = billingVisible(config.data?.pricing === true);
	return (
		<Screen back title="Settings">
			<Text variant="title">Settings</Text>
			<QueryGate query={me}>{(m) => <Study me={m} />}</QueryGate>
			<QueryGate query={billing}>{(b) => (pricing ? <Plan b={b} /> : <FreeTutoring b={b} />)}</QueryGate>
			<OwnAiEntry pricing={pricing} />
			<QueryGate query={me}>{(m) => <Account me={m} />}</QueryGate>
		</Screen>
	);
}
