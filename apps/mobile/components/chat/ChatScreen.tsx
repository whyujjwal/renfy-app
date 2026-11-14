import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, Dumbbell, MessageCircleQuestion } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "@renfy/client";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { TranscriptItem, TurnInput } from "@renfy/core/contract";
import { BudgetNotice, Button, Card, Text } from "@/components/ui";
import { tick } from "@/components/common/haptics";
import { COLUMN } from "@/components/common/layout";
import { useTheme } from "@/lib/theme";
import { Composer, ProblemDock, QuestionDock, WorkingDock } from "./Docks";
import { FinishReviewSheet, FinishSectionSheet } from "./Finish";
import { renderItem } from "./Items";
import { SideQuestions } from "./SideQuestions";
import { applyEvent, canAskNext, fromView, pendingItem, visibleItems, withAnswer, withLearnerText, type LiveChat } from "./transcript";
import { finishLabel } from "./words";

const NONE: LiveChat = { items: [], pending: null, running: false, status: null, error: null };

export function ChatScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const chatId = String(id);
	const api = useApi();
	const qc = useQueryClient();
	const router = useRouter();
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();

	const streaming = useRef(false);
	const aborter = useRef<AbortController | null>(null);
	const started = useRef(false);
	const [live, setLive] = useState<LiveChat>(NONE);
	const [loaded, setLoaded] = useState(false);
	const [keyboard, setKeyboard] = useState(false);
	const [finishOpen, setFinishOpen] = useState<"section" | "review" | null>(null);
	const [finishBusy, setFinishBusy] = useState(false);
	const [finishError, setFinishError] = useState<string | null>(null);
	const [sideOpen, setSideOpen] = useState(false);

	const chat = useEndpoint("chat", { params: { id: chatId } }, { refetchInterval: (q) => (q.state.data?.running && !streaming.current ? 2000 : false), staleTime: 0 });
	const view = chat.data;

	// The saved chat is the truth whenever this phone is not in the middle of a stream.
	useEffect(() => {
		if (!view || streaming.current) return;
		setLive((prev) => ({ ...fromView(view), error: prev.error }));
		setLoaded(true);
	}, [view]);

	useEffect(() => {
		const sub = AppState.addEventListener("change", (s) => {
			if (s === "active" && !streaming.current) void chat.refetch();
		});
		return () => sub.remove();
	}, [chat]);

	useEffect(() => {
		const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
		const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
		return () => {
			show.remove();
			hide.remove();
		};
	}, []);

	useEffect(() => () => aborter.current?.abort(), []);

	const send = useCallback(
		async (input: TurnInput, apply: (s: LiveChat) => LiveChat) => {
			if (streaming.current) return;
			streaming.current = true;
			setLive((prev) => apply(prev));
			const ac = new AbortController();
			aborter.current = ac;
			try {
				await api.streamTurn(chatId, input, (ev) => setLive((prev) => applyEvent(prev, ev)), ac.signal);
			} catch {
				if (!ac.signal.aborted) {
					// The connection dropped. The tutor finishes on the server; look at what was saved.
					const fresh = await chat.refetch();
					if (!fresh.data?.running) setLive((prev) => ({ ...prev, running: false, status: null, error: { message: "That did not go through. Check your connection and try again." } }));
				}
			} finally {
				streaming.current = false;
				if (!ac.signal.aborted) {
					await qc.invalidateQueries({ queryKey: ["chat"] });
					await qc.invalidateQueries({ queryKey: ["today"] });
				}
			}
		},
		[api, chat, chatId, qc],
	);

	// A brand-new chat has nothing in it: the first turn is the tutor's opening.
	useEffect(() => {
		if (!view || started.current) return;
		if (view.items.length === 0 && !view.running) {
			started.current = true;
			void send({ type: "start" }, (s) => ({ ...s, running: true, status: "thinking", error: null }));
		}
	}, [view, send]);

	const sendText = (text: string) => void send({ type: "text", text }, (s) => withLearnerText(s, `local-${Date.now()}`, text, new Date().toISOString()));
	const sendThinking = (text: string) => void send({ type: "thinking", text }, (s) => withLearnerText(s, `local-${Date.now()}`, text, new Date().toISOString(), "thinking"));
	const sendAnswer = (item: Extract<TranscriptItem, { type: "question" }>, answer: string | string[], extra: { confidence?: 1 | 2 | 3; dontKnow?: boolean }) =>
		void send({ type: "answer", toolUseId: item.id, answer, ...extra }, (s) => withAnswer(s, item.id, answer, extra));
	const sendNext = () => void send({ type: "next" }, (s) => ({ ...s, running: true, status: "thinking", error: null }));

	// Follow the end of the transcript unless the learner has scrolled up to read.
	const list = useRef<FlatList<TranscriptItem>>(null);
	const atEnd = useRef(true);
	const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
		atEnd.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 120;
	};
	const follow = () => {
		if (atEnd.current) list.current?.scrollToEnd({ animated: true });
	};

	const items = useMemo(() => visibleItems(live), [live]);
	const open = pendingItem(live);
	const working = live.running;
	const stillAnswering = working && !streaming.current;

	const section = view?.section ?? null;
	const purpose = view?.purpose ?? "free";
	const problem = section?.kind === "problem";
	const finish = finishLabel(purpose, problem);
	const showFinish = finish !== null && !working && (purpose !== "lesson" || (section ? !section.done : false));

	/** Back to the track this session belongs to (the one in the history if it is there), else back. */
	const toTrack = () => {
		setFinishOpen(null);
		if (section) router.dismissTo({ pathname: "/track/[id]", params: { id: section.trackId } });
		else if (router.canGoBack()) router.back();
		else router.replace("/");
	};

	const finishSection = async (takeaway: string) => {
		if (!section) return;
		setFinishBusy(true);
		setFinishError(null);
		try {
			await api.call("updateSection", { params: { id: section.trackId, key: section.key }, body: { done: true, ...(takeaway ? { takeaway } : {}) } });
			tick();
			await Promise.all(["tracks", "track", "chat", "chats"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
			// Finishing stays in the session; the bar then offers the way back to the track.
			setFinishOpen(null);
		} catch (err) {
			setFinishError(err instanceof ApiError ? err.message : "That was not saved. Check your connection and try again.");
		} finally {
			setFinishBusy(false);
		}
	};

	const onFinishPress = () => {
		if (purpose === "review") setFinishOpen("review");
		else if (purpose === "lesson") setFinishOpen("section");
		else toTrack();
	};

	const frame = { flex: 1, backgroundColor: colors.background } as const;
	if (chat.isError && !view) {
		const gone = chat.error instanceof ApiError && chat.error.status === 404;
		return (
			<View style={[frame, { alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }]}>
				<Text variant="heading">{gone ? "This lesson is not here" : "The lesson did not load"}</Text>
				<Text variant="muted" style={{ textAlign: "center" }}>
					{gone ? "It may have been deleted. Your tracks have the next one." : "Check your connection and try again."}
				</Text>
				<Button title={gone ? "Back to tracks" : "Try again"} onPress={() => (gone ? router.replace("/") : void chat.refetch())} />
			</View>
		);
	}
	if (!view || !loaded) {
		return (
			<View style={[frame, { alignItems: "center", justifyContent: "center" }]}>
				<ActivityIndicator color={colors.primary} />
			</View>
		);
	}

	const barTitle = section ? section.title : view.title;
	const barSub = section?.trackTitle ?? "";
	const bottomPad = keyboard ? 8 : insets.bottom + 8;
	const dock = open && open.type === "question" ? (
		working ? null : <QuestionDock key={open.id} item={open} onAnswer={(a, x) => sendAnswer(open, a, x)} />
	) : null;

	return (
		<KeyboardAvoidingView style={frame} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<View style={{ paddingTop: insets.top + 4, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background }}>
			<View style={[COLUMN, { paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 4, minHeight: 56 }]}>
				<Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
					<ChevronLeft size={24} color={colors.foreground} />
				</Pressable>
				{purpose === "workout" ? <Dumbbell size={18} color={colors.mutedForeground} /> : <BookOpen size={18} color={colors.mutedForeground} />}
				<View style={{ flex: 1, paddingHorizontal: 6 }}>
					<Text variant="small" style={{ fontWeight: "700" }} numberOfLines={1}>
						{barTitle}
					</Text>
					{barSub ? (
						<Text variant="small" tone="muted" numberOfLines={1}>
							{barSub}
						</Text>
					) : null}
				</View>
				<Pressable accessibilityRole="button" accessibilityLabel="Ask a side question" onPress={() => setSideOpen(true)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
					<MessageCircleQuestion size={22} color={colors.mutedForeground} />
				</Pressable>
				{showFinish ? (
					<Button title={purpose === "review" && view.review?.verdict ? "See result" : finish!} size="sm" variant="secondary" onPress={onFinishPress} />
				) : purpose === "lesson" && section?.done ? (
					<Button title="Back to track" size="sm" variant="secondary" accessibilityLabel={`${problem ? "Solved" : "Finished"}. Back to ${section.trackTitle}`} onPress={toTrack} />
				) : null}
			</View>
			</View>

			<FlatList
				ref={list}
				style={{ flex: 1 }}
				data={items}
				keyExtractor={(it) => it.id}
				renderItem={({ item }) => <View style={{ paddingHorizontal: 16 }}>{renderItem(item)}</View>}
				ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
				contentContainerStyle={[COLUMN, { paddingTop: 16, paddingBottom: 16, flexGrow: 1 }]}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="interactive"
				onScroll={onScroll}
				scrollEventThrottle={64}
				onContentSizeChange={follow}
				ListEmptyComponent={
					working ? undefined : (
						<View style={{ paddingHorizontal: 16 }}>
							<Text variant="muted">Nothing here yet. Say hello to begin.</Text>
						</View>
					)
				}
				ListFooterComponent={
					<View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
						{live.error ? (
							live.error.notice ? (
								<BudgetNotice notice={live.error.notice} />
							) : (
								<Card>
									<Text variant="body" tone="destructive" accessibilityRole="alert">
										{live.error.message}
									</Text>
								</Card>
							)
						) : null}
					</View>
				}
			/>

			<View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background, paddingTop: 10, paddingBottom: bottomPad }}>
			<View style={[COLUMN, { paddingHorizontal: 16, gap: 8 }]}>
				{working ? (
					<WorkingDock status={live.status} stillAnswering={stillAnswering} />
				) : dock ? (
					dock
				) : open && open.type === "problem" ? (
					<ProblemDock onSend={sendThinking} />
				) : canAskNext(live) ? (
					<View style={{ gap: 8 }}>
						<Button title="Next problem" size="lg" full onPress={sendNext} />
						<Composer placeholder="Ask the tutor something" onSend={sendText} />
					</View>
				) : (
					<Composer placeholder={purpose === "workout" ? "Message the tutor" : "Reply to the tutor"} onSend={sendText} />
				)}
			</View>
			</View>

			<SideQuestions chatId={chatId} visible={sideOpen} onClose={() => setSideOpen(false)} />
			<FinishSectionSheet visible={finishOpen === "section"} title={section ? `${section.trackTitle}: ${section.title}` : view.title} problem={problem} busy={finishBusy} error={finishError} onClose={() => setFinishOpen(null)} onFinish={(t) => void finishSection(t)} />
			<FinishReviewSheet visible={finishOpen === "review"} chatId={chatId} saved={view.review} onClose={() => setFinishOpen(null)} onDone={() => setFinishOpen(null)} />
		</KeyboardAvoidingView>
	);
}
