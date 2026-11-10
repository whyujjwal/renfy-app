/**
 * Server-rendered pages for the hosting gateway: sign in, join, reset
 * password, waking up and errors. Plain HTML strings with inline CSS in the
 * Renfy look (warm white page, ink, action blue, light and dark; the two fonts are served by the gateway itself).
 */

import { createHash } from "node:crypto";

export function esc(text: string): string {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** The Renfy logo: a post and a ball that make a lowercase r (the same shapes as components/gym/logo-art.ts, copied here on purpose: the gateway imports nothing from the app). It takes the page's blue. */
export const LOGO_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="22.5" y="29" width="19" height="52" rx="9.5" fill="var(--blue)"/><circle cx="62.5" cy="34" r="15" fill="var(--blue)"/></svg>`;

/** The tab icon: the white mark on a blue rounded tile (geometry of tileBody() in logo-art.ts). */
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="23" fill="#2f5bff"/><g transform="translate(9 9) scale(.82)"><rect x="22.5" y="29" width="19" height="52" rx="9.5" fill="#fff"/><circle cx="62.5" cy="34" r="15" fill="#fff"/></g></svg>`;
export const FAVICON_LINK = `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}">`;

/** The three fonts the gateway serves itself from /site (SIL Open Font License, see hosting/site/OFL.txt). Nothing loads from another site. */
export const FONT_CSS = `@font-face{font-family:"Bricolage Grotesque";font-style:normal;font-weight:200 800;font-display:swap;src:url(/site/bricolage.woff2) format("woff2")}
@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:400 700;font-display:swap;src:url(/site/instrument.woff2) format("woff2")}
@font-face{font-family:"JetBrains Mono";font-style:normal;font-weight:100 800;font-display:swap;src:url(/site/mono.woff2) format("woff2")}`;

/** The look shared by every page: colours (light and dark), fonts, the form controls, the brand. */
export const BASE_CSS = `${FONT_CSS}
:root{--page:#fbfbf9;--card:#fff;--ink:#15161b;--muted:#5b5e6a;--line:#e7e5de;--blue:#2f5bff;--edge:#1f43c9;--panel:#2f5bff;--panel2:#1c3fd6;--err-bg:#fdecee;--err:#c22f3b;--ok-bg:#e8edff;--ok:#1f43c9;--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#131419;--card:#1a1c23;--ink:#f1f1f4;--muted:#a4a8b6;--line:#272a33;--blue:#4268f5;--edge:#2a47b8;--panel:#1b2a78;--panel2:#101538;--err-bg:#3a1c21;--err:#f2707a;--ok-bg:#1c2548;--ok:#aebdff}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 "Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
h1,h2,.brand{font-family:"Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.035em}
h1,h2{letter-spacing:-.05em}
.brand{display:flex;align-items:center;gap:6px;font-weight:700;font-size:24px;color:var(--ink);text-decoration:none}
.brand svg{width:38px;height:38px}
label{display:block;margin:18px 0 7px;font-size:14.5px;font-weight:600}
input{width:100%;height:52px;padding:0 16px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font:inherit}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
button{width:100%;height:54px;margin-top:26px;border:0;border-bottom:2px solid var(--edge);border-radius:10px;background:var(--blue);color:#fff;font:inherit;font-weight:700;font-size:17px;cursor:pointer}
button:hover{filter:brightness(1.06)}
button:active{border-bottom-width:0}
@media (prefers-reduced-motion:no-preference){button:active{transform:translateY(2px)}}
a{color:var(--blue);text-decoration:underline;text-underline-offset:2px}
.brand,.brand:hover{text-decoration:none}
.msg{margin:0 0 16px;padding:10px 14px;border-radius:12px;font-size:14px}
.msg.error{background:var(--err-bg);color:var(--err)}
.msg.notice{background:var(--ok-bg);color:var(--ok)}
.hint code{font:inherit;word-break:break-all}
.hint{margin:6px 0 0;font:12.5px/1.5 var(--mono);color:var(--muted)}
.foot{margin:22px 0 0;font-size:15px;color:var(--muted)}
`;

/** A centred card (reset, waking, errors). */
const CARD_CSS = `
body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px}
main{width:100%;max-width:26rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:32px 28px;box-shadow:0 12px 40px rgb(0 0 0/.08)}
.card .brand{margin:0 0 18px}
h1{margin:0 0 8px;font-size:34px;line-height:1.05;font-weight:500}
p{margin:0 0 16px;color:var(--muted)}
input,label+input{height:46px}
button{height:48px}
.spinner{width:28px;height:28px;margin:0 0 16px;border:3px solid var(--line);border-top-color:var(--blue);border-radius:50%;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spinner{animation:none}}
@media (max-width:400px){.card{padding:24px 18px}}
`;

/** The split layout of sign-in and join: the form on the left, a blue panel on the right. */
const SPLIT_CSS = `
body{min-height:100vh;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}
.left{display:flex;flex-direction:column;padding:28px 40px 32px}
form{width:100%;max-width:25rem;margin:auto}
h1{margin:0;font-size:52px;line-height:1;font-weight:500}
.sub{margin:12px 0 30px;color:var(--muted);font-size:18px}
.small{margin:0;font-size:14px;color:var(--muted)}
.right{position:relative;margin:14px;border-radius:32px;overflow:hidden;background:linear-gradient(160deg,var(--panel),var(--panel2));color:#fff;padding:64px 56px;display:flex;flex-direction:column;justify-content:flex-end}
.right .arc{position:absolute;right:-380px;top:-300px;width:1100px;height:1100px;border-radius:50%;border:100px solid rgb(255 255 255/.11)}
.right .arc.two{right:-160px;top:-80px;width:660px;height:660px;border:2px dashed rgb(255 255 255/.35)}
.right img{position:absolute;filter:drop-shadow(0 30px 30px rgb(0 0 50/.4))}
.i1{right:12%;top:13%;width:330px}.i2{left:12%;top:36%;width:150px;animation-delay:-3s}.i3{right:8%;top:52%;width:130px;animation-delay:-5s}
.right a:focus-visible,.right button:focus-visible{outline-color:#fff}
@keyframes bob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-16px) rotate(3deg)}}
@media (prefers-reduced-motion:no-preference){.right img{animation:bob 7s ease-in-out infinite}}
.right h2{position:relative;margin:0;font-size:clamp(40px,4.6vw,68px);line-height:1.02;font-weight:500;max-width:11ch}
.right p{position:relative;margin:16px 0 0;max-width:26rem;font-size:19px;color:#fff}
@media (max-width:860px){body{grid-template-columns:minmax(0,1fr)}.right{order:-1;margin:12px;min-height:230px;padding:26px 24px;border-radius:24px}.right h2{font-size:34px}.right p{display:none}.i1{width:150px;top:8%;right:6%}.i2,.i3{display:none}.left{padding:20px 20px 32px}h1{font-size:40px}form{margin-top:28px}.left .brand{display:none}}
`;

/** Fills the hidden tz field with the visitor's time zone. Inline, so the gateway allows exactly this text by hash. */
export const TZ_SCRIPT = `for(const i of document.querySelectorAll('input[name="tz"]')){try{i.value=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}}`;
export const TZ_SCRIPT_HASH = createHash("sha256").update(TZ_SCRIPT).digest("base64");
const TZ_FIELD = `<input type="hidden" name="tz" value="">`;
const TZ_TAG = `<script>${TZ_SCRIPT}</script>`;

/** The honeypot and the form fields of "Request an invite", shared by the join page, the landing page and the stand-alone page. */
export const REQUEST_NOTE_MAX = 280;
export function requestFields(opts: { email?: string; note?: string; ids?: string } = {}): string {
	const k = opts.ids ?? "rq";
	return `<div class="hp" aria-hidden="true"><label for="${k}-web">Leave this empty</label><input id="${k}-web" name="website" tabindex="-1" autocomplete="off"></div>
<label for="${k}-email">Email</label><input id="${k}-email" name="email" type="email" autocomplete="email" required maxlength="254" value="${esc(opts.email ?? "")}">
<label for="${k}-note">What do you want to learn? (optional)</label><input id="${k}-note" name="note" maxlength="${REQUEST_NOTE_MAX}" autocomplete="off" value="${esc(opts.note ?? "")}">`;
}
const REQUEST_CSS = `.closed{width:100%;max-width:25rem;margin:auto}
.hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
details.req{margin:26px 0 0;max-width:25rem;width:100%;margin-inline:auto}
details.req summary{cursor:pointer;font-size:15px;font-weight:600;color:var(--blue);text-underline-offset:2px;list-style:none}
details.req summary::-webkit-details-marker{display:none}
details.req summary::after{content:" +"}
details.req[open] summary::after{content:" -"}
details.req summary:focus-visible{outline:3px solid var(--blue);outline-offset:3px;border-radius:4px}
details.req p{margin:10px 0 0;font-size:14px;color:var(--muted)}
details.req button{margin-top:18px}
`;

const HEAD_COMMON = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`;

/** A centred card page (reset, waking, errors). */
function layout(title: string, body: string, head = ""): string {
	return `<!doctype html>
<html lang="en"><head>${HEAD_COMMON}
<title>${esc(title)} - Renfy</title>
<meta name="color-scheme" content="light dark">
${FAVICON_LINK}
${head}<style>${BASE_CSS}${CARD_CSS}${REQUEST_CSS}</style></head>
<body><main><div class="card"><a class="brand" href="/" aria-label="Renfy home">${LOGO_SVG}Renfy</a>${body}</div></main></body></html>`;
}

/** The split page: the form left, the blue panel with the arcs and the weights right. */
function splitLayout(title: string, form: string, panel: { headline: string; text?: string }, small = ""): string {
	return `<!doctype html>
<html lang="en"><head>${HEAD_COMMON}
<title>${esc(title)} - Renfy</title>
<meta name="color-scheme" content="light dark">
${FAVICON_LINK}
<style>${BASE_CSS}${SPLIT_CSS}${REQUEST_CSS}</style></head>
<body>
<main class="left">
<a class="brand" href="/" aria-label="Renfy home">${LOGO_SVG}Renfy</a>
${form}
${small}
</main>
<div class="right">
<div class="arc"></div><div class="arc two"></div>
<img class="i1" src="/site/dumbbell.webp" alt=""><img class="i2" src="/site/kettlebell-sun.webp" alt=""><img class="i3" src="/site/kettlebell-mint.webp" alt="">
<h2>${esc(panel.headline)}</h2>${panel.text ? `<p>${esc(panel.text)}</p>` : ""}
</div>
</body></html>`;
}

function message(kind: "error" | "notice", text?: string): string {
	return text ? `<p class="msg ${kind}" role="${kind === "error" ? "alert" : "status"}">${esc(text)}</p>` : "";
}

export function signInPage(opts: { error?: string; notice?: string; email?: string; next?: string; signups?: "invite" | "open" | "closed" } = {}): string {
	return splitLayout(
		"Sign in",
		`<form method="post" action="/auth/sign-in">
<h1>Welcome back</h1><p class="sub">Today's workout is ready when you are.</p>
${message("error", opts.error)}${message("notice", opts.notice)}
<input type="hidden" name="next" value="${esc(opts.next ?? "")}">${TZ_FIELD}
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required value="${esc(opts.email ?? "")}">
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in</button>
<p class="foot">${opts.signups === "open" ? `New here? <a href="/auth/join">Create an account</a> to join.` : `New here? Renfy is invite only. <a href="/auth/join">Use your invite link</a> to join.`}</p></form>${TZ_TAG}`,
		{ headline: "Pick up where you left off.", text: "Three sets a day: warm up, learn, practise. The reviews you're due are already lined up." },
		`<p class="small">Forgot your password? Ask the person who runs this Renfy for a reset link.</p>`,
	);
}

export function joinPage(opts: { mode: "owner" | "invite"; open?: boolean; code?: string; error?: string; email?: string; name?: string; signups?: "invite" | "open" | "closed" }): string {
	const owner = opts.mode === "owner";
	if (!owner && opts.signups === "closed") {
		return splitLayout(
			"Sign-ups are closed",
			`<div class="closed"><h1>Sign-ups are closed</h1><p class="sub">Nobody can join this Renfy right now.</p><p class="foot">Already have an account? <a href="/auth/sign-in">Sign in</a></p></div>`,
			{ headline: "Come back soon.", text: "The person who runs this Renfy is not taking new people at the moment." },
		);
	}
	const requestBlock = !owner && !opts.open && opts.signups === "invite"
		? `<details class="req"><summary>No invite yet? Ask for one</summary><form method="post" action="/auth/request-invite"><p>The person who runs this Renfy reads every request and sends invite links themself. It can take a few days.</p>${requestFields({ ids: "jrq" })}<button type="submit">Request an invite</button></form></details>`
		: "";
	// The owner's email is never printed here: whoever opens this page must already know it.
	const codeField = owner
		? `<label for="code">Setup code</label><input id="code" name="code" required autocomplete="off" spellcheck="false" aria-describedby="code-hint">
<p class="hint" id="code-hint">Find it in the server log: run <code>docker compose logs renfy</code> and look for "setup code".</p>`
		: opts.open ? "" : `<label for="code">Invite code</label><input id="code" name="code" required autocomplete="off" value="${esc(opts.code ?? "")}">`;
	return splitLayout(
		owner ? "Set up Renfy" : "Join Renfy",
		`<form method="post" action="/auth/join">
<h1>${owner ? "Set up Renfy" : "Join Renfy"}</h1>
<p class="sub">${owner ? "Create the owner account. You need the setup code and the owner email." : "Create your account to start learning."}</p>
${message("error", opts.error)}${TZ_FIELD}
${codeField}
<label for="name">Your name</label><input id="name" name="name" autocomplete="name" required maxlength="80" value="${esc(opts.name ?? "")}">
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required value="${esc(opts.email ?? "")}">
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="new-password" required minlength="10" aria-describedby="pw-hint">
<p class="hint" id="pw-hint">Use at least 10 characters.</p>
<button type="submit">${owner ? "Create owner account" : "Create account"}</button>
<p class="foot">Already have an account? <a href="/auth/sign-in">Sign in</a></p></form>${requestBlock}${TZ_TAG}`,
		{ headline: "Your first set is waiting.", text: "Fifteen minutes today is enough to start." },
	);
}

/** The stand-alone request form (also what a bad email comes back to). */
export function requestInvitePage(opts: { email?: string; note?: string; error?: string } = {}): string {
	return layout(
		"Request an invite",
		`<h1>Request an invite</h1><p>Renfy is invite only for now. Leave your email and the person who runs it will send you an invite link themself. It can take a few days. Nothing is sent to you automatically.</p>
${message("error", opts.error)}
<form method="post" action="/auth/request-invite">${requestFields({ email: opts.email, note: opts.note })}
<button type="submit">Request an invite</button></form>
<p class="foot"><a href="/auth/join">I already have an invite link</a></p>`,
	);
}

/** The one answer to every valid request, whether or not the email was already known. */
export function requestSentPage(): string {
	return errorPage({
		title: "Thanks, your request is in",
		message: "The person who runs this Renfy will read it and, if there is room, send you an invite link. That can take a few days. Nothing has been sent to your email.",
		action: { href: "/", label: "Back to Renfy" },
	});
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
