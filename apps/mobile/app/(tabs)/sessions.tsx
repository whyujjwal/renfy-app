import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { FreeSessionKind } from "@renfy/core/contract";
import { freeSessionBody, SESSION_FILTERS, TOPIC_MAX, type SessionFilter } from "@renfy/core/sessions";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { BudgetNotice, Button, Card, Chips, Input, KSheet, Row, Screen, Text } from "@/components/ui";
import { ALL_SESSIONS, emptyLine, scopeFromKey, scopeKey, scopeOptions, sessionRows, type SessionScope } from "@/components/sessions/logic";
import { useStartChat } from "@/components/sessions/start";
import { useTheme } from "@/lib/theme";

const FILTER_LABEL: Record<SessionFilter, string> = { teaching: "Teaching", practice: "Practice", all: "All" };

/** Start a free session: teach me something, or practise it with problems. It goes under Free study. Opens as a sheet. */
function NewSession({ visible, onClose, scope, trackTitle }: { visible: boolean; onClose: () => void; scope: SessionScope; trackTitle: string | null }) {
	const router = useRouter();
	const { start, busy, problem } = useStartChat();
	const [kind, setKind] = useState<FreeSessionKind>("teach");
	const [topic, setTopic] = useState("");
	const [ask, setAsk] = useState(false);

	function submit() {
		const body = freeSessionBody(kind, topic);
		if (!body) {
			setAsk(true);
			return;
		}
		void start("new-session", body).then((ok) => {
			if (ok) {
				setTopic("");
				onClose();
			}
		});
	}

	return (
		<KSheet visible={visible} onClose={onClose} title="New session">
			<View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup">
				<Button title="Teach me" size="sm" variant={kind === "teach" ? "default" : "secondary"} accessibilityState={{ selected: kind === "teach" }} onPress={() => setKind("teach")} />
				<Button title="Practise" size="sm" variant={kind === "practice" ? "default" : "secondary"} accessibilityState={{ selected: kind === "practice" }} onPress={() => setKind("practice")} />
			</View>
			<Input
				label="What do you want to work on?"
				placeholder="Why the sky is blue"
				value={topic}
				maxLength={TOPIC_MAX}
				multiline
				onChangeText={(t) => {
					setTopic(t);
					if (t.trim()) setAsk(false);
				}}
				error={ask ? "Say what you want to work on." : undefined}
			/>
			{problem?.notice ? (
				<BudgetNotice notice={problem.notice} />
			) : problem ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{problem.message}
				</Text>
			) : null}
			<Button title={busy ? "Starting" : "Start session"} size="lg" full loading={busy === "new-session"} disabled={busy !== null} onPress={submit} />
			{scope.kind === "track" ? (
				<View style={{ gap: 4 }}>
					<Text variant="small" tone="muted">
						A free session goes under Free study, not in this track. To learn or practise a section of it, open the track.
					</Text>
					<Button title={trackTitle ? `Open ${trackTitle}` : "Open the track"} variant="link" onPress={() => (onClose(), router.push(`/track/${scope.id}`))} />
				</View>
			) : null}
			<Button title="Cancel" variant="ghost" disabled={busy !== null} onPress={onClose} />
		</KSheet>
	);
}

