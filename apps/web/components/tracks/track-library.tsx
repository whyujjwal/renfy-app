"use client";

/**
 * A track's Library: the materials it draws on, with why each one is there, grouped by kind when
 * there is more than one kind. Each link opens the material in a new tab. Props in, markup out.
 */
import { BookOpen, Dumbbell, ExternalLink, FileText, GraduationCap, Link as LinkIcon, Play, type LucideIcon } from "lucide-react";
import type { CourseMaterial, CourseView } from "@renfy/core/course";
import { Stage } from "@/components/ui";
import { sectionTitle } from "./track-parts";
import { safeUrl } from "./track-utils";

const KIND_LABEL: Record<string, string> = {
	book: "Book",
	course: "Course",
	video: "Videos",
	article: "Article",
	docs: "Documentation",
	paper: "Paper",
	exercises: "Exercises",
	other: "Material",
};
/** A heading for a group of one kind. */
const KIND_GROUP: Record<string, string> = {
	book: "Books",
	course: "Courses",
	video: "Videos",
	article: "Articles",
	docs: "Documentation",
	paper: "Papers",
	exercises: "Exercises",
	other: "Other material",
};
const KIND_ICON: Record<string, LucideIcon> = { book: BookOpen, course: GraduationCap, video: Play, article: FileText, docs: FileText, paper: FileText, exercises: Dumbbell };

/** The materials in groups by kind, in the order each kind first appears. */
export function materialGroups(materials: readonly CourseMaterial[]): Array<{ kind: string; label: string; items: CourseMaterial[] }> {
	const groups = new Map<string, CourseMaterial[]>();
	for (const m of materials) {
		const kind = m.kind in KIND_GROUP ? m.kind : "other";
		groups.set(kind, [...(groups.get(kind) ?? []), m]);
	}
	return [...groups].map(([kind, items]) => ({ kind, label: KIND_GROUP[kind]!, items }));
}

function MaterialRow({ m }: { m: CourseMaterial }) {
	const Icon = KIND_ICON[m.kind] ?? LinkIcon;
	const href = safeUrl(m.url);
	const meta = [KIND_LABEL[m.kind] ?? "Material", m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", ");
	const inner = (
		<>
			<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
				<Icon className="size-4" aria-hidden="true" />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-base font-medium">{m.title}</span>
				<span className="block text-sm text-muted-foreground">{meta}</span>
				{m.why ? <span className="mt-1 block text-base text-muted-foreground">{m.why}</span> : null}
			</span>
			{href ? (
				<>
					<ExternalLink className="mt-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span className="sr-only">(opens in a new tab)</span>
				</>
			) : null}
		</>
	);
	return (
		<li>
			{href ? (
				<a href={href} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
					{inner}
				</a>
			) : (
				<div className="flex items-start gap-3 px-4 py-3">{inner}</div>
			)}
		</li>
	);
}

const panel = "divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card";

export function LibraryBody({ view }: { view: Pick<CourseView, "title" | "materials"> }) {
	const groups = materialGroups(view.materials);
	const grouped = groups.length > 1;
	return (
		<div className="space-y-9">
			<Stage title="Library">What {view.title} draws on. Lessons point you to these.</Stage>
			{view.materials.length === 0 ? (
				<p className="text-base text-muted-foreground">This track lists no materials yet.</p>
			) : grouped ? (
				<div className="space-y-8">
					{groups.map((g) => (
						<section key={g.kind} aria-label={g.label} className="space-y-3">
							<h2 className={sectionTitle}>{g.label}</h2>
							<ul className={panel}>
								{g.items.map((m) => (
									<MaterialRow key={m.id} m={m} />
								))}
							</ul>
						</section>
					))}
				</div>
			) : (
				<section aria-label="Materials" className="space-y-3">
					<h2 className={sectionTitle}>Materials</h2>
					<ul className={panel}>
						{view.materials.map((m) => (
							<MaterialRow key={m.id} m={m} />
						))}
					</ul>
				</section>
			)}
		</div>
	);
}
