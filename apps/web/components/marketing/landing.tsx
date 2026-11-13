import Link from "next/link";
import type { PublicConfig } from "@renfy/core/contract";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { Frost, Glass } from "@/components/ui/glass";
import { Ticks } from "@/components/ui/ticks";
import { AppShot, ARROW, SiteFrame } from "./chrome";
import { appLd, faqLd, organizationLd, websiteLd } from "@/lib/structured-data";
import { primaryCta, safeSourceUrl } from "./config";
import { FEATS, SETS, SUBJECTS, TRACKS, landingQuestions } from "./data";
import { LEARN_PAGES } from "./learn-data";
import { InviteForm } from "./invite-form";
import { JsonLd } from "./json-ld";
import { SampleSet } from "./sample-set";
import { PricingTeaser } from "./pricing-teaser";

const BOOK = (
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
		<path d="M5 17a3 3 0 0 1 3-3h11" fill="none" stroke="currentColor" strokeWidth="1.8" />
	</svg>
);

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
			<main>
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

					<section className="sec" id="day">
						<div className="head">
							<p className="eyebrow">How a day works</p>
							<h2>Three sets. Then you&apos;re done.</h2>
							<p className="sub">No endless feed and no guilt. Renfy plans today&apos;s session for the time you have, and tells you when to stop.</p>
						</div>
						<div className="grid3">
							{SETS.map((s) => (
								<article className="cv" key={s.title} style={{ "--c": `var(--t-${s.tint})` } as React.CSSProperties}>
									<div className="pic">
										<img src={`/site/${s.img}.webp`} width={400} height={400} alt="" />
									</div>
									<h3>{s.title}</h3>
									<ul>
										{s.lines.map((l) => (
											<li key={l}>{l}</li>
										))}
									</ul>
									<span className="chip">{s.chip}</span>
									<div className="foot">
										<span>{s.foot}</span>
										<span className="ar">{ARROW}</span>
									</div>
								</article>
							))}
						</div>
						<div className="shot big">
							<div className="bar">
								<i />
								<i />
								<i />
								<span>Today</span>
							</div>
							<AppShot name="today" alt="Renfy's Today page: a three-set workout with a warm-up, a lesson and practice." />
						</div>
						<p className="cap">Screenshots on this page use sample data.</p>
					</section>

					<div className="band" id="stick">
						<div className="glow" />
						<img src="/site/stopwatch.webp" width={400} height={400} alt="" />
						<p className="eyebrow">What makes it stick</p>
						<h2>You forget on a curve. Renfy trains against it.</h2>
						<p className="sub">Everything you finish comes back for a short review after 1, 3, 7, 14, 30 and 60 days: right when it is about to fade.</p>
						<div className="curve">
							<svg viewBox="0 0 1100 250" role="img" aria-label="Six reviews, spaced further apart each time, keep what you learned strong.">
								<path
									d="M20 40 C52 154 86 195 110 205 M110 40 C153 142 198 179 230 188 M230 40 C284 127 340 158 380 166 M380 40 C448 110 519 136 570 142 M570 40 C649 91 731 110 790 114 M790 40 C873 72 958 83 1020 86 M1020 40 C1046 51 1066 61 1085 62"
									fill="none"
									stroke="#4268f5"
									strokeWidth="5"
									strokeLinecap="round"
								/>
								<path d="M110 205V40 M230 188V40 M380 166V40 M570 142V40 M790 114V40 M1020 86V40" stroke="#4268f5" strokeWidth="2" strokeDasharray="3 7" opacity=".7" />
								<g fill="#fff">
									<circle cx="20" cy="40" r="9" fill="#ffc53d" />
									{[110, 230, 380, 570, 790, 1020].map((x) => (
										<circle key={x} cx={x} cy="40" r="9" />
									))}
								</g>
								<g textAnchor="middle">
									<text x="34" y="240">Learned</text>
									<text x="110" y="240" className="mh">1 day</text>
									<text x="230" y="240">3 days</text>
									<text x="380" y="240" className="mh">7 days</text>
									<text x="570" y="240">14 days</text>
									<text x="790" y="240" className="mh">30 days</text>
									<text x="1020" y="240">60 days</text>
								</g>
							</svg>
						</div>
					</div>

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
								<div className="bar">
									<i />
									<i />
									<i />
								</div>
								<AppShot name={f.shot} alt={f.alt} />
							</div>
						</section>
					))}

					<section className="sec" id="tracks">
						<div className="head">
							<p className="eyebrow">Tracks for any subject</p>
							<h2>Pick a track, or have one built.</h2>
							<p className="sub">Start from a curated track, paste a reading list you already have, or tell the tutor your goal and it designs a plan from the best free material on the web.</p>
						</div>
						<div className="tracks">
							{TRACKS.map((t) => (
								<Link className={`tk p${t.pat}`} key={t.name} href={`/learn/${t.slug}`} style={{ "--c": `var(--t-${t.tint})` } as React.CSSProperties}>
									<div className="folder">
										<div className="face">
											<b>{t.name}</b>
											<img src={`/site/book-closed-${t.book}.webp`} width={400} height={400} alt="" />
										</div>
									</div>
									<span className="chip">{t.chip}</span>
								</Link>
							))}
							<div className="tk own p3">
								<div className="folder">
									<div className="face">
										<b>Or have one built</b>
										<div className="goal">&ldquo;Understand transformers well enough to build one&rdquo;</div>
									</div>
								</div>
								<span className="chip">your goal</span>
							</div>
						</div>
						<div className="cta" style={{ marginTop: 28 }}>
							<Link className="btn line" href="/learn">
								See all {LEARN_PAGES.length} tracks
							</Link>
						</div>
					</section>

					<div className="marq-wrap">
						<p className="mono">Curated tracks, or have one built for your goal</p>
						<div className="marq">
							<div className="rail">
								<ul className="track">
									{SUBJECTS.map((s) => (
										<li key={s}>
											{BOOK}
											{s}
										</li>
									))}
								</ul>
								<ul className="track dup" aria-hidden="true">
									{SUBJECTS.map((s) => (
										<li key={s}>
											{BOOK}
											{s}
										</li>
									))}
								</ul>
							</div>
						</div>
					</div>

					<section className="sec">
						<div className="split">
							<div className="board">
								<span className="ex mono">Example profile</span>
								<div className="sheet" />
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
								<div className="stick s3"><small>Takeaway, Python</small>A dict is a shelf of labelled boxes.</div>
								<div className="stick s1"><small>Takeaway, maths</small>A matrix is a machine that moves space.</div>
								<div className="stick s2"><small>Takeaway, SQL</small>A join lines up rows that share a key.</div>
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
						<div className="head" style={{ textAlign: "center", marginInline: "auto" }}>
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

					<div className="final">
						<div className="arc" />
						<img className="a" src="/site/kettlebell-sun.webp" width={256} height={256} alt="" />
						<img className="b" src="/site/dumbbell.webp" width={400} height={400} alt="" />
						<h2>Your first set is waiting.</h2>
						<p>Fifteen minutes today is enough to start.</p>
						<div className="cta">
							<a className="btn big" href={cta.href}>
								{cta.label}
							</a>
							<a className="btn big line" href="#try">
								Try one set
							</a>
						</div>
					</div>
				</div>
			</main>
		</SiteFrame>
	);
}
