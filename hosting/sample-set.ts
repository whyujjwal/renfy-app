/**
 * "Try one set": a sample lesson, recall and finish that a visitor can click
 * through on the landing page with no sign-up. HTML and CSS only (the page's
 * Content-Security-Policy forbids script): the steps are `:target` panels, the
 * answers are radio inputs, the takeaway is a `<details>`. With CSS off every
 * step simply stacks in reading order. The words are written, not generated,
 * and the page says so: the real tutor adapts to the learner.
 */
import { esc } from "./pages.ts";

export interface SampleCta {
	href: string;
	label: string;
}

const OPTIONS: Array<[string, string, string, string]> = [
	["a", "Straight away", "Straight away, while it is still fresh in your head.", "Not quite, and it is a very natural guess. Going over it straight away feels good because it is still easy, and easy practice does little for memory. The better moment is a day or so later, when it takes a little effort to pull back."],
	["b", "A day or so later", "A day or so later, just as it starts to slip.", "Yes. A day later it has started to slip, so bringing it back takes some effort, and that effort is what makes it last. The next gap can then be longer: a few days, then a week."],
	["c", "The night before", "The night before you need it.", "That gets many people through one exam, and most of us have done it. But it fades again within days. The same time spread out keeps it far longer, so a day or so after learning is a better moment."],
];

const TAKEAWAY = "Go over it just as it starts to slip, then wait a little longer each time.";
/** "Tutor", plus the answer it is replying to for anyone reading without styles or with a screen reader. */
const LEAD = (short: string) => `Tutor<span class="vh">, on the answer ${esc(short)}:</span>`;

