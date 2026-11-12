/**
 * What the learner has done in the JavaScript track, written the way they would: takeaways, reviews, log entries,
 * cards, recall history and weekly reflections. Days are "days ago"; times are the learner's own clock.
 */
import type { LogKind } from "@renfy/core/learning-log";

// ------------------------------------------------------------------ sections

export interface DoneSection {
	id: string;
	/** Days ago, and the time of day it was ticked, when there is no lesson session to take the time from. */
	daysAgo: number;
	at: [number, number];
	takeaway: string;
	/** Reviews done: days ago, how sure the learner was (1 to 3), and what the judge found. */
	reviews: Array<{ daysAgo: number; at: [number, number]; sure: 1 | 2 | 3; verdict: "got" | "shaky" | "lost"; note?: string }>;
}

export const DONE_SECTIONS: DoneSection[] = [
	{
		id: "0.1",
		daysAgo: 21,
		at: [19, 10],
		takeaway: "Programming is mostly about keeping complexity small. The book wants me to run every example, so keep a console open while I read.",
		reviews: [
			{ daysAgo: 20, at: [20, 5], sure: 3, verdict: "got" },
			{ daysAgo: 17, at: [20, 55], sure: 3, verdict: "got" },
			{ daysAgo: 10, at: [21, 15], sure: 2, verdict: "got", note: "You gave the main idea and a reason for it." },
		],
	},
	{
		id: "1.1",
		daysAgo: 19,
		at: [20, 35],
		takeaway: "Every value has a type, and operators convert between types without asking. Use === so JavaScript does not decide for me, and test for NaN with Number.isNaN.",
		reviews: [
			{ daysAgo: 18, at: [20, 0], sure: 3, verdict: "got" },
			{ daysAgo: 15, at: [19, 40], sure: 3, verdict: "got" },
			{ daysAgo: 8, at: [20, 45], sure: 3, verdict: "shaky", note: "You had the rule for === but not why NaN breaks it." },
		],
	},
	{
		id: "1.2",
		daysAgo: 17,
		at: [20, 30],
		takeaway: "A binding made with let can be reassigned and one made with const cannot. Loops and if statements are control flow around the same two things: a condition, and a body that runs while it holds.",
		reviews: [
			{ daysAgo: 16, at: [19, 30], sure: 3, verdict: "got" },
			{ daysAgo: 13, at: [21, 0], sure: 3, verdict: "got" },
		],
	},
	{
		id: "1.3",
		daysAgo: 14,
		at: [21, 0],
		takeaway: "A function looks names up where it was written, so a function returned from another function carries its scope with it: a closure. Recursion needs a base case, or the call stack overflows.",
		reviews: [
			{ daysAgo: 13, at: [20, 10], sure: 3, verdict: "got" },
			{ daysAgo: 10, at: [19, 20], sure: 3, verdict: "got" },
			{ daysAgo: 3, at: [19, 50], sure: 3, verdict: "got", note: "You said what a closure keeps, and why two counters stay separate." },
		],
	},
	{
		id: "1.4",
		daysAgo: 10,
		at: [20, 50],
		takeaway: "Arrays and objects are values held by reference: two bindings can point at the same object, so a change through one shows through the other. Spread and Object.assign copy only the first level.",
		reviews: [
			{ daysAgo: 9, at: [20, 30], sure: 2, verdict: "got" },
			{ daysAgo: 5, at: [20, 0], sure: 1, verdict: "shaky", note: "You knew that spread copies, but not that it stops at one level." },
		],
	},
	{
		id: "1.5",
		daysAgo: 5,
		at: [21, 45],
		takeaway: "map, filter and reduce say what I want done to a collection instead of how to walk it. map and filter return new arrays and leave the old one alone; reduce is for the case where the result is not an array.",
		reviews: [],
	},
];

// ------------------------------------------------------------------ the learning log

export interface LogSpec {
	daysAgo: number;
	at: [number, number];
	kind: LogKind;
	what: string;
	minutes: number;
	/** Belongs to the JavaScript track. */
	track: boolean;
	takeaway?: string;
}

