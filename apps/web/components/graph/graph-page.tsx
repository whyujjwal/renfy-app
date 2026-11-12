"use client";

/**
 * The knowledge graph page: a stage, then either the map or the lists of chains, the open idea,
 * and the notes that were added. The graph is private to the learner. GraphEmpty and GraphBody
 * are props in, markup out; GraphPage wires them to the server.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Settings2, Trash2 } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { GraphPage as GraphPageData } from "@renfy/core/contract";
import type { Position } from "@renfy/core/graph";
import { Button, Card, ChipButton, Dialog, EmptyState, Equipment, Input, PageLoading, Spinner, Stage } from "@/components/ui";
import { ChainsList } from "./chains-list";
import { GraphCanvas } from "./graph-canvas";
import { GraphSettingsForm } from "./graph-settings";
import { plural } from "@renfy/core/graph-lists";
import { messageOf } from "./logic";
import { NodeDetail } from "./node-detail";
import { NotesImport } from "./notes-import";
import { useStartFromGraph } from "./start-from-graph";

export function GraphEmpty({ onAdd }: { onAdd: () => void }) {
	return (
		<EmptyState title="Your graph is empty" equipment={<Equipment kind="molecule" size={96} float />} action={<Button onClick={onAdd}>Add notes</Button>}>
			Finish a teaching session or add your notes, and the ideas in them show up here, joined by the arguments that lead to them.
		</EmptyState>
	);
}

/** True from the md breakpoint up. The map needs room; phones get the lists. */
function useWide(): boolean {
	const [wide, setWide] = useState(true);
	useEffect(() => {
		const m = window.matchMedia?.("(min-width: 768px)");
		if (!m) return;
		const update = () => setWide(m.matches);
		update();
		m.addEventListener("change", update);
		return () => m.removeEventListener("change", update);
	}, []);
	return wide;
}

