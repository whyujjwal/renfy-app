"use client";

import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { Button, Card, CardTitle, Chip, EmptyState, ErrorNote, PageHeader, Query } from "@/components/ui";
import { dateTime } from "@/lib/format";

export function InvitesPage() {
	const q = useEndpoint("adminInviteRequests");
	const handle = useMutation(useMutate("adminHandleInviteRequest", { invalidates: ["adminInviteRequests"] }));
	const items = q.data ?? [];
	const open = items.filter((i) => i.status === "open");
	const done = items.filter((i) => i.status !== "open");
	return (
		<>
			<PageHeader title="Invite requests">People who asked for a place while sign-ups are closed.</PageHeader>
			<Query query={q}>
				<div className="space-y-4">
					{handle.isError ? <ErrorNote>{handle.error instanceof Error ? handle.error.message : "That did not save. Try again."}</ErrorNote> : null}
					<Card>
						<CardTitle hint={open.length ? `${open.length} waiting` : undefined}>Waiting</CardTitle>
						{open.length === 0 ? (
							<EmptyState title="Nobody is waiting">New requests show here.</EmptyState>
						) : (
							<ul className="divide-y divide-border">
								{open.map((r) => (
									<li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
										<div className="min-w-0 flex-1 basis-60">
											<p className="truncate font-medium">{r.email}</p>
											<p className="text-sm text-muted-foreground">{dateTime(r.createdAt)}</p>
											{r.note ? <p className="mt-1 max-w-[60ch] text-base">{r.note}</p> : null}
										</div>
										<div className="flex gap-2">
											<Button size="sm" disabled={handle.isPending} onClick={() => handle.mutate({ params: { id: r.id }, body: { status: "invited" } })}>
												Mark invited
											</Button>
											<Button size="sm" variant="secondary" disabled={handle.isPending} onClick={() => handle.mutate({ params: { id: r.id }, body: { status: "dismissed" } })}>
												Dismiss
											</Button>
										</div>
									</li>
								))}
							</ul>
						)}
					</Card>
					{done.length > 0 ? (
						<Card>
							<CardTitle>Handled</CardTitle>
							<ul className="divide-y divide-border">
								{done.map((r) => (
									<li key={r.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
										<span className="min-w-0 flex-1 truncate">{r.email}</span>
										<span className="hidden text-sm text-muted-foreground sm:inline">{dateTime(r.createdAt)}</span>
										<Chip tone={r.status === "invited" ? "good" : "neutral"}>{r.status === "invited" ? "Invited" : "Dismissed"}</Chip>
									</li>
								))}
							</ul>
						</Card>
					) : null}
				</div>
			</Query>
		</>
	);
}