export const LOG: LogSpec[] = [
	{ daysAgo: 21, at: [18, 50], kind: "read", what: "Eloquent JavaScript: the introduction", minutes: 20, track: true },
	{
		daysAgo: 18,
		at: [21, 5],
		kind: "practice",
		what: "Chapter 2 exercises: FizzBuzz and the chessboard",
		minutes: 25,
		track: true,
		takeaway: "A for loop with a counter is the tool when I know how many times to repeat. The chessboard is a loop inside a loop, and i + j being even or odd picks the colour.",
	},
	{ daysAgo: 17, at: [19, 45], kind: "read", what: "Eloquent JavaScript: Program Structure", minutes: 45, track: true },
	{
		daysAgo: 16,
		at: [21, 10],
		kind: "read",
		what: "MDN: Equality comparisons and sameness",
		minutes: 15,
		track: false,
		takeaway: "Object.is differs from === in only two places: Object.is(NaN, NaN) is true, and Object.is(0, -0) is false.",
	},
	{ daysAgo: 10, at: [19, 55], kind: "read", what: "Eloquent JavaScript: Data Structures: Objects and Arrays", minutes: 50, track: true },
	{
		daysAgo: 10,
		at: [21, 40],
		kind: "build",
		what: "A small deepEqual from the chapter 4 exercises",
		minutes: 30,
		track: true,
		takeaway: "To compare objects by their contents I have to compare their keys and recurse into the values. === only says whether two bindings hold the same object.",
	},
	{
		daysAgo: 8,
		at: [20, 20],
		kind: "read",
		what: "Kyle Simpson, Scope & Closures (You Don't Know JS Yet)",
		minutes: 35,
		track: false,
		takeaway: "A closure is not a copy of a variable. It holds the variable itself, so if the variable changes, the closure sees the change.",
	},
	{
		daysAgo: 6,
		at: [21, 0],
		kind: "watch",
		what: "What the heck is the event loop anyway? (Philip Roberts, JSConf EU)",
		minutes: 28,
		track: false,
		takeaway: "The call stack, the Web APIs and the callback queue are three separate places. The loop moves a callback onto the stack only when the stack is empty.",
	},
	{
		daysAgo: 2,
		at: [19, 30],
		kind: "build",
		what: "Rewrote my todo script with map, filter and reduce",
		minutes: 40,
		track: true,
		takeaway: "Chaining filter and then map reads like a sentence. reduce is for the one case where the result is not an array.",
	},
	{
		daysAgo: 1,
		at: [20, 5],
		kind: "read",
		what: "MDN: Promise.all and Promise.allSettled",
		minutes: 20,
		track: false,
		takeaway: "Promise.all rejects as soon as one promise rejects. If I want every outcome, good or bad, Promise.allSettled is the one.",
	},
];

/** A finished Recall drill writes one of these (see finishRecall in services/reflect.ts). */
export const DRILLS: Array<{ daysAgo: number; at: [number, number]; answered: number }> = [
	{ daysAgo: 9, at: [21, 30], answered: 3 },
	{ daysAgo: 3, at: [22, 0], answered: 4 },
	{ daysAgo: 2, at: [21, 50], answered: 5 },
	{ daysAgo: 1, at: [20, 40], answered: 6 },
];

// ------------------------------------------------------------------ recall history of the section takeaways

/** Answered takeaway cards. Keys are added by the section id; cards not listed have never been answered. */
export const TAKEAWAY_RECALL: Array<{ section: string; step: number; answeredDaysAgo: number; at: [number, number] }> = [
	{ section: "0.1", step: 3, answeredDaysAgo: 9, at: [21, 31] },
	{ section: "1.1", step: 2, answeredDaysAgo: 7, at: [20, 10] },
	{ section: "1.2", step: 1, answeredDaysAgo: 5, at: [20, 20] },
	{ section: "1.3", step: 2, answeredDaysAgo: 3, at: [22, 1] },
];

// ------------------------------------------------------------------ flashcards

export interface CardSpec {
	front: string;
	back: string;
	source: string;
	madeDaysAgo: number;
	/** Recall history: the step it waits on, and when it was last answered. Absent: never answered. */
	recall?: { step: number; answeredDaysAgo: number };
}

const BY_HAND = "Written by hand";

