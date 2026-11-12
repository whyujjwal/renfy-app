import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react-native";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ConnectionsView, ConnectionView, ProviderPreset, TestConnectionResult } from "@renfy/core/connections";
import { Button, Card, Input, Screen, Sheet, Text } from "@/components/ui";
import { Chip, ChipRow, ConfirmSheet, SectionTitle } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { problemOf } from "@/components/common/problem";
import { useTheme } from "@/lib/theme";
import { MODELS_INTRO, NOT_ON_PLAN, OWN_AI_INTRO, PAIR_LINE, REMOVE_BODY, SLOTS, addBody, addError, computerCard, deviceRows, ownAiOpen, providerOptions, providerRows, slotBody, slotLabel, slotOptions, testLine, type AddFields } from "./logic";

const EMPTY: AddFields = { key: "", label: "", baseUrl: "", models: "" };

/** Pick a provider, paste its key. The key lives only in this field until it is saved, then the field is cleared. */
function AddProvider({ view, visible, onClose }: { view: ConnectionsView; visible: boolean; onClose: () => void }) {
	const { colors } = useTheme();
	const add = useMutation(useMutate("addConnection", { invalidates: ["connections"] }));
	const test = useMutation(useMutate("testConnection", { invalidates: ["connections"] }));
	const [preset, setPreset] = useState<ProviderPreset | null>(null);
	const [fields, setFields] = useState<AddFields>(EMPTY);
	const [tried, setTried] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState<string | null>(null);
	const busy = add.isPending || test.isPending;
	const close = () => {
		setPreset(null);
		setFields(EMPTY);
		setTried(false);
		setError(null);
		setNote(null);
		onClose();
	};
	const set = (patch: Partial<AddFields>) => setFields((f) => ({ ...f, ...patch }));
	const invalid = preset && tried ? addError(preset.id, fields) : null;

	async function save() {
		if (!preset) return;
		setTried(true);
		if (addError(preset.id, fields)) return;
		setError(null);
		setNote(null);
		try {
			const saved = await add.mutateAsync({ body: addBody(preset.id, fields) });
			set({ key: "" });
			const r = await test.mutateAsync({ params: { id: saved.id } });
			if (r.ok) close();
			else setNote(`Saved, but the test failed. ${testLine(r)}`);
		} catch (e) {
			setError(problemOf(e, "That could not be saved. Check it and try again.").message);
		}
	}

	return (
		<Sheet visible={visible} onClose={busy ? () => undefined : close} title={preset ? preset.label : "Add a provider"}>
			{preset === null ? (
				<ScrollView style={{ maxHeight: 360 }}>
					{providerOptions(view.connections).map((p, i, all) => (
						<Pressable key={p.id} accessibilityRole="button" onPress={() => setPreset(p)} style={{ minHeight: 48, justifyContent: "center", borderBottomWidth: i === all.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
							<Text variant="body">{p.label}</Text>
						</Pressable>
					))}
				</ScrollView>
			) : (
				<>
					{preset.id === "custom" ? (
						<>
							<Input label="Name" value={fields.label} onChangeText={(label) => set({ label })} maxLength={60} />
							<Input label="Address" value={fields.baseUrl} onChangeText={(baseUrl) => set({ baseUrl })} placeholder="https://example.com/v1" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
						</>
					) : null}
					<Input label="Key" value={fields.key} onChangeText={(key) => set({ key })} placeholder="Paste it here" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" />
					{preset.id === "custom" ? <Input label="Model names" value={fields.models} onChangeText={(models) => set({ models })} placeholder="Only if the endpoint cannot list its models" autoCapitalize="none" autoCorrect={false} /> : null}
					<Text variant="small" tone="muted">
						Renfy keeps it private and only shows the last four characters.
					</Text>
					{invalid || error ? (
						<Text variant="small" tone="destructive" accessibilityRole="alert">
							{invalid ?? error}
						</Text>
					) : note ? (
						<Text variant="small" tone="muted" accessibilityRole="alert">
							{note}
						</Text>
					) : null}
					<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
						<Button title={add.isPending ? "Saving" : test.isPending ? "Testing" : "Save and test"} loading={busy} onPress={() => void save()} />
						<Button title={note ? "Close" : "Cancel"} variant="secondary" disabled={busy} onPress={close} />
					</View>
				</>
			)}
			{preset === null ? <Button title="Cancel" variant="secondary" onPress={close} /> : null}
		</Sheet>
	);
}

function ConnectionItem({ c, row, last }: { c: ConnectionView; row: { title: string; detail: string }; last: boolean }) {
	const { colors } = useTheme();
	const test = useMutation(useMutate("testConnection", { invalidates: ["connections"] }));
	const remove = useMutation(useMutate("deleteConnection", { invalidates: ["connections", "chatModel"] }));
	const [result, setResult] = useState<TestConnectionResult | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const [confirm, setConfirm] = useState(false);

	async function run() {
		setProblem(null);
		setResult(null);
		try {
			setResult(await test.mutateAsync({ params: { id: c.id } }));
		} catch (e) {
			setProblem(problemOf(e, "The test could not run. Try again.").message);
		}
	}

	return (
		<View style={{ gap: 6, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
			<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
				{row.title}
			</Text>
			<Text variant="muted" numberOfLines={3}>
				{row.detail}
			</Text>
			{result ? (
				<Text variant="small" tone={result.ok ? "success" : "destructive"} accessibilityRole="alert">
					{testLine(result)}
				</Text>
			) : null}
			{problem ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{problem}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8 }}>
				<Button title={test.isPending ? "Testing" : "Test connection"} size="sm" variant="secondary" loading={test.isPending} onPress={() => void run()} />
				<Button title="Remove" size="sm" variant="ghost" accessibilityLabel={`Remove ${c.label}`} onPress={() => (remove.reset(), setConfirm(true))} />
			</View>
			<ConfirmSheet
				visible={confirm}
				title={`Remove ${c.label}?`}
				body={REMOVE_BODY}
				confirmLabel={remove.isPending ? "Removing" : `Remove ${c.label}`}
				destructive
				busy={remove.isPending}
				error={remove.isError ? problemOf(remove.error, "The connection could not be removed. Try again.").message : null}
				onClose={() => setConfirm(false)}
				onConfirm={() => remove.mutate({ params: { id: c.id } }, { onSuccess: () => setConfirm(false) })}
			/>
		</View>
	);
}

function SlotPicker({ view, slot, label, help }: { view: ConnectionsView; slot: "strong" | "cheap"; label: string; help: string }) {
	const { colors } = useTheme();
	const save = useMutation(useMutate("saveModelSlots", { invalidates: ["connections", "chatModel"] }));
	const [open, setOpen] = useState(false);
	const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
	const pick = view.slots[slot];

	async function put(p: { connectionId: string; model: string } | null) {
		setMessage(null);
		try {
			await save.mutateAsync({ body: slotBody(slot, p) });
			setMessage({ ok: true, text: "Saved" });
			setOpen(false);
		} catch (e) {
			setMessage({ ok: false, text: problemOf(e, "That did not save. Try again.").message });
		}
	}

	return (
		<View style={{ gap: 6 }}>
			<Text variant="body" style={{ fontWeight: "600" }}>
				{label}
			</Text>
			<Text variant="muted">{help}</Text>
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title={slotLabel(view, slot)} variant="secondary" accessibilityLabel={`${label} model: ${slotLabel(view, slot)}`} onPress={() => (setMessage(null), setOpen(true))} />
				{pick ? <Button title="Clear" variant="ghost" loading={save.isPending} onPress={() => void put(null)} /> : null}
			</View>
			{message && !open ? (
				<Text variant="small" tone={message.ok ? "success" : "destructive"} accessibilityRole="alert">
					{message.text}
				</Text>
			) : null}
			<Sheet visible={open} onClose={() => setOpen(false)} title={`${label} model`}>
				<ScrollView style={{ maxHeight: 380 }}>
					{slotOptions(view).map((g) => (
						<View key={g.models[0]!.connectionId} style={{ marginBottom: 8 }}>
							<Text variant="small" tone="muted" style={{ fontWeight: "600" }}>
								{g.label}
							</Text>
							{g.models.map((m) => {
								const on = pick?.connectionId === m.connectionId && pick.model === m.id;
								return (
									<Pressable key={`${m.connectionId}:${m.id}`} accessibilityRole="radio" accessibilityState={{ selected: on }} disabled={save.isPending} onPress={() => void put({ connectionId: m.connectionId, model: m.id })} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
										<Text variant="body" style={{ flex: 1, fontWeight: on ? "600" : "400" }} numberOfLines={2}>
											{m.name}
										</Text>
										{on ? <Check size={18} color={colors.primary} /> : null}
									</Pressable>
								);
							})}
						</View>
					))}
				</ScrollView>
				{message && !message.ok ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						{message.text}
					</Text>
				) : null}
				<Button title="Close" variant="secondary" onPress={() => setOpen(false)} />
			</Sheet>
		</View>
	);
}

function MyComputer({ view }: { view: ConnectionsView }) {
	const { colors } = useTheme();
	const devices = useEndpoint("connectDevices", {}, { refetchInterval: 15_000 });
	const card = computerCard(view);
	const rows = devices.data ? deviceRows(devices.data, new Date()) : [];
	return (
		<>
			<SectionTitle>My computer</SectionTitle>
			<Card style={{ gap: 8 }}>
				<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
					<Text variant="body" style={{ fontWeight: "600" }}>
						My computer
					</Text>
					{card.chip ? (
						<Text variant="small" tone={card.state === "on" ? "success" : "muted"} style={{ fontWeight: "600" }}>
							{card.chip}
						</Text>
					) : null}
				</View>
				<Text variant="muted">{card.line}</Text>
				{devices.isError ? (
					<View style={{ gap: 6 }}>
						<Text variant="small" tone="destructive" accessibilityRole="alert">
							Your computers did not load. Check your connection and try again.
						</Text>
						<Button title="Try again" size="sm" variant="secondary" onPress={() => void devices.refetch()} />
					</View>
				) : rows.length > 0 ? (
					<View accessibilityLabel="Paired computers">
						{rows.map((r, i) => (
							<View key={r.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, marginTop: i === 0 ? 4 : 0 }}>
								<Text variant="body" style={{ fontWeight: "600" }}>
									{r.title}
								</Text>
								<Text variant="muted">{r.detail}</Text>
							</View>
						))}
					</View>
				) : devices.isSuccess ? (
					<Text variant="muted">No computer is paired yet.</Text>
				) : null}
				<Text variant="small">{PAIR_LINE}</Text>
			</Card>
		</>
	);
}

function Body({ view }: { view: ConnectionsView }) {
	const router = useRouter();
	const [adding, setAdding] = useState(false);
	if (!ownAiOpen(view)) {
		return (
			<Card style={{ gap: 12 }}>
				<Text variant="heading">Use your own AI</Text>
				<Text variant="muted">{NOT_ON_PLAN}</Text>
				<Button title="See the plans in Settings" onPress={() => (router.canGoBack() ? router.back() : router.replace("/settings"))} />
			</Card>
		);
	}
	const rows = providerRows(view.connections);
	return (
		<>
			<Text variant="muted">{OWN_AI_INTRO}</Text>

			<SectionTitle>Providers</SectionTitle>
			<Card>
				{rows.length === 0 ? <Text variant="muted">No provider yet. Add one below.</Text> : null}
				{view.connections.map((c, i) => (
					<ConnectionItem key={c.id} c={c} row={rows[i]!} last={i === rows.length - 1} />
				))}
			</Card>
			<Button title="Add a provider" variant="secondary" onPress={() => setAdding(true)} />

			<SectionTitle>Models</SectionTitle>
			<Card style={{ gap: 16 }}>
				<Text variant="muted">{MODELS_INTRO}</Text>
				{view.models.length === 0 ? <Text variant="muted">Add a provider or pair a computer first, then pick its models here.</Text> : SLOTS.map((s) => <SlotPicker key={s.slot} view={view} slot={s.slot} label={s.label} help={s.help} />)}
			</Card>

			<MyComputer view={view} />
			<AddProvider key={String(adding)} view={view} visible={adding} onClose={() => setAdding(false)} />
		</>
	);
}

export function OwnAiScreen() {
	const query = useEndpoint("connections", {}, { staleTime: 0 });
	return (
		<Screen back title="Your own AI">
			<Text variant="title">Your own AI</Text>
			<QueryGate query={query}>{(view) => <Body view={view} />}</QueryGate>
		</Screen>
	);
}
