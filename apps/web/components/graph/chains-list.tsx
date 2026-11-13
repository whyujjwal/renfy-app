"use client";

import type { GraphSnapshot } from "@renfy/core/graph";
import { cn } from "@/lib/cn";
import { chainRows, ideaGroups, matchesQuery, plural } from "@renfy/core/graph-lists";

/** An idea as a button that opens it, or a checkbox when picking. */
function Idea({ id, name, selected, picked, pickMode, onSelect, onTogglePick }: { id: string; name: string; selected: boolean; picked: boolean; pickMode: boolean; onSelect: (id: string) => void; onTogglePick: (id: string) => void }) {
	if (pickMode) {
		return (
			<label className={cn("inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-base has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary md:min-h-8", picked ? "border-primary bg-brand-soft" : "border-input bg-card hover:bg-accent")}>
				<input type="checkbox" checked={picked} onChange={() => onTogglePick(id)} aria-label={name} className="size-4 accent-primary" />
				<span aria-hidden="true">{name}</span>
			</label>
		);
	}
	return (
		<button
			type="button"
			onClick={() => onSelect(id)}
			aria-pressed={selected}
			className={cn("inline-flex min-h-10 items-center rounded-[10px] border px-3 text-base transition-colors md:min-h-8", selected ? "border-primary bg-brand-soft text-primary" : "border-input bg-card hover:bg-accent")}
		>
			{name}
		</button>
	);
}

/** The graph as lists: every argument as a line of names, then the ideas by the session that taught them. Works on a phone. */
export function ChainsList({
	graph,
	query,
	selectedId,
	picked,
	pickMode,
	onSelect,
	onTogglePick,
}: {
	graph: GraphSnapshot;
	query: string;
	selectedId: string | null;
	picked: ReadonlySet<string>;
	pickMode: boolean;
	onSelect: (id: string) => void;
	onTogglePick: (id: string) => void;
}) {
	const shownIdeas = new Set(graph.propositions.filter((i) => matchesQuery(i, query)).map((i) => i.id));
	const rows = chainRows(graph).filter((r) => query.trim() === "" || [...r.premises, r.conclusion].some((p) => shownIdeas.has(p.id)));
	const groups = ideaGroups(graph)
		.map((g) => ({ ...g, ideas: g.ideas.filter((i) => shownIdeas.has(i.id)) }))
		.filter((g) => g.ideas.length > 0);
	const item = (id: string, name: string) => <Idea key={id} id={id} name={name} selected={selectedId === id} picked={picked.has(id)} pickMode={pickMode} onSelect={onSelect} onTogglePick={onTogglePick} />;

	if (rows.length === 0 && groups.length === 0) return <p className="text-base text-muted-foreground">No ideas match.</p>;
	return (
		<div className="space-y-8">
			{rows.length > 0 ? (
				<section aria-labelledby="chains-h" className="space-y-3">
					<h2 id="chains-h" className="font-display text-xl font-medium">
						Arguments
					</h2>
					<ul className="space-y-3">
						{rows.map((r) => (
							<li key={r.id} data-testid={`chain-${r.id}`} className="rounded-2xl border border-border bg-card p-4">
								<div className="flex flex-wrap items-center gap-2">
									{r.premises.map((p) => item(p.id, p.name))}
									<span className="text-sm text-muted-foreground">lead to</span>
									{item(r.conclusion.id, r.conclusion.name)}
								</div>
							</li>
						))}
					</ul>
				</section>
			) : null}
			<section aria-labelledby="ideas-h" className="space-y-5">
				<h2 id="ideas-h" className="font-display text-xl font-medium">
					Ideas by session
				</h2>
				{groups.map((g) => (
					<div key={g.id} className="space-y-2">
						<h3 className="text-base font-medium">{g.label}</h3>
						<p className="text-sm text-muted-foreground">{plural(g.ideas.length, "idea", "ideas")}</p>
						<div className="flex flex-wrap gap-2">{g.ideas.map((i) => item(i.id, i.name))}</div>
					</div>
				))}
			</section>
		</div>
	);
}
