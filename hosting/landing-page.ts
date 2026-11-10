/**
 * The public landing page the gateway shows to signed-out visitors at `/`.
 * Static HTML and CSS, no script at all, no request to any other site: the
 * pictures and the two fonts come from `/site/...` (hosting/site/).
 *
 * Node built-ins only; nothing is imported from `src/`.
 */
import { FONT_CSS, FAVICON_LINK, LOGO_SVG, esc } from "./pages.ts";

const TITLE = "Renfy, a gym for your mind";
const DESCRIPTION = "Renfy turns anything you want to learn into a short daily workout, with a patient coach beside you and a memory that won't let it fade.";

/** The landing page's Content-Security-Policy: no script, only its own pictures and fonts. */
export const LANDING_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const CSS = `${FONT_CSS}
:root{--page:#fbfbf9;--card:#fff;--ink:#15161b;--muted:#5b5e6a;--line:#e7e5de;--blue:#2f5bff;--edge:#1f43c9;--wash:#e9eeff;--wash2:#f4f6ff;--arc:#c9d5ff;--coral:#ff6b4a;--sun:#ffc53d;--mint:#2fcf9a;--amber:#e8a13a;--deep:#101538;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#131419;--card:#1a1c23;--ink:#f1f1f4;--muted:#a4a8b6;--line:#272a33;--blue:#4268f5;--edge:#2a47b8;--wash:#1a2040;--wash2:#161927;--arc:#27336b;--deep:#0c0f24}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--page);color:var(--ink);font:17px/1.55 "Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
h1,h2,h3{font-family:"Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.035em;line-height:1.02;margin:0}
p{margin:0}
a{color:inherit;text-decoration:none}
.wrap{max-width:1240px;margin:0 auto;padding:0 28px}
nav{display:flex;align-items:center;justify-content:space-between;padding:22px 0}
.brand{display:flex;align-items:center;gap:6px;font:700 24px "Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.03em}
.brand svg{width:38px;height:38px}
.nav-r{display:flex;gap:10px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;height:48px;padding:0 22px;border-radius:14px;font-weight:650;font-size:16px;border:1px solid var(--line);background:var(--card);transition:transform .15s,filter .15s}
.btn:hover{transform:translateY(-1px)}
.btn.blue{background:var(--blue);color:#fff;border:0;border-bottom:2px solid var(--edge)}
.btn.blue:hover{filter:brightness(1.07)}
.btn.big{height:58px;padding:0 30px;font-size:18px;border-radius:16px}
.btn.ghost{background:transparent;border-color:transparent}
a:focus-visible{outline:3px solid var(--blue);outline-offset:3px;border-radius:14px}

/* hero */
.hero{position:relative;border:1px solid var(--line);border-radius:36px;overflow:hidden;background:radial-gradient(120% 90% at 85% 0%,var(--wash) 0%,var(--wash2) 45%,var(--card) 100%);padding:84px 64px 0;min-height:760px}
.hero .arc{position:absolute;left:38%;top:150px;width:1500px;height:1500px;border-radius:50%;border:110px solid var(--arc);opacity:.75}
.hero .arc.two{left:52%;top:330px;width:1100px;height:1100px;border-width:2px;border-style:dashed;border-color:var(--blue);opacity:.35}
.pill{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px;border-radius:99px;border:1px solid var(--line);background:var(--card);font-size:14.5px;font-weight:600;color:var(--blue)}
.pill i{width:7px;height:7px;border-radius:50%;background:var(--blue)}
.hero h1{position:relative;font-size:clamp(56px,9.2vw,132px);font-weight:800;margin:26px 0 0;max-width:9.5ch}
.hero h1 em{font-style:normal;color:var(--blue)}
.hero .lede{position:relative;max-width:30rem;margin-top:26px;font-size:21px;color:var(--muted)}
.hero .cta{position:relative;display:flex;gap:12px;flex-wrap:wrap;margin-top:34px}
.hero .note{position:relative;margin-top:16px;font-size:14.5px;color:var(--muted)}
.float{position:absolute;filter:drop-shadow(0 28px 30px rgb(30 50 140/.22));animation:bob 7s ease-in-out infinite}
.f1{right:6%;top:70px;width:300px;animation-delay:-1s}
.f2{right:31%;top:210px;width:150px;animation-delay:-3s;animation-duration:8s}
.f3{right:3%;top:370px;width:170px;animation-delay:-5s;animation-duration:9s}
.f4{right:24%;top:40px;width:96px;animation-delay:-2s;animation-duration:6s}
.f5{right:19%;top:390px;width:210px;animation-delay:-4s}
@keyframes bob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-18px) rotate(3deg)}}
@media (prefers-reduced-motion:reduce){.float{animation:none}}
.shot{position:relative;margin:72px auto -4px;max-width:1040px;border-radius:22px 22px 0 0;border:1px solid var(--line);border-bottom:0;background:var(--card);box-shadow:0 -10px 80px rgb(47 91 255/.22),0 30px 60px rgb(0 0 0/.12);overflow:hidden}
.shot .bar{display:flex;gap:7px;padding:13px 16px;border-bottom:1px solid var(--line)}
.shot .bar i{width:11px;height:11px;border-radius:50%;background:var(--line)}
.shot img{display:block;width:100%}

section{padding:120px 0 0}
.kicker{font-weight:650;color:var(--blue);font-size:17px}
h2{font-size:clamp(40px,5.4vw,72px);font-weight:800;margin-top:10px;max-width:16ch}
.sub{max-width:36rem;margin-top:18px;font-size:19px;color:var(--muted)}

/* sets */
.sets{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:52px}
.set{position:relative;border:1px solid var(--line);border-radius:28px;background:var(--card);padding:30px 30px 34px;overflow:hidden;min-height:400px}
.set:nth-child(2){transform:translateY(34px)}
.set .ring{position:absolute;right:-90px;top:-90px;width:330px;height:330px;border-radius:50%;background:var(--wash)}
.set img{position:relative;display:block;width:210px;height:210px;margin:0 0 6px auto;filter:drop-shadow(0 18px 18px rgb(30 50 140/.18))}
.set .n{font-size:15px;font-weight:650;color:var(--blue)}
.set h3{font-size:36px;font-weight:750;margin-top:4px}
.set p{margin-top:10px;color:var(--muted)}

/* shelf */
.split{display:grid;grid-template-columns:1fr 1.1fr;gap:56px;align-items:center}
.shelf{position:relative;border-radius:32px;background:var(--wash2);border:1px solid var(--line);padding:44px 34px 0;overflow:hidden}
.books{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end}
.books figure{margin:0;text-align:center}
.books img{width:100%;display:block;filter:drop-shadow(0 14px 12px rgb(30 50 140/.18));transition:transform .25s}
.books figure:hover img{transform:translateY(-10px) rotate(-3deg)}
.books figcaption{font-size:13.5px;font-weight:600;padding:6px 0 14px}
.plank{height:16px;margin:0 -34px;background:var(--card);border-top:1px solid var(--line)}
.books.two{margin-top:26px}
.goal{display:flex;align-items:center;gap:12px;margin-top:28px;padding:14px 18px;border:1px solid var(--line);border-radius:16px;background:var(--card);font-size:16px;max-width:30rem}
.goal b{color:var(--blue);font-weight:650;white-space:nowrap}
.goal span{color:var(--muted)}

/* memory band */
.band{margin-top:140px;background:var(--deep);color:#f1f1f4;border-radius:36px;padding:84px 64px 70px;position:relative;overflow:hidden}
.band .glow{position:absolute;right:-200px;top:-260px;width:800px;height:800px;border-radius:50%;background:radial-gradient(closest-side,rgb(66 104 245/.55),transparent)}
.band h2{position:relative;max-width:14ch}
.band .sub{position:relative;color:#a9aec4}
.curve{position:relative;margin-top:40px}
.curve svg{display:block;width:100%;height:auto}
.curve text{font:600 15px "Instrument Sans",ui-sans-serif,system-ui,sans-serif;fill:#a9aec4}
.band img{position:absolute;right:70px;top:60px;width:230px;filter:drop-shadow(0 24px 30px rgb(0 0 0/.5));animation:bob 8s ease-in-out infinite}

/* profile */
.prof{border:1px solid var(--line);border-radius:28px;background:var(--card);padding:30px;box-shadow:0 30px 70px rgb(30 50 140/.12);transform:rotate(-1.5deg)}
.who{display:flex;align-items:center;gap:14px}
.who .av{width:58px;height:58px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font:700 26px "Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif}
.who b{display:block;font:700 24px "Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.03em}
.who span{font-size:14.5px;color:var(--muted)}
.url{margin-left:auto;font-size:14px;font-weight:600;color:var(--blue);padding:7px 12px;border-radius:99px;background:var(--wash)}
.topic{display:grid;grid-template-columns:150px 1fr 76px;gap:14px;align-items:center;margin-top:16px;font-size:15.5px;font-weight:600}
.topic .t{height:10px;border-radius:99px;background:var(--wash)}
.topic .t i{display:block;height:100%;border-radius:99px;background:var(--blue)}
.topic.build .t i{opacity:.55}
.topic.fade .t i{background:var(--amber)}
.topic small{font-size:13.5px;font-weight:500;color:var(--muted);text-align:right}
.honest{margin-top:24px;padding:16px 18px;border-radius:16px;background:var(--wash2);font-size:16px}
.honest b{color:var(--blue)}
.quote{margin-top:14px;padding:16px 18px;border:1px solid var(--line);border-radius:16px;font-size:15.5px;color:var(--muted)}
.ticks{margin:26px 0 0;padding:0;list-style:none}
.ticks li{display:flex;gap:12px;margin-top:14px;font-size:18px}
.ticks li::before{content:"";flex:none;width:22px;height:22px;margin-top:3px;border-radius:50%;background:var(--blue) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 22 22'%3E%3Cpath d='M6 11.5l3.2 3.2L16 8' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}

/* final */
.final{position:relative;margin-top:140px;border-radius:36px;background:var(--blue);color:#fff;padding:96px 64px;overflow:hidden;text-align:center}
.final .arc{position:absolute;left:50%;top:60%;width:1300px;height:1300px;margin-left:-650px;border-radius:50%;border:90px solid rgb(255 255 255/.12)}
.final h2{position:relative;margin:0 auto;font-size:clamp(46px,7vw,104px);max-width:12ch}
.final p{position:relative;margin:20px auto 0;max-width:30rem;font-size:20px;opacity:.85}
.final .cta{position:relative;display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:36px}
.final .btn{background:#fff;color:#15161b;border:0;border-bottom:2px solid #c9d5ff}
.final .btn.line{background:transparent;color:#fff;border:1.5px solid rgb(255 255 255/.5)}
.final img{position:absolute;width:190px;filter:drop-shadow(0 24px 26px rgb(0 0 40/.35));animation:bob 7s ease-in-out infinite}
.final .a{left:6%;top:50px}.final .b{right:7%;bottom:40px;animation-delay:-3s;width:220px}
footer{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;padding:40px 0 48px;font-size:14.5px;color:var(--muted)}
footer a{text-decoration:underline;text-underline-offset:3px}

@media (max-width:900px){
 .wrap{padding:0 16px}
 nav .ghost{display:none}
 .hero{padding:44px 22px 0;border-radius:26px;min-height:0}
 .hero .lede{font-size:18px}
 .float{position:relative;right:auto;top:auto}
 .floats{display:flex;justify-content:center;align-items:center;gap:4px;margin-top:30px}
 .f1{width:128px}.f2{width:74px}.f3{width:80px}.f4,.f5{display:none}
 .hero .arc{left:-10%;top:420px;width:900px;height:900px;border-width:70px}
 .hero .arc.two{display:none}
 .shot{margin-top:30px}
 section{padding-top:80px}
 .sets,.split{grid-template-columns:1fr;gap:16px}
 .split{gap:36px}
 .set{min-height:0}.set:nth-child(2){transform:none}
 .set img{width:150px;height:150px}
 .shelf{padding:26px 16px 0}.plank{margin:0 -16px}
 .books figcaption{font-size:11.5px}
 .band,.final{margin-top:90px;padding:54px 22px;border-radius:26px}
 .band img{position:relative;right:auto;top:auto;width:130px;display:block;margin:0 0 10px}
 .curve text{font-size:30px}.curve .mh{display:none}
 .prof{transform:none;padding:20px}
 .topic{grid-template-columns:104px 1fr 62px;gap:10px;font-size:14px}
 .url{display:none}
 .final img{display:none}
 .btn.big{width:100%}
}
`;

