import type { Cta } from "./config";

/**
 * "Try one set": a sample lesson, recall and finish a visitor can click through
 * with no sign-up and no script. The steps are :target panels, the answers are
 * radio inputs, the takeaway is a <details>. With styles off every step just
 * stacks in reading order. The words are written, not generated, and the page
 * says so: the real tutor adapts to the learner.
 */
const OPTIONS: Array<{ key: string; short: string; text: string; reply: string }> = [
	{
		key: "a",
		short: "Straight away",
		text: "Straight away, while it is still fresh in your head.",
		reply:
			"Not quite, and it is a very natural guess. Going over it straight away feels good because it is still easy, and easy practice does little for memory. The better moment is a day or so later, when it takes a little effort to pull back.",
	},
	{
		key: "b",
		short: "A day or so later",
		text: "A day or so later, just as it starts to slip.",
		reply:
			"Yes. A day later it has started to slip, so bringing it back takes some effort, and that effort is what makes it last. The next gap can then be longer: a few days, then a week.",
	},
	{
		key: "c",
		short: "The night before",
		text: "The night before you need it.",
		reply:
			"That gets many people through one exam, and most of us have done it. But it fades again within days. The same time spread out keeps it far longer, so a day or so after learning is a better moment.",
	},
];

export const SAMPLE_TAKEAWAY = "Go over it just as it starts to slip, then wait a little longer each time.";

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
						Recall
					</span>
					<span className="b3">
						<i />
						Done
					</span>
				</div>
				<section className="ts-step" id="try-learn" aria-labelledby="try-learn-h">
					<p className="ts-kicker">Sample set, step 1 of 3: learn</p>
					<h3 id="try-learn-h">Why spacing beats cramming</h3>
					<p className="ts-lesson">
						Right after you learn something, you forget it quickly. Then the forgetting slows down. Each time you bring it back just as it starts to slip, it fades more slowly than before. That is why the same hour of study,
						spread over several days, sticks longer than the same hour in one sitting.
					</p>
					<p className="ts-q" id="try-q">
						You learn a new idea on Monday. When is the best time to go over it again?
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
						<a className="ts-btn" href="#try-recall">
							Next: recall
						</a>
					</div>
				</section>
				<section className="ts-step" id="try-recall" aria-labelledby="try-recall-h">
					<p className="ts-kicker">Sample set, step 2 of 3: recall</p>
					<h3 id="try-recall-h">What did you just take away?</h3>
					<p className="ts-how">Say it to yourself in your own words first. Then check.</p>
					<details className="ts-peek">
						<summary>Show a takeaway</summary>
						<p className="ts-take">
							<small>One way to put it</small>
							{SAMPLE_TAKEAWAY}
						</p>
						<p className="ts-how">How did yours compare?</p>
						<div className="ts-rate" role="radiogroup" aria-label="How did yours compare?">
							<label>
								<input type="radio" name="rate" id="r-yes" value="yes" />
								Had it
							</label>
							<label>
								<input type="radio" name="rate" id="r-no" value="no" />
								Not yet
							</label>
						</div>
					</details>
					<div className="ts-next after">
						<a className="ts-btn" href="#try-done">
							Finish the set
						</a>
					</div>
				</section>
				<section className="ts-step ts-done" id="try-done" aria-labelledby="try-done-h">
					<p className="ts-kicker">Sample set, step 3 of 3: done</p>
					<h3 id="try-done-h">Set complete</h3>
					<ul className="ts-did">
						<li>Learned one idea</li>
						<li>Answered one question</li>
						<li>Recalled it in your own words</li>
					</ul>
					<div className="ts-back">
						<p className="ts-rateline ry">You had it, so the next gap can be longer.</p>
						<p className="ts-rateline rn">Not yet is fine. That is exactly what the coming back is for.</p>
						<p>In the real thing, this comes back tomorrow, then in 3 days, then 7.</p>
						<div className="ts-days" aria-hidden="true">
							<span>Tomorrow</span>
							<span>In 3 days</span>
							<span>In 7 days</span>
						</div>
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
			<p className="ts-fine">This is a sample, so nothing here is saved. The real tutor adapts to you: your goal, your pace and your answers.</p>
		</div>
	);
}
