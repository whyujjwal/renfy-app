"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useEndpoint } from "@renfy/client/react";
import type { AdminOverview } from "@renfy/core/contract";
import { BarChart, DataTable, Donut, LineChart, Stat, StatList, type Column } from "@/components/charts";
import { Card, CardTitle, EmptyState, PageHeader, Query } from "@/components/ui";
import { int, pct, usd } from "@/lib/format";
import { mean, mediumName, platformName, shareOf, sourceName, sum, toSlices, planName } from "./logic";
import { Grid, useDays } from "./shared";

type SourceRow = AdminOverview["signupSources"][number];

const SOURCE_COLUMNS: Column<SourceRow>[] = [
	{ key: "source", header: "Source", render: (r) => <span className="font-medium">{sourceName(r.source)}</span>, sort: (r) => r.source },
	{ key: "medium", header: "Kind", render: (r) => <span className="text-muted-foreground">{mediumName(r.medium)}</span>, sort: (r) => r.medium },
	{ key: "signups", header: "Sign-ups", align: "right", render: (r) => int(r.signups), sort: (r) => r.signups },
	{ key: "activated", header: "Finished a section", align: "right", render: (r) => `${int(r.activated)} (${pct(shareOf(r.activated, r.signups))})`, sort: (r) => r.activated },
	{ key: "paying", header: "Paying now", align: "right", render: (r) => `${int(r.paying)} (${pct(shareOf(r.paying, r.signups))})`, sort: (r) => r.paying },
];

function Body() {
	const days = useDays();
	const q = useEndpoint("adminOverview", { query: { days } });
	const o = q.data;
	return (
		<>
			<PageHeader title="Overview">How Renfy is doing over the last {days} days.</PageHeader>
			<Query query={q}>
				{o ? (
					<div className="space-y-4">
						<Grid>
							<Card>
								<CardTitle>Learners</CardTitle>
								<StatList>
									<Stat label="All learners" value={int(o.totals.learners)} />
									<Stat label={`New in ${days} days`} value={int(o.totals.newLearners)} />
									<Stat label="Active today" value={int(o.totals.activeToday)} />
									<Stat label="Active this week" value={int(o.totals.activeThisWeek)} />
									<Stat label="Activation (first section in a week)" value={pct(o.activationRate)} />
								</StatList>
							</Card>
							<Card>
								<CardTitle>Money</CardTitle>
								<StatList>
									<Stat label="Paying learners" value={int(o.totals.payingLearners)} />
									<Stat label="Monthly revenue" value={o.totals.revenueUsd === null ? "Payments not on" : usd(o.totals.revenueUsd)} />
									<Stat label={`AI cost in ${days} days`} value={usd(o.totals.aiCostUsd)} />
									<Stat label="AI cost per day" value={usd(mean(o.aiCostUsd))} />
									<Stat label="Sets completed" value={int(sum(o.setsCompleted))} />
								</StatList>
							</Card>
						</Grid>
						<Card aria-label="Community tracks">
							<CardTitle hint={<Link href="/community" className="text-primary hover:underline">Open the review page</Link>}>Community tracks</CardTitle>
							<StatList>
								<Stat label="Waiting for review" value={int(o.community.waiting)} />
								<Stat label="Shared now" value={int(o.community.approved)} />
								<Stat label="Shared and reported" value={int(o.community.reported)} />
							</StatList>
						</Card>
						<Card>
							<CardTitle hint="Which channels bring learners who stay and pay">Where sign-ups come from</CardTitle>
							<DataTable
								columns={SOURCE_COLUMNS}
								rows={o.signupSources ?? []}
								rowKey={(r) => `${r.source}|${r.medium}`}
								initialSort={{ key: "signups", dir: "desc" }}
								empty={<EmptyState title="No sign-ups in this range">Sources show up here as people join from the web.</EmptyState>}
							/>
						</Card>
						<Grid>
							<Card>
								<CardTitle hint={`${int(sum(o.signups))} in total`}>Sign-ups</CardTitle>
								<BarChart data={o.signups} name="Sign-ups" />
							</Card>
							<Card>
								<CardTitle>Daily active learners</CardTitle>
								<LineChart series={[{ name: "Active learners", data: o.dailyActive }]} />
							</Card>
							<Card>
								<CardTitle>Sets completed</CardTitle>
								<BarChart data={o.setsCompleted} name="Sets completed" color="var(--rf-track-mint)" />
							</Card>
							<Card>
								<CardTitle>AI cost</CardTitle>
								<LineChart series={[{ name: "AI cost", data: o.aiCostUsd, color: "var(--rf-track-coral)" }]} format={usd} />
							</Card>
							<Card>
								<CardTitle>Plan mix</CardTitle>
								<Donut data={toSlices(o.planMix, planName)} />
							</Card>
							<Card>
								<CardTitle>Where people learn</CardTitle>
								<Donut data={toSlices(o.platforms, platformName)} />
							</Card>
						</Grid>
					</div>
				) : null}
			</Query>
		</>
	);
}

export function OverviewPage() {
	return (
		<Suspense>
			<Body />
		</Suspense>
	);
}
