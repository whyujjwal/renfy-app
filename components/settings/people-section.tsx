"use client";
/**
 * Settings, People (hosted owner only): invite links and the people who
 * have joined. Talks to the gateway (/hosting-api/invites and /members).
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SettingsGroup, SettingsSection } from "./controls.tsx";
import { PLAN_LABELS, hostingCall, shortDate, type HostingInvite, type HostingInviteRequest, type HostingMember, type HostingPlan } from "./hosting-api.ts";

const usd = (n: number) => `$${n.toFixed(2)}`;
/** The owner's line under a member: this period's AI spend, in dollars. */
export function spendLine(m: Pick<HostingMember, "plan" | "budgetUsd" | "spentUsd" | "periodEnd">): string {
	if (m.budgetUsd === null) return `${PLAN_LABELS[m.plan]}. No limit. AI used so far: ${usd(m.spentUsd)}.`;
	const span = m.plan === "trial" ? "in the trial" : "this month";
	return `${PLAN_LABELS[m.plan]}. AI used ${span}: ${usd(m.spentUsd)} of ${usd(m.budgetUsd)}.`;
}

/** The owner's line for a member's public profile. */
export const profileLine = (m: Pick<HostingMember, "profileBlocked">): string => `Public profile: ${m.profileBlocked ? "off" : "on"}`;
export const profileAction = (m: Pick<HostingMember, "profileBlocked">): string => (m.profileBlocked ? "Allow public profile" : "Switch off public profile");

/** The title of the requests group: a quiet count only when something is waiting. */
export const requestsLabel = (n: number): string => (n > 0 ? `Requests to join (${n})` : "Requests to join");

