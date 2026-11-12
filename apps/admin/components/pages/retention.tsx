"use client";

import { Suspense } from "react";
import { useEndpoint } from "@renfy/client/react";
import { Card, CardTitle, EmptyState, PageHeader, Query } from "@/components/ui";
import { pct } from "@/lib/format";
import { cohortAverage, shadePercent, weekLabel } from "./logic";
import { useDays } from "./shared";

function Cell({ share }: { share: number | undefined }) {
	if (share === undefined) return <td className="p-0.5" />;
	return (
		<td className="p-0.5">
			<div
				className="tabular grid h-9 min-w-12 place-items-center rounded-lg text-sm"
				style={{ background: `color-mix(in srgb, var(--rf-primary) ${shadePercent(share)}%, var(--rf-card))` }}
			>
				{pct(share)}
			</div>
		</td>
	);
}

function Body() {
	const days = useDays();
	const q = useEndpoint("adminRetention", { query: { days } });
	const cohorts = q.data?.cohorts ?? [];
	const weeks = Math.max(0, ...cohorts.map((c) => c.retained.length));
	const avg = cohortAverage(cohorts);
	return (
		<>
			<PageHeader title="Retention">Of the people who signed up in a week, how many came back in each week after.</PageHeader>
			<Query query={q}>
				<Card>
					<CardTitle hint="Darker means more came back">Cohorts by sign-up week</CardTitle>
					{cohorts.length === 0 ? (
						<EmptyState title="No cohorts yet">Once people sign up, each week of sign-ups gets a row here.</EmptyState>
					) : (
						<div className="-mx-1 overflow-x-auto px-1">
							<table className="w-full min-w-max border-collapse text-base">
								<thead>
									<tr className="text-left text-sm text-muted-foreground">
										<th scope="col" className="py-2 pr-4 font-medium">
											Signed up
										</th>
										<th scope="col" className="py-2 pr-4 text-right font-medium">
											Learners
										</th>
										{Array.from({ length: weeks }, (_, k) => (
											<th key={k} scope="col" className="px-0.5 py-2 text-center font-medium">
												{k === 0 ? "Week 0" : `Week ${k}`}
											</th>
										))}
									</tr>
								</thead>
								<tbody>
									{cohorts.map((c) => (
										<tr key={c.week}>
											<th scope="row" className="whitespace-nowrap py-0.5 pr-4 text-left font-normal">
												{weekLabel(c.week)}
											</th>
											<td className="tabular py-0.5 pr-4 text-right text-muted-foreground">{c.size}</td>
											{Array.from({ length: weeks }, (_, k) => (
												<Cell key={k} share={c.retained[k]} />
											))}
										</tr>
									))}
									<tr className="border-t border-border">
										<th scope="row" className="py-2 pr-4 text-left font-medium">
											Average
										</th>
										<td />
										{Array.from({ length: weeks }, (_, k) => (
											<td key={k} className="tabular px-0.5 py-2 text-center text-sm font-medium">
												{avg[k] === null || avg[k] === undefined ? "" : pct(avg[k]!)}
											</td>
										))}
									</tr>
								</tbody>
							</table>
						</div>
					)}
				</Card>
			</Query>
		</>
	);
}

export function RetentionPage() {
	return (
		<Suspense>
			<Body />
		</Suspense>
	);
}
