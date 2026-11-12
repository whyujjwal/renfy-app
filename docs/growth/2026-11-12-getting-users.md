# Getting Renfy its first paying learners

Written 2026-11-12 by Claude at the owner's request ("start working on this ... funnels, SEO, AEO, GEO"). The owner skipped the questions, so the choices here are Claude's calls unless marked as the owner's. Numbers marked "assumption" are rules of thumb, not measurements: replace them with Renfy's own numbers as soon as the admin app has some.

## The goal, in steps

The owner's goal is $1M a year. On the Steady plan ($19 a month) that is about 4,400 paying learners. Nobody gets there in one jump, so the plan is built around three proofs, in order:

1. **10 strangers pay.** Proves anyone wants it at this price.
2. **100 pay, and most stay three months.** Proves it sticks, and shows which channel they came from.
3. **1,000 pay.** By then one or two channels are clearly working. The job becomes doing more of those.

Do not spend money on ads before step 2. Every free trial can use up to $3 of tutoring, so paying to bring in people who do not convert costs twice.

## Who to aim at (Claude's call)

**People teaching themselves programming, data skills or the maths for machine learning, who keep starting good free material and not finishing it.**

Why this group:

- Every one of the eleven tracks is already built for them (Python, JavaScript, SQL, Git, algorithm problems, linear algebra, calculus, statistics, machine learning, deep learning). Economics is the one outlier.
- Their problem is specific and they say it out loud: "I started Eloquent JavaScript three times", "I watched 3Blue1Brown and remember nothing".
- They gather in places you can reach for free: r/learnprogramming, r/learnmachinelearning, Hacker News, Discord study servers, YouTube comments under the material itself.
- A free chatbot does not solve their problem. They do not lack explanations; they lack a plan, a daily habit and a way to remember.

The one-line pitch to use everywhere, word for word, so search engines and AI assistants see the same description each time:

> Renfy turns the free course you keep abandoning into one section a day, with a tutor that makes you think and reviews that make it stick.

If the owner has a different group in mind, change this section first: the search words, the places to post and the next tracks to build all follow from it.

## The funnel

| Step | What it means | Where to see it | Aim (assumption) |
|---|---|---|---|
| Found | Someone lands on the site | Google Search Console, Bing Webmaster Tools (not set up yet) | grows week on week |
| Tries a set | Does the sample set on the home page | Not measured yet | |
| Signs up | Starts the free trial | Admin, Overview: "Where sign-ups come from" | 3 to 5 in 100 visitors |
| First section | Finishes a section within 7 days | Admin, Overview: Activation, and "Finished a section" per source | 40 in 100 sign-ups |
| Comes back | Still learning in week 2 and after | Admin, Retention | 30 in 100 at week 4 |
| Pays | On Steady, Daily or Own key | Admin, Overview: "Paying now" per source | 5 to 10 in 100 trials |
| Stays | Does not cancel | Stripe, once payments are on | fewer than 7 in 100 cancel a month |

The row to watch is not sign-ups. It is **"Paying now" per source**: a channel that sends 20 sign-ups and 3 payers beats one that sends 200 and none.

Not measured yet: visits, and how many people finish the sample set. The cheapest fix is a privacy-friendly page counter (Plausible or Cloudflare Web Analytics) added to the public pages. Until then, Search Console covers search visits for free.

## What is already built (2026-11-12)

- **A public page for every track** at `/learn/<track>` (and a list at `/learn`): the plan chapter by chapter, the free material it follows with a link to the source, how long it takes, how a day works, and five plain questions and answers. Built from the same track files the app uses, so they cannot go out of date. The home page's track cards now link to them.
- **Search basics:** `/sitemap.xml`, `/robots.txt`, one canonical address per page, a title and description per page, and a picture for shared links (each track has its own). The signed-in app is kept out of search results.
- **AI-answer basics:** `/llms.txt` (a plain description of Renfy for AI assistants), questions and answers on the home page, pricing page and every track page, and structured data on all of them. Nothing in it claims ratings, reviews or user numbers.
- **Where sign-ups come from:** the web app notes a first-time visitor's source (a search engine, an AI assistant, a community site, a tagged link, or direct) and the admin overview shows sign-ups by source, with how many finished a section and how many pay.

## What only the owner can do, in order

1. **Put the site live on its domain** with `SITE_URL` set to the real address. Nothing above works on a site search engines cannot reach.
2. **Write the terms, privacy and refund pages.** They need the business name, country and contact details. The privacy page must mention the `renfy_src` cookie (source and first page, no identifier, 30 days). Stripe will ask for all three.
3. **Turn on real email** (`RESEND_API_KEY`). From then on a new account must confirm its email before it can sign in, so fake accounts cannot each burn $3 of tutoring. Accounts made before that, your own included, will be asked to confirm the next time they sign in.
4. **Register the site with Google Search Console and Bing Webmaster Tools** and submit `/sitemap.xml` in both. Bing matters more than its share suggests: several AI assistants lean on its index.
5. **Add the site address and a one-line description to the GitHub repository**, and set `SOURCE_URL`, so the code and the site point at each other.
6. **Turn on Stripe** the day the first person asks how to pay.

