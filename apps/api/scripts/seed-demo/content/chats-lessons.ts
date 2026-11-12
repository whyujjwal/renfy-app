/**
 * The four lessons in the JavaScript track: 1.1, 1.3 and 1.5 finished, and 1.6 under way (it ends on a question the
 * learner has not answered yet). Each is the tutor's real flow: the prober asks, hands over, the teacher writes a plan
 * and teaches one step at a time, checking each step.
 */
import type { CourseDefinition } from "@renfy/core/course";
import { openingFor } from "../../../src/services/tutor/opening.ts";
import { md } from "../md.ts";
import { text, tool, Transcript } from "../transcript.ts";

export interface LessonChat {
	key: string;
	title: string;
	sectionKey: string;
	transcript: Transcript;
}

function openLesson(track: CourseDefinition, sectionKey: string): { title: string; t: Transcript } {
	const section = track.sections.find((s) => s.id === sectionKey);
	if (!section) throw new Error(`the track has no section ${sectionKey}`);
	const opening = openingFor("lesson", track, section, undefined);
	return { title: opening.title, t: new Transcript("prober").opening(opening.text) };
}

const option = (value: string, label: string) => ({ value, label });

// ------------------------------------------------------------------ 1.1 Values, Types, and Operators

export function lesson11(track: CourseDefinition): LessonChat {
	const { title, t } = openLesson(track, "1.1");

	t.tutor([
		text("Before I plan this lesson I want to see where you are starting from. First your goal, because it decides how much of this chapter matters to you."),
		tool("ask_user_question", {
			question: "What do you want to be able to do with JavaScript?",
			options: [
				{ ...option("browser", "Build things for the browser"), description: "Pages that react to clicks and forms" },
				{ ...option("scripts", "Write programs and scripts outside the browser") },
				{ ...option("language", "Understand the language itself properly") },
			],
		}),
	]);
	t.answer("language", { secs: 95 });

	t.tutor([
		text("Then the plan will stay close to the language. Now a short check on what you already hold."),
		tool("probe", {
			question: md`What does this print?

‵‵‵js
console.log(typeof null);
‵‵‵`,
			options: [option("a", '‵"null"‵'), option("b", '‵"object"‵'), option("c", '‵"undefined"‵'), option("d", "It throws a ‵TypeError‵")],
			explanation: "‵typeof null‵ is ‵\"object\"‵. This is a mistake from the language's first version that was never fixed, because fixing it would break existing programs. ‵null‵ is a primitive value, not an object.".replaceAll("‵", "`"),
			correctAnswer: ["b"],
		}),
	]);
	t.answer("b", { sure: 2, secs: 55 });

	t.tutor([
		text("Right. One about equality."),
		tool("probe", {
			question: "Which of these evaluates to ‵true‵?".replaceAll("‵", "`"),
			options: [option("a", "‵0 === ''‵".replaceAll("‵", "`")), option("b", "‵NaN === NaN‵".replaceAll("‵", "`")), option("c", "‵null == undefined‵".replaceAll("‵", "`")), option("d", "‵'5' === 5‵".replaceAll("‵", "`"))],
			explanation: md`‵null == undefined‵ is ‵true‵: the loose comparison treats ‵null‵ and ‵undefined‵ as equal to each other and to nothing else. ‵NaN‵ is never equal to anything, itself included. ‵===‵ does no type conversion, so a number and a string are never ‵===‵.`,
			correctAnswer: ["c"],
		}),
	]);
	t.answer("b", { sure: 3, secs: 60 });

	t.tutor([
		text(md`Not that one: ‵NaN === NaN‵ is ‵false‵, and I will come back to it. A last question from me, in your own words.`),
		tool("recall", {
			question: md`Why is ‵'5' + 2‵ equal to ‵'52'‵, while ‵'5' * 2‵ is ‵10‵?`,
			correctAnswer: md`‵+‵ joins strings when either side is a string, so the number 2 becomes the text '2'. ‵*‵ only makes sense for numbers, so the text '5' becomes the number 5. The operator decides which way the conversion goes.`,
		}),
	]);
	t.answer("Because + can also join strings, so when one side is a string it joins them. * can only do maths, so it turns the string into a number.", { secs: 140 });

	t.tutor([
		text("That is enough for me to plan from."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "Types of values", assessment: "Knows the basic types, and knew the typeof null quirk." },
					{ strand: "Equality and NaN", assessment: "Mixes up which comparisons convert types. Was very sure that NaN === NaN is true, which it is not." },
					{ strand: "Conversion by operators", assessment: "Explains + against * correctly in his own words." },
				],
				summary: "Wants to understand the language itself. Comfortable with the basic types, shaky on equality and NaN.",
			},
		}),
	]);

	t.tutor([
		text("Here is the route. You already know the types and how an operator converts, so we spend the time on the two things that went wrong in the check: equality, and ‵NaN‵.".replaceAll("‵", "`")),
		tool("plan_init", {
			mermaid: md`graph TD
  types[Values and types] --> coerce[How operators convert values]
  coerce --> equal[Equality with == and ===]
  equal --> nan[NaN and floating point]`,
		}),
	]);
	t.tutor([text("We go in that order, and I check each step before the next. Tell me when you are ready.")]);
	t.say("Ready.", { secs: 50 });

	t.tutor(
		[
			text(md`## Values and types

Every value in JavaScript is a *primitive* or an *object*. The primitives are ‵undefined‵, ‵null‵, booleans, numbers, bigints, strings and symbols. Everything else, arrays and functions included, is an object.

A primitive is just a value: ‵5‵ is ‵5‵ wherever it appears, and nothing about it can be changed. An object has an identity of its own and properties you can change.

> [!IMPORTANT]
> ‵typeof‵ tells you which kind of value you have, with one old exception: ‵typeof null‵ is ‵"object"‵.

One check before we go on.`),
			tool("quiz", {
				stage: "check",
				nodeId: "types",
				question: "Which of these is **not** a primitive type?",
				options: [option("a", "‵bigint‵"), option("b", "‵symbol‵"), option("c", "‵array‵"), option("d", "‵undefined‵")].map((o) => ({ ...o, label: o.label.replaceAll("‵", "`") })),
				explanation: "An array is an object: ‵typeof []‵ is ‵\"object\"‵ and you can give an array properties. ‵bigint‵, ‵symbol‵ and ‵undefined‵ are all primitive types.".replaceAll("‵", "`"),
				correctAnswer: ["c"],
			}),
		],
		{ label: "types" },
	);
	t.answer("c", { sure: 3, secs: 75 });

	t.tutor(
		[
			text(md`Correct.

## How operators convert values

When an operator gets a value of a type it cannot use, JavaScript does not stop. It converts. ‵+‵ looks at both sides first: if either side is a string, it joins instead of adding. ‵-‵, ‵*‵ and ‵/‵ only do arithmetic, so they turn both sides into numbers.

‵‵‵js
console.log('5' + 2);    // '52'
console.log('5' - 2);    // 3
console.log('5' * '2');  // 10
console.log(true + 1);   // 2
‵‵‵

You described ‵+‵ and ‵*‵ correctly in your own words, so this check is a quick one.`),
			tool("quiz", {
				stage: "check",
				nodeId: "coerce",
				question: "What does ‵'3' - 1‵ evaluate to?".replaceAll("‵", "`"),
				options: [option("a", "‵2‵"), option("b", "‵'31'‵"), option("c", "‵'2'‵"), option("d", "‵NaN‵")].map((o) => ({ ...o, label: o.label.replaceAll("‵", "`") })),
				explanation: "‵-‵ has no meaning for strings, so ‵'3'‵ is converted to the number 3 and the result is the number 2. Only ‵+‵ treats a string as a reason to join.".replaceAll("‵", "`"),
				correctAnswer: ["a"],
			}),
		],
		{ label: "coerce" },
	);
	t.answer("a", { sure: 2, secs: 45 });

	t.tutor(
		[
			text(md`Correct. Now the part you were very sure about, and missed.

## Equality

There are two kinds of equals in JavaScript.

- ‵==‵ converts the two sides to a common type first, by rules you would have to memorise. ‵0 == ''‵ is ‵true‵, because ‵''‵ becomes the number 0.
- ‵===‵ never converts. If the types differ, the answer is ‵false‵.

‵‵‵js
console.log(0 == '');             // true
console.log(0 === '');            // false
console.log(null == undefined);   // true
console.log(null === undefined);  // false
‵‵‵`),
			tool("explain", {
				stage: "check",
				nodeId: "equal",
				question: md`Explain why ‵0 == ''‵ is ‵true‵ but ‵0 === ''‵ is ‵false‵, and which of the two you would use by default.`,
				correctAnswer: md`‵==‵ converts the operands to a common type before comparing: '' becomes the number 0, so the two are equal. ‵===‵ never converts; a number and a string are different types, so it is false. Use ‵===‵ by default so the conversion rules do not decide for you.`,
			}),
		],
		{ label: "equal" },
	);
	t.answer("== turns the empty string into 0 before comparing, so they match. === does not convert, and a number and a string are different types, so it is false. I would use === by default so I am not surprised by conversions.", { sure: 3, secs: 150 });

	t.tutor(
		[
			text(md`That is right on all three points: the conversion, the strict version, and the reason to prefer it. Notice that the reason is not style. It is that ‵==‵ has rules you have to carry around, and ‵===‵ has none.

## NaN and floating point

One value breaks the rule that a value equals itself. ‵NaN‵ ("not a number") is what you get from a numeric operation with no meaningful answer, such as ‵0 / 0‵ or ‵Number('abc')‵. It is not equal to anything, including itself.

‵‵‵js
const x = Number('abc');
console.log(x === NaN);        // false, always
console.log(Number.isNaN(x));  // true
‵‵‵

That is why the earlier question went the way it did: ‵NaN === NaN‵ is ‵false‵. Numbers are also 64-bit binary floating point, so ‵0.1 + 0.2‵ is ‵0.30000000000000004‵: neither 0.1 nor 0.2 has an exact binary form.`),
			tool("quiz", {
				stage: "check",
				nodeId: "nan",
				question: "Which is the reliable way to test whether ‵x‵ is ‵NaN‵?".replaceAll("‵", "`"),
				options: [option("a", "‵x === NaN‵"), option("b", "‵x == NaN‵"), option("c", "‵Number.isNaN(x)‵"), option("d", "‵typeof x === 'nan'‵")].map((o) => ({ ...o, label: o.label.replaceAll("‵", "`") })),
				explanation: "‵Number.isNaN(x)‵ is ‵true‵ only for ‵NaN‵. Comparing with ‵NaN‵ using ‵===‵ or ‵==‵ is always ‵false‵, and ‵typeof NaN‵ is ‵'number'‵.".replaceAll("‵", "`"),
				correctAnswer: ["c"],
			}),
		],
		{ label: "nan" },
	);
	t.answer("a", { sure: 2, secs: 50 });

	t.tutor(
		[
			text(md`Not that one: ‵x === NaN‵ is always ‵false‵, even when ‵x‵ is ‵NaN‵, so that test can never find one. ‵Number.isNaN(x)‵ can.

Where you stand after this section:

- **Types:** solid.
- **Conversion by operators:** solid.
- **Equality:** you can state the rule. Use ‵===‵ and the surprises go away.
- **NaN:** the test is ‵Number.isNaN‵. It is worth a card, because it is the one you missed twice.

When you are ready, tick the section done and write one line you would want to read in a week.`),
		],
		{ label: "wrap" },
	);

	return { key: "lesson-1-1", title, sectionKey: "1.1", transcript: t };
}

