/**
 * The public landing page the gateway shows to signed-out visitors at `/`.
 * Static HTML and CSS, no script at all, no request to any other site: the
 * pictures and the three fonts come from `/site/...` (hosting/site/).
 * Every animation lives inside `prefers-reduced-motion: no-preference`.
 *
 * Node built-ins only; nothing is imported from `src/`.
 */
import { FONT_CSS, FAVICON_LINK, LOGO_SVG, esc, requestFields } from "./pages.ts";
import { PLAN_FACTS } from "./pricing.ts";
import { SAMPLE_CSS, sampleSetHtml } from "./sample-set.ts";

const TITLE = "Renfy: three sets a day, and what you learn stays";
const DESCRIPTION = "Try one set of Renfy on this page, no sign-up. A short daily workout for anything you want to learn, with a patient tutor and reviews that bring it back just before you would forget.";

/** The landing page's Content-Security-Policy: no script, only its own pictures and fonts. */
export const LANDING_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const BASE_SITE_CSS = `${FONT_CSS}
:root{--page:#fbfbf9;--card:#fff;--ink:#15161b;--muted:#5b5e6a;--line:#e7e5de;--blue:#2f5bff;--edge:#1f43c9;--wash:#e9eeff;--deep:#101538;--mix:#000;--amber:#e8a13a;--pillbg:#15161b;--pillink:#f4f4f6;
--t-rose:#f3dcd8;--t-sage:#dfe6d8;--t-butter:#f7ecc3;--t-sky:#d8e5f2;--t-lilac:#e5dff3;--t-mint:#d5eee2;--t-peach:#f9e2cd;--t-sand:#ece7da;
--k1:#f2bdb4;--k2:#f0b36a;--k3:#9fdcc0;--k4:#a9c0f5;--k5:#bfe3b4;--k6:#cbbcf0;--k7:#9ed0ec;--k8:#f1d58a;
--cork:#c79a62;--cork2:#b98a52;--sheet:#fbf7ea;--grid:rgb(60 90 160/.16);--sticky:#ffe27a;--sticky2:#bfe3f7;--stickyink:#2a2410;
--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#131419;--card:#1a1c23;--ink:#f1f1f4;--muted:#a4a8b6;--line:#272a33;--blue:#4268f5;--edge:#2a47b8;--wash:#1a2040;--deep:#0c0f24;--mix:#fff;--pillbg:#0a0b12;
--t-rose:#31262a;--t-sage:#262d28;--t-butter:#322d20;--t-sky:#1f2b38;--t-lilac:#2a2639;--t-mint:#1f2f2a;--t-peach:#332821;--t-sand:#2a2820;
--k1:#5b3338;--k2:#5e4222;--k3:#1f5444;--k4:#27396f;--k5:#355a2f;--k6:#3f3668;--k7:#1f4a63;--k8:#5b4a1c;
--cork:#5c4430;--cork2:#4d3825;--sheet:#34302a;--grid:rgb(160 180 230/.12)}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:17px/1.55 "Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
h1,h2,h3{font-family:"Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.05em;line-height:1.04;margin:0;font-weight:500}
p,ul{margin:0}
ul{padding:0;list-style:none}
a{color:inherit;text-decoration:none}
svg{display:block}
img{height:auto}
.wrap{max-width:1200px;margin:0 auto;padding:0 28px}
.mono{font-family:var(--mono);font-size:12.5px;letter-spacing:-.01em}
a:focus-visible{outline:3px solid var(--blue);outline-offset:3px;border-radius:10px}
.band a:focus-visible,.final a:focus-visible{outline-color:#fff}
.final .btn:focus-visible{outline:3px solid #fff;outline-offset:3px;box-shadow:0 0 0 3px #15161b}

/* top bar */
.top{position:sticky;top:0;z-index:20;background:var(--page);background:color-mix(in srgb,var(--page) 78%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);border-bottom:1px solid var(--line);border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.nav{display:flex;align-items:center;gap:28px;height:64px}
.nav-l{display:flex;gap:24px;font-weight:600;font-size:15px;color:var(--muted)}
.nav-l a:hover,.nav-l a[aria-current]{color:var(--ink)}
.nav-r{margin-left:auto}
.brand{display:flex;align-items:center;gap:4px;font:600 22px "Bricolage Grotesque","Instrument Sans",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.04em}
.brand svg{width:34px;height:34px}
.nav-r{display:flex;gap:8px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 20px;border-radius:10px;font-weight:600;font-size:15.5px;border:1px solid var(--line);background:var(--card);white-space:nowrap}
.btn.pill-o{border-radius:99px;height:38px;padding:0 18px;font-size:14.5px}
.btn.blue{background:var(--blue);color:#fff;border-color:var(--blue)}
.btn.big{height:52px;padding:0 26px;font-size:17px}
.btn.text{background:transparent;border-color:transparent;color:var(--ink)}
.btn.text span{border-bottom:1px solid var(--ink);border-bottom:1px solid color-mix(in srgb,var(--ink) 40%,transparent)}

/* hero */
.hero{position:relative;overflow:hidden;text-align:center;padding:92px 0 0;min-height:640px;padding-bottom:70px}
.hero .in{position:relative;z-index:2;max-width:980px;margin:0 auto;padding:0 20px}
.pill{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 14px 0 12px;border-radius:99px;border:1px solid var(--line);background:var(--card);font-size:14px;font-weight:600}
.pill i{width:7px;height:7px;border-radius:50%;background:var(--blue)}
.hero h1{font-size:clamp(42px,7.4vw,92px);line-height:1.02;margin:28px 0 0;text-wrap:balance}
.hero h1 em{font-style:normal;color:var(--blue)}
.slot{display:inline-grid;vertical-align:baseline;text-align:right;font:500 .8em/1 var(--mono);letter-spacing:-.06em;color:var(--blue)}
.slot b{grid-area:1/1;font-weight:inherit;opacity:0;white-space:nowrap}
.slot b:first-child{opacity:1}
.hero .lede{max-width:34rem;margin:26px auto 0;font-size:19.5px;color:var(--muted)}
.hero .cta{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:32px}
.hero .note{margin-top:18px;font-family:var(--mono);font-size:12.5px;color:var(--muted)}
.cards{position:absolute;inset:0;z-index:1;pointer-events:none}
.pc{position:absolute;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 40px -12px rgb(20 30 70/.22),0 2px 6px rgb(20 30 70/.06);padding:16px 18px;text-align:left}
.pc .mono{display:block;color:var(--muted);font-size:11.5px}
.pc p{margin-top:8px;font:500 16.5px/1.35 "Bricolage Grotesque","Instrument Sans",sans-serif;letter-spacing:-.02em}
.c-review{left:3.5%;top:76px;width:252px;rotate:-5deg}
.rrow{display:flex;justify-content:space-between;align-items:center;margin-top:14px}
.chip{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:99px;border:1px solid var(--line);font:12px var(--mono);background:var(--wash);background:color-mix(in srgb,var(--wash) 60%,transparent)}
.c-note{right:3.5%;top:64px;width:262px;rotate:4deg}
.c-note p{font-size:17.5px}
.c-cover{left:10%;top:430px;width:200px;rotate:5deg;padding:12px;-webkit-mask-image:linear-gradient(#000 52%,transparent 96%);mask-image:linear-gradient(#000 52%,transparent 96%)}
.mini{position:relative;height:150px;border-radius:8px;background-color:var(--t-sky);background-image:repeating-linear-gradient(135deg,transparent 0 9px,var(--line) 9px 10px);background-image:repeating-linear-gradient(135deg,transparent 0 9px,color-mix(in srgb,var(--ink) 6%,transparent) 9px 10px);overflow:hidden;padding:12px}
.mini b{font:600 28px/1 "Bricolage Grotesque",sans-serif;letter-spacing:-.04em}
.mini img{position:absolute;right:-8px;bottom:-14px;width:96px;rotate:-8deg}
.c-pill{left:calc(50% + 300px);top:380px;display:flex;align-items:center;gap:12px;padding:10px 16px;border-radius:14px;background:var(--pillbg);color:var(--pillink);border-color:color-mix(in srgb,#fff 14%,transparent);rotate:-2deg;white-space:nowrap}
.c-pill .mono{color:inherit;display:inline;font-size:12px}
.seg{display:flex;gap:3px}
.seg i{width:5px;height:15px;border-radius:2px;background:rgb(255 255 255/.24);background:color-mix(in srgb,#fff 24%,transparent)}
.seg i.on{background:#fff}
.c-str{right:4%;top:450px;width:226px;rotate:-4deg;-webkit-mask-image:linear-gradient(#000 48%,transparent 96%);mask-image:linear-gradient(#000 48%,transparent 96%)}
.str{display:grid;grid-template-columns:1fr auto;gap:8px 12px;margin-top:10px;font-size:14.5px;font-weight:600;align-items:center}
.str span:nth-child(even){font:500 11.5px var(--mono);color:var(--muted)}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;background:var(--blue)}
.dot.b{background:#a9bbff;background:color-mix(in srgb,var(--blue) 45%,var(--card))}
.dot.f{background:var(--amber)}

.shot{position:relative;z-index:2;margin:64px auto 0;max-width:920px;border-radius:12px;border:1px solid var(--line);background:var(--card);box-shadow:0 40px 80px -30px rgb(30 50 140/.3),0 2px 8px rgb(0 0 0/.05);overflow:hidden}
.shot .bar{display:flex;gap:6px;align-items:center;padding:11px 14px;border-bottom:1px solid var(--line);background:var(--page);background:color-mix(in srgb,var(--page) 60%,var(--card))}
.shot .bar i{width:10px;height:10px;border-radius:50%;background:var(--line)}
.shot .bar span{margin:0 auto;font:11.5px var(--mono);color:var(--muted);padding:3px 40px;border-radius:99px;background:var(--page)}
.shot img{display:block;width:100%;height:auto}

/* marquee */
.marq-wrap{margin-top:110px;text-align:center;padding:0 16px}
.marq-wrap .marq{margin-left:-16px;margin-right:-16px}
.marq-wrap .mono{color:var(--muted);font-size:13px}
.marq{margin-top:26px;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.track{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 36px;padding:0 20px}
.track.dup{display:none}
.track li{display:flex;align-items:center;gap:9px;font:500 21px "Bricolage Grotesque",sans-serif;letter-spacing:-.03em;white-space:nowrap}
.track svg{width:19px;height:19px;color:var(--blue)}

/* sections */
.sec{margin-top:150px}
.head{max-width:40rem}
.eyebrow{font:12.5px var(--mono);color:var(--muted)}
h2,h3{letter-spacing:-.038em}
.hero h1{letter-spacing:-.05em}
h2{font-size:clamp(34px,4.7vw,60px);margin-top:12px}
.sub{max-width:34rem;margin-top:16px;font-size:18.5px;color:var(--muted)}
.ar{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--wash);background:color-mix(in srgb,var(--ink) 9%,transparent)}
.ar svg{width:15px;height:15px}

/* cover cards (sets) */
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:48px}
.cv{display:flex;flex-direction:column;border-radius:12px;background:var(--c);padding:16px 16px 18px;border:1px solid var(--line);border:1px solid color-mix(in srgb,var(--ink) 6%,transparent)}
.cv .pic{height:210px;border-radius:8px;background:var(--c);background:color-mix(in srgb,var(--c) 100%,var(--mix) 6%);display:grid;place-items:center;overflow:hidden}
.cv .pic img{height:78%;width:auto;filter:drop-shadow(0 16px 14px rgb(30 50 140/.2))}
.cv h3{font-size:27px;margin:22px 4px 0}
.cv ul{margin:14px 4px 0;display:grid;gap:5px;font-size:15.5px;color:var(--ink);color:color-mix(in srgb,var(--ink) 82%,transparent)}
.cv li::before{content:"+";font-family:var(--mono);margin-right:9px;opacity:.55}
.cv .chip{margin:18px 4px 0;align-self:flex-start;background:var(--card);background:color-mix(in srgb,var(--card) 55%,transparent);border-color:color-mix(in srgb,var(--ink) 10%,transparent)}
.cv .foot{display:flex;justify-content:space-between;align-items:center;margin:auto 4px 0;padding-top:18px;font-weight:600;font-size:15.5px}
.cv .chip+.foot{margin-top:22px}

/* tracks */
.tracks{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:44px}
.tk{position:relative;border-radius:12px;background:var(--c);padding:14px 14px 16px;border:1px solid var(--line);border:1px solid color-mix(in srgb,var(--ink) 6%,transparent);display:flex;flex-direction:column}
.folder{position:relative;margin-top:12px;aspect-ratio:1/1.02}
.folder::before{content:"";position:absolute;left:0;top:-12px;width:42%;height:16px;border-radius:7px 7px 0 0;background:var(--c);background:color-mix(in srgb,var(--c),var(--mix) 9%)}
.face{position:absolute;inset:0;border-radius:0 8px 8px 8px;overflow:hidden;background:var(--c);background:color-mix(in srgb,var(--c),var(--mix) 9%);padding:14px}
.p1 .face{background-image:repeating-linear-gradient(135deg,transparent 0 9px,var(--line) 9px 10px);background-image:repeating-linear-gradient(135deg,transparent 0 9px,color-mix(in srgb,var(--ink) 6%,transparent) 9px 10px)}
.p2 .face{background-image:radial-gradient(var(--line) 1.2px,transparent 1.6px);background-image:radial-gradient(color-mix(in srgb,var(--ink) 11%,transparent) 1.2px,transparent 1.6px);background-size:14px 14px}
.p3 .face{background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-image:linear-gradient(color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px);background-size:16px 16px}
.face b{position:relative;display:block;max-width:82%;font:600 clamp(20px,2.1vw,27px)/1.02 "Bricolage Grotesque",sans-serif;letter-spacing:-.045em}
.face img{position:absolute;right:-10%;bottom:-8%;width:52%;rotate:-9deg;filter:drop-shadow(0 10px 10px rgb(30 50 140/.22))}
.tk .chip{margin-top:14px;align-self:flex-start;background:var(--card);background:color-mix(in srgb,var(--card) 55%,transparent);border-color:color-mix(in srgb,var(--ink) 10%,transparent)}
.tk.own{background:transparent;border:1.5px dashed var(--line);border:1.5px dashed color-mix(in srgb,var(--ink) 28%,transparent)}
.tk.own .face{background:var(--wash);background:color-mix(in srgb,var(--blue) 9%,transparent);display:flex;flex-direction:column;justify-content:flex-end;gap:12px}
.tk.own .folder::before{background:var(--wash);background:color-mix(in srgb,var(--blue) 9%,transparent)}
.tk.own b{max-width:none;font-size:clamp(20px,2.1vw,27px)}
.goal{position:relative;font-size:13.5px;line-height:1.4;padding:9px 11px;border-radius:8px;background:var(--card);border:1px solid var(--line);color:var(--muted)}

/* tiles */
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:44px}
.tile{position:relative;display:flex;flex-direction:column;justify-content:flex-end;min-height:360px;border-radius:12px;background:var(--c);padding:20px;overflow:hidden}
.tile .meta{position:absolute;right:18px;top:16px;text-align:right;font-family:var(--mono);line-height:1.35}
.tile .meta b{display:block;font:600 14px var(--mono)}
.tile .meta span{font-size:11.5px;opacity:.75}
.tile img{position:absolute;left:50%;top:15%;width:54%;translate:-50% 0;filter:drop-shadow(0 18px 16px rgb(20 30 70/.22))}
.tile h3{font-size:34px;letter-spacing:-.05em}
.tile p{margin-top:4px;font-size:14.5px;line-height:1.35;max-width:15rem;padding-right:34px;color:var(--ink);color:color-mix(in srgb,var(--ink) 78%,transparent)}
.tile .go{position:absolute;right:16px;bottom:16px;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--card);background:color-mix(in srgb,var(--ink) 12%,transparent)}
.tile .go svg{width:17px;height:17px}

/* memory band */
.band{margin-top:150px;background:var(--deep);color:#f1f1f4;border-radius:20px;padding:84px 64px 70px;position:relative;overflow:hidden}
.band .glow{position:absolute;right:-200px;top:-260px;width:800px;height:800px;border-radius:50%;background:radial-gradient(closest-side,rgb(66 104 245/.5),transparent)}
.band h2{position:relative;max-width:17ch}
.band .eyebrow{position:relative;color:#9fb2ff}
.band .sub{position:relative;color:#b4b9ce}
.curve{position:relative;margin-top:40px}
.curve svg{width:100%;height:auto;overflow:visible}
.curve text{font:600 15px "Instrument Sans",ui-sans-serif,system-ui,sans-serif;fill:#b4b9ce}
.band img{position:absolute;right:70px;top:60px;width:210px;filter:drop-shadow(0 24px 30px rgb(0 0 0/.5))}

/* profile board */
.split{display:grid;grid-template-columns:1.05fr 1fr;gap:64px;align-items:center}
.board{position:relative;border-radius:14px;background-color:var(--cork);background-image:radial-gradient(rgb(0 0 0/.09) 1px,transparent 1.6px),radial-gradient(rgb(255 255 255/.07) 1px,transparent 1.6px);background-size:9px 9px,13px 13px;background-position:0 0,4px 5px;padding:56px 44px 150px;box-shadow:inset 0 0 0 1px rgb(0 0 0/.1),inset 0 2px 10px rgb(0 0 0/.12)}
.ex{position:absolute;left:16px;top:12px;z-index:2;padding:3px 10px;border-radius:99px;background:var(--card);color:var(--ink);box-shadow:0 2px 6px rgb(0 0 0/.18)}
.sheet{position:absolute;left:26px;right:34px;top:26px;bottom:48px;rotate:1.6deg;background-color:var(--sheet);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:18px 18px;box-shadow:0 8px 22px rgb(0 0 0/.18)}
.prof{position:relative;border:1px solid var(--line);border-radius:12px;background:var(--card);padding:26px 26px 24px;box-shadow:0 20px 40px -14px rgb(0 0 0/.35);rotate:-1.2deg}
.prof::before{content:"";position:absolute;left:50%;top:-10px;width:17px;height:17px;margin-left:-8px;border-radius:50%;background:var(--blue);box-shadow:0 3px 5px rgb(0 0 0/.35),inset -2px -2px 3px rgb(0 0 0/.25),inset 2px 2px 3px rgb(255 255 255/.35)}
.who{display:flex;align-items:center;gap:14px}
.who .av{flex:none;width:52px;height:52px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font:600 24px "Bricolage Grotesque","Instrument Sans",sans-serif}
.who b{display:block;font:600 23px "Bricolage Grotesque","Instrument Sans",sans-serif;letter-spacing:-.04em}
.who span{font-size:14px;color:var(--muted)}
.url{margin-left:auto;font:12.5px var(--mono);padding:6px 11px;border-radius:99px;background:var(--wash);color:var(--ink)}
.topic{display:grid;grid-template-columns:130px 1fr 66px;gap:14px;align-items:center;margin-top:15px;font-size:15px;font-weight:600}
.topic .t{height:9px;border-radius:99px;background:var(--wash)}
.topic .t i{display:block;height:100%;border-radius:99px;background:var(--blue)}
.topic.build .t i{opacity:.55}
.topic.fade .t i{background:var(--amber)}
.topic small{font:12px var(--mono);color:var(--muted);text-align:right}
.honest{margin-top:22px;padding:14px 16px;border-radius:10px;background:var(--wash);background:color-mix(in srgb,var(--wash) 70%,transparent);font-size:15.5px}
.stick{position:absolute;width:196px;padding:16px 16px 18px;color:var(--stickyink);background:var(--sticky);font:500 15.5px/1.35 "Instrument Sans",sans-serif;box-shadow:0 10px 18px -6px rgb(0 0 0/.4)}
.stick small{display:block;margin-bottom:6px;font:11.5px var(--mono);opacity:.7}
.s1{left:22px;bottom:18px;rotate:-4deg}
.s2{right:22px;bottom:30px;rotate:3deg;background:var(--sticky2)}
.s3{right:-6px;top:-40px;width:176px;rotate:5deg}
.ticks{margin-top:26px}
.ticks li{display:flex;gap:12px;margin-top:14px;font-size:18px}
.ticks li::before{content:"";flex:none;width:22px;height:22px;margin-top:3px;border-radius:50%;background:var(--blue) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 22 22'%3E%3Cpath d='M6 11.5l3.2 3.2L16 8' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}

/* final */
.ask{scroll-margin-top:96px;display:grid;grid-template-columns:1fr minmax(0,26rem);gap:64px;align-items:center}
.ask form{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:10px 26px 28px}
.ask label{display:block;margin:18px 0 7px;font-size:14.5px;font-weight:600}
.ask input:not([type=hidden]){width:100%;height:48px;padding:0 15px;border:1px solid var(--line);border-radius:12px;background:var(--page);color:var(--ink);font:inherit}
.ask input:focus-visible,.ask button:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.ask button{width:100%;height:50px;margin-top:24px;border:0;border-bottom:2px solid var(--edge);border-radius:10px;background:var(--blue);color:#fff;font:inherit;font-weight:700;font-size:16.5px;cursor:pointer}
.ask button:active{border-bottom-width:0}
.ask .hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.ask .fine{margin-top:14px;font-size:13.5px;color:var(--muted)}
.final{position:relative;margin-top:150px;border-radius:20px;background:var(--blue);color:#fff;padding:96px 40px;overflow:hidden;text-align:center}
.final .arc{position:absolute;left:50%;top:60%;width:1200px;height:1200px;margin-left:-600px;border-radius:50%;border:90px solid rgb(255 255 255/.1)}
.final h2{position:relative;margin:0 auto;font-size:clamp(40px,6.4vw,88px);max-width:12ch}
.final p{position:relative;margin:20px auto 0;max-width:30rem;font-size:20px;color:#fff}
.final .cta{position:relative;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:34px}
.final .btn{background:#fff;color:#15161b;border-color:#fff}
.final .btn.line{background:transparent;color:#fff;border-color:rgb(255 255 255/.55)}
.final img{position:absolute;width:180px;filter:drop-shadow(0 24px 26px rgb(0 0 40/.35))}
.final .a{left:6%;top:50px}.final .b{right:7%;bottom:40px;width:210px}

/* footer */
.foot-site{margin-top:120px;border-top:1px solid var(--line);padding:56px 0 48px}
.fg{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:40px}
.fg p{margin-top:14px;max-width:20rem;font-size:15px;color:var(--muted)}
.fg .fh{margin:0 0 14px;font:500 12.5px var(--mono);color:var(--muted)}
.fg li{margin-top:9px;font-size:15px}
.fg li a{text-decoration:underline;text-decoration-color:transparent;text-underline-offset:3px}
.fg li a:hover{text-decoration-color:currentColor}
.fg .small{margin-top:44px;grid-column:1/-1;font:12px var(--mono);color:var(--muted)}

/* motion, only when the visitor has not asked for less */
@media (prefers-reduced-motion:no-preference){
 html{scroll-behavior:smooth}
 .btn,.tile,.tk,.cv{transition:transform .18s ease,filter .18s ease}
 .btn:hover{transform:translateY(-1px)}
 .btn.blue:hover{filter:brightness(1.07)}
 .tile:hover,.tk:hover,.cv:hover{transform:translateY(-4px)}
 .pc{animation:bob 7s ease-in-out infinite}
 .c-note{animation-duration:8s;animation-delay:-2s}
 .c-cover{animation-duration:9s;animation-delay:-4s}
 .c-pill{animation-duration:6s;animation-delay:-1s}
 .c-str{animation-duration:8.5s;animation-delay:-5s}
 @keyframes bob{50%{translate:0 -12px}}
 .slot b{animation:swap 15s infinite both}
 .slot b:nth-child(2){animation-delay:3s}.slot b:nth-child(3){animation-delay:6s}.slot b:nth-child(4){animation-delay:9s}.slot b:nth-child(5){animation-delay:12s}
 @keyframes swap{0%{opacity:0;translate:0 .3em;filter:blur(5px)}3%,18%{opacity:1;translate:0 0;filter:blur(0)}21%,100%{opacity:0;translate:0 -.3em;filter:blur(5px)}}
 .marq .rail{display:flex;width:max-content;animation:scroll 60s linear infinite}
 .marq .track{flex:none;flex-wrap:nowrap;justify-content:flex-start;width:max-content;gap:0;padding:0}
 .marq .track li{margin-right:44px}
 .marq .track.dup{display:flex}
 .marq:hover .rail{animation-play-state:paused}
 @keyframes scroll{to{translate:-50% 0}}
 .band img,.final img{animation:bob 8s ease-in-out infinite}
 .final .b{animation-delay:-3s}
}

@media (max-width:1180px){
 .cards{position:static;display:flex;justify-content:center;gap:14px;margin:40px auto 0;padding:0 16px;flex-wrap:wrap}
 .pc{position:relative;inset:auto;translate:none;animation:none}
 .c-review{rotate:-3deg;width:236px}.c-pill{rotate:2deg}
 .c-note,.c-cover,.c-str{display:none}
 .hero{min-height:0;padding-top:64px}
 .tracks,.tiles{grid-template-columns:repeat(2,1fr)}
}
@media (max-width:900px){
 .ask{grid-template-columns:1fr;gap:28px}
 .wrap{padding:0 16px}
 .sec{margin-top:100px}
 .grid3,.split{grid-template-columns:1fr}
 .split{gap:48px}
 .band,.final{margin-top:100px;padding:54px 22px;border-radius:16px}
 .band img{position:relative;right:auto;top:auto;width:120px;display:block;margin:0 0 12px}
 .curve text{font-size:40px}.curve .mh{display:none}
 .final img{display:none}
 .fg{grid-template-columns:1fr 1fr}.fg>div:first-child{grid-column:1/-1}
 .nav .brand{font-size:20px}
}
@media (max-width:560px){
 .hero{padding-top:40px}
 .hero h1{margin-top:22px}
 .hero .lede{font-size:17.5px}
 .hero .cta .btn.big{width:100%}
 .c-pill{display:none}.c-review{width:100%;max-width:300px}
 .shot{margin-top:40px}
 .shot .bar span{display:none}
 .tracks,.tiles{gap:10px}
 .tk{padding:10px 10px 12px}
 .tk .chip{font-size:10.5px;padding:0 8px;height:24px}
 .face{padding:10px}
 .tile{min-height:290px;padding:14px}
 .tile img{top:28%;width:44%}
 .tile h3{font-size:25px}
 .tile p{font-size:13px}
 .tile .meta{right:12px;top:12px}
 .tile .go{width:30px;height:30px;right:10px;bottom:10px}
 .tile .go svg{width:14px;height:14px}
  .nav-r .btn{height:36px;padding:0 13px;font-size:14px}
 .board{padding:40px 14px 150px}
 .sheet{left:10px;right:14px}
 .prof{padding:18px 16px}
 .topic{grid-template-columns:96px 1fr 58px;gap:10px;font-size:14px}
 .url{display:none}
 .s3{display:none}
 .stick{width:158px;font-size:14px;padding:12px}
 .s1{left:10px}.s2{right:10px}
}
`;

