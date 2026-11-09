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

If someone forgets their password, open **People**, choose **Reset password** next to their name, and send them the link. It works once and expires after 24 hours.

You can turn a person's account off or remove it from the same page. Removing someone deletes their data.

## Step 7: AI keys

Each person adds their own AI key in **Settings**, then **AI**. That keeps costs with the person using it.

If you want to cover everyone, you can share one of your keys:

1. In `.env`, set `RENFY_SHARED_KEYS` to the key's name, for example `RENFY_SHARED_KEYS=OPENAI_API_KEY`, and add the key on the next line (`OPENAI_API_KEY=...`).
2. Run `docker compose up -d` again.

**Only share a key that has a spend limit.** Set the limit in your AI provider's billing page first. Renfy does not cap how much each person uses.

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

## The licence (please read before you launch)

Renfy is built on LearnHarness, which uses the AGPL-3.0 licence. If you run a changed copy for other people, you must offer those people the source code of your copy. In practice:

1. Publish your fork, for example on GitHub.
2. Put its address in `RENFY_SOURCE_URL`. Renfy shows it to everyone as a **Source code** link.

## If something goes wrong

- The page does not load: check that the domain points at the server, and run `docker compose logs caddy`.
- Renfy does not start: run `docker compose logs renfy`. A message about `RENFY_OWNER_EMAIL` means that line in `.env` is empty.
- One person's Renfy will not wake: their log is in `/data/users/<their id>/logs/server.log` inside the volume.