// ------------------------------------------------------------------ 1.3 Functions

export function lesson13(track: CourseDefinition): LessonChat {
	const { title, t } = openLesson(track, "1.3");
	const inline = (s: string) => s.replaceAll("‵", "`");

	t.tutor([
		text("One question to see what you already hold about scope."),
		tool("recall", {
			question: md`What does this print, and why?

‵‵‵js
let x = 10;

function f() {
  let x = 20;
  return x;
}

console.log(f(), x);
‵‵‵`,
			correctAnswer: md`It prints ‵20 10‵. The ‵x‵ inside ‵f‵ is a separate binding that shadows the outer one, so ‵f‵ returns 20, and the outer ‵x‵ is untouched.`,
		}),
	]);
	t.answer("20 and 10. The x inside f is its own x, so it does not touch the outer one.", { secs: 100 });

	t.tutor([
		text("That is what I needed. You have scope; closures and the call stack are next."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "Scope and bindings", assessment: "Solid: knows that a function's own binding shadows an outer one." },
					{ strand: "Functions as values", assessment: "Not yet measured. The plan starts it from the beginning." },
					{ strand: "Closures and recursion", assessment: "Not met yet in this book." },
				],
				summary: "Has used functions but not yet as values. Closures start from scratch.",
			},
		}),
	]);
	t.tutor([
		text("Functions are the centre of this chapter. We start from what you hold, scope, build up to closures, then to how calls are stored, and end on recursion."),
		tool("plan_init", {
			mermaid: md`graph TD
  scope[Scope and bindings] --> values[Functions as values]
  values --> closure[Closures]
  closure --> stack[The call stack]
  stack --> recursion[Recursion]`,
		}),
	]);
	t.tutor([text("Ready when you are.")]);
	t.say("Go.", { secs: 40 });

	t.tutor(
		[
			text(md`## Functions are values

A function is a value, the way a number is a value. You can put it in a binding, pass it to another function, or return it from one.

‵‵‵js
const double = (n) => n * 2;
const alias = double;    // no call here: two names, one function

function apply(f, value) {
  return f(value);
}

console.log(apply(alias, 4)); // 8
‵‵‵

The parentheses are what call a function. Without them you are only naming it.`),
			tool("quiz", {
				stage: "check",
				nodeId: "values",
				question: inline("After ‵const alias = double;‵, which statement is true?"),
				options: [
					option("a", inline("‵alias‵ holds the result of calling ‵double‵")),
					option("b", inline("‵alias‵ and ‵double‵ refer to the same function")),
					option("c", inline("‵alias‵ is a separate copy with its own scope")),
					option("d", inline("This is a syntax error, because ‵double‵ is not called")),
				],
				explanation: inline("A function's name is just a binding to a function value. Assigning it copies the reference, so both names reach the same function. Calling needs the parentheses."),
				correctAnswer: ["b"],
			}),
		],
		{ label: "values" },
	);
	t.answer("b", { sure: 3, secs: 60 });

	t.tutor(
		[
			text(md`Correct.

## Closures

Now the idea the chapter is built toward. A function created inside another function can read the bindings of the place where it was written, **even after the outer function has returned**.

‵‵‵js
function wrapValue(n) {
  let local = n;
  return () => local;
}

const wrap1 = wrapValue(1);
const wrap2 = wrapValue(2);
console.log(wrap1()); // 1
console.log(wrap2()); // 2
‵‵‵

Each call to ‵wrapValue‵ makes a fresh ‵local‵, and the function it returns carries that binding with it. A function together with the bindings it can reach is a **closure**.

> [!IMPORTANT]
> A function looks names up in the scope where it was written, not in the scope where it is called.

Your turn to use it.`),
			tool("coding_question", {
				stage: "check",
				nodeId: "closure",
				question: inline("Write ‵makeCounter‵ so that each call to the function it returns gives 1, then 2, then 3, and two counters made separately do not share their count."),
				details: "Return a function. Keep the count inside ‵makeCounter‵, not outside it.".replaceAll("‵", "`"),
				language: "javascript",
				starterCode: "function makeCounter() {\n  // your code\n}\n",
				modelSolution: md`‵‵‵js
function makeCounter() {
  let count = 0;
  return () => {
    count += 1;
    return count;
  };
}
‵‵‵

‵count‵ lives in the scope of one call to ‵makeCounter‵. The returned arrow function keeps that scope reachable, so every counter has its own ‵count‵.`,
				tests: {
					code: [
						"const { makeCounter } = load(['makeCounter']);",
						"test('returns a function', () => {",
						"  assert(typeof makeCounter() === 'function', 'makeCounter() should return a function');",
						"});",
						"test('counts 1, 2, 3', () => {",
						"  const next = makeCounter();",
						"  assertEqual([next(), next(), next()], [1, 2, 3]);",
						"});",
						"test('two counters do not share their count', () => {",
						"  const a = makeCounter();",
						"  const b = makeCounter();",
						"  a();",
						"  a();",
						"  assertEqual(b(), 1);",
						"});",
					].join("\n"),
				},
			}),
		],
		{ label: "closure" },
	);
	t.answerCode("function makeCounter() {\n  let count = 0;\n  return () => {\n    count += 1;\n    return count;\n  };\n}\n", { status: "passed", summary: "3 of 3 tests passed", output: "" }, { secs: 230 });

	t.tutor(
		[
			text(md`Passed, and for the right reason: ‵count‵ lives in the scope of one call to ‵makeCounter‵, and the function you return keeps that scope reachable. Two calls, two separate counts.

## The call stack

When a function is called, the engine sets aside room for its bindings and remembers where to come back to. These records are stacked: a call pushes one, a return pops it.

‵‵‵js
function c() { return 'c'; }
function b() { return c(); }
function a() { return b(); }
a();
‵‵‵

While ‵c‵ runs, the stack holds ‵a‵, ‵b‵ and ‵c‵, with ‵c‵ on top. When ‵c‵ returns it is popped and ‵b‵ carries on. The stack has a limited size.

## Recursion

A function that calls itself is **recursive**. It works when each call handles a smaller version of the problem and there is a case that needs no further call, the **base case**.

‵‵‵js
function power(base, exponent) {
  if (exponent === 0) return 1;                 // base case
  return base * power(base, exponent - 1);      // a smaller problem
}
‵‵‵`),
			tool("quiz", {
				stage: "check",
				nodeId: "recursion",
				question: inline("What happens if you remove the line ‵if (exponent === 0) return 1;‵ from ‵power‵ and call ‵power(2, 3)‵?"),
				options: [
					option("a", "It returns 8, because the other line is enough"),
					option("b", inline("It returns ‵NaN‵")),
					option("c", inline("It keeps calling itself until the stack runs out of room and throws a ‵RangeError‵")),
					option("d", inline("It returns ‵Infinity‵")),
				],
				explanation: inline("Without the base case, ‵exponent‵ goes 3, 2, 1, 0, -1 and never stops. Every call adds a frame to the call stack, until the engine throws ‵RangeError: Maximum call stack size exceeded‵."),
				correctAnswer: ["c"],
			}),
		],
		{ label: "stack" },
	);
	t.answer("c", { sure: 3, secs: 70 });

	t.tutor(
		[
			text(md`Correct. That is the core of the chapter in four ideas:

- A function is a value, so it can be passed and returned.
- A closure is a function plus the bindings of the scope where it was written.
- Calls are kept on a stack. Recursion that never reaches its base case keeps pushing frames until the stack overflows with a ‵RangeError‵.
- Recursion is a function solving a smaller copy of its own problem.

The section also covers optional arguments, arrow functions and side effects. They are in the book and worth reading once with the console open. Tick this section done when you are ready.`),
		],
		{ label: "wrap" },
	);

	return { key: "lesson-1-3", title, sectionKey: "1.3", transcript: t };
}

