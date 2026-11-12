"use client";

import { useEffect } from "react";
import { SOURCE_COOKIE, SOURCE_COOKIE_DAYS, encodeSource, keepsOver, sourceFrom, sourceFromCookieHeader } from "@renfy/core/source";

/**
 * Notes where a visitor came from (a search engine, an AI assistant, a tagged
 * link, another site), so the admin app can show which channels bring sign-ups.
 * The first known source wins and the note lasts 30 days; only a plain "direct"
 * visit can be replaced by a later known one. It holds no identifier, only the
 * source and the first page seen.
 */
export function SourceCapture() {
	useEffect(() => {
		try {
			const source = sourceFrom({ search: window.location.search, referrer: document.referrer, host: window.location.hostname, path: window.location.pathname });
			if (keepsOver(sourceFromCookieHeader(document.cookie), source)) return;
			const secure = window.location.protocol === "https:" ? "; Secure" : "";
			document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(encodeSource(source))}; Path=/; Max-Age=${SOURCE_COOKIE_DAYS * 86_400}; SameSite=Lax${secure}`;
		} catch {
			// A blocked cookie must never break a page.
		}
	}, []);
	return null;
}