/** One session: open it, rename it in place, or delete it after a second tap. */
function SessionRow({ id, title, detail, onOpen }: { id: string; title: string; detail: string; onOpen: (id: string) => void }) {
	const { colors } = useTheme();
	const rename = useMutation(useMutate("renameChat", { invalidates: ["chats"] }));
	const remove = useMutation(useMutate("deleteChat", { invalidates: ["chats"] }));
	const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
	const [name, setName] = useState(title);
	const [ask, setAsk] = useState(false);

	if (mode === "rename") {
		return (
			<View style={{ gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
				<Input label="Session name" value={name} maxLength={80} autoFocus onChangeText={(t) => (setName(t), setAsk(false))} error={ask ? "Give it a name." : undefined} />
				<View style={{ flexDirection: "row", gap: 8 }}>
					<Button
						title="Save"
						size="sm"
						onPress={() => {
							const next = name.trim();
							if (!next) return setAsk(true);
							setMode("view");
							if (next !== title) rename.mutate({ params: { id }, body: { title: next } });
						}}
					/>
					<Button title="Cancel" size="sm" variant="ghost" onPress={() => (setName(title), setAsk(false), setMode("view"))} />
				</View>
			</View>
		);
	}

	return (
		<View style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 6 }}>
			<Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={() => onOpen(id)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, minHeight: 44, justifyContent: "center" })}>
				<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
					{title}
				</Text>
				<Text variant="muted">{detail}</Text>
			</Pressable>
			{mode === "delete" ? (
				<View style={{ gap: 8 }}>
					<Text variant="small">This session and everything said in it will be deleted. This can't be undone.</Text>
					<View style={{ flexDirection: "row", gap: 8 }}>
						<Button title="Delete session" size="sm" variant="destructive" onPress={() => remove.mutate({ params: { id } })} loading={remove.isPending} />
						<Button title="Cancel" size="sm" variant="ghost" onPress={() => setMode("view")} />
					</View>
				</View>
			) : (
				<View style={{ flexDirection: "row", gap: 8 }}>
					<Button title="Rename" size="sm" variant="secondary" accessibilityLabel={`Rename ${title}`} onPress={() => setMode("rename")} />
					<Button title="Delete" size="sm" variant="ghost" accessibilityLabel={`Delete ${title}`} onPress={() => setMode("delete")} />
				</View>
			)}
		</View>
	);
}

/** Waits a moment after typing before it asks the server, so a search is one request and not one per letter. */
function useDebounced<T>(value: T, ms = 300): T {
	const [v, setV] = useState(value);
	useEffect(() => {
		const id = setTimeout(() => setV(value), ms);
		return () => clearTimeout(id);
	}, [value, ms]);
	return v;
}

/** The Sessions tab: the learner's sessions, narrowed to one track or Free study, and a new free session. */
export default function SessionsScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const { open } = useStartChat();
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<SessionFilter>("all");
	const [scope, setScope] = useState<SessionScope>(ALL_SESSIONS);
	const [creating, setCreating] = useState(false);
	const word = useDebounced(query.trim());
	const list = useEndpoint("chats", { query: { limit: 100, ...(word ? { q: word } : {}) } }, { placeholderData: (previous) => previous });
	const tracks = useEndpoint("tracks");
	const options = scopeOptions(tracks.data, list.data ?? [], scope.kind === "track" ? scope.id : undefined);
	// A track that is gone (deleted elsewhere) falls back to all sessions.
	const current = options.some((o) => o.value === scopeKey(scope)) ? scope : ALL_SESSIONS;
	const trackTitle = current.kind === "track" ? (options.find((o) => o.value === scopeKey(current))?.label ?? null) : null;
	const rows = list.data ? sessionRows(list.data, filter, new Date(), current) : [];

	return (
		<Screen tabs>
			<View style={{ gap: 16 }}>
				<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
					<Text variant="title" accessibilityRole="header">
						Sessions
					</Text>
					<Button title="New session" onPress={() => setCreating(true)} />
				</View>
				<Chips label="Show sessions from" options={options} value={scopeKey(current)} onChange={(v) => setScope(scopeFromKey(v))} />
				<Input label="Search sessions" placeholder="Search sessions" value={query} onChangeText={setQuery} autoCapitalize="none" returnKeyType="search" />
				<View style={{ flexDirection: "row", gap: 8 }}>
					{SESSION_FILTERS.map((f) => (
						<Button key={f} title={FILTER_LABEL[f]} size="sm" variant={filter === f ? "default" : "secondary"} accessibilityState={{ selected: filter === f }} onPress={() => setFilter(f)} />
					))}
				</View>
				{list.isPending ? (
					<ActivityIndicator />
				) : list.isError ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						Your sessions could not load. Check your connection and try again.
					</Text>
				) : rows.length === 0 ? (
					<Text variant="muted">{emptyLine(list.data, filter, current, word !== "")}</Text>
				) : (
					<View>
						{rows.map((r) => (
							<SessionRow key={r.id} {...r} onOpen={(id) => open(id)} />
						))}
					</View>
				)}
				<Card style={{ paddingVertical: 4 }}>
					<Row title="Background agents" detail="Research, figures and demonstrations the tutor is working on" last onPress={() => router.push("/background")} right={<ChevronRight size={20} color={colors.mutedForeground} />} />
				</Card>
			</View>
			<NewSession visible={creating} onClose={() => setCreating(false)} scope={current} trackTitle={trackTitle} />
		</Screen>
	);
}
