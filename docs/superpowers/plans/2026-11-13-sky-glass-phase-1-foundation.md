# Sky glass redesign, phase 1: foundation. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole product its new colours, type, flat buttons and parts, and build the three new pieces every later screen uses (rep ticks, ribbed glass, flat art), without changing any screen's layout yet.

**Architecture:** Colours stay in `@renfy/tokens` (CSS for the web apps, TS for the phone), with new token names added and none renamed. Pictures move into a new package, `@renfy/art`, that describes each picture as plain data (a "scene" of rects, circles, paths and groups) so the web draws it as SVG now and the phone draws it with `react-native-svg` in phase 4. Glass is a server-rendered component made of plain elements and CSS gradients.

**Tech Stack:** pnpm workspace (pnpm 10.30.0, Node 22+), Next.js app router with Tailwind v4 (CSS-first `@theme inline`), Vitest + Testing Library in `apps/web` and `apps/admin`, `tsx --test` (node:test) in `packages/*` and `apps/mobile`.

**Spec:** `docs/superpowers/specs/2026-11-13-sky-glass-redesign-design.md`. The approved mockup is `docs/superpowers/specs/assets/2026-11-13-sky-glass-mockup.html`; open it in a browser beside the spec. Read both before starting a task.

**This is phase 1 of 4.** Phases 2 (public site), 3 (signed-in app) and 4 (finish, admin, phone) each get their own plan once the phase before has landed, because they consume what this one produces.

## Global Constraints

- Work only in `~/Developer/renfy/wt/redesign` on branch `redesign/sky-glass`. Commit after each task. Never push, never merge, never touch other branches or worktrees.
- Commit messages end with the trailer line `Co-Authored-By: <your model name> <noreply@anthropic.com>`.
- Token names that exist today are never renamed or removed in this phase (learner themes and the phone read them). New names are added.
- The owner's three colours are exact: Sky Blue `#0593C6`, White `#FCFFFF`, Hot Pink `#D83995`.
- Hex values are written lowercase in `tokens.css` and `index.ts`, as today.
- Text contrast at least 4.5:1, text 24px and larger at least 3:1, control edges at least 3:1.
- Pink (`now`, `nowDeep`, `nowSoft`) is never used for buttons, links, focus rings, borders, headings or errors.
- No side accent bars anywhere (no coloured left or right edge marking a row).
- No image files for art. No client-side script for glass.
- Respect `prefers-reduced-motion` (nothing new animates) and `prefers-contrast: more` (glass drops to flat `primary`).
- Every suite that passed at the start still passes at the end of each task: `pnpm --filter @renfy/web test`, `pnpm --filter @renfy/admin test`, `pnpm --filter @renfy/core test`, `pnpm --filter @renfy/mobile test`, `pnpm --filter @renfy/content test`, plus `pnpm typecheck`.

## Review Focus

