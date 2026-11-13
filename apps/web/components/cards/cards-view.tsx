"use client";

import { useId, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { ApiError } from "@renfy/client";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { ChatSummary, FlashcardList, FlashcardView } from "@renfy/core/contract";
import { BACK_MAX, FRONT_MAX } from "@renfy/core/flashcards";
import { relativeDay } from "@renfy/core/study";
import { BudgetNotice, Button, Card, Chip, Dialog, EmptyState, Equipment, Field, LinkButton, Markdown, PageLoading, Stage, Textarea } from "@/components/ui";

const errorLine = (e: unknown) => (e instanceof ApiError ? e.message : "That did not work. Check your connection and try again.");

/** Write one card, or change one. The same form does both. */
export function CardForm({
	initial,
	submitLabel,
	busyLabel,
	busy,
	error,
	onSubmit,
	onCancel,
}: {
	initial?: { front: string; back: string };
	submitLabel: string;
	busyLabel: string;
	busy: boolean;
	error: string | null;
	onSubmit: (card: { front: string; back: string }) => void;
	onCancel?: () => void;
}) {
	const [front, setFront] = useState(initial?.front ?? "");
	const [back, setBack] = useState(initial?.back ?? "");
	const ready = front.trim() !== "" && back.trim() !== "";
	function submit(e: FormEvent) {
		e.preventDefault();
		if (ready && !busy) onSubmit({ front: front.trim(), back: back.trim() });
	}
	return (
		<form onSubmit={submit} className="space-y-4">
			<Field label="Question" hint="Ask for one thing, so you have to say the answer yourself.">
				{(p) => <Textarea {...p} rows={2} maxLength={FRONT_MAX} value={front} onChange={(e) => setFront(e.target.value)} />}
			</Field>
			<Field label="Answer">{(p) => <Textarea {...p} rows={3} maxLength={BACK_MAX} value={back} onChange={(e) => setBack(e.target.value)} />}</Field>
			{error ? (
				<p role="alert" className="text-base text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-wrap gap-3">
				<Button type="submit" disabled={!ready || busy}>
					{busy ? busyLabel : submitLabel}
				</Button>
				{onCancel ? (
					<Button variant="ghost" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
				) : null}
			</div>
		</form>
	);
}

/** Make cards from a lesson the learner had, or from text they paste. Shows the proposals; nothing is saved until they add them. */
export function MakeCards({
	sessions,
	busy,
	error,
	notice,
	proposals,
	onMake,
	onAdd,
	adding,
}: {
	sessions: ChatSummary[];
	busy: boolean;
	error: string | null;
	notice: Notice | null;
	proposals: Array<{ front: string; back: string }> | null;
	onMake: (source: { chatId: string } | { text: string }) => void;
	onAdd: (cards: Array<{ front: string; back: string }>) => void;
	adding: boolean;
}) {
	const [chatId, setChatId] = useState("");
	const [text, setText] = useState("");
	const [skipped, setSkipped] = useState<Set<number>>(new Set());
	const id = useId();
	const ready = chatId !== "" || text.trim().length >= 40;
	function submit(e: FormEvent) {
		e.preventDefault();
		if (!ready || busy) return;
		setSkipped(new Set());
		onMake(chatId ? { chatId } : { text: text.trim() });
	}
	const chosen = (proposals ?? []).filter((_, i) => !skipped.has(i));
	return (
		<div className="space-y-5">
			<form onSubmit={submit} className="space-y-4">
				{sessions.length > 0 ? (
					<div className="space-y-1.5">
						<label htmlFor={`${id}-s`} className="block text-base font-medium">
							A session you had
						</label>
						<select
							id={`${id}-s`}
							value={chatId}
							onChange={(e) => setChatId(e.target.value)}
							className="h-11 w-full rounded-[10px] border border-input bg-card px-3.5 text-base focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px] md:h-10"
						>
							<option value="">None, I will paste text</option>
							{sessions.map((s) => (
								<option key={s.id} value={s.id}>
									{s.title}
								</option>
							))}
						</select>
					</div>
				) : null}
				{chatId === "" ? (
					<Field label="Text to learn from" hint="Paste a few paragraphs. Notes or a passage work well.">
						{(p) => <Textarea {...p} rows={5} maxLength={12000} value={text} onChange={(e) => setText(e.target.value)} />}
					</Field>
				) : null}
				{notice ? <BudgetNotice notice={notice} /> : null}
				{error ? (
					<p role="alert" className="text-base text-destructive">
						{error}
					</p>
				) : null}
				<Button type="submit" disabled={!ready || busy}>
					{busy ? "Making cards" : "Make cards"}
				</Button>
			</form>

			{proposals ? (
				proposals.length === 0 ? (
					<p role="status" className="text-base text-muted-foreground">
						No new cards came out of that. Try a longer passage, or write a card yourself.
					</p>
				) : (
					<div className="space-y-3" aria-label="Proposed cards">
						<p className="text-base font-medium">Choose the cards to keep</p>
						<ul className="space-y-2">
							{proposals.map((c, i) => (
								<li key={`${i}-${c.front}`}>
									<label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] border border-input bg-card px-3.5 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-brand-soft">
										<input
											type="checkbox"
											checked={!skipped.has(i)}
											onChange={() =>
												setSkipped((cur) => {
													const next = new Set(cur);
													if (next.has(i)) next.delete(i);
													else next.add(i);
													return next;
												})
											}
											className="mt-1 size-4 accent-[var(--rf-primary)]"
										/>
										<span className="min-w-0 text-base">
											<span className="block font-medium">{c.front}</span>
											<span className="block text-muted-foreground">{c.back}</span>
										</span>
									</label>
								</li>
							))}
						</ul>
						<Button onClick={() => onAdd(chosen)} disabled={chosen.length === 0 || adding}>
							{adding ? "Adding" : chosen.length === 1 ? "Add 1 card" : `Add ${chosen.length} cards`}
						</Button>
					</div>
				)
			) : null}
		</div>
	);
}

function CardRow({ card, today, urgent, onEdit, onDelete }: { card: FlashcardView; today: string; urgent: boolean; onEdit: () => void; onDelete: () => void }) {
	return (
		<li className="flex items-start gap-3 py-3">
			<div className="min-w-0 flex-1 space-y-1">
				<Markdown className="font-medium [&_p]:m-0">{card.front}</Markdown>
				<Markdown className="text-muted-foreground [&_p]:m-0">{card.back}</Markdown>
				<p className="flex flex-wrap items-center gap-2 pt-1 text-sm text-muted-foreground">
					<Chip>{card.source || "Cards"}</Chip>
					{card.due <= today ? urgent ? <Chip tone="now">Due now</Chip> : <Chip tone="brand" className="text-foreground">Due</Chip> : <span>{`Back ${relativeDay(card.due, today)}`}</span>}
				</p>
			</div>
			<div className="flex shrink-0 gap-1">
				<button type="button" onClick={onEdit} aria-label={`Edit the card: ${card.front}`} title="Edit" className="flex size-10 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-accent hover:text-foreground">
					<Pencil className="size-[18px]" aria-hidden="true" />
				</button>
				<button type="button" onClick={onDelete} aria-label={`Delete the card: ${card.front}`} title="Delete" className="flex size-10 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-accent hover:text-destructive">
					<Trash2 className="size-[18px]" aria-hidden="true" />
				</button>
			</div>
		</li>
	);
}

/** The list, with edit and delete. Deleting asks first. */
export function CardList({
	data,
	today,
	editing,
	onCloseEdit,
	editBusy,
	editError,
	onSaveEdit,
	deleting,
	onCloseDelete,
	onConfirmDelete,
	onPickEdit,
	onPickDelete,
	deleteBusy,
}: {
	data: FlashcardList;
	today: string;
	editing: FlashcardView | null;
	deleting: FlashcardView | null;
	editBusy: boolean;
	deleteBusy: boolean;
	editError: string | null;
	onPickEdit: (c: FlashcardView) => void;
	onPickDelete: (c: FlashcardView) => void;
	onCloseEdit: () => void;
	onCloseDelete: () => void;
	onSaveEdit: (c: { front: string; back: string }) => void;
	onConfirmDelete: () => void;
}) {
	// Only the most overdue card is pink; the other due cards are calm.
	const urgentId = data.cards.filter((c) => c.due <= today).reduce<FlashcardView | null>((a, c) => (a && a.due <= c.due ? a : c), null)?.id;
	return (
		<>
			<ul className="divide-y divide-border" aria-label="Your cards">
				{data.cards.map((c) => (
					<CardRow key={c.id} card={c} today={today} urgent={c.id === urgentId} onEdit={() => onPickEdit(c)} onDelete={() => onPickDelete(c)} />
				))}
			</ul>
			<Dialog open={editing !== null} onClose={onCloseEdit} title="Edit this card">
				{editing ? <CardForm initial={editing} submitLabel="Save changes" busyLabel="Saving" busy={editBusy} error={editError} onSubmit={onSaveEdit} onCancel={onCloseEdit} /> : null}
			</Dialog>
			<Dialog open={deleting !== null} onClose={onCloseDelete} title="Delete this card?" description="It will not come back in Recall. This cannot be undone.">
				<div className="flex flex-wrap gap-3">
					<Button variant="destructive" onClick={onConfirmDelete} disabled={deleteBusy}>
						{deleteBusy ? "Deleting" : "Delete card"}
					</Button>
					<Button variant="ghost" onClick={onCloseDelete} disabled={deleteBusy}>
						Keep it
					</Button>
				</div>
			</Dialog>
		</>
	);
}

type Panel = "none" | "write" | "make";

/** The Cards page: write cards, make them from a lesson, and see what is due. Reviewing is in Recall. */
export function CardsPage() {
	const api = useApi();
	const qc = useQueryClient();
	const cards = useEndpoint("flashcards", {}, { staleTime: 0 });
	const sessions = useEndpoint("chats", { query: { limit: 20 } });
	const [panel, setPanel] = useState<Panel>("none");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [proposals, setProposals] = useState<Array<{ front: string; back: string }> | null>(null);
	const [source, setSource] = useState("");
	const [editing, setEditing] = useState<FlashcardView | null>(null);
	const [deleting, setDeleting] = useState<FlashcardView | null>(null);
	const today = new Date().toLocaleDateString("en-CA");

	async function run(fn: () => Promise<void>) {
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			await fn();
			await qc.invalidateQueries({ queryKey: ["flashcards"] });
			void qc.invalidateQueries({ queryKey: ["today"] });
			void qc.invalidateQueries({ queryKey: ["recall"] });
		} catch (e) {
			if (e instanceof ApiError && e.notice) setNotice(e.notice);
			else setError(errorLine(e));
		} finally {
			setBusy(false);
		}
	}

	if (cards.isLoading) {
		return (
			<PageLoading title="Cards" label="Loading your cards" />
		);
	}
	if (cards.isError || !cards.data) {
		return (
			<EmptyState title="Your cards did not load." action={<Button onClick={() => void cards.refetch()}>Try again</Button>}>
				Check your connection and try again.
			</EmptyState>
		);
	}
	const data = cards.data;
	const none = data.cards.length === 0;

	return (
		<div className="space-y-8">
			<Stage
				title="Cards"
				action={
					<>
						{data.dueCount > 0 ? (
							<LinkButton href="/recall" size="lg" variant="glass">
								{data.dueCount === 1 ? "Review 1 card" : `Review ${data.dueCount} cards`}
							</LinkButton>
						) : null}
						<Button variant="glass" size="lg" onClick={() => setPanel(panel === "write" ? "none" : "write")} aria-expanded={panel === "write"}>
							Write a card
						</Button>
						<Button variant="glass" size="lg" onClick={() => setPanel(panel === "make" ? "none" : "make")} aria-expanded={panel === "make"}>
							Make cards from a lesson
						</Button>
					</>
				}
			>
				Short questions you want to remember. They come back in Recall on the same schedule as your takeaways.
			</Stage>

			{panel === "write" ? (
				<Card className="mx-auto max-w-2xl">
					<h2 className="mb-4 text-xl font-medium">Write a card</h2>
					<CardForm
						submitLabel="Add card"
						busyLabel="Adding"
						busy={busy}
						error={error}
						onSubmit={(c) =>
							void run(async () => {
								await api.call("addFlashcard", { body: c });
								setPanel("none");
							})
						}
						onCancel={() => setPanel("none")}
					/>
				</Card>
			) : null}

			{panel === "make" ? (
				<Card className="mx-auto max-w-2xl">
					<h2 className="mb-4 text-xl font-medium">Make cards from a lesson</h2>
					<MakeCards
						sessions={sessions.data ?? []}
						busy={busy}
						adding={busy && proposals !== null}
						error={error}
						notice={notice}
						proposals={proposals}
						onMake={(s) => {
							setProposals(null);
							setSource("chatId" in s ? (sessions.data?.find((x) => x.id === s.chatId)?.title ?? "") : "Pasted text");
							void run(async () => {
								const made = await api.call("generateFlashcards", { body: s });
								setProposals(made.cards);
							});
						}}
						onAdd={(chosen) =>
							void run(async () => {
								await api.call("addFlashcards", { body: { cards: chosen, source: source.slice(0, 80) || undefined } });
								setProposals(null);
								setPanel("none");
							})
						}
					/>
				</Card>
			) : null}

			{none ? (
				<EmptyState
					title="No cards yet."
					equipment={<Equipment kind="cards" size={96} />}
					action={
						panel === "none" ? (
							<Button size="lg" onClick={() => setPanel("write")}>
								Write your first card
							</Button>
						) : undefined
					}
				>
					A card is a question and its answer. Write one, or make a few from a lesson you finished.
				</EmptyState>
			) : (
				<section className="mx-auto max-w-2xl" aria-label="Your cards">
					<CardList
						data={data}
						today={today}
						editing={editing}
						deleting={deleting}
						editBusy={busy}
						deleteBusy={busy}
						editError={error}
						onPickEdit={(c) => {
							setError(null);
							setEditing(c);
						}}
						onPickDelete={setDeleting}
						onCloseEdit={() => setEditing(null)}
						onCloseDelete={() => setDeleting(null)}
						onSaveEdit={(c) =>
							void run(async () => {
								await api.call("editFlashcard", { params: { id: editing!.id }, body: c });
								setEditing(null);
							})
						}
						onConfirmDelete={() =>
							void run(async () => {
								await api.call("deleteFlashcard", { params: { id: deleting!.id } });
								setDeleting(null);
							})
						}
					/>
				</section>
			)}
		</div>
	);
}
