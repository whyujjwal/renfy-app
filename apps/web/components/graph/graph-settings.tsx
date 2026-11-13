"use client";

import { useId, type ReactNode } from "react";
import { EXTRACTION_TOKEN_CHOICES, type GraphSettings } from "@renfy/core/graph-extract";
import type { RenderSettings } from "@renfy/core/graph-layout";
import { thresholdLabel } from "./logic";

function Group({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="space-y-4">
			<h3 className="font-display text-lg font-medium">{title}</h3>
			{children}
		</section>
	);
}

function Check({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
	const id = useId();
	return (
		<div className="flex items-start gap-3">
			<input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={`${id}-h`} className="mt-1 size-5 shrink-0 accent-primary" />
			<div className="min-w-0">
				<label htmlFor={id} className="block text-base font-medium">
					{label}
				</label>
				<p id={`${id}-h`} className="text-sm text-muted-foreground">
					{help}
				</p>
			</div>
		</div>
	);
}

function Range({ label, help, value, min, max, step, onChange }: { label: string; help: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
	const id = useId();
	return (
		<div className="space-y-1">
			<label htmlFor={id} className="block text-base font-medium">
				{label}
			</label>
			<input id={id} type="range" min={min} max={max} step={step} value={value} aria-describedby={`${id}-h`} onChange={(e) => onChange(Number(e.target.value))} className="block h-10 w-full accent-primary" />
			<p id={`${id}-h`} className="text-sm text-muted-foreground">
				{help}
			</p>
		</div>
	);
}

/** The graph's settings, grouped under small headings with a line of help under each. Props in, callbacks out. */
export function GraphSettingsForm({ settings, render, onSettings, onRender }: { settings: GraphSettings; render: RenderSettings; onSettings: (p: Partial<GraphSettings>) => void; onRender: (p: Partial<RenderSettings>) => void }) {
	const sizeId = useId();
	return (
		<div className="space-y-7">
			<Group title="Adding ideas">
				<Check label="Add ideas from my sessions and notes" help="Renfy reads teaching sessions and notes in the background and adds the ideas it finds. This uses a little of your tutoring." checked={settings.enabled} onChange={(v) => onSettings({ enabled: v })} />
				<div className="space-y-1">
					<label htmlFor={sizeId} className="block text-base font-medium">
						How much of a session to read at a time
					</label>
					<select id={sizeId} value={settings.extractionTokens} disabled={!settings.enabled} onChange={(e) => onSettings({ extractionTokens: Number(e.target.value) })} aria-describedby={`${sizeId}-h`} className="h-11 w-full rounded-[10px] border border-input bg-card px-3.5 text-base focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 md:h-10">
						{EXTRACTION_TOKEN_CHOICES.map((n) => (
							<option key={n} value={n}>
								{thresholdLabel(n)}
							</option>
						))}
					</select>
					<p id={`${sizeId}-h`} className="text-sm text-muted-foreground">
						A session is read once the tutor has written about this much that is new. Smaller means more often.
					</p>
				</div>
			</Group>
			<Group title="The tutor">
				<Check label="Let the tutor see my graph" help="The tutor can look up which sessions and ideas you have covered, so it can skip what you know. It sees the names of your sessions and ideas, not your notes." checked={settings.graphTools} onChange={(v) => onSettings({ graphTools: v })} />
			</Group>
			<Group title="The map">
				<Range label="Idea size" help="How large each dot is." value={render.nodeSize} min={4} max={20} step={1} onChange={(v) => onRender({ nodeSize: v })} />
				<Range label="Line width" help="How thick the lines between ideas are." value={render.edgeWidth} min={0.5} max={4} step={0.5} onChange={(v) => onRender({ edgeWidth: v })} />
				<Range label="Names appear at zoom" help="Zoom in past this level and idea names show. Lower shows them sooner." value={render.labelZoom} min={0.2} max={3} step={0.1} onChange={(v) => onRender({ labelZoom: v })} />
				<Check label="Show session names on the map" help="Each outlined region is named after the session that taught it." checked={render.clusterLabels} onChange={(v) => onRender({ clusterLabels: v })} />
			</Group>
		</div>
	);
}
