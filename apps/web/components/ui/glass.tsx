import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ribStrips } from "@/lib/glass";

const DEFAULT_RIBS = {
	hero: { wide: 52, phone: 16 },
	band: { wide: 44, phone: 14 },
} as const;

/**
 * Ribbed glass: a sky-blue colour field with one pink bloom, seen through vertical ribs.
 * Rendered entirely on the server; the phone set of ribs swaps in below 640px.
 */
export function Glass({
	field,
	ribs,
	className,
	children,
}: {
	field: "hero" | "band";
	ribs?: { wide: number; phone: number };
	className?: string;
	children?: ReactNode;
}) {
	const counts = ribs ?? DEFAULT_RIBS[field];
	return (
		<div className={cn("rf-glass", className)} data-field={field}>
			{(["wide", "phone"] as const).map((at) => {
				const strips = ribStrips(counts[at]);
				return (
					<div
						key={at}
						className="rf-ribs"
						data-at={at}
						aria-hidden="true"
						style={{ "--rf-rib-count": strips.length } as CSSProperties}
					>
						{strips.map((style, i) => (
							<i key={i} className="rf-rib" style={style} />
						))}
					</div>
				);
			})}
			<div className="relative">{children}</div>
		</div>
	);
}

/** A frosted panel that sits on glass. */
export function Frost({ className, children }: { className?: string; children?: ReactNode }) {
	return <div className={cn("rf-frost", className)}>{children}</div>;
}
