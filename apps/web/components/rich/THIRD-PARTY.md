# Rich code blocks: third-party software

Renfy's lesson code blocks adapt the LearnHarness plugin "Rich code blocks" (AGPL-3.0-only, the same licence as Renfy).
The SVG rebuilding in `lib/rich-svg.ts` keeps that plugin's allowlist approach, in a shorter form. The rendering
calls in `lib/rich-render.ts` follow the plugin's.

Libraries, installed from npm, MIT licensed:

- smiles-drawer 2.4.1, Daniel Probst and the Reymond Group, University of Berne. https://github.com/reymond-group/smilesDrawer
- abcjs 6.7.2, Paul Rosen, Gregory Dyke and contributors. https://github.com/paulrosen/abcjs

Not included: the plugin's TikZ renderer (isomorphic-tikzjax, LPPL-1.3c, with a WebAssembly TeX engine and BaKoMa
fonts). TikZ blocks stay readable code.
