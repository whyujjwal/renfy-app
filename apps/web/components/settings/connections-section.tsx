"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import {
	CACHE_RETENTIONS,
	MODEL_SLOTS,
	PROVIDER_PRESETS,
	SEARCH_ENGINES,
	SLOT_META,
	type CacheRetention,
	type ConnectionsView,
	type ConnectionView,
	type ModelSlot,
	type ProviderPreset,
	type SearchEngine,
	type SlotsBody,
	type TestConnectionResult,
	type ThinkingLevel,
} from "@renfy/core/connections";
import { Button, Chip, ChipButton, Dialog, EmptyState, Equipment, Field, Input, Spinner } from "@/components/ui";
import { ComputerOfflineNote, COMPUTER_SETTINGS } from "@/components/models/computer-note";
import { CACHE_OPTIONS, cacheWords, modelName, orderModels, THINKING_HELP, THINKING_WORDS } from "@/components/models/format";
import { MenuButton, ModelRow, modelKey, SearchList } from "@/components/models/menu";
import { errorText } from "./helpers";
import { Panel, Status } from "./ui";

const ENGINE_WORDS: Record<SearchEngine, string> = { tavily: "Tavily", brave: "Brave", exa: "Exa" };

export function ConnectionsSection() {
	const view = useEndpoint("connections");
	if (view.isPending) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" label="Loading your connections" />
			</div>
		);
	}
	if (view.isError || !view.data) {
		return (
			<EmptyState title="Connections could not load" action={<Button onClick={() => void view.refetch()}>Try again</Button>}>
				Check your connection, then try again. Nothing you saved is lost.
			</EmptyState>
		);
	}
	if (!view.data.enabled) return <NotOnPlan />;
	return (
		<div className="space-y-4">
			<ProvidersPanel view={view.data} />
			<ModelsPanel view={view.data} />
			<SearchPanel view={view.data} />
			{/* SPEECH-KEY SPOT: the Dictation section mounts its speech key panel here. Speech keys are open to every plan. */}
			<div id="speech-key-slot" data-testid="speech-key-slot" />
		</div>
	);
}

function NotOnPlan() {
	return (
		<EmptyState
			title="Use your own AI"
			equipment={<Equipment kind="cube" size={72} />}
			action={
				<Link href="/settings/billing" className="inline-flex h-10 items-center rounded-xl bg-primary px-5 text-base font-medium text-white">
					See the plans
				</Link>
			}
		>
			On the Your own AI plan you bring a key from any provider, or use the AI on your own computer through My computer, pick the models, and Renfy puts no limit on your use. Your other plans use Renfy&apos;s Claude. On them the tutor keeps using Renfy&apos;s Claude, even when a computer is paired.
		</EmptyState>
	);
}

// ------------------------------------------------------------------ providers

function ProvidersPanel({ view }: { view: ConnectionsView }) {
	const [adding, setAdding] = useState<ProviderPreset | null>(null);
	const saved = new Set(view.connections.map((c) => c.provider));
	const options = PROVIDER_PRESETS.filter((p) => p.id === "custom" || !saved.has(p.id));
	return (
		<Panel title="Providers" intro="Paste a key from a provider you use. Renfy keeps it private and shows only the last four characters.">
			{view.connections.length === 0 && !view.computer ? <p className="text-base text-muted-foreground">No provider yet. Add one below.</p> : null}
			<ul className="divide-y divide-border">
				{view.connections.map((c) => (
					<ConnectionRow key={c.id} c={c} />
				))}
			</ul>
			<ComputerRow view={view} />
			{adding ? (
				<AddForm preset={adding} onDone={() => setAdding(null)} />
			) : (
				<MenuButton ariaLabel="Add a provider" label="Add a provider" width="w-96">
					{(close) => (
						<SearchList
							items={options}
							itemKey={(p) => p.id}
							terms={(p) => [p.label, p.id]}
							selected={() => false}
							placeholder="Search providers"
							empty="No provider matches."
							render={(p) => <span className="block truncate text-base">{p.label}</span>}
							onPick={(p) => {
								setAdding(p);
								close();
							}}
						/>
					)}
				</MenuButton>
			)}
		</Panel>
	);
}

