/**
 * Study settings (Renfy platform, Task 5): workout length, focus course and
 * spaced reviews — sanitised on read, resolved with defaults, strict on write.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeUserSettings } from "../src/core/settings.ts";
import { resolveSettings } from "../src/core/settings-resolution.ts";
import { parseStudySettingsBody, SETTINGS_SECTIONS } from "../src/server/settings-body.ts";

describe("study settings", () => {
	it("keeps valid study settings and drops the rest", () => {
		assert.deepEqual(
			sanitizeUserSettings({ version: 1, study: { workoutMinutes: 45, reviews: false, focusCourseId: "c-la01" } })?.study,
			{ workoutMinutes: 45, reviews: false, focusCourseId: "c-la01" },
		);
		assert.deepEqual(sanitizeUserSettings({ version: 1, study: { workoutMinutes: 20, reviews: "yes", focusCourseId: "../x" } })?.study, {});
	});

	it("resolves to a 30-minute workout with reviews on and no focus course", () => {
		assert.deepEqual(resolveSettings(null).study, { workoutMinutes: 30, reviews: true, focusCourseId: null, weeklyHours: 5 });
		assert.equal(resolveSettings({ version: 1, study: { workoutMinutes: 60 } }).study.workoutMinutes, 60);
	});

	it("refuses a workout length that isn't offered, and saves through the study section", () => {
		assert.equal(parseStudySettingsBody({ workoutMinutes: 20 }).ok, false);
		assert.equal(parseStudySettingsBody({ focusCourseId: "../x" }).ok, false);
		assert.deepEqual(parseStudySettingsBody({ workoutMinutes: 60, reviews: true, focusCourseId: "d2l" }), {
			ok: true,
			settings: { workoutMinutes: 60, reviews: true, focusCourseId: "d2l" },
		});
		assert.deepEqual(parseStudySettingsBody({ focusCourseId: null }), { ok: true, settings: {} });
		assert.equal(SETTINGS_SECTIONS.study, parseStudySettingsBody);
	});
});

describe("study settings: weekly goal", () => {
	it("keeps an offered weekly goal, defaults to 5 hours, and refuses others on write", () => {
		assert.deepEqual(sanitizeUserSettings({ version: 1, study: { weeklyHours: 7 } })?.study, { weeklyHours: 7 });
		assert.deepEqual(sanitizeUserSettings({ version: 1, study: { weeklyHours: 4 } })?.study, {});
		assert.equal(resolveSettings(null).study.weeklyHours, 5);
		assert.equal(resolveSettings({ version: 1, study: { weeklyHours: 10 } }).study.weeklyHours, 10);
		assert.equal(parseStudySettingsBody({ weeklyHours: 4 }).ok, false);
		assert.deepEqual(parseStudySettingsBody({ weeklyHours: 15 }), { ok: true, settings: { weeklyHours: 15 } });
	});
});
