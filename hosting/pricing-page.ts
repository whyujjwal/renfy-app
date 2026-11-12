/**
 * The public pricing page at `/pricing`, shown only when RENFY_PRICING=on.
 * Same rules as the landing page: static HTML and CSS, no script, no other
 * site. The monthly / yearly switch is two radio inputs and `:has()`. Nothing
 * here takes payment (payments do not exist yet): the buttons lead into the
 * trial, join or request-an-invite flow, whichever RENFY_SIGNUPS allows.
 */
import { SITE_CSS, primaryCta, siteFooter, siteHead, siteNav, safeSourceUrl, type SiteOptions } from "./landing-page.ts";
import { esc } from "./pages.ts";
import { PLAN_FACTS, PRICING_QUESTIONS, bestYearlySavingPercent, yearlyPerMonth, yearlySaving, type PlanFact } from "./pricing.ts";

const TITLE = "Renfy prices: try free for 7 days";
const DESCRIPTION = "Renfy plans: a 7-day free trial, then Steady, Daily or Own key. About how many half-hour sessions each includes, and what happens when a month's tutoring is used up.";

const PRICING_CSS = `
.pp{padding-top:72px}
.pp-head{text-align:center;max-width:44rem;margin:0 auto}
.pp-head h1{font-size:clamp(40px,6.4vw,76px);margin-top:14px;text-wrap:balance}
.pp-head .sub{margin-inline:auto}
.sw{display:flex;width:max-content;max-width:100%;margin:34px auto 0;padding:4px;border-radius:99px;background:var(--card);border:1px solid var(--line)}
.sw label{position:relative;display:flex;align-items:center;gap:8px;height:42px;padding:0 20px;border-radius:99px;font-weight:600;font-size:15.5px;cursor:pointer;white-space:nowrap}
.sw input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.sw label:has(input:checked){background:var(--blue);color:#fff}
.sw label:has(input:focus-visible){outline:3px solid var(--blue);outline-offset:3px}
.sw small{font:12px var(--mono);opacity:.8}
.pp:not(:has(#bill-y:checked)) .y,.pp:has(#bill-y:checked) .m{display:none}
.plans{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:44px;align-items:stretch}
.pl{position:relative;display:flex;flex-direction:column;padding:26px 24px 24px;border-radius:12px;background:var(--card);border:1px solid var(--line)}
.pl.rec{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue),0 24px 50px -28px rgb(47 91 255/.5)}
.pl h2{font-size:26px;margin:0;letter-spacing:-.04em}
.pl .tag{position:absolute;left:22px;top:-13px;display:inline-flex;height:26px;align-items:center;padding:0 11px;border-radius:99px;background:var(--blue);color:#fff;font:600 12.5px "Instrument Sans",sans-serif;white-space:nowrap}
.pl .for{margin-top:6px;min-height:3em;font-size:15px;color:var(--muted)}
.pl .price{margin-top:18px;font:500 56px/1 "Bricolage Grotesque",sans-serif;letter-spacing:-.055em}
.pl .price small{font:500 15px "Instrument Sans",sans-serif;letter-spacing:0;color:var(--muted)}
.pl .per{display:block;margin-top:6px;min-height:1.5em;font-size:14.5px;color:var(--muted)}
.pl .ses{margin-top:16px;padding:10px 12px;border-radius:10px;background:var(--wash);background:color-mix(in srgb,var(--blue) 8%,var(--card));font-size:15px;font-weight:600}
.pl ul.pts{margin-top:16px;display:grid;gap:8px;font-size:15px}
.pl ul.pts li{display:flex;gap:10px}
.pl ul.pts li::before{content:"";flex:none;width:18px;height:18px;margin-top:2px;border-radius:50%;background:var(--blue) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M5 9.4l2.6 2.6L13 6.6' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
.pl .go{margin-top:auto;padding-top:22px}
.pl .go .btn{width:100%;height:50px}
.pl .go .btn.blue{box-shadow:0 8px 22px -10px var(--blue)}
.pl .begin{margin-top:10px;font-size:13.5px;color:var(--muted);text-align:center}
.pp-note{margin-top:18px;text-align:center;font-size:15px;color:var(--muted)}
.pp-sec{margin-top:110px}
.incl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:36px}
.incl li{padding:20px 22px;border-radius:12px;background:var(--card);border:1px solid var(--line);font-size:16px}
.incl b{display:block;margin-bottom:4px;font:600 19px "Bricolage Grotesque",sans-serif;letter-spacing:-.03em}
.incl span{color:var(--muted);font-size:15px}
.used{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:56px;align-items:center;padding:44px;border-radius:12px;background:var(--t-sand)}
.used ol{display:grid;gap:12px;counter-reset:u}
.used li{display:flex;gap:14px;font-size:17px;counter-increment:u}
.used li::before{content:counter(u);flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--card);font:600 14px var(--mono)}
.qs{max-width:46rem;margin:36px auto 0}
.qs details{border-bottom:1px solid var(--line)}
.qs summary{display:flex;justify-content:space-between;gap:16px;padding:20px 2px;font:600 19px "Bricolage Grotesque",sans-serif;letter-spacing:-.03em;cursor:pointer;list-style:none}
.qs summary::-webkit-details-marker{display:none}
.qs summary::after{content:"+";font:400 22px var(--mono);color:var(--muted)}
.qs details[open] summary::after{content:"-"}
.qs summary:focus-visible{outline:3px solid var(--blue);outline-offset:2px;border-radius:6px}
.qs p{padding:0 2px 22px;font-size:16.5px;color:var(--muted);max-width:40rem}
.qs a{text-decoration:underline;text-underline-offset:3px;color:var(--blue)}
@media (max-width:1080px){.plans{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){.incl{grid-template-columns:repeat(2,minmax(0,1fr))}.used{grid-template-columns:1fr;gap:28px;padding:30px 24px}.pp-sec{margin-top:84px}}
@media (max-width:1080px){.plans{row-gap:30px}}
@media (max-width:620px){.plans,.incl{grid-template-columns:1fr}.pp{padding-top:44px}.pl .for{min-height:0}.sw label{padding:0 14px}}
`;

