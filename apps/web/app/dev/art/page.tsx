import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { DESIGNED_COVER_IDS } from "@renfy/art";
import { TrackCover } from "@/components/ui/art";
import { Button } from "@/components/ui/button";
import { Frost, Glass } from "@/components/ui/glass";
import { Ticks } from "@/components/ui/ticks";
import { Equipment, EQUIPMENT_KINDS } from "@/components/ui/equipment";

export const metadata: Metadata = { title: "Art sheet", robots: { index: false, follow: false } };

const GENERATED_IDS = Array.from({ length: 12 }, (_, i) => `t${i}`);

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
	return (
		<section className="mt-10">
			<h2 className="text-lg font-medium">{title}</h2>
			<p className="mt-1 text-sm text-muted-foreground">{note}</p>
			<div className="mt-4 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">{children}</div>
		</section>
	);
}

function Cover({ id }: { id: string }) {
	return (
		<figure className="overflow-hidden rounded-2xl border border-border bg-card">
			<TrackCover id={id} variant="shelf" className="h-[190px]" />
			<figcaption className="flex items-center gap-3 px-4 py-3">
				<TrackCover id={id} variant="thumb" />
				<span className="font-mono text-sm">{id}</span>
			</figcaption>
		</figure>
	);
}

/**
 * Every picture the app draws, on one page, for reviewing the art. Only in development: it is not
 * for learners and is not there in a production build.
 */
export default function ArtSheet() {
	if (process.env.NODE_ENV === "production") notFound();
	return (
		<main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
			<h1 className="text-2xl font-medium">Art sheet</h1>
			<p className="mt-1 text-sm text-muted-foreground">Every flat-print picture from @renfy/art, for review. Development only.</p>

			<Section title="Designed covers" note="On a shelf, and as the thumbnail beside a track's name.">
				{DESIGNED_COVER_IDS.map((id) => (
					<Cover key={id} id={id} />
				))}
			</Section>

			<Section title="Generated covers" note="For tracks with no designed cover. The id picks the motif, paper and where the pink sits.">
				{GENERATED_IDS.map((id) => (
					<Cover key={id} id={id} />
				))}
			</Section>

			<Section title="Equipment" note="At 48px, as in a row, and at 96px. The ghost kettlebell is always grey at half strength.">
				{EQUIPMENT_KINDS.map((kind) => (
					<figure key={kind} className="flex items-end gap-4 rounded-2xl border border-border bg-card p-4">
						<Equipment kind={kind} size={48} />
						<Equipment kind={kind} size={96} />
						<figcaption className="font-mono text-sm">{kind}</figcaption>
					</figure>
				))}
			</Section>

			<Section title="Not yet the learner's turn" note="A set still to come: its equipment grey at half strength.">
				{(["cards", "book", "dumbbell"] as const).map((kind) => (
					<figure key={kind} className="flex items-end gap-4 rounded-2xl border border-border bg-card p-4">
						<Equipment kind={kind} size={48} />
						<Equipment kind={kind} size={48} dim />
						<figcaption className="font-mono text-sm">{kind}, dim</figcaption>
					</figure>
				))}
			</Section>

			<section className="mt-10">
				<h2 className="text-lg font-medium">Glass</h2>
				<p className="mt-1 text-sm text-muted-foreground">The hero and the band field, each with a frosted panel, glass ticks and a glass button. Tab to a button to see the white focus ring.</p>
				<div className="mt-4 grid gap-4">
					{(["hero", "band"] as const).map((field) => (
						<Glass key={field} field={field} className="rounded-2xl">
							<div className="p-6 sm:p-8">
								<Frost className="max-w-md p-5">
									<h3 className="text-xl font-medium">{field === "hero" ? "Three sets a day." : "Today"}</h3>
									<p className="mb-4 mt-1 text-sm">White text on the {field} field.</p>
									<p className="text-sm">Set 2 of 3</p>
									<Ticks tone="glass" total={12} done={5} label="5 of 12 reps" className="mt-2" />
									<div className="mt-4">
										<Button variant="glass">Start the set</Button>
									</div>
								</Frost>
							</div>
						</Glass>
					))}
				</div>
			</section>
		</main>
	);
}
