"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { AdminPatchUserBody, AdminUserDetail } from "@renfy/core/contract";
import type { z } from "zod";
import { Stat, StatList } from "@/components/charts";
import { Button, Card, CardTitle, Chip, EmptyState, PageHeader, Query } from "@/components/ui";
import { dateTime, int, planName, usd } from "@/lib/format";
import { describePatch, humanize, platformName, propsSummary } from "./logic";
import { ConfirmDialog, fieldClass, Grid } from "./shared";

type Patch = z.input<typeof AdminPatchUserBody>;
const PLANS = ["free", "trial", "steady", "daily", "own_key", "unlimited"] as const;

function Budget({ u }: { u: AdminUserDetail }) {
	const b = u.budget;
	return (
		<StatList>
			<Stat label="Plan" value={planName(u.plan)} />
			<Stat label="Tutoring used" value={b.percentUsed === null ? "No limit" : `${b.percentUsed}%`} />
			<Stat label="State" value={humanize(b.state)} />
			<Stat label="Budget this period" value={u.budgetUsd === null ? "No limit" : usd(u.budgetUsd)} />
			<Stat label="AI cost this period" value={usd(u.usdThisPeriod)} />
			{b.comesBack ? <Stat label="Refills on" value={b.comesBack} /> : null}
			{b.trialEnds ? <Stat label="Trial ends" value={b.trialEnds} /> : null}
		</StatList>
	);
}

function Controls({ u }: { u: AdminUserDetail }) {
	const [plan, setPlan] = useState<string>(u.plan);
	const [pending, setPending] = useState<Patch | null>(null);
	const mutation = useMutation(useMutate("adminPatchUser", { invalidates: ["adminUser", "adminUsers"] }));
	const who = u.name || u.email;
	const info = pending ? describePatch(pending, who) : null;
	const ask = (p: Patch) => {
		mutation.reset();
		setPending(p);
	};
	return (
		<Card>
			<CardTitle>Controls</CardTitle>
			<div className="space-y-4">
				<div className="flex flex-wrap items-end gap-2">
					<label className="min-w-0 flex-1 basis-40">
						<span className="mb-1 block text-sm text-muted-foreground">Plan</span>
						<select value={plan} onChange={(e) => setPlan(e.target.value)} className={`${fieldClass} w-full`}>
							{PLANS.map((p) => (
								<option key={p} value={p}>
									{planName(p)}
								</option>
							))}
						</select>
					</label>
					<Button variant="secondary" disabled={plan === u.plan} onClick={() => ask({ plan: plan as (typeof PLANS)[number] })}>
						Change plan
					</Button>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button variant="secondary" onClick={() => ask({ role: u.role === "admin" ? "learner" : "admin" })}>
						{u.role === "admin" ? "Remove admin" : "Make admin"}
					</Button>
					<Button variant={u.banned ? "secondary" : "destructive"} onClick={() => ask({ banned: !u.banned })}>
						{u.banned ? "Unban" : "Ban"}
					</Button>
					<Button variant="secondary" onClick={() => ask({ profileBlocked: true })}>
						Block profile
					</Button>
					<Button variant="ghost" onClick={() => ask({ profileBlocked: false })}>
						Unblock profile
					</Button>
				</div>
			</div>
			{pending && info ? (
				<ConfirmDialog
					title={info.title}
					action={info.action}
					destructive={info.destructive}
					busy={mutation.isPending}
					error={mutation.isError ? (mutation.error instanceof Error ? mutation.error.message : "That did not save. Try again.") : null}
					onCancel={() => setPending(null)}
					onConfirm={() => mutation.mutate({ params: { id: u.id }, body: pending }, { onSuccess: () => setPending(null) })}
				>
					{info.body}
				</ConfirmDialog>
			) : null}
		</Card>
	);
}

export function LearnerDetailPage({ id }: { id: string }) {
	const q = useEndpoint("adminUser", { params: { id } });
	const u = q.data;
	return (
		<>
			<p className="mb-3 text-base">
				<Link href="/learners" className="text-muted-foreground hover:text-foreground">
					Back to learners
				</Link>
			</p>
			<Query query={q}>
				{u ? (
					<div className="space-y-4">
						<PageHeader title={u.name || u.email}>{u.email}</PageHeader>
						<div className="-mt-3 flex flex-wrap gap-2">
							<Chip>{planName(u.plan)}</Chip>
							{u.role === "admin" ? <Chip tone="brand">Admin</Chip> : null}
							{u.banned ? <Chip tone="bad">Banned</Chip> : null}
						</div>
						<Grid>
							<Card>
								<CardTitle>Account</CardTitle>
								<StatList>
									<Stat label="Joined" value={dateTime(u.createdAt)} />
									<Stat label="Last active" value={dateTime(u.lastActiveAt)} />
									<Stat label="Time zone" value={u.timeZone} />
									<Stat label="Status" value={u.banned ? "Banned" : humanize(u.status)} />
								</StatList>
							</Card>
							<Card>
								<CardTitle>Budget</CardTitle>
								<Budget u={u} />
							</Card>
							<Card>
								<CardTitle>Tracks</CardTitle>
								{u.tracks.length === 0 ? (
									<EmptyState title="No tracks">This learner has not added a track yet.</EmptyState>
								) : (
									<ul className="space-y-3">
										{u.tracks.map((t) => (
											<li key={t.id}>
												<div className="flex items-baseline justify-between gap-3">
													<span className="min-w-0 truncate">{t.title}</span>
													<span className="tabular shrink-0 text-sm text-muted-foreground">
														{int(t.done)} of {int(t.total)}
													</span>
												</div>
												<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary" role="presentation">
													<div className="h-full rounded-full bg-primary" style={{ width: `${t.total ? Math.min(100, (t.done / t.total) * 100) : 0}%` }} />
												</div>
											</li>
										))}
									</ul>
								)}
							</Card>
							<Controls u={u} />
						</Grid>
						<Card>
							<CardTitle hint={u.events.length ? `Latest ${u.events.length}` : undefined}>Timeline</CardTitle>
							{u.events.length === 0 ? (
								<EmptyState title="Nothing yet">Activity shows here once this learner uses Renfy.</EmptyState>
							) : (
								<ol className="divide-y divide-border">
									{u.events.map((e) => (
										<li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0">
											<span className="tabular w-36 shrink-0 text-sm text-muted-foreground">{dateTime(e.at)}</span>
											<span className="font-medium">{humanize(e.name)}</span>
											<span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{propsSummary(e.props)}</span>
											<span className="text-sm text-muted-foreground">{platformName(e.platform)}</span>
										</li>
									))}
								</ol>
							)}
						</Card>
					</div>
				) : null}
			</Query>
		</>
	);
}
