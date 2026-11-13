import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicConfig } from "@renfy/core/contract";
import type { LegalFacts } from "@/lib/legal";
import { SiteFrame } from "./chrome";
import { PageBand } from "./page-band";
import type { LegalBlock, LegalDoc } from "./legal-data";

/** The contact address, wherever it appears in the words, becomes a link that starts an email. */
function withContact(text: string, contact: string): ReactNode {
	const parts = text.split(contact);
	if (parts.length === 1) return text;
	return parts.flatMap((part, i) => (i === 0 ? [part] : [<a key={i} href={`mailto:${contact}`}>{contact}</a>, part]));
}

function Block({ block, contact }: { block: LegalBlock; contact: string }) {
	if (typeof block === "string") return <p>{withContact(block, contact)}</p>;
	return (
		<ul>
			{block.list.map((item) => (
				<li key={item}>{withContact(item, contact)}</li>
			))}
		</ul>
	);
}

/** A terms or privacy page: the date, the short version, then each section in plain words. */
export function LegalPage({ doc, facts, config }: { doc: LegalDoc; facts: LegalFacts; config: PublicConfig }) {
	const other = doc.slug === "privacy" ? { href: "/terms", label: "Terms" } : { href: "/privacy", label: "Privacy" };
	return (
		<SiteFrame config={config} page="legal">
			<main className="lp">
				<div className="wrap">
					<nav className="crumbs" aria-label="Breadcrumb">
						<Link href="/">Renfy</Link>
						<span aria-hidden="true">/</span>
						<span aria-current="page">{doc.title}</span>
					</nav>
					<PageBand>
						<header className="lp-head">
							<p className="eyebrow">Last updated {doc.updated}</p>
							<h1>{doc.title}</h1>
							<p className="sub">{doc.lede}</p>
						</header>
					</PageBand>
					<article className="lg">
						<section className="lg-short" aria-label="In short">
							<p className="lg-k">In short</p>
							<ul>
								{doc.short.map((line) => (
									<li key={line}>{line}</li>
								))}
							</ul>
						</section>
						{doc.sections.map((s) => (
							<section key={s.id} aria-labelledby={`lg-${s.id}`}>
								<h2 id={`lg-${s.id}`}>{s.title}</h2>
								{s.body.map((block, i) => (
									<Block key={i} block={block} contact={facts.contact} />
								))}
							</section>
						))}
						<p className="lg-also">
							Also read the <Link href={other.href}>{other.label}</Link>.
						</p>
					</article>
				</div>
			</main>
		</SiteFrame>
	);
}
