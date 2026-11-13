import { useState } from "react";
import { Pressable, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { useMutate } from "@renfy/client/react";
import type { LogBody } from "@renfy/core/contract";
import { Button, Input, Text } from "@/components/ui";
import { KSheet } from "./KSheet";
import { useTheme } from "@/lib/theme";
import { problemFrom } from "./start";

/** A row of choices that wrap, each at least 44 points tall. */
export function Chips<T extends string | number>({ options, value, onChange, label }: { options: ReadonlyArray<{ value: T; label: string }>; value: T | null; onChange: (v: T) => void; label: string }) {
	const { colors } = useTheme();
	return (
		<View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
			{options.map((o) => {
				const on = o.value === value;
				return (
					<Pressable
						key={String(o.value)}
						accessibilityRole="radio"
						accessibilityState={{ selected: on }}
						onPress={() => onChange(o.value)}
						style={{
							minHeight: 44,
							paddingHorizontal: 16,
							borderRadius: 999,
							borderWidth: 1,
							borderColor: on ? colors.primary : colors.border,
							backgroundColor: on ? colors.primary : colors.card,
							alignItems: "center",
							justifyContent: "center",
						}}
					>
						<Text variant="body" style={{ fontWeight: "600", color: on ? colors.primaryForeground : colors.foreground }}>
							{o.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

/** "How sure are you?" before a review starts. */
export function SureSheet({ visible, title, onPick, onClose }: { visible: boolean; title: string; onPick: (sure: 1 | 2 | 3 | undefined) => void; onClose: () => void }) {
	return (
		<KSheet visible={visible} onClose={onClose} title="How sure are you?">
			<Text variant="muted">{title}</Text>
			<Text variant="muted">Say how well you remember it before you start. It helps Renfy plan the next review.</Text>
			<View style={{ gap: 8 }}>
				<Button title="Not sure" variant="secondary" full onPress={() => onPick(1)} />
				<Button title="Fairly sure" variant="secondary" full onPress={() => onPick(2)} />
				<Button title="Very sure" variant="secondary" full onPress={() => onPick(3)} />
				<Button title="Skip" variant="ghost" full onPress={() => onPick(undefined)} />
			</View>
		</KSheet>
	);
}

const KINDS: ReadonlyArray<{ value: LogBody["kind"]; label: string }> = [
	{ value: "read", label: "Read" },
	{ value: "watch", label: "Watched" },
	{ value: "practice", label: "Practised" },
	{ value: "build", label: "Built" },
	{ value: "other", label: "Other" },
];
const MINUTES = [10, 20, 30, 45, 60, 90].map((m) => ({ value: m, label: `${m} min` }));

/** Log learning done away from Renfy. */
export function LogSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
	const [what, setWhat] = useState("");
	const [kind, setKind] = useState<LogBody["kind"]>("read");
	const [minutes, setMinutes] = useState<number | null>(30);
	const [takeaway, setTakeaway] = useState("");
	const [error, setError] = useState<string | null>(null);
	const save = useMutation({
		...useMutate("addLog", { invalidates: ["today", "progress", "week", "notebook"] }),
		onError: (e) => setError(problemFrom(e).message),
	});
	const submit = async () => {
		if (!what.trim()) {
			setError("Say what you did.");
			return;
		}
		setError(null);
		try {
			await save.mutateAsync({ body: { kind, what: what.trim(), ...(minutes ? { minutes } : {}), ...(takeaway.trim() ? { takeaway: takeaway.trim() } : {}) } });
			setWhat("");
			setTakeaway("");
			onClose();
		} catch {
			// onError shows the message
		}
	};
	return (
		<KSheet visible={visible} onClose={onClose} title="Log learning">
			<Input label="What did you do?" value={what} onChangeText={setWhat} maxLength={200} placeholder="Read chapter 3 of the textbook" returnKeyType="done" />
			<Chips label="Kind" options={KINDS} value={kind} onChange={setKind} />
			<Chips label="Minutes" options={MINUTES} value={minutes} onChange={setMinutes} />
			<Input label="Takeaway (optional)" value={takeaway} onChangeText={setTakeaway} maxLength={500} placeholder="One line you want to remember" />
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8 }}>
				<Button title="Save" loading={save.isPending} onPress={submit} />
				<Button title="Cancel" variant="ghost" onPress={onClose} />
			</View>
		</KSheet>
	);
}

/** The optional one-line takeaway asked for when something is marked done. */
export function TakeawayField({ busy, onSave, onSkip }: { busy: boolean; onSave: (takeaway: string) => void; onSkip: () => void }) {
	const [text, setText] = useState("");
	return (
		<View style={{ gap: 10 }}>
			<Input label="Your takeaway (optional)" value={text} onChangeText={setText} maxLength={500} placeholder="One line you want to remember" returnKeyType="done" onSubmitEditing={() => onSave(text.trim())} />
			<View style={{ flexDirection: "row", gap: 8 }}>
				<Button title="Save" loading={busy} onPress={() => onSave(text.trim())} />
				<Button title="Skip" variant="ghost" disabled={busy} onPress={onSkip} />
			</View>
		</View>
	);
}
