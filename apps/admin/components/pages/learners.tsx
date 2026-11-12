"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useEndpoint } from "@renfy/client/react";
import type { AdminUserRow } from "@renfy/core/contract";
import { DataTable, type Column } from "@/components/charts";
import { Button, Card, Chip, EmptyState, PageHeader, Query } from "@/components/ui";
import { dateTime, planName, usd } from "@/lib/format";
import { humanize } from "./logic";
import { fieldClass } from "./shared";

const PLANS = ["free", "trial", "steady", "daily", "own_key", "unlimited"] as const;

const columns: Column<AdminUserRow>[] = [
	{
		key: "name",
		header: "Learner",
		sort: (r) => r.email,
		render: (r) => (
			<Link href={`/learners/${r.id}`} className="block max-w-64 hover:underline">
				<span className="block truncate font-medium">{r.name || r.email}</span>
				<span className="block truncate text-sm text-muted-foreground">{r.email}</span>
			</Link>
		),
	},
	{ key: "plan", header: "Plan", sort: (r) => r.plan, render: (r) => <Chip>{planName(r.plan)}</Chip> },
	{
		key: "status",
		header: "Status",
		sort: (r) => (r.banned ? "banned" : r.status),
		render: (r) => (r.banned ? <Chip tone="bad">Banned</Chip> : r.role === "admin" ? <Chip tone="brand">Admin</Chip> : <span className="text-muted-foreground">{humanize(r.status)}</span>),
	},
	{ key: "createdAt", header: "Joined", sort: (r) => r.createdAt, render: (r) => dateTime(r.createdAt) },
	{ key: "lastActiveAt", header: "Last active", sort: (r) => r.lastActiveAt ?? "", render: (r) => dateTime(r.lastActiveAt) },
	{ key: "usdThisPeriod", header: "AI cost this period", sort: (r) => r.usdThisPeriod, align: "right", render: (r) => usd(r.usdThisPeriod) },
];

export function LearnersPage() {
	const [text, setText] = useState("");
	const [q, setQ] = useState("");
	const [plan, setPlan] = useState("");
	// Cursor stack: pages[i] is the cursor that opens page i (the first is empty).
	const [pages, setPages] = useState<string[]>([""]);
	useEffect(() => {
		const t = setTimeout(() => setQ(text.trim()), 300);
		return () => clearTimeout(t);
	}, [text]);
	useEffect(() => setPages([""]), [q, plan]);

	const page = pages.length - 1;
	const cursor = pages[page] || undefined;
	const query = useEndpoint("adminUsers", { query: { q: q || undefined, plan: plan || undefined, cursor } }, { placeholderData: (prev) => prev });
	const items = query.data?.items ?? [];
	const next = query.data?.nextCursor ?? null;
	const filtered = q !== "" || plan !== "";

	return (
		<>
			<PageHeader title="Learners">Everyone who has signed up. Open a row to see more or change an account.</PageHeader>
			<Card>
				<div className="mb-4 flex flex-wrap gap-2">
					<label className="min-w-0 flex-1 basis-56">
						<span className="sr-only">Search by name or email</span>
						<input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name or email" className={`${fieldClass} w-full`} />
					</label>
					<label>
						<span className="sr-only">Plan</span>
						<select value={plan} onChange={(e) => setPlan(e.target.value)} className={`${fieldClass} w-full sm:w-44`}>
							<option value="">All plans</option>
							{PLANS.map((p) => (
								<option key={p} value={p}>
									{planName(p)}
								</option>
							))}
						</select>
					</label>
				</div>
				<Query query={query}>
					<DataTable
						columns={columns}
						rows={items}
						rowKey={(r) => r.id}
						empty={
							filtered ? (
								<EmptyState title="Nobody matches">Try a different name, email or plan.</EmptyState>
							) : (
								<EmptyState title="No learners yet">People show here once they sign up.</EmptyState>
							)
						}
					/>
					{items.length > 0 ? (
						<div className="mt-4 flex items-center justify-between gap-3">
							<Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPages((p) => p.slice(0, -1))}>
								Previous
							</Button>
							<span className="text-sm text-muted-foreground">Page {page + 1}</span>
							<Button variant="secondary" size="sm" disabled={!next} onClick={() => next && setPages((p) => [...p, next])}>
								Next
							</Button>
						</div>
					) : null}
				</Query>
			</Card>
		</>
	);
}
