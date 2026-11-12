import { ImageResponse } from "next/og";

/** The picture a shared link shows: 1200 by 630, the size every network accepts. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

/** One card in Renfy's look: warm off-white, one blue, a small label, a large title and a closing line. */
export function ogCard(p: { label: string; title: string; foot: string }): ImageResponse {
	const long = p.title.length > 44;
	return new ImageResponse(
		(
			<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#fbfbf9", color: "#15161b" }}>
				<div style={{ display: "flex", alignItems: "center", gap: 18 }}>
					<div style={{ width: 54, height: 54, borderRadius: 14, background: "#4268f5", display: "flex" }} />
					<div style={{ display: "flex", fontSize: 40, fontWeight: 600, letterSpacing: -1.5 }}>Renfy</div>
				</div>
				<div style={{ display: "flex", flexDirection: "column" }}>
					<div style={{ display: "flex", fontSize: 28, color: "#4268f5", fontWeight: 600 }}>{p.label}</div>
					<div style={{ display: "flex", marginTop: 18, fontSize: long ? 68 : 84, lineHeight: 1.04, fontWeight: 600, letterSpacing: long ? -2.5 : -3.5 }}>{p.title}</div>
				</div>
				<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28, color: "#5d6070" }}>
					<div style={{ display: "flex" }}>{p.foot}</div>
					<div style={{ display: "flex", width: 220, height: 10, borderRadius: 5, background: "#4268f5" }} />
				</div>
			</div>
		),
		OG_SIZE,
	);
}
