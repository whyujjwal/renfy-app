import type { ReactElement } from "react";
import { ImageResponse } from "next/og";

/** The picture a shared link shows: 1200 by 630, the size every network accepts. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

/** The card's element tree, apart from rendering, so it can be checked. */
export function ogCardElement(p: { label: string; title: string; foot: string }): ReactElement {
	const long = p.title.length > 44;
	return (
		<div
			style={{
				width: "100%",
				height: "100%",
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				padding: "64px 72px",
				color: "#ffffff",
				backgroundColor: "#0593c6",
				backgroundImage:
					"radial-gradient(circle at 92% 6%, rgba(216,57,149,0.55) 0px, rgba(216,57,149,0) 230px), radial-gradient(circle at 0% 100%, #0a5f94 0px, rgba(10,95,148,0) 640px)",
			}}
		>
			<div style={{ display: "flex", alignItems: "center", gap: 18 }}>
				<svg width="54" height="54" viewBox="0 0 100 100">
					<rect x="22.5" y="29" width="19" height="52" rx="9.5" fill="#ffffff" />
					<circle cx="62.5" cy="34" r="15" fill="#ffffff" />
				</svg>
				<div style={{ display: "flex", fontSize: 40, fontWeight: 600, letterSpacing: -1.5 }}>Renfy</div>
			</div>
			<div style={{ display: "flex", flexDirection: "column" }}>
				<div style={{ display: "flex", fontSize: 28, fontWeight: 600 }}>{p.label}</div>
				<div style={{ display: "flex", marginTop: 18, fontSize: long ? 68 : 84, lineHeight: 1.04, fontWeight: 600, letterSpacing: long ? -2.5 : -3.5 }}>{p.title}</div>
			</div>
			<div style={{ display: "flex" }}>
				<div style={{ display: "flex", padding: "12px 24px", borderRadius: 14, background: "#ffffff", color: "#062c40", fontSize: 28, fontWeight: 600 }}>{p.foot}</div>
			</div>
		</div>
	);
}

/** One card in Renfy's look: a sky field with a pink bloom, a white title and a closing line on a white strip. */
export function ogCard(p: { label: string; title: string; foot: string }): ImageResponse {
	return new ImageResponse(ogCardElement(p), OG_SIZE);
}