// ------------------------------------------------------------------ 1.5 Higher-Order Functions

export function lesson15(track: CourseDefinition): LessonChat {
	const { title, t } = openLesson(track, "1.5");
	const inline = (s: string) => s.replaceAll("‵", "`");

	t.tutor([
		text("You have used arrays for a while now. One question about how, so the lesson starts in the right place."),
		tool("ask_user_question", {
			question: "Which of these have you used?",
			options: [option("hof", inline("‵map‵, ‵filter‵ or ‵reduce‵")), option("loops", "Only for loops"), option("none", "I am not sure what those are")],
		}),
	]);
	t.answer("hof", { secs: 60 });

	t.tutor([
		text("Then we skip the vocabulary and go to how they work, and when each one is the right tool."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "Using map and filter", assessment: "Has used them. Not yet asked how they work or what they return." },
					{ strand: "reduce", assessment: "Not measured." },
				],
				summary: "Comfortable calling the array methods; wants the reasoning behind them.",
			},
		}),
	]);
	t.tutor([
		text("Three steps, each one built on the one before."),
		tool("plan_init", {
			mermaid: md`graph TD
  hof[Functions that take functions] --> filter[filter and map]
  filter --> reduce[reduce]
  reduce --> chain[Chaining the methods]`,
		}),
	]);
	t.tutor([text("That is the route. Which part do you want first?")]);
	t.say("Start with filter and map. I have used them but could not say what they return.", { secs: 85 });

	t.tutor(
		[
			text(md`## Functions that take functions

Functions are values, so they can be passed around like any other. A **higher-order function** is one that takes functions as arguments, returns a function, or both. ‵map‵ and ‵filter‵ take a function and apply it to each element of an array, so you describe *what to do with one element* and the method does the walking.

‵‵‵js
const scores = [72, 45, 88, 91, 60];

const passed = scores.filter((s) => s >= 60);   // [72, 88, 91, 60]
const curved = scores.map((s) => s + 5);        // [77, 50, 93, 96, 65]
console.log(scores); // unchanged: [72, 45, 88, 91, 60]
‵‵‵

- ‵filter‵ returns a **new array** of the elements for which your function returned a truthy value.
- ‵map‵ returns a **new array** of the same length, holding what your function returned for each element.
- Neither changes the original.`),
			tool("quiz", {
				stage: "check",
				nodeId: "filter",
				question: inline("What does ‵[1, 2, 3, 4].filter((n) => n % 2 === 0)‵ return?"),
				options: [option("a", "‵[2, 4]‵"), option("b", "‵[false, true, false, true]‵"), option("c", "‵[1, 3]‵"), option("d", "‵2‵")].map((o) => ({ ...o, label: inline(o.label) })),
				explanation: inline("‵filter‵ keeps the elements for which the function returns a truthy value. ‵n % 2 === 0‵ is true for 2 and 4. The list of booleans is what ‵map‵ would give."),
				correctAnswer: ["a"],
			}),
		],
		{ label: "filter" },
	);
	t.answer("a", { sure: 3, secs: 50 });

	t.tutor(
		[
			text(md`Correct. ‵filter‵ keeps elements, so the result can be shorter, and it never changes them.

## reduce

‵map‵ and ‵filter‵ always give back an array. When you want **one value** from a whole array, a total, the longest word, a lookup table, you use ‵reduce‵. It carries an *accumulator* through the array: your function gets the accumulator so far and the next element, and returns the new accumulator.

‵‵‵js
const total = [1, 2, 3, 4].reduce((sum, n) => sum + n, 0);
// sum goes 0 -> 1 -> 3 -> 6 -> 10
console.log(total); // 10
‵‵‵

The second argument, ‵0‵, is where the accumulator starts.`),
			tool("quiz", {
				stage: "check",
				nodeId: "reduce",
				question: md`What does this return?

‵‵‵js
[1, 2, 3, 4].reduce((sum, n) => sum + n, 10)
‵‵‵`,
				options: [option("a", "‵10‵"), option("b", "‵20‵"), option("c", "‵24‵"), option("d", "‵[11, 12, 13, 14]‵")].map((o) => ({ ...o, label: inline(o.label) })),
				explanation: "The accumulator starts at 10, then adds 1, 2, 3 and 4. That gives 20.",
				correctAnswer: ["b"],
			}),
		],
		{ label: "reduce" },
	);
	t.answer("b", { sure: 3, secs: 55 });

	t.tutor(
		[
			text(md`Correct.

## Chaining

Because ‵filter‵ and ‵map‵ return arrays, you can call the next method on the result.

‵‵‵js
const words = ['loop', 'map', 'reduce', 'filter'];

const lengths = words
  .filter((w) => w.length > 3)
  .map((w) => w.length);
// ['loop', 'reduce', 'filter'] -> [4, 6, 6]
‵‵‵

Read it top to bottom and it says what happens to the data. ‵reduce‵ usually comes last, because it is the step that stops being an array.`),
			tool("explain", {
				stage: "check",
				nodeId: "chain",
				question: inline("You have an array of orders and want the total price of the ones that shipped. Which methods would you chain, in which order, and why does the order matter?"),
				correctAnswer: inline("filter first, to keep only the shipped orders, then map to take each order's price, then reduce to add the prices up. Filtering first means the later steps work on fewer elements, and reduce has to come last because it ends with a single number instead of an array."),
			}),
		],
		{ label: "chain" },
	);
	t.answer("filter the shipped ones, then map to get the prices, then reduce to sum them. reduce has to be last because after it I only have a number.", { sure: 2, secs: 120 });

	t.tutor(
		[
			text(md`That is right, and you gave the reason I would give. One refinement: ‵reduce‵ can read the price itself, so ‵orders.filter(...).reduce((sum, o) => sum + o.price, 0)‵ also works and makes one fewer array. Both are fine. The chained version is easier to read; the shorter one does less work.

That is the section. The next one in the book is *The Secret Life of Objects*, which is where ‵this‵ and prototypes come in.`),
		],
		{ label: "wrap" },
	);

	return { key: "lesson-1-5", title, sectionKey: "1.5", transcript: t };
}

