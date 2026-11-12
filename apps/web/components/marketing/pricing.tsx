import type { PublicConfig } from "@renfy/core/contract";
import { PRICING_QUESTIONS, bestYearlySavingPercent, yearlyPerMonth, yearlySaving, type PlanFact } from "@renfy/core/pricing";
import { appLd, breadcrumbLd, faqLd } from "@/lib/structured-data";
import { SiteFrame } from "./chrome";
import { primaryCta, safeSourceUrl, type Cta } from "./config";
import { INCLUDED } from "./data";
import { JsonLd } from "./json-ld";
import { PlanButton } from "./plan-button";

function PlanCard({ p, cta }: { p: PlanFact; cta: Cta }) {
	const per = yearlyPerMonth(p);
	const save = yearlySaving(p);
	const sessions = p.sessions.charAt(0).toUpperCase() + p.sessions.slice(1);
	return (
		<li className={`pl${p.recommended ? " rec" : ""}`}>
			{p.recommended ? <span className="tag">A good place to start</span> : null}
			<h2>{p.name}</h2>
			<p className="for">{p.for}</p>
			{p.monthly === 0 || p.yearly === null ? (
				<>
					<p className="price">
						{p.monthly === 0 ? "Free" : `$${p.monthly}`}
						<small>{p.monthly === 0 ? " for 7 days" : " a month"}</small>
					</p>
					<span className="per">{p.monthly === 0 ? "Then pick a plan, or simply stop" : " "}</span>
				</>
			) : (
				<>
					<p className="price m">
						${p.monthly}
						<small> a month</small>
					</p>
					<span className="per m">or ${p.yearly} a year</span>
					<p className="price y">
						${p.yearly}
						<small> a year</small>
					</p>
					<span className="per y">
						About ${per} a month{save > 0 ? `, so you save $${save}` : ""}
					</span>
				</>
			)}
			<p className="ses">{sessions}</p>
			<ul className="pts">
				{p.points.map((t) => (
					<li key={t}>{t}</li>
				))}
			</ul>
			<div className="go">
				<PlanButton planId={p.id} cta={cta} className={`btn big${p.recommended ? " blue" : ""}`} />
				<p className="begin">{p.id === "trial" ? "No card needed." : "You begin with the 7-day free trial."}</p>
			</div>
		</li>
	);
}

export function Pricing({ config }: { config: PublicConfig }) {
	const cta = primaryCta(config.signups, "pricing");
	const src = safeSourceUrl(config.sourceUrl);
	const plans = config.plans;
	const saving = bestYearlySavingPercent(plans);
	return (
		<SiteFrame config={config} page="pricing">
			<JsonLd
				data={[
					breadcrumbLd([
						{ name: "Renfy", path: "/" },
						{ name: "Pricing", path: "/pricing" },
					]),
					appLd(plans, true),
					faqLd(PRICING_QUESTIONS),
				]}
			/>
			<main className="pp">
				<div className="wrap">
					<header className="pp-head">
						<p className="eyebrow">Pricing</p>
						<h1>Try it free. Then pick your pace.</h1>
						<p className="sub">Start with a 7-day trial, about four half-hour sessions. If it sticks, choose the plan that fits how often you want to learn.</p>
					</header>
					<div className="sw" role="radiogroup" aria-label="Billing">
						<label>
							<input type="radio" name="bill" id="bill-m" value="monthly" defaultChecked />
							Monthly
						</label>
						<label>
							<input type="radio" name="bill" id="bill-y" value="yearly" />
							Yearly {saving > 0 ? <small>save up to {saving}%</small> : null}
						</label>
					</div>
					<ul className="plans">
						{plans.map((p) => (
							<PlanCard key={p.id} p={p} cta={cta} />
						))}
					</ul>
					<p className="pp-note">Start with the trial. No card is asked for when you start. A session is about half an hour; the counts here are estimates.</p>
					{config.stripeEnabled ? null : <p className="pp-note">Payments are not switched on yet, so every plan starts with the free trial.</p>}

					<section className="pp-sec" aria-labelledby="inc-h">
						<div className="head">
							<p className="eyebrow">Every plan</p>
							<h2 id="inc-h">What you get, whichever you pick.</h2>
						</div>
						<ul className="incl">
							{INCLUDED.map(([t, d]) => (
								<li key={t}>
									<b>{t}</b>
									<span>{d}</span>
								</li>
							))}
						</ul>
					</section>

					<section className="pp-sec" aria-labelledby="used-h">
						<div className="used">
							<div>
								<p className="eyebrow">If you use it all</p>
								<h2 id="used-h">A calm landing, not a wall.</h2>
								<p className="sub">Some months you will learn more than usual. Here is what happens when a month&apos;s tutoring runs out.</p>
							</div>
							<ol>
								<li>You finish the session you are in.</li>
								<li>Everything you have written stays yours. You can still read past lessons, your notebook and your progress.</li>
								<li>Tutoring comes back on your date each month, or you can move up a plan.</li>
							</ol>
						</div>
					</section>

					<section className="pp-sec" aria-labelledby="q-h">
						<div className="head" style={{ textAlign: "center", marginInline: "auto" }}>
							<p className="eyebrow">Questions</p>
							<h2 id="q-h">Plain answers.</h2>
						</div>
						<div className="qs">
							{PRICING_QUESTIONS.map(({ q, a }) => (
								<details key={q}>
									<summary>{q}</summary>
									<p>
										{a}
										{q === "Is the code open?" && src ? (
											<>
												{" "}
												<a href={src}>Read the source code.</a>
											</>
										) : null}
									</p>
								</details>
							))}
						</div>
					</section>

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
				</div>
			</main>
		</SiteFrame>
	);
}
