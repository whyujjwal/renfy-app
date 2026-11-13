/**
 * A picture as plain data, so the web can draw it as SVG and the phone with react-native-svg.
 *
 * Coordinates are in the scene's own units (a cover is 288 by 200). A shape with no `fill` is not
 * filled and a shape with no `stroke` is not stroked (unlike SVG, where a missing fill is black).
 * `sw` is the stroke width and `cap` the line cap. `transform` is an SVG transform string such as
 * `translate(144 100)` or `rotate(12)`. `opacity` on a group applies to the group as one layer.
 */
export type Shape =
	| { t: "rect"; x: number; y: number; w: number; h: number; rx?: number; fill?: string; stroke?: string; sw?: number; opacity?: number; transform?: string }
	| { t: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number; opacity?: number }
	| { t: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number; cap?: "round" | "butt" }
	| { t: "group"; transform?: string; opacity?: number; children: Shape[] };

/**
 * `paper` fills the whole canvas, then `shapes` are drawn in order, then `accent` last.
 * Everything pink in a picture lives in `accent`; nothing in `shapes` is pink.
 */
export interface Scene { w: number; h: number; paper: string; shapes: Shape[]; accent?: Shape }
