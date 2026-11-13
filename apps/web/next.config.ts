import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
	transpilePackages: ["@renfy/art", "@renfy/core", "@renfy/client", "@renfy/content", "@renfy/tokens"],
	// The tutor streams server-sent events; compression would buffer them.
	compress: false,
	devIndicators: false,
	distDir: process.env.NEXT_DIST_DIR ?? ".next",
	async rewrites() {
		return [
			{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
			{ source: "/@:handle", destination: "/u/:handle" },
		];
	},
};

export default config;
