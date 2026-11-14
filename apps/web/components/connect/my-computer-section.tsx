"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ConnectDeviceView, CreatedConnectDevice } from "@renfy/core/connect";
import { Button, Chip, Dialog, EmptyState, Equipment, Field, Input, Spinner } from "@/components/ui";
import { errorText } from "@/components/settings/helpers";
import { Panel } from "@/components/settings/ui";
import { CommandBlock } from "./command-block";
import { lastSeenText, summarize } from "@renfy/core/connect-status";
import { setupCommands, tokenProblem } from "./model";

/** `site` is this site's own address: the pairing command names it when the page is drawn on the server. */
export function MyComputerSection({ site }: { site: string }) {
	const devices = useEndpoint("connectDevices", {}, { refetchInterval: 15_000 });
	// Only to say whether the tutor can use the computer on this plan; the section works without it.
	const plan = useEndpoint("connections");
	const [creating, setCreating] = useState(false);
	const [revoking, setRevoking] = useState<ConnectDeviceView | null>(null);

	if (devices.isPending) {
		return (
			<div className="flex min-h-64 justify-center py-16">
				<Spinner className="size-6" />
			</div>
		);
	}
	if (devices.isError || !devices.data) {
		return (
			<EmptyState title="Your computers could not load" action={<Button onClick={() => void devices.refetch()}>Try again</Button>}>
				Check your connection, then try again. Nothing was changed.
			</EmptyState>
		);
	}
	const list = devices.data;
	const summary = summarize(list);
	const origin = typeof window === "undefined" ? site : window.location.origin;
	const cmd = setupCommands(origin);

	return (
		<div className="space-y-4">
			<Panel title="What Connect does">
				<div className="max-w-[70ch] space-y-2 text-base">
					<p>Renfy Connect is a small program you run on your own computer. It lets Renfy use the AI models you already have there, such as your ChatGPT or GitHub Copilot plan, Claude Code, or a local model.</p>
					<p>It only passes model requests back and forth. It never runs commands, opens files or changes anything on your computer for Renfy, and your sign-ins stay on your computer. Renfy never sees them.</p>
					<p className="text-muted-foreground">This works only while the program is running.</p>
				</div>
			</Panel>

			<Panel title="Status">
				{list.length === 0 ? (
					<p className="text-base text-muted-foreground">No computer is paired yet. Create a device token below to start.</p>
				) : (
					<div className="space-y-3">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
							<Chip tone={summary.online ? "success" : "neutral"}>{summary.online ? "Online" : "Offline"}</Chip>
							<span className="text-base text-muted-foreground">Last seen {lastSeenText(summary.lastSeen, new Date()).toLowerCase()}</span>
						</div>
						{summary.online ? (
							summary.providers.length ? (
								<ul className="space-y-2">
									{summary.providers.map((p) => (
										<li key={p.id} className="text-base">
											<span className="font-medium">{p.label}</span>
											<span className="block max-w-[70ch] break-words text-muted-foreground">{p.models.map((m) => m.name).join(", ")}</span>
										</li>
									))}
								</ul>
							) : (
								<p className="text-base text-muted-foreground">Connected, but no models are ready. Sign in to a provider, then check again.</p>
							)
						) : (
							<p className="max-w-[70ch] text-base text-muted-foreground">Start the program on your computer with the last command in the steps below, and leave it running.</p>
						)}
						{summary.online ? <PickModels enabled={typeof plan.data?.enabled === "boolean" ? plan.data.enabled : null} /> : null}
					</div>
				)}
			</Panel>

			<Panel title="Set it up" intro="Do these once. Until Connect is packaged, it runs from the Renfy folder with pnpm.">
				<ol className="space-y-5">
					<Step n={1} title="Install the program" help="Run this in the Renfy folder.">
						<CommandBlock label="Install" text={cmd.install} />
					</Step>
					<Step n={2} title="Sign in to a subscription" help="Your browser opens. The sign-in is saved on your computer only. Use copilot or grok in place of chatgpt, or skip this to use Claude Code or a local model.">
						<CommandBlock label="Sign in" text={cmd.login} />
					</Step>
					<Step n={3} title="Pair it with Renfy" help="Paste the device token when it asks. Make one in the list below.">
						<CommandBlock label="Pair" text={cmd.pair} />
					</Step>
					<Step n={4} title="Start it" help="Leave this window open while you use Renfy. Press Ctrl+C to stop.">
						<CommandBlock label="Start" text={cmd.run} />
					</Step>
				</ol>
			</Panel>

			<Panel title="Your computers" intro="Each computer has its own token. You can pair up to five.">
				{list.length === 0 ? (
					<EmptyState equipment={<Equipment kind="cube" size={80} />} title="No computer paired" action={<Button onClick={() => setCreating(true)}>Create a device token</Button>}>
						Pair a computer to use your own subscriptions and local models in Renfy.
					</EmptyState>
				) : (
					<>
						<ul className="divide-y divide-border">
							{list.map((d) => (
								<li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
									<div className="min-w-0">
										<p className="truncate text-lg font-medium">{d.name}</p>
										<p className="text-base text-muted-foreground">
											{d.online ? "Online" : "Offline"}. Last seen {lastSeenText(d.lastUsedAt, new Date()).toLowerCase()}.
										</p>
									</div>
									<Button variant="secondary" aria-label={`Revoke ${d.name}`} onClick={() => setRevoking(d)}>
										Revoke
									</Button>
								</li>
							))}
						</ul>
						<div>
							<Button variant="secondary" onClick={() => setCreating(true)} disabled={list.length >= 5}>
								<Plus /> Create a device token
							</Button>
							<p className="mt-2 text-sm text-muted-foreground">{list.length >= 5 ? "You have five computers. Revoke one to add another." : "A token is shown once, when you create it."}</p>
						</div>
					</>
				)}
			</Panel>

			<CreateDialog open={creating} onClose={() => setCreating(false)} />
			<RevokeDialog device={revoking} onClose={() => setRevoking(null)} />
		</div>
	);
}

