import { useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react-native";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { FlashcardView } from "@renfy/core/contract";
import { BACK_MAX, FRONT_MAX } from "@renfy/core/flashcards";
import { localDay } from "@renfy/core/study";
import { BudgetNotice, Button, Card, EmptyState, Equipment, Input, Screen, Sheet, Stage, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { problemOf, type Problem } from "@/components/common/problem";
import { useTheme } from "@/lib/theme";
import { CARDS_EMPTY, CARDS_INTRO, addLabel, cardDraftError, cardRows, kept, makeReady, noProposalsLine, reviewLabel, sessionChoices, toggleSkipped, DELETE_BODY, type CardRow } from "./logic";

type Panel = "none" | "write" | "make";
type Proposal = { front: string; back: string };

function ProblemLine({ problem }: { problem: Problem | null }) {
	if (!problem) return null;
	if (problem.notice) return <BudgetNotice notice={problem.notice} />;
	return (
		<Text variant="small" tone="destructive" accessibilityRole="alert">
			{problem.message}
		</Text>
	);
}

/** One form for writing a card and for changing one. */
function CardForm({ initial, submit, busyTitle, busy, problem, onSubmit, onCancel }: { initial?: Proposal; submit: string; busyTitle: string; busy: boolean; problem: Problem | null; onSubmit: (c: Proposal) => void; onCancel: () => void }) {
	const [front, setFront] = useState(initial?.front ?? "");
	const [back, setBack] = useState(initial?.back ?? "");
	const [tried, setTried] = useState(false);
	const error = tried ? cardDraftError(front, back) : null;
	return (
		<View style={{ gap: 12 }}>
			<Input label="Question" placeholder="Ask for one thing, so you have to say the answer yourself." value={front} maxLength={FRONT_MAX} multiline onChangeText={setFront} error={error && !front.trim() ? error : undefined} />
			<Input label="Answer" value={back} maxLength={BACK_MAX} multiline onChangeText={setBack} error={error && front.trim() ? error : undefined} />
			<ProblemLine problem={problem} />
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button
					title={busy ? busyTitle : submit}
					loading={busy}
					onPress={() => {
						setTried(true);
						if (cardDraftError(front, back) === null) onSubmit({ front: front.trim(), back: back.trim() });
					}}
				/>
				<Button title="Cancel" variant="secondary" disabled={busy} onPress={onCancel} />
			</View>
		</View>
	);
}

/** Pick one of the learner's sessions, see the proposed cards, keep the ones they want. */
function MakeCards({ onAdded, onClose, flash }: { onAdded: () => Promise<void>; onClose: () => void; flash: (line: string) => void }) {
	const api = useApi();
	const { colors } = useTheme();
	const sessions = useEndpoint("chats", { query: { limit: 50 } });
	const [chatId, setChatId] = useState("");
	const [busy, setBusy] = useState<"making" | "adding" | null>(null);
	const [problem, setProblem] = useState<Problem | null>(null);
	const [proposals, setProposals] = useState<Proposal[] | null>(null);
	const [skipped, setSkipped] = useState<Set<number>>(new Set());
	const choices = sessions.data ? sessionChoices(sessions.data) : [];
	const chosen = proposals ? kept(proposals, skipped) : [];

	async function make() {
		setBusy("making");
		setProblem(null);
		setProposals(null);
		setSkipped(new Set());
		try {
			const made = await api.call("generateFlashcards", { body: { chatId } });
			setProposals(made.cards);
		} catch (e) {
			setProblem(problemOf(e, "Cards could not be made. Check your connection and try again."));
		} finally {
			setBusy(null);
		}
	}

	async function add() {
		setBusy("adding");
		setProblem(null);
		try {
			const title = choices.find((c) => c.id === chatId)?.title ?? "";
			await api.call("addFlashcards", { body: { cards: chosen, source: title.slice(0, 80) || undefined } });
			await onAdded();
			flash(chosen.length === 1 ? "1 card added" : `${chosen.length} cards added`);
			onClose();
		} catch (e) {
			setProblem(problemOf(e, "The cards could not be added. Try again."));
			setBusy(null);
		}
	}

	return (
		<Card style={{ gap: 12 }}>
			<Text variant="heading" accessibilityRole="header">
				Make cards from a lesson
			</Text>
			{sessions.isPending ? (
				<Text variant="muted">Loading your sessions</Text>
			) : sessions.isError ? (
				<View style={{ gap: 8 }}>
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						Your sessions did not load. Check your connection and try again.
					</Text>
					<Button title="Try again" size="sm" variant="secondary" onPress={() => void sessions.refetch()} />
				</View>
			) : choices.length === 0 ? (
				<Text variant="muted">You have no sessions yet. Finish a lesson first, then make cards from it.</Text>
			) : (
				<View accessibilityRole="radiogroup">
					<Text variant="small" style={{ fontWeight: "600", marginBottom: 4 }}>
						A session you had
					</Text>
					{choices.map((c, i) => (
						<Pressable
							key={c.id}
							accessibilityRole="radio"
							accessibilityState={{ selected: chatId === c.id }}
							onPress={() => (setChatId(c.id), setProposals(null), setProblem(null))}
							style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, borderBottomWidth: i === choices.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
						>
							<Text variant="body" style={{ flex: 1, fontWeight: chatId === c.id ? "600" : "400" }} numberOfLines={2}>
								{c.title}
							</Text>
							{chatId === c.id ? <Check size={18} color={colors.primary} /> : null}
						</Pressable>
					))}
				</View>
			)}
			{proposals === null ? <ProblemLine problem={problem} /> : null}
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title={busy === "making" ? "Making cards" : "Make cards"} loading={busy === "making"} disabled={!makeReady(chatId) || busy !== null} onPress={() => void make()} />
				<Button title="Cancel" variant="secondary" disabled={busy !== null} onPress={onClose} />
			</View>

			{proposals ? (
				proposals.length === 0 ? (
					<Text variant="muted" accessibilityRole="alert">
						{noProposalsLine}
					</Text>
				) : (
					<View style={{ gap: 8 }}>
						<Text variant="small" style={{ fontWeight: "600" }}>
							Choose the cards to keep
						</Text>
						{proposals.map((p, i) => {
							const on = !skipped.has(i);
							return (
								<Pressable
									key={`${i}-${p.front}`}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: on }}
									onPress={() => setSkipped((s) => toggleSkipped(s, i))}
									style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", minHeight: 56, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.brandSoft : colors.card }}
								>
									<View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: on ? colors.primary : colors.input, backgroundColor: on ? colors.primary : "transparent", alignItems: "center", justifyContent: "center", marginTop: 1 }}>
										{on ? <Check size={14} color={colors.primaryForeground} /> : null}
									</View>
									<View style={{ flex: 1 }}>
										<Text variant="body" style={{ fontWeight: "600" }}>
											{p.front}
										</Text>
										<Text variant="muted">{p.back}</Text>
									</View>
								</Pressable>
							);
						})}
						<ProblemLine problem={problem} />
						<Button title={addLabel(chosen.length, busy === "adding")} loading={busy === "adding"} disabled={chosen.length === 0 || busy !== null} onPress={() => void add()} />
					</View>
				)
			) : null}
		</Card>
	);
}