/** Only a plain http(s) address is accepted as the source link; anything else is dropped. */
export function safeSourceUrl(raw: string | undefined): string | null {
	const text = (raw ?? "").trim();
	if (!text || text.length > 500) return null;
	try {
		const u = new URL(text);
		return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
	} catch {
		return null;
	}
}

export function landingPage(opts: { sourceUrl?: string } = {}): string {
	const src = safeSourceUrl(opts.sourceUrl);
	const source = src ? ` <a href="${esc(src)}">Source code</a>` : "";
	const body = `
<div class="wrap">
<nav>
 <a class="brand" href="/" aria-label="Renfy home">${LOGO_SVG}Renfy</a>
 <div class="nav-r"><a class="btn ghost" href="/auth/sign-in">Sign in</a><a class="btn blue" href="/auth/join">I have an invite</a></div>
</nav>

<header class="hero">
 <div class="arc"></div><div class="arc two"></div>
 <span class="pill"><i></i>A gym for thinking and learning</span>
 <h1>Train your <em>mind</em> daily.</h1>
 <p class="lede">Renfy turns anything you want to learn into a short daily workout, with a patient coach beside you and a memory that won't let it fade.</p>
 <div class="cta"><a class="btn blue big" href="/auth/join">Start with an invite</a><a class="btn big" href="/auth/sign-in">Sign in</a></div>
 <p class="note">Invite only for now. One workout a day, 15 to 60 minutes.</p>
 <div class="floats">
  <img class="float f1" src="/site/book.webp" alt="">
  <img class="float f2" src="/site/kettlebell-cobalt.webp" alt="">
  <img class="float f3" src="/site/cube.webp" alt="">
  <img class="float f4" src="/site/kettlebell-sun.webp" alt="">
  <img class="float f5" src="/site/dumbbell.webp" alt="">
 </div>
 <div class="shot"><div class="bar"><i></i><i></i><i></i></div><img src="/site/today.webp" alt="Renfy's Today page: a three-set workout with a warm-up, a lesson and practice."></div>
</header>

<section>
 <p class="kicker">One workout a day</p>
 <h2>Three sets. Then you're done.</h2>
 <p class="sub">No endless feed and no guilt. Renfy plans today's session for the time you have, and tells you when to stop.</p>
 <div class="sets">
  <div class="set"><div class="ring"></div><img src="/site/cards.webp" alt=""><p class="n">Set 1</p><h3>Warm up</h3><p>Bring back what you finished last week, just before it slips away.</p></div>
  <div class="set"><div class="ring"></div><img src="/site/book.webp" alt=""><p class="n">Set 2</p><h3>Learn</h3><p>One new section with a coach that explains, asks, and waits for you to think.</p></div>
  <div class="set"><div class="ring"></div><img src="/site/dumbbell.webp" alt=""><p class="n">Set 3</p><h3>Practise</h3><p>A few problems on what you just learned. Hints when you're stuck, never spoilers.</p></div>
 </div>
</section>

<section>
 <div class="split">
  <div>
   <p class="kicker">Tracks for any subject</p>
   <h2>Pick a track, or have one built.</h2>
   <p class="sub">Start from a ready-made track, paste a reading list you already have, or tell the coach your goal and it designs a plan from the best free material on the web.</p>
   <div class="goal"><b>Your goal</b><span>“Understand transformers well enough to build one”</span></div>
  </div>
  <div class="shelf">
   <div class="books">
    <figure><img src="/site/book-closed-cobalt.webp" alt=""><figcaption>Python</figcaption></figure>
    <figure><img src="/site/book-closed-coral.webp" alt=""><figcaption>SQL</figcaption></figure>
    <figure><img src="/site/book-closed-mint.webp" alt=""><figcaption>Linear algebra</figcaption></figure>
    <figure><img src="/site/book-closed-sun.webp" alt=""><figcaption>Statistics</figcaption></figure>
    <figure><img src="/site/book-closed-violet.webp" alt=""><figcaption>Deep learning</figcaption></figure>
   </div>
   <div class="plank"></div>
   <div class="books two">
    <figure><img src="/site/book-closed-sun.webp" alt=""><figcaption>JavaScript</figcaption></figure>
    <figure><img src="/site/book-closed-violet.webp" alt=""><figcaption>Git</figcaption></figure>
    <figure><img src="/site/book-closed-cobalt.webp" alt=""><figcaption>Algorithms</figcaption></figure>
    <figure><img src="/site/book-closed-mint.webp" alt=""><figcaption>Economics</figcaption></figure>
    <figure><img src="/site/book-closed-coral.webp" alt=""><figcaption>Calculus</figcaption></figure>
   </div>
   <div class="plank"></div>
  </div>
 </div>
</section>

<div class="band">
 <div class="glow"></div>
 <img src="/site/stopwatch.webp" alt="">
 <p class="kicker" style="position:relative;color:#8ea5ff">A memory that works</p>
 <h2>You forget on a curve. Renfy trains against it.</h2>
 <p class="sub">Everything you finish comes back for a short review after 1, 3, 7, 14, 30 and 60 days: right when it is about to fade.</p>
 <div class="curve">
  <svg viewBox="0 0 1100 250" role="img" aria-label="Six reviews, spaced further apart each time, keep what you learned strong.">
   <path d="M20 40 C52 154 86 195 110 205 M110 40 C153 142 198 179 230 188 M230 40 C284 127 340 158 380 166 M380 40 C448 110 519 136 570 142 M570 40 C649 91 731 110 790 114 M790 40 C873 72 958 83 1020 86 M1020 40 C1046 51 1066 61 1085 62" fill="none" stroke="#4268f5" stroke-width="5" stroke-linecap="round"/>
   <path d="M110 205V40 M230 188V40 M380 166V40 M570 142V40 M790 114V40 M1020 86V40" stroke="#4268f5" stroke-width="2" stroke-dasharray="3 7" opacity=".7"/>
   <g fill="#fff"><circle cx="20" cy="40" r="9" fill="#ffc53d"/><circle cx="110" cy="40" r="9"/><circle cx="230" cy="40" r="9"/><circle cx="380" cy="40" r="9"/><circle cx="570" cy="40" r="9"/><circle cx="790" cy="40" r="9"/><circle cx="1020" cy="40" r="9"/></g>
   <g text-anchor="middle"><text x="34" y="240">Learned</text><text x="110" y="240" class="mh">1 day</text><text x="230" y="240">3 days</text><text x="380" y="240" class="mh">7 days</text><text x="570" y="240">14 days</text><text x="790" y="240" class="mh">30 days</text><text x="1020" y="240">60 days</text></g>
  </svg>
 </div>
</div>

<section>
 <div class="split">
  <div class="prof">
   <div class="who"><div class="av">M</div><div><b>Maya</b><span>Training here since March 2026</span></div><span class="url">@maya</span></div>
   <div class="topic"><span>Linear algebra</span><div class="t"><i style="width:88%"></i></div><small>Solid</small></div>
   <div class="topic"><span>Python</span><div class="t"><i style="width:76%"></i></div><small>Solid</small></div>
   <div class="topic build"><span>Probability</span><div class="t"><i style="width:52%"></i></div><small>Building</small></div>
   <div class="topic fade"><span>SQL joins</span><div class="t"><i style="width:34%"></i></div><small>Fading</small></div>
   <p class="honest">When Maya says she's <b>very sure</b>, she is right about 9 times in 10.</p>
   <p class="quote">“A matrix is a machine that moves space. Multiplying two is running one machine after the other.”</p>
  </div>
  <div>
   <p class="kicker">A profile that can't be faked</p>
   <h2>Show what you actually know.</h2>
   <p class="sub">Not badges or streak counts. Your public page shows what you know today, how well it has held up, and how honest your confidence is.</p>
   <ul class="ticks"><li>Strength comes from reviews you really passed.</li><li>What you stop practising visibly fades.</li><li>Private until you switch it on, and you choose what shows.</li></ul>
  </div>
 </div>
</section>

<div class="final">
 <div class="arc"></div>
 <img class="a" src="/site/kettlebell-sun.webp" alt=""><img class="b" src="/site/dumbbell.webp" alt="">
 <h2>Your first set is waiting.</h2>
 <p>Fifteen minutes today is enough to start.</p>
 <div class="cta"><a class="btn big" href="/auth/join">Start with an invite</a><a class="btn big line" href="/auth/sign-in">Sign in</a></div>
</div>

<footer><span>Renfy, a gym for thinking and learning.</span><span>Built on <a href="https://github.com/amosblomqvist/learnharness">LearnHarness</a> (AGPL-3.0).${source}</span></footer>
</div>
`;
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${esc(DESCRIPTION)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${esc(DESCRIPTION)}">
<meta name="color-scheme" content="light dark">
${FAVICON_LINK}
<style>${CSS}</style></head>
<body>${body}</body></html>`;
}
