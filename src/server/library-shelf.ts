/**
 * What the welcome needs from the server (Renfy coach, Part A): the ready-made
 * tracks the learner does not have yet, with the kind of each (a book to read
 * or problems to solve), plus the learner's name and whether an AI is
 * connected. Built on the existing library exports; nothing here writes.
 */
import { slotsConfigured } from "../core/settings.ts";
import type { WelcomeData } from "../core/welcome.ts";
import { libraryToAdd } from "./courses.ts";
import { isHosted } from "./platform.ts";
import { readSettings } from "../store/settings.ts";

export function welcomeData(): WelcomeData {
	const record = readSettings();
	return {
		name: record?.study?.learnerName ?? "",
		configured: slotsConfigured(record?.models),
		hosted: isHosted(),
		workoutMinutes: record?.study?.workoutMinutes ?? 30,
		shelf: libraryToAdd(),
	};
}
