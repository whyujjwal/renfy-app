"use client";
/**
 * Settings, Study: how long the daily workout is, which course it draws
 * from, and the weekly goal, and whether finished sections come back for review. Saves the whole
 * section on every change (PUT /api/settings/study).
 */
import { useEffect, useState } from "react";
import { WEEKLY_HOURS, WORKOUT_MINUTES, type StudySettings } from "@/src/core";
import { CommitInput, SettingsGroup, SettingsRow, SettingsSection, ThinSelect, Toggle } from "./controls.tsx";

export interface CourseChoice {
	id: string;
	title: string;
	archived: boolean;
}

/** What the page sends: focusCourseId null clears the choice. */
export interface StudyBody {
	workoutMinutes: number;
	focusCourseId: string | null;
	reviews: boolean;
	weeklyHours: number;
	/** What Renfy calls the learner; empty clears it. */
	learnerName: string;
}

const LAST_USED = "";

/** The compose step: one change, everything else carried from what is
 *  stored (with the factory defaults filled in). Pure. */
export function composeStudy(study: StudySettings | undefined, change: Partial<StudyBody>): StudyBody {
	return {
		workoutMinutes: study?.workoutMinutes ?? 30,
		focusCourseId: study?.focusCourseId ?? null,
		reviews: study?.reviews ?? true,
		weeklyHours: study?.weeklyHours ?? 5,
		learnerName: study?.learnerName ?? "",
		...change,
	};
}

/** The markup and wiring, no fetching: the render-test seam. */
export function StudySectionBody({
	study,
	courses,
	onSave,
}: {
	study: StudySettings | undefined;
	courses: readonly CourseChoice[];
	onSave: (next: StudyBody) => void;
}) {
	const current = composeStudy(study, {});
	const offered = courses.filter((c) => !c.archived || c.id === current.focusCourseId);
	return (
		<SettingsSection title="Study" hint="How Renfy plans your day." testid="section-study">
			<SettingsGroup label="About you" testid="group-about">
				<SettingsRow label="What should Renfy call you?" hint="Used to greet you on Today. Leave it empty for no greeting." testid="row-learner-name">
					<CommitInput
						value={current.learnerName}
						placeholder="Your first name"
						ariaLabel="Your name"
						testid="input-learner-name"
						onCommit={(next) => onSave(composeStudy(study, { learnerName: next }))}
					/>
				</SettingsRow>
			</SettingsGroup>
			<SettingsGroup label="Daily workout" testid="group-workout">
				<SettingsRow label="How long is a workout?" hint="Today suggests enough steps to fill this time." testid="row-workout-minutes">
					<div role="radiogroup" aria-label="Workout length" className="flex flex-wrap gap-1.5">
						{WORKOUT_MINUTES.map((m) => {
							const active = current.workoutMinutes === m;
							return (
								<button
									key={m}
									type="button"
									role="radio"
									aria-checked={active}
									data-testid={`workout-${m}`}
									onClick={() => onSave(composeStudy(study, { workoutMinutes: m }))}
									className={`h-8 max-md:h-10 rounded-full px-3.5 text-sm font-semibold transition-colors ${active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground"}`}
								>
									{m} min
								</button>
							);
						})}
					</div>
				</SettingsRow>
				<SettingsRow label="Track to focus on" hint="Today builds your main steps from this track." testid="row-focus-course">
					<ThinSelect
						value={current.focusCourseId ?? LAST_USED}
						ariaLabel="Track to focus on"
						testid="select-focus-course"
						onChange={(value) => onSave(composeStudy(study, { focusCourseId: value === LAST_USED ? null : value }))}
					>
						<option value={LAST_USED}>The track I used last</option>
						{offered.map((c) => (
							<option key={c.id} value={c.id}>{c.title}</option>
						))}
					</ThinSelect>
				</SettingsRow>
			</SettingsGroup>
			<SettingsGroup label="Weekly goal" testid="group-weekly-goal">
				<SettingsRow label="How many hours a week?" hint="Today and Progress show your week against this. It is a guide, not a rule." testid="row-weekly-hours">
					<div role="radiogroup" aria-label="Weekly goal in hours" className="flex flex-wrap gap-1.5">
						{WEEKLY_HOURS.map((h) => {
							const active = current.weeklyHours === h;
							return (
								<button
									key={h}
									type="button"
									role="radio"
									aria-checked={active}
									data-testid={`weekly-${h}`}
									onClick={() => onSave(composeStudy(study, { weeklyHours: h }))}
									className={`h-8 max-md:h-10 rounded-full px-3.5 text-sm font-semibold transition-colors ${active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground"}`}
								>
									{h} hours
								</button>
							);
						})}
					</div>
				</SettingsRow>
			</SettingsGroup>
			<SettingsGroup label="Reviews" testid="group-reviews">
				<SettingsRow
					label="Bring back finished sections for review"
					hint="After you finish a section, Renfy brings it back a day, three days, a week and later, so it sticks."
					testid="row-reviews"
				>
					<Toggle checked={current.reviews} label="reviews" onChange={(on) => onSave(composeStudy(study, { reviews: on }))} />
				</SettingsRow>
			</SettingsGroup>
		</SettingsSection>
	);
}

export function StudySection({
	study,
	onSave,
}: {
	study: StudySettings | undefined;
	onSave: (next: StudyBody) => void;
}) {
	const [courses, setCourses] = useState<CourseChoice[]>([]);
	useEffect(() => {
		let live = true;
		fetch("/api/courses")
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
			.then((body: { courses?: CourseChoice[] }) => {
				if (live) setCourses(body.courses ?? []);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, []);
	return <StudySectionBody study={study} courses={courses} onSave={onSave} />;
}
