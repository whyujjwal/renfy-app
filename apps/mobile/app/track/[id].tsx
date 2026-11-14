import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight, ExternalLink } from "lucide-react-native";
import { ApiError } from "@renfy/client";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { sectionLabel, type CourseMaterial, type CourseSectionView, type CourseView } from "@renfy/core/course";
import { BudgetNotice, Button, Card, EmptyState, Input, ProgressBar, Screen, Sheet, Text, TrackCover } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { ConfirmSheet, SectionTitle } from "@/components/settings/parts";
import {
	SHARING_NOTE,
	TRACK_SEGMENTS,
	chapterLine,
	defaultOpenChapter,
	isPracticeTrack,
	learnLabel,
	materialGroups,
	materialMeta,
	nextHeading,
	outcomeLines,
	practiceChatId,
	practiceLabel,
	resumeChatId,
	sectionActions,
	sectionTimeLine,
	trackProgressLine,
	webLink,
	type TrackSegment,
} from "@/components/tracks/logic";
import { useTheme } from "@/lib/theme";

const REFRESH: ("tracks" | "track")[] = ["tracks", "track"];
type Purpose = "lesson" | "workout";
/** A start that failed, kept with the section it was for so it shows next to the button that was tapped. */
type Failure = { sectionId: string; notice: Notice | null; error: string | null };

