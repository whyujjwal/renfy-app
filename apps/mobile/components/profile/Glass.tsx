import { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

/**
 * The ribbed glass field, drawn in a `w` by `h` box: the web's landing-page glass (see rf-glass in the
 * web's globals.css) as SVG. A 160 degree blue base, a dark shade across the top, one pink bloom up and
 * to the right with a small peach core, a deep shade at the bottom left, and `ribs` vertical strips with
 * a light left edge and a little shade at the right. `id` keeps gradient names apart when two fields are on screen.
 */
export function GlassField({ w, h, dark, ribs = 16, id = "pfg" }: { w: number; h: number; dark: boolean; ribs?: number; id?: string }) {
	const turn = (160 * Math.PI) / 180;
	const dx = Math.sin(turn);
	const dy = -Math.cos(turn);
	const len = Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn));
	const [cx, cy] = [w / 2, h / 2];
	const base = dark ? ["#0479b4", "#035a8a", "#034a75"] : ["#1aa6d8", "#0593c6", "#0479b4"];
	const rib = w / ribs;
	const pink = "rgb(216,57,149)";
	const peach = "rgb(255,176,128)";
	const deep = "rgb(3,80,134)";
	return (
		<>
			<Defs>
				<LinearGradient id={`${id}-base`} gradientUnits="userSpaceOnUse" x1={cx - (dx * len) / 2} y1={cy - (dy * len) / 2} x2={cx + (dx * len) / 2} y2={cy + (dy * len) / 2}>
					<Stop offset="0" stopColor={base[0]} />
					<Stop offset="0.46" stopColor={base[1]} />
					<Stop offset="1" stopColor={base[2]} />
				</LinearGradient>
				<LinearGradient id={`${id}-top`} x1="0" y1="0" x2="0" y2="1">
					<Stop offset="0" stopColor={deep} stopOpacity="0.8" />
					<Stop offset="0.09" stopColor={deep} stopOpacity="0.78" />
					<Stop offset="0.27" stopColor={deep} stopOpacity="0" />
				</LinearGradient>
				<RadialGradient id={`${id}-pink`} gradientUnits="userSpaceOnUse" cx={w * 0.82} cy={h * 0.2} rx={w * 0.5} ry={h * 0.3}>
					<Stop offset="0" stopColor={pink} stopOpacity="0.9" />
					<Stop offset="1" stopColor={pink} stopOpacity="0" />
				</RadialGradient>
				<RadialGradient id={`${id}-peach`} gradientUnits="userSpaceOnUse" cx={w * 0.86} cy={h * 0.13} rx={w * 0.2} ry={h * 0.12}>
					<Stop offset="0" stopColor={peach} stopOpacity="0.95" />
					<Stop offset="1" stopColor={peach} stopOpacity="0" />
				</RadialGradient>
				<RadialGradient id={`${id}-deep`} gradientUnits="userSpaceOnUse" cx={w * 0.12} cy={h} rx={w * 0.74} ry={h * 0.7}>
					<Stop offset="0" stopColor={deep} stopOpacity="0.9" />
					<Stop offset="1" stopColor={deep} stopOpacity="0" />
				</RadialGradient>
				<RadialGradient id={`${id}-sky`} gradientUnits="userSpaceOnUse" cx={w * 0.3} cy={h * 0.3} rx={w * 0.26} ry={h * 0.3}>
					<Stop offset="0" stopColor="rgb(130,220,252)" stopOpacity="0.55" />
					<Stop offset="1" stopColor="rgb(130,220,252)" stopOpacity="0" />
				</RadialGradient>
				<RadialGradient id={`${id}-right`} gradientUnits="userSpaceOnUse" cx={w * 0.98} cy={h * 0.84} rx={w * 0.5} ry={h * 0.7}>
					<Stop offset="0" stopColor="rgb(3,96,160)" stopOpacity="0.8" />
					<Stop offset="1" stopColor="rgb(3,96,160)" stopOpacity="0" />
				</RadialGradient>
				<LinearGradient id={`${id}-rib`} x1="0" y1="0" x2="1" y2="0">
					<Stop offset="0" stopColor="#ffffff" stopOpacity="0.12" />
					<Stop offset="0.42" stopColor="#ffffff" stopOpacity="0" />
					<Stop offset="1" stopColor="rgb(2,50,100)" stopOpacity="0.16" />
				</LinearGradient>
			</Defs>
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-base)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-right)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-deep)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-sky)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-top)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-pink)`} />
			<Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-peach)`} />
			{Array.from({ length: ribs }, (_, i) => (
				<Rect key={i} x={i * rib} y={0} width={rib} height={h} fill={`url(#${id}-rib)`} />
			))}
		</>
	);
}
