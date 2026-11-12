import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { Check, ChevronRight } from "lucide-react-native";
import { useEndpoint } from "@renfy/client/react";
import type { FreeSessionKind } from "@renfy/core/contract";
import type { GraphSnapshot } from "@renfy/core/graph";
import { BudgetNotice, Button, Card, EmptyState, Equipment, Input, Row, Screen, Sheet, Stage, Text } from "@/components/ui";
import { Chip, ChipRow } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { useStartChat } from "@/components/today/start";
import { useTheme } from "@/lib/theme";
import { GRAPH_EMPTY, GRAPH_INTRO, NO_IDEAS_TO_PICK, argumentRows, canStart, ideaSections, noMatchLine, pickLine, startLabel, togglePick, workLine } from "./logic";

type Tab = "ideas" | "arguments";

/** Pick a few ideas, then start a teaching or practice session that carries them. */
function StartFromGraph({ graph, visible, onClose }: { graph: GraphSnapshot; visible: boolean; onClose: () => void }) {
	const { colors } = useTheme();
	const { start, busy, problem } = useStartChat();
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [kind, setKind] = useState<FreeSessionKind>("teach");
	const [query, setQuery] = useState("");
	const sections = ideaSections(graph, query);
	return (
		<Sheet visible={visible} onClose={onClose} title="Start from your graph">
			{graph.propositions.length === 0 ? (
				<Text variant="muted">{NO_IDEAS_TO_PICK}</Text>
			) : (
				<>
					<Text variant="muted">Pick the ideas you want to work on. The tutor starts from them.</Text>
					<ChipRow>
						<Chip label="Teach me" selected={kind === "teach"} onPress={() => setKind("teach")} />
						<Chip label="Practise" selected={kind === "practice"} onPress={() => setKind("practice")} />
					</ChipRow>
					<Input label="Search ideas" placeholder="Search ideas" value={query} onChangeText={setQuery} autoCapitalize="none" returnKeyType="search" />
					<ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
						{sections.length === 0 ? <Text variant="muted">{noMatchLine}</Text> : null}
						{sections.map((s) => (
							<View key={s.id} style={{ marginBottom: 8 }}>
								<Text variant="small" tone="muted" style={{ fontWeight: "600", marginBottom: 2 }}>
									{s.label}
								</Text>
								{s.ideas.map((i) => {
									const on = picked.has(i.id);
									return (
										<Pressable
											key={i.id}
											accessibilityRole="checkbox"
											accessibilityState={{ checked: on }}
											onPress={() => setPicked((p) => togglePick(p, i.id))}
											style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}
										>
											<View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: on ? colors.primary : colors.input, backgroundColor: on ? colors.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
												{on ? <Check size={14} color="#ffffff" /> : null}
											</View>
											<Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
												{i.name}
											</Text>
										</Pressable>
									);
								})}
							</View>
						))}
					</ScrollView>
					{problem?.notice ? (
						<BudgetNotice notice={problem.notice} />
					) : problem ? (
						<Text variant="small" tone="destructive" accessibilityRole="alert">
							{problem.message}
						</Text>
					) : null}
					<Text variant="small" tone="muted" accessibilityRole="alert">
						{pickLine(picked.size)}
					</Text>
					<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
						<Button
							title={startLabel(busy === "graph")}
							loading={busy === "graph"}
							disabled={!canStart(picked, busy === "graph" ? null : busy)}
							onPress={() => void start("graph", { purpose: "free", kind, nodeIds: [...picked] })}
						/>
						<Button title="Cancel" variant="secondary" onPress={onClose} />
					</View>
				</>
			)}
		</Sheet>
	);
}

