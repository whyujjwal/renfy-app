/**
 * The four free sessions: closures, promises and the event loop (taught, with background work in the last two), and a
 * practice session on recursion. Each taught session ends on the tutor's words, so the learner can simply type.
 */
import { openingFor } from "../../../src/services/tutor/opening.ts";
import { md } from "../md.ts";
import { DEMO_BRIEF, DEMO_NOTES, DEMO_TITLE, RESEARCH_CONTEXT, RESEARCH_QUESTION, RESEARCH_TEXT, VISUAL_BRIEF, VISUAL_NOTES, VISUAL_TITLE } from "./jobs.ts";
import { text, tool, Transcript } from "../transcript.ts";

export interface FreeChat {
	key: string;
	title: string;
	/** "practice" free sessions run the practitioner. */
	kind: "teach" | "practice";
	transcript: Transcript;
}

const option = (value: string, label: string) => ({ value, label });
const inline = (s: string) => s.replaceAll("‵", "`");
const opts = (list: Array<[string, string]>) => list.map(([v, l]) => option(v, inline(l)));

/** The text the system hands the tutor when a figure or a page is ready (see takeJobResults). */
const readyBody = (notes: string) => `It is ready and is now shown to the learner in the lesson. Notes from the builder: ${notes} Build on it; do not describe it again at length.`;

// ------------------------------------------------------------------ closures

