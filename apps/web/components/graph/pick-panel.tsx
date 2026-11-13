"use client";

import { useId, useState } from "react";
import type { FreeSessionKind } from "@renfy/core/contract";
import type { GraphSnapshot } from "@renfy/core/graph";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { StartError } from "@/components/today/start-error";
import type { BudgetNotice } from "@renfy/core/budget";
import { ideaGroups, matchesQuery, plural } from "@renfy/core/graph-lists";

/** Choose ideas from the graph, then start a teach or practice session that carries them. */
export function PickPanel({ graph, onStart, busy, error }: { graph: GraphSnapshot; onStart: (kind: FreeSessionKind, ids: string[]) => void; busy: boolean; error: { message: string; notice: BudgetNotice | null } | null }) {
	const [picked, setPicked] = useState<string[]>([]);
	const [kind, setKind] = useState<FreeSessionKind>("teach");
	const [query, setQuery] = useState("");
	const id = useId();
	if (graph.propositions.length === 0) return <p className="text-base text-muted-foreground">There are no ideas yet. Finish a teaching session or add notes, and they will show up here.</p>;
	const groups = ideaGroups(graph)
		.map((g) => ({ ...g, ideas: g.ideas.filter((i) => matchesQuery(i, query)) }))
		.filter((g) => g.ideas.length > 0);
	return (
		<div className="space-y-4">
			<div role="radiogroup" aria-label="What kind of session" className="flex flex-wrap gap-2">
				{(
					[
						["teach", "Teach me"],
						["practice", "Practise"],
					] as const
				).map(([value, label]) => (
					<label key={value} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 text-base has-[:checked]:border-primary has-[:checked]:bg-brand-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
						<input type="radio" name={`kind-${id}`} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
						{label}
					</label>
				))}
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-q`} className="sr-only">
					Search ideas
				</label>
				<Input id={`${id}-q`} type="search" value={query} placeholder="Search ideas" onChange={(e) => setQuery(e.target.value)} />
			</div>
			<div className="max-h-72 space-y-4 overflow-y-auto pr-1">
				{groups.length === 0 ? <p className="text-base text-muted-foreground">No ideas match.</p> : null}
				{groups.map((g) => (
					<fieldset key={g.id} className="space-y-1.5">
						<legend className="mb-1 text-sm font-medium text-muted-foreground">{g.label}</legend>
						{g.ideas.map((i) => (
							<label key={i.id} className={cn("flex min-h-10 cursor-pointer items-center gap-3 rounded-[10px] border px-3 text-base", picked.includes(i.id) ? "border-primary bg-brand-soft" : "border-input hover:bg-accent")}>
								<input type="checkbox" checked={picked.includes(i.id)} aria-label={i.name} onChange={() => setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))} className="size-4 accent-primary" />
								<span aria-hidden="true">{i.name}</span>
							</label>
						))}
					</fieldset>
				))}
			</div>
			{error ? <StartError message={error.message} notice={error.notice} /> : null}
			<div className="flex items-center justify-between gap-3">
				<p className="text-sm text-muted-foreground" role="status">
					{picked.length === 0 ? "Pick at least one idea." : `${plural(picked.length, "idea", "ideas")} picked.`}
				</p>
				<Button disabled={busy || picked.length === 0} onClick={() => onStart(kind, picked)}>
					{busy ? "Starting" : "Start session"}
				</Button>
			</div>
		</div>
	);
}
