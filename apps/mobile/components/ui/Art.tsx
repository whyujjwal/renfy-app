import type { ReactElement } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { coverFor, type Scene, type Shape } from "@renfy/art";
import { useTheme } from "@/lib/theme";

/**
 * One shape of a scene. A shape with no fill is drawn with fill="none" (SVG would fill it black);
 * a shape with no stroke gets no stroke at all.
 */
function draw(s: Shape, key: number): ReactElement {
	if (s.t === "group") {
		return (
			<G key={key} transform={s.transform} opacity={s.opacity}>
				{s.children.map(draw)}
			</G>
		);
	}
	const paint = { fill: s.fill ?? "none", stroke: s.stroke, strokeWidth: s.sw, opacity: s.opacity };
	if (s.t === "rect") return <Rect key={key} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} transform={s.transform} {...paint} />;
	if (s.t === "circle") return <Circle key={key} cx={s.cx} cy={s.cy} r={s.r} {...paint} />;
	return <Path key={key} d={s.d} strokeLinecap={s.cap} {...paint} />;
}

/**
 * A flat-print picture from @renfy/art, drawn with react-native-svg: the paper, the shapes in
 * order, then the accent on top. `crop` fills the whole box, cutting the picture's edges. Decoration
 * only, so screen readers skip it.
 */
export function Art({ scene, crop = false, style }: { scene: Scene; crop?: boolean; style?: StyleProp<ViewStyle> }) {
	return (
		<View style={[{ overflow: "hidden" }, style]} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
			<Svg width="100%" height="100%" viewBox={`0 0 ${scene.w} ${scene.h}`} preserveAspectRatio={crop ? "xMidYMid slice" : "xMidYMid meet"}>
				<Rect x={0} y={0} width={scene.w} height={scene.h} fill={scene.paper} />
				{scene.shapes.map(draw)}
				{scene.accent ? draw(scene.accent, scene.shapes.length) : null}
			</Svg>
		</View>
	);
}

/**
 * A track's cover, the same one the web shows: its designed cover, or one generated from its id.
 * "shelf" is the whole landscape picture filling its box; "thumb" is a small portrait crop beside a name.
 */
export function TrackCover({ id, variant, width = 44, height = 58, style }: { id: string; variant: "shelf" | "thumb"; width?: number; height?: number; style?: StyleProp<ViewStyle> }) {
	const { colors, radii } = useTheme();
	const scene = coverFor(id);
	if (variant === "shelf") return <Art scene={scene} crop style={[{ width: "100%", height: "100%" }, style]} />;
	return <Art scene={scene} crop style={[{ width, height, borderRadius: radii[1], borderWidth: 1, borderColor: colors.border }, style]} />;
}
