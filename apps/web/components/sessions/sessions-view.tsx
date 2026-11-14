"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type MutableRefObject } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2, Waypoints } from "lucide-react";
import { useApi, useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { ChatSummary, FreeSessionKind } from "@renfy/core/contract";
import { agoLabel, filterSessions, freeSessionBody, SESSION_FILTERS, sessionsEmptyLine, TOPIC_MAX, type SessionFilter } from "@renfy/core/sessions";
import { cn } from "@/lib/cn";
import { Button, Dialog, Input, Spinner, Textarea } from "@/components/ui";
import { describeStartError, StartError } from "@/components/today/start-error";
import { StartFromGraphDialog } from "@/components/graph/start-from-graph";
import { keyEventName } from "@renfy/core/keyboard";
import type { CourseSectionView } from "@renfy/core/course";
import type { Scope } from "@/lib/current-track";

type StartFailure = { message: string; notice: BudgetNotice | null };

/** Start a free session: teach me something, or practise it with problems. `bare` drops the card and heading, for use inside a dialog that has its own. */
export function NewSession({
	onStart,
	busy,
	error,
	bare = false,
	focus = bare,
}: {
	onStart: (kind: FreeSessionKind, topic: string) => void;
	busy: boolean;
	error: StartFailure | null;
	bare?: boolean;
	/** Put the cursor in the topic box when it appears (on by default inside a dialog). */
	focus?: boolean;
}) {
	const [kind, setKind] = useState<FreeSessionKind>("teach");
	const [topic, setTopic] = useState("");
	const [ask, setAsk] = useState(false);
	const id = useId();

	function submit(e: FormEvent) {
		e.preventDefault();
		if (busy) return;
		const body = freeSessionBody(kind, topic);
		if (!body) {
			setAsk(true);
			return;
		}
		onStart(kind, body.topic!);
	}

	return (
		<form onSubmit={submit} className={cn("space-y-4", !bare && "rounded-3xl border border-border bg-card p-5 sm:p-6")}>
			{bare ? null : <h2 className="text-xl">New session</h2>}
			<div role="radiogroup" aria-label="What kind of session" className="flex flex-wrap gap-2">
				{(
					[
						["teach", "Teach me"],
						["practice", "Practise"],
					] as const
				).map(([value, label]) => (
					<label
						key={value}
						className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 text-base has-[:checked]:border-primary has-[:checked]:bg-brand-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
					>
						<input type="radio" name={`kind-${id}`} value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
						{label}
					</label>
				))}
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-topic`} className="block text-base font-medium">
					What do you want to work on?
				</label>
				<Textarea
					id={`${id}-topic`}
					rows={3}
					maxLength={TOPIC_MAX}
					value={topic}
					placeholder="Why the sky is blue"
					autoFocus={focus}
					onChange={(e) => {
						setTopic(e.target.value);
						if (e.target.value.trim()) setAsk(false);
					}}
				/>
				{ask ? (
					<p role="alert" className="text-base text-destructive">
						Say what you want to work on.
					</p>
				) : null}
			</div>
			{error ? <StartError message={error.message} notice={error.notice} /> : null}
			<Button type="submit" size="lg" disabled={busy}>
				{busy ? "Starting" : "Start session"}
			</Button>
		</form>
	);
}

const FILTER_LABEL: Record<SessionFilter, string> = { teaching: "Teaching", practice: "Practice", all: "All" };

function Row({ chat, active, now, onRename, onDelete }: { chat: ChatSummary; active: boolean; now: Date; onRename: (id: string, title: string) => void; onDelete: (chat: ChatSummary) => void }) {
	const [editing, setEditing] = useState(false);
	const [title, setTitle] = useState(chat.title);
	const [ask, setAsk] = useState(false);
	const id = useId();

	// The rename shortcut renames the session that is open.
	useEffect(() => {
		if (!active) return;
		const rename = () => {
			setTitle(chat.title);
			setEditing(true);
		};
		window.addEventListener(keyEventName("rename-session"), rename);
		return () => window.removeEventListener(keyEventName("rename-session"), rename);
	}, [active, chat.title]);

	function save() {
		const next = title.trim();
		if (!next) {
			setAsk(true);
			return;
		}
		setEditing(false);
		setAsk(false);
		if (next !== chat.title) onRename(chat.id, next);
	}

	function cancel() {
		setEditing(false);
		setAsk(false);
		setTitle(chat.title);
	}

	if (editing) {
		return (
			<li className="space-y-2 rounded-xl bg-card px-3 py-2.5">
				<label htmlFor={id} className="sr-only">
					Session name
				</label>
				<Input
					id={id}
					autoFocus
					maxLength={80}
					value={title}
					onChange={(e) => {
						setTitle(e.target.value);
						setAsk(false);
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							save();
						} else if (e.key === "Escape") {
							e.stopPropagation();
							cancel();
						}
					}}
				/>
				{ask ? (
					<p role="alert" className="text-sm text-destructive">
						Give it a name.
					</p>
				) : null}
				<div className="flex gap-2">
					<Button size="sm" onClick={save}>
						Save
					</Button>
					<Button size="sm" variant="ghost" onClick={cancel}>
						Cancel
					</Button>
				</div>
			</li>
		);
	}

	return (
		<li className="group relative">
			<Link
				href={`/chat/${chat.id}`}
				aria-current={active ? "page" : undefined}
				className={cn("block rounded-xl px-3 py-2 pr-[4.5rem] transition-colors", active ? "bg-card text-foreground" : "text-foreground hover:bg-accent")}
			>
				<span className="block truncate text-[15px] font-medium leading-snug" title={chat.title}>
					{chat.title}
				</span>
				<span className="block text-xs text-muted-foreground" suppressHydrationWarning>
					{agoLabel(chat.updatedAt, now)}
				</span>
			</Link>
			<span className="absolute right-1 top-1.5 flex opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
				<button
					type="button"
					aria-label={`Rename ${chat.title}`}
					onClick={() => setEditing(true)}
					className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground max-md:size-10"
				>
					<Pencil className="size-4" aria-hidden="true" />
				</button>
				<button
					type="button"
					aria-label={`Delete ${chat.title}`}
					onClick={() => onDelete(chat)}
					className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground max-md:size-10"
				>
					<Trash2 className="size-4" aria-hidden="true" />
				</button>
			</span>
		</li>
	);
}

/** The sessions block for the sidebar: a plus, a search box, the Teaching, Practice and All tabs, then the list. Props in, markup out. */
export function SessionsList({
	sessions,
	filter,
	onFilter,
	query,
	onQuery,
	activeId,
	now,
	onNew,
	onGraph,
	onRename,
	onDelete,
	emptyLine,
}: {
	sessions: ChatSummary[];
	filter: SessionFilter;
	onFilter: (f: SessionFilter) => void;
	query: string;
	onQuery: (q: string) => void;
	activeId: string | null;
	now: Date;
	/** Opens the new-session form. The plus shows only when this is given (the sidebar has its own New session button). */
	onNew?: () => void;
	/** Start a session from ideas in the knowledge graph. The button shows only when this is given. */
	onGraph?: () => void;
	onRename: (id: string, title: string) => void;
	onDelete: (id: string) => void;
	/** Said instead of the usual line when there are no sessions at all and no search: it names the track or Other topics. */
	emptyLine?: string;
}) {
	const [doomed, setDoomed] = useState<ChatSummary | null>(null);
	const id = useId();
	const shown = filterSessions(sessions, filter);
	const searching = query.trim() !== "";
	const empty = emptyLine && sessions.length === 0 && !searching ? emptyLine : sessionsEmptyLine(sessions.length, filter, searching);
	return (
		<section aria-labelledby={`${id}-h`} className="flex flex-1 flex-col gap-2 pt-3">
			<div className="flex items-center justify-between pl-3 pr-1">
				<h2 id={`${id}-h`} className="text-sm font-medium text-muted-foreground">
					Sessions
				</h2>
				<div className="flex">
					{onGraph ? (
						<button type="button" aria-label="Start from your graph" title="Start from your graph" onClick={onGraph} className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground max-md:size-10">
							<Waypoints className="size-[18px]" aria-hidden="true" />
						</button>
					) : null}
					{onNew ? (
						<button type="button" aria-label="New session" title="New session" onClick={onNew} className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground max-md:size-10">
							<Plus className="size-[18px]" aria-hidden="true" />
						</button>
					) : null}
				</div>
			</div>
			<div className="relative">
				<Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
				<label htmlFor={`${id}-q`} className="sr-only">
					Search sessions
				</label>
				<Input id={`${id}-q`} type="search" value={query} placeholder="Search sessions" className="rounded-full pl-9" onChange={(e) => onQuery(e.target.value)} />
			</div>
			<div role="group" aria-label="Show" className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1">
				{SESSION_FILTERS.map((f) => (
					<button
						key={f}
						type="button"
						aria-pressed={filter === f}
						onClick={() => onFilter(f)}
						className={cn("min-h-8 rounded-full px-2 text-sm font-medium transition-colors max-md:min-h-10", filter === f ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}
					>
						{FILTER_LABEL[f]}
					</button>
				))}
			</div>
			{/* The list's base is 0px (not flex-1's 0%), so a long list takes only the free space and scrolls inside, never pushing Settings off screen. */}
			{shown.length === 0 ? (
				<p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>
			) : (
				<ul className="-mx-1 min-h-[5.5rem] grow basis-0 space-y-0.5 overflow-y-auto px-1">
					{shown.map((c) => (
						<Row key={c.id} chat={c} active={c.id === activeId} now={now} onRename={onRename} onDelete={setDoomed} />
					))}
				</ul>
			)}
			<Dialog open={doomed !== null} onClose={() => setDoomed(null)} title="Delete this session?" description={doomed ? `${doomed.title} and everything said in it will be deleted. This can't be undone.` : undefined}>
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setDoomed(null)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							if (doomed) onDelete(doomed.id);
							setDoomed(null);
						}}
					>
						Delete session
					</Button>
				</div>
			</Dialog>
		</section>
	);
}

