import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight } from "lucide-react-native";
import { ApiError } from "@renfy/client";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { CourseSectionView, CourseView } from "@renfy/core/course";
import { BudgetNotice, Button, Card, EmptyState, Input, ProgressBar, Screen, Sheet, Stage, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { ChipRow, ConfirmSheet } from "@/components/settings/parts";
import { SHARING_NOTE, chapterLine, defaultOpenChapter, minutesLine, progressLine, resumeChatId, sectionActions, sectionTimeLine, trackLook } from "@/components/tracks/logic";
import { useTheme } from "@/lib/theme";

const REFRESH: ("tracks" | "track" | "today" | "notebook" | "progress" | "week" | "recall")[] = ["tracks", "track", "today", "notebook", "progress", "week", "recall"];

function SectionPanel({ track, s, onStart, starting }: { track: CourseView; s: CourseSectionView; onStart: (kind: "lesson" | "review") => void; starting: boolean }) {
	const [takeaway, setTakeaway] = useState(s.takeaway ?? "");
	const [error, setError] = useState<string | null>(null);
	const update = useMutation(useMutate("updateSection", { invalidates: REFRESH }));
	const actions = sectionActions(s);
	useEffect(() => setTakeaway(s.takeaway ?? ""), [s.takeaway]);

	async function save(body: { done?: boolean; takeaway?: string }) {
		setError(null);
		try {
			await update.mutateAsync({ params: { id: track.id, key: s.id }, body });
		} catch {
			setError("That did not save. Try again.");
		}
	}

	return (
		<View style={{ gap: 12, paddingBottom: 12 }}>
			{s.objectives?.length ? (
				<View style={{ gap: 4 }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						You will be able to
					</Text>
					{s.objectives.map((o) => (
						<Text key={o} variant="muted">
							{o}
						</Text>
					))}
				</View>
			) : null}
			{s.where ? <Text variant="muted">{s.where}</Text> : null}
			<ChipRow>
				<Button title={actions.primary} size="sm" loading={starting} onPress={() => onStart("lesson")} />
				<Button title={s.done ? actions.untick : actions.tick} size="sm" variant="secondary" loading={update.isPending} onPress={() => save({ done: !s.done })} />
			</ChipRow>
			{s.done ? (
				<View style={{ gap: 8 }}>
					<Input
						label="Takeaway"
						value={takeaway}
						onChangeText={setTakeaway}
						placeholder="One line you want to remember"
						maxLength={500}
						multiline
					/>
					<Button title="Save takeaway" size="sm" variant="secondary" disabled={takeaway.trim() === (s.takeaway ?? "").trim()} loading={update.isPending} onPress={() => save({ takeaway: takeaway.trim() })} />
				</View>
			) : null}
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
		</View>
	);
}

function TrackBody({ track }: { track: CourseView }) {
	const router = useRouter();
	const { colors, scheme } = useTheme();
	const look = trackLook(track.id, scheme);
	const [openChapter, setOpenChapter] = useState<number | null>(() => defaultOpenChapter(track));
	const [openSection, setOpenSection] = useState<string | null>(track.next?.id ?? null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [startError, setStartError] = useState<string | null>(null);
	const [starting, setStarting] = useState<string | null>(null);
	const [menu, setMenu] = useState(false);
	const [rename, setRename] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [menuError, setMenuError] = useState<string | null>(null);
	const startChat = useMutation(useMutate("startChat", { invalidates: ["today"] }));
	const patch = useMutation(useMutate("patchTrack", { invalidates: ["tracks", "track", "today"] }));
	const remove = useMutation(useMutate("deleteTrack", { invalidates: ["tracks", "today", "notebook", "progress", "recall"] }));

	async function start(purpose: "lesson" | "review", s: CourseSectionView) {
		setNotice(null);
		setStartError(null);
		const resume = purpose === "lesson" ? resumeChatId(s) : null;
		if (resume) {
			router.push(`/chat/${resume}`);
			return;
		}
		setStarting(`${purpose}:${s.id}`);
		try {
			const res = await startChat.mutateAsync({ body: { purpose, trackId: track.id, sectionKey: s.id } });
			router.push(`/chat/${res.chatId}`);
		} catch (e) {
			if (e instanceof ApiError && e.notice) setNotice(e.notice);
			else setStartError("The session could not start. Try again.");
		} finally {
			setStarting(null);
		}
	}

	async function changeTrack(body: { title?: string; archived?: boolean }) {
		setMenuError(null);
		try {
			await patch.mutateAsync({ params: { id: track.id }, body });
			setMenu(false);
			setRename(null);
		} catch {
			setMenuError("That did not save. Try again.");
		}
	}

	async function deleteIt() {
		setMenuError(null);
		try {
			await remove.mutateAsync({ params: { id: track.id } });
			router.replace("/tracks");
		} catch {
			setMenuError("The track could not be deleted. Try again.");
		}
	}

	const next = track.next;
	const sections = track.chapters.flatMap((c) => c.sections);
	return (
		<>
			<Stage
				eyebrow={track.archived ? "Archived" : "Track"}
				title={track.title}
				body={`${progressLine({ done: track.done, total: track.total, unit: sections.length > 0 && sections.every((x) => x.kind === "problem") ? "problem" : "section" })}${track.minutesLeft ? `, ${minutesLine(track.minutesLeft)} left` : ""}`}
				action={
					next ? (
						<Button title={sectionActions(next).primary} size="sm" loading={starting === `lesson:${next.id}`} onPress={() => start("lesson", next)} />
					) : undefined
				}
			/>
			<ProgressBar value={track.total ? track.done / track.total : 0} color={look.fill} />
			{notice ? <BudgetNotice notice={notice} /> : null}
			{startError ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{startError}
				</Text>
			) : null}

			{track.dueReviews.length > 0 ? (
				<Card style={{ gap: 8 }}>
					<Text variant="heading">Due for review</Text>
					{track.dueReviews.slice(0, 5).map((s) => (
						<View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
							<Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
								{s.title}
							</Text>
							<Button title="Review" size="sm" variant="secondary" loading={starting === `review:${s.id}`} onPress={() => start("review", s)} />
						</View>
					))}
				</Card>
			) : null}

			{!track.available ? (
				<EmptyState title="This track could not be read" body={track.error ?? "Try again in a moment."} />
			) : track.chapters.length === 0 ? (
				<EmptyState title="No sections yet" body="This track has nothing in it to study." />
			) : (
				<View style={{ gap: 10 }}>
					{track.chapters.map((c) => {
						const open = openChapter === c.chapter;
						return (
							<Card key={c.chapter} style={{ padding: 0 }}>
								<Pressable
									accessibilityRole="button"
									accessibilityState={{ expanded: open }}
									onPress={() => setOpenChapter(open ? null : c.chapter)}
									style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingHorizontal: 16 }}
								>
									{open ? <ChevronDown size={18} color={colors.mutedForeground} /> : <ChevronRight size={18} color={colors.mutedForeground} />}
									<Text variant="body" style={{ flex: 1, fontWeight: "600" }} numberOfLines={2}>
										{c.title}
									</Text>
									<Text variant="small" tone="muted">
										{chapterLine(c)}
									</Text>
								</Pressable>
								{open ? (
									<View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
										{c.sections.map((s) => {
											const selected = openSection === s.id;
											return (
												<View key={s.id} style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
													<Pressable
														accessibilityRole="button"
														accessibilityState={{ expanded: selected }}
														onPress={() => setOpenSection(selected ? null : s.id)}
														style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 }}
													>
														<View
															style={{
																width: 26,
																height: 26,
																borderRadius: 13,
																borderWidth: 1.5,
																borderColor: s.done ? look.fill : colors.input,
																backgroundColor: s.done ? look.fill : "transparent",
																alignItems: "center",
																justifyContent: "center",
															}}
														>
															{s.done ? <Check size={15} color="#ffffff" /> : null}
														</View>
														<View style={{ flex: 1 }}>
															<Text variant="body" numberOfLines={2} style={{ fontWeight: next?.id === s.id ? "700" : "400" }}>
																{s.title}
															</Text>
															<Text variant="small" tone="muted">
																{sectionTimeLine(s.minutes)}
															</Text>
														</View>
													</Pressable>
													{selected ? <SectionPanel track={track} s={s} starting={starting === `lesson:${s.id}`} onStart={(k) => start(k, s)} /> : null}
												</View>
											);
										})}
									</View>
								) : null}
							</Card>
						);
					})}
				</View>
			)}

			<Button title="Track options" variant="secondary" onPress={() => setMenu(true)} />

			<Sheet visible={menu} onClose={() => { setMenu(false); setMenuError(null); }} title="Track options">
				<Button title="Rename" variant="secondary" full onPress={() => { setMenu(false); setRename(track.title); }} />
				<Button title={track.archived ? "Bring back" : "Archive"} variant="secondary" full loading={patch.isPending} onPress={() => changeTrack({ archived: !track.archived })} />
				<Button title="Delete this track" variant="destructive" full onPress={() => { setMenu(false); setConfirmDelete(true); }} />
				{track.origin === "designed" || track.origin === "imported" ? <Text variant="small" tone="muted">{SHARING_NOTE}</Text> : null}
				{menuError ? <Text variant="small" tone="destructive">{menuError}</Text> : null}
			</Sheet>
			<ConfirmSheet visible={rename !== null} title="Rename track" confirmLabel="Save" busy={patch.isPending} error={menuError} disabled={!rename?.trim()} onClose={() => setRename(null)} onConfirm={() => changeTrack({ title: (rename ?? "").trim() })}>
				<Input value={rename ?? ""} onChangeText={setRename} label="Name" maxLength={200} />
			</ConfirmSheet>
			<ConfirmSheet
				visible={confirmDelete}
				title="Delete this track?"
				body="Your progress and takeaways in this track will be removed. This cannot be undone."
				confirmLabel="Delete track"
				destructive
				busy={remove.isPending}
				error={menuError}
				onClose={() => setConfirmDelete(false)}
				onConfirm={deleteIt}
			/>
		</>
	);
}

export default function TrackScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const query = useEndpoint("track", { params: { id: String(id) } });
	return (
		<Screen back title="Track">
			{query.isError && (query.error as { status?: number })?.status === 404 ? (
				<EmptyState title="This track is not here" body="It may have been deleted." />
			) : (
				<QueryGate query={query}>{(track) => <TrackBody key={track.id} track={track} />}</QueryGate>
			)}
		</Screen>
	);
}
