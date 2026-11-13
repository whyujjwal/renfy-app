import Link from "next/link";
import type { PublicConfig } from "@renfy/core/contract";
import { breadcrumbLd, courseLd, faqLd, itemListLd } from "@/lib/structured-data";
import { SiteFrame } from "./chrome";
import { primaryCta } from "./config";
import { SETS } from "./data";
import { JsonLd } from "./json-ld";
import { LEARN_PAGES, learnQuestions, learnShelves, plural, type LearnPage } from "./learn-data";

const tintOf = (tint: string) => ({ "--c": `var(--t-${tint})` }) as React.CSSProperties;

function Crumbs({ here }: { here?: string }) {
	return (
		<nav className="crumbs" aria-label="Breadcrumb">
			<Link href="/">Renfy</Link>
			<span aria-hidden="true">/</span>
			{here ? (
				<>
					<Link href="/learn">Tracks</Link>
					<span aria-hidden="true">/</span>
					<span aria-current="page">{here}</span>
				</>
			) : (
				<span aria-current="page">Tracks</span>
			)}
		</nav>
	);
}

function Final({ config }: { config: PublicConfig }) {
	const cta = primaryCta(config.signups, "pricing", config.pricing);
	return (
		<div className="final">
			<div className="arc" />
			<h2>Your first set is waiting.</h2>
			<p>Try a sample set on the home page first, if you like. It takes a minute.</p>
			<div className="cta">
				<a className="btn big" href={cta.href}>
					{cta.label}
				</a>
				<a className="btn big line" href="/#try">
					Try one set
				</a>
			</div>
		</div>
	);
}

/** /learn: every curated track by shelf, each linking to its own page. */
export function LearnIndex({ config }: { config: PublicConfig }) {
	return (
		<SiteFrame config={config} page="learn">
			<JsonLd
				data={[
					breadcrumbLd([
						{ name: "Renfy", path: "/" },
						{ name: "Tracks", path: "/learn" },
					]),
					itemListLd(LEARN_PAGES.map((p) => ({ name: p.heading, path: `/learn/${p.slug}` }))),
				]}
			/>
			<main className="lp">
				<div className="wrap">
					<Crumbs />
					<header className="lp-head">
						<p className="eyebrow">Tracks</p>
						<h1>Tracks built on the best free material.</h1>
						<p className="sub">
							Each track takes a well-loved free book, course or video series and turns it into one section a day, with a patient tutor beside you and reviews that bring it back before it
							fades.
						</p>
					</header>
					{learnShelves().map((shelf) => (
						<section key={shelf.area ?? "more"} className="lp-shelf" aria-labelledby={`shelf-${shelf.area ?? "more"}`}>
							<h2 id={`shelf-${shelf.area ?? "more"}`}>{shelf.label}</h2>
							<ul className="lp-grid">
								{shelf.pages.map((p) => (
									<li key={p.slug}>
										<Link className="lp-card" href={`/learn/${p.slug}`} style={tintOf(p.tint)}>
											<span className="mono">{p.levelLabel ? `${p.subject}, ${p.levelLabel.toLowerCase()}` : p.subject}</span>
											<b>{p.heading}</b>
											<span className="sum">{p.summary}</span>
											<span className="chip">
												{plural(p.count, p.unit)}, about {plural(p.hours, "hour")}
											</span>
										</Link>
									</li>
								))}
							</ul>
						</section>
					))}
					<section className="lp-sec" aria-labelledby="own-h">
						<div className="head">
							<p className="eyebrow">Something else in mind?</p>
							<h2 id="own-h">Have a track built for your goal.</h2>
							<p className="sub">
								Paste a reading list you already have, or tell the tutor what you want to be able to do. It designs a plan from the best free material on the web, and the same daily sets and
								reviews apply.
							</p>
						</div>
					</section>
					<Final config={config} />
				</div>
			</main>
		</SiteFrame>
	);
}

