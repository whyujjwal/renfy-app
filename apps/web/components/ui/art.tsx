import type { ReactElement } from "react";
import { avatarScene, coverFor, type Scene, type Shape } from "@renfy/art";
import { cn } from "@/lib/cn";

/**
 * One shape of a scene as SVG. A shape with no fill is drawn with fill="none" (a scene never uses
 * "none" as a paint, and SVG would fill it black); a shape with no stroke gets no stroke at all.
 */
function draw(s: Shape, key: number): ReactElement {
	if (s.t === "group") {
		return (
			<g key={key} transform={s.transform} opacity={s.opacity}>
				{s.children.map(draw)}
			</g>
		);
	}
	const paint = { fill: s.fill ?? "none", stroke: s.stroke, strokeWidth: s.sw, opacity: s.opacity };
	if (s.t === "rect") return <rect key={key} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} transform={s.transform} {...paint} />;
	if (s.t === "circle") return <circle key={key} cx={s.cx} cy={s.cy} r={s.r} {...paint} />;
	return <path key={key} d={s.d} strokeLinecap={s.cap} {...paint} />;
}

/**
 * A flat-print picture from @renfy/art: the paper, then the shapes in order, then the accent on
 * top. It is decoration, hidden from screen readers, unless it is given a `title` to be named by.
 * With no `size`, its class sizes it. `crop` fills the whole box, cutting the picture's edges
 * rather than leaving bands. `grain` lays the paper grain over it.
 */
export function Art({
	scene,
	size,
	crop = false,
	grain = false,
	title,
	className,
}: {
	scene: Scene;
	size?: number | { w: number; h: number };
	crop?: boolean;
	grain?: boolean;
	title?: string;
	className?: string;
}) {
	const box = size === undefined ? undefined : typeof size === "number" ? { width: size, height: size } : { width: size.w, height: size.h };
	return (
		// A sized picture keeps its size in a row, as an image would (a clipped span would shrink).
		<span className={cn("relative inline-block overflow-hidden", box && "shrink-0", grain && "rf-grain", className)} style={box}>
			<svg
				viewBox={`0 0 ${scene.w} ${scene.h}`}
				width="100%"
				height="100%"
				preserveAspectRatio={crop ? "xMidYMid slice" : undefined}
				className="block"
				{...(title ? { role: "img" } : { "aria-hidden": true })}
			>
				{title ? <title>{title}</title> : null}
				<rect width={scene.w} height={scene.h} fill={scene.paper} />
				{scene.shapes.map(draw)}
				{scene.accent ? draw(scene.accent, scene.shapes.length) : null}
			</svg>
		</span>
	);
}

/**
 * A track's cover: its designed one, or one generated from its id. On a shelf it is the whole
 * landscape picture filling its box; beside a track's name it is a small portrait crop.
 */
export function TrackCover({
	id,
	variant,
	title,
	size = { w: 38, h: 50 },
	className,
}: {
	id: string;
	variant: "shelf" | "thumb";
	title?: string;
	/** The thumbnail's box; 38 by 50 beside a line of text, larger beside a row of several. */
	size?: { w: number; h: number };
	className?: string;
}) {
	const scene = coverFor(id);
	if (variant === "shelf") return <Art scene={scene} crop grain title={title} className={cn("block h-full w-full", className)} />;
	return (
		<Art
			scene={scene}
			size={size}
			crop
			grain
			title={title}
			className={cn("rounded-[5px] shadow-[0_0_0_1px_rgb(6_44_64/0.08)]", className)}
		/>
	);
}

/**
 * A person's picture: generated art from their key, in a circle. An empty key (no picture chosen
 * yet) is a plain paper disc, never a letter or a stock face.
 */
export function Avatar({ avatar, size, className, title }: { avatar: string; size: number; className?: string; title?: string }) {
	if (avatar === "") {
		return <span aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title} className={cn("inline-block shrink-0 rounded-full bg-accent", className)} style={{ width: size, height: size }} />;
	}
	return <Art scene={avatarScene(avatar)} size={size} crop title={title} className={cn("rounded-full", className)} />;
}
