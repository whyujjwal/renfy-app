import type { ReactNode } from "react";

// Public pages bring their own look; this group only keeps them out of the signed-in shell.
export default function PublicLayout({ children }: { children: ReactNode }) {
	return <>{children}</>;
}