export function closures(): FreeChat {
	const opening = openingFor("free", null, null, "Closures in JavaScript");
	const t = new Transcript("prober").opening(opening.text);

	t.tutor([
		text("Closures are easy to use and easy to get subtly wrong. One question first, so I know which kind of help you want."),
		tool("ask_user_question", {
			question: "What would help most?",
			options: [option("holds", "Understand what a closure holds on to"), option("loops", "See why loops and callbacks trip people up"), option("both", "Both")],
		}),
	]);
	t.answer("both", { secs: 70 });

	t.tutor([
		text("Both, then. One short question, in your own words."),
		tool("recall", {
			question: "In a sentence or two: what does a closure keep that an ordinary function call does not?",
			correctAnswer: "It keeps the bindings of the scope it was created in alive, so it can still read and change them after that scope has finished running. The local bindings of an ordinary call disappear when it returns.",
		}),
	]);
	t.answer("It remembers the variables around the place where it was made, so it can still use them later.", { secs: 120 });

	t.tutor([
		text("The outline is right. What is missing is the part that makes loops go wrong, and that is the plan."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "What a closure is", assessment: "Right in outline: remembers the surrounding variables." },
					{ strand: "What it holds: values or bindings", assessment: "Not stated. Needs checking." },
					{ strand: "Loops and var", assessment: "Not measured." },
				],
				summary: "Knows the idea of a closure. Has not yet met the way closures share a binding, or the loop trap.",
			},
		}),
	]);
	t.tutor([
		text("Three steps: what a closure actually holds, the trap that follows from it, and then the same property used on purpose."),
		tool("plan_init", {
			mermaid: md`graph TD
  capture[What a closure captures] --> loop[The loop variable trap]
  loop --> private[Private state]`,
		}),
	]);
	t.tutor([text("Say when you are ready.")]);
	t.say("OK.", { secs: 30 });

	t.tutor(
		[
			text(md`## What a closure captures

A closure does not copy values. It keeps **the binding itself**. Two functions made in the same scope share that binding, and a change made through one is seen through the other.

‵‵‵js
function makePair() {
  let n = 0;
  return {
    up: () => ++n,
    read: () => n,
  };
}

const pair = makePair();
pair.up();
pair.up();
console.log(pair.read()); // 2
‵‵‵

‵up‵ and ‵read‵ were created in the same call, so they share one ‵n‵. ‵read‵ sees the 2 because it looks at the binding, not at what the value was when ‵read‵ was created.`),
			tool("quiz", {
				stage: "check",
				nodeId: "capture",
				question: md`What does this log?

‵‵‵js
function make() {
  let x = 1;
  const get = () => x;
  x = 2;
  return get;
}
console.log(make()());
‵‵‵`,
				options: opts([["a", "‵1‵"], ["b", "‵2‵"], ["c", "‵undefined‵"], ["d", "A ‵ReferenceError‵"]]),
				explanation: inline("‵get‵ holds the binding ‵x‵, not the value 1. By the time ‵get‵ is called, ‵x‵ has been set to 2."),
				correctAnswer: ["b"],
			}),
		],
		{ label: "capture" },
	);
	t.answer("a", { sure: 3, secs: 65 });

	t.tutor(
		[
			text(md`Not quite, and this is the idea behind the trap you asked about. ‵get‵ kept the binding, so it saw ‵2‵.

## The loop variable trap

Put that together with how ‵var‵ works. A ‵var‵ belongs to the whole function; a ‵let‵ belongs only to the block it is written in. So a ‵var‵ loop has **one** ‵i‵ for all its iterations, and every closure made in the loop shares it.

‵‵‵js
var fns = [];
for (var i = 0; i < 3; i++) {
  fns.push(() => i);
}
console.log(fns.map((f) => f())); // [3, 3, 3]
‵‵‵

By the time the functions run, the loop has finished and ‵i‵ is 3. With ‵let‵, each iteration gets its own fresh ‵i‵, and the result is ‵[0, 1, 2]‵.`),
			tool("explain", {
				stage: "check",
				nodeId: "loop",
				question: inline("In your own words: why does the ‵var‵ version log ‵[3, 3, 3]‵ and the ‵let‵ version log ‵[0, 1, 2]‵?"),
				correctAnswer: "With var there is one binding i for the whole loop, shared by all three closures, and it is 3 when they run. With let each iteration has its own binding, so each closure keeps its own value.",
			}),
		],
		{ label: "loop" },
	);
	t.answer("With var all three functions share the same i, and by the time they run the loop is done so i is 3. let makes a new i for each time round the loop, so each function keeps its own.", { sure: 2, secs: 150 });

	t.tutor(
		[
			text(md`That is the whole explanation, and it follows from the first idea: closures keep bindings, and ‵var‵ gives the loop only one.

## Private state

The same property is useful on purpose. A binding inside a function can only be reached by the functions created there, so a closure can be the only door to some state.

‵‵‵js
function makeAccount(balance) {
  return {
    deposit(amount) {
      balance += amount;
      return balance;
    },
    balance() {
      return balance;
    },
  };
}

const account = makeAccount(100);
account.deposit(50);
console.log(account.balance()); // 150
‵‵‵

Nothing outside can set ‵balance‵ to a negative number by assigning to it, because there is no property to assign to. The only way in is through the two functions.`),
		],
		{ label: "private" },
	);
	t.say("That makes sense. I will rewrite my counter with it.", { secs: 110 });

	t.tutor(
		[
			text(inline("Do that, and then run the ‵var‵ and ‵let‵ loops side by side to see the two outputs for yourself. If a closure ever surprises you, ask two things: which binding does it hold, and what is that binding at the moment the closure is called?")),
		],
		{ label: "wrap" },
	);

	return { key: "closures", title: opening.title, kind: "teach", transcript: t };
}

/** Two short questions the learner asked on the side of the closures session. `after` is the label of the tutor's message they were reading. */
export const CLOSURE_SIDE_QUESTIONS: Array<{ after: string; secsAfter: number; question: string; quote: string | null; answer: string }> = [
	{
		after: "loop",
		secsAfter: 45,
		question: "Is the let rule a special case, or does every block work like that?",
		quote: inline("With ‵let‵, each iteration gets its own fresh ‵i‵"),
		answer: inline("It is a special case for loops. A ‵let‵ in a ‵for‵ head is copied into a fresh binding at the start of every iteration, so a closure made in one iteration keeps that iteration's value. A ‵let‵ declared once outside the loop is a single binding, and closures over it share it, as in the first example."),
	},
	{
		after: "private",
		secsAfter: 70,
		question: "Does a closure cause a memory leak?",
		quote: null,
		answer: inline("Not by itself. A closure keeps alive only what it can reach, and only for as long as the closure itself can be reached. A leak happens when something long-lived, such as an event listener you never remove, holds a closure over a large object you no longer need. Modern engines usually keep just the variables a closure actually uses, but it is safer not to rely on that."),
	},
];

