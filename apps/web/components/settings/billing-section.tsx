"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BillingView } from "@renfy/core/contract";
import { Button, ChipButton, Field, Input, Spinner, TutoringMeter } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText, planSentence, priceLine } from "./helpers";
import { Panel } from "./ui";

export function BillingSection() {
	const billing = useEndpoint("billing");
	if (billing.isPending) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" />
			</div>
		);
	}
	if (billing.isError || !billing.data) {
		return <p className="rounded-2xl border border-dashed border-input p-6 text-base text-muted-foreground">Your plan could not load. Check your connection and try again.</p>;
	}
	return <BillingBody b={billing.data} />;
}

function BillingBody({ b }: { b: BillingView }) {
	const [interval, setInterval] = useState<"month" | "year">(b.interval ?? "month");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState<string | null>(null);
	const checkout = useMutation(useMutate("checkout"));
	const portal = useMutation(useMutate("portal"));
	const paid = b.plan === "steady" || b.plan === "daily" || b.plan === "own_key";

	async function go(kind: "checkout" | "portal", plan?: "steady" | "daily" | "own_key") {
		setError(null);
		setPending(kind === "portal" ? "portal" : plan!);
		try {
			const res = kind === "portal" ? await portal.mutateAsync({}) : await checkout.mutateAsync({ body: { plan: plan!, interval } });
			window.location.assign(res.url);
		} catch (e) {
			setError(errorText(e, "Payments could not start. Please try again in a moment."));
			setPending(null);
		}
	}

	return (
		<div className="space-y-4">
			<Panel title="Your plan">
				<p className="text-base">{planSentence(b)}</p>
				<TutoringMeter budget={b.budget} />
				{paid && b.stripeEnabled ? (
					<div>
						<Button variant="secondary" disabled={pending !== null} onClick={() => void go("portal")}>
							{pending === "portal" ? "Opening" : "Manage billing"}
						</Button>
						<p className="mt-2 text-sm text-muted-foreground">Change your card, switch plan, download receipts or cancel.</p>
					</div>
				) : null}
				{!b.stripeEnabled ? <p className="rounded-[14px] bg-secondary px-3.5 py-2.5 text-base text-muted-foreground">Payments are not switched on yet.</p> : null}
			</Panel>

			<section aria-labelledby="plans-title" className="space-y-3">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 id="plans-title" className="text-xl">
						Plans
					</h2>
					<div role="group" aria-label="Billing period" className="flex gap-2">
						<ChipButton selected={interval === "month"} onClick={() => setInterval("month")}>
							Monthly
						</ChipButton>
						<ChipButton selected={interval === "year"} onClick={() => setInterval("year")}>
							Yearly
						</ChipButton>
					</div>
				</div>
				<div className="grid gap-3 md:grid-cols-3">
					{b.plans
						.filter((p) => p.id !== "trial")
						.map((p) => {
							const price = priceLine(p, interval);
							const current = b.plan === p.id && (b.interval === null || b.interval === interval || p.yearly === null);
							const here = b.plan === p.id;
							return (
								<article key={p.id} className={cn("flex flex-col rounded-2xl border bg-card p-5", here ? "border-primary" : "border-border")}>
									<div className="flex items-center justify-between gap-2">
										<h3 className="text-lg font-medium">{p.name}</h3>
										{here ? <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-sm font-medium text-primary">Your plan</span> : p.recommended ? <span className="rounded-full bg-secondary px-2.5 py-0.5 text-sm text-muted-foreground">Most people</span> : null}
									</div>
									<p className="mt-2 font-mono text-2xl font-medium">{price.main}</p>
									{price.note ? <p className="text-sm text-muted-foreground">{price.note}</p> : null}
									<p className="mt-2 text-base text-muted-foreground">{p.sessions.charAt(0).toUpperCase() + p.sessions.slice(1)}.</p>
									<ul className="mt-3 flex-1 space-y-1.5">
										{p.points.map((pt) => (
											<li key={pt} className="flex items-start gap-2 text-base">
												<Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
												<span>{pt}</span>
											</li>
										))}
									</ul>
									<Button
										className="mt-4 w-full"
										variant={here ? "secondary" : "default"}
										disabled={!b.stripeEnabled || current || pending !== null}
										onClick={() => void go("checkout", p.id as "steady" | "daily" | "own_key")}
									>
										{current ? "Your plan" : pending === p.id ? "Opening" : here ? `Switch to ${interval === "year" ? "yearly" : "monthly"}` : `Upgrade to ${p.name}`}
									</Button>
								</article>
							);
						})}
				</div>
				{error ? (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				) : null}
			</section>

			<OwnKeyPanel b={b} />
		</div>
	);
}

function OwnKeyPanel({ b }: { b: BillingView }) {
	const [key, setKey] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState<string | null>(null);
	const save = useMutation(useMutate("saveOwnKey", { invalidates: ["billing", "me"] }));
	const remove = useMutation(useMutate("deleteOwnKey", { invalidates: ["billing", "me"] }));
	const busy = save.isPending || remove.isPending;

	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(null);
		setNote(null);
		try {
			await save.mutateAsync({ body: { key: key.trim() } });
			setKey("");
			setNote("Your key is saved.");
		} catch (err) {
			setError(errorText(err, "That key could not be saved. Check it and try again."));
		}
	}
	async function drop() {
		setError(null);
		setNote(null);
		try {
			await remove.mutateAsync({});
			setNote("Your key is removed.");
		} catch (err) {
			setError(errorText(err, "The key could not be removed. Please try again."));
		}
	}

	return (
		<Panel title="Your own AI" intro="Pick providers and models under Connections in Settings. This older box saves an Anthropic key only. Tutoring then runs on your key, so Renfy puts no limit on it.">
			{b.ownKeyLast4 ? (
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p className="text-base">{`A key ending in ${b.ownKeyLast4} is saved.`}</p>
					<Button variant="secondary" disabled={busy} onClick={() => void drop()}>
						{remove.isPending ? "Removing" : "Remove key"}
					</Button>
				</div>
			) : null}
			<form className="space-y-3" onSubmit={submit}>
				<Field label={b.ownKeyLast4 ? "Replace the key" : "Paste your key"} hint="Renfy keeps it private and only shows the last four characters.">
					{(p) => <Input {...p} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste it here" />}
				</Field>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" disabled={busy || key.trim().length < 20}>
						{save.isPending ? "Saving" : "Save key"}
					</Button>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : (
						<p role="status" className="text-sm text-muted-foreground">
							{note ?? ""}
						</p>
					)}
				</div>
			</form>
		</Panel>
	);
}