/** My computer has no key, so it is not a keyed row: this says whether it is running and where to set it up. */
function ComputerRow({ view }: { view: ConnectionsView }) {
	const computer = view.computer ?? null;
	const link = "text-primary underline-offset-4 hover:underline";
	if (!computer) {
		return (
			<div className="rounded-xl bg-secondary p-3">
				<p className="text-base font-medium">My computer</p>
				<p className="text-sm text-muted-foreground">Use your ChatGPT, Copilot or Grok plan, Claude Code, or a local model by pairing your computer.</p>
				<Link href={COMPUTER_SETTINGS} className={`${link} mt-1 inline-block text-base`}>
					Set up My computer
				</Link>
			</div>
		);
	}
	const count = view.models.filter((m) => m.connectionId === computer.connectionId).length;
	return (
		<div className="rounded-xl bg-secondary p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-base font-medium">My computer</p>
				<Chip tone={computer.online ? "success" : "neutral"}>{computer.online ? "Running" : "Not running"}</Chip>
			</div>
			<p className="text-sm text-muted-foreground">
				{computer.online ? (
					count > 0 ? (
						"My computer is running. Its models are in the lists below."
					) : (
						"My computer is running, but it offers no models yet. Sign in to a provider on your computer."
					)
				) : (
					<ComputerOfflineNote />
				)}
			</p>
			{computer.online ? (
				<Link href={COMPUTER_SETTINGS} className={`${link} mt-1 inline-block text-base`}>
					Open My computer settings
				</Link>
			) : null}
		</div>
	);
}

function ConnectionRow({ c }: { c: ConnectionView }) {
	const test = useMutation(useMutate("testConnection", { invalidates: ["connections"] }));
	const remove = useMutation(useMutate("deleteConnection", { invalidates: ["connections", "chatModel"] }));
	const [result, setResult] = useState<TestConnectionResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [confirm, setConfirm] = useState(false);
	async function run() {
		setError(null);
		setResult(null);
		try {
			setResult(await test.mutateAsync({ params: { id: c.id } }));
		} catch (e) {
			setError(errorText(e, "The test could not run. Please try again."));
		}
	}
	async function drop() {
		try {
			await remove.mutateAsync({ params: { id: c.id } });
			setConfirm(false);
		} catch (e) {
			setError(errorText(e, "The connection could not be removed. Please try again."));
			setConfirm(false);
		}
	}
	return (
		<li className="space-y-2 py-3 first:pt-0">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div className="min-w-0">
					<p className="truncate text-base font-medium">{c.label}</p>
					<p className="truncate text-sm text-muted-foreground">{c.provider === "custom" ? c.baseUrl : `Key ending in ${c.last4}`}</p>
				</div>
				<div className="flex items-center gap-2">
					<span aria-label={`Key ending in ${c.last4}`} className="font-mono text-sm text-muted-foreground">
						••••{c.last4}
					</span>
					<Button variant="secondary" size="sm" disabled={test.isPending} onClick={() => void run()}>
						{test.isPending ? "Testing" : "Test connection"}
					</Button>
					<Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
						Remove
					</Button>
				</div>
			</div>
			{result ? (
				<p role="status" className={result.ok ? "text-sm text-success" : "text-sm text-destructive"}>
					{result.message}
				</p>
			) : null}
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			<Dialog open={confirm} onClose={() => setConfirm(false)} title={`Remove ${c.label}?`} description="Renfy forgets the key. Any model you picked from it is cleared, and chats that used it go back to your saved models.">
				<div className="flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setConfirm(false)}>
						Keep it
					</Button>
					<Button variant="destructive" disabled={remove.isPending} onClick={() => void drop()}>
						{remove.isPending ? "Removing" : `Remove ${c.label}`}
					</Button>
				</div>
			</Dialog>
		</li>
	);
}