// ------------------------------------------------------------------ promises

export function promises(researchBody = RESEARCH_TEXT): FreeChat {
	const opening = openingFor("free", null, null, "Promises");
	const t = new Transcript("prober").opening(opening.text);

	t.tutor([
		text("Promises are used everywhere in modern JavaScript, so it is worth being exact about them."),
		tool("ask_user_question", {
			question: "What do you want to be able to do with promises?",
			options: [option("await", "Understand what happens behind await"), option("errors", "Handle errors and run things at the same time"), option("all", "All of it, from the beginning")],
		}),
	]);
	t.answer("all", { secs: 60 });

	t.tutor([text("From the beginning, then."), tool("probe_done", { assessment: { strands: [{ strand: "Promises", assessment: "Wants the whole picture. No questions asked yet, so the plan starts at the first idea." }], summary: "Starting from the beginning." } })]);
	t.tutor([
		text("A promise is a value that is not there yet. The plan follows what can happen to one: it settles, you chain on it, it fails, and you wait for several."),
		tool("plan_init", {
			mermaid: md`graph TD
  states[Pending, fulfilled, rejected] --> chain[Chaining with then]
  chain --> errors[Errors and catch]
  errors --> several[Waiting for several promises]`,
		}),
	]);
	t.tutor([text("Ready when you are.")]);
	t.say("Ready.", { secs: 30 });

	t.tutor(
		[
			text(md`## States

A promise stands for a value that is not there yet. It is always in one of three states:

- **pending**: the result is not known yet;
- **fulfilled**: it finished, with a value;
- **rejected**: it failed, with a reason.

Once a promise is fulfilled or rejected it is **settled**, and it never changes again. You react to the result by attaching handlers: ‵.then(onFulfilled)‵ runs when it is fulfilled.

‵‵‵js
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

wait(500).then(() => console.log('half a second later'));
‵‵‵`),
			tool("quiz", {
				stage: "check",
				nodeId: "states",
				question: inline("A promise has been fulfilled with the value ‵5‵. Later, code calls ‵reject(new Error('late'))‵ on the same promise. What is the promise's state afterwards?"),
				options: opts([["a", "Rejected, because the last call wins"], ["b", "Fulfilled with 5; the second call is ignored"], ["c", "Pending again"], ["d", "It throws an error at the second call"]]),
				explanation: inline("A promise settles once. After it is fulfilled, further calls to its ‵resolve‵ or ‵reject‵ have no effect, and no error is raised."),
				correctAnswer: ["b"],
			}),
		],
		{ label: "states" },
	);
	t.answer("b", { sure: 3, secs: 60 });

	t.tutor(
		[
			text(md`Correct.

## Chaining

‵.then‵ does not change the promise it is called on. It returns a **new** promise, which is fulfilled with whatever your handler returns. That is what lets you chain. If the handler returns another promise, the new one waits for it and takes its value.

‵‵‵js
const result = Promise.resolve(1).then((n) => n + 1);
‵‵‵

I have also sent one question to a researcher in the background, because you will need the answer in a few minutes and I would rather give you versions and sources than my memory.`),
			tool("research", { question: RESEARCH_QUESTION, context: RESEARCH_CONTEXT }),
			tool("quiz", {
				stage: "check",
				nodeId: "chain",
				question: inline("What is ‵result‵ immediately after that line runs?"),
				options: opts([["a", "The number ‵2‵"], ["b", "The number ‵1‵"], ["c", "A promise that will be fulfilled with ‵2‵"], ["d", "‵undefined‵"]]),
				explanation: inline("‵.then‵ always returns a promise, and its handler has not run yet at that point. The promise will be fulfilled with 2 once the handler has run."),
				correctAnswer: ["c"],
			}),
		],
		{ label: "chain" },
	);
	t.answer("c", { sure: 3, secs: 70 });

	t.tutor(
		[
			text(md`Correct.

## Errors

A promise can be rejected, and so can the one ‵.then‵ returns, if your handler throws. A rejection travels down the chain, skipping every ‵.then‵ that has no rejection handler, until something handles it. ‵.catch(handler)‵ is shorthand for ‵.then(undefined, handler)‵.

‵‵‵js
fetchUser()
  .then(parse)
  .then(show)
  .catch(report);
‵‵‵

If ‵fetchUser‵ rejects, ‵parse‵ and ‵show‵ are skipped and ‵report‵ runs with the reason.`),
			tool("explain", {
				stage: "check",
				nodeId: "errors",
				question: inline("In the chain above, ‵fetchUser‵ succeeds but ‵parse‵ throws an error. Which of ‵show‵ and ‵report‵ run, and why?"),
				correctAnswer: "show is skipped and report runs. A throw inside a handler rejects the promise that .then returned, and a rejection passes over later .then handlers that have no rejection handler until a .catch handles it.",
			}),
		],
		{ label: "errors" },
	);
	t.answer("show is skipped and report runs with the error from parse. The throw rejects the promise from parse's then, and rejections skip the next then until a catch.", { sure: 3, secs: 130 });

	t.tutor(
		[
			text(md`That is exactly it. One ‵.catch‵ at the end covers every step before it.

## Waiting for several

When you have several independent promises, you do not chain them; you combine them. ‵Promise.all(list)‵ returns a promise that is fulfilled with an array of all the results, in order, and rejects as soon as one of them rejects.

‵‵‵js
const [user, posts] = await Promise.all([fetchUser(), fetchPosts()]);
‵‵‵

The notes I asked for on the other three combinators will arrive in a moment.`),
		],
		{ label: "several" },
	);

	const research = t.jobs.find((j) => j.kind === "research")!;
	t.jobResults([{ toolUseId: research.toolUseId, body: researchBody }], { secs: 75 });

	t.tutor(
		[
			text(md`The notes are in. The part that matters for you:

| Method | Fulfils | Rejects |
|---|---|---|
| ‵Promise.all‵ | when every promise has fulfilled, with all the results | as soon as one rejects |
| ‵Promise.allSettled‵ | when every promise has settled, with how each one went | never |
| ‵Promise.race‵ | like the first promise to settle | like the first promise to settle |
| ‵Promise.any‵ | with the first promise to fulfil | only if all of them reject |

So ‵all‵ is for "I need every result", ‵allSettled‵ for "I want to know how each one went", ‵race‵ for putting a limit on how long to wait, and ‵any‵ for "the first success wins". ‵allSettled‵ needs Node.js 12.9 or later and ‵any‵ needs 15 or later; both are in every current browser. The sources are in the note under Background agents, and the version numbers there are worth checking against MDN before you depend on them.`),
		],
		{ label: "notes" },
	);

	return { key: "promises", title: opening.title, kind: "teach", transcript: t };
}

