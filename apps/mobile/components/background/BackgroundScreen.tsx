import { useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { Button, Card, EmptyState, Equipment, Markdown, Screen, Sheet, Stage, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { designUrl } from "@/components/tracks/logic";
import { useStartChat } from "@/components/sessions/start";
import { useTheme } from "@/lib/theme";
import { BACKGROUND_EMPTY, BACKGROUND_INTRO, STOP_BODY, jobRows, pollMs, type JobRow } from "./logic";

function JobItem({ row, last, onOpen, onStop }: { row: JobRow; last: boolean; onOpen: (row: JobRow) => void; onStop: (row: JobRow) => void }) {
	const { colors } = useTheme();
	const [reading, setReading] = useState(false);
	return (
		<View style={{ gap: 6, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
			<View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
				<View style={{ flex: 1 }}>
					<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
						{row.title}
					</Text>
					<Text variant="muted">{row.meta}</Text>
				</View>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 2 }} accessibilityRole="text">
					{row.state === "working" ? <ActivityIndicator size="small" color={colors.primary} /> : null}
					<Text variant="small" tone={row.state === "done" ? "success" : row.state === "failed" ? "destructive" : "muted"} style={{ fontWeight: "600" }}>
						{row.stateLabel}
					</Text>
				</View>
			</View>
			{row.activity ? <Text variant="muted">{row.activity}</Text> : null}
			{row.error ? <Text variant="muted">{row.error}</Text> : null}
			{row.webOnly ? <Text variant="muted">{row.webOnly}</Text> : null}
			{row.summary ? <Text variant="muted">{row.summary}</Text> : null}
			{row.notes ? (
				<View>
					<Button title={reading ? "Hide the notes" : "Read the notes"} size="sm" variant="link" onPress={() => setReading((r) => !r)} />
					{reading ? <Markdown>{row.notes}</Markdown> : null}
				</View>
			) : null}
			{row.open || row.stoppable ? (
				<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
					{row.open ? <Button title={row.open.label} size="sm" variant="secondary" onPress={() => onOpen(row)} /> : null}
					{row.stoppable ? <Button title="Stop" size="sm" variant="ghost" accessibilityLabel={`Stop ${row.title}`} onPress={() => onStop(row)} /> : null}
				</View>
			) : null}
		</View>
	);
}

function Body({ jobs }: { jobs: Parameters<typeof jobRows>[0] }) {
	const router = useRouter();
	const { open } = useStartChat();
	const stop = useMutation(useMutate("stopBackground", { invalidates: ["background"] }));
	const [stopping, setStopping] = useState<JobRow | null>(null);
	const rows = jobRows(jobs, new Date());

	function openRow(row: JobRow) {
		const t = row.open?.target;
		if (!t) return;
		if (t.kind === "chat") open(t.id);
		else if (t.kind === "track") router.push(`/track/${t.id}`);
		else void Linking.openURL(`${designUrl()}?design=${encodeURIComponent(t.id)}`);
	}

	return (
		<>
			<Stage title="Background agents" body={BACKGROUND_INTRO} equipment={<Equipment kind="stopwatch" size={72} />} />
			{rows.length === 0 ? (
				<EmptyState picture="notebook" title="Nothing is running" body={BACKGROUND_EMPTY} action="Back to sessions" onAction={() => (router.canGoBack() ? router.back() : router.replace("/sessions"))} />
			) : (
				<Card accessibilityLabel="Background work">
					{rows.map((r, i) => (
						<JobItem key={r.id} row={r} last={i === rows.length - 1} onOpen={openRow} onStop={(row) => (stop.reset(), setStopping(row))} />
					))}
				</Card>
			)}
			<Sheet visible={stopping !== null} onClose={() => setStopping(null)} title="Stop this work?">
				<Text variant="muted">{STOP_BODY}</Text>
				{stop.isError ? (
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						That could not be stopped. Try again.
					</Text>
				) : null}
				<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
					<Button
						title={stop.isPending ? "Stopping" : "Stop it"}
						variant="destructive"
						loading={stop.isPending}
						onPress={() => stopping && stop.mutate({ params: { id: stopping.id } }, { onSuccess: () => setStopping(null) })}
					/>
					<Button title="Keep it running" variant="secondary" disabled={stop.isPending} onPress={() => setStopping(null)} />
				</View>
			</Sheet>
		</>
	);
}

export function BackgroundScreen() {
	const query = useEndpoint("background", {}, { staleTime: 0, refetchInterval: (q) => pollMs(q.state.data?.jobs) });
	return (
		<Screen back title="Background agents">
			<QueryGate query={query}>{(data) => <Body jobs={data.jobs} />}</QueryGate>
		</Screen>
	);
}