export const SAMPLE_CSS = `
.ts{margin-top:40px;max-width:760px;margin-inline:auto}
.ts-bar{display:flex;align-items:center;gap:10px;margin:0 0 12px;font:12.5px var(--mono);color:var(--muted)}
.ts-bar span{display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 13px;border-radius:99px;border:1px solid var(--line);background:var(--card)}
.ts-bar span::before{content:"";width:8px;height:8px;border-radius:50%;border:1.5px solid var(--muted)}
.ts-bar .sep{width:18px;height:1px;padding:0;border:0;background:var(--line);border-radius:0}
.ts-bar .sep::before{display:none}
.ts:has(#try-learn:target) .b1,.ts:not(:has(.ts-step:target)) .b1,.ts:has(#try-recall:target) .b2,.ts:has(#try-done:target) .b3{color:var(--ink);border-color:var(--blue);background:var(--wash);background:color-mix(in srgb,var(--blue) 9%,var(--card))}
.ts:has(#try-learn:target) .b1::before,.ts:not(:has(.ts-step:target)) .b1::before,.ts:has(#try-recall:target) .b2::before,.ts:has(#try-done:target) .b3::before{background:var(--blue);border-color:var(--blue)}
.ts-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:30px 32px 30px;box-shadow:0 30px 60px -34px rgb(30 50 140/.28),0 2px 6px rgb(0 0 0/.04);text-align:left}
.ts-step{scroll-margin-top:150px}
.ts-step+.ts-step{display:none}
.ts:has(#try-recall:target) #try-learn,.ts:has(#try-done:target) #try-learn,.ts:has(#try-done:target) #try-recall{display:none}
.ts:has(#try-recall:target) #try-recall,.ts:has(#try-done:target) #try-done{display:block}
.ts-kicker{font:12.5px var(--mono);color:var(--muted)}
.ts h3{margin:10px 0 0;font-size:clamp(26px,3.4vw,36px);letter-spacing:-.045em}
.ts-lesson{margin-top:14px;font-size:19px;line-height:1.55;max-width:38rem}
.ts-q{margin-top:26px;padding-top:22px;border-top:1px solid var(--line);font:500 19px/1.35 "Bricolage Grotesque","Instrument Sans",sans-serif;letter-spacing:-.02em}
.ts-opts{display:grid;gap:10px;margin-top:14px}
.ts-opt{position:relative;display:flex;gap:12px;align-items:flex-start;padding:13px 16px;border:1px solid var(--line);border-radius:12px;background:var(--page);font-size:16.5px;line-height:1.4;cursor:pointer}
.ts-opt:hover{border-color:var(--blue)}
.ts-opt input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.ts-opt::before{content:"";flex:none;width:20px;height:20px;margin-top:1px;border-radius:50%;border:1.5px solid var(--muted);background:var(--card)}
.ts-opt:has(input:checked){border-color:var(--blue);background:var(--wash);background:color-mix(in srgb,var(--blue) 8%,var(--card))}
.ts-opt:has(input:checked)::before{border-color:var(--blue);background:var(--blue) radial-gradient(circle,#fff 0 3.5px,transparent 4px)}
.ts-opt:has(input:focus-visible){outline:3px solid var(--blue);outline-offset:2px}
.ts-reply{display:none;margin-top:16px;padding:14px 16px;border-radius:12px;background:var(--wash);background:color-mix(in srgb,var(--blue) 8%,var(--card));font-size:16.5px;line-height:1.5}
.ts-reply .lead{display:block;margin-bottom:4px;font:12.5px var(--mono);color:var(--muted)}
.ts .vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.ts-reply.no{background:var(--t-butter)}
.ts-reply.no .lead{color:inherit;opacity:.7}
.ts-card:has(#a-a:checked) .ra,.ts-card:has(#a-b:checked) .rb,.ts-card:has(#a-c:checked) .rc{display:block}
.ts-card:has(.ts-opt input:checked) .ts-pick{display:none}
.ts-card:not(:has(.ts-opt input:checked)) .n1{display:none}
.ts-card:not(:has(.ts-rate input:checked)) .after{display:none}
.ts-pick{margin-top:16px;font-size:14.5px;color:var(--muted)}
.ts-next{margin-top:20px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.ts-btn{display:inline-flex;align-items:center;justify-content:center;height:50px;padding:0 24px;border-radius:10px;border:0;border-bottom:2px solid var(--edge);background:var(--blue);color:#fff;font:700 16.5px "Instrument Sans",sans-serif;cursor:pointer}
.ts-btn:hover{filter:brightness(1.07)}
.ts-btn:active{border-bottom-width:0}
.ts-btn.quiet{background:transparent;color:var(--ink);border:1px solid var(--line);font-weight:600}
.ts-peek{margin-top:20px}
.ts-peek summary{display:inline-flex;align-items:center;height:48px;padding:0 22px;border-radius:10px;border:1px solid var(--line);background:var(--page);font-weight:600;cursor:pointer;list-style:none}
.ts-peek summary::-webkit-details-marker{display:none}
.ts-peek summary:hover{border-color:var(--blue)}
.ts-peek summary:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.ts-peek[open] summary{display:none}
.ts-take{margin-top:0;padding:18px 20px;border-radius:12px;background:var(--t-sand);font:500 21px/1.35 "Bricolage Grotesque","Instrument Sans",sans-serif;letter-spacing:-.025em}
.ts-take small{display:block;margin-bottom:6px;font:12px var(--mono);letter-spacing:0;opacity:.65}
.ts-how{margin-top:18px;font-size:15.5px;color:var(--muted)}
.ts-rate{display:flex;gap:10px;margin-top:10px}
.ts-rate label{position:relative;flex:1;display:flex;align-items:center;justify-content:center;height:50px;border:1px solid var(--line);border-radius:10px;background:var(--page);font-weight:600;cursor:pointer}
.ts-rate label:hover{border-color:var(--blue)}
.ts-rate input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.ts-rate label:has(input:checked){border-color:var(--blue);background:var(--blue);color:#fff}
.ts-rate label:has(input:focus-visible){outline:3px solid var(--blue);outline-offset:2px}
.ts-done h3{font-size:clamp(30px,4vw,44px)}
.ts-did{margin-top:16px;display:grid;gap:7px;font-size:17px}
.ts-did li::before{content:"";display:inline-block;width:18px;height:18px;margin:0 11px -3px 0;border-radius:50%;background:var(--blue) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M5 9.4l2.6 2.6L13 6.6' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
.ts-back{margin-top:24px;padding:18px 20px;border-radius:12px;background:var(--t-sand)}
.ts-back p{font-size:16.5px}
.ts-days{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ts-days span{display:inline-flex;align-items:center;height:32px;padding:0 14px;border-radius:99px;background:var(--card);border:1px solid var(--line);font:600 14px "Instrument Sans",sans-serif}
.ts-rateline{display:none}
.ts:has(#r-yes:checked) .ry,.ts:has(#r-no:checked) .rn{display:block}
.ts-end{margin-top:26px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.ts-end a.again{font-size:15px;color:var(--muted);text-decoration:underline;text-underline-offset:3px}
.ts-fine{margin-top:16px;font-size:14.5px;color:var(--muted);text-align:center}
@media (max-width:560px){
 .ts{margin-top:28px}
 .ts-card{padding:22px 18px}
 .ts-lesson{font-size:17.5px}
 .ts-bar{gap:6px}
 .ts-bar span{padding:0 10px}
 .ts-next .ts-btn,.ts-end .ts-btn{width:100%}
 .ts-next{justify-content:stretch}
 .ts-take{font-size:19px}
}
`;