export function GraphPage() {
	const q = useEndpoint("graph", {}, { refetchInterval: (query) => ((query.state.data?.work.pending ?? 0) > 0 ? 4000 : false) });
	const wide = useWide();
	const [view, setView] = useState<"map" | "chains">("map");
	const [query, setQuery] = useState("");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [pickMode, setPickMode] = useState(false);
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [importing, setImporting] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [doomedSource, setDoomedSource] = useState<{ id: string; title: string } | null>(null);
	const importer = useMutation(useMutate("importGraphNotes", { invalidates: ["graph"] }));
	const settings = useMutation(useMutate("updateGraphSettings", { invalidates: ["graph"] }));
	const look = useMutation(useMutate("updateGraphRender", { invalidates: ["graph"] }));
	const savePositions = useMutation(useMutate("saveGraphPositions"));
	const removeNode = useMutation(useMutate("deleteGraphNode", { invalidates: ["graph"] }));
	const removeSource = useMutation(useMutate("deleteGraphSource", { invalidates: ["graph"] }));
	const starter = useStartFromGraph();

	// Positions are saved a moment after the last move, as one request.
	const all = useRef<Record<string, Position>>({});
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const saved = q.data?.graph.positions;
	useEffect(() => {
		all.current = { ...(saved ?? {}), ...all.current };
	}, [saved]);
	useEffect(() => () => clearTimeout(timer.current), []);
	const onPlaced = useCallback(
		(p: Record<string, Position>) => {
			all.current = { ...all.current, ...p };
			clearTimeout(timer.current);
			timer.current = setTimeout(() => savePositions.mutate({ body: { positions: all.current } }), 700);
		},
		[savePositions],
	);

	const data: GraphPageData | undefined = q.data;
	const selected = useMemo(() => data?.graph.propositions.find((n) => n.id === selectedId) ?? null, [data, selectedId]);
	const shownView = wide ? view : "chains";

	if (q.isPending) {
		return (
			<PageLoading title="Knowledge graph" label="Loading your knowledge graph" equipment={<Equipment kind="molecule" size={112} float />} blocks={1} className="space-y-6" />
		);
	}
	if (q.isError || !data) {
		return (
			<p role="alert" className="pt-10 text-base text-destructive">
				Your graph could not load. Reload the page to try again.
			</p>
		);
	}

	const { graph } = data;
	const empty = graph.propositions.length === 0;
	const toggle = (id: string) =>
		setPicked((p) => {
			const next = new Set(p);
			if (!next.delete(id)) next.add(id);
			return next;
		});
	const work = data.work.pending > 0 ? (data.work.waiting ? "Reading is paused until tutoring is available again. It will carry on by itself." : "Reading your sessions and notes. New ideas will appear here.") : null;

	return (
		<div className="space-y-6">
			<Stage title="Knowledge graph" equipment={<Equipment kind="molecule" size={112} float />} action={<Button onClick={() => setImporting(true)}>Add notes</Button>}>
				The ideas from your sessions and notes, and the arguments that join them. Only you can see this.
			</Stage>

			{work ? (
				<p role="status" className="flex items-center gap-2 text-base text-muted-foreground">
					{data.work.waiting ? null : <Spinner className="size-4" label="Working" />}
					{work}
				</p>
			) : null}
			{!data.settings.enabled ? <p className="text-base text-muted-foreground">Adding ideas is switched off. Turn it on in the graph settings to add more.</p> : null}

			{empty ? (
				<div className="mx-auto w-full max-w-3xl">
					<GraphEmpty onAdd={() => setImporting(true)} />
				</div>
			) : (
				<>
					<div className="flex flex-wrap items-center gap-2">
						{wide ? (
							<div role="group" aria-label="View" className="flex gap-2">
								<ChipButton selected={view === "map"} onClick={() => setView("map")}>
									Map
								</ChipButton>
								<ChipButton selected={view === "chains"} onClick={() => setView("chains")}>
									Chains
								</ChipButton>
							</div>
						) : null}
						<ChipButton selected={pickMode} onClick={() => setPickMode((v) => !v)}>
							Pick ideas
						</ChipButton>
						<div className="min-w-40 flex-1 sm:max-w-64">
							<label htmlFor="graph-search" className="sr-only">
								Search ideas
							</label>
							<Input id="graph-search" type="search" value={query} placeholder="Search ideas" onChange={(e) => setQuery(e.target.value)} />
						</div>
						<Button variant="ghost" size="md" onClick={() => setSettingsOpen(true)} aria-label="Graph settings" title="Graph settings">
							<Settings2 aria-hidden="true" />
							<span className="max-sm:sr-only">Settings</span>
						</Button>
					</div>

					<div className={selected && shownView === "map" ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
						{shownView === "map" ? (
							<GraphCanvas
								graph={graph}
								render={data.render}
								selectedId={selectedId}
								picked={picked}
								onSelect={(id) => (pickMode && id ? toggle(id) : setSelectedId(id))}
								onPlaced={onPlaced}
							/>
						) : (
							<div className="mx-auto w-full max-w-3xl">
								<ChainsList graph={graph} query={query} selectedId={selectedId} picked={picked} pickMode={pickMode} onSelect={setSelectedId} onTogglePick={toggle} />
							</div>
						)}
						{selected ? (
							<div className={shownView === "map" ? "" : "mx-auto mt-6 w-full max-w-3xl"}>
								<NodeDetail
									node={selected}
									graph={graph}
									deleting={removeNode.isPending}
									onClose={() => setSelectedId(null)}
									onDelete={(id) =>
										removeNode.mutate(
											{ params: { id } },
											{ onSuccess: () => setSelectedId(null) },
										)
									}
								/>
							</div>
						) : null}
					</div>
					{removeNode.isError ? (
						<p role="alert" className="text-base text-destructive">
							{messageOf(removeNode.error, "That idea could not be deleted. Try again.")}
						</p>
					) : null}

					{picked.size > 0 ? (
						<div className="sticky bottom-3 z-10 mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
							<p role="status" className="px-1 text-base">
								{plural(picked.size, "idea", "ideas")} picked
							</p>
							<div className="flex flex-wrap items-center gap-2">
								<Button variant="ghost" onClick={() => setPicked(new Set())}>
									Clear
								</Button>
								<Button variant="secondary" disabled={starter.busy} onClick={() => void starter.start("practice", [...picked])}>
									{starter.busy ? "Starting" : "Practise these"}
								</Button>
								<Button disabled={starter.busy} onClick={() => void starter.start("teach", [...picked])}>
									{starter.busy ? "Starting" : "Teach me these"}
								</Button>
							</div>
							{starter.error ? (
								<p role="alert" className="w-full text-base text-destructive">
									{starter.error.message}
								</p>
							) : null}
						</div>
					) : null}
				</>
			)}

			{data.sources.length > 0 ? (
				<section aria-labelledby="sources-h" className="mx-auto w-full max-w-3xl space-y-3">
					<h2 id="sources-h" className="font-display text-xl font-bold">
						Notes you added
					</h2>
					<Card className="divide-y divide-border p-0">
						{data.sources.map((s) => (
							<div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3">
								<div className="min-w-0">
									<p className="truncate text-base font-medium">{s.title}</p>
									<p className="text-sm text-muted-foreground">{plural(s.ideas, "idea", "ideas")}</p>
								</div>
								<button type="button" aria-label={`Remove ${s.title}`} title="Remove these notes" onClick={() => setDoomedSource({ id: s.id, title: s.title })} className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground md:size-9">
									<Trash2 className="size-4" aria-hidden="true" />
								</button>
							</div>
						))}
					</Card>
				</section>
			) : null}

			<NotesImport
				open={importing}
				onClose={() => setImporting(false)}
				busy={importer.isPending}
				error={importer.isError ? messageOf(importer.error, "Those notes could not be added. Try again.") : null}
				onImport={(body) => importer.mutate({ body }, { onSuccess: () => setImporting(false) })}
			/>
			<Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Graph settings">
				<div className="mt-4">
					<GraphSettingsForm settings={data.settings} render={data.render} onSettings={(p) => settings.mutate({ body: p })} onRender={(p) => look.mutate({ body: p })} />
				</div>
			</Dialog>
			<Dialog open={doomedSource !== null} onClose={() => setDoomedSource(null)} title="Remove these notes?" description={doomedSource ? `${doomedSource.title} and the ideas only it taught will be removed from your graph. This can't be undone.` : undefined}>
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setDoomedSource(null)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						disabled={removeSource.isPending}
						onClick={() => {
							if (doomedSource) removeSource.mutate({ params: { id: doomedSource.id } });
							setDoomedSource(null);
						}}
					>
						{removeSource.isPending ? "Removing" : "Remove notes"}
					</Button>
				</div>
			</Dialog>
		</div>
	);
}
