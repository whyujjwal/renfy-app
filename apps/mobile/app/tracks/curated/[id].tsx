import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { ApiError } from "@renfy/client";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { copyOfLibrary, type LibraryTrackView } from "@renfy/core/course-library";
import { BudgetNotice, Button, EmptyState, Equipment, Screen, Stage, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { CuratedContents, CuratedFacts } from "@/components/tracks/Curated";
import { curatedAction, curatedHeader } from "@/components/tracks/curated-logic";
import { trackLook } from "@/components/tracks/logic";
import { useTheme } from "@/lib/theme";

function CuratedBody({ view }: { view: LibraryTrackView }) {
	const router = useRouter();
	const { scheme } = useTheme();
	const mine = useEndpoint("tracks");
	const add = useMutation(useMutate("addTrack", { invalidates: ["tracks", "today", "progress"] }));
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [adding, setAdding] = useState(false);
	const { entry } = view;
	const head = curatedHeader(entry);
	const copyId = mine.data ? copyOfLibrary([...mine.data.active, ...mine.data.archived], entry.id) : null;
	const action = curatedAction({ copyId, adding, checking: mine.isPending });

	async function onPress() {
		if (action.kind === "open") {
			router.replace(`/track/${action.trackId}`);
			return;
		}
		setAdding(true);
		setError(null);
		setNotice(null);
		try {
			const res = await add.mutateAsync({ body: { libraryId: entry.id } });
			router.replace(`/track/${res.trackId}`);
		} catch (e) {
			if (e instanceof ApiError && e.notice) setNotice(e.notice);
			else setError("That track could not be added. Try again.");
			setAdding(false);
		}
	}

	return (
		<>
			<Stage
				title={head.title}
				body={head.summary || undefined}
				equipment={<Equipment kind={entry.unit === "problem" ? "cube" : trackLook(entry.id, scheme).picture} size={64} />}
				action={<Button title={action.label} size="md" loading={adding} disabled={action.disabled} onPress={() => void onPress()} />}
			/>
			<CuratedFacts entry={entry} />
			{notice ? <BudgetNotice notice={notice} /> : null}
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<CuratedContents view={view} />
		</>
	);
}

export default function CuratedTrackScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const query = useEndpoint("libraryTrack", { params: { id: String(id) } });
	return (
		<Screen back title="Track">
			{query.isError && (query.error as { status?: number })?.status === 404 ? (
				<EmptyState title="That track was not found" body="It may have been renamed or taken off the shelf." />
			) : (
				<QueryGate query={query}>{(view) => <CuratedBody key={view.entry.id} view={view} />}</QueryGate>
			)}
		</Screen>
	);
}