/** Overview, Curriculum and Library across the top, like the web's track workspace. */
function Segments({ value, onChange }: { value: TrackSegment; onChange: (v: TrackSegment) => void }) {
	const { colors, radii } = useTheme();
	return (
		<View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: radii[3], backgroundColor: colors.secondary }}>
			{TRACK_SEGMENTS.map((s) => {
				const on = s.value === value;
				return (
					<Pressable
						key={s.value}
						accessibilityRole="tab"
						accessibilityState={{ selected: on }}
						onPress={() => onChange(s.value)}
						style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radii[2], backgroundColor: on ? colors.card : "transparent", borderWidth: on ? 1 : 0, borderColor: colors.border }}
					>
						<Text variant="small" style={{ fontWeight: "600", color: on ? colors.foreground : colors.mutedForeground }}>
							{s.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

/** The ways into a section: Learn (a teaching session) and Practice (a practice session), each carrying on the latest one. */
function SectionButtons({ s, busy, onStart, big }: { s: CourseSectionView; busy: string | null; onStart: (purpose: Purpose, s: CourseSectionView) => void; big?: boolean }) {
	const practice = practiceLabel(s);
	const name = sectionLabel(s);
	return (
		<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
			<Button
				title={busy === `lesson:${s.id}` ? "Starting" : learnLabel(s)}
				size={big ? "lg" : "sm"}
				variant={big ? "default" : "secondary"}
				accessibilityLabel={`${learnLabel(s)}: ${name}`}
				loading={busy === `lesson:${s.id}`}
				disabled={busy !== null}
				onPress={() => onStart("lesson", s)}
			/>
			{practice ? (
				<Button
					title={busy === `workout:${s.id}` ? "Starting" : practice}
					size={big ? "lg" : "sm"}
					variant={big ? "secondary" : "ghost"}
					accessibilityLabel={`${practice}: ${name}`}
					loading={busy === `workout:${s.id}`}
					disabled={busy !== null}
					onPress={() => onStart("workout", s)}
				/>
			) : null}
		</View>
	);
}

function StartProblem({ failure, sectionId }: { failure: Failure | null; sectionId: string }) {
	if (!failure || failure.sectionId !== sectionId) return null;
	if (failure.notice) return <BudgetNotice notice={failure.notice} />;
	if (!failure.error) return null;
	return (
		<Text variant="small" tone="destructive" accessibilityRole="alert">
			{failure.error}
		</Text>
	);
}

// ------------------------------------------------------------------ Overview

function Overview({ track, busy, failure, onStart, onCurriculum, onOptions }: { track: CourseView; busy: string | null; failure: Failure | null; onStart: (purpose: Purpose, s: CourseSectionView) => void; onCurriculum: () => void; onOptions: () => void }) {
	const { colors, radii } = useTheme();
	const practice = isPracticeTrack(track);
	const next = track.next;
	const { outcome, about } = outcomeLines(track);
	return (
		<>
			<View style={{ height: 160, borderRadius: radii[4], borderWidth: 1, borderColor: colors.border, overflow: "hidden" }}>
				<TrackCover id={track.id} variant="shelf" />
			</View>
			<View style={{ gap: 8 }}>
				{track.archived ? (
					<Text variant="small" tone="muted">
						Archived
					</Text>
				) : null}
				<Text variant="title" accessibilityRole="header">
					{track.title}
				</Text>
				<ProgressBar value={track.total ? track.done / track.total : 0} color={colors.primary} />
				<Text variant="muted">{trackProgressLine(track)}</Text>
			</View>

			{!track.available ? (
				<EmptyState title="This track could not be read" body={track.error ?? "Try again in a moment."} />
			) : next ? (
				<Card style={{ gap: 10 }}>
					<Text variant="small" tone="muted" style={{ fontWeight: "600" }}>
						{nextHeading(track)}
					</Text>
					<Text variant="heading">{sectionLabel(next)}</Text>
					{next.minutes ? <Text variant="muted">{sectionTimeLine(next.minutes)}</Text> : null}
					{next.objectives?.length ? (
						<View style={{ gap: 4 }}>
							{next.objectives.map((o, i) => (
								<Text key={i} variant="body">
									{`• ${o}`}
								</Text>
							))}
						</View>
					) : null}
					<SectionButtons s={next} busy={busy} onStart={onStart} big />
					<StartProblem failure={failure} sectionId={next.id} />
				</Card>
			) : (
				<Text variant="heading">{track.total === 0 ? "This track has nothing in it yet." : practice ? "You have solved every problem." : "You have finished the track."}</Text>
			)}
			{track.total > 0 ? <Button title={`See every ${practice ? "problem" : "section"} in the curriculum`} variant="link" onPress={onCurriculum} /> : null}

			{outcome ? (
				<View style={{ gap: 6 }}>
					<SectionTitle>What you'll be able to do</SectionTitle>
					<Text variant="muted">{outcome}</Text>
					{about ? <Text variant="muted">{about}</Text> : null}
				</View>
			) : null}
			{track.prerequisites ? (
				<View style={{ gap: 6 }}>
					<SectionTitle>Before you start</SectionTitle>
					<Text variant="muted">{track.prerequisites}</Text>
				</View>
			) : null}

			<Button title="Track options" variant="secondary" onPress={onOptions} />
		</>
	);
}

// ------------------------------------------------------------------ Curriculum

function SectionDetails({ track, s }: { track: CourseView; s: CourseSectionView }) {
	const [takeaway, setTakeaway] = useState(s.takeaway ?? "");
	const [error, setError] = useState<string | null>(null);
	const update = useMutation(useMutate("updateSection", { invalidates: REFRESH }));
	const link = webLink(s.url);
	useEffect(() => setTakeaway(s.takeaway ?? ""), [s.takeaway]);

	async function save() {
		setError(null);
		try {
			await update.mutateAsync({ params: { id: track.id, key: s.id }, body: { takeaway: takeaway.trim() } });
		} catch {
			setError("That did not save. Try again.");
		}
	}

	return (
		<View style={{ gap: 10, paddingBottom: 12, paddingLeft: 44 }}>
			{s.objectives?.length ? (
				<View style={{ gap: 4 }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						You will be able to
					</Text>
					{s.objectives.map((o, i) => (
						<Text key={i} variant="muted">
							{o}
						</Text>
					))}
				</View>
			) : null}
			{s.where ? <Text variant="muted">{s.where}</Text> : null}
			{link ? <Button title={s.kind === "problem" ? "Open the problem" : "Open the material"} variant="link" accessibilityRole="link" onPress={() => void Linking.openURL(link)} /> : null}
			{s.done ? (
				<View style={{ gap: 8 }}>
					<Input label="Takeaway" value={takeaway} onChangeText={setTakeaway} placeholder="One line you want to remember" maxLength={500} multiline />
					<Button title="Save takeaway" size="sm" variant="secondary" disabled={takeaway.trim() === (s.takeaway ?? "").trim()} loading={update.isPending} onPress={save} />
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

function SectionRow({ track, s, isNext, busy, failure, onStart }: { track: CourseView; s: CourseSectionView; isNext: boolean; busy: string | null; failure: Failure | null; onStart: (purpose: Purpose, s: CourseSectionView) => void }) {
	const { colors } = useTheme();
	const [open, setOpen] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const update = useMutation(useMutate("updateSection", { invalidates: REFRESH }));
	const actions = sectionActions(s);
	const name = sectionLabel(s);

	async function toggle() {
		setError(null);
		try {
			await update.mutateAsync({ params: { id: track.id, key: s.id }, body: { done: !s.done } });
		} catch {
			setError("That did not save. Try again.");
		}
	}

	return (
		<View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 6 }} accessibilityState={isNext ? { selected: true } : undefined}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
				<Pressable
					accessibilityRole="checkbox"
					accessibilityState={{ checked: s.done, disabled: update.isPending }}
					accessibilityLabel={`${name}: ${s.done ? actions.untick : actions.tick}`}
					disabled={update.isPending}
					onPress={() => void toggle()}
					style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: update.isPending ? 0.5 : 1 }}
				>
					<View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: s.done ? colors.brand : colors.input, backgroundColor: s.done ? colors.brand : "transparent", alignItems: "center", justifyContent: "center" }}>
						{s.done ? <Check size={14} color={colors.primaryForeground} strokeWidth={3} /> : null}
					</View>
				</Pressable>
				<Pressable
					accessibilityRole="button"
					accessibilityState={{ expanded: open }}
					accessibilityLabel={`${name}${isNext ? ", the current section" : ""}. ${sectionTimeLine(s.minutes)}`}
					onPress={() => setOpen((o) => !o)}
					style={{ flex: 1, minHeight: 44, justifyContent: "center", paddingVertical: 4 }}
				>
					<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
						{isNext ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.now }} /> : null}
						<Text variant="body" numberOfLines={2} style={{ flex: 1, fontWeight: isNext ? "700" : "500", color: s.done ? colors.mutedForeground : colors.foreground }}>
							{s.isIntro ? `Introduction: ${s.title}` : s.chapter === 0 ? s.title : `${s.id} ${s.title}`}
						</Text>
					</View>
					{s.minutes ? (
						<Text variant="small" tone="muted">
							{sectionTimeLine(s.minutes)}
						</Text>
					) : null}
				</Pressable>
			</View>
			<View style={{ paddingLeft: 44, paddingBottom: 4, gap: 8 }}>
				<SectionButtons s={s} busy={busy} onStart={onStart} />
				<StartProblem failure={failure} sectionId={s.id} />
			</View>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert" style={{ paddingLeft: 44 }}>
					{error}
				</Text>
			) : null}
			{open ? <SectionDetails track={track} s={s} /> : null}
		</View>
	);
}

