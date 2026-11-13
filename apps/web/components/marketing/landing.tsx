import Link from "next/link";
import type { PublicConfig } from "@renfy/core/contract";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { TrackCover } from "@/components/ui/art";
import { Equipment } from "@/components/ui/equipment";
import { Frost, Glass } from "@/components/ui/glass";
import { Ticks } from "@/components/ui/ticks";
import { cn } from "@/lib/cn";
import { AppShot, SiteFrame } from "./chrome";
import { appLd, faqLd, organizationLd, websiteLd } from "@/lib/structured-data";
import { primaryCta, safeSourceUrl } from "./config";
import { DAY_MINUTES, DAY_TICKS, FEATS, SETS, SHELF_TABS, SUBJECTS, TRACKS, landingQuestions } from "./data";
import { LEARN_PAGES } from "./learn-data";
import { InviteForm } from "./invite-form";
import { JsonLd } from "./json-ld";
import { SampleSet } from "./sample-set";
import { PricingTeaser } from "./pricing-teaser";

/** Where each review sits along the curve (x in the picture), and the label under it. */
const REVIEWS: ReadonlyArray<{ x: number; label: string; wide?: boolean }> = [
	{ x: 170, label: "1 day", wide: true },
	{ x: 300, label: "3 days" },
	{ x: 450, label: "7 days", wide: true },
	{ x: 620, label: "14 days" },
	{ x: 820, label: "30 days", wide: true },
	{ x: 1040, label: "60 days" },
];

/** One segment per stretch between reviews: it starts high and fades a little less each time. */
const FADES = [
	"M60 64C73.2 152.2 115 190 170 190",
	"M170 64C185.6 139.6 235 172 300 172",
	"M300 64C318 127 375 154 450 154",
	"M450 64C470.4 115.8 535 138 620 138",
	"M620 64C644 104.6 720 122 820 122",
	"M820 64C846.4 94.8 930 108 1040 108",
	"M1040 64C1054.4 87.8 1100 98 1160 98",
];

/** Where a segment ends: the last point of its path. */
const endOf = (d: string) => d.split(/[ C]/).slice(-2).map(Number) as [number, number];

/**
 * The forgetting curve, as a flat print: a navy line that fades and is lifted back at each review (the pink
 * dots), sky halftone under it, and a dashed grey line for what happens with no reviews. Every colour is a
 * class in marketing.css, set from the tokens, so it follows the theme. On a phone the labels grow and every
 * other one is left out (`.mh`).
 */
function ForgettingCurve() {
	return (
		<svg viewBox="0 0 1200 292" role="img" aria-labelledby="curve-t" aria-describedby="curve-d">
			<title id="curve-t">The forgetting curve, with and without reviews</title>
			<desc id="curve-d">
				Memory fades quickly after you learn something. Each review, after 1, 3, 7, 14, 30 and 60 days, lifts it back up, and it fades more slowly every time. Without
				reviews it keeps falling.
			</desc>
			<defs>
				<pattern id="curve-dots" width="7" height="7" patternUnits="userSpaceOnUse">
					<circle className="c-dot" cx="3.5" cy="3.5" r="1.4" />
				</pattern>
			</defs>
			<g className="c-tone" fill="url(#curve-dots)">
				{FADES.map((d) => (
					<path key={d} d={`${d}V250H${d.slice(1, d.indexOf(" "))}Z`} />
				))}
			</g>
			<path className="c-without" d="M60 64C104 196 250 240 520 242H1160" />
			<path
				className="c-guide"
				d={FADES.slice(0, REVIEWS.length)
					.map((d) => {
						const [x, y] = endOf(d);
						return `M${x} ${y}V64`;
					})
					.join("")}
			/>
			<path className="c-line" d={FADES.join("")} />
			<circle className="c-start wd" cx="60" cy="64" r="6.5" />
			<circle className="c-start ph" cx="60" cy="64" r="13" />
			<g className="c-review">
				{REVIEWS.map((r) => (
					<g key={r.x}>
						<circle className="wd" cx={r.x} cy="64" r="7" />
						<circle className="ph" cx={r.x} cy="64" r="15" />
					</g>
				))}
			</g>
			<path className="c-axis" d={`M60 250H1160${[60, ...REVIEWS.map((r) => r.x)].map((x) => `M${x} 250v7`).join("")}`} />
			<g className="c-label" textAnchor="middle">
				<text x="60" y="278">
					Learned
				</text>
				{REVIEWS.map((r) => (
					<text key={r.x} x={r.x} y="278" className={r.wide ? "mh" : undefined}>
						{r.label}
					</text>
				))}
			</g>
			<text className="c-label halo" x="1150" y="232" textAnchor="end">
				Without reviews
			</text>
			<text className="c-label c-with" x="1160" y="44" textAnchor="end">
				With Renfy
			</text>
		</svg>
	);
}

