import type { Cta } from "./config";

/**
 * "Try a lesson": one short idea, one question on it with the tutor's reply, and a finish, which a visitor can
 * click through with no sign-up and no script. The steps are :target panels and the answers are radio inputs.
 * With styles off every step just stacks in reading order. The words are written, not generated, and the page
 * says so: the real tutor starts from what the learner already knows.
 */
const OPTIONS: Array<{ key: string; short: string; text: string; reply: string }> = [
	{
		key: "a",
		short: "It succeeds",
		text: "It succeeds: 30 bytes are free in all.",
		reply:
			"Not quite, and it is the natural first thought. The total is 30 bytes, but a request needs one unbroken piece, and the largest here is 10. The gap between free in all and free in one place is what fragmentation means.",
	},
	{
		key: "b",
		short: "It fails",
		text: "It fails: no single free piece is 20 bytes long.",
		reply:
			"Yes. There is enough free memory in total, but not in one place. Merging would not help either, because none of the three pieces sit next to each other.",
	},
	{
		key: "c",
		short: "The pieces are merged first",
		text: "The allocator merges the pieces, and then it succeeds.",
		reply:
			"Close. Merging only joins free pieces that sit next to each other in memory. These three are apart, so there is nothing to merge, and the request fails.",
	},
];

export function SampleSet({ cta }: { cta: Cta }) {
	return (
		<div className="ts">
			<div className="ts-card">
				{/* The three steps as tabs, each with a tick that fills once the step is reached. A picture of where
				    you are, so it is not read out: each step names itself. */}
				<div className="ts-bar" aria-hidden="true">
					<span className="b1">
						<i />
						Learn
					</span>
					<span className="b2">
						<i />
						Check
					</span>
					<span className="b3">
						<i />
						Done
					</span>
				</div>
				<section className="ts-step" id="try-learn" aria-labelledby="try-learn-h">
					<p className="ts-kicker">Sample lesson, step 1 of 3: learn</p>
					<h3 id="try-learn-h">Why memory can run out while plenty is free</h3>
					<p className="ts-lesson">
						When a program frees memory, the allocator keeps the free pieces on a list. Over time those pieces end up scattered between pieces still in use. A request can then fail even though the free memory adds up
						to more than enough, because it needs one unbroken piece and none is large enough. This is called external fragmentation. One remedy is to merge neighbouring free pieces as soon as memory is freed.
					</p>
					<div className="ts-next">
						<a className="ts-btn" href="#try-check">
							Next: check
						</a>
					</div>
				</section>
				<section className="ts-step" id="try-check" aria-labelledby="try-check-h">
					<p className="ts-kicker">Sample lesson, step 2 of 3: check</p>
					<h3 id="try-check-h">Reason it out</h3>
					<p className="ts-q" id="try-q">
						The free list holds three pieces of 10 bytes each, and no two of them are next to each other. A program asks for 20 bytes. What happens?
					</p>
					<div className="ts-opts" role="radiogroup" aria-labelledby="try-q">
						{OPTIONS.map((o) => (
							<label className="ts-opt" key={o.key}>
								<input type="radio" name="answer" id={`a-${o.key}`} value={o.key} />
								<span>{o.text}</span>
							</label>
						))}
					</div>
					<p className="ts-pick">Pick one to see what the tutor says.</p>
					{OPTIONS.map((o) => (
						<p className={`ts-reply r${o.key}${o.key === "b" ? "" : " no"}`} key={o.key}>
							<span className="lead">
								Tutor<span className="vh">, on the answer {o.short}:</span>
							</span>
							{o.reply}
						</p>
					))}
					<div className="ts-next n1">
						<a className="ts-btn" href="#try-done">
							Finish the lesson
						</a>
					</div>
				</section>
				<section className="ts-step ts-done" id="try-done" aria-labelledby="try-done-h">
					<p className="ts-kicker">Sample lesson, step 3 of 3: done</p>
					<h3 id="try-done-h">Lesson done</h3>
					<ul className="ts-did">
						<li>Learned one idea</li>
						<li>Reasoned through one question on it</li>
					</ul>
					<div className="ts-back">
						<p>In Renfy the tutor would ask about what you already know first, and the next step would build on your answer. What you learned would join your knowledge graph, so later sessions can use it.</p>
					</div>
					<div className="ts-end">
						<a className="ts-btn" href={cta.href}>
							{cta.label}
						</a>
						<a className="again" href="#try-learn">
							Try it again
						</a>
					</div>
				</section>
			</div>
			<p className="ts-fine">This is a sample, so nothing here is saved. The real tutor adapts to you: your goal, what you already know and your answers.</p>
		</div>
	);
}
