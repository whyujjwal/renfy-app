import Link from "next/link";
import "./marketing.css";
import { Logo } from "@/components/shell/logo";
import type { PublicConfig } from "@renfy/core/contract";
import { legalFacts } from "@/lib/legal";
import { safeSourceUrl } from "./config";

function Brand({ onGlass = false }: { onGlass?: boolean }) {
	return (
		<Link className="brand" href="/" aria-label="Renfy home">
			<Logo size={34} color={onGlass ? "currentColor" : undefined} />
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
			<header className={onGlass ? "top on-glass" : "top"} data-on-glass={onGlass ? "" : undefined}>
				<div className="wrap nav">
					<Brand onGlass={onGlass} />
					<nav className="nav-l" aria-label="Main">
						<a href={`${home}#try`}>Try a lesson</a>
						<a href={`${home}#how`}>How it works</a>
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
							<p>A gym for thinking and learning. Hard subjects, taught from where you are.</p>
						</div>
						<div>
							<p className="fh">Renfy</p>
							<ul>
								<li>
									<a href="/#try">Try a lesson</a>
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
