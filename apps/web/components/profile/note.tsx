import type { PublicProfile } from "@renfy/core/profile";
import { firstName } from "@/lib/profile-share";
import { cn } from "@/lib/cn";
import { GUTTER } from "./hero";
import { count, dayFull } from "./model";

/**
 * The tutor's note: a tinted panel with who wrote it on the left and the paragraphs on the right. The
 * text is the tutor's own and was cleaned by the server, and it is drawn as text here, so nothing in it
 * can be markup. A paragraph that starts with "Still building" is muted. Server-safe: no hooks, no script.
 */
export function NoteSection({ data }: { data: PublicProfile }) {
	const paragraphs = (data.note?.paragraphs ?? []).filter((p) => typeof p === "string" && p.trim() !== "");
	if (!data.note || paragraphs.length === 0) return null;
	const who = firstName(data.name) || "the learner";
	const from = data.note.sessions > 0 ? `from ${who}'s ${count(data.note.sessions, "session")}` : `from what ${who} has studied`;
	const updated = data.note.on ? ` Updated ${dayFull(data.note.on)}.` : "";
	return (
		<section aria-labelledby="the-tutors-note" className={cn("pt-[30px] @min-[640px]:pt-[60px]", GUTTER)}>
			<div className="grid gap-4 rounded-[20px] bg-secondary p-6 @min-[640px]:p-8 @min-[900px]:grid-cols-[250px_1fr] @min-[900px]:gap-12 @min-[900px]:px-11 @min-[900px]:py-[38px]">
				<div>
					<h2 id="the-tutors-note" className="text-[23px] font-medium leading-[1.15] tracking-[-0.03em] @min-[900px]:text-[24px]">
						The tutor&apos;s note
					</h2>
					<p className="mt-3 text-[13.5px] text-muted-foreground">{`Written by Renfy's tutor ${from}, and shown by ${who}'s choice.${updated}`}</p>
				</div>
				<div className="min-w-0 space-y-3.5">
					{paragraphs.map((p, i) => (
						<p key={i} className={cn("max-w-[64ch] text-[17px] leading-[1.55] tracking-[-0.012em] @min-[640px]:text-[19px]", /^Still building/.test(p.trim()) && "text-muted-foreground")}>
							{p}
						</p>
					))}
				</div>
			</div>
		</section>
	);
}