function Body({ data }: { data: NonNullable<ReturnType<typeof useEndpoint<"graph">>["data"]> }) {
	const router = useRouter();
	const { colors } = useTheme();
	const [tab, setTab] = useState<Tab>("ideas");
	const [query, setQuery] = useState("");
	const [starting, setStarting] = useState(false);
	const graph = data.graph;
	const sections = ideaSections(graph, query);
	const args = argumentRows(graph, query);
	const work = workLine(data.work);
	const empty = graph.propositions.length === 0;

	const openIdea = (id: string) => router.push({ pathname: "/graph/[id]", params: { id } });

	return (
		<>
			<Stage
				title="Knowledge graph"
				body={GRAPH_INTRO}
				equipment={<Equipment kind="cube" size={72} />}
				action={empty ? undefined : <Button title="Start from your graph" onPress={() => setStarting(true)} />}
			/>
			{work ? (
				<Text variant="muted" accessibilityRole="alert">
					{work}
				</Text>
			) : null}
			{!data.settings.enabled ? <Text variant="muted">Adding ideas is switched off. Turn it on in the graph settings on the web to add more.</Text> : null}

			{empty ? (
				<EmptyState picture="cube" title="Your graph is empty" body={GRAPH_EMPTY} />
			) : (
				<>
					<Input label="Search ideas" placeholder="Search ideas" value={query} onChangeText={setQuery} autoCapitalize="none" returnKeyType="search" />
					<ChipRow>
						<Chip label={`Ideas (${graph.propositions.length})`} selected={tab === "ideas"} onPress={() => setTab("ideas")} />
						<Chip label={`Arguments (${graph.chains.length})`} selected={tab === "arguments"} onPress={() => setTab("arguments")} />
					</ChipRow>
					{tab === "ideas" ? (
						sections.length === 0 ? (
							<Text variant="muted">{noMatchLine}</Text>
						) : (
							sections.map((s) => (
								<View key={s.id} style={{ gap: 6 }}>
									<Text variant="heading" accessibilityRole="header">
										{s.label}
									</Text>
									<Text variant="small" tone="muted">
										{s.countLine}
									</Text>
									<Card style={{ paddingVertical: 4 }}>
										{s.ideas.map((i, k) => (
											<Row key={i.id} title={i.name} last={k === s.ideas.length - 1} onPress={() => openIdea(i.id)} right={<ChevronRight size={20} color={colors.mutedForeground} />} />
										))}
									</Card>
								</View>
							))
						)
					) : args.length === 0 ? (
						<Text variant="muted">{query.trim() ? noMatchLine : "No arguments yet. They appear when a session shows how some ideas lead to another."}</Text>
					) : (
						args.map((a) => (
							<Card key={a.id} style={{ gap: 4 }} accessibilityLabel={`${a.premises.join(" and ")} lead to ${a.conclusion}`}>
								{a.premises.map((p, k) => (
									<Pressable key={a.premiseIds[k]} accessibilityRole="button" onPress={() => openIdea(a.premiseIds[k]!)} style={{ minHeight: 44, justifyContent: "center" }}>
										<Text variant="body" style={{ fontWeight: "600" }}>
											{p}
										</Text>
									</Pressable>
								))}
								<Text variant="small" tone="muted">
									lead to
								</Text>
								<Pressable accessibilityRole="button" onPress={() => openIdea(a.conclusionId)} style={{ minHeight: 44, justifyContent: "center" }}>
									<Text variant="body" tone="primary" style={{ fontWeight: "600" }}>
										{a.conclusion}
									</Text>
								</Pressable>
							</Card>
						))
					)}
				</>
			)}
			<StartFromGraph key={String(starting)} graph={graph} visible={starting} onClose={() => setStarting(false)} />
		</>
	);
}

export function GraphScreen() {
	const query = useEndpoint("graph", {}, { staleTime: 0, refetchInterval: (q) => ((q.state.data?.work.pending ?? 0) > 0 ? 4000 : false) });
	return (
		<Screen back title="Knowledge graph">
			<QueryGate query={query}>{(data) => <Body data={data} />}</QueryGate>
		</Screen>
	);
}