/** The whole section body (the card and its note). `cta` is the real call to action, shown at the end. */
export function sampleSetHtml(cta: SampleCta): string {
	const opts = OPTIONS.map(([k, , text]) => `<label class="ts-opt"><input type="radio" name="answer" id="a-${k}" value="${k}"><span>${esc(text)}</span></label>`).join("");
	const replies = OPTIONS.map(([k, short, , reply]) => `<p class="ts-reply r${k}${k === "b" ? "" : " no"}"><span class="lead">${LEAD(short)}</span>${esc(reply)}</p>`).join("");
	return `<div class="ts">
 <div class="ts-bar" aria-hidden="true"><span class="b1">Learn</span><span class="sep"></span><span class="b2">Recall</span><span class="sep"></span><span class="b3">Done</span></div>
 <div class="ts-card">
  <section class="ts-step" id="try-learn" aria-labelledby="try-learn-h">
   <p class="ts-kicker">Sample set, step 1 of 3: learn</p>
   <h3 id="try-learn-h">Why spacing beats cramming</h3>
   <p class="ts-lesson">Right after you learn something, you forget it quickly. Then the forgetting slows down. Each time you bring it back just as it starts to slip, it fades more slowly than before. That is why the same hour of study, spread over several days, sticks longer than the same hour in one sitting.</p>
   <p class="ts-q" id="try-q">You learn a new idea on Monday. When is the best time to go over it again?</p>
   <div class="ts-opts" role="radiogroup" aria-labelledby="try-q">${opts}</div>
   <p class="ts-pick">Pick one to see what the tutor says.</p>
   ${replies}
   <div class="ts-next n1"><a class="ts-btn" href="#try-recall">Next: recall</a></div>
  </section>
  <section class="ts-step" id="try-recall" aria-labelledby="try-recall-h">
   <p class="ts-kicker">Sample set, step 2 of 3: recall</p>
   <h3 id="try-recall-h">What did you just take away?</h3>
   <p class="ts-how">Say it to yourself in your own words first. Then check.</p>
   <details class="ts-peek"><summary>Show a takeaway</summary><p class="ts-take"><small>One way to put it</small>${esc(TAKEAWAY)}</p>
    <p class="ts-how">How did yours compare?</p>
    <div class="ts-rate" role="radiogroup" aria-label="How did yours compare?"><label><input type="radio" name="rate" id="r-yes" value="yes">Had it</label><label><input type="radio" name="rate" id="r-no" value="no">Not yet</label></div>
   </details>
   <div class="ts-next after"><a class="ts-btn" href="#try-done">Finish the set</a></div>
  </section>
  <section class="ts-step ts-done" id="try-done" aria-labelledby="try-done-h">
   <p class="ts-kicker">Sample set, step 3 of 3: done</p>
   <h3 id="try-done-h">Set complete</h3>
   <ul class="ts-did"><li>Learned one idea</li><li>Answered one question</li><li>Recalled it in your own words</li></ul>
   <div class="ts-back">
    <p class="ts-rateline ry">You had it, so the next gap can be longer.</p>
    <p class="ts-rateline rn">Not yet is fine. That is exactly what the coming back is for.</p>
    <p>In the real thing, this comes back tomorrow, then in 3 days, then 7.</p>
    <div class="ts-days" aria-hidden="true"><span>Tomorrow</span><span>In 3 days</span><span>In 7 days</span></div>
   </div>
   <div class="ts-end"><a class="ts-btn" href="${esc(cta.href)}">${esc(cta.label)}</a><a class="again" href="#try-learn">Try it again</a></div>
  </section>
 </div>
 <p class="ts-fine">This is a sample, so nothing here is saved. The real tutor adapts to you: your goal, your pace and your answers.</p>
</div>`;
}