1. **A learner on their own dark theme with a light accent** (for example Catppuccin Mocha) sees a primary button whose text is readable. Tested in Task 3.
2. **Dark mode reached three ways** (`.dark` class, system dark with no class, `.light` overriding system dark) gives identical colours, and the TS copy matches the CSS. Tested in Task 1 by parsing `tokens.css`.
3. **A track no one designed a cover for** (a learner's own track, a community track, an id like `my-track-x9`) gets a cover that is always the same for that id and has exactly one pink element. Tested in Task 7.
4. **Every one of the 19 equipment kinds callers pass today** (including `molecule`, `book-closed-sun`, `kettlebell-ghost`) still draws something. Tested in Task 8.
5. **High-contrast and reduced-motion settings**: glass ribs disappear under `prefers-contrast: more`, and nothing new moves. Tested in Task 6 by checking the stylesheet text.

---

### Task 0: Workspace ready and baseline recorded

**Files:** none changed.

- [ ] **Step 1: Install dependencies**

Run: `cd ~/Developer/renfy/wt/redesign && pnpm install --frozen-lockfile`
Expected: completes without errors.

- [ ] **Step 2: Run every suite and the typecheck, and record the results**

Run: `pnpm --filter @renfy/web test && pnpm --filter @renfy/admin test && pnpm --filter @renfy/core test && pnpm --filter @renfy/mobile test && pnpm --filter @renfy/content test && pnpm typecheck`
Expected: all pass. Write the pass counts into the task report. If anything fails before any change, stop and report it; do not fix unrelated failures.

---

### Task 1: New colour tokens, kept in step across CSS and TS

**Files:**
- Modify: `packages/tokens/src/tokens.css`
- Modify: `packages/tokens/src/index.ts`
- Create: `packages/tokens/src/contrast.ts`
- Create: `packages/tokens/test/tokens.test.ts`
- Modify: `packages/tokens/package.json` (add `"test": "tsx --test test/*.test.ts"` and devDependencies `tsx` `4.23.15`, `@types/node` `26.6.6`, matching `packages/core`)
- Modify: `apps/mobile/test/palette.test.ts`

**Interfaces:**
- Produces: `ColorTokens` gains `primaryForeground`, `brand`, `now`, `nowDeep`, `nowSoft` (all `string`). CSS names: `--rf-primary-foreground`, `--rf-brand`, `--rf-now`, `--rf-now-deep`, `--rf-now-soft`.
- Produces: `contrast(a: string, b: string): number` (WCAG 2 ratio for two `#rrggbb` colours) exported from `@renfy/tokens`.

Values (light / dark). Every other existing token keeps its name and takes the value shown; tokens not listed (`success`, `warning`, track colours) keep today's values.

| Token | Light | Dark |
|---|---|---|
| shell | `#f2f9fc` | `#041722` |
| background | `#fcffff` | `#062433` |
| card | `#fcffff` | `#0a2d3f` |
| foreground | `#062c40` | `#eaf6fb` |
| mutedForeground | `#547080` | `#8fb3c4` |
| border | `#dbe9f0` | `#134258` |
| secondary | `#f2f9fc` | `#0a2d3f` |
| accent | `#e6f3f9` | `#0f3950` |
| primary | `#0477a2` | `#2aaee0` |
| primaryEdge | `#036a91` | `#55c2ea` |
| primaryForeground (new) | `#ffffff` | `#041722` |
| brand (new) | `#0593c6` | `#2aaee0` |
| brandSoft | `#d9f0f9` | `rgb(5 147 198 / 0.18)` |
| now (new) | `#d83995` | `#f26bb5` |
| nowDeep (new) | `#b32478` | `#f79ccb` |
| nowSoft (new) | `#fce6f2` | `rgb(216 57 149 / 0.2)` |
| destructive | `#c42b2b` | `#f2707a` |
| input | `#7c97a6` | `#5a8299` |
| stageLine | `#dbe9f0` | `#134258` |
| stage (temporary until phase 3) | `linear-gradient(180deg, #e6f3f9 0%, #fcffff 100%)` | `linear-gradient(180deg, #0a2d3f 0%, #062433 100%)` |

In `index.ts`, `stage` keeps its `{ from, mid, to, css }` shape for the phone: light `from #e6f3f9, mid #f2f9fc, to #fcffff`, dark `from #0a2d3f, mid #08293a, to #062433`, with `css` equal to the CSS value above.

- [ ] **Step 1: Write the failing tests** in `packages/tokens/test/tokens.test.ts`

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { colors, contrast } from "../src/index.ts";

const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
// Returns the custom properties declared in the first block that starts with `selector`.
function block(selector: string): Record<string, string> { /* implement: find selector, read to matching "}", parse "--rf-x: v;" lines */ }

test("light CSS matches the TS light colours", () => { /* for each key of colors.light except stage: block(":root")[`--rf-${kebab(k)}`] === colors.light[k]; stage compares .css */ });
test("the .dark block, the system-dark block and the TS dark colours are identical", () => { /* block(".dark") deep-equals block(":root:not(.light)") and matches colors.dark */ });
test("the owner's exact colours are the brand, the page and the accent", () => {
	assert.equal(colors.light.brand, "#0593c6");
	assert.equal(colors.light.background, "#fcffff");
	assert.equal(colors.light.now, "#d83995");
});
for (const mode of ["light", "dark"] as const) {
	const c = colors[mode];
	test(`${mode}: text colours read on every surface`, () => {
		for (const fg of ["foreground", "mutedForeground", "primary", "nowDeep", "destructive", "success", "warning"] as const)
			for (const bg of ["background", "card", "shell"] as const)
				assert.ok(contrast(c[fg], c[bg]) >= 4.5, `${fg} on ${bg}: ${contrast(c[fg], c[bg]).toFixed(2)}`);
	});
	test(`${mode}: text on a button reads, also when hovered`, () => {
		assert.ok(contrast(c.primaryForeground, c.primary) >= 4.5);
		assert.ok(contrast(c.primaryForeground, c.primaryEdge) >= 4.5);
	});
	test(`${mode}: control edges can be seen`, () => {
		assert.ok(contrast(c.input, c.background) >= 3);
		assert.ok(contrast(c.input, c.card) >= 3);
	});
}
test("contrast is the WCAG ratio", () => {
	assert.equal(contrast("#000000", "#ffffff").toFixed(2), "21.00");
	assert.equal(contrast("#ffffff", "#0593c6").toFixed(2), "3.48");
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm install && pnpm --filter @renfy/tokens test`
Expected: FAIL (`contrast` not exported; values differ).

- [ ] **Step 3: Implement**: add `contrast` in `src/contrast.ts` and re-export it from `src/index.ts`; set every value in the table in all three CSS blocks and in `index.ts`; add the five new tokens to `ColorTokens`. Change the header comment of `index.ts` to say the test checks the copies match.

- [ ] **Step 4: Update the phone's palette test** in `apps/mobile/test/palette.test.ts`, the "palettes carry the Renfy blue" test, to `#0477a2` / `#fcffff` (light) and `#2aaee0` / `#062433` (dark).

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm --filter @renfy/tokens test && pnpm --filter @renfy/mobile test`
Expected: PASS.

- [ ] **Step 6: Commit** `packages/tokens`, `apps/mobile/test/palette.test.ts`, `pnpm-lock.yaml` with message "Give Renfy its sky blue, white and pink tokens".

---

### Task 2: Tailwind theme, one typeface and the base rules

**Files:**
- Modify: `apps/web/app/globals.css` (the `@theme inline` block and `@layer base`, `.rf-prose` headings)
- Modify: `apps/web/app/fonts.ts`
- Modify: `apps/web/app/layout.tsx` (viewport `themeColor`)
- Modify: `apps/web/components/shell/logo.tsx`
- Modify: `apps/admin/app/globals.css`, `apps/admin/app/layout.tsx`

**Interfaces:**
- Consumes: the CSS names from Task 1.
- Produces: Tailwind colours `brand`, `primary-foreground`, `now`, `now-deep`, `now-soft` (so `bg-brand`, `text-primary-foreground`, `bg-now-soft`, `text-now-deep` exist in web and admin).

- [ ] **Step 1: Map the new tokens** in both `@theme inline` blocks: `--color-brand: var(--rf-brand)`, `--color-primary-foreground: var(--rf-primary-foreground)`, `--color-now: var(--rf-now)`, `--color-now-deep: var(--rf-now-deep)`, `--color-now-soft: var(--rf-now-soft)`. Set `--radius-3xl: 22px`.

- [ ] **Step 2: One typeface.** In `apps/web/app/fonts.ts` the `display` font loads `instrument.woff2` (weight `400 700`) and keeps the variable name `--nf-display`, so the 25 `font-display` uses need no change. Same in `apps/admin/app/layout.tsx` for `--font-display`. Do not delete `bricolage.woff2` (phase 4 removes it).

- [ ] **Step 3: Base rules.** `h1, h2, h3`: `font-weight: 500; letter-spacing: -0.025em`. `.rf-prose h1–h4`: font family `--nf-ui`, weight 600. Body background stays `var(--rf-shell)`.

- [ ] **Step 4: Browser colour and logo.** `themeColor`: light `#fcffff`, dark `#062433`. `Logo` default `color` becomes `"var(--rf-brand)"`. `Wordmark` text: `font-semibold tracking-[-0.02em]`.

- [ ] **Step 5: Run the suites**

Run: `pnpm --filter @renfy/web test && pnpm --filter @renfy/admin test && pnpm typecheck`
Expected: PASS (no test pins these values).

- [ ] **Step 6: Commit** with message "Set Renfy in Instrument Sans and map the new colours".

---

### Task 3: Learner themes keep readable buttons; headings default to 500

**Files:**
- Modify: `packages/core/src/appearance.ts`
- Modify: `packages/core/test/workspace-appearance.test.ts`

**Interfaces:**
- Produces: `readableOn(background: string): "#ffffff" | "#041722"` exported from `packages/core/src/appearance.ts`: whichever of the two has the higher contrast against `background` (reuse `contrast` from `@renfy/tokens`; `packages/core` does not depend on it yet, so add `"@renfy/tokens": "workspace:*"` to its dependencies and run `pnpm install`).
- Produces: `DEFAULT_APPEARANCE.headingWeight === 500`.
- Produces: with a custom theme, `appearanceCss` also sets `--rf-primary-foreground` (= `readableOn(accent)`), `--rf-brand` (= accent), `--rf-now` (= `#d83995` when `contrast("#d83995", background) >= 3`, else accent), `--rf-now-deep` (same rule, with `#b32478` and 4.5), `--rf-now-soft` (= `color-mix(in srgb, <now> 16%, transparent)`), and the rule `.rf-rib{display:none}.rf-glass{background:var(--rf-primary)}` so glass goes flat in a learner's theme.

- [ ] **Step 1: Write the failing tests** (add to the existing file, update the two that pin 700)

```ts
test("headings default to 500 and only other weights write a rule", () => {
	assert.equal(DEFAULT_APPEARANCE.headingWeight, 500);
	assert.equal(cleanAppearance({ headingWeight: 650 }).headingWeight, 500);
	assert.ok(!appearanceCss(DEFAULT_APPEARANCE).includes("font-weight"));
	assert.ok(appearanceCss({ ...DEFAULT_APPEARANCE, headingWeight: 700 }).includes("font-weight:700"));
});
test("text on a themed button is whichever of white or navy reads better", () => {
	assert.equal(readableOn("#1e66f5"), "#ffffff");
	assert.equal(readableOn("#cba6f7"), "#041722");
});
test("a learner's theme drives the brand and the button text, and turns the glass flat", () => {
	const css = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: /* Catppuccin Mocha from theme-presets */ });
	assert.match(css, /--rf-primary-foreground:#041722/);
	assert.match(css, /--rf-brand:#cba6f7/);
	assert.match(css, /\.rf-rib\{display:none\}/);
});
test("pink stays pink on a theme where it reads, and follows the accent where it does not", () => { /* one light preset keeps #d83995; a theme file whose background is #d0408f falls back to its accent */ });
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @renfy/core test`. Expected: FAIL.

- [ ] **Step 3: Implement** in `appearance.ts`: default and fallback weight 500; the heading rule is written when the weight is not 500; add `readableOn` and the new pairs and rule.

- [ ] **Step 4: Run to verify they pass.** Run: `pnpm --filter @renfy/core test && pnpm --filter @renfy/web test`. Expected: PASS.

- [ ] **Step 5: Commit** with message "Keep learner themes readable on the new buttons; headings default to 500".

---

### Task 4: Flat buttons and the base parts in the new look

**Files:**
- Modify: `apps/web/components/ui/button.tsx`, `chip.tsx`, `input.tsx`, `dialog.tsx`, `card.tsx`, `row.tsx`, `progress-bar.tsx`, `empty-state.tsx`
- Modify: every place that sets `text-white` on `bg-primary`: `components/log-dialog.tsx:48`, `components/chat/plan-list.tsx:27`, `components/settings/connections-section.tsx:68`, `components/welcome/welcome-panel.tsx:230`, `components/set-complete/set-complete.tsx`, `components/tracks/track-page.tsx`, `app/(public)/u/[handle]/page.tsx:56`
- Modify: `apps/admin/components/ui/index.tsx` (its button)
- Test: `apps/web/test/ui.test.tsx`

**Interfaces:**
- Produces: `ButtonVariant` and `ButtonSize` unchanged. `Chip`'s `tone` prop (`"neutral" | "brand" | "success" | "warning"`) gains `"now"`.

Values: Button default `bg-primary text-primary-foreground hover:bg-primary-edge` with no shadow and no press offset; destructive `bg-destructive text-white hover:brightness-95` with no shadow; secondary `border border-input bg-card`. Sizes: `sm` `rounded-[9px]`, `md` and `lg` `rounded-[10px]`, `xl` `rounded-xl`; heights unchanged. Chip `brand` tone: `bg-brand-soft text-primary`; `now` tone: `bg-now-soft text-now-deep font-semibold`. Input and Textarea: `rounded-[9px] border-input`. Dialog panel: `rounded-2xl` (`rounded-t-2xl` as a bottom sheet). Card: `rounded-2xl border border-border bg-card`, no shadow. ProgressBar default fill `var(--rf-brand)`, track `bg-border`, height unchanged. EmptyState: solid hairline `border-border` instead of dashed. Row (`rowClass`): `rounded-[10px]`; its icon tile `rounded-[9px] bg-brand-soft`.

- [ ] **Step 1: Write the failing tests** in `apps/web/test/ui.test.tsx`: replace the "keeps the lip" test.

```ts
it("is a plain flat button on the primary colour", () => {
	render(<Button>Save</Button>);
	const b = screen.getByRole("button", { name: "Save" });
	expect(b.getAttribute("type")).toBe("button");
	expect(b.className).toContain("text-primary-foreground");
	expect(b.className).not.toContain("shadow-[");
	expect(b.className).not.toContain("translate-y");
});
it("marks what is due now with the now chip", () => {
	render(<Chip tone="now">Now</Chip>);
	expect(screen.getByText("Now").className).toContain("bg-now-soft");
});
it("fills progress with the brand blue by default", () => { /* render <ProgressBar value={0.5} />; the inner fill div's style.background is "var(--rf-brand)" (its `color` prop default changes from var(--rf-primary)) */ });
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @renfy/web test -- ui`. Expected: FAIL.

- [ ] **Step 3: Implement** the values above, and swap `text-white` to `text-primary-foreground` wherever it sits on `bg-primary` (the files listed). Make the same change to the admin button.

- [ ] **Step 4: Run to verify they pass.** Run: `pnpm --filter @renfy/web test && pnpm --filter @renfy/admin test`. Expected: PASS.

- [ ] **Step 5: Commit** with message "Flatten the buttons and restyle the base parts".

---

### Task 5: Rep ticks

**Files:**
- Create: `apps/web/lib/ticks.ts`
- Create: `apps/web/components/ui/ticks.tsx` (export from `components/ui/index.ts`)
- Test: `apps/web/test/ticks.test.tsx`

**Interfaces:**
- Produces: `tickStates(total: number, done: number): boolean[]`: `total` rounded and clamped to 1..60, `done` rounded and clamped to 0..total; the first `done` entries are `true`.
- Produces: `<Ticks total={number} done={number} label={string} tone?: "page" | "glass" className?: string />`: a `span` with `role="img"` and `aria-label={label}`, holding one `<i>` per tick. Each tick is 3px wide, 14px tall, 3px apart, `rounded-[1px]`. Page: filled `bg-brand`, empty `bg-border`. Glass: filled `bg-white`, empty `bg-white/30`.

- [ ] **Step 1: Write the failing tests**

```ts
it("fills from the left", () => expect(tickStates(5, 2)).toEqual([true, true, false, false, false]));
it("never shows more done than total, or fewer than none", () => {
	expect(tickStates(3, 9)).toEqual([true, true, true]);
	expect(tickStates(3, -1)).toEqual([false, false, false]);
});
it("keeps the count sane", () => { expect(tickStates(0, 0)).toHaveLength(1); expect(tickStates(500, 1)).toHaveLength(60); });
it("is one picture with a spoken label", () => {
	render(<Ticks total={10} done={7} label="7 of 10 sections" />);
	const el = screen.getByRole("img", { name: "7 of 10 sections" });
	expect(el.querySelectorAll("i")).toHaveLength(10);
	expect(el.querySelectorAll("i.bg-brand")).toHaveLength(7);
});
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @renfy/web test -- ticks`. Expected: FAIL.
- [ ] **Step 3: Implement** `tickStates` and `Ticks`.
- [ ] **Step 4: Run to verify they pass.** Expected: PASS.
- [ ] **Step 5: Commit** with message "Add rep ticks".

---

### Task 6: Ribbed glass

**Files:**
- Create: `apps/web/lib/glass.ts`
- Create: `apps/web/components/ui/glass.tsx` (export `Glass` and `Frost` from `components/ui/index.ts`)
- Modify: `apps/web/app/globals.css` (glass styles and fields)
- Test: `apps/web/test/glass.test.tsx`

**Interfaces:**
- Produces: `ribStrips(n: number): Array<{ left: string; width: string; backgroundSize: string; backgroundPosition: string }>`: `n` is rounded and clamped to at least 4. With squeeze `m = 0.5`: `left = (i*100/n)%`, `width = calc(${100/n}% + 0.6px)`, `backgroundSize = ${n*m*100}% 100%`, `backgroundPosition = ${(((i+0.5)*m - 0.5)/(n*m - 1)*100).toFixed(3)}% 0`.
- Produces: `<Glass field: "hero" | "band" ribs?: { wide: number; phone: number } className? children />`. Defaults: hero `{ wide: 52, phone: 16 }`, band `{ wide: 44, phone: 14 }`. Renders `<div class="rf-glass" data-field={field}>`, then two `aria-hidden` rib layers (`<div class="rf-ribs" data-at="wide">` and `data-at="phone"`), each holding `<i class="rf-rib">` strips styled by `ribStrips`, then the children in a `relative` layer above.
- Produces: `<Frost className? children />`: a frosted panel (`rf-frost`).

CSS (in `globals.css`):
- `.rf-glass`: `position: relative; overflow: hidden; background: var(--rf-brand); color: #fff`.
- `.rf-rib`: `position: absolute; top: 0; bottom: 0; background-image: var(--rf-field); background-repeat: no-repeat`.
- `.rf-ribs::after`: the per-rib sheen, `linear-gradient(90deg, rgb(255 255 255 / .2) 0%, rgb(255 255 255 / 0) 42%, rgb(2 50 100 / .16) 100%)` sized to one rib, repeated across.
- `[data-field="hero"]` and `[data-field="band"]` set `--rf-field`: copy the `--scene` gradient lists from the mockup's `.lp-hero .flute` and `.app-stage .flute` rules; dark theme versions use the same lists with the base gradient darkened to `#0479b4 → #035a8a → #034a75`.
- `.rf-ribs[data-at="phone"]` shows below 640px and `[data-at="wide"]` above.
- `.rf-frost`: `background: rgb(3 46 77 / 0.5); border: 1px solid rgb(255 255 255 / 0.3); backdrop-filter: blur(22px) saturate(1.25); -webkit-backdrop-filter: same; border-radius: 22px; color: #fff`.
- `@media (prefers-contrast: more) { .rf-rib { display: none } .rf-glass { background: var(--rf-primary) } }`.

- [ ] **Step 1: Write the failing tests**

```ts
it("cuts four strips the same way the mockup does", () => {
	const s = ribStrips(4);
	expect(s.map((x) => x.left)).toEqual(["0%", "25%", "50%", "75%"]);
	expect(s[0]!.backgroundSize).toBe("200% 100%");
	expect(s[0]!.backgroundPosition).toBe("-25.000% 0");
	expect(s[3]!.backgroundPosition).toBe("125.000% 0");
});
it("never cuts fewer than four strips", () => expect(ribStrips(2)).toHaveLength(4));
it("draws a wide and a phone set of ribs, hidden from screen readers, under its content", () => {
	render(<Glass field="hero"><h1>Three sets a day.</h1></Glass>);
	expect(document.querySelectorAll('.rf-ribs[data-at="wide"] .rf-rib')).toHaveLength(52);
	expect(document.querySelectorAll('.rf-ribs[data-at="phone"] .rf-rib')).toHaveLength(16);
	document.querySelectorAll(".rf-ribs").forEach((r) => expect(r.getAttribute("aria-hidden")).toBe("true"));
	expect(screen.getByRole("heading", { name: "Three sets a day." })).toBeTruthy();
});
it("goes flat for people who ask for more contrast, and never animates", () => {
	const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
	expect(css).toMatch(/@media \(prefers-contrast: more\)[\s\S]*?\.rf-rib\s*\{\s*display:\s*none/);
	expect(css).not.toMatch(/\.rf-(glass|rib|frost)[^{]*\{[^}]*animation/);
});
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @renfy/web test -- glass`. Expected: FAIL.
- [ ] **Step 3: Implement** `ribStrips`, `Glass`, `Frost` and the CSS.
- [ ] **Step 4: Run to verify they pass.** Expected: PASS.
- [ ] **Step 5: Commit** with message "Add ribbed glass".

---

### Task 7: The art package: scenes, inks, covers

**Files:**
- Create: `packages/art/package.json` (name `@renfy/art`, `"type": "module"`, exports `"."` → `./src/index.ts`, scripts `test: tsx --test test/*.test.ts` and `typecheck: tsc -p tsconfig.json`, devDependencies as in `packages/core`)
- Create: `packages/art/tsconfig.json` (same as `packages/tokens/tsconfig.json`, include `src` and `test`)
- Create: `packages/art/src/scene.ts`, `src/inks.ts`, `src/covers.ts`, `src/generated.ts`, `src/index.ts`
- Test: `packages/art/test/covers.test.ts`

**Interfaces:**
- Produces (`scene.ts`):

```ts
export type Shape =
	| { t: "rect"; x: number; y: number; w: number; h: number; rx?: number; fill?: string; stroke?: string; sw?: number; opacity?: number; transform?: string }
	| { t: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number; opacity?: number }
	| { t: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number; cap?: "round" | "butt" }
	| { t: "group"; transform?: string; opacity?: number; children: Shape[] };
export interface Scene { w: number; h: number; paper: string; shapes: Shape[]; accent?: Shape }
```

  `accent` is drawn last. Everything pink in a picture lives in `accent`; nothing in `shapes` is pink.
- Produces (`inks.ts`): `INK = { navy: "#062c40", sky: "#0593c6", deepSky: "#04618a", lightSky: "#8fd3ee", paleSky: "#bfe6f5", palerSky: "#d9f0f9", white: "#fcffff", pink: "#d83995" } as const`; `PAPERS = [palerSky, paleSky, sky, deepSky, navy]`; `INKS = Object.values(INK)`.
- Produces (`covers.ts`): `DESIGNED_COVERS: Record<string, Scene>` for exactly `ostep`, `distsys`, `dlpapers`, `inference`, `analysis`, `fcla`, `sicp`, `crypto`, each 288 × 200, ported from the matching `cv-<id>` symbol in the mockup (`docs/superpowers/specs/assets/2026-11-13-sky-glass-mockup.html`; the operating-systems rows and the deep-learning lines are built by the script at the bottom of that file). Pink shapes move into `accent`; the crypto cover's pink wire and its two pink end dots together form one `group` accent.
- Produces (`generated.ts`): `generatedCover(id: string): Scene`. Hash the id with the same `h * 31 + charCode` hash as `trackColor` in `@renfy/tokens`. The hash picks one of eight motifs (rings, steps, grid, wave, stack, fan, dots, weave), a paper from `PAPERS`, and where the accent sits. Each motif is drawn in at most two non-pink inks that read on the chosen paper (navy or white on dark papers, navy or sky on light ones), with exactly one pink accent shape. Same id, same scene.
- Produces (`index.ts`): `coverFor(id: string): Scene` (designed if present, else generated), `DESIGNED_COVER_IDS: readonly string[]`, plus everything above.

- [ ] **Step 1: Write the failing tests**

```ts
const walk = (s: Shape): Shape[] => (s.t === "group" ? s.children.flatMap(walk) : [s]);
const paints = (s: Shape) => [s.t !== "group" ? s.fill : undefined, s.t !== "group" ? s.stroke : undefined].filter(Boolean) as string[];
const ids = [...DESIGNED_COVER_IDS, "my-track-x9", "community-42", "a", "zz-top", ...Array.from({ length: 40 }, (_, i) => `t${i}`)];

test("eight covers are designed", () => assert.deepEqual([...DESIGNED_COVER_IDS].sort(), ["analysis", "crypto", "distsys", "dlpapers", "fcla", "inference", "ostep", "sicp"]));
for (const id of ids) test(`${id}: one pink element, only Renfy's inks, a paper from the set`, () => {
	const c = coverFor(id);
	assert.equal(c.w, 288); assert.equal(c.h, 200);
	assert.ok((PAPERS as readonly string[]).includes(c.paper));
	assert.ok(c.accent, "has an accent");
	assert.ok(walk(c.accent!).some((s) => paints(s).includes(INK.pink)));
	for (const s of c.shapes.flatMap(walk)) assert.ok(!paints(s).includes(INK.pink), "pink outside the accent");
	for (const s of [...c.shapes, c.accent!].flatMap(walk)) for (const p of paints(s)) assert.ok(INKS.includes(p as never), `${p} is not an ink`);
});
test("a cover is the same every time for the same track", () => assert.deepEqual(coverFor("my-track-x9"), coverFor("my-track-x9")));
test("different tracks get different covers", () => assert.ok(new Set(ids.slice(8).map((id) => JSON.stringify(coverFor(id)))).size > 30));
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm install && pnpm --filter @renfy/art test`. Expected: FAIL.
- [ ] **Step 3: Implement** `scene.ts`, `inks.ts`, `covers.ts` (port the eight), `generated.ts`, `index.ts`.
- [ ] **Step 4: Run to verify they pass.** Run: `pnpm --filter @renfy/art test && pnpm --filter @renfy/art typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `packages/art` and `pnpm-lock.yaml` with message "Add the art package with the first eight track covers".

---

### Task 8: Flat equipment, covers on the web, and an art sheet to review them

**Files:**
- Create: `packages/art/src/equipment.ts` (re-export from `index.ts`)
- Test: `packages/art/test/equipment.test.ts`
- Create: `apps/web/components/ui/art.tsx` (`Art`, `TrackCover`; export from `components/ui/index.ts`)
- Modify: `apps/web/components/ui/equipment.tsx`
- Modify: `apps/web/package.json` (`"@renfy/art": "workspace:*"`), `apps/web/next.config.ts` (`transpilePackages` gains `"@renfy/art"`)
- Modify: `apps/web/app/globals.css` (`.rf-grain`)
- Create: `apps/web/app/dev/art/page.tsx`
- Test: `apps/web/test/art.test.tsx`

**Interfaces:**
- Produces (`equipment.ts`): `EQUIPMENT_SCENES: Record<"cards" | "book" | "dumbbell" | "cube" | "notebook" | "pencil" | "stopwatch" | "molecule" | "kettlebell" | "closedBook", Scene>`, each 56 × 56 with `paper: INK.palerSky` and no `accent`. `cards`, `book` and `dumbbell` are ported from the mockup's `g-warm`, `g-learn` and `g-practise` symbols. The rest are drawn in the same flat style in navy, sky and white.
- Produces (`equipment.ts`): `equipmentScene(kind: string): Scene` maps every web `EquipmentKind`: `kettlebell-*` → `kettlebell`; `book-closed-*` → `closedBook`; anything else → its own scene.
- Produces (`art.tsx`): `<Art scene={Scene} size?: number | { w: number; h: number } className? grain?: boolean title?: string />` draws an `<svg viewBox="0 0 w h">` with a paper `rect` and the shapes (`accent` last), `aria-hidden="true"` unless `title` is given (then `role="img"` and a `<title>`). `grain` adds the `.rf-grain` overlay (an inline SVG noise background multiplied at 22%, copied from the mockup's `--grain`).
- Produces (`art.tsx`): `<TrackCover id={string} variant: "shelf" | "thumb" title?: string className? />`: shelf is the full 288 × 200 picture filling its box (`preserveAspectRatio="xMidYMid slice"`); thumb is a 38 × 50 crop with `rounded-[5px]`.
- Produces (`equipment.tsx`): `Equipment` keeps its props and adds `dim?: boolean` (grey at half strength: `grayscale opacity-50`). It draws `<Art scene={equipmentScene(kind)} />` on a `rounded-xl` tile instead of an `<img>`; `kettlebell-ghost` is drawn dimmed. `EquipmentKind` is unchanged. Export `EQUIPMENT_KINDS: readonly EquipmentKind[]` listing all 19.
- Produces: `/dev/art`: every designed cover, 12 generated covers (ids `t0`–`t11`) and every equipment kind, in a grid with their names. It calls `notFound()` when `process.env.NODE_ENV === "production"`.

- [ ] **Step 1: Write the failing tests.** In `packages/art/test/equipment.test.ts`: every key of `EQUIPMENT_SCENES` is 56 × 56 and has no pink and no `accent`; `equipmentScene("book-closed-sun") === EQUIPMENT_SCENES.closedBook`. In `apps/web/test/art.test.tsx`:

```ts
it.each(EQUIPMENT_KINDS)("draws %s as a picture, not an image file", (kind) => {
	const { container } = render(<Equipment kind={kind} />);
	expect(container.querySelector("img")).toBeNull();
	expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
});
it("draws a track's cover, and names it only when asked", () => {
	render(<TrackCover id="ostep" variant="shelf" title="Operating systems" />);
	expect(screen.getByRole("img", { name: "Operating systems" })).toBeTruthy();
});
it("draws the accent last so the pink sits on top", () => { /* render <Art scene={coverFor("distsys")} />; the last drawn element has fill #d83995 */ });
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @renfy/art test && pnpm --filter @renfy/web test -- art`. Expected: FAIL.
- [ ] **Step 3: Implement** the equipment scenes, `Art`, `TrackCover`, the new `Equipment`, `.rf-grain`, the package wiring and `/dev/art`.
- [ ] **Step 4: Run every suite.** Run: `pnpm --filter @renfy/art test && pnpm --filter @renfy/web test && pnpm typecheck`. Expected: PASS. The tests that pin `book-closed-cobalt` and `cube` as names still pass, because the names do not change.
- [ ] **Step 5: Commit** with message "Draw the equipment flat and show track covers".

---

### Task 9: Look at it

**Files:**
- Modify: `~/Developer/renfy/.claude/launch.json` (add two entries; leave every other entry alone)

- [ ] **Step 1: Add preview servers** for this worktree: `sky-api` on 4040 (copy `growth-api`, but `cd` into `wt/redesign/apps/api`, `PGLITE_DIR` in this session's scratchpad, `BETTER_AUTH_URL` and `WEB_ORIGIN` `http://localhost:3040`), and `sky-web` on 3040 (copy `growth-web`, `cd` into `wt/redesign/apps/web`, `API_URL=http://localhost:4040`, `SITE_URL=http://localhost:3040`).
- [ ] **Step 2: Start them and seed a learner.** Start both with the preview tool, sign up a test learner in the browser, stop the API, run `cd apps/api && PGLITE_DIR=<dir> pnpm exec tsx scripts/seed-demo.ts --email <email> --own-ai`, and start the API again.
- [ ] **Step 3: Review in the browser** at desktop and 375px, in light and dark: `/`, `/today`, `/tracks`, a lesson, `/settings/appearance` (also pick Catppuccin Mocha and look at a button), `/dev/art`. Check that no text is unreadable, buttons are flat, headings are Instrument Sans at 500, and nothing is broken. Screens still have their old layout; that is phase 2 and 3.
- [ ] **Step 4: Report** with screenshots of `/today` (light and dark) and `/dev/art`, and list anything that looks wrong for the phase 2 and 3 plans to pick up.

---

## After this phase

- **Phase 2, public site:** the landing page (glass hero, day table, forgetting-curve print, shelf of covers), the other public pages, sign-in screens, link previews and the icon; the contrast-measuring script for glass screens; the paid mode restyled.
- **Phase 3, signed-in app:** the shell, the glass stage on every page, Today, Tracks with covers, a session, every other screen; covers replace closed books wherever a track is shown; the five track colours and the temporary stage tokens are removed.
- **Phase 4, finish:** the other fourteen covers, fresh landing-page screenshots, removal of the clay pictures and Bricolage, the admin app, and the phone app (tokens, flat stage, equipment and covers drawn from `@renfy/art`, bundled fonts).