/** /learn/<slug>: one track, from the same data the app teaches from. */
export function LearnTrack({ config, page }: { config: PublicConfig; page: LearnPage }) {
	const cta = primaryCta(config.signups, "pricing", config.pricing);
	const units = page.unit === "problem" ? "problems" : "sections";
	// Tracks on the same shelf first, then the rest, a handful in all: the full list is one click away.
	const others = [...LEARN_PAGES.filter((p) => p.slug !== page.slug && p.area === page.area), ...LEARN_PAGES.filter((p) => p.slug !== page.slug && p.area !== page.area)].slice(0, 8);
	return (
		<SiteFrame config={config} page="learn">
			<JsonLd
				data={[
					breadcrumbLd([
						{ name: "Renfy", path: "/" },
						{ name: "Tracks", path: "/learn" },
						{ name: page.subject, path: `/learn/${page.slug}` },
					]),
					courseLd({ name: page.heading, description: page.summary, path: `/learn/${page.slug}`, hours: page.hours, materials: page.materials }, undefined, config.pricing),
					faqLd(learnQuestions(page, config.pricing)),
				]}
			/>
			<main className="lp">
				<div className="wrap">
					<Crumbs here={page.subject} />
					<header className="lp-head">
						<p className="eyebrow">{page.levelLabel ? `${page.subject} track, ${page.levelLabel.toLowerCase()}` : `${page.subject} track`}</p>
						<h1>{page.heading}</h1>
						<p className="sub">{page.summary}</p>
						{page.prerequisites ? (
							<p className="lp-fine">
								<b>Before you start.</b> {page.prerequisites}
							</p>
						) : null}
						<div className="cta">
							<a className="btn blue big" href={cta.href}>
								{cta.label}
							</a>
							<a className="btn big" href="/#try">
								Try one set
							</a>
						</div>
					</header>

					<ul className="lp-facts" style={tintOf(page.tint)}>
						<li>
							<b>{page.count}</b>
							<span>{units}, one a day</span>
						</li>
						<li>
							<b>About {page.hours}</b>
							<span>{page.hours === 1 ? "hour" : "hours"} of material</span>
						</li>
						<li>
							<b>About {page.weeks}</b>
							<span>{page.weeks === 1 ? "week" : "weeks"} at three days a week</span>
						</li>
						<li>
							<b>{page.free ? "Free" : "Linked"}</b>
							<span>material, read at the source</span>
						</li>
					</ul>

					<section className="lp-sec" aria-labelledby="mat-h">
						<div className="head">
							<p className="eyebrow">What you work from</p>
							<h2 id="mat-h">Material worth your time.</h2>
						</div>
						<ul className="lp-mats">
							{page.materials.map((m) => (
								<li key={m.url}>
									<b>
										<a href={m.url} rel="noopener">
											{m.title}
										</a>
									</b>
									<span className="by">
										{m.author ? `${m.author}. ` : ""}
										{m.kind.charAt(0).toUpperCase() + m.kind.slice(1)}
										{m.free ? ", free online." : "."}
									</span>
									<p>{m.why}</p>
								</li>
							))}
						</ul>
						<p className="lp-fine">Renfy does not copy this material. You read it where it lives, every {page.unit} links to the original page, and the tutor works from that same page.</p>
					</section>

					<section className="lp-sec" aria-labelledby="plan-h">
						<div className="head">
							<p className="eyebrow">The plan</p>
							<h2 id="plan-h">
								{page.count} {units}, in order.
							</h2>
							<p className="sub">
								One new {page.unit} a day is enough. At three days a week this track takes about {plural(page.weeks, "week")}; go faster or slower as you like.
							</p>
						</div>
						<div className="lp-plan">
							{page.chapters.map((c, i) => (
								<details key={`${c.n}-${c.title}`} open={i === 0}>
									<summary>
										<span>{c.title}</span>
										<small>{plural(c.sections.length, page.unit)}</small>
									</summary>
									<ol>
										{c.sections.map((s) => (
											<li key={s.id}>{s.title}</li>
										))}
									</ol>
								</details>
							))}
						</div>
					</section>

					<section className="lp-sec" aria-labelledby="day-h">
						<div className="head">
							<p className="eyebrow">How a day works</p>
							<h2 id="day-h">Three sets. Then you&apos;re done.</h2>
							<p className="sub">Renfy plans today&apos;s session for the time you have, and tells you when to stop.</p>
						</div>
						<ul className="incl">
							{SETS.map((s) => (
								<li key={s.title}>
									<b>
										{s.foot}: {s.title.toLowerCase()}
									</b>
									<span>
										{s.lines.join(". ")}. {s.chip.charAt(0).toUpperCase() + s.chip.slice(1)}.
									</span>
								</li>
							))}
						</ul>
					</section>

					<section className="lp-sec" aria-labelledby="q-h">
						<div className="head" style={{ textAlign: "center", marginInline: "auto" }}>
							<p className="eyebrow">Questions</p>
							<h2 id="q-h">Plain answers.</h2>
						</div>
						<div className="qs">
							{learnQuestions(page, config.pricing).map(({ q, a }) => (
								<details key={q}>
									<summary>{q}</summary>
									<p>{a}</p>
								</details>
							))}
						</div>
					</section>

					<section className="lp-sec" aria-labelledby="more-h">
						<div className="head">
							<p className="eyebrow">Other tracks</p>
							<h2 id="more-h">Or start somewhere else.</h2>
						</div>
						<ul className="lp-more">
							{others.map((o) => (
								<li key={o.slug}>
									<Link href={`/learn/${o.slug}`} style={tintOf(o.tint)}>
										{o.heading}
									</Link>
								</li>
							))}
							<li>
								<Link href="/learn">All tracks</Link>
							</li>
						</ul>
					</section>

					<Final config={config} />
				</div>
			</main>
		</SiteFrame>
	);
}