export function Landing({ config }: { config: PublicConfig }) {
	const cta = primaryCta(config.signups, "landing", config.pricing);
	const questions = landingQuestions(config.pricing);
	const open = config.signups === "open";
	const invite = config.signups === "invite";
	const noteEnd = open ? (config.pricing ? "Start with a 7-day free trial." : "Renfy is free.") : invite ? "Invite only for now." : "Sign in to carry on.";
	return (
		<SiteFrame config={config} page="landing">
			<RedirectIfSignedIn />
			<JsonLd data={[organizationLd(safeSourceUrl(config.sourceUrl)), websiteLd(), appLd(config.plans, config.pricing), faqLd(questions)]} />
			<main className="lnd">
				<Glass field="hero" className="hero">
					<div className="wrap hero-in">
						<div className="hero-copy">
							<Frost className="hero-tag">A gym for thinking and learning</Frost>
							<h1>
								Three sets a day.{" "}
								<br />
								What you learn stays.
							</h1>
							<p className="lede">Renfy turns anything you want to learn into a short daily workout, with a patient tutor beside you and a memory that won&apos;t let it fade.</p>
							<div className="cta">
								<a className="btn pill big" href="#try">
									Try one set
								</a>
								{open || config.signups === "closed" ? (
									<Link className="hero-link" href="/sign-in">
										Sign in
									</Link>
								) : (
									<a className="hero-link" href={cta.href}>
										{cta.label}
									</a>
								)}
							</div>
							<p className="note">
								No sign-up to try. {noteEnd}
								{invite ? (
									<>
										{" "}
										<a href="#request">Ask for one.</a>
									</>
								) : null}
							</p>
						</div>
						{/* A picture of the app, not part of it: nothing here is read out or can be pressed. */}
						<div className="hero-art" aria-hidden="true">
							<Frost className="hero-today">
								<div className="hd">
									<span>Today</span>
									<span className="mono">about 30 min</span>
								</div>
								<div className="row">
									<span className="mono">Set 1</span>
									<span>Warm up</span>
									<span className="end">Done</span>
								</div>
								<div className="row">
									<span className="mono">Set 2</span>
									<span>
										Learn<span className="now">Now</span>
									</span>
									<Ticks total={10} done={7} label="7 of 10" tone="glass" />
								</div>
								<div className="row">
									<span className="mono">Set 3</span>
									<span>Practise</span>
									<span className="mono">10 min</span>
								</div>
							</Frost>
							<Frost className="hero-review">
								<div className="hd">
									<span>Review</span>
									<span className="mono">due today</span>
								</div>
								<p className="q">Why does a determinant of zero mean the matrix flattens space?</p>
								<span className="btn pill sm">Show answer</span>
							</Frost>
						</div>
					</div>
				</Glass>

				<div className="wrap">
					<section className="sec try" id="try" aria-labelledby="try-h">
						<div className="head c">
							<p className="eyebrow">Try one set</p>
							<h2 id="try-h">Feel it in a minute.</h2>
							<p className="sub">Learn one idea, answer one question, then recall it. That is a set. No sign-up, nothing to install.</p>
						</div>
						<SampleSet cta={cta} />
					</section>

					<section className="sec" id="day" aria-labelledby="day-h">
						<div className="head">
							<p className="eyebrow">How a day works</p>
							<h2 id="day-h">
								Three sets.{" "}
								<br />
								Then you&apos;re done.
							</h2>
							<p className="sub">No endless feed and no guilt. Renfy plans today&apos;s session for the time you have, and tells you when to stop.</p>
						</div>
						<div className="day">
							<ol>
								{SETS.map((s, i) => (
									<li className="day-row" key={s.foot}>
										<Equipment kind={s.kind} size={48} className="eq" />
										<span className="name">
											<span className="mono">Set {i + 1}</span> {s.foot}
										</span>
										<span className="what">{s.what}</span>
										<Ticks total={DAY_TICKS} done={Math.round((s.minutes / DAY_MINUTES) * DAY_TICKS)} label={`About ${s.minutes} of the day's ${DAY_MINUTES} minutes`} className="reps" />
										<span className="mono time">{s.chip}</span>
									</li>
								))}
							</ol>
							<div className="day-row total">
								<span className="what">That is the whole day.</span>
								<Ticks total={DAY_TICKS} done={DAY_TICKS} label={`About ${DAY_MINUTES} minutes in all`} className="reps" />
								<span className="mono time">about {DAY_MINUTES} min</span>
							</div>
						</div>
						<div className="shot big">
							<AppShot name="today" alt="Renfy's Today page: a three-set workout with a warm-up, a lesson and practice." />
						</div>
						<p className="cap">Screenshots on this page use sample data.</p>
					</section>

					<section className="sec" id="stick" aria-labelledby="stick-h">
						<div className="head">
							<p className="eyebrow">What makes it stick</p>
							<h2 id="stick-h">
								You forget on a curve.{" "}
								<br />
								Renfy trains against it.
							</h2>
							<p className="sub">Everything you finish comes back for a short review after 1, 3, 7, 14, 30 and 60 days: right when it is about to fade.</p>
						</div>
						<div className="curve rf-grain">
							<ForgettingCurve />
						</div>
					</section>

					{FEATS.map((f) => (
						<section className={`feat${f.flip ? " flip" : ""}`} aria-label={f.eyebrow} key={f.shot}>
							<div className="ft">
								<p className="eyebrow">{f.eyebrow}</p>
								<h2>{f.title}</h2>
								<p className="sub">{f.sub}</p>
								<ul className="ticks">
									{f.ticks.map((t) => (
										<li key={t}>{t}</li>
									))}
								</ul>
							</div>
							<div className="shot">
								<AppShot name={f.shot} alt={f.alt} />
							</div>
						</section>
					))}

					<section className="sec" id="tracks" aria-labelledby="tracks-h">
						<div className="head">
							<p className="eyebrow">Tracks for any subject</p>
							<h2 id="tracks-h">Pick a track, or have one built.</h2>
							<p className="sub">Start from a curated track, paste a reading list you already have, or tell the tutor your goal and it designs a plan from the best free material on the web.</p>
						</div>
						{/* The tabs are radios; marketing.css shows the cards of the checked one, so they work with no script. */}
						<div className="shelf">
							<fieldset className="tabs">
								<legend className="vh">Show tracks from</legend>
								{[{ label: "Every shelf" }, ...SHELF_TABS].map((t, i) => (
									<label key={t.label}>
										<input type="radio" name="shelf" id={`shelf-${i}`} defaultChecked={i === 0} />
										{t.label}
									</label>
								))}
							</fieldset>
							<div className="tks">
								{TRACKS.map((t) => (
									<Link className={cn("tk", `in-${SHELF_TABS.findIndex((s) => s.area === t.area) + 1}`, t.home && "home")} key={t.slug} href={`/learn/${t.slug}`}>
										<span className="cover">
											<TrackCover id={t.id} variant="shelf" />
										</span>
										<span className="body">
											<b>{t.name}</b>
											<span className="on">{t.level}</span>
											<span className="meta">
												<span className="mono">{t.chip}</span>
												<span className="mono">about {t.hours} h</span>
											</span>
										</span>
									</Link>
								))}
								<div className="tk own">
									<span className="cover">
										<TrackCover id="built-for-your-goal" variant="shelf" />
									</span>
									<span className="body">
										<b>Or have one built</b>
										<span className="on">&ldquo;Understand transformers well enough to build one&rdquo;</span>
										<span className="meta">
											<span>Your goal, your plan</span>
										</span>
									</span>
								</div>
							</div>
						</div>
						<div className="cta more">
							<Link className="btn" href="/learn">
								See all {LEARN_PAGES.length} tracks
							</Link>
						</div>
					</section>

					<div className="marq-wrap">
						<p className="marq-cap">Curated tracks, or have one built for your goal</p>
						<div className="marq">
							<div className="rail">
								<ul className="track">
									{SUBJECTS.map((s) => (
										<li key={s}>{s}</li>
									))}
								</ul>
								<ul className="track dup" aria-hidden="true">
									{SUBJECTS.map((s) => (
										<li key={s}>{s}</li>
									))}
								</ul>
							</div>
						</div>
					</div>

					<section className="sec">
						<div className="split">
							<div className="board">
								<span className="ex">Example profile</span>
								<div className="prof">
									<div className="who">
										<div className="av">M</div>
										<div>
											<b>Maya</b>
											<span>Training here since March 2026</span>
										</div>
										<span className="url">@maya</span>
									</div>
									<div className="topic">
										<span>Linear algebra</span>
										<div className="t"><i style={{ width: "88%" }} /></div>
										<small>Solid</small>
									</div>
									<div className="topic">
										<span>Python</span>
										<div className="t"><i style={{ width: "76%" }} /></div>
										<small>Solid</small>
									</div>
									<div className="topic build">
										<span>Probability</span>
										<div className="t"><i style={{ width: "52%" }} /></div>
										<small>Building</small>
									</div>
									<div className="topic fade">
										<span>SQL joins</span>
										<div className="t"><i style={{ width: "34%" }} /></div>
										<small>Fading</small>
									</div>
									<p className="honest">When Maya says she&apos;s very sure, she is right about 9 times in 10.</p>
								</div>
								<ul className="notes">
									<li>
										<small>Takeaway, maths</small>A matrix is a machine that moves space.
									</li>
									<li className="soft">
										<small>Takeaway, Python</small>A dict is a shelf of labelled boxes.
									</li>
									<li>
										<small>Takeaway, SQL</small>A join lines up rows that share a key.
									</li>
								</ul>
							</div>
							<div>
								<p className="eyebrow">A profile that can&apos;t be faked</p>
								<h2>Show what you actually know.</h2>
								<p className="sub">Here is what an example profile looks like. Not trophies or streak counts. Your public page shows what you know today, how well it has held up, and how honest your confidence is.</p>
								<ul className="ticks">
									<li>Strength comes from reviews you really passed.</li>
									<li>What you stop practising visibly fades.</li>
									<li>Private until you switch it on, and you choose what shows.</li>
								</ul>
							</div>
						</div>
					</section>

					{config.pricing ? <PricingTeaser plans={config.plans} /> : null}

					<section className="sec" id="questions" aria-labelledby="qa-h">
						<div className="head c">
							<p className="eyebrow">Questions</p>
							<h2 id="qa-h">Plain answers.</h2>
						</div>
						<div className="qs">
							{questions.map(({ q, a }) => (
								<details key={q}>
									<summary>{q}</summary>
									<p>{a}</p>
								</details>
							))}
						</div>
					</section>

					{invite ? (
						<section className="sec ask" id="request" aria-labelledby="ask-h">
							<div>
								<p className="eyebrow">No invite yet?</p>
								<h2 id="ask-h">Ask for a place.</h2>
								<p className="sub">Leave your email and what you want to learn. The person who runs Renfy reads every request and sends invite links themself, so it can take a few days.</p>
							</div>
							<InviteForm />
						</section>
					) : null}

					<Glass field="band" className="cta-band">
						<div className="cta-band-in">
							<h2>Your first set is waiting.</h2>
							<p>Fifteen minutes today is enough to start.</p>
							<div className="cta">
								<a className="btn pill big" href={cta.href}>
									{cta.label}
								</a>
								<a className="hero-link" href="#try">
									Try one set
								</a>
							</div>
						</div>
					</Glass>
				</div>
			</main>
		</SiteFrame>
	);
}
