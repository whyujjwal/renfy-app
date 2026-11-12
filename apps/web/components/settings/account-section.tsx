"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useMutate } from "@renfy/client/react";
import type { Me } from "@renfy/core/contract";
import { Button, Dialog, Field, Input } from "@/components/ui";
import { authClient, signOut } from "@/lib/auth-client";
import { authMessage } from "@/lib/auth-errors";
import { confirmsDelete, DELETE_PHRASE, errorText, passwordProblem } from "./helpers";
import { useSaveSettings } from "./use-save";
import { Panel, Status } from "./ui";

export function AccountSection({ me }: { me: Me }) {
	return (
		<div className="space-y-4">
			<NamePanel me={me} />
			<PasswordPanel />
			<LeavePanel email={me.user.email} />
		</div>
	);
}

function NamePanel({ me }: { me: Me }) {
	const { save, saved, error, busy } = useSaveSettings();
	const [name, setName] = useState(me.user.name);
	const trimmed = name.trim();
	return (
		<Panel title="Your details">
			<form
				className="space-y-4"
				onSubmit={(e) => {
					e.preventDefault();
					if (trimmed) void save({ name: trimmed });
				}}
			>
				<Field label="Your name" hint="Shown in the menu and on your profile if you do not set a display name there.">
					{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" required />}
				</Field>
				<Field label="Email" hint="This is the address you sign in with.">
					{(p) => <Input {...p} value={me.user.email} readOnly disabled />}
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" disabled={busy || !trimmed || trimmed === me.user.name}>
						Save name
					</Button>
					<Status saved={saved} error={error} />
				</div>
			</form>
		</Panel>
	);
}

function PasswordPanel() {
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState(false);

	async function submit(e: FormEvent) {
		e.preventDefault();
		setDone(false);
		const problem = passwordProblem(current, next);
		if (problem) {
			setError(problem);
			return;
		}
		setBusy(true);
		setError(null);
		try {
			const res = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
			if (res.error) {
				setError(authMessage(res.error, "That did not work. Check your current password and try again."));
				return;
			}
			setCurrent("");
			setNext("");
			setDone(true);
		} catch {
			setError(authMessage(null));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Panel title="Password" intro="Changing it signs you out of your other devices.">
			<form className="space-y-4" onSubmit={submit}>
				<Field label="Current password">{(p) => <Input {...p} type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />}</Field>
				<Field label="New password" hint="At least 10 characters.">
					{(p) => <Input {...p} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />}
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" disabled={busy}>
						{busy ? "Changing" : "Change password"}
					</Button>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : (
						<p role="status" className="text-sm text-muted-foreground">
							{done ? "Your password is changed." : ""}
						</p>
					)}
				</div>
			</form>
		</Panel>
	);
}

function LeavePanel({ email }: { email: string }) {
	const router = useRouter();
	const qc = useQueryClient();
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [error, setError] = useState<string | null>(null);
	const del = useMutation(useMutate("deleteAccount"));

	async function leave() {
		await signOut();
		qc.clear();
		router.replace("/sign-in");
	}

	async function remove() {
		setError(null);
		try {
			await del.mutateAsync({});
			qc.clear();
			try {
				await signOut();
			} catch {
				// the account is gone; the session goes with it
			}
			router.replace("/");
		} catch (e) {
			setError(errorText(e, "Your account could not be deleted. Please try again."));
		}
	}

	return (
		<Panel title="Sign out or leave">
			<div className="flex flex-wrap items-center gap-3">
				<Button variant="secondary" onClick={() => void leave()}>
					<LogOut /> Sign out
				</Button>
				<p className="text-sm text-muted-foreground">{`Signed in as ${email}.`}</p>
			</div>
			<div className="border-t border-border pt-4">
				<h3 className="text-lg font-semibold">Delete your account</h3>
				<p className="mt-1 text-base text-muted-foreground">This removes your tracks, takeaways, chats and profile for good. It cannot be undone. You can download everything first, under Your data.</p>
				<Button variant="destructive" className="mt-3" onClick={() => { setTyped(""); setError(null); setOpen(true); }}>
					Delete my account
				</Button>
			</div>
			<Dialog open={open} onClose={() => (del.isPending ? undefined : setOpen(false))} title="Delete your account" description="This cannot be undone.">
				<form
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						if (confirmsDelete(typed)) void remove();
					}}
				>
					<Field label={`Type "${DELETE_PHRASE}" to confirm`}>
						{(p) => <Input {...p} data-autofocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />}
					</Field>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : null}
					<div className="flex flex-wrap justify-end gap-3">
						<Button variant="secondary" onClick={() => setOpen(false)} disabled={del.isPending}>
							Keep my account
						</Button>
						<Button type="submit" variant="destructive" disabled={!confirmsDelete(typed) || del.isPending}>
							{del.isPending ? "Deleting" : "Delete for good"}
						</Button>
					</div>
				</form>
			</Dialog>
		</Panel>
	);
}