## Search (SEO)

**Go after narrow searches first.** A new site will not rank for "learn Python". It can rank for the questions people ask about the exact material a track follows:

- "eloquent javascript study plan", "how long does eloquent javascript take"
- "how to study dive into deep learning", "d2l reading order"
- "pro git which chapters to read"
- "3blue1brown linear algebra practice problems", "essence of calculus exercises"
- "what to do after sqlbolt"
- "google machine learning crash course how long"

Each track page already answers these. Check Search Console after four weeks for the searches each page actually appears for, and adjust that page's heading and questions to match the words people use.

**More tracks are more pages.** Every new ready-made track becomes a public page with no extra work. Ranked by how many people search for the material: CS50, The Odin Project, freeCodeCamp's curriculum, Automate the Boring Stuff, fast.ai's Practical Deep Learning, Andrej Karpathy's Zero to Hero, MIT 18.06 linear algebra, The Rust Book, The Missing Semester, Nand2Tetris. Only add material that is free and that Renfy can link to section by section.

**Then honest comparison pages**, because people search for them and AI assistants quote them: Renfy and Anki, Renfy and ChatGPT's study mode, Renfy and Brilliant, Renfy and Math Academy. Say plainly when the other tool is the better choice. A fair comparison gets quoted; a sales page does not.

**Then three or four evergreen guides** on what Renfy is built around: why reviews at 1, 3, 7, 14, 30 and 60 days work, how to finish an online course, recall instead of rereading.

**Do not** publish hundreds of machine-written pages, invent reviews or ratings, or copy the material a track follows. Search engines demote all three, and the second breaks Renfy's own rules.

## AI answers (AEO and GEO)

When someone asks ChatGPT, Perplexity, Gemini or Claude "what is a good app for actually finishing a programming course", the answer is assembled from pages those assistants trust. Two things decide whether Renfy is in it:

1. **Renfy's own pages say clearly what it is.** Done: the same one-sentence description on the home page, in `/llms.txt` and in the structured data, and direct answers to the questions people ask.
2. **Other people's pages mention Renfy.** Not done, and this is most of the work. Assistants lean hardest on Reddit threads, GitHub, Hacker News, comparison articles and YouTube. The same posts that bring search visitors also earn AI mentions, so it is one job, not two.

How to tell whether it is working:

- The admin overview lists sign-ups whose source is an AI assistant ("AI assistant" in the Kind column).
- Once a month, ask each assistant the questions below and note whether Renfy appears, and what is said. Ten minutes, kept in a simple sheet.

Questions to check: "best app to learn Python with spaced repetition", "how do I actually finish Eloquent JavaScript", "study plan for Dive into Deep Learning", "AI tutor that does not give answers", "alternative to Anki for learning programming", "open source AI tutor".

## Where to show up (free channels, in order)

1. **Show HN on Hacker News.** Open source, self-hostable, and a tutor that refuses to give answers are all things that audience likes. Lead with the sample set: it needs no sign-up.
2. **Reddit, as a person and not an advert.** Answer "how do I stick with X" threads in r/learnprogramming and r/learnmachinelearning with real advice; mention Renfy only where it fits and the rules allow. r/selfhosted and r/opensource welcome a project post.
3. **Lists people and assistants read:** awesome-selfhosted, AlternativeTo (as an alternative to Anki and Brilliant), Product Hunt, open-source directories.
4. **Short videos of one real session** (screen recording, two minutes): the tutor asking, waiting, hinting. Post where the material's audience is.
5. **A weekly "what I learned" post** using a public Renfy profile as proof. It is the one thing a competitor cannot copy.

**Tag every link you post**, because apps and email hide where a click came from. Add `?utm_source=<place>&utm_campaign=<what>` to the address, for example `/learn/python?utm_source=youtube&utm_campaign=session-video`. The admin table then shows that place by name.

## The first 30 days

- **Week 1:** site live with `SITE_URL`; legal pages; email on; Search Console and Bing set up; sitemap submitted; GitHub repository updated.
- **Week 2:** hand-pick 20 to 30 people from the target group, invite them personally, and watch what they do in the admin app. Talk to five of them. Fix what stops them finishing a first section.
- **Week 3:** Show HN and the directory listings. Tag every link.
- **Week 4:** read the "Where sign-ups come from" table. Turn on Stripe. Ask the people still active to pay. Count.

## Each week after that (30 minutes)

1. Open the admin overview at 30 days. Which source has the most "Paying now"? Which has sign-ups but nobody finishing a section?
2. Do more of the first. Stop the second.
3. Ship one thing for search: a new track, a comparison page, or a better answer on an existing page.
4. Once a month, run the AI-assistant questions and update the sheet.

## Not yet

- **Paid ads:** not before trial-to-paid is known.
- **The phone app in the app stores:** its plan buttons open Stripe in a browser, which Apple does not allow in most countries. Sell on the web first.
- **Teams and schools:** a different product (many seats, one buyer). Worth a look only after individuals are paying.
