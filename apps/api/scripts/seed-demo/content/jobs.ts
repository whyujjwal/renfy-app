/**
 * What the background agents handed back: a research note with its sources, a figure and a demonstration, and the
 * track that is being planned. The figure and the page pass the same checks the app applies to model-written ones
 * (checkSvg, demoProblem and a compile of every script); the test runs them again.
 */
import { md } from "../md.ts";

export const RESEARCH_QUESTION =
	"How do Promise.all, Promise.allSettled, Promise.race and Promise.any differ, and from which Node.js and browser versions can each be used?";
export const RESEARCH_CONTEXT = "A learner is working through promises in JavaScript and needs to choose between these four for waiting on several promises.";

export const RESEARCH_TEXT = md`
## How the four promise combinators differ

All four take a list of promises and return one promise. They differ in when that promise settles, and with what.

- **Promise.all**: fulfilled with an array of the results, in the order given, once every input has fulfilled. Rejected with the reason of the first input that rejects. The other inputs keep running, but their results are ignored.
- **Promise.allSettled**: waits for every input to settle, then is fulfilled with an array of objects, ‵{ status: "fulfilled", value }‵ or ‵{ status: "rejected", reason }‵. It never rejects because an input did.
- **Promise.race**: settles the same way as the first input to settle, whether that is a fulfilment or a rejection.
- **Promise.any**: fulfilled with the value of the first input to fulfil. If every input rejects, it rejects with an ‵AggregateError‵ whose ‵errors‵ property holds the reasons.

## Where each can be used

- ‵Promise.all‵ and ‵Promise.race‵ are part of ECMAScript 2015 and work in every maintained browser and Node.js version.
- ‵Promise.allSettled‵ was added in ECMAScript 2020. It is available from Node.js 12.9, Chrome 76, Firefox 71 and Safari 13.
- ‵Promise.any‵ was added in ECMAScript 2021. It is available from Node.js 15, Chrome 85, Firefox 79 and Safari 14.1.

The version numbers come from the compatibility tables on MDN, which change over time. Check them before relying on an exact version.

## Sources

- MDN, Promise.all: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all
- MDN, Promise.allSettled: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled
- MDN, Promise.race: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/race
- MDN, Promise.any: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/any
- ECMAScript language specification, Promise objects: https://tc39.es/ecma262/#sec-promise-objects
`;

export const VISUAL_TITLE = "The event loop at a glance";
export const VISUAL_BRIEF =
	"Draw the pieces of the JavaScript event loop in one figure, 720 by 360. Left: a box labelled 'Call stack' with three stacked frames (main, a, b), b on top. Bottom middle: a box labelled 'Timers, network, clicks'. Right: two queues drawn as horizontal strips, 'Microtask queue' above and 'Task queue' below. Draw an arrow from the microtask queue to the stack labelled 'emptied first, completely', and one from the task queue to the stack labelled 'one at a time, when the stack is empty'. An arrow from the timers box to the task queue. Flat colours, dark text on light fills, no gradients.";
export const VISUAL_NOTES = "Drawn at 720 by 360 with flat colours and dark text on light fills, so it reads on a light or a dark page.";

export const VISUAL_SVG = md`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 360" width="720" height="360" role="img" aria-label="The event loop: the call stack, the microtask queue, the task queue and the place timers and network responses wait">
<title>The event loop at a glance</title>
<defs>
<marker id="arrow" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 Z" fill="#4a463d"/></marker>
</defs>
<rect x="0" y="0" width="720" height="360" rx="14" fill="#faf8f3"/>
<rect x="30" y="40" width="170" height="290" rx="10" fill="#eef3f0" stroke="#5b7a6a" stroke-width="2"/>
<text x="115" y="66" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#2b2822">Call stack</text>
<rect x="50" y="270" width="130" height="34" rx="6" fill="#dfe9e3" stroke="#5b7a6a"/>
<text x="115" y="292" text-anchor="middle" font-family="ui-monospace, monospace" font-size="14" fill="#2b2822">main()</text>
<rect x="50" y="228" width="130" height="34" rx="6" fill="#dfe9e3" stroke="#5b7a6a"/>
<text x="115" y="250" text-anchor="middle" font-family="ui-monospace, monospace" font-size="14" fill="#2b2822">a()</text>
<rect x="50" y="186" width="130" height="34" rx="6" fill="#bfd9c9" stroke="#3f6a54" stroke-width="2"/>
<text x="115" y="208" text-anchor="middle" font-family="ui-monospace, monospace" font-size="14" fill="#2b2822">b()</text>
<text x="353" y="74" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#2b2822">emptied first, completely</text>
<text x="353" y="184" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#2b2822">one at a time, when the stack is empty</text>
<text x="595" y="52" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#2b2822">Microtask queue</text>
<rect x="500" y="60" width="190" height="48" rx="8" fill="#f6e9e4" stroke="#a8584a" stroke-width="2"/>
<rect x="512" y="70" width="80" height="28" rx="5" fill="#fbf3f0" stroke="#a8584a"/>
<text x="552" y="89" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" fill="#2b2822">then</text>
<rect x="602" y="70" width="80" height="28" rx="5" fill="#fbf3f0" stroke="#a8584a"/>
<text x="642" y="89" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" fill="#2b2822">await</text>
<text x="595" y="162" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#2b2822">Task queue</text>
<rect x="500" y="170" width="190" height="48" rx="8" fill="#e8eef7" stroke="#4f6f9f" stroke-width="2"/>
<rect x="512" y="180" width="80" height="28" rx="5" fill="#f4f7fb" stroke="#4f6f9f"/>
<text x="552" y="199" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" fill="#2b2822">timer</text>
<rect x="602" y="180" width="80" height="28" rx="5" fill="#f4f7fb" stroke="#4f6f9f"/>
<text x="642" y="199" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" fill="#2b2822">click</text>
<path d="M498,84 L208,84" fill="none" stroke="#4a463d" stroke-width="2" marker-end="url(#arrow)"/>
<path d="M498,194 L208,194" fill="none" stroke="#4a463d" stroke-width="2" marker-end="url(#arrow)"/>
<rect x="250" y="262" width="270" height="62" rx="10" fill="#f3efe6" stroke="#8a7a55" stroke-width="2"/>
<text x="385" y="287" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#2b2822">Timers, network, clicks</text>
<text x="385" y="308" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#2b2822">they wait here, then add a task</text>
<path d="M520,288 C565,288 595,262 595,222" fill="none" stroke="#4a463d" stroke-width="2" marker-end="url(#arrow)"/>
</svg>
`;

