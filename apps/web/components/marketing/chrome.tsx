import Link from "next/link";
import "./marketing.css";
import { Logo } from "@/components/shell/logo";
import type { PublicConfig } from "@renfy/core/contract";
import { legalFacts } from "@/lib/legal";
import { safeSourceUrl } from "./config";

function Brand({ onGlass = false }: { onGlass?: boolean }) {
	return (
		<Link className="brand" href="/" aria-label="Renfy home">
			<Logo size={34} color={onGlass ? "#fff" : undefined} />
			Renfy
		</Link>
	);
}

/**
 * The shared frame of the marketing pages: the .mk scope, the top bar and the footer.
 * On the landing page the top bar lies over the hero's glass, in white; everywhere else
 * it is white with a hairline under it.
 */
export function SiteFrame({ config, page, children }: { config: PublicConfig; page: "landing" | "pricing" | "learn" | "legal"; children: React.ReactNode }) {
	const home = page === "landing" ? "" : "/";
	const onGlass = page === "landing";
	const open = config.signups === "open";
	const invite = config.signups === "invite";
	const src = safeSourceUrl(config.sourceUrl);
	// The terms and privacy pages exist only once the owner has said who runs this Renfy.
	const legal = legalFacts() !== null;
	return (
		<div className="mk">
			<header className={onGlass ? "top on-glass" : "top"}>
				<div className="wrap nav">
					<Brand onGlass={onGlass} />
					<nav className="nav-l" aria-label="Main">
						<a href={`${home}#try`}>Try one set</a>
						<a href={`${home}#day`}>How it works</a>
						<Link href="/learn" aria-current={page === "learn" ? "page" : undefined}>
							Tracks
						</Link>
						{config.pricing ? (
							<Link href="/pricing" aria-current={page === "pricing" ? "page" : undefined}>
								Pricing
							</Link>
						) : null}
					</nav>
					<div className="nav-r">
						<Link className="nav-in" href="/sign-in">
							Sign in
						</Link>
						{open ? (
							<Link className="btn pill" href="/sign-up">
								Start free
							</Link>
						) : invite ? (
							<a className="btn pill" href={`${home}#request`}>
								Ask for an invite
							</a>
						) : null}
					</div>
				</div>
			</header>
			{children}
			<footer className="foot-site">
				<div className="wrap">
					<div className="fg">
						<div>
							<Brand />
							<p>A gym for thinking and learning. Three sets a day. What you learn stays.</p>
						</div>
						<div>
							<p className="fh">Renfy</p>
							<ul>
								<li>
									<a href="/#try">Try one set</a>
								</li>
								<li>
									<Link href="/learn">Tracks</Link>
								</li>
								{config.pricing ? (
									<li>
										<Link href="/pricing">Pricing</Link>
									</li>
								) : null}
								<li>
									<Link href="/sign-in">Sign in</Link>
								</li>
								{open ? (
									<li>
										<Link href="/sign-up">Create an account</Link>
									</li>
								) : null}
							</ul>
						</div>
						<div>
							<p className="fh">About</p>
							<ul>
								<li>Open source (AGPL-3.0)</li>
								{src ? (
									<li>
										<a href={src}>Source code</a>
									</li>
								) : null}
								{legal ? (
									<>
										<li>
											<Link href="/privacy">Privacy</Link>
										</li>
										<li>
											<Link href="/terms">Terms</Link>
										</li>
									</>
								) : null}
							</ul>
						</div>
					</div>
				</div>
			</footer>
		</div>
	);
}

export function AppShot({ name, alt }: { name: string; alt: string }) {
	return (
		<picture>
			<img className="shot-light" src={`/site/app-${name}-light.webp`} width={1280} height={800} loading="lazy" alt={alt} />
			<img className="shot-dark" src={`/site/app-${name}-dark.webp`} width={1280} height={800} loading="lazy" alt="" aria-hidden="true" />
		</picture>
	);
}

export const ARROW = (
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
	</svg>
);
