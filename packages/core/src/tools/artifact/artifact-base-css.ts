/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * Base theme injected into every published artifact. Bare semantic HTML reads
 * as a sober report without page CSS: neutral ink, one accent for links and
 * focus, and status hues only on dots, rules and diff lines. Every rule is
 * wrapped in :where() (zero specificity), so any page rule for the same
 * property wins. Component classes carry the o1- prefix because pages written
 * for games or dashboards often use names like .card or .status themselves.
 * Only text blocks that sit directly in the page flow get the reading column,
 * so a page's own wrapper div, canvas or overlay keeps its full width.
 */
export const ARTIFACT_BASE_CSS = `:where(:root){color-scheme:light dark;
--o1-bg:light-dark(#fafafa,#0b0b0c);--o1-surface:light-dark(#fff,#141416);
--o1-ink:light-dark(#171717,#ededed);--o1-ink-2:light-dark(#4d4d4d,#a3a3a3);--o1-muted:light-dark(#8f8f8f,#737373);
--o1-edge:light-dark(#e6e6e6,#262628);--o1-edge-strong:light-dark(#c9c9c9,#3a3a3d);
--o1-accent:light-dark(#0057ff,#6b97ff);
--o1-ok:light-dark(#1a7f37,#3fb950);--o1-warn:light-dark(#9a6700,#d29922);--o1-bad:light-dark(#cf222e,#f85149);
--o1-sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
--o1-mono:ui-monospace,SFMono-Regular,"Cascadia Mono","Segoe UI Mono",Menlo,Consolas,monospace;
--o1-measure:760px;--o1-wide:1080px}
:where(:root[data-theme=light]){color-scheme:light}:where(:root[data-theme=dark]){color-scheme:dark}
:where(*,*::before,*::after){box-sizing:border-box}
:where(html){-webkit-text-size-adjust:100%}
:where(body){margin:0;padding:clamp(28px,5vw,64px) max(5vw,16px) 96px;background:var(--o1-bg);color:var(--o1-ink);font:16px/1.6 var(--o1-sans);-webkit-font-smoothing:antialiased;overflow-wrap:break-word}
:where(figure,blockquote){margin-inline:0}
:where(:is(body,body>main,body>article)>:is(header,footer,nav,section,h1,h2,h3,h4,h5,h6,p,ul,ol,dl,table,pre,blockquote,figure,details,aside,hr,form,address,.o1-lede,.o1-meta,.o1-stats,.o1-grid,.o1-diff,.o1-scroll)){max-width:var(--o1-measure);margin-inline:auto}
:where(.o1-wide){max-width:var(--o1-wide)}
:where(img,svg,video,canvas){max-width:100%;height:auto}
::selection{background:color-mix(in srgb,var(--o1-accent) 22%,transparent)}
:where(h1,h2,h3,h4){margin-block:0;color:var(--o1-ink);text-wrap:balance}
:where(h1){font-size:clamp(30px,4.2vw,40px);line-height:1.1;font-weight:500;letter-spacing:-.03em}
:where(h2){font-size:22px;line-height:1.3;font-weight:500;letter-spacing:-.015em}
:where(h3){font-size:17px;line-height:1.4;font-weight:600;letter-spacing:-.01em}
:where(h4){font-size:15px;font-weight:600}
:where(:is(body,main,article,section)>h2){margin-top:56px;padding-top:20px;border-top:1px solid var(--o1-edge)}
:where(:is(body,main,article,section)>h3){margin-top:32px}
:where(:is(body,main,article,section)>h4){margin-top:24px}
:where(p,ul,ol,dl,table,pre,blockquote,figure,details,aside,.o1-diff,.o1-stats,.o1-grid,.o1-scroll){margin-block:16px 0}
:where(h2+*,h3+*,h4+*){margin-top:10px}
:where(p){text-wrap:pretty}
:where(.o1-lede){margin-top:14px;font-size:18px;line-height:1.55;color:var(--o1-ink-2)}
:where(.o1-meta){display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:18px;font-size:13px;color:var(--o1-muted)}
:where(.o1-muted){color:var(--o1-muted)}
:where(small){font-size:13px}
:where(strong,b){font-weight:600}
:where(a){color:var(--o1-accent);text-decoration-thickness:1px;text-underline-offset:2px}
:where(a:hover){text-decoration-thickness:2px}
:where(:focus-visible){outline:2px solid var(--o1-accent);outline-offset:2px;border-radius:2px}
:where(ul,ol){padding-left:1.3em}
:where(li+li){margin-top:4px}
:where(li)::marker{color:var(--o1-muted)}
:where(.o1-checklist){list-style:none;padding-left:0}
:where(.o1-checklist li){position:relative;padding-left:28px}
:where(.o1-checklist li)::before{content:"";position:absolute;left:0;top:.3em;width:16px;height:16px;border:1.5px solid var(--o1-edge-strong);border-radius:4px}
:where(.o1-checklist li.done){color:var(--o1-ink-2)}
:where(.o1-checklist li.done)::before{border-color:var(--o1-ink);background:var(--o1-ink)}
:where(.o1-checklist li.done)::after{content:"";position:absolute;left:6px;top:calc(.3em + 3px);width:4px;height:8px;border:solid var(--o1-bg);border-width:0 2px 2px 0;transform:rotate(45deg)}
:where(table){width:100%;border-collapse:collapse;font-size:14px;line-height:1.45;font-variant-numeric:tabular-nums}
:where(th){padding:8px 12px;border-bottom:1px solid var(--o1-edge-strong);text-align:left;font-size:13px;font-weight:500;color:var(--o1-ink-2);white-space:nowrap}
:where(td){padding:10px 12px;border-bottom:1px solid var(--o1-edge);vertical-align:top}
:where(table:not([class]) :is(th,td):first-child){padding-left:0}
:where(table:not([class]) :is(th,td):last-child){padding-right:0}
:where(.o1-num){text-align:right;white-space:nowrap}
:where(caption){caption-side:bottom;padding-top:8px;text-align:left;font-size:13px;color:var(--o1-muted)}
:where(.o1-scroll){overflow-x:auto}
:where(code,kbd,samp,pre,.o1-diff){font-family:var(--o1-mono)}
:where(:not(pre)>code){padding:.1em .35em;border-radius:4px;background:color-mix(in srgb,var(--o1-ink) 6%,transparent);font-size:.875em}
:where(pre,.o1-diff){padding:14px 16px;border:1px solid var(--o1-edge);border-radius:6px;background:var(--o1-surface);font-size:13.5px;line-height:1.6;overflow-x:auto;tab-size:2}
:where(pre code){font-size:inherit}
:where(kbd){padding:0 .4em;border:1px solid var(--o1-edge-strong);border-bottom-width:2px;border-radius:4px;background:var(--o1-surface);font-size:.8em}
:where(.o1-code figcaption){padding:8px 16px;border:1px solid var(--o1-edge);border-bottom:0;border-radius:6px 6px 0 0;font:12.5px/1.4 var(--o1-mono);color:var(--o1-ink-2)}
:where(.o1-code>:not(figcaption)){margin:0;border-radius:0 0 6px 6px}
:where(.o1-diff>*){display:block;margin-inline:-16px;padding-inline:16px;white-space:pre}
:where(.o1-diff .add){background:color-mix(in srgb,var(--o1-ok) 11%,transparent)}
:where(.o1-diff .del){background:color-mix(in srgb,var(--o1-bad) 11%,transparent)}
:where(.o1-diff .add)::before{content:"+ ";color:var(--o1-ok)}
:where(.o1-diff .del)::before{content:"- ";color:var(--o1-bad)}
:where(.o1-diff .ctx)::before{content:"  "}
:where(.o1-diff .ctx){color:var(--o1-ink-2)}
:where(.o1-callout,blockquote){padding:2px 0 2px 16px;border-left:2px solid var(--o1-edge-strong);color:var(--o1-ink-2)}
:where(.o1-callout>strong:first-child){display:block;margin-bottom:2px;color:var(--o1-ink)}
:where(.o1-callout>:last-child,blockquote>:last-child){margin-bottom:0}
:where(.o1-callout>p:first-child,blockquote>p:first-child){margin-top:0}
:where(.o1-callout[data-kind=note]){border-color:var(--o1-accent)}
:where(.o1-callout[data-kind=success]){border-color:var(--o1-ok)}
:where(.o1-callout[data-kind=warning]){border-color:var(--o1-warn)}
:where(.o1-callout[data-kind=danger]){border-color:var(--o1-bad)}
:where(.o1-status){display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 9px 0 8px;border:1px solid var(--o1-edge);border-radius:999px;background:var(--o1-surface);font-size:12.5px;font-weight:500;line-height:1;color:var(--o1-ink);white-space:nowrap;vertical-align:1px}
:where(.o1-status)::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--o1-muted)}
:where(.o1-status[data-state=ok])::before{background:var(--o1-ok)}
:where(.o1-status[data-state=warn])::before{background:var(--o1-warn)}
:where(.o1-status[data-state=fail])::before{background:var(--o1-bad)}
:where(.o1-status[data-state=running])::before{background:var(--o1-accent)}
:where(.o1-status[data-state=pending])::before{background:none;box-shadow:inset 0 0 0 1.5px var(--o1-muted)}
:where(.o1-stats){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));padding:0;border:1px solid var(--o1-edge);border-radius:2px;background:var(--o1-surface);overflow:hidden}
:where(.o1-stats>*){margin:-1px 0 0 -1px;padding:17px 20px 16px 21px;border-top:1px solid var(--o1-edge);border-left:1px solid var(--o1-edge)}
:where(.o1-stats b){display:block;font-size:28px;line-height:1.2;font-weight:500;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
:where(.o1-stats span){display:block;margin-top:2px;font-size:13px;color:var(--o1-ink-2)}
:where(.o1-stats small){display:block;margin-top:6px;font-size:12px;color:var(--o1-muted)}
:where(.o1-grid){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px}
:where(.o1-card){padding:20px;border:1px solid var(--o1-edge);border-radius:2px;background:var(--o1-surface)}
:where(.o1-card>:first-child){margin-top:0}
:where(details){border-block:1px solid var(--o1-edge)}
:where(details+details){margin-top:-1px}
:where(summary){padding:12px 0;cursor:pointer;font-weight:500;list-style:none}
:where(summary)::-webkit-details-marker{display:none}
:where(summary)::before{content:"";display:inline-block;width:6px;height:6px;margin:0 12px 2px 2px;border-right:1.5px solid var(--o1-muted);border-bottom:1.5px solid var(--o1-muted);transform:rotate(-45deg);transition:transform .15s}
:where(details[open]>summary)::before{transform:rotate(45deg)}
:where(details>:last-child){margin-bottom:16px}
:where(dl){display:grid;grid-template-columns:minmax(0,10em) minmax(0,1fr);gap:8px 20px;font-size:15px}
:where(dt){color:var(--o1-ink-2)}
:where(dd){margin:0}
:where(hr){margin-block:40px;border:0;border-top:1px solid var(--o1-edge)}
:where(figcaption){margin-top:8px;font-size:13px;color:var(--o1-muted)}
@media (max-width:600px){:where(table){display:block;overflow-x:auto}:where(dl){grid-template-columns:1fr;gap:2px}:where(dd+dt){margin-top:10px}}
@media (prefers-reduced-motion:reduce){:where(summary)::before{transition:none}}
@media print{:where(:root,:root[data-theme]){color-scheme:light}:where(body){padding:0;background:#fff}:where(pre,.o1-card,.o1-stats,.o1-diff,table){break-inside:avoid}}
`;
