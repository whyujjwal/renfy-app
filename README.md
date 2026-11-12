# Renfy

A gym for thinking and learning: three short sets a day, a patient AI tutor, and reviews that bring things back just before you would forget them. This repo is the multi-learner (SaaS) version: one server, a web app, a phone app and an admin app.

| Part | Folder | Runs on |
|---|---|---|
| API server (the only part that talks to the database and to Claude) | `apps/api` | port 4000 |
| Web app (learners) and the public pages (landing, pricing, profiles) | `apps/web` | port 3000 |
| Admin app (analytics and operations, admins only) | `apps/admin` | port 3001 |
| Phone app (iOS and Android, also runs in a browser) | `apps/mobile` | Expo |
| Shared learning rules, the API contract and the typed client | `packages/core`, `packages/client` | |
| Database schema and migrations | `packages/db` | |
| Design tokens, pictures, fonts / the eleven ready-made tracks | `packages/tokens`, `packages/content` | |

Design: `docs/superpowers/specs/2026-11-12-renfy-saas-design.md`. Build plan: `docs/superpowers/plans/2026-11-12-renfy-saas.md`.

## Run it on your Mac

Needs Node 22 or newer and pnpm 10.

```bash
pnpm install
```

Start each part in its own terminal:

```bash
pnpm --filter @renfy/api dev
```

```bash
pnpm --filter @renfy/web dev
```

```bash
pnpm --filter @renfy/admin dev
```

```bash
cd apps/mobile && npx expo start
```

Then open http://localhost:3000 to sign up as a learner, and http://localhost:3001 for the admin app. To make yourself an admin, put your email in `ADMIN_EMAILS` (in `apps/api/.env`, copied from `apps/api/.env.example`) before you sign up.

With no settings at all, the API keeps its data in an embedded Postgres in `apps/api/.data/pglite`, prints emails (like password reset links) to its log, and runs a sample tutor that walks through a lesson without calling Claude. Add `ANTHROPIC_API_KEY` for the real tutor.

## Settings that matter for production

All in `apps/api/.env.example`, with comments. The ones you must set:

- `DATABASE_URL`: a real Postgres. Migrations run on start.
- `BETTER_AUTH_SECRET`: long and random. `BETTER_AUTH_URL`, `WEB_ORIGIN`, `ADMIN_ORIGIN`: your real addresses.
- `ANTHROPIC_API_KEY`: the tutor. Models default to `claude-sonnet-5-5` (teaching) and `claude-haiku-5-5` (helper jobs).
- `ENCRYPTION_KEY`: encrypts the keys of learners on the Own key plan (`openssl rand -base64 32`).
- `ADMIN_EMAILS`: who becomes an admin at sign-up.

Optional: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRICES` switch payments on (until then plan buttons start the free trial and admins set plans by hand); `RESEND_API_KEY` sends real emails; `GOOGLE_CLIENT_ID`/`SECRET` add Google sign-in; `SIGNUPS=invite` turns on "request an invite".

The web and admin apps need `API_URL` (where the API is) at build and run time. The phone app needs `EXPO_PUBLIC_API_URL`.

## Checks

```bash
pnpm test
```

```bash
pnpm typecheck
```

## Licence

AGPL-3.0. If you run a changed copy for other people, publish your source and set `SOURCE_URL` so the public pages link to it.