export const DEMO_TITLE = "Which runs first?";
export const DEMO_BRIEF =
	"One web page, no outside libraries and no network. Title 'Which runs first?'. Four checkboxes: setTimeout with 0, Promise.then, queueMicrotask, and 'busy loop for 200 ms'. A Run button. When pressed, the script clears an ordered list, logs 'script start', does what the boxes say, then logs 'script end'. Each callback adds its own line when it really runs, so the list shows the true order in the learner's browser. Calm, light styling.";
export const DEMO_NOTES = "The boxes choose what the script queues. Every line in the list is added by the callback itself when it runs, so it shows the real order in your browser, not a drawing of it.";

export const DEMO_HTML = md`
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Which runs first?</title>
<style>
body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 20px; background: #faf8f3; color: #2b2822; }
h1 { font-size: 22px; margin: 0 0 6px; }
p { margin: 0 0 14px; max-width: 46em; }
.row { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0 0 14px; }
label { display: flex; align-items: center; gap: 6px; font-family: ui-monospace, monospace; font-size: 14px; }
button { font: inherit; padding: 8px 18px; border-radius: 10px; border: 1px solid #3f6a54; background: #3f6a54; color: #fff; cursor: pointer; }
ol { margin: 16px 0 0; padding-left: 28px; font-family: ui-monospace, monospace; font-size: 14px; }
li { padding: 2px 0; }
li.sync { color: #5b564b; }
li.micro { color: #a8584a; }
li.task { color: #4f6f9f; }
</style>
</head>
<body>
<h1>Which runs first?</h1>
<p>Choose what the script queues, then press Run. The list is filled by the callbacks themselves, in the order they really ran.</p>
<div class="row">
<label><input type="checkbox" id="t0" checked> setTimeout(fn, 0)</label>
<label><input type="checkbox" id="pr" checked> Promise.then(fn)</label>
<label><input type="checkbox" id="qm" checked> queueMicrotask(fn)</label>
<label><input type="checkbox" id="busy"> busy loop for 200 ms</label>
</div>
<button id="run" type="button">Run</button>
<ol id="log"></ol>
<script>
(function () {
  var log = document.getElementById("log");
  function add(text, kind) {
    var li = document.createElement("li");
    li.className = kind;
    li.textContent = text;
    log.appendChild(li);
  }
  function on(id) { return document.getElementById(id).checked; }
  document.getElementById("run").addEventListener("click", function () {
    log.innerHTML = "";
    add("script start", "sync");
    if (on("t0")) setTimeout(function () { add("setTimeout callback (a task)", "task"); }, 0);
    if (on("pr")) Promise.resolve().then(function () { add("Promise.then callback (a microtask)", "micro"); });
    if (on("qm")) queueMicrotask(function () { add("queueMicrotask callback (a microtask)", "micro"); });
    if (on("busy")) {
      var end = Date.now() + 200;
      while (Date.now() < end) { }
      add("busy loop finished, 200 ms later", "sync");
    }
    add("script end", "sync");
  });
})();
</script>
</body>
</html>
`;

export const DESIGN = {
	input: {
		goal: "Learn SQL well enough to analyse my own spending data",
		why: "I keep my spending in a spreadsheet and want to ask it questions it cannot answer today.",
		background: "I write JavaScript every week and have used spreadsheets, but I have never written a query.",
		hoursPerWeek: 4,
		preferences: "A free book or course with exercises I can run on my own computer.",
	},
	/** Minutes before now, and what the designer was doing. */
	activity: [
		{ minutesAgo: 8, text: "Searching for free SQL courses and books" },
		{ minutesAgo: 6, text: "Reading the table of contents of a free introductory SQL tutorial" },
		{ minutesAgo: 3, text: "Looking for exercises that can run on a local SQLite database" },
		{ minutesAgo: 1, text: "Checking that the links I plan to use are real pages" },
	],
};