const INCLUDED: Array<[string, string]> = [
	["Three sets a day", "A warm-up of reviews, one lesson, and practice, sized to the time you have."],
	["Tracks for any subject", "Eleven ready-made tracks, or one designed around your goal."],
	["Reviews that come back", "Short checks after 1, 3, 7, 14, 30 and 60 days."],
	["Takeaways and recall", "Your own words, kept in a searchable notebook."],
	["Your week in review", "A weekly goal, a calendar and each track's pace."],
	["Your data is yours", "Download a full backup whenever you like."],
];

function planCard(p: PlanFact, cta: { href: string; label: string }): string {
	const per = yearlyPerMonth(p);
	const save = yearlySaving(p);
	const price = p.monthly === 0
		? `<p class="price">Free<small> for 7 days</small></p><span class="per">Then pick a plan, or simply stop</span>`
		: `<p class="price m">$${p.monthly}<small> a month</small></p><span class="per m">or $${p.yearly} a year</span>
    <p class="price y">$${p.yearly}<small> a year</small></p><span class="per y">About $${per} a month${save > 0 ? `, so you save $${save}` : ""}</span>`;
	return `<li class="pl${p.recommended ? " rec" : ""}">
   ${p.recommended ? `<span class="tag">A good place to start</span>` : ""}
   <h2>${esc(p.name)}</h2>
   <p class="for">${esc(p.for)}</p>
   ${price}
   <p class="ses">${esc(p.sessions.charAt(0).toUpperCase() + p.sessions.slice(1))}</p>
   <ul class="pts">${p.points.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
   <div class="go"><a class="btn big${p.recommended ? " blue" : ""}" href="${esc(cta.href)}">${esc(cta.label)}</a><p class="begin">${p.id === "trial" ? "No card needed." : "You begin with the 7-day free trial."}</p></div>
  </li>`;
}

export function pricingPage(opts: SiteOptions = {}): string {
	const cta = primaryCta(opts, "pricing");
	const src = safeSourceUrl(opts.sourceUrl);
	const questions = PRICING_QUESTIONS.map(({ q, a }) => {
		const link = q === "Is the code open?" && src ? ` <a href="${esc(src)}">Read the source code.</a>` : "";
		return `<details><summary>${esc(q)}</summary><p>${esc(a)}${link}</p></details>`;
	}).join("");
	const body = `
${siteNav(opts, "pricing")}
<main class="pp">
<div class="wrap">
 <header class="pp-head">
  <p class="eyebrow">Pricing</p>
  <h1>Try it free. Then pick your pace.</h1>
  <p class="sub">Start with a 7-day trial, about four half-hour sessions. If it sticks, choose the plan that fits how often you want to learn.</p>
 </header>
 <div class="sw" role="radiogroup" aria-label="Billing">
  <label><input type="radio" name="bill" id="bill-m" value="monthly" checked>Monthly</label>
  <label><input type="radio" name="bill" id="bill-y" value="yearly">Yearly <small>save up to ${bestYearlySavingPercent()}%</small></label>
 </div>
 <ul class="plans">
  ${PLAN_FACTS.map((p) => planCard(p, cta)).join("\n  ")}
 </ul>
 <p class="pp-note">Start with the trial. No card is asked for when you start. A session is about half an hour; the counts here are estimates.</p>

 <section class="pp-sec" aria-labelledby="inc-h">
  <div class="head"><p class="eyebrow">Every plan</p><h2 id="inc-h">What you get, whichever you pick.</h2></div>
  <ul class="incl">${INCLUDED.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}</ul>
 </section>

 <section class="pp-sec" aria-labelledby="used-h">
  <div class="used">
   <div><p class="eyebrow">If you use it all</p><h2 id="used-h">A calm landing, not a wall.</h2><p class="sub">Some months you will learn more than usual. Here is what happens when a month's tutoring runs out.</p></div>
   <ol>
    <li>You finish the session you are in.</li>
    <li>Everything you have written stays yours. You can still read past lessons, your notebook and your progress.</li>
    <li>Tutoring comes back on your date each month, or you can move up a plan.</li>
   </ol>
  </div>
 </section>

 <section class="pp-sec" aria-labelledby="q-h">
  <div class="head" style="text-align:center;margin-inline:auto"><p class="eyebrow">Questions</p><h2 id="q-h">Plain answers.</h2></div>
  <div class="qs">${questions}</div>
 </section>

 <div class="final">
  <div class="arc"></div>
  <h2>Your first set is waiting.</h2>
  <p>Try a sample set on the home page first, if you like. It takes a minute.</p>
  <div class="cta"><a class="btn big" href="${esc(cta.href)}">${esc(cta.label)}</a><a class="btn big line" href="/#try">Try one set</a></div>
 </div>
</div>
</main>
${siteFooter(opts)}
`;
	return `${siteHead(TITLE, DESCRIPTION, SITE_CSS + PRICING_CSS)}
<body>${body}</body></html>`;
}
