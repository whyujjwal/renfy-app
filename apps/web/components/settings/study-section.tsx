"use client";

import { useEndpoint } from "@renfy/client/react";
import { WeeklyHours, WorkoutMinutes, type Me } from "@renfy/core/contract";
import { ChipButton } from "@/components/ui";
import { SwitchRow } from "./switch";
import { useSaveSettings } from "./use-save";
import { Panel, Status } from "./ui";

export function StudySection({ me }: { me: Me }) {
	const { save, saved, error, busy } = useSaveSettings();
	const tracks = useEndpoint("tracks");
	const s = me.settings;
	const active = tracks.data?.active ?? [];
	return (
		<div className="space-y-4">
			<Panel title="How you study" intro="Renfy plans your day around these. Change them whenever your week changes.">
				<fieldset>
					<legend className="mb-2 text-base font-medium">Workout length</legend>
					<div className="flex flex-wrap gap-2">
						{WorkoutMinutes.map((m) => (
							<ChipButton key={m} selected={s.workoutMinutes === m} disabled={busy} onClick={() => void save({ workoutMinutes: m })}>
								{`${m} minutes`}
							</ChipButton>
						))}
					</div>
					<p className="mt-2 text-sm text-muted-foreground">How long one set of study should take.</p>
				</fieldset>
				<fieldset>
					<legend className="mb-2 text-base font-medium">Hours a week</legend>
					<div className="flex flex-wrap gap-2">
						{WeeklyHours.map((h) => (
							<ChipButton key={h} selected={s.weeklyHours === h} disabled={busy} onClick={() => void save({ weeklyHours: h })}>
								{`${h} hours`}
							</ChipButton>
						))}
					</div>
					<p className="mt-2 text-sm text-muted-foreground">What you can give to learning in a normal week. It sets the pace on your tracks.</p>
				</fieldset>
				<div>
					<label htmlFor="focus-track" className="mb-2 block text-base font-medium">
						Focus track
					</label>
					<select
						id="focus-track"
						value={s.focusTrackId ?? ""}
						disabled={busy || tracks.isPending}
						onChange={(e) => void save({ focusTrackId: e.target.value === "" ? null : e.target.value })}
						className="h-11 w-full max-w-sm rounded-[10px] border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px] md:h-10"
					>
						<option value="">No focus track</option>
						{active.map((t) => (
							<option key={t.id} value={t.id}>
								{t.title}
							</option>
						))}
					</select>
					<p className="mt-2 text-sm text-muted-foreground">{active.length === 0 && !tracks.isPending ? "Add a track first, then you can focus on it." : "Today leads with this track."}</p>
				</div>
				<SwitchRow
					label="Reviews"
					hint="Short questions that bring back what you learned, a few days later."
					checked={s.reviewsEnabled}
					disabled={busy}
					onChange={(next) => void save({ reviewsEnabled: next })}
				/>
				<Status saved={saved} error={error} />
			</Panel>
		</div>
	);
}
