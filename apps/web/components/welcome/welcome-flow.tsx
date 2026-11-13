"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { BudgetNotice } from "@renfy/core/budget";
import { useApi, useEndpoint } from "@renfy/client/react";
import { useMe } from "@/lib/use-me";
import { Spinner } from "@/components/ui";
import { describeStartError } from "@/components/today/start-error";
import { WelcomePanel, type WelcomeStep } from "./welcome-panel";

/** What the onboarding call has always defaulted to; the welcome no longer asks. */
const DEFAULT_WORKOUT_MINUTES = 30 as const;

/**
 * The welcome: a name, then a first track off the shelf. Finishing adds the track and lands on Tracks,
 * where the learner starts it. The API still takes a workout length; the old default (30) is sent.
 */
export function WelcomeFlow() {
	const router = useRouter();
	const api = useApi();
	const qc = useQueryClient();
	const me = useMe();
	const library = useEndpoint("library");
	const [step, setStep] = useState<WelcomeStep>(1);
	const [name, setName] = useState<string | null>(null);
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<{ message: string; notice: BudgetNotice | null } | null>(null);
	/** Set once the onboarding call has added the first track: a retry after that only moves on, and never adds a second track. */
	const added = useRef(false);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const first = useRef(true);
	/** A learner who is already set up has no business here: send them to Tracks (only on arrival, never after finishing). */
	const arrivedOnboarded = useRef<boolean | null>(null);

	useEffect(() => {
		if (!me.data || arrivedOnboarded.current !== null) return;
		arrivedOnboarded.current = me.data.onboarded;
		if (me.data.onboarded) router.replace("/tracks");
	}, [me.data, router]);

	// A step change puts focus on the new title.
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		titleRef.current?.focus({ preventScroll: true });
	}, [step]);

	// Waiting for the learner, or already set up and on the way to Tracks.
	if (!me.data || arrivedOnboarded.current === true || (me.data.onboarded && arrivedOnboarded.current === null)) {
		return (
			<div className="flex justify-center py-24" role="status">
				<Spinner className="size-6" />
			</div>
		);
	}

	const shownName = name ?? me.data?.user.name ?? "";

	const finish = async () => {
		const pick = library.data?.find((e) => e.id === pickedId);
		if (!pick || busy) return;
		setBusy(true);
		setError(null);
		try {
			if (!added.current) {
				await api.call("onboard", {
					body: {
						...(shownName.trim() ? { name: shownName.trim() } : {}),
						libraryId: pick.id,
						workoutMinutes: DEFAULT_WORKOUT_MINUTES,
						timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
					},
				});
				added.current = true;
			}
			// Reading the learner again is not worth failing over: the track is added either way.
			await qc.invalidateQueries({ queryKey: ["me"] }).catch(() => {});
			router.push("/tracks");
		} catch (err) {
			setError(describeStartError(err));
			setBusy(false);
		}
	};

	return (
		<WelcomePanel
			step={step}
			name={shownName}
			onName={setName}
			shelf={library.data ?? []}
			shelfFailed={library.isError}
			onRetryShelf={() => void library.refetch()}
			pickedId={pickedId}
			onPick={setPickedId}
			busy={busy}
			error={error?.notice ? null : (error?.message ?? null)}
			errorNotice={error?.notice ?? null}
			canGoBack={step > 1}
			titleRef={titleRef}
			onBack={() => setStep(1)}
			onNext={() => setStep(2)}
			onFinish={() => void finish()}
		/>
	);
}
