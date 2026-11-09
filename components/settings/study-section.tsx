"use client";
/**
 * Settings, Study: how long the daily workout is, which course it draws
 * from, and whether finished sections come back for review. Saves the whole
 * section on every change (PUT /api/settings/study).
 */
import { useEffect, useState } from "react";
import { WORKOUT_MINUTES, type StudySettings } from "@/src/core";
import { SettingsGroup, SettingsRow, SettingsSection, ThinSelect, Toggle } from "./controls.tsx";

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
}

const LAST_USED = "";

/** The compose step: one change, everything else carried from what is
 *  stored (with the factory defaults filled in). Pure. */
export function composeStudy(study: StudySettings | undefined, change: Partial<StudyBody>): StudyBody {
	return {
		workoutMinutes: study?.workoutMinutes ?? 30,
		focusCourseId: study?.focusCourseId ?? null,
		reviews: study?.reviews ?? true,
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
			<SettingsGroup label="Daily workout" testid="group-workout">
				<SettingsRow label="How long is a workout?" hint="Today suggests enough steps to fill this time." testid="row-workout-minutes">
					<div role="radiogroup" aria-label="Workout length" className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/40 p-0.5">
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
									className={`h-8 rounded-md px-3 text-sm font-medium transition-colors ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
								>
									{m} min
								</button>
							);
						})}
					</div>
				</SettingsRow>
				<SettingsRow label="Course to focus on" hint="Today builds your main steps from this course." testid="row-focus-course">
					<ThinSelect
						value={current.focusCourseId ?? LAST_USED}
						ariaLabel="Course to focus on"
						testid="select-focus-course"
						onChange={(value) => onSave(composeStudy(study, { focusCourseId: value === LAST_USED ? null : value }))}
					>
						<option value={LAST_USED}>The course I used last</option>
						{offered.map((c) => (
							<option key={c.id} value={c.id}>{c.title}</option>
						))}
					</ThinSelect>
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
