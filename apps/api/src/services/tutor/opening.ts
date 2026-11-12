/** The opening message of a chat, built from core's prompts for the section being studied. */
import {
	courseLessonPrompt,
	coursePracticePrompt,
	coursePracticeTitle,
	courseReviewPrompt,
	courseReviewTitle,
	courseSessionTitle,
	type CourseDefinition,
	type CourseSection,
} from "@renfy/core/course";
import type { ChatPurpose } from "@renfy/core/contract";

const READ_LINE = "Read the material with web_fetch before you start, and check anything you are unsure of with web_search.";

/** The tutor has no learner files, so a section's local file is dropped and its web link is used. */
function forTutor(section: CourseSection): CourseSection {
	const { file: _file, ...rest } = section;
	return rest;
}

export function openingFor(
	purpose: ChatPurpose,
	track: Pick<CourseDefinition, "code" | "title" | "origin" | "materials" | "url" | "background"> | null,
	section: (CourseSection & { takeaway?: string }) | null,
	topic: string | undefined,
	/** A free session to practise on a topic: problems, one at a time, not a lesson. */
	practise = false,
): { title: string; text: string } {
	if (track && section) {
		const s = forTutor(section);
		const withTakeaway = section.takeaway ? { ...s, takeaway: section.takeaway } : s;
		if (purpose === "lesson") return { title: courseSessionTitle(track, s), text: `${courseLessonPrompt(track, s)} ${READ_LINE}` };
		if (purpose === "review") return { title: courseReviewTitle(track, s), text: `${courseReviewPrompt(track, withTakeaway)} ${READ_LINE}` };
		if (purpose === "workout") return { title: coursePracticeTitle(track, s), text: `${coursePracticePrompt(track, s)} ${READ_LINE}` };
	}
	const subject = (topic ?? "").trim();
	if (practise) {
		const short = subject.length > 52 ? `${subject.slice(0, 49).trimEnd()}...` : subject;
		return {
			title: `Practice: ${short}`,
			text:
				`Give me a short workout on this: ${subject}. Three problems that make me think, not just recall, one at a time, starting easy. ` +
				"Check anything you are unsure of with web_search. Wait for my answer before giving hints, and don't give the full solution until I've tried.",
		};
	}
	return {
		title: subject.length > 60 ? `${subject.slice(0, 57).trimEnd()}...` : subject || "Free session",
		text: `Teach me about this: ${subject || "something I will tell you about"}. ${READ_LINE}`,
	};
}
