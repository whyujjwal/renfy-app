"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { GraphContextView } from "@renfy/core/contract";
import { cn } from "@/lib/cn";
import { plural } from "@renfy/core/graph-lists";

/** Shown at the top of a session started from graph ideas: small, closed, and quiet. Open it to see what the tutor was given. */
export function GraphContextCard({ data }: { data: GraphContextView }) {
	const [open, setOpen] = useState(false);
	return (
		<div data-testid="graph-context-card" className="text-sm">
			<button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-10 w-full items-center gap-2 rounded-[10px] border border-dashed border-border px-3 text-left text-muted-foreground transition-colors hover:text-foreground md:min-h-9">
				<ChevronRight className={cn("size-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} aria-hidden="true" />
				<span className="font-medium">From your graph</span>
				<span className="min-w-0 flex-1 truncate">{plural(data.propositions.length, "idea", "ideas")}</span>
			</button>
			{open ? (
				<div className="mt-1 space-y-1.5 rounded-[10px] border border-dashed border-border px-4 py-3">
					{data.propositions.map((p) => (
						<p key={p.id} className="leading-relaxed">
							<span className="font-medium text-foreground">{p.name}</span> <span className="text-muted-foreground">{p.statement}</span>
						</p>
					))}
					{data.chains.map((c) => (
						<p key={c} className="text-muted-foreground">
							{c}
						</p>
					))}
				</div>
			) : null}
		</div>
	);
}
