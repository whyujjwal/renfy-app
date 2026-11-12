import type { NextConfig } from "next";

const config: NextConfig = {
	devIndicators: false,
	transpilePackages: ["@renfy/core", "@renfy/client", "@renfy/tokens"],
	compress: false,
	distDir: process.env.NEXT_DIST_DIR ?? ".next",
	async rewrites() {
		const api = process.env.API_URL ?? "http://localhost:4000";
		return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
	},
};

export default config;
