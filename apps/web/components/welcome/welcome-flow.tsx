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

/** The welcome: name, a first track off the shelf, a workout length; then the track is added and the first lesson opens. */
export function WelcomeFlow() {
	const router = useRouter();
	const api = useApi();
	const qc = useQueryClient();
	const me = useMe();
	const library = useEndpoint("library");
	const [step, setStep] = useState<WelcomeStep>(1);
	const [name, setName] = useState<string | null>(null);
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [minutes, setMinutes] = useState<number>(30);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<{ message: string; notice: BudgetNotice | null } | null>(null);
	/** The track a first try added: a retry carries on from it and never adds it twice. */
	const added = useRef<{ libraryId: string; trackId: string } | null>(null);
	const [didAdd, setDidAdd] = useState(false);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const first = useRef(true);
	/** A learner who is already set up has no business here: send them to Today (only on arrival, never after finishing). */
	const arrivedOnboarded = useRef<boolean | null>(null);

	useEffect(() => {
		if (!me.data || arrivedOnboarded.current !== null) return;
		arrivedOnboarded.current = me.data.onboarded;
		if (me.data.onboarded) router.replace("/today");
	}, [me.data, router]);

	// A step change puts focus on the new title.
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		titleRef.current?.focus({ preventScroll: true });
	}, [step]);

	// Waiting for the learner, or already set up and on the way to Today.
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
		if (!pick) return;
		setBusy(true);
		setError(null);
		try {
			if (added.current?.libraryId !== pick.id) {
				const { trackId } = await api.call("onboard", {
					body: {
						...(shownName.trim() ? { name: shownName.trim() } : {}),
						libraryId: pick.id,
						workoutMinutes: minutes as 15 | 30 | 45 | 60,
						timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
					},
				});
				added.current = { libraryId: pick.id, trackId };
				setDidAdd(true);
				await qc.invalidateQueries({ queryKey: ["me"] });
			}
			const trackId = added.current.trackId;
			const view = await api.call("track", { params: { id: trackId } });
			if (!view.next) {
				router.push(`/tracks/${encodeURIComponent(trackId)}`);
				return;
			}
			const { chatId } = await api.call("startChat", { body: { purpose: "lesson", trackId, sectionKey: view.next.id } });
			router.push(`/chat/${chatId}`);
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
			minutes={minutes}
			onMinutes={setMinutes}
			busy={busy}
			error={error?.notice ? null : (error?.message ?? null)}
			errorNotice={error?.notice ?? null}
			added={didAdd}
			canGoBack={step > 1}
			titleRef={titleRef}
			onBack={() => setStep((s) => (s === 3 ? 2 : 1))}
			onNext={() => setStep((s) => (s === 1 ? 2 : 3))}
			onFinish={() => void finish()}
			onToday={() => router.push("/today")}
		/>
	);
}