/** What the server is asked for a scope: a track's id, "free" for sessions with no track, or nothing for all of them. */
export function trackQueryOf(scope: Scope): string | undefined {
	return scope.kind === "track" ? scope.id : scope.kind === "free" ? "free" : undefined;
}

/** The empty line for a scope with no sessions at all. */
export function scopeEmptyLine(scope: Scope): string | undefined {
	if (scope.kind === "track") return "No sessions in this track yet.";
	if (scope.kind === "free") return "No sessions on other topics yet.";
	return undefined;
}

/** The track buttons carry a section's title, so they wrap onto more lines instead of running past a phone's dialog. */
const trackButton = "h-auto min-h-11 max-md:h-auto justify-start whitespace-normal py-2 text-left leading-snug";

/**
 * In a track, New session first offers the track's next section: Learn (or Continue learning) and
 * Practice (or Continue practice), started the way the track's Curriculum starts them. `onStarted`
 * closes the dialog as the session opens.
 */
function TrackNext({
	trackId,
	trackTitle,
	open,
	onFailure,
	onStarted,
}: {
	trackId: string;
	trackTitle: string | null;
	open: boolean;
	onFailure: (f: StartFailure | null) => void;
	onStarted: () => void;
}) {
	const api = useApi();
	const router = useRouter();
	const track = useEndpoint("track", { params: { id: trackId } }, { enabled: open });
	const [busy, setBusy] = useState<string | null>(null);
	const box = useRef<HTMLElement>(null);
	const loaded = track.data !== undefined;

	// The dialog picks its focus when it opens, usually before the track has loaded: once it has, the first track button takes focus.
	useEffect(() => {
		if (open && loaded) box.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
	}, [open, loaded]);

	if (track.isPending) {
		return (
			<div className="flex justify-center py-4">
				<Spinner className="size-5" />
			</div>
		);
	}
	if (track.isError || !track.data) return <p className="text-base text-muted-foreground">The track did not load, so its next section is not shown.</p>;
	const view = track.data;
	const next = view.available ? view.next : null;
	const name = trackTitle ?? view.title;
	if (!next) return <p className="text-base text-muted-foreground">{view.available && view.total > 0 ? `You have finished ${name}.` : `${name} has nothing to study yet.`}</p>;

	const problem = next.kind === "problem";
	const go = (chatId: string) => {
		onStarted();
		setBusy(null);
		router.push(`/chat/${encodeURIComponent(chatId)}`);
	};
	const launch = async (s: CourseSectionView, purpose: "lesson" | "workout") => {
		const key = `${purpose}:${s.id}`;
		setBusy(key);
		onFailure(null);
		try {
			const { chatId } = await api.call("startChat", { body: { purpose, trackId, sectionKey: s.id } });
			go(chatId);
		} catch (e) {
			onFailure(describeStartError(e));
			setBusy(null);
		}
	};
	const learnWord = problem ? "Solve" : "Learn";
	return (
		<section ref={box} aria-label={`Next in ${name}`} className="space-y-3">
			<p className="text-base text-muted-foreground">
				Next in <span className="font-medium text-foreground">{name}</span>
			</p>
			<div className="flex flex-col gap-2">
				{next.sessions.length > 0 ? (
					<Button size="lg" className={trackButton} data-autofocus onClick={() => go(next.sessions[0]!.id)}>
						{problem ? "Continue" : "Continue learning"} {next.title}
					</Button>
				) : (
					<Button size="lg" className={trackButton} data-autofocus disabled={busy !== null} onClick={() => void launch(next, "lesson")}>
						{busy === `lesson:${next.id}` ? "Starting" : `${learnWord} ${next.title}`}
					</Button>
				)}
				{problem ? null : next.practiceSessions.length > 0 ? (
					<Button size="lg" variant="secondary" className={trackButton} onClick={() => go(next.practiceSessions[0]!.id)}>
						Continue practice {next.title}
					</Button>
				) : (
					<Button size="lg" variant="secondary" className={trackButton} disabled={busy !== null} onClick={() => void launch(next, "workout")}>
						{busy === `workout:${next.id}` ? "Starting" : `Practice ${next.title}`}
					</Button>
				)}
			</div>
		</section>
	);
}

