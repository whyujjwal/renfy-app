import Link from "next/link";

export const COMPUTER_SETTINGS = "/settings/computer";

/**
 * The calm line shown wherever a My computer model can be picked while the program is not running.
 * It says what is wrong, what to do, and where to do it.
 */
export function ComputerOfflineNote() {
	return (
		<>
			My computer is not running, so its models will not answer. Start Renfy Connect on your computer.{" "}
			<Link href={COMPUTER_SETTINGS} className="text-primary underline-offset-4 hover:underline">
				Open My computer settings
			</Link>
		</>
	);
}
