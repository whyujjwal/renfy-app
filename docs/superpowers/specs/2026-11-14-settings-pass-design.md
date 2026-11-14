# Settings pass

Date: 2026-11-14. Branch `profile/showpiece` (worktree `~/Developer/renfy/wt/profile`), beside the uncommitted profile work. A small change: this is the short design.

## Why

The owner: "go and work on the settings page". After Claude walked all nine sections at desktop and phone width and proposed the plan below, the owner said "Yes, build it".

## What changes

1. **No banner.** Settings drops the ribbed-glass `Stage` banner for a plain title and one line of intro, the "nothing at all" look the owner chose for the profile header. Other pages keep their `Stage`; only Settings changes.
2. **Grouped section list.** On wide screens the sections sit under four small headings: You (Account, Profile), The app (Appearance, Keyboard, Dictation), The tutor and AI (Tutor, Connections, My computer), Your records (Plan and billing when pricing is on, Your data). On phones the list is one row that scrolls sideways, the current section scrolled into view, so the first setting sits near the top.
3. **The real page address.** Profile settings shows `<site>/u/<handle>` from the site's own address (`SITE_URL`, passed down from the server page), not the stale `renfy.app/@<handle>`. "My computer" stops falling back to `renfy.app` and uses the same site address.
4. **Profile settings regrouped** into four parts, each with a small heading: Your page (name, address, bio, links, public switch), Look (picture, header background), What it shows (blocks, tracks, argument), The tutor's note. A "View your page" link sits at the top while the page is live. Behaviour and saving are unchanged.
5. **Checked** in light and dark, at desktop and 375px.

## Approaches

The banner could have been kept and toned down, or replaced by the learner's chosen header background. Neither fits: Settings is a tool page, and the owner's last word on glass behind content was "something else or nothing at all". A plain title is the one sensible way.

## Not changed

Account, Appearance, Keyboard, Dictation, Tutor, Connections and Your data keep their contents. "My computer" still tells learners to run Connect from the code folder: that waits on the owner's call about packaging Connect.

## Left to the builder (Claude's calls)

Heading words for the groups, spacing, the phone row's look (it follows the app's existing chip style without borders).
