"use client";

import { useEffect } from "react";

/**
 * The last resort: the root layout itself broke, so none of the app's styles or fonts can be counted on.
 * This page carries its own few styles, follows the device's light or dark setting, and offers one way on.
 */
const CSS = `
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; font: 17px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: #fcffff; color: #062c40; }
main { max-width: 26rem; text-align: center; }
h1 { margin: 0 0 12px; font-size: 30px; line-height: 1.15; }
p { margin: 0 0 24px; color: #547080; }
button { font: inherit; font-weight: 600; min-height: 44px; padding: 0 20px; border: 0; border-radius: 12px; background: #0477a2; color: #ffffff; cursor: pointer; }
button:focus-visible { outline: 3px solid #0477a2; outline-offset: 3px; }
@media (prefers-color-scheme: dark) { body { background: #000000; color: #f5f6f7; } p { color: #a1a5ab; } button { background: #2aaee0; color: #000000; } button:focus-visible { outline-color: #2aaee0; } }
`;

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
	useEffect(() => {
		console.error(error);
	}, [error]);
	return (
		<html lang="en">
			<head>
				<title>Renfy ran into a problem</title>
				<style>{CSS}</style>
			</head>
			<body>
				<main>
					<h1>Renfy ran into a problem</h1>
					<p>Try again. If it keeps happening, come back in a little while.</p>
					<button type="button" onClick={() => retry()}>
						Try again
					</button>
				</main>
			</body>
		</html>
	);
}