function Curriculum({ track, busy, failure, onStart }: { track: CourseView; busy: string | null; failure: Failure | null; onStart: (purpose: Purpose, s: CourseSectionView) => void }) {
	const { colors } = useTheme();
	const [openChapter, setOpenChapter] = useState<number | null>(() => defaultOpenChapter(track));
	return (
		<>
			<View style={{ gap: 6 }}>
				<Text variant="title" accessibilityRole="header">
					Curriculum
				</Text>
				<Text variant="muted">{trackProgressLine(track)}</Text>
			</View>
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
										{c.chapter === 0 ? c.title : `${c.chapter}. ${c.title}`}
									</Text>
									<Text variant="small" tone="muted">
										{chapterLine(c)}
									</Text>
								</Pressable>
								{open ? (
									<View style={{ paddingHorizontal: 8, paddingBottom: 4 }}>
										{c.sections.map((s) => (
											<SectionRow key={s.id} track={track} s={s} isNext={track.next?.id === s.id} busy={busy} failure={failure} onStart={onStart} />
										))}
									</View>
								) : null}
							</Card>
						);
					})}
				</View>
			)}
		</>
	);
}

// ------------------------------------------------------------------ Library

function MaterialRow({ m, last }: { m: CourseMaterial; last: boolean }) {
	const { colors } = useTheme();
	const link = webLink(m.url);
	const body = (
		<View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", minHeight: 56, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
			<View style={{ flex: 1, gap: 2 }}>
				<Text variant="body" style={{ fontWeight: "600" }}>
					{m.title}
				</Text>
				<Text variant="small" tone="muted">
					{materialMeta(m)}
				</Text>
				{m.why ? <Text variant="muted">{m.why}</Text> : null}
			</View>
			{link ? <ExternalLink size={18} color={colors.mutedForeground} style={{ marginTop: 2 }} /> : null}
		</View>
	);
	if (!link) return body;
	return (
		<Pressable accessibilityRole="link" accessibilityLabel={`${m.title}, opens in your browser`} onPress={() => void Linking.openURL(link)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
			{body}
		</Pressable>
	);
}

function Library({ track }: { track: CourseView }) {
	const groups = materialGroups(track.materials);
	return (
		<>
			<View style={{ gap: 6 }}>
				<Text variant="title" accessibilityRole="header">
					Library
				</Text>
				<Text variant="muted">What {track.title} draws on. Lessons point you to these.</Text>
			</View>
			{track.materials.length === 0 ? (
				<Text variant="muted">This track lists no materials yet.</Text>
			) : (
				groups.map((g) => (
					<View key={g.kind} style={{ gap: 6 }}>
						<SectionTitle>{groups.length > 1 ? g.label : "Materials"}</SectionTitle>
						<Card style={{ paddingVertical: 0 }}>
							{g.items.map((m, i) => (
								<MaterialRow key={m.id} m={m} last={i === g.items.length - 1} />
							))}
						</Card>
					</View>
				))
			)}
		</>
	);
}

// ------------------------------------------------------------------ the screen

function TrackBody({ track }: { track: CourseView }) {
	const router = useRouter();
	const [segment, setSegment] = useState<TrackSegment>("overview");
	const [failure, setFailure] = useState<Failure | null>(null);
	const [starting, setStarting] = useState<string | null>(null);
	const [menu, setMenu] = useState(false);
	const [rename, setRename] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [menuError, setMenuError] = useState<string | null>(null);
	const startChat = useMutation(useMutate("startChat", { invalidates: ["chats"] }));
	const patch = useMutation(useMutate("patchTrack", { invalidates: REFRESH }));
	const remove = useMutation(useMutate("deleteTrack", { invalidates: ["tracks", "chats"] }));

	async function start(purpose: Purpose, s: CourseSectionView) {
		setFailure(null);
		const resume = purpose === "lesson" ? resumeChatId(s) : practiceChatId(s);
		if (resume) {
			router.push(`/chat/${resume}`);
			return;
		}
		setStarting(`${purpose}:${s.id}`);
		try {
			const res = await startChat.mutateAsync({ body: { purpose, trackId: track.id, sectionKey: s.id } });
			router.push(`/chat/${res.chatId}`);
		} catch (e) {
			const notice = e instanceof ApiError && e.notice ? e.notice : null;
			setFailure({ sectionId: s.id, notice, error: notice ? null : "The session could not start. Try again." });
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
			router.dismissTo("/");
		} catch {
			setMenuError("The track could not be deleted. Try again.");
		}
	}

	return (
		<>
			<Segments value={segment} onChange={setSegment} />
			{segment === "overview" ? (
				<Overview track={track} busy={starting} failure={failure} onStart={(p, s) => void start(p, s)} onCurriculum={() => setSegment("curriculum")} onOptions={() => setMenu(true)} />
			) : segment === "curriculum" ? (
				<Curriculum track={track} busy={starting} failure={failure} onStart={(p, s) => void start(p, s)} />
			) : (
				<Library track={track} />
			)}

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
				body="Its plan, your ticks and your takeaways in it will be removed. This cannot be undone."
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
