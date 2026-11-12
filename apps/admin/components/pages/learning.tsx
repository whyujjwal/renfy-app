"use client";

import { Suspense } from "react";
import { useEndpoint } from "@renfy/client/react";
import { BarChart, DataTable, LineChart, type Column } from "@/components/charts";
import { Card, CardTitle, EmptyState, PageHeader, Query } from "@/components/ui";
import { int, pct } from "@/lib/format";
import { funnelBars, mean, sum } from "./logic";
import { Grid, useDays } from "./shared";
import type { AdminLearning } from "@renfy/core/contract";

type TrackRow = AdminLearning["topTracks"][number];

const trackColumns: Column<TrackRow>[] = [
	{ key: "title", header: "Track", sort: (r) => r.title },
	{ key: "learners", header: "Learners", sort: (r) => r.learners, align: "right", render: (r) => int(r.learners) },
	{ key: "sectionsFinished", header: "Sections finished", sort: (r) => r.sectionsFinished, align: "right", render: (r) => int(r.sectionsFinished) },
];

function Body() {
	const days = useDays();
	const q = useEndpoint("adminLearning", { query: { days } });
	const l = q.data;
	return (
		<>
			<PageHeader title="Learning">What people are doing: sections, reviews and recall.</PageHeader>
			<Query query={q}>
				{l ? (
					<div className="space-y-4">
						<Grid>
							<Card>
								<CardTitle hint={`${int(sum(l.sectionsFinished))} in total`}>Sections finished</CardTitle>
								<BarChart data={l.sectionsFinished} name="Sections finished" />
							</Card>
							<Card>
								<CardTitle hint={`${int(sum(l.reviewsAnswered))} in total`}>Reviews answered</CardTitle>
								<BarChart data={l.reviewsAnswered} name="Reviews answered" color="var(--rf-track-violet)" />
							</Card>
							<Card>
								<CardTitle hint={`${pct(mean(l.reviewPassRate))} on average`}>Review pass rate</CardTitle>
								<LineChart series={[{ name: "Pass rate", data: l.reviewPassRate, color: "var(--rf-track-mint)" }]} format={(n) => pct(n)} yMax={1} />
							</Card>
							<Card>
								<CardTitle hint={`${int(sum(l.recallDrills))} in total`}>Recall drills</CardTitle>
								<BarChart data={l.recallDrills} name="Recall drills" color="var(--rf-track-sun)" />
							</Card>
						</Grid>
						<Grid>
							<Card>
								<CardTitle>Top tracks</CardTitle>
								<DataTable
									columns={trackColumns}
									rows={l.topTracks}
									rowKey={(r) => r.libraryId ?? r.title}
									initialSort={{ key: "learners", dir: "desc" }}
									empty={<EmptyState title="No tracks started yet">Tracks show here once learners add them.</EmptyState>}
								/>
							</Card>
							<Card>
								<CardTitle hint="Learners who reached each step">Funnel</CardTitle>
								{l.funnel.length === 0 ? (
									<EmptyState title="No funnel yet">Steps appear once people sign up.</EmptyState>
								) : (
									<BarChart horizontal data={funnelBars(l.funnel)} name="Learners" labelFormat={(s) => s} />
								)}
							</Card>
						</Grid>
					</div>
				) : null}
			</Query>
		</>
	);
}

export function LearningPage() {
	return (
		<Suspense>
			<Body />
		</Suspense>
	);
}