const EXTRA_CSS = `
.sec.try .head.c{max-width:none;text-align:center;margin-inline:auto}
.sec.try .head.c .sub{margin-inline:auto}
.try{scroll-margin-top:70px}
.sec.try{margin-top:28px}
.shot.big{margin:56px auto 0;max-width:1040px}
.cap{margin-top:14px;text-align:center;font:12.5px var(--mono);color:var(--muted)}
.feat{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:56px;align-items:center;margin-top:130px}
.feat.flip{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
.feat.flip .ft{order:2}
.feat .shot{margin:0;max-width:none}
.feat .ticks li{font-size:17px}
.tz{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:44px}
.tz-c{display:flex;flex-direction:column;gap:6px;padding:22px;border-radius:12px;background:var(--card);border:1px solid var(--line)}
.tz-c.rec{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue)}
.tz-c b{font:600 22px "Bricolage Grotesque",sans-serif;letter-spacing:-.04em}
.tz-p{font:500 44px/1.05 "Bricolage Grotesque",sans-serif;letter-spacing:-.05em}
.tz-p small{font:500 15px "Instrument Sans",sans-serif;letter-spacing:0;color:var(--muted)}
.tz-s{font-size:15px;color:var(--muted)}
.tz-more{margin-top:28px}
.hero .cta .btn.blue{box-shadow:0 8px 24px -8px var(--blue)}
@media (max-width:900px){
 .feat,.feat.flip{grid-template-columns:1fr;gap:28px;margin-top:90px}
 .feat.flip .ft{order:0}
 .tz{grid-template-columns:repeat(2,1fr)}
}
@media (max-width:760px){.nav-l{display:none}}
@media (max-width:560px){
 .tz{grid-template-columns:1fr}
 .tz-more .btn{width:100%}
 .hero{padding-bottom:40px}
}
`;

