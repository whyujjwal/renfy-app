import Link from "next/link";
import type { PlanFact } from "@renfy/core/pricing";

export function PricingTeaser({ plans }: { plans: readonly PlanFact[] }) {
	return (
		<section className="sec" id="prices" aria-labelledby="tz-h">
			<div className="head">
				<p className="eyebrow">Simple prices</p>
				<h2 id="tz-h">Try it free first.</h2>
				<p className="sub">Start with a 7-day trial, about four half-hour sessions. Then pick the pace that suits you.</p>
			</div>
			<ul className="tz">
				{plans.map((p) => (
					<li className={`tz-c${p.recommended ? " rec" : ""}`} key={p.id}>
						<b>{p.name}</b>
						<span className="tz-p">
							{p.monthly === 0 ? "Free" : `$${p.monthly}`}
							<small>{p.monthly === 0 ? " for 7 days" : " a month"}</small>
						</span>
						<span className="tz-s">{p.sessions}</span>
					</li>
				))}
			</ul>
			<p className="tz-more">
				<Link className="btn big blue" href="/pricing">
					See pricing
				</Link>
			</p>
		</section>
	);
}