// ------------------------------------------------------------------ the event loop

export function eventLoop(): FreeChat {
	const opening = openingFor("free", null, null, "The event loop");
	const t = new Transcript("prober").opening(opening.text);

	t.tutor([
		text("Start with a prediction, so we can see what you expect."),
		tool("probe", {
			question: md`What order does this log?

‵‵‵js
console.log('A');
setTimeout(() => console.log('B'), 0);
Promise.resolve().then(() => console.log('C'));
console.log('D');
‵‵‵`,
			options: opts([["a", "‵A B C D‵"], ["b", "‵A D B C‵"], ["c", "‵A D C B‵"], ["d", "‵A C D B‵"]]),
			explanation: inline("The plain lines run first: A, then D. Then the promise callback runs, because promise callbacks go into the microtask queue, which is emptied as soon as the current code finishes. The timer callback is a task in the task queue and waits until the microtasks are done: B comes last."),
			correctAnswer: ["c"],
		}),
	]);
	t.answer("b", { sure: 3, secs: 90 });

	t.tutor([
		text("That is the common picture: one queue, first come, first served. It is not how it works, and the difference is the lesson."),
		tool("probe_done", {
			assessment: {
				strands: [
					{ strand: "Synchronous code first", assessment: "Knows plain code runs before any callback." },
					{ strand: "Timers against promises", assessment: "Treats them as one queue. Was very sure of an order that has the timer before the promise." },
				],
				summary: "Has the first half of the model. Missing the microtask queue.",
			},
		}),
	]);
	t.tutor([
		text("The plan builds the model in the order the engine uses it: the stack, the queue, the second queue that jumps ahead, and what happens when the stack never empties."),
		tool("plan_init", {
			mermaid: md`graph TD
  stack[The call stack] --> queue[The task queue]
  queue --> micro[Microtasks]
  micro --> block[Blocking the loop]`,
		}),
	]);
	t.tutor([text("Ready when you are.")]);
	t.say("Ready.", { secs: 30 });

	t.tutor(
		[
			text(md`## The stack and the queue

JavaScript runs your code on one thread. At any moment one function is running, and it runs to the end before anything else starts. Calls are tracked on the **call stack**.

Timers, clicks and network responses do not interrupt that. Each one puts a callback in a **task queue**. The **event loop** is a loop with one job: when the call stack is empty, take the oldest task from the queue and run it.

I have asked for a figure of the pieces. It will appear in the lesson when it is ready.`),
			tool("visual", { title: VISUAL_TITLE, brief: VISUAL_BRIEF }),
			tool("quiz", {
				stage: "check",
				nodeId: "stack",
				question: inline("Why does the callback in ‵setTimeout(fn, 0)‵ run after the code that comes next in the same function?"),
				options: opts([
					["a", "Zero is rounded up to the next full second"],
					["b", "The callback goes into the task queue and waits until the call stack is empty"],
					["c", "The browser runs timers on a separate thread, which is slower"],
					["d", "‵setTimeout‵ blocks until the function has finished"],
				]),
				explanation: inline("‵setTimeout‵ only schedules the callback. It is placed in the task queue, and the event loop takes it only when the call stack is empty, which is after the current function has finished."),
				correctAnswer: ["b"],
			}),
		],
		{ label: "stack" },
	);
	t.answer("b", { sure: 2, secs: 75 });

	t.tutor(
		[
			text(md`Correct.

## Microtasks

There is a second queue, and it takes priority. Promise callbacks (‵.then‵, and what comes after an ‵await‵) go into the **microtask queue**. After each task, and whenever the call stack empties, the engine runs **every** microtask, including the ones that those microtasks add, before it takes the next task. So a ‵.then‵ handler never runs at once, even on a promise that is already fulfilled: it waits for the current code to finish, and then runs ahead of any timer.

That is why ‵C‵ came before ‵B‵ in the question you started with. I have asked for a small page you can play with to see the order change.`),
			tool("demo", { title: DEMO_TITLE, brief: DEMO_BRIEF }),
			tool("quiz", {
				stage: "check",
				nodeId: "micro",
				question: "A ‵setTimeout‵ callback and a promise callback are both waiting, and the call stack has just emptied. Which runs first, and why?".replaceAll("‵", "`"),
				options: opts([
					["a", "The timer callback, because timers were invented first"],
					["b", "The promise callback, because the microtask queue is emptied before the next task"],
					["c", "Whichever has the shorter delay"],
					["d", "They run at the same time"],
				]),
				explanation: "After the current task, the engine empties the microtask queue completely. Only then does it take the next task from the task queue, such as the timer callback.",
				correctAnswer: ["b"],
			}),
		],
		{ label: "micro" },
	);
	t.answer("b", { sure: 3, secs: 60 });

	t.tutor(
		[
			text(md`Correct.

## Blocking the loop

The loop only turns when the stack is empty. A long piece of ordinary code, a loop that runs for two seconds, keeps the stack busy for two seconds: no timers fire, no clicks are handled, and a browser cannot repaint the page.

‵‵‵js
setTimeout(() => console.log('tick'), 100);

const end = Date.now() + 2000;
while (Date.now() < end) {}   // nothing else can run
// 'tick' is logged about two seconds late
‵‵‵

The fix is not a faster timer. It is to split the long work into small pieces and let the loop turn between them, or to move it off the main thread, for example into a Web Worker.`),
		],
		{ label: "block" },
	);
	t.say("So a long loop would hold up promise callbacks too, not just timers?", { secs: 95 });

	t.tutor(
		[
			text(inline("Yes. Promise callbacks are microtasks, but a microtask can only run when the call stack is empty. While your loop is running the stack is not empty, so nothing from either queue runs. The difference between the two queues is only the order in which things run once the stack frees up.")),
		],
		{ label: "answer" },
	);

	const figure = t.jobs.find((j) => j.kind === "visual")!;
	const demo = t.jobs.find((j) => j.kind === "demo")!;
	t.jobResults(
		[
			{ toolUseId: figure.toolUseId, body: readyBody(VISUAL_NOTES) },
			{ toolUseId: demo.toolUseId, body: readyBody(DEMO_NOTES) },
		],
		{ secs: 50 },
	);

	t.tutor(
		[
			text(inline("The figure and the page are ready, and both are in the lesson above. In the page, tick only the promise and the timer and run it, then add the busy loop and watch what changes. If you can predict the order before you press Run each time, the model is in place.")),
		],
		{ label: "ready" },
	);

	return { key: "event-loop", title: opening.title, kind: "teach", transcript: t };
}

