/**
 * What the knowledge graph found in the learner's sessions and notes, in the shape the extractor submits it: ideas
 * (a short name and one true statement each) and the arguments that join them. The seed checks every submission with
 * the app's own parseFindings and folds it in with mergeFindings, in the order the sessions happened, so ids, links
 * between sessions and the rule against redundant arguments are the app's own.
 *
 * Like the real extractor, a session can only join ideas it submitted itself in that session. An idea that an earlier
 * session already holds is submitted again and linked to it (`links`), which is how two sessions come to teach one idea.
 */

export interface IdeaSpec {
	/** Local to the session: "p1". */
	key: string;
	name: string;
	statement: string;
	aliases?: string[];
	/** The label of the tutor message that states it (sessions only). */
	at?: string;
}

export interface ChainSpec {
	premises: string[];
	conclusion: string;
}

export interface SourceSpec {
	/** A chat key from the chats, or a notes key below. */
	source: string;
	ideas: IdeaSpec[];
	chains: ChainSpec[];
	/** This session's idea (key) is that earlier idea (key of the session that first held it). */
	links?: Record<string, { session: string; key: string }>;
}

export interface NotesSpec {
	key: string;
	title: string;
	kind: "paste" | "file";
	characters: number;
	/** Days ago and time of day it was added. */
	daysAgo: number;
	at: [number, number];
}

export const NOTES: NotesSpec[] = [
	{ key: "notes-objects", title: "My notes on objects and arrays", kind: "paste", characters: 2140, daysAgo: 10, at: [22, 10] },
	{ key: "notes-talk", title: "event-loop-talk-notes.md", kind: "file", characters: 3380, daysAgo: 6, at: [21, 45] },
];

