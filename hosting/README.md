# Putting Renfy on a server for other people

This guide gets Renfy running at an address like `https://learn.renfy.org`, so people you invite can sign in and learn. Everyone gets their own private Renfy: their chats, courses, keys and settings are never shared.

You do not need this to use Renfy on your own Mac. This is only for sharing it.

## What you need

- A small server (a "VPS") with at least 4 GB of memory, running Linux. Each person who is using Renfy at the moment takes roughly 150 to 300 MB, and a sleeping Renfy takes none.
- Docker on that server. The server company's "Docker" image, or the steps at docs.docker.com/engine/install, both work.
- A domain name you control, with a name such as `learn.renfy.org` you can point at the server.

## Step 1: Point your domain at the server

In the place where you manage your domain, add an **A record**:

- Name: `learn` (for `learn.renfy.org`)
- Value: your server's IP address (the server company shows it)

Wait a few minutes. Ports 80 and 443 must be open on the server (many companies call this the "firewall").

## Step 2: Get the files onto the server

Connect to the server and download your copy of Renfy:

```
git clone https://github.com/your-name/your-fork.git renfy
cd renfy/hosting
```

## Step 3: Fill in your settings

```
cp .env.example .env
nano .env
```

Change these lines, then press Ctrl+O, Enter, Ctrl+X to save:

- `RENFY_DOMAIN`: your address, for example `learn.renfy.org`.
- `RENFY_OWNER_EMAIL`: the email you will sign up with.
- `RENFY_SOURCE_URL`: where your copy of the code is published (see "The licence" below).

## Step 4: Start it

```
docker compose up -d
```

The first start builds Renfy and can take 10 to 15 minutes. After that it starts in seconds, and it starts again by itself if the server restarts.

## Step 5: Create your account

Renfy asks for a one-time setup code before it lets anyone create the owner account, so a stranger who finds your server cannot take it over.

1. Find the code. Run `docker compose logs renfy` and look for the line that starts with `Renfy setup code`. The code looks like `K7QD-4MXA-92HV`. (If you set `RENFY_SETUP_CODE` in `.env`, use that instead. It is not printed.)
2. Open `https://learn.renfy.org/auth/join` in your browser.
3. Enter the setup code, then sign up with the email you put in `RENFY_OWNER_EMAIL`. That account is the owner.

You do this once. After the owner exists, the code stops working and is never printed again. If you restart before signing up, a new code is made (unless you set `RENFY_SETUP_CODE`), so check the log again.

## Step 6: Invite people

In Renfy, open **Settings**, then **People**. Choose **Create invite**, copy the link and send it to the person yourself (Renfy does not send email). The link works once and expires after 14 days.

### Requests for an invite

When `RENFY_SIGNUPS=invite` (the default), the landing page and the join page have a small "Request an invite" form: an email and an optional line about what the person wants to learn (up to 280 characters). Everyone who posts it sees the same calm "your request is in" page, whether or not they already have an account, so nobody can use it to find out who is a member. Renfy sends no email, to you or to them.

In **Settings**, **People**, a **Requests to join** group appears (with a count) while any are waiting, newest first. **Make invite** makes the normal one-use link for that email, shows it to copy, and removes the request. Send the link to them yourself. **Dismiss** removes the request.

Limits, so a script cannot fill your disk: one open request per email, five posts per visitor address per hour, at most 500 open requests (more are quietly not stored), and a hidden field that catches simple bots. With `RENFY_SIGNUPS=open` or `closed` the form is not shown. Requests live in `invite-requests.json` beside `accounts.json` in `RENFY_DATA`; if that file is ever damaged, a copy is kept as `invite-requests.json.broken` and the list starts empty. Joining and password-reset attempts are also limited per visitor address (20 per 15 minutes each), so keep `RENFY_TRUST_PROXY=1` behind Caddy.

If someone forgets their password, open **People**, choose **Reset password** next to their name, and send them the link. It works once and expires after 24 hours.

You can turn a person's account off or remove it from the same page. Removing someone deletes their data.

## Step 7: AI keys

Each person adds their own AI key in **Settings**, then **AI**. That keeps costs with the person using it.

If you want to cover everyone, you can share one of your keys:

1. In `.env`, set `RENFY_SHARED_KEYS` to the key's name, for example `RENFY_SHARED_KEYS=OPENAI_API_KEY`, and add the key on the next line (`OPENAI_API_KEY=...`).
2. Run `docker compose up -d` again.