function CardItem({ row, last, onEdit, onDelete }: { row: CardRow; last: boolean; onEdit: () => void; onDelete: () => void }) {
	const { colors } = useTheme();
	return (
		<View style={{ gap: 6, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
			<Text variant="body" style={{ fontWeight: "600" }}>
				{row.front}
			</Text>
			<Text variant="muted">{row.back}</Text>
			<Text variant="small" tone={row.due ? "primary" : "muted"} style={row.due ? { fontWeight: "600" } : undefined} numberOfLines={2}>
				{`${row.source}. ${row.dueLine}.`}
			</Text>
			<View style={{ flexDirection: "row", gap: 8 }}>
				<Button title="Edit" size="sm" variant="secondary" accessibilityLabel={`Edit the card: ${row.front}`} onPress={onEdit} />
				<Button title="Delete" size="sm" variant="ghost" accessibilityLabel={`Delete the card: ${row.front}`} onPress={onDelete} />
			</View>
		</View>
	);
}

function CardsBody({ data }: { data: { cards: FlashcardView[]; dueCount: number } }) {
	const router = useRouter();
	const api = useApi();
	const qc = useQueryClient();
	const [panel, setPanel] = useState<Panel>("none");
	const [editing, setEditing] = useState<FlashcardView | null>(null);
	const [deleting, setDeleting] = useState<FlashcardView | null>(null);
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<Problem | null>(null);
	const [flash, setFlash] = useState<string | null>(null);
	const rows = cardRows(data.cards, localDay(new Date()));
	const review = reviewLabel(data.dueCount);

	const refresh = async () => {
		await qc.invalidateQueries({ queryKey: ["flashcards"] });
		void qc.invalidateQueries({ queryKey: ["today"] });
		void qc.invalidateQueries({ queryKey: ["recall"] });
	};

	async function run(fn: () => Promise<void>, done: string, fail: string) {
		setBusy(true);
		setProblem(null);
		try {
			await fn();
			await refresh();
			setFlash(done);
			return true;
		} catch (e) {
			setProblem(problemOf(e, fail));
			return false;
		} finally {
			setBusy(false);
		}
	}

	const open = (p: Panel) => {
		setProblem(null);
		setFlash(null);
		setPanel(panel === p ? "none" : p);
	};

	return (
		<>
			<Stage
				title="Cards"
				body={CARDS_INTRO}
				equipment={<Equipment kind="cards" size={72} />}
				action={
					<View style={{ gap: 8 }}>
						{review ? <Button title={review} onPress={() => router.push("/recall")} /> : null}
						<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
							<Button title="Write a card" variant={review ? "secondary" : "default"} onPress={() => open("write")} />
							<Button title="Make cards from a lesson" variant="secondary" onPress={() => open("make")} />
						</View>
					</View>
				}
			/>
			{flash ? (
				<Text variant="small" tone="success" accessibilityRole="alert">
					{flash}
				</Text>
			) : null}

			{panel === "write" ? (
				<Card style={{ gap: 12 }}>
					<Text variant="heading" accessibilityRole="header">
						Write a card
					</Text>
					<CardForm
						submit="Add card"
						busyTitle="Adding"
						busy={busy}
						problem={problem}
						onCancel={() => setPanel("none")}
						onSubmit={async (c) => {
							if (await run(() => api.call("addFlashcard", { body: c }).then(() => undefined), "Card added", "The card could not be added. Try again.")) setPanel("none");
						}}
					/>
				</Card>
			) : null}
			{panel === "make" ? <MakeCards onAdded={refresh} flash={setFlash} onClose={() => setPanel("none")} /> : null}

			{rows.length === 0 ? (
				<EmptyState picture="cards" title="No cards yet" body={CARDS_EMPTY} action={panel === "none" ? "Write your first card" : undefined} onAction={() => open("write")} />
			) : (
				<Card accessibilityLabel="Your cards">
					{rows.map((r, i) => (
						<CardItem
							key={r.id}
							row={r}
							last={i === rows.length - 1}
							onEdit={() => (setProblem(null), setFlash(null), setEditing(data.cards.find((c) => c.id === r.id) ?? null))}
							onDelete={() => (setProblem(null), setFlash(null), setDeleting(data.cards.find((c) => c.id === r.id) ?? null))}
						/>
					))}
				</Card>
			)}

			<Sheet visible={editing !== null} onClose={() => setEditing(null)} title="Edit this card">
				{editing ? (
					<CardForm
						key={editing.id}
						initial={editing}
						submit="Save changes"
						busyTitle="Saving"
						busy={busy}
						problem={problem}
						onCancel={() => setEditing(null)}
						onSubmit={async (c) => {
							const id = editing.id;
							if (await run(() => api.call("editFlashcard", { params: { id }, body: c }).then(() => undefined), "Card saved", "The card could not be saved. Try again.")) setEditing(null);
						}}
					/>
				) : null}
			</Sheet>
			<Sheet visible={deleting !== null} onClose={() => setDeleting(null)} title="Delete this card?">
				<Text variant="muted">{DELETE_BODY}</Text>
				<ProblemLine problem={problem} />
				<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
					<Button
						title={busy ? "Deleting" : "Delete card"}
						variant="destructive"
						loading={busy}
						onPress={async () => {
							const id = deleting!.id;
							if (await run(() => api.call("deleteFlashcard", { params: { id } }).then(() => undefined), "Card deleted", "The card could not be deleted. Try again.")) setDeleting(null);
						}}
					/>
					<Button title="Keep it" variant="secondary" disabled={busy} onPress={() => setDeleting(null)} />
				</View>
			</Sheet>
		</>
	);
}

export function CardsScreen() {
	const query = useEndpoint("flashcards", {}, { staleTime: 0 });
	return (
		<Screen back title="Cards">
			<QueryGate query={query}>{(data) => <CardsBody data={data} />}</QueryGate>
		</Screen>
	);
}
