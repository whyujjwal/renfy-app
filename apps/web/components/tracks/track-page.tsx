"use client";

/**
 * One track, wired to the server, as three pages: Overview (/tracks/<id>), Curriculum
 * (/tracks/<id>/curriculum) and Library (/tracks/<id>/library). They share the data hooks and the
 * actions here; each page's markup is its own body (OverviewBody, CurriculumBody, LibraryBody).
 * Ticks are the learner's call; nothing ticks itself. Reviews are hidden.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { endpointKey, useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { CourseSectionView, CourseView } from "@renfy/core/course";
import { localDay } from "@renfy/core/study";
import { PageTitle } from "@/components/shell/top-bar";
import { Button, EmptyState, LinkButton, PageLoading } from "@/components/ui";
import { SharePanel } from "./share-panel";
import { CurriculumBody } from "./track-curriculum";
import { LibraryBody } from "./track-library";
import { OverviewBody } from "./track-overview";
import { DeleteDialog, practiceKey, type TrackActions, type TrackEdit } from "./track-parts";
import { messageOf, noticeOf } from "./track-utils";

export { DeleteDialog, ReviewList, SureDialog, TakeawayField, type TrackEdit } from "./track-parts";

export type TrackPageKind = "overview" | "curriculum" | "library";

const LOADING: Record<TrackPageKind, string> = { overview: "Loading the track", curriculum: "Loading the curriculum", library: "Loading the library" };

/** Shown on each page when the track's contents could not be read. */
export function TrackUnavailable({ view }: { view: Pick<CourseView, "error"> }) {
	return (
		<EmptyState title="This track's contents are not available" action={<LinkButton href="/tracks">Back to tracks</LinkButton>}>
			{view.error ?? "Try again in a little while."}
		</EmptyState>
	);
}

export function TrackPage({ id, page = "overview" }: { id: string; page?: TrackPageKind }) {
	const router = useRouter();
	const qc = useQueryClient();
	const track = useEndpoint("track", { params: { id } });
	const invalidates = ["today", "tracks", "progress", "notebook", "recall"] as const;
	const update = useMutation(useMutate("updateSection", { invalidates: [...invalidates] }));
	const patch = useMutation(useMutate("patchTrack", { invalidates: [...invalidates] }));
	const remove = useMutation(useMutate("deleteTrack", { invalidates: [...invalidates] }));
	const startChat = useMutation(useMutate("startChat", {}));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [takeawayId, setTakeawayId] = useState<string | null>(null);
	const [takeawayInStage, setTakeawayInStage] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);

	const view = track.data;
	const clear = () => {
		setError(null);
		setNotice(null);
	};
	const put = (v: CourseView) => qc.setQueryData(endpointKey("track", { id }), v);

	if (track.isPending) {
		return <PageLoading label={LOADING[page]} className="space-y-9" />;
	}
	if (track.isError || !view) {
		const gone = (track.error as { status?: number } | null)?.status === 404;
		return (
			<EmptyState
				title={gone ? "That track was not found" : "The track did not load"}
				action={gone ? <LinkButton href="/tracks">Back to tracks</LinkButton> : <Button onClick={() => void track.refetch()}>Try again</Button>}
			>
				{gone ? "It may have been deleted." : "Check your connection and try once more."}
			</EmptyState>
		);
	}

	const today = localDay(new Date());

	const toggle = async (s: CourseSectionView, from?: "stage") => {
		setBusyId(s.id);
		clear();
		try {
			put(await update.mutateAsync({ params: { id, key: s.id }, body: { done: !s.done } }));
			// Ticking something done is the moment to ask for a takeaway; unticking closes it.
			setTakeawayId(s.done ? null : s.id);
			setTakeawayInStage(from === "stage" && !s.done);
		} catch (err) {
			setError(messageOf(err, "That tick was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	const saveTakeaway = async (s: CourseSectionView, takeaway: string) => {
		setBusyId(s.id);
		clear();
		try {
			put(await update.mutateAsync({ params: { id, key: s.id }, body: { takeaway } }));
			setTakeawayId(null);
		} catch (err) {
			setError(messageOf(err, "That takeaway was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	/** A lesson teaches the section; a workout is a practice session on it. */
	const launch = async (s: CourseSectionView, purpose: "lesson" | "workout") => {
		setBusyId(purpose === "workout" ? practiceKey(s) : s.id);
		clear();
		try {
			const { chatId } = await startChat.mutateAsync({ body: { purpose, trackId: id, sectionKey: s.id } });
			router.push(`/chat/${encodeURIComponent(chatId)}`);
		} catch (err) {
			const n = noticeOf(err);
			if (n) setNotice(n);
			else setError(messageOf(err, "Renfy could not start that. Try again."));
			setBusyId(null);
		}
	};

	const edit = async (change: TrackEdit) => {
		setBusyId("track");
		clear();
		try {
			const next = await patch.mutateAsync({ params: { id }, body: change });
			put(next);
			if (change.archived === true) router.push("/tracks");
		} catch (err) {
			setError(messageOf(err, "That change was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	const doDelete = async () => {
		setBusyId("track");
		try {
			await remove.mutateAsync({ params: { id } });
			qc.removeQueries({ queryKey: endpointKey("track", { id }) });
			router.push("/tracks");
		} catch (err) {
			setConfirmDelete(false);
			setError(messageOf(err, "The track was not deleted. Try again."));
			setBusyId(null);
		}
	};

	const open = (chat: { id: string } | undefined) => {
		if (chat) router.push(`/chat/${encodeURIComponent(chat.id)}`);
	};
	const actions: TrackActions = {
		busyId,
		error,
		notice,
		takeawayId,
		takeawayInStage,
		onToggle: (s, from) => void toggle(s, from),
		onStart: (s) => void launch(s, "lesson"),
		onOpen: (s) => open(s.sessions[0]),
		onPractice: (s) => void launch(s, "workout"),
		onOpenPractice: (s) => open(s.practiceSessions[0]),
		onEdit: (c) => void edit(c),
		onDelete: () => setConfirmDelete(true),
		onTakeaway: (s, text) => void saveTakeaway(s, text),
		onTakeawayEdit: (s) => {
			setTakeawayId(s?.id ?? null);
			setTakeawayInStage(false);
		},
	};

	return (
		<>
			<PageTitle title={view.title} />
			{!view.available ? (
				<TrackUnavailable view={view} />
			) : page === "curriculum" ? (
				<CurriculumBody view={view} today={today} {...actions} />
			) : page === "library" ? (
				<LibraryBody view={view} />
			) : (
				<OverviewBody view={view} today={today} {...actions} share={<SharePanel trackId={id} explain={view.origin === "designed" || view.origin === "imported"} />} />
			)}
			<DeleteDialog open={confirmDelete} title={view.title} busy={busyId === "track"} onConfirm={() => void doDelete()} onCancel={() => setConfirmDelete(false)} />
		</>
	);
}