**Only share a key that has a spend limit.** Set the limit in your AI provider's billing page first, as a safety net. Renfy also limits each person (next section).

### Public profile addresses

Each person can claim an address (their `@name`) in **Settings**, then **Profile**: 3 to 30 letters, numbers or hyphens, unique, and never one of Renfy's own page names. In **People** you can switch any person's public profile off (and back on) with **Switch off** and **Allow**. Their address is kept while it is off.

### Public profiles

When a person turns their profile public (Settings, then Profile), their page is served at `/@name` to anyone, with no sign-in. The gateway reads one small file from that person's own folder (`profile/public.json`, at most 200 KB) and draws plain HTML itself: no scripts, no cookies, no outside requests. What is on the page is only what the person chose to share.

- Behind a proxy, keep `RENFY_TRUST_PROXY=1`. Without it every visitor looks like the same address and they all share one request allowance on public profile pages.
- Pages say `noindex`, so search engines are asked to leave them out. They can be cached for 5 minutes.
- Unknown names, switched-off or blocked people, turned-off accounts and broken files all show the same "No profile here" page.
- You can switch any person's public profile off in **People** (**Switch off**), and back on with **Allow**.
- Each address may ask for 60 profile pages a minute; more gets a plain "Too many requests" page.

### Plans, monthly budgets and the model lock

When you share an AI key, each person has a plan and a monthly AI budget. You set the plan by hand in **Settings**, then **People**: pick it from the list beside the person's name. You will see how many dollars they have used of their budget.

| Plan | AI budget |
|---|---|
| Free trial | $3 over the first 7 days. It does not refill. |
| Steady | $10 a month |
| Daily | $20 a month |
| Own key | None. The person adds their own AI key and pays for it. |
| Unlimited | None. Meant for you. |

- **When it refills.** On the person's own monthly date: a month after their plan started, then the same day every month. If the month is shorter, it refills on the last day. Moving someone between Steady and Daily keeps their date, and what they already used this month counts. Any other change (for example from the trial to Steady) starts a fresh period that day.
- **Existing members become trial members.** The first time you start the gateway after this update, everyone who joined before it becomes a trial member starting that day. You become Unlimited. Move people to their plan in People straight away. New people start on `RENFY_DEFAULT_PLAN`.
- **When it runs out.** A lesson already in progress (any chat with activity in the last 30 minutes) may finish. New lessons, new tracks and new background work do not start. Reading lessons and seeing progress still work. The person sees a plain notice with the date their tutoring comes back, links to their notebook, progress and tracks (which keep working), and who to ask. As a hard stop, once a person is `RENFY_FINISH_ALLOWANCE_USD` over their budget, every call stops, even mid-lesson, and they see the same notice. So the most one person can use is their budget plus that allowance.
- **What learners see.** A meter on Today: "Tutoring this month", a bar and a percentage. They never see dollars. You see dollars in People.
- **The model lock.** Anyone using your shared key can only use the two models you choose: the first teaches (and reads photos of work), the second does background jobs. This is enforced on the server, not only in the picker. If a model is not in Pi's price list, Renfy refuses to use it on the shared key rather than run it uncounted.
- **Own key.** For someone on Own key, Renfy leaves your shared AI keys out of their process, so they use their own key and the lock and budget do not apply. Shared search keys (`TAVILY_API_KEY`, `BRAVE_API_KEY`, `EXA_API_KEY`, `FIRECRAWL_API_KEY`, `OLLAMA_API_KEY`) are kept for them: they are listed by name in `hosting/spawner.ts`. If you share some other key that is not an AI-provider key, it is also left out for Own key people.
- **Search-key spend is not budgeted.** The budget counts AI model use only. What Tavily, Brave, Exa or Firecrawl charge for searches is not counted or limited.
- **Plan changes take effect straight away** for a running person, without restarting them. Moving someone to or from Own key restarts their Renfy when it is next idle (within a minute or so), because their keys change.
- **Where the records are.** Each person's spend is a file called `usage.jsonl` in their folder under `/data/users/`, outside the folder they can delete from. Back it up with everything else.

Settings (put them in `.env`; all are optional):