/** In the order they happened. */
export const SOURCES: SourceSpec[] = [
	{
		source: "lesson-1-1",
		ideas: [
			{ key: "p1", name: "Primitives and objects", statement: "A JavaScript value is either a primitive (undefined, null, boolean, number, bigint, string or symbol) or an object.", at: "types" },
			{ key: "p2", name: "Type coercion", statement: "When an operator is given a value of the wrong type, JavaScript converts it silently, so '5' * 2 is 10 but '5' + 2 is '52'.", at: "coerce" },
			{ key: "p3", name: "Strict equality", statement: "=== compares two values without converting their types, while == converts first, so 0 == '' is true and 0 === '' is false.", at: "equal" },
			{ key: "p4", name: "NaN is not equal to itself", statement: "NaN is the result of a numeric operation with no meaningful answer, and it is the only value that is not equal to itself.", at: "nan" },
			{ key: "p5", name: "Floating-point numbers", statement: "Numbers are 64-bit binary floating point, so 0.1 + 0.2 is not exactly 0.3.", at: "nan" },
			{ key: "p6", name: "Prefer ===", statement: "Use === by default, because == applies conversion rules that have to be remembered, while === has none.", aliases: ["Default to strict equality"], at: "nan" },
			{ key: "p7", name: "Testing for NaN", statement: "The reliable test for NaN is Number.isNaN(x); comparing with NaN using === or == is always false.", at: "nan" },
		],
		chains: [
			{ premises: ["p2", "p3"], conclusion: "p6" },
			{ premises: ["p4"], conclusion: "p7" },
		],
	},
	{
		source: "lesson-1-3",
		ideas: [
			{ key: "f2", name: "Lexical scope", statement: "A function looks names up in the scope where it was written, not in the scope where it is called.", at: "closure" },
			{ key: "f3", name: "Closure", statement: "A closure is a function together with the bindings of the scope it was created in, which stay available after the outer function has returned.", at: "closure" },
			{ key: "f4", name: "Functions are values", statement: "A function is an ordinary value: it can be stored in a binding, passed as an argument and returned from another function.", at: "values" },
			{ key: "f5", name: "Call stack", statement: "Each function call pushes a frame holding its local bindings onto the call stack, and returning pops it.", at: "stack" },
			{ key: "f6", name: "Recursion and base case", statement: "A recursive function solves a problem by calling itself on a smaller version of it, and needs a base case that returns without a further call.", at: "stack" },
			{ key: "f7", name: "Stack overflow", statement: "Recursion that never reaches its base case keeps pushing frames until the stack runs out of room and the engine throws a RangeError.", at: "wrap" },
		],
		chains: [
			{ premises: ["f2", "f4"], conclusion: "f3" },
			{ premises: ["f5", "f6"], conclusion: "f7" },
		],
	},
	{
		source: "notes-objects",
		ideas: [
			{ key: "o1", name: "Objects as maps", statement: "An object maps string keys, or symbols, to values, and reading a key it does not have gives undefined, not an error." },
			{ key: "o2", name: "Arrays are objects", statement: "An array is an object with numeric keys and a length property, which is why typeof [] is 'object' and Array.isArray is the reliable test." },
			{ key: "o3", name: "Objects are held by reference", statement: "Assigning an object to another binding copies the reference, not the object, so a change made through one binding shows through the other." },
			{ key: "o4", name: "Shallow copies", statement: "Spreading an object or an array copies only its first level; any nested object is still shared with the original." },
		],
		chains: [{ premises: ["o3"], conclusion: "o4" }],
	},
	{
		source: "closures",
		ideas: [
			{ key: "k0", name: "Closure", statement: "A closure is a function that remembers the scope it was created in, and can still read and change those bindings after that scope has finished.", at: "capture" },
			{ key: "c1", name: "Closures hold bindings", statement: "A closure keeps the binding itself, not a copy of its value, so functions made in the same scope see each other's changes.", at: "capture" },
			{ key: "f1", name: "var, let and scope", statement: "A var binding belongs to the whole function, while a let or const binding belongs only to the block it is written in.", at: "loop" },
			{ key: "c2", name: "The loop variable trap", statement: "With var, every closure made in a loop shares one binding and sees its final value; with let, each iteration gets its own binding.", at: "loop" },
			{ key: "c3", name: "Private state", statement: "Variables inside a function can be reached only by the functions created there, so closures can be the only way into some state.", at: "private" },
		],
		chains: [
			{ premises: ["c1", "f1"], conclusion: "c2" },
			{ premises: ["k0"], conclusion: "c3" },
		],
		links: { k0: { session: "lesson-1-3", key: "f3" } },
	},
	{
		source: "promises",
		ideas: [
			{ key: "r1", name: "Promise states", statement: "A promise is pending, fulfilled with a value or rejected with a reason, and once it has settled its state never changes.", at: "states" },
			{ key: "r2", name: "then returns a promise", statement: "Calling .then returns a new promise, fulfilled with whatever the handler returns, so handlers can be chained.", at: "chain" },
			{ key: "r3", name: "Errors skip ahead", statement: "A rejection passes over every later .then that has no rejection handler until a .catch handles it, so one .catch at the end covers the whole chain.", at: "errors" },
			{ key: "r4", name: "Waiting for several", statement: "Promise.all fulfils with all the results and rejects at the first rejection, while Promise.allSettled waits for every promise and never rejects.", at: "notes" },
			{ key: "r5", name: "race and any", statement: "Promise.race settles like the first promise to settle, while Promise.any fulfils with the first fulfilment and rejects only if every promise rejects.", at: "notes" },
		],
		chains: [{ premises: ["r1", "r2"], conclusion: "r3" }],
	},
	{
		source: "notes-talk",
		ideas: [
			{ key: "t1", name: "Long tasks block the loop", statement: "A long synchronous task blocks the event loop: nothing else runs, timers fire late and the page cannot repaint until it finishes." },
			{ key: "t2", name: "requestAnimationFrame", statement: "requestAnimationFrame callbacks run just before the browser paints the next frame, which makes them the right place for visual updates." },
			{ key: "t3", name: "Split long work", statement: "Long work should be split into small pieces, or moved to a worker, so that the loop can respond and paint in between." },
		],
		chains: [{ premises: ["t1"], conclusion: "t3" }],
	},
	{
		source: "lesson-1-5",
		ideas: [
			{ key: "h0", name: "Functions are values", statement: "Functions are values, so they can be passed around like any other value.", at: "filter" },
			{ key: "h1", name: "Higher-order function", statement: "A higher-order function takes functions as arguments, returns a function, or both.", at: "filter" },
			{ key: "h2", name: "map", statement: "map builds a new array of the same length from what a function returns for each element, and leaves the original array unchanged.", at: "filter" },
			{ key: "h3", name: "filter", statement: "filter builds a new array of the elements for which a function returns a truthy value, and leaves the original array unchanged.", at: "filter" },
			{ key: "h4", name: "reduce", statement: "reduce folds an array into one value by applying a function to an accumulator and each element in turn, starting from an initial value.", at: "reduce" },
			{ key: "h5", name: "Chaining array methods", statement: "Because map and filter each return a new array, calls can be chained, with reduce last since it ends in a single value.", at: "chain" },
		],
		chains: [
			{ premises: ["h0"], conclusion: "h1" },
			{ premises: ["h2", "h3"], conclusion: "h5" },
		],
		links: { h0: { session: "lesson-1-3", key: "f4" } },
	},
	{
		source: "event-loop",
		ideas: [
			{ key: "e1", name: "One thing at a time", statement: "JavaScript runs your code on one thread: one function runs at a time, and it runs to completion before anything else starts.", at: "stack" },
			{ key: "e2", name: "Task queue", statement: "Timers, clicks and network responses put callbacks in a task queue, and the event loop takes the next one only when the call stack is empty.", at: "stack" },
			{ key: "e3", name: "Microtask queue", statement: "Promise callbacks go into a microtask queue that is emptied completely after the current code finishes and before the next task is taken.", at: "micro" },
			{ key: "e4", name: "setTimeout 0 is not now", statement: "setTimeout(fn, 0) queues a task, so fn runs only after the current code and all pending microtasks have finished.", at: "micro" },
			{ key: "e5", name: "Blocking the loop", statement: "A long synchronous computation blocks the event loop, so timers fire late and a page stops responding.", at: "block" },
			{ key: "e6", name: "then never runs at once", statement: "A .then handler is queued as a microtask even when its promise is already fulfilled, so it never runs synchronously.", at: "micro" },
		],
		chains: [
			{ premises: ["e1", "e2"], conclusion: "e5" },
			{ premises: ["e2", "e3"], conclusion: "e4" },
			{ premises: ["e3"], conclusion: "e6" },
		],
		links: { e5: { session: "notes-talk", key: "t1" } },
	},
];