function AddForm({ preset, onDone }: { preset: ProviderPreset; onDone: () => void }) {
	const custom = preset.id === "custom";
	const [key, setKey] = useState("");
	const [label, setLabel] = useState("");
	const [baseUrl, setBaseUrl] = useState("");
	const [models, setModels] = useState("");
	const [context, setContext] = useState("");
	const [reasoning, setReasoning] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState<string | null>(null);
	const add = useMutation(useMutate("addConnection", { invalidates: ["connections"] }));
	const test = useMutation(useMutate("testConnection", { invalidates: ["connections"] }));
	const busy = add.isPending || test.isPending;
	const ready = key.trim().length >= 8 && (!custom || (label.trim() !== "" && baseUrl.trim() !== ""));

	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(null);
		setNote(null);
		try {
			const ids = models.split(/[\s,]+/).filter(Boolean);
			const saved = await add.mutateAsync({
				body: {
					provider: preset.id,
					apiKey: key.trim(),
					...(custom ? { label: label.trim(), baseUrl: baseUrl.trim(), ...(ids.length ? { models: ids } : {}), ...(context ? { contextTokens: Number(context) } : {}), reasoning } : {}),
				},
			});
			setKey("");
			const r = await test.mutateAsync({ params: { id: saved.id } });
			if (r.ok) onDone();
			else setNote(`Saved, but the test failed. ${r.message}`);
		} catch (err) {
			setError(errorText(err, "That could not be saved. Check it and try again."));
		}
	}

	return (
		<form className="space-y-3 border-t border-border pt-4" onSubmit={submit}>
			<h3 className="text-lg">{preset.label}</h3>
			{custom ? (
				<>
					<Field label="Name" hint="Anything that helps you tell it apart.">
						{(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />}
					</Field>
					<Field label="Address" hint="The whole API address, such as https://example.com/v1. It must be public: Renfy cannot reach a model on your own computer.">
						{(p) => <Input {...p} type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://" autoComplete="off" spellCheck={false} />}
					</Field>
				</>
			) : null}
			<Field label="Key" hint={preset.keyUrl ? undefined : "Renfy keeps it private and only shows the last four characters."}>
				{(p) => <Input {...p} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste it here" />}
			</Field>
			{preset.keyUrl ? (
				<p className="text-sm text-muted-foreground">
					Need a key?{" "}
					<a className="text-primary underline-offset-4 hover:underline" href={preset.keyUrl} target="_blank" rel="noreferrer">
						Get one from {preset.label}
					</a>
				</p>
			) : null}
			{custom ? (
				<>
					<Field label="Model names" hint="Only if the endpoint cannot list its models. Separate them with commas.">
						{(p) => <Input {...p} value={models} onChange={(e) => setModels(e.target.value)} autoComplete="off" spellCheck={false} />}
					</Field>
					<Field label="Tokens it can read at once" hint="Renfy trims a long chat to fit. Leave blank to use 32,000.">
						{(p) => <Input {...p} inputMode="numeric" value={context} onChange={(e) => setContext(e.target.value.replace(/\D/g, ""))} />}
					</Field>
					<label className="flex min-h-10 items-center gap-3 text-base">
						<input type="checkbox" className="size-5 accent-[var(--rf-primary)]" checked={reasoning} onChange={(e) => setReasoning(e.target.checked)} />
						These models can think before they answer
					</label>
				</>
			) : null}
			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" disabled={busy || !ready}>
					{add.isPending ? "Saving" : test.isPending ? "Testing" : "Save and test"}
				</Button>
				<Button variant="ghost" disabled={busy} onClick={onDone}>
					Cancel
				</Button>
			</div>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : note ? (
				<p role="status" className="text-sm text-muted-foreground">
					{note}
				</p>
			) : null}
		</form>
	);
}

// ------------------------------------------------------------------ models

function ModelsPanel({ view }: { view: ConnectionsView }) {
	const save = useMutation(useMutate("saveModelSlots", { invalidates: ["connections", "chatModel"] }));
	const [error, setError] = useState<string | null>(null);
	const [saved, setSaved] = useState(false);
	async function put(body: SlotsBody) {
		setError(null);
		try {
			await save.mutateAsync({ body });
			setSaved(true);
		} catch (e) {
			setSaved(false);
			setError(errorText(e, "That did not save. Please try again."));
		}
	}
	if (view.models.length === 0) {
		return (
			<Panel title="Models" intro="Strong teaches your sessions. Cheap helps with quick jobs. Vision reads images.">
				<p className="text-base text-muted-foreground">Add a provider first, then pick its models here.</p>
			</Panel>
		);
	}
	return (
		<Panel title="Models" intro="Strong teaches your sessions. Cheap helps with quick jobs. Vision reads images.">
			<div className="space-y-5">
				{MODEL_SLOTS.map((slot) => (
					<SlotRow key={slot} slot={slot} view={view} busy={save.isPending} onPick={(connectionId, model) => void put({ [slot]: { connectionId, model } })} onClear={() => void put({ [slot]: null })} onThinking={(level) => void put({ strongThinking: level })} onCache={(v) => void put({ [`cache${slot[0]!.toUpperCase()}${slot.slice(1)}`]: v } as SlotsBody)} />
				))}
			</div>
			<Status saved={saved && !error} error={error} />
		</Panel>
	);
}

function SlotRow({
	slot,
	view,
	busy,
	onPick,
	onClear,
	onThinking,
	onCache,
}: {
	slot: ModelSlot;
	view: ConnectionsView;
	busy: boolean;
	onPick: (connectionId: string, model: string) => void;
	onClear: () => void;
	onThinking: (level: ThinkingLevel | null) => void;
	onCache: (v: CacheRetention) => void;
}) {
	const pick = view.slots[slot];
	const entry = pick ? view.models.find((m) => m.connectionId === pick.connectionId && m.id === pick.model) : undefined;
	const options = slot === "vision" ? [...view.models].sort((a, b) => Number(b.input.includes("image")) - Number(a.input.includes("image"))).filter((m) => m.input.includes("image") || m.provider === "custom") : orderModels(view.models);
	const computerOffline = slot !== "vision" && !!view.computer && !view.computer.online;
	const cacheKey = (`cache${slot[0]!.toUpperCase()}${slot.slice(1)}`) as "cacheStrong" | "cacheCheap" | "cacheVision";
	const cache = view.slots[cacheKey];
	const level = view.slots.strongThinking;
	const name = SLOT_META[slot].label;
	return (
		<div className="space-y-2">
			<div>
				<h3 className="text-lg">{name}</h3>
				<p className="text-sm text-muted-foreground">{SLOT_META[slot].roster}.</p>
			</div>
			<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
				<MenuButton ariaLabel={`${name} model`} label={pick ? modelName(view.models, pick.connectionId, pick.model) : "Choose a model"} disabled={busy} width="w-96">
					{(close) => (
						<SearchList
							items={options}
							itemKey={modelKey}
							terms={(m) => [m.id, m.name, m.connectionLabel]}
							group={slot === "vision" ? undefined : (m) => m.connectionLabel}
							selected={(m) => m.connectionId === pick?.connectionId && m.id === pick?.model}
							placeholder="Search models"
							empty="No models match."
							render={(m, grouped) => <ModelRow m={m} showProvider={!grouped} />}
							footer={slot === "vision" ? "Models that read images come first." : computerOffline ? <ComputerOfflineNote /> : undefined}
							onPick={(m) => {
								onPick(m.connectionId, m.id);
								close();
							}}
						/>
					)}
				</MenuButton>
				{pick ? (
					<Button variant="ghost" disabled={busy} onClick={onClear}>
						Clear
					</Button>
				) : null}
			</div>
			{slot === "strong" && entry && entry.supportedLevels.length > 1 ? (
				<div className="space-y-1">
					<MenuButton ariaLabel="Thinking level" label={level ? `Thinking: ${THINKING_WORDS[level].toLowerCase()}` : "Thinking: the model's default"} disabled={busy} width="w-72">
						{(close) => (
							<div className="space-y-0.5">
								{entry.supportedLevels.map((l) => (
									<button key={l} type="button" onClick={() => (onThinking(l), close())} className="flex min-h-10 w-full flex-col rounded-xl px-3 py-1.5 text-left hover:bg-accent">
										<span className="text-base">{THINKING_WORDS[l]}</span>
										<span className="text-sm text-muted-foreground">{THINKING_HELP[l]}</span>
									</button>
								))}
							</div>
						)}
					</MenuButton>
					<p className="text-sm text-muted-foreground">How much the model thinks before it answers. Only levels this model has are listed.</p>
				</div>
			) : null}
			{pick && entry?.provider !== "computer" ? (
				<div className="space-y-1">
					<MenuButton ariaLabel={`${name} caching`} label={`Caching: ${cacheWords(cache).toLowerCase()}`} disabled={busy} width="w-80">
						{(close) => (
							<div className="space-y-0.5">
								{CACHE_RETENTIONS.map((v) => {
									const o = CACHE_OPTIONS.find((x) => x.value === v)!;
									return (
										<button key={v} type="button" onClick={() => (onCache(v), close())} className="flex min-h-10 w-full flex-col rounded-xl px-3 py-1.5 text-left hover:bg-accent">
											<span className="text-base">{o.label}</span>
											<span className="text-sm text-muted-foreground">{o.help}</span>
										</button>
									);
								})}
							</div>
						)}
					</MenuButton>
				</div>
			) : null}
		</div>
	);
}

// ------------------------------------------------------------------ web search

function SearchPanel({ view }: { view: ConnectionsView }) {
	const [engine, setEngine] = useState<SearchEngine>(view.search?.engine ?? "tavily");
	const [key, setKey] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState<string | null>(null);
	const save = useMutation(useMutate("saveSearchKey", { invalidates: ["connections"] }));
	const remove = useMutation(useMutate("deleteSearchKey", { invalidates: ["connections"] }));
	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(null);
		setNote(null);
		try {
			await save.mutateAsync({ body: { engine, apiKey: key.trim() } });
			setKey("");
			setNote("Your search key is saved.");
		} catch (err) {
			setError(errorText(err, "That key could not be saved. Check it and try again."));
		}
	}
	async function drop() {
		setError(null);
		try {
			await remove.mutateAsync({});
			setNote("Your search key is removed.");
		} catch (err) {
			setError(errorText(err, "The key could not be removed. Please try again."));
		}
	}
	return (
		<Panel title="Web search" intro="Claude searches the web by itself. For other models, Renfy can search with your own key. Without one, the tutor says it cannot search.">
			{view.search ? (
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p className="text-base">{`A ${ENGINE_WORDS[view.search.engine]} key ending in ${view.search.last4} is saved.`}</p>
					<Button variant="secondary" disabled={remove.isPending} onClick={() => void drop()}>
						{remove.isPending ? "Removing" : "Remove key"}
					</Button>
				</div>
			) : null}
			<form className="space-y-3" onSubmit={submit}>
				<div role="group" aria-label="Search service" className="flex flex-wrap gap-2">
					{SEARCH_ENGINES.map((e) => (
						<ChipButton key={e} selected={engine === e} onClick={() => setEngine(e)}>
							{ENGINE_WORDS[e]}
						</ChipButton>
					))}
				</div>
				<Field label={view.search ? "Replace the key" : `${ENGINE_WORDS[engine]} key`} hint="Renfy keeps it private and only shows the last four characters.">
					{(p) => <Input {...p} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste it here" />}
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" disabled={save.isPending || key.trim().length < 8}>
						{save.isPending ? "Saving" : "Save key"}
					</Button>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : (
						<p role="status" className="text-sm text-muted-foreground">
							{note ?? ""}
						</p>
					)}
				</div>
			</form>
		</Panel>
	);
}