/** Everything the landing page and the pricing page share: look, nav, footer, sample set. */
export const SITE_CSS = BASE_SITE_CSS + SAMPLE_CSS + EXTRA_CSS;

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

const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BOOK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 17a3 3 0 0 1 3-3h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;

const SUBJECTS = ["Python", "SQL", "Linear algebra", "Calculus", "Statistics", "Machine learning", "Git", "Algorithms", "Economics", "JavaScript", "Deep learning"];

/** The eleven ready-made tracks; the counts are the section counts in courses/library/*.json. */
const TRACKS: Array<{ name: string; chip: string; tint: string; book: string; pat: number }> = [
	{ name: "Python", chip: "24 sections", tint: "sky", book: "cobalt", pat: 1 },
	{ name: "JavaScript", chip: "22 sections", tint: "butter", book: "sun", pat: 2 },
	{ name: "SQL", chip: "22 sections", tint: "rose", book: "coral", pat: 3 },
	{ name: "Git", chip: "22 sections", tint: "sage", book: "mint", pat: 1 },
	{ name: "Classic algorithm problems", chip: "33 problems", tint: "lilac", book: "violet", pat: 2 },
	{ name: "Linear algebra", chip: "17 sections", tint: "mint", book: "mint", pat: 3 },
	{ name: "Calculus", chip: "11 sections", tint: "peach", book: "coral", pat: 1 },
	{ name: "Statistics", chip: "18 sections", tint: "sand", book: "sun", pat: 2 },
	{ name: "Machine learning", chip: "85 sections", tint: "sky", book: "violet", pat: 3 },
	{ name: "Dive into Deep Learning", chip: "189 sections", tint: "rose", book: "cobalt", pat: 1 },
	{ name: "Economics", chip: "124 sections", tint: "butter", book: "mint", pat: 2 },
];

