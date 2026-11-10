/**
 * Server-rendered pages for the hosting gateway: sign in, join, reset
 * password, waking up and errors. Plain HTML strings with inline CSS in the
 * Renfy look (warm white page, ink, action blue, light and dark; system fonts only).
 */

import { createHash } from "node:crypto";

export function esc(text: string): string {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A small, friendly drawing of the Renfy mark: a blue post, a coral half-ring with an eye, and a leg ending in a yellow disc. Inline, so the page needs no other files. */
const MARK = `<svg width="52" height="60" viewBox="0 0 56 64" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="50" rx="7" fill="#2f5bff"/><path d="M25 13a14 14 0 0 1 0 28" stroke="#ff6b4a" stroke-width="9" stroke-linecap="round"/><circle cx="23.5" cy="27" r="8" fill="#fff"/><circle cx="25" cy="28" r="4" fill="#15161b"/><circle cx="26.3" cy="26.6" r="1.2" fill="#fff"/><path d="M27 43l16 10" stroke="#15161b" stroke-width="5" stroke-linecap="round"/><ellipse cx="45" cy="54" rx="5" ry="7" transform="rotate(-32 45 54)" fill="#ffc53d"/></svg>`;

const CSS = `
:root{--backdrop:#eeede8;--page:#fbfbf9;--card:#fff;--ink:#15161b;--muted:#5b5e6a;--line:#e7e5de;--blue:#2f5bff;--edge:#1f43c9;--err-bg:#fdecee;--err:#c22f3b;--ok-bg:#e8edff;--ok:#1f43c9;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--backdrop:#0b0c0f;--page:#131419;--card:#1a1c23;--ink:#f1f1f4;--muted:#a4a8b6;--line:#272a33;--blue:#4268f5;--edge:#2a47b8;--err-bg:#3a1c21;--err:#f2707a;--ok-bg:#1c2548;--ok:#aebdff}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--backdrop);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:100%;max-width:26rem}
.card{background:var(--page);border:1px solid var(--line);border-radius:20px;padding:32px 28px;box-shadow:0 12px 40px rgb(0 0 0/.08)}
.brand{display:flex;align-items:center;gap:10px;margin:0 0 18px}
.brand span{font-weight:800;font-size:22px;letter-spacing:-.03em}
h1{margin:0 0 6px;font-size:26px;line-height:1.15;font-weight:800;letter-spacing:-.03em}
p{margin:0 0 16px;color:var(--muted)}
label{display:block;margin:16px 0 6px;font-size:14px;font-weight:600}
input{width:100%;height:44px;padding:0 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font:inherit}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
button{width:100%;height:46px;margin-top:22px;padding:0 16px;border:0;border-bottom:2px solid var(--edge);border-radius:14px;background:var(--blue);color:#fff;font:inherit;font-weight:700;cursor:pointer}
button:hover{filter:brightness(1.06)}
button:active{border-bottom-width:0;transform:translateY(2px)}
a{color:var(--blue);text-decoration:underline;text-underline-offset:2px}
.msg{margin:0 0 16px;padding:10px 14px;border-radius:12px;font-size:14px}
.msg.error{background:var(--err-bg);color:var(--err)}
.msg.notice{background:var(--ok-bg);color:var(--ok)}
.hint code{font-size:12px;word-break:break-all}
.hint{margin:6px 0 0;font-size:13px;color:var(--muted)}
.foot{margin:18px 0 0;font-size:14px;color:var(--muted);text-align:center}
.spinner{width:28px;height:28px;margin:0 0 16px;border:3px solid var(--line);border-top-color:var(--blue);border-radius:50%;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spinner{animation:none}}
@media (max-width:400px){.card{padding:24px 18px}}
`;

/** Fills the hidden tz field with the visitor's time zone. Inline, so the gateway allows exactly this text by hash. */
export const TZ_SCRIPT = `for(const i of document.querySelectorAll('input[name="tz"]')){try{i.value=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}}`;
export const TZ_SCRIPT_HASH = createHash("sha256").update(TZ_SCRIPT).digest("base64");
const TZ_FIELD = `<input type="hidden" name="tz" value="">`;
const TZ_TAG = `<script>${TZ_SCRIPT}</script>`;

function layout(title: string, body: string, head = ""): string {
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} - Renfy</title>
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(MARK)}">
${head}<style>${CSS}</style></head>
<body><main><div class="card"><div class="brand">${MARK}<span>Renfy</span></div>${body}</div></main></body></html>`;
}

function message(kind: "error" | "notice", text?: string): string {
	return text ? `<p class="msg ${kind}" role="${kind === "error" ? "alert" : "status"}">${esc(text)}</p>` : "";
}

export function signInPage(opts: { error?: string; notice?: string; email?: string; next?: string } = {}): string {
	return layout(
		"Sign in",
		`<h1>Sign in</h1><p>Welcome back. Pick up where you left off.</p>
