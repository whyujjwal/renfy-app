"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import type { GraphNode, GraphSnapshot } from "@renfy/core/graph";
import { Button, Card, Dialog } from "@/components/ui";
import { plural } from "@renfy/core/graph-lists";

/** One idea: what it says, other ways it was put, where it came from, and a way to delete it. */
export function NodeDetail({ node, graph, onDelete, deleting, onClose }: { node: GraphNode; graph: GraphSnapshot; onDelete: (id: string) => void; deleting: boolean; onClose: () => void }) {
	const [asking, setAsking] = useState(false);
	const arguments_ = graph.chains.filter((c) => c.conclusion === node.id || c.premises.includes(node.id)).length;
	const sessions = (graph.nodeSessions[node.id] ?? []).map((id) => ({ id, title: graph.sessions[id] ?? null, file: graph.fileSources[id] ?? null }));
	return (
		<Card className="space-y-4" data-testid="node-detail">
			<div className="flex items-start justify-between gap-3">
				<h2 className="font-display text-xl font-medium leading-tight">{node.name}</h2>
				<button type="button" aria-label="Close" onClick={onClose} className="flex size-10 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-accent hover:text-foreground md:size-8">
					<X className="size-4" aria-hidden="true" />
				</button>
			</div>
			<p className="text-base leading-relaxed">{node.statement}</p>
			{node.aliases.length > 0 ? (
				<div className="space-y-1">
					<h3 className="text-sm font-medium text-muted-foreground">Also put as</h3>
					<ul className="space-y-1 text-base">
						{node.aliases.map((a) => (
							<li key={a}>{a}</li>
						))}
					</ul>
				</div>
			) : null}
			{sessions.length > 0 ? (
				<div className="space-y-1">
					<h3 className="text-sm font-medium text-muted-foreground">Came up in</h3>
					<ul className="space-y-1 text-base">
						{sessions.map((s) => (
							<li key={s.id}>
								{s.title ? (
									<Link href={`/chat/${s.id}`} className="text-primary underline-offset-4 hover:underline">
										{s.title}
									</Link>
								) : (
									<span>{s.file}</span>
								)}
							</li>
						))}
					</ul>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">The session this came from has been deleted.</p>
			)}
			<Button variant="secondary" size="sm" onClick={() => setAsking(true)}>
				Delete idea
			</Button>
			<Dialog open={asking} onClose={() => setAsking(false)} title="Delete this idea?" description={`${node.name} will be removed from your graph${arguments_ > 0 ? `, with ${plural(arguments_, "argument", "arguments")} that use it` : ""}. This can't be undone.`}>
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setAsking(false)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						disabled={deleting}
						onClick={() => {
							onDelete(node.id);
							setAsking(false);
						}}
					>
						{deleting ? "Deleting" : "Delete idea"}
					</Button>
				</div>
			</Dialog>
		</Card>
	);
}
