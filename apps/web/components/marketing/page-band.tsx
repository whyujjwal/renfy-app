import type { ReactNode } from "react";
import type { PublicConfig } from "@renfy/core/contract";
import { Glass } from "@/components/ui/glass";
import { primaryCta } from "./config";

/** The short glass band behind a page's title: white text on the deep left of the field. */
export function PageBand({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<Glass field="band" className={`page-band${className ? ` ${className}` : ""}`}>
			<div className="page-band-in">{children}</div>
		</Glass>
	);
}

/** The closing call to action of the track and pricing pages: a glass band, a white pill, the sample one link away. */
export function ClosingBand({ config }: { config: PublicConfig }) {
	const cta = primaryCta(config.signups, "pricing", config.pricing);
	return (
		<Glass field="band" className="cta-band">
			<div className="cta-band-in">
				<h2>Pick a track and start.</h2>
				<p>Try a sample lesson on the home page first, if you like. It takes a few minutes.</p>
				<div className="cta">
					<a className="btn pill big" href={cta.href}>
						{cta.label}
					</a>
					<a className="hero-link" href="/#try">
						Try a lesson
					</a>
				</div>
			</div>
		</Glass>
	);
}