${message("error", opts.error)}${message("notice", opts.notice)}
<form method="post" action="/auth/sign-in">
<input type="hidden" name="next" value="${esc(opts.next ?? "")}">${TZ_FIELD}
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required value="${esc(opts.email ?? "")}">
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in</button></form>
<p class="foot">New here? Ask the owner for an invite link.</p>${TZ_TAG}`,
	);
}

export function joinPage(opts: { mode: "owner" | "invite"; code?: string; error?: string; email?: string; name?: string }): string {
	const owner = opts.mode === "owner";
	// The owner's email is never printed here: whoever opens this page must already know it.
	const codeField = owner
		? `<label for="code">Setup code</label><input id="code" name="code" required autocomplete="off" spellcheck="false" aria-describedby="code-hint">
<p class="hint" id="code-hint">Find it in the server log: run <code>docker compose logs renfy</code> and look for "setup code".</p>`
		: `<label for="code">Invite code</label><input id="code" name="code" required autocomplete="off" value="${esc(opts.code ?? "")}">`;
	return layout(
		owner ? "Set up Renfy" : "Join Renfy",
		`<h1>${owner ? "Set up Renfy" : "Join Renfy"}</h1>
<p>${owner ? "Create the owner account. You need the setup code and the owner email." : "Create your account to start learning."}</p>
${message("error", opts.error)}
<form method="post" action="/auth/join">${TZ_FIELD}
${codeField}
<label for="name">Your name</label><input id="name" name="name" autocomplete="name" required maxlength="80" value="${esc(opts.name ?? "")}">
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required value="${esc(opts.email ?? "")}">
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="new-password" required minlength="10" aria-describedby="pw-hint">
<p class="hint" id="pw-hint">Use at least 10 characters.</p>
<button type="submit">${owner ? "Create owner account" : "Create account"}</button></form>
<p class="foot">Already have an account? <a href="/auth/sign-in">Sign in</a></p>${TZ_TAG}`,
	);
}

export function resetPage(opts: { token: string; error?: string }): string {
	return layout(
		"Choose a new password",
		`<h1>Choose a new password</h1><p>You will use it the next time you sign in.</p>
${message("error", opts.error)}
<form method="post" action="/auth/reset">
<input type="hidden" name="token" value="${esc(opts.token)}">
<label for="password">New password</label><input id="password" name="password" type="password" autocomplete="new-password" required minlength="10" aria-describedby="pw-hint">
<p class="hint" id="pw-hint">Use at least 10 characters.</p>
<button type="submit">Save new password</button></form>`,
	);
}

export function waking(): string {
	return layout(
		"Waking up",
		`<div class="spinner" role="status" aria-label="Loading"></div><h1>Waking up your Renfy</h1><p>This takes a few seconds. The page refreshes on its own.</p>`,
		`<meta http-equiv="refresh" content="1.5">`,
	);
}

export function errorPage(opts: { title: string; message: string; action?: { href: string; label: string } }): string {
	const action = opts.action ?? { href: "/", label: "Try again" };
	return layout(
		opts.title,
		`<h1>${esc(opts.title)}</h1><p>${esc(opts.message)}</p><p><a href="${esc(action.href)}">${esc(action.label)}</a></p>`,
	);
}

export function badGatewayPage(): string {
	return errorPage({ title: "Renfy is not answering", message: "Your Renfy could not be reached just now. Wait a moment, then try again." });
}