// ------------------------------------------------------------------ 1.6 The Secret Life of Objects (under way)

export function lesson16(track: CourseDefinition): LessonChat {
	const { title, t } = openLesson(track, "1.6");
	const inline = (s: string) => s.replaceAll("‵", "`");

	t.tutor([
		text("One quick check on objects before the lesson."),
		tool("probe", {
			question: inline("A method is called as ‵counter.inc()‵. Inside ‵inc‵, what does ‵this‵ refer to?"),
			options: [option("a", inline("The function ‵inc‵ itself")), option("b", inline("The object ‵counter‵")), option("c", "The global object"), option("d", inline("‵undefined‵"))],
			explanation: inline("When a function is called as a method, ‵obj.method()‵, ‵this‵ is the object before the dot. A plain call such as ‵inc()‵ has no such object."),
			correctAnswer: ["b"],
		}),
	]);
	t.answer("b", { sure: 3, secs: 40 });

	t.tutor([
		text("Good. That is enough to plan from."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "Methods and this", assessment: "Knows that a method call sets this to the object before the dot." },
					{ strand: "Prototypes and classes", assessment: "Not measured. The plan starts here." },
				],
				summary: "Has used objects with methods. Prototypes and classes are new.",
			},
		}),
	]);
	t.tutor([
		text("The chapter's question is how objects share behaviour without copying it. The plan goes from methods, to the prototype behind every object, to classes, which are a tidier way to write the same thing."),
		tool("plan_init", {
			mermaid: md`graph TD
  methods[Methods and this] --> proto[Prototypes]
  proto --> classes[Classes]
  classes --> priv[Private properties]`,
		}),
	]);
	t.tutor([text("Tell me when you want to start.")]);
	t.say("Go ahead.", { secs: 35 });

	t.tutor(
		[
			text(md`## Methods and ‵this‵

A method is a function stored in a property of an object. It is useful because when you call it as ‵obj.method()‵, the function can reach the object through ‵this‵.

‵‵‵js
const counter = {
  count: 0,
  inc() {
    this.count += 1;
    return this.count;
  },
};
‵‵‵

‵this‵ is not fixed when the function is written. It is set by how the function is **called**. An arrow function is the exception: it has no ‵this‵ of its own and uses the one from where it was written.`),
			tool("quiz", {
				stage: "check",
				nodeId: "methods",
				question: md`What is logged?

‵‵‵js
counter.inc();
console.log(counter.inc());
‵‵‵`,
				options: [option("a", "‵1‵"), option("b", "‵2‵"), option("c", "‵NaN‵"), option("d", "‵undefined‵")].map((o) => ({ ...o, label: inline(o.label) })),
				explanation: inline("Each call to ‵counter.inc()‵ has ‵this‵ set to ‵counter‵, so ‵count‵ goes 0, 1, 2. The second call returns 2."),
				correctAnswer: ["b"],
			}),
		],
		{ label: "methods" },
	);
	t.answer("b", { sure: 3, secs: 50 });

	t.tutor(
		[
			text(md`Correct.

## Prototypes

Most objects have a second object behind them, their **prototype**. When you read a property the object does not have, JavaScript looks in the prototype, then in that object's prototype, and so on until it finds the property or runs out.

‵‵‵js
const rabbit = {};
rabbit.speak = function (line) {
  console.log("The rabbit says '" + line + "'");
};

const blackRabbit = Object.create(rabbit);
blackRabbit.type = 'black';

blackRabbit.speak('Doom...');   // found on the prototype, rabbit
console.log(blackRabbit.type);  // 'black', found on the object itself
‵‵‵

‵blackRabbit‵ has no ‵speak‵ of its own. The lookup goes to its prototype, ‵rabbit‵, and finds it there.`),
			tool("explain", {
				stage: "predict",
				nodeId: "proto",
				question: inline("Predict: after ‵blackRabbit.speak = function () { console.log('Silence'); };‵, what does ‵blackRabbit.speak('Doom...')‵ do, and what happens to ‵rabbit.speak‵?"),
				correctAnswer: inline("It logs 'Silence'. Assigning a property writes it on blackRabbit itself, so the lookup now finds it there first and never reaches the prototype. rabbit.speak is unchanged."),
			}),
		],
		{ label: "proto" },
	);

	return { key: "lesson-1-6", title, sectionKey: "1.6", transcript: t };
}
