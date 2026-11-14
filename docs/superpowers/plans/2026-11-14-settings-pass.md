# Settings Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A calmer Settings frame (no glass banner, grouped section list, a phone row that scrolls), the real public page address, and Profile settings in four clear groups.

**Architecture:** All in `apps/web`. The server page reads the site address and passes it down; section grouping is data in `components/settings/helpers.ts`; the frame is `settings-page.tsx`; Profile settings keeps its behaviour and only gains group headings and a new order.

**Tech Stack:** Next.js app router, React, Tailwind 4, vitest with testing-library.

**Spec:** `docs/superpowers/specs/2026-11-14-settings-pass-design.md`

## Global Constraints

- Work in `~/Developer/renfy/wt/profile`; do not commit (the owner has not asked), stash or switch branches.
- Only Settings changes: other pages keep their `Stage` banner.
- Reuse tokens and `components/ui` parts; no coloured edge bars; plain words, no em dashes.
- Every existing test keeps passing or is replaced by one stating the new behaviour.

## Review Focus

1. Pricing off: the "Your records" group holds only Your data, and no empty group heading is drawn. Pin in task 1.
2. A handle not yet chosen: the address preview reads `<site>/u/your-name`. Pin in task 1.
3. Phone width: the section row never makes the page scroll sideways; the current section is visible. Pin by eye in task 5 (a scroll offset cannot be asserted in jsdom).
4. A learner whose page is private sees no "View your page" link. Pin in task 4.
5. `SITE_URL` unset: the address falls back to the local address the rest of the app uses (`siteUrl()`), never `renfy.app`. Pin in task 1.

---

### Task 1: Groups and the address (`components/settings/helpers.ts`)

**Produces:** `SECTION_GROUPS: readonly { label: string; ids: readonly SectionId[] }[]` (You; The app; The tutor and AI; Your records), `groupedSections(pricing: boolean): { label: string; sections: { id: SectionId; label: string }[] }[]` (empty groups left out), `profileAddress(handle: string, site: string): string` returning the host and path without the scheme, `"<host>/u/<handle or your-name>"`.

- [ ] Tests (in `test/w5-profile-settings.test.tsx` and `test/free-mode-settings.test.tsx`): `profileAddress("", "https://renfy.org")` is `"renfy.org/u/your-name"`; `profileAddress("@Asha", "https://renfy.org")` is `"renfy.org/u/asha"`; `profileAddress("x", "http://localhost:3090")` is `"localhost:3090/u/x"`; `groupedSections(true)` labels are the four in order and list every id in `SECTIONS` exactly once; `groupedSections(false)` has no billing and its last group is `["data"]`.
- [ ] Implement; run `pnpm exec vitest run test/w5-profile-settings.test.tsx test/free-mode-settings.test.tsx`.

### Task 2: The frame (`settings-page.tsx`, `app/(app)/settings/[[...section]]/page.tsx`)

**Consumes:** task 1. **Produces:** `SettingsPage({ section, pricing, site })`; `ProfileSection({ site })`.

- Header: an `h1` with the section's label and the intro line under it in muted type; no `Stage`. `PageTitle` stays as it is.
- Nav, wide: each group's label in small muted type above its links; links as now.
- Nav, phone: one row, `overflow-x-auto`, no wrap, no borders on the links, the current one scrolled into view on load (`scrollIntoView({ inline: "nearest", block: "nearest" })` in an effect; client component already).
- The server page passes `site={siteUrl()}`.
- [ ] Test (new `test/settings-frame.test.tsx`): rendering `SettingsPage` for "keyboard" draws an `h1` "Keyboard", no `.rf-glass`, the four group labels, `aria-current="page"` on Keyboard only.
- [ ] Implement; run that test and `test/connect.test.tsx test/workspace-settings.test.tsx test/free-mode-settings.test.tsx`.

### Task 3: "My computer" (`components/connect/my-computer-section.tsx`)

- Takes `site: string`; the commands use `window.location.origin` in the browser as now, else `site` (no `renfy.app`).
- [ ] Update its test if one renders it on the server; run `test/connect.test.tsx`.

### Task 4: Profile settings in four groups (`components/settings/profile-section.tsx`)

- Order and headings: "Your page" (display name, address with the real preview, bio, links, Save, public switch); "Look" (Your picture, Your header); "What it shows" (blocks, tracks, argument); "The tutor's note". Group headings are small muted labels above their panels, like the nav's, not new panels.
- A "View your page" link at the top while `page.url` is set.
- [ ] Tests (in `w5-profile-settings.test.tsx`): the group labels appear in that order; "View your page" links to `page.url` when live and is absent when `url` is null; the address preview shows `localhost:3040/u/maya` for the fixture's site.
- [ ] Implement; run the web suite.

### Task 5: Check

- [ ] `pnpm exec tsc -p tsconfig.json --noEmit` and the whole web suite.
- [ ] In the browser: every section at desktop and 375px, light and dark; the phone row scrolls and shows the current section; no sideways page scroll.