/** People who asked for an invite on the sign-in site, newest first. Their text is shown as plain text. */
export function RequestList({ requests, busy, onInvite, onDismiss }: { requests: HostingInviteRequest[]; busy: boolean; onInvite: (r: HostingInviteRequest) => void; onDismiss: (r: HostingInviteRequest) => void }) {
	if (requests.length === 0) return <p className="text-sm text-muted-foreground">Nobody is waiting for an invite.</p>;
	return (
		<ul className="divide-y divide-border" aria-label="Invite requests">
			{requests.map((r) => (
				<li key={r.id} data-testid={`request-${r.id}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
					<span className="min-w-0 text-sm">
						<span className="break-words">{r.email}</span>
						{r.note && <span className="block break-words text-[13px] text-foreground">{r.note}</span>}
						<span className="block text-[13px] text-muted-foreground">Asked {shortDate(r.createdAt)}.</span>
					</span>
					<span className="flex items-center gap-2">
						<Button type="button" size="sm" disabled={busy} onClick={() => onInvite(r)}>Make invite</Button>
						<Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onDismiss(r)}>Dismiss</Button>
					</span>
				</li>
			))}
		</ul>
	);
}

const STATUS_WORDS: Record<HostingMember["status"], string> = {
	running: "Online now",
	starting: "Starting",
	stopped: "Away",
};

function CopyLink({ link, label = "Copy link" }: { link: string; label?: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<span className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
			<input readOnly value={link} aria-label="Link" onFocus={(e) => e.currentTarget.select()} className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 font-mono text-xs text-foreground" />
			<Button
				type="button"
				size="sm"
				variant="secondary"
				onClick={() => {
					void navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => {});
				}}
			>
				{copied ? "Copied" : label}
			</Button>
		</span>
	);
}

export function PeopleSection() {
	const [invites, setInvites] = useState<HostingInvite[]>([]);
	const [members, setMembers] = useState<HostingMember[]>([]);
	const [requests, setRequests] = useState<HostingInviteRequest[]>([]);
	const [forRequest, setForRequest] = useState<{ email: string; invite: HostingInvite } | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState("");
	const [fresh, setFresh] = useState<HostingInvite | null>(null);
	const [resetLink, setResetLink] = useState<{ id: string; link: string } | null>(null);
	const [confirmId, setConfirmId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const reload = useCallback(async () => {
		const [i, m, q] = await Promise.all([
			hostingCall<{ invites: HostingInvite[] }>("/invites"),
			hostingCall<{ members: HostingMember[] }>("/members"),
			hostingCall<{ requests: HostingInviteRequest[] }>("/invite-requests"),
		]);
		if (q.ok) setRequests(q.data.requests);
		if (i.ok) setInvites(i.data.invites);
		else setError(i.error);
		if (m.ok) setMembers(m.data.members);
		else setError(m.error);
	}, []);
	useEffect(() => {
		void reload();
	}, [reload]);

	async function run<T>(work: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>): Promise<T | undefined> {
		setBusy(true);
		setError(null);
		const r = await work();
		setBusy(false);
		if (!r.ok) {
			setError(r.error);
			return undefined;
		}
		return r.data;
	}

	async function createInvite() {
		const made = await run(() => hostingCall<HostingInvite>("/invites", { method: "POST", body: note.trim() ? { note: note.trim() } : {} }));
		if (made) {
			setFresh(made);
			setNote("");
			await reload();
		}
	}
	async function inviteRequest(r: HostingInviteRequest) {
		const made = await run(() => hostingCall<HostingInvite>(`/invite-requests/${encodeURIComponent(r.id)}/invite`, { method: "POST" }));
		if (made) setForRequest({ email: r.email, invite: made });
		await reload();
	}
	async function dismissRequest(r: HostingInviteRequest) {
		await run(() => hostingCall(`/invite-requests/${encodeURIComponent(r.id)}`, { method: "DELETE" }));
		await reload();
	}
	async function revoke(code: string) {
		await run(() => hostingCall(`/invites/${encodeURIComponent(code)}`, { method: "DELETE" }));
		if (fresh?.code === code) setFresh(null);
		await reload();
	}
	async function setDisabled(id: string, disabled: boolean) {
		await run(() => hostingCall(`/members/${encodeURIComponent(id)}`, { method: "PATCH", body: { disabled } }));
		await reload();
	}
	async function setProfileBlocked(id: string, profileBlocked: boolean) {
		await run(() => hostingCall(`/members/${encodeURIComponent(id)}`, { method: "PATCH", body: { profileBlocked } }));
		await reload();
	}
	async function setPlan(id: string, plan: HostingPlan) {
		await run(() => hostingCall(`/members/${id}`, { method: "PATCH", body: { plan } }));
		await reload();
	}
	async function reset(id: string) {
		const r = await run(() => hostingCall<{ link: string }>(`/members/${encodeURIComponent(id)}/reset`, { method: "POST" }));
		if (r) setResetLink({ id, link: r.link });
	}
	async function remove(id: string) {
		await run(() => hostingCall(`/members/${encodeURIComponent(id)}`, { method: "DELETE" }));
		setConfirmId(null);
		await reload();
	}

	const open = invites.filter((i) => !i.usedAt);
	return (
		<SettingsSection title="People" hint="Invite people to your Renfy and look after who has access." testid="section-people">
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			<SettingsGroup label="Invite someone" description="Make a link and send it to them. Each link works once." testid="group-invite">
				<form
					className="flex flex-col gap-2 sm:flex-row sm:items-center"
					onSubmit={(e) => {
						e.preventDefault();
						void createInvite();
					}}
				>
					<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Who is it for? (optional)" aria-label="Who the invite is for" className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-64" />
					<Button type="submit" size="sm" disabled={busy}>Make an invite link</Button>
				</form>
				{fresh && (
					<div data-testid="new-invite" className="mt-2 rounded-lg bg-muted/50 p-3">
						<p className="mb-2 text-sm">Send this link to {fresh.note || "them"}. It works until {shortDate(fresh.expiresAt)}.</p>
						<CopyLink link={fresh.link} />
					</div>
				)}
				{open.length > 0 && (
					<ul className="mt-2 divide-y divide-border" aria-label="Open invites">
						{open.map((i) => (
							<li key={i.code} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
								<span className="min-w-0 text-sm">
									{i.note || "Invite"}
									<span className="block text-[13px] text-muted-foreground">Made {shortDate(i.createdAt)}. Expires {shortDate(i.expiresAt)}.</span>
								</span>
								<Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void revoke(i.code)}>Cancel invite</Button>
							</li>
						))}
					</ul>
				)}
			</SettingsGroup>

			{(requests.length > 0 || forRequest) && (
				<SettingsGroup label={requestsLabel(requests.length)} description="People who asked for an invite on the sign-in page. Renfy sends nothing: make a link, then send it to them yourself." testid="group-requests">
					{forRequest && (
						<div data-testid="request-invite" className="mb-2 rounded-lg bg-muted/50 p-3">
							<p className="mb-2 break-words text-sm">Send this link to {forRequest.email}. It works once, until {shortDate(forRequest.invite.expiresAt)}.</p>
							<CopyLink link={forRequest.invite.link} />
						</div>
					)}
					<RequestList requests={requests} busy={busy} onInvite={(r) => void inviteRequest(r)} onDismiss={(r) => void dismissRequest(r)} />
				</SettingsGroup>
			)}

			<SettingsGroup label="Members" testid="group-members">
				{members.length === 0 && <p className="text-sm text-muted-foreground">Nobody has joined yet.</p>}
				<ul className="divide-y divide-border">
					{members.map((m) => (
						<li key={m.id} data-testid={`member-${m.id}`} className="py-3">
							<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
								<span className="min-w-0 text-sm sm:flex-1 sm:basis-64">
									{m.name || m.email}{m.role === "owner" && " (owner)"}
									<span className="block break-words text-[13px] text-muted-foreground">
										{m.email}. {m.disabled ? "Blocked" : STATUS_WORDS[m.status]}.
										{m.lastActiveAt ? ` Last here ${shortDate(m.lastActiveAt)}.` : ""}
									</span>
									<span data-testid={`plan-line-${m.id}`} className="block text-[13px] text-muted-foreground">{spendLine(m)}</span>
									<span data-testid={`profile-line-${m.id}`} className="block text-[13px] text-muted-foreground">{profileLine(m)}</span>
								</span>
								{m.role !== "owner" && (
									<span className="flex flex-wrap items-center gap-2">
										<select
											aria-label={`Plan for ${m.name || m.email}`}
											value={m.plan}
											disabled={busy}
											onChange={(e) => void setPlan(m.id, e.target.value as HostingPlan)}
											className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
										>
											{(Object.keys(PLAN_LABELS) as HostingPlan[]).map((p) => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
										</select>
										<Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void setDisabled(m.id, !m.disabled)}>
											{m.disabled ? "Let back in" : "Block"}
										</Button>
										<Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void setProfileBlocked(m.id, !m.profileBlocked)}>
											{profileAction(m)}
										</Button>
										<Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void reset(m.id)}>Reset password</Button>
										<Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setConfirmId(m.id)}>Remove</Button>
									</span>
								)}
							</div>
							{resetLink?.id === m.id && (
								<div className="mt-2 rounded-lg bg-muted/50 p-3">
									<p className="mb-2 text-sm">Send this link to {m.name || m.email}. It works once, for 24 hours.</p>
									<CopyLink link={resetLink.link} />
								</div>
							)}
							{confirmId === m.id && (
								<div role="alertdialog" aria-label="Remove this person" className="mt-2 rounded-lg border border-destructive/40 p-3">
									<p className="text-sm">Remove {m.name || m.email}? This deletes all their tracks and sessions for good. It can’t be undone.</p>
									<div className="mt-2 flex gap-2">
										<Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => void remove(m.id)}>Delete their account</Button>
										<Button type="button" size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Keep them</Button>
									</div>
								</div>
							)}
						</li>
					))}
				</ul>
			</SettingsGroup>
		</SettingsSection>
	);
}
