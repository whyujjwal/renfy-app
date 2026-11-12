"use client";

import { AppearanceStyle } from "./appearance-style";
import { KeyboardLayer } from "./keyboard-layer";
import { QuickSearch } from "./quick-search";

/** Everything the workspace adds to the signed-in app: saved appearance, shortcuts, and Search or jump to. */
export function WorkspaceLayer() {
	return (
		<>
			<AppearanceStyle />
			<KeyboardLayer />
			<QuickSearch />
		</>
	);
}
