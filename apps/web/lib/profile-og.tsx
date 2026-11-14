import type { ReactElement } from "react";
import { avatarScene, type Scene, type Shape } from "@renfy/art";
import type { PublicProfile } from "@renfy/core/profile";
import { clip, daysGrid, num } from "@/components/profile/model";
import { learningLine, oneLine, shareFigures, shownName } from "./profile-share";

const INK = "#062c40";
const MUTED = "#547080";
const SKY = "#0593c6";
const TILES = ["#eaf3f7", "#bfe6f5", "#6cc4e6", "#0593c6", "#04618a"];

/** A scene's shapes as SVG elements, the way the image renderer wants them (plain elements, no components). */
function shapes(list: Shape[], base = 0): ReactElement[] {
	return list.map((s, i) => {
		const key = base + i;
		if (s.t === "group") {
			return (
				<g key={key} transform={s.transform} opacity={s.opacity}>
					{shapes(s.children)}
				</g>
			);
		}
		const paint = { fill: s.fill ?? "none", stroke: s.stroke, strokeWidth: s.sw, opacity: s.opacity };
		if (s.t === "rect") return <rect key={key} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} transform={s.transform} {...paint} />;
		if (s.t === "circle") return <circle key={key} cx={s.cx} cy={s.cy} r={s.r} {...paint} />;
		return <path key={key} d={s.d} strokeLinecap={s.cap} {...paint} />;
	});
}

function picture(scene: Scene, size: number): ReactElement {
	return (
		<div style={{ display: "flex", width: size, height: size, borderRadius: size, overflow: "hidden", background: scene.paper }}>
			<svg width={size} height={size} viewBox={`0 0 ${scene.w} ${scene.h}`}>
				<rect width={scene.w} height={scene.h} fill={scene.paper} />
				{shapes(scene.shapes)}
				{scene.accent ? shapes([scene.accent], scene.shapes.length) : null}
			</svg>
		</div>
	);
}

/** The picture a shared profile link shows: a plain white card, the person, three figures and the last 26 weeks. */
export function profileCardElement(p: PublicProfile, handle: string): ReactElement {
	const name = clip(shownName(p, handle), 40);
	const nameSize = name.length <= 20 ? 76 : name.length <= 30 ? 56 : 44;
	const line = clip(learningLine(p), 58);
	const figures = shareFigures(p.numbers);
	const weeks = p.days && p.days.length > 0 ? daysGrid(p.days, p.builtOn).weeks.slice(-26) : [];
	const tile = 12;
	const gap = 4;
	return (
		<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "54px 72px", color: INK, backgroundColor: "#ffffff" }}>
			<div style={{ display: "flex", alignItems: "center", gap: 14 }}>
				<svg width="44" height="44" viewBox="0 0 100 100">
					<rect x="22.5" y="29" width="19" height="52" rx="9.5" fill={SKY} />
					<circle cx="62.5" cy="34" r="15" fill={SKY} />
				</svg>
				<div style={{ display: "flex", fontSize: 34, fontWeight: 600, letterSpacing: -1.2 }}>Renfy</div>
			</div>
			<div style={{ display: "flex", alignItems: "center", gap: 40 }}>
				{picture(avatarScene(p.avatar || handle), 144)}
				<div style={{ display: "flex", flexDirection: "column", width: 840 }}>
					<div style={{ display: "flex", fontSize: nameSize, lineHeight: 1.05, fontWeight: 600, letterSpacing: -2.5, whiteSpace: "nowrap", overflow: "hidden" }}>{name}</div>
					<div style={{ display: "flex", marginTop: 14, fontSize: 30, color: MUTED, whiteSpace: "nowrap", overflow: "hidden" }}>{line}</div>
				</div>
			</div>
			<div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
				<div style={{ display: "flex", gap: 48 }}>
					{figures.map((f) => (
						<div key={f.label} style={{ display: "flex", flexDirection: "column" }}>
							<div style={{ display: "flex", fontSize: 60, fontWeight: 600, letterSpacing: -2, lineHeight: 1 }}>{num(f.value)}</div>
							<div style={{ display: "flex", marginTop: 6, fontSize: 21, color: MUTED }}>{f.label}</div>
						</div>
					))}
				</div>
				{weeks.length > 0 ? (
					<div style={{ display: "flex", gap }}>
						{weeks.map((w, wi) => (
							<div key={wi} style={{ display: "flex", flexDirection: "column", gap }}>
								{w.cells.map((c, ci) => (
									<div
										key={ci}
										style={{
											display: "flex",
											width: tile,
											height: tile,
											borderRadius: 3,
											boxSizing: "border-box",
											backgroundColor: c.day === null ? "#ffffff" : TILES[c.level],
											...(c.today ? { border: `2px solid ${INK}` } : {}),
										}}
									/>
								))}
							</div>
						))}
					</div>
				) : null}
			</div>
			<div style={{ display: "flex", fontSize: 22, color: MUTED }}>{`renfy.org/u/${oneLine(handle)}`}</div>
		</div>
	);
}
