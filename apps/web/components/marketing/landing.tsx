import Link from "next/link";
import type { PublicConfig } from "@renfy/core/contract";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { TrackCover } from "@/components/ui/art";
import { Equipment } from "@/components/ui/equipment";
import { Frost, Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { SiteFrame } from "./chrome";
import { appLd, faqLd, organizationLd, websiteLd } from "@/lib/structured-data";
import { primaryCta, safeSourceUrl } from "./config";
import { FEATS, HOW_STEPS, SHELF_TABS, TRACKS, landingQuestions } from "./data";
import { BuiltForYouCard, TrackCard } from "./track-card";
import { LEARN_PAGES } from "./learn-data";
import { InviteForm } from "./invite-form";
import { JsonLd } from "./json-ld";
import { SampleSet } from "./sample-set";
import { PricingTeaser } from "./pricing-teaser";

/** One idea in the knowledge-graph print: where it sits in the wide and the phone drawing, and where its label goes. */
type Idea = {
	id: string;
	label?: string;
	/** The idea the newest session taught: the one pink dot. */
	now?: boolean;
	wide: { x: number; y: number; lx?: number; ly?: number; a?: "start" | "middle" | "end" };
	phone: { x: number; y: number; lx?: number; ly?: number; a?: "start" | "middle" | "end" };
};

/** The sessions the ideas came from, each a patch of sky halftone with its name. */
const SESSIONS: ReadonlyArray<{ name: string; wide: { cx: number; cy: number; rx: number; ry: number; lx: number; ly: number }; phone: { cx: number; cy: number; rx: number; ry: number; lx: number; ly: number } }> = [
	{ name: "Address spaces", wide: { cx: 190, cy: 180, rx: 150, ry: 105, lx: 190, ly: 334 }, phone: { cx: 300, cy: 150, rx: 270, ry: 100, lx: 570, ly: 40 } },
	{ name: "Address translation", wide: { cx: 470, cy: 165, rx: 145, ry: 100, lx: 470, ly: 334 }, phone: { cx: 300, cy: 400, rx: 270, ry: 100, lx: 570, ly: 290 } },
	{ name: "Segmentation", wide: { cx: 745, cy: 200, rx: 145, ry: 100, lx: 745, ly: 334 }, phone: { cx: 300, cy: 650, rx: 270, ry: 100, lx: 570, ly: 540 } },
	{ name: "Free-space management", wide: { cx: 1015, cy: 175, rx: 150, ry: 105, lx: 1015, ly: 334 }, phone: { cx: 300, cy: 900, rx: 270, ry: 100, lx: 570, ly: 790 } },
];

/*
 * The phone drawing is a narrow zigzag: every label sits to the right of its dot and every line runs nearly
 * straight down on the left, so no line crosses a label.
 */
const IDEAS: readonly Idea[] = [
	{ id: "a1", label: "Process", wide: { x: 120, y: 150, lx: 120, ly: 132, a: "middle" }, phone: { x: 90, y: 90 } },
	{ id: "a2", label: "Address space", wide: { x: 230, y: 205, lx: 246, ly: 224 }, phone: { x: 90, y: 210 } },
	{ id: "a3", wide: { x: 150, y: 245 }, phone: { x: 130, y: 150 } },
	{ id: "b1", label: "Virtual address", wide: { x: 415, y: 120, lx: 415, ly: 102, a: "middle" }, phone: { x: 130, y: 340 } },
	{ id: "b2", label: "Base and bounds", wide: { x: 520, y: 172, lx: 520, ly: 200, a: "middle" }, phone: { x: 130, y: 460 } },
	{ id: "b3", wide: { x: 430, y: 232 }, phone: { x: 90, y: 400 } },
	{ id: "c1", label: "Segments", wide: { x: 705, y: 165, lx: 705, ly: 147, a: "middle" }, phone: { x: 90, y: 590 } },
	{ id: "c2", label: "External fragmentation", wide: { x: 790, y: 240, lx: 790, ly: 270, a: "middle" }, phone: { x: 90, y: 710 } },
	{ id: "c3", wide: { x: 680, y: 245 }, phone: { x: 130, y: 650 } },
	{ id: "d1", label: "Free list", wide: { x: 960, y: 120, lx: 960, ly: 102, a: "middle" }, phone: { x: 130, y: 900 } },
	{ id: "d2", label: "Coalescing", now: true, wide: { x: 1065, y: 200 }, phone: { x: 90, y: 840 } },
	{ id: "d3", label: "Splitting", wide: { x: 945, y: 248, lx: 945, ly: 276, a: "middle" }, phone: { x: 90, y: 960 } },
];

/** The reasoning that links two ideas: one line each. */
const LINKS: ReadonlyArray<[string, string]> = [
	["a1", "a2"],
	["a1", "a3"],
	["a3", "a2"],
	["a2", "b1"],
	["b1", "b2"],
	["b1", "b3"],
	["b2", "c1"],
	["c1", "c2"],
	["c1", "c3"],
	["c3", "c2"],
	["c2", "d2"],
	["d1", "d2"],
	["d1", "d3"],
];

/**
 * The knowledge graph as a flat print, in the forgetting curve's old manner: ideas as navy dots, the reasoning
 * between them as navy lines, each session a patch of sky halftone, the newest idea the one pink dot, mono labels.
 * Drawn twice, wide and tall, and only one shows; the pair is one picture with one name. Colours are classes
 * in marketing.css on the tokens, so it follows the theme.
 */
function KnowledgeMap() {
	const draw = (at: "wide" | "phone") => {
		const box = at === "wide" ? "0 60 1200 290" : "0 0 600 1010";
		const pos = new Map(IDEAS.map((i) => [i.id, i[at]]));
		return (
			<svg viewBox={box} className={at === "wide" ? "kg-wide" : "kg-phone"} aria-hidden="true">
				<defs>
					<pattern id={`kg-dots-${at}`} width="7" height="7" patternUnits="userSpaceOnUse">
						<circle className="k-dot" cx="3.5" cy="3.5" r="1.4" />
					</pattern>
				</defs>
				<g className="k-tone" fill={`url(#kg-dots-${at})`}>
					{SESSIONS.map((s) => (
						<ellipse key={s.name} cx={s[at].cx} cy={s[at].cy} rx={s[at].rx} ry={s[at].ry} />
					))}
				</g>
				<path
					className="k-link"
					d={LINKS.map(([a, b]) => {
						const p = pos.get(a)!;
						const q = pos.get(b)!;
						return `M${p.x} ${p.y}L${q.x} ${q.y}`;
					}).join("")}
				/>
				{IDEAS.map((i) => (
					<circle key={i.id} className={i.now ? "k-now" : "k-idea"} cx={i[at].x} cy={i[at].y} r={i.now ? 9 : 7} />
				))}
				<g className="k-label">
					{IDEAS.flatMap((i) => {
						if (!i.label) return [];
						const p = i[at];
						return [
							<text key={i.id} x={p.lx ?? p.x + 16} y={p.ly ?? p.y + 5} textAnchor={p.a ?? "start"} className="halo">
								{i.label}
							</text>,
						];
					})}
				</g>
				<g className="k-session" textAnchor={at === "wide" ? "middle" : "end"}>
					{SESSIONS.map((s) => (
						<text key={s.name} x={s[at].lx} y={s[at].ly} className="halo">
							{s.name}
						</text>
					))}
				</g>
			</svg>
		);
	};
	return (
		<div className="kg rf-grain">
			<span hidden id="kg-t">
				A knowledge graph built over four sessions
			</span>
			<span hidden id="kg-d">
				Ideas from four sessions on operating systems are dots, and the reasoning that links them is lines. The sessions covered address spaces, address translation, segmentation and, most recently, free-space
				management. The newest idea, coalescing, links back to external fragmentation, which the session on segmentation taught.
			</span>
			<div className="kg-art" role="img" aria-labelledby="kg-t" aria-describedby="kg-d">
				{draw("wide")}
				{draw("phone")}
			</div>
		</div>
	);
}

/**
 * A small flat print for each step of "How it works", in navy and sky only (pink stays for the hero and the graph).
 * Decoration: each step's words say it.
 */
function StepArt({ step }: { step: number }) {
	const art = [
		// Find where you are: a row of ideas, solid up to where understanding runs out, then pale.
		<g key="0">
			<path className="s-line" d="M14 60H106" />
			{[14, 37, 60, 83, 106].map((x, i) => (
				<circle key={x} className={i < 3 ? "s-ink" : "s-sky"} cx={x} cy="60" r="10" />
			))}
			<path className="s-mark" d="M72 26V94" />
		</g>,
		// Map the way: a small tree of ideas rising to one goal.
		<g key="1">
			<path className="s-line" d="M20 92L44 64M60 92L44 64M60 92L76 64M100 92L76 64M44 64L60 30M76 64L60 30" />
			{[
				[20, 92],
				[60, 92],
				[100, 92],
				[44, 64],
				[76, 64],
			].map(([x, y]) => (
				<circle key={`${x}-${y}`} className="s-sky" cx={x} cy={y} r="7" />
			))}
			<circle className="s-ink" cx="60" cy="30" r="9" />
		</g>,
		// One step at a time: a staircase, with you on the third step.
		<g key="2">
			<path className="s-fill" d="M12 96H36V78H60V60H84V42H108V96Z" />
			<circle className="s-ink" cx="72" cy="48" r="8" />
		</g>,
		// Practise: problems in a grid, one picked out.
		<g key="3">
			{[0, 1, 2].flatMap((r) =>
				[0, 1, 2].map((c) => <rect key={`${r}-${c}`} className={r === 1 && c === 2 ? "s-ink" : "s-sky"} x={22 + c * 28} y={22 + r * 28} width="20" height="20" rx="4" />),
			)}
		</g>,
	];
	return (
		<svg viewBox="0 0 120 120" className="step-art" aria-hidden="true">
			{art[step]}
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
								Learn hard subjects{" "}
								<br />
								properly.
							</h1>
							<p className="lede">
								Pick a track built on the best free books, lectures and papers. A patient tutor finds out what you already know, teaches from there one step at a time, and checks your reasoning as you go.
							</p>
							<div className="cta">
								<a className="btn pill big" href="#paths">
									Pick a path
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
							<Frost className="hero-track">
								<div className="tr-hd">
									<span className="cover">
										<TrackCover id="ostep" variant="thumb" size={{ w: 60, h: 80 }} />
									</span>
									<span className="name">
										<span className="hd">Your track</span>
										<b>Operating systems</b>
										<span className="mono">12 of 47 sections</span>
									</span>
								</div>
								<span className="bar">
									<i style={{ width: `${(12 / 47) * 100}%` }} />
								</span>
								<div className="row">
									<span className="mono">13</span>
									<span>Free-space management</span>
									<span className="now">Now</span>
								</div>
							</Frost>
							<Frost className="hero-session">
								<div className="hd">
									<span>Teaching session</span>
									<span className="mono">Section 13</span>
								</div>
								<p className="spk">Tutor</p>
								<p className="q">Two free 10-byte pieces sit side by side. Why might a request for 15 bytes still fail?</p>
								<div className="you">
									<p className="spk">Your reasoning</p>
									<p>If the allocator never merged them when the second one was freed, it sees two 10-byte pieces, and neither is big enough.</p>
								</div>
							</Frost>
						</div>
					</div>
				</Glass>

				<div className="wrap">
					<section className="sec" id="paths" aria-labelledby="paths-h">
						<div className="head">
							<p className="eyebrow">Pick a path</p>
							<h2 id="paths-h">What do you want to understand?</h2>
							<p className="sub">
								Each curated track follows a well-regarded free book, lecture series or set of papers, in a sensible order. Or tell the tutor your goal, and it builds a track from the best free material it can find.
							</p>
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
									<TrackCard key={t.slug} page={t.page} className={cn("tk", `in-${SHELF_TABS.findIndex((s) => s.area === t.area) + 1}`, t.home && "home")} />
								))}
								<BuiltForYouCard className="tk own" />
							</div>
						</div>
						<div className="cta more">
							<Link className="btn" href="/learn">
								See all {LEARN_PAGES.length} tracks
							</Link>
						</div>
					</section>

					<section className="sec" id="how" aria-labelledby="how-h">
						<div className="head">
							<p className="eyebrow">How it works</p>
							<h2 id="how-h">Taught from where you are, not from page one.</h2>
							<p className="sub">The same four steps on every track. There is no schedule to keep: start a session when you have time, and the track keeps your place.</p>
						</div>
						<ol className="steps">
							{HOW_STEPS.map((s, i) => (
								<li key={s.name}>
									<StepArt step={i} />
									<span className="mono n">Step {i + 1}</span>
									<b>{s.name}</b>
									<span className="what">{s.what}</span>
								</li>
							))}
						</ol>
					</section>

					<section className="sec" id="tutor" aria-labelledby="tutor-h">
						<div className="head">
							<p className="eyebrow">What makes the tutor different</p>
							<h2 id="tutor-h">It works with how you think.</h2>
							<p className="sub">A chatbot answers what you ask. Renfy&apos;s tutor asks first, reads your reasoning, and remembers what it taught you.</p>
						</div>
						<div className="graph-card">
							<div className="graph-copy">
								<b>A knowledge graph that later sessions build on</b>
								<span>
									What the tutor teaches you is kept as ideas and the reasoning that links them, grouped by the session that taught them. The next session reads it, so it starts from what you have
									learned. You can add your own notes to it, and it stays private to you.
								</span>
							</div>
							<KnowledgeMap />
						</div>
						<ul className="feats">
							{FEATS.map((f) => (
								<li key={f.title}>
									<Equipment kind={f.kind} size={56} />
									<b>{f.title}</b>
									<span>{f.what}</span>
								</li>
							))}
						</ul>
					</section>

					<section className="sec try" id="try" aria-labelledby="try-h">
						<div className="head c">
							<p className="eyebrow">Try a lesson</p>
							<h2 id="try-h">One idea, one question.</h2>
							<p className="sub">Read a short idea from the operating systems track, then answer a question on it and see how the tutor replies. No sign-up and nothing to install.</p>
						</div>
						<SampleSet cta={cta} />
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
							<h2>Pick a track and start.</h2>
							<p>The tutor begins with what you already know. A first session takes about half an hour.</p>
							<div className="cta">
								<a className="btn pill big" href={cta.href}>
									{cta.label}
								</a>
								<a className="hero-link" href="#try">
									Try a lesson
								</a>
							</div>
						</div>
					</Glass>
				</div>
			</main>
		</SiteFrame>
	);
}