/** Once a computer is online: the next step is to pick its models, or why that is not open on this plan. */
function PickModels({ enabled }: { enabled: boolean | null }) {
	const link = "text-primary underline-offset-4 hover:underline";
	if (enabled === null) return null;
	return enabled ? (
		<div className="max-w-[70ch] space-y-1 rounded-xl bg-secondary p-3">
			<p className="text-base">Your computer is ready. You can now pick its models for Strong and Cheap, and for each chat.</p>
			<Link href="/settings/connections" className={`${link} inline-block text-base`}>
				Choose its models in Connections
			</Link>
		</div>
	) : (
		<div className="max-w-[70ch] space-y-1 rounded-xl bg-secondary p-3">
			<p className="text-base">Your plan uses Renfy&apos;s Claude, so the tutor does not use this computer. The Your own AI plan lets you pick its models.</p>
			<Link href="/settings/billing" className={`${link} inline-block text-base`}>
				See the plans
			</Link>
		</div>
	);
}

function Step({ n, title, help, children }: { n: number; title: string; help: string; children: React.ReactNode }) {
	return (
		<li className="flex gap-3">
			<span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-base font-medium text-primary">
				{n}
			</span>
			<div className="min-w-0 flex-1 space-y-2">
				<div>
					<h3 className="text-lg font-semibold">{title}</h3>
					<p className="max-w-[70ch] text-sm text-muted-foreground">{help}</p>
				</div>
				{children}
			</div>
		</li>
	);
}

/** Name the computer, then show the token once. */
function CreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const create = useMutation(useMutate("createConnectDevice", { invalidates: ["connectDevices"] }));
	const qc = useQueryClient();
	const [name, setName] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [made, setMade] = useState<CreatedConnectDevice | null>(null);

	function close() {
		setName("");
		setError(null);
		setMade(null);
		create.reset();
		void qc.invalidateQueries({ queryKey: ["connectDevices"] });
		onClose();
	}

	async function submit(e: FormEvent) {
		e.preventDefault();
		const problem = tokenProblem(name);
		if (problem) return setError(problem);
		setError(null);
		try {
			setMade(await create.mutateAsync({ body: { name: name.trim() } }));
		} catch (err) {
			setError(errorText(err, "The token could not be created. Try again in a moment."));
		}
	}

	if (made) {
		return (
			<Dialog open={open} onClose={close} title="Your device token" description="Copy it now and paste it when the program asks. You won't see this again.">
				<div className="space-y-4">
					<CommandBlock label="Device token" text={made.token} />
					<div className="flex justify-end">
						<Button onClick={close}>I have copied it</Button>
					</div>
				</div>
			</Dialog>
		);
	}
	return (
		<Dialog open={open} onClose={close} title="Create a device token" description="Name the computer so you can tell it apart later.">
			<form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
				<Field label="Computer name" hint="For example, Home laptop." error={error}>
					{(p) => <Input {...p} data-autofocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
				</Field>
				<div className="flex justify-end gap-2">
					<Button variant="ghost" onClick={close}>
						Cancel
					</Button>
					<Button type="submit" disabled={create.isPending}>
						{create.isPending ? "Creating" : "Create token"}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}

function RevokeDialog({ device, onClose }: { device: ConnectDeviceView | null; onClose: () => void }) {
	const revoke = useMutation(useMutate("revokeConnectDevice", { invalidates: ["connectDevices"] }));
	const [error, setError] = useState<string | null>(null);

	async function go() {
		if (!device) return;
		setError(null);
		try {
			await revoke.mutateAsync({ params: { id: device.id } });
			onClose();
		} catch (err) {
			setError(errorText(err, "The token could not be revoked. Try again in a moment."));
		}
	}

	return (
		<Dialog open={device !== null} onClose={onClose} title={`Revoke ${device?.name ?? "this computer"}?`} description="The program on that computer stops working at once. You can pair it again with a new token.">
			{error ? (
				<p role="alert" className="mb-3 text-sm text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex justify-end gap-2">
				<Button variant="ghost" onClick={onClose}>
					Keep it
				</Button>
				<Button variant="destructive" disabled={revoke.isPending} onClick={() => void go()}>
					{revoke.isPending ? "Revoking" : "Revoke token"}
				</Button>
			</div>
		</Dialog>
	);
}
