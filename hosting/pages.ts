/**
 * Server-rendered pages for the hosting gateway: sign in, join, reset
 * password, waking up and errors. Plain HTML strings with inline CSS in the
 * Renfy look (blue #2F68EB, navy ink, cool white page, light and dark).
 */

import { createHash } from "node:crypto";

export function esc(text: string): string {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** The Renfy "R" mark, the same drawing as components/lh-mark.tsx. */
const MARK = `<svg width="40" height="40" viewBox="0 0 64 64" fill="none" aria-hidden="true"><defs><linearGradient id="rf" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse"><stop stop-color="#0F203A"/><stop offset="1" stop-color="#3571F3"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#rf)"/><path d="M20 47V17h11.4c7.8 0 12.8 4.6 12.8 11.5 0 5.7-3.3 9.5-8.4 10.7L43.2 47" stroke="#fff" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="46.8" cy="47.2" r="5.2" fill="#B8D4FF"/><circle cx="46.8" cy="47.2" r="1.9" fill="#fff" fill-opacity="0.55"/></svg>`;

const CSS = `
:root{--page:#F6F8FC;--card:#fff;--ink:#0F1729;--muted:#52607A;--line:#DDE3EF;--blue:#2F68EB;--blue-hover:#3571F3;--err-bg:#FDECEC;--err:#A42323;--ok-bg:#E8F1FF;--ok:#1B4DB8;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#0B1322;--card:#111C31;--ink:#EEF2FA;--muted:#9AA9C4;--line:#1F2C47;--err-bg:#3A1A1F;--err:#FFB4B4;--ok-bg:#16284A;--ok:#B8D4FF}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--page);color:var(--ink);font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:420px}
.brand{display:flex;align-items:center;gap:12px;margin:0 0 20px;font-weight:600;font-size:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:28px}
h1{margin:0 0 6px;font-size:22px;line-height:1.3;font-weight:600}
p{margin:0 0 16px;color:var(--muted)}
label{display:block;margin:14px 0 6px;font-size:14px;font-weight:500}
input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:12px;background:var(--page);color:var(--ink);font:inherit}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--blue-hover);outline-offset:2px}
button{width:100%;margin-top:20px;padding:12px 16px;border:0;border-radius:14px;background:var(--blue);color:#fff;font:inherit;font-weight:600;cursor:pointer}
button:hover{background:var(--blue-hover)}
a{color:var(--blue)}
.msg{margin:0 0 16px;padding:10px 12px;border-radius:12px;font-size:14px}
.msg.error{background:var(--err-bg);color:var(--err)}
.msg.notice{background:var(--ok-bg);color:var(--ok)}
.hint code{font-size:12px;word-break:break-all}
.hint{margin:6px 0 0;font-size:13px;color:var(--muted)}
.foot{margin:16px 0 0;font-size:14px;color:var(--muted);text-align:center}
.spinner{width:28px;height:28px;margin:0 0 16px;border:3px solid var(--line);border-top-color:var(--blue);border-radius:50%;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spinner{animation:none}}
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
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(MARK)}">
${head}<style>${CSS}</style></head>
<body><main><div class="brand">${MARK}<span>Renfy</span></div><div class="card">${body}</div></main></body></html>`;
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