const SETS: Array<[string, string, string, string, string[], string, string]> = [
	["rose", "cards", "Bring it back", "Warm up", ["Reviews of what you finished earlier", "At most a third of your time", "Answers first, then the check"], "about 5 min", "Warm up"],
	["butter", "book", "Learn one thing well", "Learn", ["One new section, in order", "A tutor that explains and asks", "It waits for you to think"], "about 15 min", "Learn"],
	["sky", "dumbbell", "Try it yourself", "Practise", ["Three problems on the last section", "Hints when you are stuck", "Never the spoiler"], "about 10 min", "Practise"],
];

export type Signups = "invite" | "open" | "closed";

export interface SiteOptions {
	sourceUrl?: string;
	signups?: Signups;
	/** RENFY_PRICING=on: show the pricing link and the teaser. */
	pricing?: boolean;
	/** Whether a new member starts on the free trial (the default plan). */
	trial?: boolean;
}

/** The one call to action, worded for how people can join. `page` is where the link is shown, so "#request" works. */
export function primaryCta(opts: SiteOptions, page: "landing" | "pricing" = "landing"): { href: string; label: string; short: string } {
	const trial = opts.trial !== false;
	if (opts.signups === "open") return { href: "/auth/join", label: trial ? "Start the free trial" : "Create an account", short: trial ? "Free trial" : "Join" };
	if (opts.signups === "closed") return { href: "/auth/sign-in", label: "Sign in", short: "Sign in" };
	return { href: page === "landing" ? "#request" : "/#request", label: "Ask for an invite", short: "Ask for an invite" };
}

