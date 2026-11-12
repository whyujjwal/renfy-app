"use client";

import { Suspense } from "react";
import { useEndpoint } from "@renfy/client/react";
import { BarChart, Donut, LineChart, Stat, StatList } from "@/components/charts";
import { Card, CardTitle, PageHeader, Query } from "@/components/ui";
import { int, pct, usd } from "@/lib/format";
import { mean, platformName, sum, toSlices, planName } from "./logic";
import { Grid, useDays } from "./shared";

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