// ------------------------------------------------------------------ practice: recursion

export function recursionPractice(): FreeChat {
	const opening = openingFor("free", null, null, "recursion in JavaScript", true);
	const t = new Transcript("practitioner").opening(opening.text);

	t.tutor([
		text("One problem at a time. Say what you would try before you write anything."),
		tool("problem", {
			statement: md`Write a recursive function ‵sumTo(n)‵ that returns $1 + 2 + \dots + n$, with no loop.

‵‵‵js
sumTo(4); // 10
‵‵‵

Say in one sentence what your base case is.`,
			mode: "recall",
			modelSolution: md`‵‵‵js
function sumTo(n) {
  if (n <= 0) return 0;      // base case
  return n + sumTo(n - 1);   // the same problem, one smaller
}
‵‵‵

The base case is ‵n <= 0‵, which returns 0. Every other call asks for the sum of a smaller number.`,
		}),
	]);
	t.think("sumTo(n) is n plus sumTo(n - 1). The base case is n === 1, which returns 1.", { secs: 150 });

	t.tutor([text(inline("The step is right: each call asks the same question about a smaller number. Trace ‵sumTo(0)‵ with your base case, and tell me what happens."))]);
	t.think("sumTo(0) skips n === 1 and calls sumTo(-1), then -2, and never stops, so it overflows the stack. The base case should be n <= 0, returning 0.", { secs: 130 });

	t.tutor([
		text("That is the problem."),
		tool("conclude", {
			outcome: "solvedWithHints",
			verdict: inline("The recursive step is right. You found the missing case yourself once you traced ‵n = 0‵, and ‵n <= 0‵ returning 0 is the safe base case."),
			rung: "R1",
			missClass: "careless",
			retest: false,
		}),
	]);
	t.tutor([text("Your base case now covers every input. The habit worth keeping is the one you just used: before you run a recursive function, trace the smallest input it should accept, and the one just below it.")]);

	return { key: "recursion", title: opening.title, kind: "practice", transcript: t };
}