/** A real app screenshot (sample data), light or dark to match the visitor. Names are on the gateway's /site list. */
export function appShot(name: string, alt: string): string {
	return `<picture><source media="(prefers-color-scheme:dark)" srcset="/site/app-${name}-dark.webp"><img src="/site/app-${name}-light.webp" width="1280" height="800" loading="lazy" alt="${esc(alt)}"></picture>`;
}

export function siteNav(opts: SiteOptions, page: "landing" | "pricing" = "landing"): string {
	const open = opts.signups === "open";
	const home = page === "landing" ? "" : "/";
	const links = [`<a href="${home}#try">Try one set</a>`, `<a href="${home}#day">How it works</a>`, ...(opts.pricing ? [`<a href="/pricing"${page === "pricing" ? ` aria-current="page"` : ""}>Pricing</a>`] : [])].join("");
	return `<header class="top"><div class="wrap nav">
 <a class="brand" href="/" aria-label="Renfy home">${LOGO_SVG}Renfy</a>
 <nav class="nav-l" aria-label="Main">${links}</nav>
 <div class="nav-r"><a class="btn pill-o" href="/auth/sign-in">Sign in</a><a class="btn pill-o blue" href="/auth/join">${open ? "Join" : "I have an invite"}</a></div>
</div></header>`;
}