| Name | Default | What it does |
|---|---|---|
| `RENFY_ALLOWED_MODELS` | `anthropic:claude-sonnet-5-5,anthropic:claude-haiku-5-5` | The two models, `provider:id`, tutor first then helper. |
| `RENFY_PLAN_BUDGETS` | `trial=3,steady=10,daily=20` | Dollars of AI per period. |
| `RENFY_TRIAL_DAYS` | `7` | Length of the free trial. |
| `RENFY_DEFAULT_PLAN` | `trial` | The plan new people start on. |
| `RENFY_FINISH_ALLOWANCE_USD` | `1` | How far over budget a lesson in progress may go before everything stops. |
| `RENFY_SESSION_GRACE_MINUTES` | `30` | How recent a chat's last activity must be to count as in progress. |
| `RENFY_UNPRICED_CALL_USD` | `0.1` | The charge for a call whose cost cannot be worked out. |

Make sure each of those models has a key in `RENFY_SHARED_KEYS`. Without the entitlement setup described here (for example the desktop app, or a hosted process not started by this gateway), budgets and the lock are off.

## Backups

Everything lives in one place: the `/data` volume (accounts, every person's chats, courses and keys). Back it up regularly, for example:

```
docker compose stop renfy
docker run --rm -v hosting_renfy-data:/data -v "$PWD":/backup alpine tar czf /backup/renfy-data.tar.gz -C /data .
docker compose start renfy
```

Copy `renfy-data.tar.gz` somewhere off the server. The volume name starts with the folder name; run `docker volume ls` if yours differs. Treat the backup as private: it holds people's keys.

## Updating

```
git pull
docker compose up -d --build
```

## The landing page

Anyone who opens your address without signing in sees a public landing page: what Renfy is, with pictures, and buttons to sign in or join with an invite. Signed-in people go straight to their own Renfy as before. Until the owner account exists, the address sends you to first-time setup instead.

- **Try one set:** the main button on the landing page scrolls to a short sample a visitor can click through without signing up: one idea to learn, one question with a reply for each answer, a takeaway to recall, and a finish. The words are written in advance (no AI runs and nothing is saved), and the page says so. It works without any script.
- **Source link:** set `RENFY_SOURCE_URL` (an `http://` or `https://` address) and the footer shows a "Source code" link. Leave it empty and the link is left out. Anything that is not a web address is ignored.
- **Pictures and fonts** live in `hosting/site/`: the gym pictures, the app screenshots `app-<page>-light.webp` and `app-<page>-dark.webp` (taken with sample data, and labelled so on the page), and the fonts with their licence in `OFL.txt`. The gateway serves exactly the files it has listed, at `/site/<name>`. Nothing is loaded from another website. To change a picture, replace the file with one of the same name.
- The landing page can be found by search engines. People's public profile pages cannot.

### The pricing page

Set `RENFY_PRICING=on` to show a public pricing page at `/pricing`, a short price section on the landing page, and a "Pricing" link in the top bar and footer. It is `off` by default: then none of these appear and `/pricing` is an ordinary unknown address. Any other value stops the gateway with a message.

- The prices are in one place, `hosting/pricing.ts`: a 7-day free trial, Steady ($19 a month or $180 a year), Daily ($39 a month or $360 a year) and Own key ($7 a month or $60 a year). Session counts are estimates and always say "about". Change them there, and check that the plans in **Plans, monthly budgets and the model lock** still match.
- **Renfy takes no payments yet.** Every plan button leads to the same place as the landing page's main button: the request-an-invite form, joining, or sign-in, depending on `RENFY_SIGNUPS`. The page never says a card will be charged. You still move people to a plan by hand in **People**.
- Switch it on only when the prices on the page are the ones you will really charge.

## The licence (please read before you launch)

Renfy uses the AGPL-3.0 licence. If you run a changed copy for other people, you must offer those people the source code of your copy. In practice:

1. Publish your fork, for example on GitHub.
2. Put its address in `RENFY_SOURCE_URL`. Renfy shows it to everyone as a **Source code** link.

## If something goes wrong

- The page does not load: check that the domain points at the server, and run `docker compose logs caddy`.
- Renfy does not start: run `docker compose logs renfy`. A message about `RENFY_OWNER_EMAIL` means that line in `.env` is empty.
- One person's Renfy will not wake: their log is in `/data/users/<their id>/logs/server.log` inside the volume.