export const CARDS: CardSpec[] = [
	{ front: "What does typeof null return, and why is that surprising?", back: 'It returns "object". That is a mistake from the first version of the language, kept so old programs keep working. null is a primitive, not an object.', source: BY_HAND, madeDaysAgo: 17, recall: { step: 3, answeredDaysAgo: 8 } },
	{ front: "What does [] + [] evaluate to?", back: 'The empty string "". Each empty array is converted to the string "" first, and + then joins the two strings.', source: BY_HAND, madeDaysAgo: 12, recall: { step: 1, answeredDaysAgo: 6 } },
	{ front: "What are the three states of a promise?", back: "Pending, fulfilled and rejected. Once it is fulfilled or rejected it is settled, and it never changes again.", source: BY_HAND, madeDaysAgo: 7, recall: { step: 1, answeredDaysAgo: 5 } },
	{ front: "How does let differ from var in where a binding is visible?", back: "let belongs to the nearest block. var belongs to the whole function, whatever block it was written in.", source: BY_HAND, madeDaysAgo: 14, recall: { step: 2, answeredDaysAgo: 3 } },
	{ front: "Why does setTimeout(fn, 0) not run fn right away?", back: "It only queues a task. fn runs after the current code has finished and the pending microtasks have run.", source: BY_HAND, madeDaysAgo: 3 },
	{ front: "What does reduce need as its second argument?", back: "An optional starting value for the accumulator. Without it, reduce starts from the first element, and on an empty array it throws a TypeError.", source: BY_HAND, madeDaysAgo: 9, recall: { step: 2, answeredDaysAgo: 2 } },
	{ front: "What is a closure?", back: "A function together with the bindings of the scope where it was created. It keeps those bindings alive after that scope has finished running.", source: "JS 1.3: Functions", madeDaysAgo: 14, recall: { step: 3, answeredDaysAgo: 6 } },
	{ front: "What must every recursive function have?", back: "A base case: an input it answers without calling itself. Without one it never stops, and the call stack overflows.", source: "JS 1.3: Functions", madeDaysAgo: 14, recall: { step: 1, answeredDaysAgo: 3 } },
	{ front: "What does an arrow function not have that a regular function has?", back: "Its own this, and its own arguments. It uses the ones from the scope where it was written.", source: "JS 1.3: Functions", madeDaysAgo: 14, recall: { step: 0, answeredDaysAgo: 1 } },
	{ front: "Why is 0.1 + 0.2 === 0.3 false?", back: "Numbers are 64-bit binary floating point, and neither 0.1 nor 0.2 has an exact binary form. The sum is 0.30000000000000004.", source: "JS 1.1: Values, Types, and Operators", madeDaysAgo: 19, recall: { step: 3, answeredDaysAgo: 7 } },
	{ front: "What is the only JavaScript value that is not equal to itself?", back: "NaN. To test for it, use Number.isNaN(x), because x === NaN is always false.", source: "JS 1.1: Values, Types, and Operators", madeDaysAgo: 19, recall: { step: 2, answeredDaysAgo: 5 } },
	{ front: "Which values are falsy?", back: 'false, 0, -0, 0n, "", null, undefined and NaN. Everything else is truthy, including "0", [] and {}.', source: "JS 1.1: Values, Types, and Operators", madeDaysAgo: 19, recall: { step: 1, answeredDaysAgo: 1 } },
	{ front: "What does filter return?", back: "A new array holding the elements for which the function returned a truthy value. The original array is not changed.", source: "JS 1.5: Higher-Order Functions", madeDaysAgo: 5, recall: { step: 1, answeredDaysAgo: 2 } },
	{ front: "What is a higher-order function?", back: "A function that takes functions as arguments, returns a function, or both.", source: "JS 1.5: Higher-Order Functions", madeDaysAgo: 5, recall: { step: 1, answeredDaysAgo: 1 } },
	{ front: "Why does b.push(2) change a after const a = [1]; const b = a;?", back: "Both bindings hold a reference to the same array. const stops a binding from being reassigned, but it does not stop the array from being changed.", source: BY_HAND, madeDaysAgo: 10, recall: { step: 1, answeredDaysAgo: 2 } },
];

// ------------------------------------------------------------------ weekly reflections

export const REFLECTIONS: Array<{ weeksAgo: number; text: string }> = [
	{
		weeksAgo: 1,
		text: "Closures finally made sense once I stopped thinking of a function as just code and started thinking of it as code plus the scope it came from. The var loop example was the one that did it. Next week: get the review backlog down, and do the exercises at the end of the functions chapter instead of only reading them.",
	},
	{
		weeksAgo: 2,
		text: "A slow start but a steady one. The reviews are working: I remembered the NaN rule without looking. I keep reading faster than I understand, so next week I will write the takeaway before I tick a section, not after.",
	},
];