export function siteFooter(opts: SiteOptions): string {
	const open = opts.signups === "open";
	const src = safeSourceUrl(opts.sourceUrl);
	const sourceLi = src ? `<li><a href="${esc(src)}">Source code</a></li>` : "";
	return `<footer class="foot-site"><div class="wrap"><div class="fg">
 <div><a class="brand" href="/" aria-label="Renfy home">${LOGO_SVG}Renfy</a><p>A gym for thinking and learning. Three sets a day. What you learn stays.</p></div>
 <div><p class="fh">Renfy</p><ul><li><a href="/#try">Try one set</a></li>${opts.pricing ? `<li><a href="/pricing">Pricing</a></li>` : ""}<li><a href="/auth/sign-in">Sign in</a></li><li><a href="/auth/join">${open ? "Create an account" : "Join with an invite"}</a></li></ul></div>
 <div><p class="fh">About</p><ul><li>Open source (AGPL-3.0)</li>${sourceLi}</ul></div>
</div></div></footer>`;
}

export function siteHead(title: string, description: string, css: string): string {
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta name="color-scheme" content="light dark">
${FAVICON_LINK}
<style>${css}</style></head>`;
}

const FEATS: Array<{ shot: string; alt: string; eyebrow: string; title: string; sub: string; ticks: string[]; flip?: boolean }> = [
	{
		shot: "finish", alt: "The set-complete panel after a lesson: what you finished, your takeaway, your week, and a button to the next set.",
		eyebrow: "Spaced reviews", title: "Every set ends with a way back.",
		sub: "Finish a lesson and Renfy books it to return after 1, 3, 7, 14, 30 and 60 days, each time as a short check just before it would fade.",
		ticks: ["A calm finish, never a lecture", "The next set is one tap away", "Reviews fill the start of each day"],
	},
	{
		shot: "notebook", alt: "The Notebook page: every takeaway you wrote, newest first, with a search box and one filter for each track.",
		eyebrow: "Takeaways and recall", title: "Say it in your own words.",
		sub: "End a section with a one-line takeaway. Every one lands in your notebook, and comes back in your reviews and in short recall drills, so you remember your own words instead of rereading.",
		ticks: ["Searchable, and filtered by track", "Recall first, then check", "Yours to download any time"], flip: true,
	},
	{
		shot: "progress", alt: "The Progress page: this week against your goal, a 26 week calendar and each track's pace.",
		eyebrow: "Your week in review", title: "See what held up, and what is fading.",
		sub: "A weekly goal you set, a calendar of the last 26 weeks, and each track's pace and finish estimate. Time is an honest estimate, never padded.",
		ticks: ["No badges, no levels", "Outside study counts too: log it", "Private unless you share"],
	},
];

function pricingTeaser(): string {
	const cards = PLAN_FACTS.map((p) => `<li class="tz-c${p.recommended ? " rec" : ""}">
   <b>${esc(p.name)}</b>
   <span class="tz-p">${p.monthly === 0 ? "Free" : `$${p.monthly}`}<small>${p.monthly === 0 ? " for 7 days" : " a month"}</small></span>
   <span class="tz-s">${esc(p.sessions)}</span>
  </li>`).join("");
	return `<section class="sec" id="prices" aria-labelledby="tz-h">
 <div class="head"><p class="eyebrow">Simple prices</p><h2 id="tz-h">Try it free first.</h2>
 <p class="sub">Start with a 7-day trial, about four half-hour sessions. Then pick the pace that suits you.</p></div>
 <ul class="tz">${cards}</ul>
 <p class="tz-more"><a class="btn big blue" href="/pricing">See pricing</a></p>
</section>`;
}

export function landingPage(opts: SiteOptions = {}): string {
	const open = opts.signups === "open";
	const cta = primaryCta(opts);
	const marqueeItems = SUBJECTS.map((s) => `<li>${BOOK}${esc(s)}</li>`).join("");
	const setCards = SETS.map(([tint, img, title, , lines, chip, foot]) => `
  <article class="cv" style="--c:var(--t-${tint})">
   <div class="pic"><img src="/site/${img}.webp" width="${img.startsWith("kettlebell") ? 256 : 400}" height="${img.startsWith("kettlebell") ? 256 : 400}" alt=""></div>
   <h3>${title}</h3>
   <ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul>
   <span class="chip">${chip}</span>
   <div class="foot"><span>${foot}</span><span class="ar">${ARROW}</span></div>
  </article>`).join("");
	const trackCards = TRACKS.map((t) => `
  <div class="tk p${t.pat}" style="--c:var(--t-${t.tint})">
   <div class="folder"><div class="face"><b>${esc(t.name)}</b><img src="/site/book-closed-${t.book}.webp" width="400" height="400" alt=""></div></div>
   <span class="chip">${t.chip}</span>
  </div>`).join("");
	const feats = FEATS.map((f) => `
<section class="feat${f.flip ? " flip" : ""}" aria-label="${esc(f.eyebrow)}">
 <div class="ft"><p class="eyebrow">${esc(f.eyebrow)}</p><h2>${esc(f.title)}</h2><p class="sub">${esc(f.sub)}</p>
 <ul class="ticks">${f.ticks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
 <div class="shot"><div class="bar"><i></i><i></i><i></i></div>${appShot(f.shot, f.alt)}</div>
</section>`).join("");
	const ask = opts.signups === "invite"
		? `<section class="sec ask" id="request" aria-labelledby="ask-h">
 <div><p class="eyebrow">No invite yet?</p><h2 id="ask-h">Ask for a place.</h2><p class="sub">Leave your email and what you want to learn. The person who runs Renfy reads every request and sends invite links themself, so it can take a few days.</p></div>
 <form method="post" action="/auth/request-invite">${requestFields({ ids: "lrq" })}<button type="submit">Request an invite</button><p class="fine">Nothing is sent to your email until you get a link.</p></form>
</section>`
		: "";
	const noteEnd = open ? (opts.trial !== false ? "Start with a 7-day free trial." : "Join in a minute.") : opts.signups === "invite" ? `Invite only for now. <a href="#request">Ask for one.</a>` : "Invite only for now.";
	const secondary = open || opts.signups === "closed" ? `<a class="btn text big" href="/auth/sign-in"><span>Sign in</span></a>` : `<a class="btn text big" href="${cta.href}"><span>${cta.label}</span></a>`;
	const body = `
${siteNav(opts)}

<main>
<section class="hero">
 <div class="in">
  <span class="pill"><i></i>A gym for thinking and learning</span>
  <h1>Three sets a day.<br><em>What you learn stays.</em></h1>
  <p class="lede">Renfy turns anything you want to learn into a short daily workout, with a patient tutor beside you and a memory that won't let it fade.</p>
  <div class="cta"><a class="btn blue big" href="#try">Try one set</a>${secondary}</div>
  <p class="note">No sign-up to try. ${noteEnd}</p>
 </div>
 <div class="cards" aria-hidden="true">
  <div class="pc c-review"><span class="mono">Review · Linear algebra 2.3</span><p>Why does a determinant of zero mean the matrix flattens space?</p><div class="rrow"><span class="chip">Show answer</span><span class="mono">due today</span></div></div>
  <div class="pc c-note"><span class="mono">Your takeaway · Python 1.4</span><p>A dict is a shelf of labelled boxes. I look things up by label, not by position.</p></div>
  <div class="pc c-cover"><div class="mini"><b>SQL</b><img src="/site/book-closed-coral.webp" width="400" height="400" alt=""></div></div>
  <div class="pc c-pill"><span class="mono">Set 2 of 3</span><span class="seg"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><i></i></span><span class="mono">18 of 25 min</span></div>
  <div class="pc c-str"><span class="mono">Strength</span><div class="str"><span><i class="dot"></i>Linear algebra</span><span>Solid</span><span><i class="dot b"></i>Probability</span><span>Building</span><span><i class="dot f"></i>SQL joins</span><span>Fading</span></div></div>
 </div>
</section>

<div class="wrap">
<section class="sec try" id="try" aria-labelledby="try-h">
 <div class="head c"><p class="eyebrow">Try one set</p>
 <h2 id="try-h">Feel it in a minute.</h2>
 <p class="sub">Learn one idea, answer one question, then recall it. That is a set. No sign-up, nothing to install.</p></div>
 ${sampleSetHtml({ href: cta.href, label: cta.label })}
</section>

<section class="sec" id="day">
 <div class="head"><p class="eyebrow">How a day works</p>
 <h2>Three sets. Then you're done.</h2>
 <p class="sub">No endless feed and no guilt. Renfy plans today's session for the time you have, and tells you when to stop.</p></div>
 <div class="grid3">${setCards}
 </div>
 <div class="shot big"><div class="bar"><i></i><i></i><i></i><span>Today</span></div>${appShot("today", "Renfy's Today page: a three-set workout with a warm-up, a lesson and practice.")}</div>
 <p class="cap">Screenshots on this page use sample data.</p>
</section>

<div class="band" id="stick">
 <div class="glow"></div>
 <img src="/site/stopwatch.webp" width="400" height="400" alt="">
 <p class="eyebrow">What makes it stick</p>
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
${feats}

<section class="sec" id="tracks">
 <div class="head"><p class="eyebrow">Tracks for any subject</p>
 <h2>Pick a track, or have one built.</h2>
 <p class="sub">Start from one of eleven ready-made tracks, paste a reading list you already have, or tell the tutor your goal and it designs a plan from the best free material on the web.</p></div>
 <div class="tracks">${trackCards}
  <div class="tk own p3">
   <div class="folder"><div class="face"><b>Or have one built</b><div class="goal">“Understand transformers well enough to build one”</div></div></div>
   <span class="chip">your goal</span>
  </div>
 </div>
</section>

<div class="marq-wrap">
 <p class="mono">Ready-made tracks, or have one built for your goal</p>
 <div class="marq"><div class="rail"><ul class="track">${marqueeItems}</ul><ul class="track dup" aria-hidden="true">${marqueeItems}</ul></div></div>
</div>

<section class="sec">
 <div class="split">
  <div class="board">
   <span class="ex mono">Example profile</span><div class="sheet"></div>
   <div class="prof">
    <div class="who"><div class="av">M</div><div><b>Maya</b><span>Training here since March 2026</span></div><span class="url">@maya</span></div>
    <div class="topic"><span>Linear algebra</span><div class="t"><i style="width:88%"></i></div><small>Solid</small></div>
    <div class="topic"><span>Python</span><div class="t"><i style="width:76%"></i></div><small>Solid</small></div>
    <div class="topic build"><span>Probability</span><div class="t"><i style="width:52%"></i></div><small>Building</small></div>
    <div class="topic fade"><span>SQL joins</span><div class="t"><i style="width:34%"></i></div><small>Fading</small></div>
    <p class="honest">When Maya says she's very sure, she is right about 9 times in 10.</p>
   </div>
   <div class="stick s3"><small>Takeaway · Python</small>A dict is a shelf of labelled boxes.</div>
   <div class="stick s1"><small>Takeaway · Maths</small>A matrix is a machine that moves space.</div>
   <div class="stick s2"><small>Takeaway · SQL</small>A join lines up rows that share a key.</div>
  </div>
  <div>
   <p class="eyebrow">A profile that can't be faked</p>
   <h2>Show what you actually know.</h2>
   <p class="sub">Here is what an example profile looks like. Not badges or streak counts. Your public page shows what you know today, how well it has held up, and how honest your confidence is.</p>
   <ul class="ticks"><li>Strength comes from reviews you really passed.</li><li>What you stop practising visibly fades.</li><li>Private until you switch it on, and you choose what shows.</li></ul>
  </div>
 </div>
</section>

${opts.pricing ? pricingTeaser() : ""}
${ask}
<div class="final">
 <div class="arc"></div>
 <img class="a" src="/site/kettlebell-sun.webp" width="256" height="256" alt=""><img class="b" src="/site/dumbbell.webp" width="400" height="400" alt="">
 <h2>Your first set is waiting.</h2>
 <p>Fifteen minutes today is enough to start.</p>
 <div class="cta"><a class="btn big" href="${cta.href}">${cta.label}</a><a class="btn big line" href="#try">Try one set</a></div>
</div>
</div>
</main>

${siteFooter(opts)}
`;
	return `${siteHead(TITLE, DESCRIPTION, SITE_CSS)}
<body>${body}</body></html>`;
}