/** Waits a moment after typing before it asks the server, so a search is one request and not one per letter. */
function useDebounced<T>(value: T, ms = 250): T {
	const [v, setV] = useState(value);
	useEffect(() => {
		const id = setTimeout(() => setV(value), ms);
		return () => clearTimeout(id);
	}, [value, ms]);
	return v;
}

/**
 * The sidebar's sessions, wired to the server. `plus` keeps the block's own plus; the sidebar turns it
 * off because its primary New session button, above the menu, opens the same form through `opener`.
 */
export function SessionsPanel({
	plus = true,
	opener,
	scope = { kind: "none" },
	trackTitle = null,
}: {
	plus?: boolean;
	opener?: MutableRefObject<(() => void) | null>;
	/** The workspace's current track: the list shows only its sessions, and New session offers its next section. */
	scope?: Scope;
	trackTitle?: string | null;
} = {}) {
	const api = useApi();
	const router = useRouter();
	const pathname = usePathname();
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<SessionFilter>("all");
	const word = useDebounced(query.trim());
	// Sessions also start from a track, the graph or the welcome steps, so the list reads again when the window comes back into focus.
	// The server narrows the list to the scope. The old list stays up while a new search loads, but never from another scope.
	const track = trackQueryOf(scope);
	const list = useEndpoint(
		"chats",
		{ query: { limit: 100, ...(track ? { track } : {}), ...(word ? { q: word } : {}) } },
		{
			placeholderData: (previous, previousQuery) => ((previousQuery?.queryKey[2] as { track?: string } | undefined)?.track === track ? previous : undefined),
			refetchOnWindowFocus: true,
		},
	);
	const rename = useMutation(useMutate("renameChat", { invalidates: ["chats"] }));
	const remove = useMutation(useMutate("deleteChat", { invalidates: ["chats"] }));
	const [creating, setCreating] = useState(false);
	const [fromGraph, setFromGraph] = useState(false);
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState<StartFailure | null>(null);
	const [trackError, setTrackError] = useState<StartFailure | null>(null);
	const activeId = pathname.startsWith("/chat/") ? (pathname.slice("/chat/".length).split("/")[0] ?? null) : null;

	// The open session was started somewhere else and is not listed yet: read the list again, once for that session.
	const askedFor = useRef<string | null>(null);
	const { data: listed, isFetching, refetch } = list;
	useEffect(() => {
		if (!activeId || word || !listed || isFetching || askedFor.current === activeId) return;
		if (listed.some((c) => c.id === activeId)) return;
		askedFor.current = activeId;
		void refetch();
	}, [activeId, word, listed, isFetching, refetch]);

	const openForm = () => {
		setError(null);
		setTrackError(null);
		setCreating(true);
	};
	// The sidebar's own New session button opens this block's form, and only this one.
	useEffect(() => {
		if (!opener) return;
		opener.current = openForm;
		return () => {
			opener.current = null;
		};
	});

	// The sidebar is drawn twice (the menu and the phone drawer). A closed drawer is inert, so its copy leaves the shortcut to the other.
	const marker = useRef<HTMLSpanElement>(null);

	// The keyboard shortcuts and the quick search ask this block to open its form or focus its search box.
	useEffect(() => {
		const openNew = () => {
			if (marker.current?.closest("[inert]")) return;
			setError(null);
			setTrackError(null);
			setCreating(true);
		};
		const focusSearch = () => document.querySelector<HTMLInputElement>('input[type="search"][placeholder="Search sessions"]')?.focus();
		window.addEventListener(keyEventName("new-session"), openNew);
		window.addEventListener(keyEventName("sessions-search"), focusSearch);
		return () => {
			window.removeEventListener(keyEventName("new-session"), openNew);
			window.removeEventListener(keyEventName("sessions-search"), focusSearch);
		};
	}, []);

	async function start(kind: FreeSessionKind, topic: string) {
		setStarting(true);
		setError(null);
		try {
			const { chatId } = await api.call("startChat", { body: { purpose: "free", kind, topic } });
			setCreating(false);
			setStarting(false);
			router.push(`/chat/${chatId}`);
		} catch (e) {
			setError(describeStartError(e));
			setStarting(false);
		}
	}

	// The forms open whether or not the list has loaded: New session never waits on the list.
	const dialogs = (
		<>
			<span ref={marker} hidden />
			<StartFromGraphDialog open={fromGraph} onClose={() => setFromGraph(false)} />
			<Dialog open={creating} onClose={() => setCreating(false)} title="New session">
				{scope.kind === "track" ? (
					<div className="mt-4 space-y-5">
						<TrackNext trackId={scope.id} trackTitle={trackTitle} open={creating} onFailure={setTrackError} onStarted={() => setCreating(false)} />
						{trackError ? <StartError message={trackError.message} notice={trackError.notice} /> : null}
						<div className="space-y-3 border-t border-border pt-4">
							<div>
								<h3 className="text-lg font-medium">Or study something else</h3>
								<p className="text-sm text-muted-foreground">It goes under Other topics in the track menu, not in this track.</p>
							</div>
							<NewSession bare focus={false} onStart={start} busy={starting} error={error} />
						</div>
					</div>
				) : (
					<div className="mt-4">
						<NewSession bare onStart={start} busy={starting} error={error} />
					</div>
				)}
			</Dialog>
		</>
	);

	if (list.isPending) {
		return (
			<>
				<div className="flex flex-1 justify-center pt-8">
					<Spinner className="size-5" />
				</div>
				{dialogs}
			</>
		);
	}
	if (list.isError) {
		return (
			<>
				<p role="alert" className="px-3 pt-5 text-sm text-destructive">
					Your sessions could not load.
				</p>
				{dialogs}
			</>
		);
	}

	return (
		<>
			<SessionsList
				sessions={list.data}
				emptyLine={scopeEmptyLine(scope)}
				filter={filter}
				onFilter={setFilter}
				query={query}
				onQuery={setQuery}
				activeId={activeId}
				now={new Date()}
				{...(plus ? { onNew: openForm } : {})}
				onGraph={() => setFromGraph(true)}
				onRename={(id, title) => rename.mutate({ params: { id }, body: { title } })}
				onDelete={(id) => {
					remove.mutate({ params: { id } });
					if (id === activeId) router.push("/tracks");
				}}
			/>
			{dialogs}
		</>
	);
}
