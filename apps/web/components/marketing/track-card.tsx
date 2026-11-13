import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { INK, coverFor } from "@renfy/art";
import { Art } from "@/components/ui/art";
import { cn } from "@/lib/cn";
import { plural, type LearnPage } from "./learn-data";
import { TRACK_OUTCOMES } from "./track-outcomes";

/** The card's tint, named for the paper its cover is printed on. The CSS gives each its ink, checked for contrast. */
const PAPER_NAME: Record<string, string> = {
	[INK.palerSky]: "paler",
	[INK.paleSky]: "pale",
	[INK.lightSky]: "pale",
	[INK.sky]: "sky",
	[INK.deepSky]: "deep",
	[INK.navy]: "navy",
};

/**
 * A track's cover as a paperback: portrait, a darker spine at the left, page edges at the right, a soft shadow,
 * and the track's short title printed at the top in the cover's ink. Decoration: the card says the same in words.
 */
function Book({ id, title }: { id: string; title: string }) {
	const scene = coverFor(id);
	return (
		<span className="book rf-grain" data-paper={PAPER_NAME[scene.paper] ?? "paler"} aria-hidden="true">
			<span className="book-title">{title}</span>
			<Art scene={scene} crop className="book-art" />
		</span>
	);
}

function CardBody({ id, title, level, name, sub, outcomes, size, end }: { id: string; title: string; level: string | null; name: string; sub?: string; outcomes: readonly string[]; size: string; end: React.ReactNode }) {
	return (
		<>
			{level ? <span className="tc-level">{level}</span> : null}
			<span className="tc-stage">
				<Book id={id} title={title} />
			</span>
			<b className="tc-name">{name}</b>
			{sub ? <span className="tc-sub">{sub}</span> : null}
			{outcomes.length > 0 ? (
				<span className="tc-outs">
					{outcomes.map((o) => (
						<span key={o}>{o}</span>
					))}
				</span>
			) : null}
			<span className="tc-size mono">{size}</span>
			<span className="tc-end">{end}</span>
		</>
	);
}

/** The tint a cover's paper gives its card. */
export function paperOf(id: string): string {
	return PAPER_NAME[coverFor(id).paper] ?? "paler";
}

/**
 * One curated track as a large card tinted in its cover's paper: the cover as a book, the name, three things you
 * can do after it, its size, and "Open". The whole card is one link to /learn/<slug>. The landing page and /learn
 * share it; /learn also gives the track's heading (`sub`).
 */
export function TrackCard({ page, sub, className }: { page: LearnPage; sub?: string; className?: string }) {
	return (
		<Link className={cn("tcard", className)} data-paper={paperOf(page.id)} href={`/learn/${page.slug}`}>
			<CardBody
				id={page.id}
				title={page.subject}
				level={page.levelLabel}
				name={page.subject}
				sub={sub}
				outcomes={TRACK_OUTCOMES[page.id] ?? []}
				size={`${plural(page.count, page.unit)}, about ${page.hours} h`}
				end={
					<>
						Open
						<ArrowRight className="tc-arrow" aria-hidden="true" />
					</>
				}
			/>
		</Link>
	);
}

/** The last card on the landing shelf: a track built for your goal. Not a link: it says what happens after sign-up. */
export function BuiltForYouCard({ className }: { className?: string }) {
	return (
		<div className={cn("tcard", className)} data-paper={paperOf("built-for-your-goal")}>
			<CardBody
				id="built-for-your-goal"
				title="Your goal"
				level={null}
				name="Or have one built"
				sub="“Understand transformers well enough to build one”"
				outcomes={["Say what you want to be able to do", "Or paste a reading list you already have", "The tutor finds free material and puts it in order"]}
				size="Built for you"
				end="Your goal, your plan"
			/>
		</div>
	);
}
