"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useEndpoint } from "@renfy/client/react";
import type { AdminCosts } from "@renfy/core/contract";
import { BarChart, DataTable, Donut, LineChart, type Column } from "@/components/charts";
import { Card, CardTitle, Chip, EmptyState, PageHeader, Query } from "@/components/ui";
import { planName, usd } from "@/lib/format";
import { sum, toSlices, workName } from "./logic";
import { Grid, useDays } from "./shared";

type LearnerRow = AdminCosts["topLearners"][number];

const columns: Column<LearnerRow>[] = [
	{
		key: "email",
		header: "Learner",
		sort: (r) => r.email,
		render: (r) => (
			<Link href={`/learners/${r.userId}`} className="text-primary hover:underline">
				{r.email}
			</Link>
		),
	},
	{ key: "plan", header: "Plan", sort: (r) => r.plan, render: (r) => <Chip>{planName(r.plan)}</Chip> },
	{ key: "usd", header: "Cost", sort: (r) => r.usd, align: "right", render: (r) => usd(r.usd) },
];

function Body() {
	const days = useDays();
	const q = useEndpoint("adminCosts", { query: { days } });
	const c = q.data;
	return (
		<>
			<PageHeader title="AI costs">What tutoring costs, by day, plan and kind of work. Learners on their own key are left out of the totals.</PageHeader>
			<Query query={q}>
				{c ? (
					<div className="space-y-4">
						<Card>
							<CardTitle hint={`${usd(sum(c.byDay))} in ${days} days`}>Cost by day</CardTitle>
							<LineChart series={[{ name: "AI cost", data: c.byDay, color: "var(--rf-track-coral)" }]} format={usd} />
						</Card>
						<Grid>
							<Card>
								<CardTitle>By plan</CardTitle>
								<BarChart horizontal height={160} data={toSlices(c.byPlan, planName).map((s) => ({ label: s.name, value: s.value }))} format={usd} name="Cost" labelFormat={(s) => s} />
							</Card>
							<Card>
								<CardTitle>By kind of work</CardTitle>
								<Donut data={toSlices(c.byWork, workName)} format={usd} />
							</Card>
						</Grid>
						<Card>
							<CardTitle>Top learners by cost</CardTitle>
							<DataTable
								columns={columns}
								rows={c.topLearners}
								rowKey={(r) => r.userId}
								initialSort={{ key: "usd", dir: "desc" }}
								empty={<EmptyState title="No AI cost yet">Costs show here once learners use the tutor.</EmptyState>}
							/>
						</Card>
					</div>
				) : null}
			</Query>
		</>
	);
}

export function CostsPage() {
	return (
		<Suspense>
			<Body />
		</Suspense>
	);
}
