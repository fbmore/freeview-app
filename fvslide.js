/* FreeView custom slides: the cover and Magic slides, drawn the same way in the app and on the web.
 *
 * FV.render(element, spec) fills `element` with the slide. `spec` is fully resolved (no lookups):
 *   kind: 'cover' | 'text'
 *   title, subtitle, body (Markdown; rendered with marked + DOMPurify when present)
 *   background: image URL (cover), images: [URL] (text slide, up to 4)
 *   shader: 'aurora' | 'mesh' | 'waves' | 'glow' | 'confetti' | 'mosaic' | 'dither' | 'grain' | 'halftone' | 'lava' |
 *   'plasma' | 'papercut' | 'caustics' instead of a picture: a slow moving background in the theme's
 *   own colours (its background, accent and text colour), as Live Stage's backdrops are. Still with Reduce
 *   Motion or spec.still (a picture of the slide); one WebGL context draws every slide's on the page.
 *   logo: URL, person: { name, role, photo: URL }, contacts: [{ label, value, href }]
 *   qr: false to turn off the QR codes made from the web addresses in the text (a cover shows the first;
 *   a Magic slide up to four, side by side)
 *   buttons: [{ label, url }] buttons under the text (above any QR codes), each opening its address
 *   theme: { mode, background, foreground, accent, font, align, titleScale, bodyScale, radius }
 *   align: 'left' | 'center' to override the theme's alignment for this slide
 *   split: 0.3–0.6, the text's share of a Magic slide with text beside pictures (its width; its height
 *   above them on a tall screen). Without it the text takes what it needs: at most 30% when there's
 *   little of it, 40% for more, half for a lot, and on a tall screen its own height.
 * A Magic slide (kind 'text') lays itself out from what it has:
 *   text only → the title is the hero (the text sets smaller when there's a lot of it, and text with
 *   no title reads as a quote); pictures only → the grid takes the whole slide; a title and pictures
 *   → the title above the grid; text and pictures → text beside the pictures (above on a tall screen).
 * Sizes use container units, so a slide scales with whatever box it's drawn in. Drawn full screen, the
 * background bleeds to the edges but the logo, text, person and QR code keep clear of the notch, Dynamic
 * Island and home indicator (the page needs viewport-fit=cover; a box away from the edges has no insets).
 * The app sets --safe-top/right/bottom/left from the screen, where env() reads 0 inside its viewer.
 *   videos: [URL | null] beside images: the video or audio a picture was made from, played when it's opened
 *   downloads: [{ name, size, href } | null] beside images: a file to download (a zip…) whose card is the
 *   picture. The app takes the click to share it; on the web a click downloads it.
 *   fits: ['contain' | 'cover' | null] beside images: 'contain' fits that picture in its cell, on black
 *   (a live source set to Fit), instead of filling it.
 *   sites: [URL | null] beside images: the web address a picture of a page was taken from. The app lays the
 *   live page over the picture; on the web (where most sites refuse to be framed) a click opens the address
 *   syncs: true with videos (a shared link's Sync Media slide): the videos play in their cells, together,
 *   as one (a click on one plays or pauses all), and begin again together once the longest has ended.
 *   element.fvSync then has restart(), play(), pause(), toggle() → playing, setMuted(m), drive(t, playing).
 *   silent: [true | null] beside images: that video's sound is off (each recorded source's sound is in its
 *   own video, turned on or off in the app); setMuted leaves those muted.
 * A Magic slide's pictures can be tapped to see them full screen: in the app, the app shows the item
 * (the `fvPicture` message handler gets the picture's index); on the web, a viewer drawn here
 * (videos and audio play, ← → between pictures, Esc or × closes), and a website opens in a new tab.
 */
(function () {
  // The few words this draws itself (labels for assistive tech), in the page's language when the page
  // has one (window.FVI18N, the web's i18n.js); in English everywhere else, as before (the app).
  const tr = (s) => (window.FVI18N && window.FVI18N.t ? window.FVI18N.t(s) : s);
  const FONTS = {
    system: '-apple-system, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
    rounded: 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif',
    serif: 'ui-serif, "New York", Georgia, "Times New Roman", serif',
    mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    avenir: '"Avenir Next", Avenir, "Helvetica Neue", Helvetica, sans-serif',
  };

  const CSS = `
  .fv { position: absolute; inset: 0; container-type: size; overflow: hidden; background: var(--fv-bg); color: var(--fv-fg);
    font-family: var(--fv-font); -webkit-font-smoothing: antialiased; text-align: var(--fv-align); display: flex; flex-direction: column;
    --fv-pad-y: 5cqmin; --fv-pad-x: 5cqmin; box-sizing: border-box;
    padding: max(var(--fv-pad-y), calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 3cqmin)) max(var(--fv-pad-x), calc(var(--safe-right, env(safe-area-inset-right, 0px)) + 3cqmin))
      max(var(--fv-pad-y), calc(var(--safe-bottom, env(safe-area-inset-bottom, 0px)) + 3cqmin)) max(var(--fv-pad-x), calc(var(--safe-left, env(safe-area-inset-left, 0px)) + 3cqmin)); }
  .fv * { box-sizing: border-box; }
  .fv .bg { position: absolute; inset: 0; background-size: cover; background-position: center; }
  .fv .shader { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .fv .scrim { position: absolute; inset: 0; background: linear-gradient(to top, var(--fv-scrim) 0%, transparent 65%), linear-gradient(to bottom, var(--fv-scrim-top) 0%, transparent 30%); }
  .fv header, .fv main, .fv footer, .fv .cols { position: relative; }
  .fv header { display: flex; justify-content: var(--fv-justify); align-items: flex-start; min-height: 6cqmin; }
  /* One size in one corner on every slide, cover or Magic, mirroring the presenter at the bottom. Chrome gives a flex
     img its natural width (capped by max-width) rather than the width its height implies, and would centre the
     drawing in that wide box: anchor it to the start edge instead. */
  .fv .logo { flex: none; width: auto; height: 6cqmin; max-width: 28cqmin; object-fit: contain; object-position: left center; }
  .fv.center .logo { object-position: center; }
  .fv main { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: var(--fv-items); }
  .fv h1 { margin: 0; font-size: calc(8.4cqmin * var(--fv-title)); line-height: 1.04; font-weight: 700; letter-spacing: -0.02em; text-wrap: balance; max-width: 22ch; }
  .fv h2 { margin: 0 0 3cqmin; font-size: calc(6cqmin * var(--fv-title)); line-height: 1.08; font-weight: 700; letter-spacing: -0.015em; text-wrap: balance; }
  .fv .sub { margin: 2.4cqmin 0 0; font-size: calc(3.4cqmin * var(--fv-body)); line-height: 1.3; opacity: .8; text-wrap: pretty; max-width: 40ch; }
  .fv .accent { width: 8cqmin; height: .7cqmin; background: var(--fv-accent); border-radius: 1cqmin; margin: 0 0 3cqmin; }
  .fv.center .accent { margin-left: auto; margin-right: auto; }
  .fv footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 4cqmin; min-height: 4cqmin; }
  .fv.center footer { justify-content: center; }
  .fv .who { display: flex; align-items: center; gap: 2.6cqmin; text-align: left; }
  .fv .photo { width: 11cqmin; height: 11cqmin; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 .3cqmin var(--fv-accent); }
  .fv .name { font-size: calc(3cqmin * var(--fv-body)); font-weight: 650; line-height: 1.2; }
  .fv .role { font-size: calc(2.3cqmin * var(--fv-body)); opacity: .75; }
  .fv .contacts { display: flex; flex-wrap: wrap; gap: .4cqmin 2.4cqmin; margin-top: .8cqmin; font-size: calc(2.1cqmin * var(--fv-body)); opacity: .85; }
  .fv .contacts a { color: inherit; text-decoration: none; }
  .fv .contacts b { font-weight: 600; color: var(--fv-accent); margin-right: .6cqmin; }
  .fv .qr { flex: none; display: flex; flex-direction: column; align-items: center; gap: 1cqmin; color: inherit; text-decoration: none; cursor: pointer; transition: transform .16s ease-out, opacity .16s ease-out; -webkit-tap-highlight-color: transparent; }
  /* A code is its address too: a click opens it. */
  .fv .qr:hover { opacity: .88; }
  .fv .qr:active { transform: scale(.97); }
  @media (prefers-reduced-motion: reduce) { .fv .qr { transition: none; } .fv .qr:active { transform: none; } }
  .fv .qr .code { width: 17cqmin; height: 17cqmin; padding: 1.4cqmin; border-radius: calc(var(--fv-radius) * 0.6cqmin + 1cqmin); background: var(--fv-qr-bg); }
  .fv .qr .code svg { display: block; width: 100%; height: 100%; }
  .fv .qr span { font-size: calc(1.8cqmin * var(--fv-body)); opacity: .75; max-width: 22cqmin; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fv .qrs { flex: none; display: flex; flex-wrap: wrap; gap: 2.4cqmin; align-items: flex-start; }
  .fv footer .qrs { justify-content: flex-end; }
  .fv .qrs.inline { margin: .4cqmin 0 2cqmin; justify-content: var(--fv-justify); }
  .fv > .qrs.inline, .fv main > .qrs.inline, .fv .copy > .qrs.inline { align-self: var(--fv-items); }
  .fv .qrs.inline .code { width: 14cqmin; height: 14cqmin; padding: 1.2cqmin; }
  .fv .body > .qrs.inline { margin-top: 1.6cqmin; }
  .fv .qrs.inline.many .code { width: 11cqmin; height: 11cqmin; padding: 1cqmin; }
  .fv .qrs.many span { max-width: 15cqmin; }
  /* Buttons: pills in the text's colour, their labels in the background's. */
  .fv .buttons { flex: none; display: flex; flex-wrap: wrap; gap: 1.6cqmin; margin: 2cqmin 0 .4cqmin; justify-content: var(--fv-justify); }
  .fv .buttons a[href] { max-width: 40cqmin; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1.5cqmin 3.4cqmin; border-radius: 999px;
    background: var(--fv-fg); color: var(--fv-button-ink); text-decoration: none; font-size: calc(2.8cqmin * var(--fv-body)); font-weight: 600;
    box-shadow: 0 .2cqmin .6cqmin rgba(0,0,0,.18); cursor: pointer; transition: transform .16s ease-out, opacity .16s ease-out; -webkit-tap-highlight-color: transparent; }
  .fv .buttons a[href]:hover { opacity: .88; }
  .fv .buttons a[href]:active { transform: scale(.97); }
  @media (prefers-reduced-motion: reduce) { .fv .buttons a { transition: none; } .fv .buttons a:active { transform: none; } }
  .fv .cols { flex: 1; display: grid; grid-template-columns: 1fr; gap: 5cqmin; align-items: center; min-height: 0; }
  .fv .cols.media-on { grid-template-columns: var(--fv-cols, 1fr 1fr); }
  .fv .copy { min-width: 0; }
  .fv .body { font-size: calc(3cqmin * var(--fv-body)); line-height: 1.45; text-wrap: pretty; }
  .fv .body p { margin: 0 0 1.6cqmin; } .fv .body ul, .fv .body ol { margin: 0 0 1.6cqmin; padding-left: 1.2em; }
  .fv .body li { margin: 0 0 .8cqmin; } .fv .body li::marker { color: var(--fv-accent); }
  .fv .body a { color: var(--fv-accent); } .fv .body code { font-family: ${FONTS.mono}; font-size: .9em; }
  .fv .body strong { font-weight: 650; }
  .fv.center .body ul, .fv.center .body ol { display: inline-block; text-align: left; }
  .fv.hero h1 { font-size: calc(11cqmin * var(--fv-title)); line-height: 1.02; letter-spacing: -0.03em; max-width: 16ch; }
  .fv.hero .body { margin-top: 3.4cqmin; font-size: calc(3.8cqmin * var(--fv-body)); line-height: 1.4; max-width: 46ch; }
  .fv.hero.dense h1 { font-size: calc(7cqmin * var(--fv-title)); max-width: 24ch; }
  .fv.hero.dense .body { margin-top: 2.6cqmin; font-size: calc(3cqmin * var(--fv-body)); max-width: 60ch; }
  .fv.hero.quote .body { margin-top: 0; font-size: calc(5.4cqmin * var(--fv-title)); line-height: 1.22; font-weight: 600; letter-spacing: -0.01em; text-wrap: balance; max-width: 30ch; }
  .fv.hero .body > :last-child { margin-bottom: 0; }
  .fv.gallery h2 { margin: 0 0 2.6cqmin; font-size: calc(4.8cqmin * var(--fv-title)); }
  .fv.grid header, .fv.gallery header { margin-bottom: 2.4cqmin; }
  .fv.grid footer, .fv.gallery footer { margin-top: 2.4cqmin; }
  /* height: 0 with flex: 1 1 0 makes the grid's height definite (the slot left by the header and
     footer), and minmax(0, …) lets a row shrink below a picture's own height: without both, on a
     tall slide the rows outgrew the grid and the pictures painted over each other. */
  .fv .media.fill { position: relative; flex: 1 1 0; height: 0; max-height: none; min-height: 0; grid-template-rows: minmax(0, 1fr); }
  .fv .media.fill.n3, .fv .media.fill.n4 { grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); }
  .fv .media.fill > img { min-width: 0; }
  .fv .media.fill.n1 { display: flex; align-items: center; justify-content: center; }
  .fv .media.fill.n1 img { width: auto; height: auto; max-width: 100%; max-height: 100%; align-self: center; justify-self: center; }
  .fv .media { display: grid; gap: 2cqmin; height: 100%; max-height: 70cqh; }
  .fv .media.n2 { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .fv .media.n3, .fv .media.n4 { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: minmax(0, 1fr); }
  /* Stretched to the cell rather than height: 100% (a percentage a picture can't resolve in a sized
     row, so it kept its own height and spilled over the next). */
  .fv .media img { width: 100%; height: auto; align-self: stretch; justify-self: stretch; object-fit: cover; border-radius: calc(var(--fv-radius) * 1cqmin); min-height: 0; }
  /* A lone picture keeps its own shape (the box is the picture, so its corners round like the others'). */
  .fv .media.n1 img { object-fit: contain; width: auto; height: auto; max-width: 100%; max-height: 100%; align-self: center; justify-self: center; }
  .fv .media.n3 img:first-child { grid-row: span 2; }
  /* Edge to edge: one item and no text (a photo, video or website that became a Magic slide), the
     whole slide on black, as the item was on its own. */
  .fv.edge { padding: 0; background: #000; }
  .fv.edge .media { position: absolute; inset: 0; display: block; height: auto; max-height: none; gap: 0; }
  .fv.edge .media img { display: block; width: 100%; height: 100%; object-fit: contain; border-radius: 0; }
  /* The whole slide is the item: no hover glow or press shrink on something this large. */
  .fv.edge.zoomable .media img:hover { filter: none; }
  .fv.edge.zoomable .media img:active { transform: none; }
  .fv.zoomable .media img { cursor: zoom-in; transition: transform .16s ease-out, filter .16s ease-out; -webkit-tap-highlight-color: transparent; }
  .fv.zoomable .media img:hover { filter: brightness(1.06); }
  .fv.zoomable .media img[data-site], .fv.zoomable .media img[data-download] { cursor: pointer; }
  /* A file to download: its card (symbol, whole name, size) is never cropped, whatever the cell's
     shape; the cell around it takes the card's own colour, so it still reads as one card. */
  .fv .media img.download { object-fit: contain; background-color: #1c1c1c; }
  .fv.zoomable .media img:active { transform: scale(.97); }
  @media (prefers-reduced-motion: reduce) { .fv.zoomable .media img { transition: none; } .fv.zoomable .media img:active { transform: none; } }
  .fv-focus { position: fixed; inset: 0; z-index: 40; background: rgba(0,0,0,.94); display: flex; align-items: center; justify-content: center;
    opacity: 0; transition: opacity .2s ease-out; -webkit-user-select: none; user-select: none; }
  .fv-focus.on { opacity: 1; }
  .fv-focus .item { max-width: calc(100vw - 32px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
    max-height: calc(100vh - 96px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); width: auto; height: auto; object-fit: contain;
    border-radius: 6px; transform: scale(.97); transition: transform .24s cubic-bezier(.2,.8,.2,1); background: #000; }
  .fv-focus.on .item { transform: none; }
  .fv-focus button { position: absolute; width: 44px; height: 44px; border-radius: 50%; border: 0; padding: 0; cursor: pointer;
    background: rgba(255,255,255,.14); color: #fff; display: flex; align-items: center; justify-content: center;
    -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); transition: background-color .15s ease-out, transform .15s ease-out; }
  .fv-focus button:hover { background: rgba(255,255,255,.24); }
  .fv-focus button:active { transform: scale(.94); }
  .fv-focus button svg { width: 18px; height: 18px; stroke: currentColor; stroke-width: 2.2; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .fv-focus .close { top: max(16px, env(safe-area-inset-top)); left: max(16px, env(safe-area-inset-left)); }
  .fv-focus .prev { left: max(16px, env(safe-area-inset-left)); top: 50%; margin-top: -22px; }
  .fv-focus .next { right: max(16px, env(safe-area-inset-right)); top: 50%; margin-top: -22px; }
  .fv-focus .count { position: absolute; bottom: max(18px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%);
    color: rgba(255,255,255,.8); font: 600 13px/1 -apple-system, system-ui, sans-serif; font-variant-numeric: tabular-nums;
    padding: 6px 12px; border-radius: 99px; background: rgba(0,0,0,.5); }
  @media (prefers-reduced-motion: reduce) { .fv-focus, .fv-focus .item { transition: none; } }
  @container (max-aspect-ratio: 1/1) {
    .fv .cols.media-on { grid-template-columns: 1fr; grid-template-rows: var(--fv-rows, auto 1fr); }
    .fv h1 { font-size: calc(10cqmin * var(--fv-title)); }
    .fv footer { flex-direction: column; align-items: stretch; }
    .fv footer > .qrs { align-self: flex-end; }
    .fv .media.n2, .fv .media.fill.n2 { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); }
    .fv .media.fill.n3 { grid-template-rows: minmax(0, 2fr) minmax(0, 1fr); }
    .fv .media.fill.n3 img:first-child { grid-row: auto; grid-column: span 2; }
  }`;

  // Web addresses written in the text: a full URL, www., or a bare domain like freeview.app.
  const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"')\]]+|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.(?:app|com|io|dev|org|net|co|me|ai|design|studio|xyz|link|page|site|tv)(?:\/[^\s<>"')\]]*)?)/i;
  // Each address once, in reading order (a Markdown link counts once, by its target).
  function allURLs(...texts) {
    const found = [], seen = new Set();
    for (const t of texts) {
      const text = (t || '').replace(/\[([^\]]*)\]\(([^)]+)\)/g, ' $2 ');
      for (const m of text.matchAll(new RegExp(URL_RE.source, 'gi'))) {
        let u = m[1].replace(/[.,;:!?]+$/, '');
        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
        const key = urlKey(u);
        if (!seen.has(key)) { seen.add(key); found.push(u); }
      }
    }
    return found;
  }
  function firstURL(...texts) { return allURLs(...texts)[0] || null; }
  const urlKey = (u) => u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();

  function qrSVG(text, color) {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="${color}"/></svg>`;
  }

  function luminance(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0;
    const v = parseInt(m[1], 16), ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function markdown(text) {
    if (!text) return '';
    if (window.marked && window.DOMPurify) return DOMPurify.sanitize(marked.parse(text));
    return text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  }

  function installCSS() {
    if (document.getElementById('fv-css')) return;
    const s = document.createElement('style'); s.id = 'fv-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  // On a Magic slide the QR codes sit side by side after the text holding the web addresses (or under
  // the title), aligned with it. They stay in the footer only when no address can be found in the text.
  function placeQR(root, urls) {
    const qrs = root.querySelector('footer .qrs');
    if (!qrs) return;
    const keys = urls.map(urlKey);
    const holds = (el) => keys.some((key) => (el.textContent || '').toLowerCase().includes(key)
      || [...el.querySelectorAll('a[href]')].some((a) => a.href.replace(/\/$/, '').toLowerCase().includes(key)));
    const blocks = [...root.querySelectorAll('.body > *')];
    const target = blocks.some(holds) ? root.querySelector('.body') : [...root.querySelectorAll('h1, h2')].find(holds);
    if (!target) return;
    qrs.classList.add('inline');
    if (target.classList.contains('body')) target.appendChild(qrs); else target.after(qrs);
    const footer = root.querySelector('footer');
    if (footer && !footer.querySelector('.who, .qr, .buttons')) footer.remove();
  }

  // Shader backgrounds: the same four looks as Live Stage's backdrops (StageBackdrop.swift), from the
  // theme's background, accent and text colours. One hidden WebGL canvas draws each slide's frame and
  // copies it into that slide's own canvas, so a page of many slides never runs out of contexts.
  // Shader backgrounds, from the theme's background, accent and text colours (the second colour is
  // the accent mixed toward the text, as the app does). Mesh, Waves and Spotlight are Live Stage's
  // backdrops (StageBackdrop.swift); the others come from the Cover Shader Lab
  // (freeview-app lab/cover-shaders.html), each with the settings it was picked with. SlideShader.metal
  // draws the same looks for the app's Background tiles: keep the two in step. One hidden WebGL canvas
  // draws each slide's frame and copies it into that slide's own canvas, so a page of many slides
  // never runs out of contexts.
  //   look: [style, scale, colour amount, detail, speed, angle°, calm behind the title, vignette, grain, seed]
  const SHADERS = {
    aurora:   [0,    1.9,  0.36, 0.31, 0.9,  -180, 1, 1,    0.21, 6.54],
    mesh:     [101,  1, 1, 0, 1, 0, 0, 0, 0, 0],
    waves:    [102,  1, 1, 0, 1, 0, 0, 0, 0, 0],
    glow:     [103,  1, 1, 0, 1, 0, 0, 0, 0, 0],
    confetti: [30,   2.21, 1.157, 0.37, 0.89, -122, 1, 0.5,  0,    8.97],
    mosaic:   [35,   0.3,  0.16, 0.31, 0.9,  -180, 1, 1,    0.21, 6.54],
    dither:   [15,   1.9,  0.93, 0.31, 0.9,  95,   1, 1,    0.21, 6.54],
    grain:    [5,    1.27, 0.93, 0.31, 1.23, 95,   1, 0.58, 0.21, 3.19],
    halftone: [6,    0.57, 0.07, 0.55, 1.91, 32,   1, 0.39, 0.21, 3.778],
    lava:     [13,   1,    1,    0.55, 1.91, 32,   1, 0.39, 0.21, 3.778],
    plasma:   [18,   1,    1,    0.55, 1.91, 32,   1, 0.39, 0.21, 3.778],
    papercut: [26,   1,    1,    0.55, 1.91, 32,   1, 0.39, 0.21, 3.778],
    caustics: [29,   1,    1,    0.55, 0.64, 32,   1, 0.39, 0.21, 3.778],
  };
  const FRAGMENT = `precision highp float;
uniform vec2 res; uniform float time; uniform int style; uniform vec3 c0, c1, c2;
uniform float scale, intensity, detail, angle, calm, vignette, grain, seed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float bandOf(float t, float w) {
  t = fract(t);
  float v = mix(1.0, 0.30, smoothstep(0.12, 0.39, t));
  v = mix(v, 1.0, smoothstep(0.39 - w, 0.39 + w, t));
  v = mix(v, 0.22, smoothstep(0.48 - w, 0.48 + w, t));
  return mix(v, 1.0, smoothstep(0.62 - w, 0.62 + w, t));
}
float bayer4(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  float i = q.x + q.y * 4.0;
  // 4×4 Bayer matrix, row by row
  float m = 0.0;
  if (i < 0.5) m = 0.0; else if (i < 1.5) m = 8.0; else if (i < 2.5) m = 2.0; else if (i < 3.5) m = 10.0;
  else if (i < 4.5) m = 12.0; else if (i < 5.5) m = 4.0; else if (i < 6.5) m = 14.0; else if (i < 7.5) m = 6.0;
  else if (i < 8.5) m = 3.0; else if (i < 9.5) m = 11.0; else if (i < 10.5) m = 1.0; else if (i < 11.5) m = 9.0;
  else if (i < 12.5) m = 15.0; else if (i < 13.5) m = 7.0; else if (i < 14.5) m = 13.0; else m = 5.0;
  return (m + 0.5) / 16.0;
}
void main() {
  vec2 uv = gl_FragCoord.xy / res; uv.y = 1.0 - uv.y;
  float aspect = res.x / res.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = time;
  vec3 bg = c0, accent = c1, text = c2;
  vec3 second = mix(accent, text, 0.45);
  float lum = dot(bg, vec3(0.299, 0.587, 0.114));
  vec3 col = bg;
  if (style > 100) {
    if (style == 101) {
      vec2 a = vec2(0.3 + 0.2 * sin(t * 0.11), 0.3 + 0.15 * cos(t * 0.13)) * vec2(aspect, 1.0);
      vec2 b = vec2(0.75 + 0.15 * cos(t * 0.09), 0.65 + 0.2 * sin(t * 0.1)) * vec2(aspect, 1.0);
      vec2 c = vec2(0.6 + 0.25 * sin(t * 0.07 + 2.0), 0.15 + 0.1 * cos(t * 0.12)) * vec2(aspect, 1.0);
      float wa = exp(-3.0 * distance(p, a)), wb = exp(-3.0 * distance(p, b)), wc = exp(-3.5 * distance(p, c));
      vec3 dark = bg * (lum < 0.5 ? 1.0 : 0.85);
      col = (dark * 0.6 + accent * wa + second * wb + mix(bg, accent, 0.5) * wc) / (0.6 + wa + wb + wc);
    } else if (style == 102) {
      float y = uv.y + 0.04 * sin(p.x * 3.0 + t * 0.4) + 0.02 * fbm(p * 2.0 + t * 0.05);
      float lines = smoothstep(0.92, 1.0, 0.5 + 0.5 * sin(y * 60.0 + t * 0.6));
      float fade = smoothstep(0.0, 0.5, uv.y) * smoothstep(1.0, 0.6, uv.y);
      col = mix(bg, accent, lines * 0.45 * fade) + second * 0.06 * fbm(p * 3.0 + t * 0.1);
    } else {   // 103, Spotlight
      vec2 c = vec2(0.5 * aspect + 0.25 * sin(t * 0.08), 0.42 + 0.08 * cos(t * 0.1));
      float g = exp(-1.6 * distance(p, c));
      col = bg * 0.85 + accent * g * 0.45 + second * 0.08 * g;
      col += (hash(uv * 900.0 + floor(t * 24.0)) - 0.5) * 0.035;
    }
    float v = smoothstep(1.25, 0.35, distance(uv, vec2(0.5)) * 1.4);
    col *= mix(0.82, 1.0, v);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }
  // The lab's looks: pixel-sized details (dither cells, grain) are measured on a 1920-wide slide,
  // so a thumbnail and a full screen show the same picture.
  vec2 fc = vec2(uv.x, 1.0 - uv.y) * vec2(1920.0, 1920.0 / aspect);
  vec2 c = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 q = rot(angle) * c / scale + seed * vec2(3.1, 1.7);
  float k = intensity;
  if (style == 0) {   // Aurora
    vec2 a = rot(angle) * (p - vec2(0.5 * aspect, 0.5)) / scale + vec2(0.5 * aspect, 0.5);
    float n = fbm(vec2(a.x * 1.4 + t * 0.05 + seed, a.y * 2.0 - t * 0.03));
    float w = 0.6 + detail * 2.4;
    float band = smoothstep(0.25, 0.0, abs(a.y - 0.32 - 0.18 * sin(a.x * 1.6 + t * 0.15 + n * w)));
    float band2 = smoothstep(0.2, 0.0, abs(a.y - 0.55 - 0.12 * sin(a.x * 2.3 - t * 0.12 + n * w * 0.7)));
    col = mix(bg, accent, band * 0.75 * k);
    col = mix(col, second, band2 * 0.55 * k);
  } else if (style == 5) {   // Grain Gradient
    float g = dot(q - seed * vec2(3.1, 1.7), vec2(1.0, 0.0)) * 0.9 + 0.5 + 0.08 * sin(t * 0.2) + 0.15 * (fbm(q * 1.2 + t * 0.03) - 0.5);
    float soft = 0.05 + detail * 0.45;
    col = mix(bg, accent, smoothstep(0.5 - soft, 0.5 + soft, g) * k);
    col = mix(col, second, smoothstep(0.95 - soft, 0.95 + soft, g) * k);
    col += (hash(fc + floor(t * 12.0)) - 0.5) * 0.09;
  } else if (style == 6) {   // Halftone
    float cell = (0.025 + detail * 0.09) * scale;
    vec2 g = rot(angle) * c / cell;
    vec2 id = floor(g) + 0.5;
    vec2 centre = id * cell; centre = rot(-angle) * centre;
    float f = fbm((rot(angle) * centre) / scale * 1.6 + seed + t * 0.04);
    float radius = smoothstep(0.3, 0.8, f) * 0.62;
    float d = length(fract(g) - 0.5);
    float dot_ = 1.0 - smoothstep(radius - 0.06, radius + 0.06, d);
    col = mix(bg, mix(accent, second, smoothstep(0.5, 0.9, f)), dot_ * k);
  } else if (style == 13) {   // Lava
    float field = 0.0; vec3 tint = vec3(0.0); float wsum = 0.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      if (fi > 2.0 + detail * 5.0) break;
      vec2 h = hash2(vec2(fi, seed * 3.0 + 2.0));
      vec2 pos = vec2(0.5 * aspect + (h.x - 0.5) * aspect * 0.8 + 0.15 * sin(t * 0.21 + fi * 2.0),
                      0.5 + (h.y - 0.5) * 0.7 + 0.2 * cos(t * 0.17 + fi * 1.3));
      float r = (0.10 + 0.08 * hash(vec2(fi, 4.0))) * scale;
      float w = r * r / max(dot(p - pos, p - pos), 1e-4);
      field += w; tint += mix(accent, second, hash(vec2(fi, 8.0))) * w; wsum += w;
    }
    tint /= max(wsum, 1e-4);
    float inside = smoothstep(0.85, 1.15, field);
    col = mix(bg, tint, inside * k);
    col = mix(col, mix(tint, text, 0.3), smoothstep(2.5, 6.0, field) * 0.35 * k);
    col = mix(col, tint, smoothstep(0.3, 0.9, field) * (1.0 - inside) * 0.25 * k);
  } else if (style == 15) {   // Dither
    float px = max(2.0 + floor(detail * 10.0), 2.0 * 1920.0 / res.x);   // at least two real pixels a cell
    vec2 cell = floor(fc / px);
    vec2 cuv = cell * px / vec2(1920.0, 1920.0 / aspect); cuv.y = 1.0 - cuv.y;
    vec2 cc = (cuv - 0.5) * vec2(aspect, 1.0);
    float f = fbm(rot(angle) * cc / scale * 1.5 + seed + t * 0.03);
    float th = bayer4(cell);
    float on = step(th, smoothstep(0.25, 0.8, f) * k);
    float on2 = step(th, smoothstep(0.6, 0.95, f) * k);
    col = mix(bg, accent, on);
    col = mix(col, second, on2);
  } else if (style == 18) {   // Plasma
    float v = sin(q.x * 3.0 + t) + sin(q.y * 4.0 - t * 0.7) + sin((q.x + q.y) * 3.0 + t * 0.5) + sin(length(q * mix(2.0, 8.0, detail)) + t);
    v = v * 0.125 + 0.5;
    col = mix(bg, accent, smoothstep(0.3, 0.7, v) * k);
    col = mix(col, second, smoothstep(0.62, 0.95, v) * k);
  } else if (style == 26) {   // Paper Cut
    col = mix(bg, accent, 0.08 * k);
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      if (fi > 2.0 + detail * 5.0) break;
      float y = 0.2 + fi * (0.7 / (3.0 + detail * 5.0)) + 0.05 * sin(p.x * (2.0 + fi * 0.4) / scale + t * 0.2 + fi + seed) + 0.03 * (fbm(vec2(p.x * 2.0 + fi * 5.0, t * 0.05)) - 0.5);
      float e = uv.y - y;
      float m = smoothstep(0.0, 0.003, e);
      vec3 tint = mix(bg, mix(accent, second, fi / 6.0), (0.3 + 0.1 * fi) * k);
      col = mix(col * (1.0 - 0.3 * smoothstep(-0.05, 0.0, e) * (1.0 - m) * k), tint, m);
    }
  } else if (style == 29) {   // Caustics
    vec2 pp = mod(q * mix(2.0, 6.0, detail), 6.28318) - 250.0;
    vec2 i = pp; float cc = 1.0;
    for (int n = 0; n < 5; n++) {
      float tt = t * 0.3 * (1.0 - (3.5 / float(n + 1)));
      i = pp + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      cc += 1.0 / length(vec2(pp.x / (sin(i.x + tt) / 0.005), pp.y / (cos(i.y + tt) / 0.005)));
    }
    cc /= 5.0; cc = 1.17 - pow(cc, 1.4);
    float v = clamp(pow(abs(cc), 8.0), 0.0, 1.0);
    col = mix(bg, accent, (0.25 + 0.2 * fbm(q * 2.0 + t * 0.05)) * k);
    col = mix(col, mix(second, text, 0.3), clamp(v * 1.5, 0.0, 1.0) * k);
  } else if (style == 30) {   // Confetti
    vec2 g = (p + vec2(0.0, -t * 0.05)) * mix(4.0, 12.0, detail) / scale;
    vec2 id = floor(g);
    vec2 h = hash2(id + seed);
    vec2 f = fract(g) - 0.5 - (h - 0.5) * 0.5;
    f = rot(h.x * 6.28 + t * (h.y - 0.5)) * f;
    float shape = hash(id + 5.0) > 0.5 ? max(abs(f.x) / 0.28, abs(f.y) / 0.09) : length(f) / 0.14;
    float on = (1.0 - smoothstep(0.85, 1.0, shape)) * step(0.25, hash(id + 9.0));
    float pick = hash(id + 7.0);
    vec3 tint = pick < 0.45 ? accent : (pick < 0.85 ? second : text);
    col = mix(bg, tint, on * k);
  } else if (style == 35) {   // Mosaic
    float n = mix(6.0, 30.0, detail) / scale;
    vec2 g = rot(angle) * c * n;
    vec2 id = floor(g), f = fract(g);
    float v = fbm(id * 0.12 + seed + t * 0.02);
    vec3 tint = v < 0.42 ? bg : (v < 0.52 ? mix(bg, accent, 0.5) : (v < 0.62 ? accent : second));
    float gap = step(0.06, min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)));
    col = mix(bg, mix(bg, tint, k), gap);
  }
  // Calm behind the title (a cover's text sits on the left).
  float zone = smoothstep(0.75, 0.05, uv.x) * smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.75, uv.y);
  col = mix(col, bg, calm * zone);
  // Vignette (darker on dark backgrounds, lighter on light ones) and film grain.
  float v = smoothstep(1.25, 0.35, distance(uv, vec2(0.5)) * 1.4);
  col = mix(col, lum < 0.5 ? col * 0.7 : mix(col, vec3(1.0), 0.25), vignette * (1.0 - v));
  col += (hash(fc * 0.731 + fract(t * 7.0) * 91.0) - 0.5) * grain * 0.18;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
  // Seconds in when a slide first shows (the opening frame of each look is its plainest), and the
  // moment a still slide always shows.
  const SHADER_START = 24;
  let engine = null;
  const shaded = new Set();
  let ticking = false, lastFrame = 0;

  function rgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return [0.04, 0.04, 0.05];
    const v = parseInt(m[1], 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }

  function shaderEngine() {
    if (engine !== null) return engine;
    engine = false;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      if (!gl) return engine;
      const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
      const vs = compile(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }');
      const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
      if (!vs || !fs) return engine;
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return engine;
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const u = (n) => gl.getUniformLocation(prog, n);
      engine = { canvas, gl, res: u('res'), time: u('time'), style: u('style'), c0: u('c0'), c1: u('c1'), c2: u('c2'),
        knobs: ['scale', 'intensity', 'detail', 'angle', 'calm', 'vignette', 'grain', 'seed'].map(u) };
    } catch (e) { engine = false; }
    return engine;
  }

  /// Registers a slide's shader canvas; drawShaders paints it (now, then about 30 times a second
  /// while it's on a page and motion is allowed).
  function shade(canvas, look, theme, still) {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [style, scale, intensity, detail, speed, angle, calm, vignette, grain, seed] = look;
    canvas.fv = { style, speed, knobs: [scale, intensity, detail, angle * Math.PI / 180, calm, vignette, grain, seed], colors: [rgb(theme.background), rgb(theme.accent), rgb(theme.foreground)], still: still || reduce, born: performance.now(), drawn: false };
    shaded.add(canvas);
  }

  function drawShaders(now) {
    const e = shaderEngine();
    if (!e) { shaded.clear(); return; }
    let moving = false;
    for (const canvas of [...shaded]) {
      const s = canvas.fv;
      // Gone from the page (a slide drawn again), or never put on one: forgotten.
      if (!canvas.isConnected) { if (s.drawn || now - s.born > 5000) shaded.delete(canvas); continue; }
      const box = canvas.parentElement || canvas;
      // Half the slide's pixels (the looks are soft), at most 1280 wide.
      const scale = Math.min(window.devicePixelRatio || 1, 2) * 0.5;
      let w = Math.max(2, Math.round(box.clientWidth * scale)), h = Math.max(2, Math.round(box.clientHeight * scale));
      if (w > 1280) { h = Math.round(h * 1280 / w); w = 1280; }
      if (s.still && s.drawn && canvas.width === w && canvas.height === h) continue;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (e.canvas.width !== w || e.canvas.height !== h) { e.canvas.width = w; e.canvas.height = h; }
      const gl = e.gl;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(e.res, w, h);
      gl.uniform1f(e.time, SHADER_START + (s.still ? 0 : (now - s.born) / 1000 * s.speed));
      gl.uniform1i(e.style, s.style);
      e.knobs.forEach((k, i) => gl.uniform1f(k, s.knobs[i]));
      gl.uniform3fv(e.c0, s.colors[0]); gl.uniform3fv(e.c1, s.colors[1]); gl.uniform3fv(e.c2, s.colors[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.drawImage(e.canvas, 0, 0);
      s.drawn = true;
      if (!s.still) moving = true;
    }
    if (moving && !ticking) {
      ticking = true;
      requestAnimationFrame(function tick(t) {
        if (t - lastFrame >= 31) { lastFrame = t; drawShaders(t); }
        if ([...shaded].some((c) => !c.fv.still)) requestAnimationFrame(tick); else ticking = false;
      });
    }
  }

  function render(el, spec) {
    installCSS();
    const t = Object.assign({ mode: 'dark', background: '#0b0b0c', foreground: '#ffffff', accent: '#ffffff', font: 'system', align: 'left', titleScale: 1, bodyScale: 1, radius: 2 }, spec.theme || {});
    const center = (spec.align || t.align) === 'center';
    const light = luminance(t.background) > 0.5;
    const cover = spec.kind === 'cover';
    const hasBg = cover && spec.background;

    // A Magic slide's layout, from what it has.
    // Each picture keeps the video or audio behind it (a picture that couldn't be made is left out).
    const shown = cover ? [] : (spec.images || []).map((src, i) => ({ src, video: (spec.videos || [])[i] || null, silent: !!(spec.silent || [])[i], site: (spec.sites || [])[i] || null, download: (spec.downloads || [])[i] || null })).filter((p) => p.src).slice(0, 4);
    const images = shown.map((p) => p.src);
    const body = (spec.body || '').trim(), hasTitle = !!(spec.title || '').trim();
    const edge = !cover && !!spec.edge && images.length === 1 && !body && !hasTitle;
    const layout = cover ? '' : edge ? 'edge' : images.length ? (body ? 'split' : hasTitle ? 'gallery' : 'grid') : 'hero';
    const lines = body.split('\n').filter((l) => l.trim()).length;
    const dense = layout === 'hero' && hasTitle && (body.length > 260 || lines > 5);
    const quote = layout === 'hero' && !hasTitle && body && body.length <= 160 && lines <= 3;

    const root = document.createElement('div');
    root.className = ['fv', cover ? 'cover' : 'text', layout, center && 'center', dense && 'dense', quote && 'quote'].filter(Boolean).join(' ');
    const vars = {
      '--fv-bg': t.background, '--fv-fg': hasBg ? '#ffffff' : t.foreground, '--fv-accent': t.accent, '--fv-font': FONTS[t.font] || FONTS.system,
      '--fv-align': center ? 'center' : 'left', '--fv-justify': center ? 'center' : 'flex-start', '--fv-items': center ? 'center' : 'flex-start',
      '--fv-title': t.titleScale, '--fv-body': t.bodyScale, '--fv-radius': t.radius,
      '--fv-scrim': 'rgba(0,0,0,.72)', '--fv-scrim-top': 'rgba(0,0,0,.35)',
      '--fv-button-ink': hasBg ? '#000000' : t.background,
      '--fv-qr-bg': hasBg ? 'rgba(255,255,255,.96)' : (light ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.96)'),
    };
    if (layout === 'split') {
      // The text's share beside the pictures: asked for, else from how much text there is.
      const chars = body.length + (spec.title || '').length;
      const asked = typeof spec.split === 'number' ? Math.min(Math.max(spec.split, 0.2), 0.7) : null;
      const share = asked || (chars <= 160 && lines <= 4 ? 0.3 : chars <= 420 ? 0.4 : 0.5);
      vars['--fv-cols'] = `minmax(0, ${share}fr) minmax(0, ${1 - share}fr)`;
      if (asked) vars['--fv-rows'] = `minmax(0, ${share}fr) minmax(0, ${1 - share}fr)`;
    }
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);

    const urls = spec.qr === false ? [] : allURLs(spec.title, spec.subtitle, spec.body).slice(0, cover ? 1 : 4);
    const qrColor = hasBg || !light ? '#000000' : t.foreground;
    const qr = urls.length ? `<div class="qrs${urls.length > 2 ? ' many' : ''}">${urls.map((u) =>
      `<a class="qr" href="${esc(u)}" target="_blank" rel="noopener"><div class="code">${qrSVG(u, qrColor)}</div><span>${esc(u.replace(/^https?:\/\//i, '').replace(/\/$/, ''))}</span></a>`).join('')}</div>` : '';

    const person = spec.person || {};
    const contacts = (spec.contacts || []).filter((c) => c && c.value);
    const whoInner = (person.name || contacts.length)
      ? `<div>${person.name ? `<div class="name">${esc(person.name)}</div>` : ''}${person.role ? `<div class="role">${esc(person.role)}</div>` : ''}
         ${contacts.length ? `<div class="contacts">${contacts.map((c) => `<span>${c.label ? `<b>${esc(c.label)}</b>` : ''}${c.href ? `<a href="${esc(c.href)}" target="_blank" rel="noopener">${esc(c.value)}</a>` : esc(c.value)}</span>`).join('')}</div>` : ''}</div>` : '';
    const who = (person.photo || whoInner) ? `<div class="who">${person.photo ? `<img class="photo" src="${esc(person.photo)}" alt="">` : ''}${whoInner}</div>` : '<div></div>';
    const logo = spec.logo ? `<img class="logo" src="${esc(spec.logo)}" alt="">` : '';

    if (cover) {
      root.innerHTML = `${hasBg ? `<div class="bg" style="background-image:url('${esc(spec.background)}')"></div><div class="scrim"></div>` : ''}
        <header>${logo}</header>
        <main>${hasBg ? '' : '<div class="accent"></div>'}<h1>${esc(spec.title || '')}</h1>${spec.subtitle ? `<p class="sub">${esc(spec.subtitle)}</p>` : ''}</main>
        <footer>${who}${qr}</footer>`;
    } else if (layout === 'hero') {
      root.innerHTML = `<header>${logo}</header>
        <main>${hasTitle ? `<div class="accent"></div><h1>${esc(spec.title)}</h1>` : ''}${body ? `<div class="body">${markdown(spec.body)}</div>` : ''}</main>
        ${(who !== '<div></div>' || qr) ? `<footer>${who}${qr}</footer>` : ''}`;
    } else if (layout === 'edge') {
      root.innerHTML = `<div class="media n1"><img src="${esc(images[0])}" alt=""></div>`;
    } else if (layout !== 'split') {
      root.innerHTML = `${logo ? `<header>${logo}</header>` : ''}${hasTitle ? `<h2>${esc(spec.title)}</h2>` : ''}
        <div class="media fill n${images.length}">${images.map((u) => `<img src="${esc(u)}" alt="">`).join('')}</div>
        ${(who !== '<div></div>' || qr) ? `<footer>${who}${qr}</footer>` : ''}`;
    } else {
      root.innerHTML = `<header>${logo}</header>
        <div class="cols${images.length ? ' media-on' : ''}">
          <div class="copy">${spec.title ? `<h2>${esc(spec.title)}</h2>` : ''}<div class="body">${markdown(spec.body)}</div></div>
          ${images.length ? `<div class="media n${images.length}">${images.map((u) => `<img src="${esc(u)}" alt="">`).join('')}</div>` : ''}
        </div>
        ${(who !== '<div></div>' || qr) ? `<footer>${who}${qr}</footer>` : ''}`;
    }
    root.querySelectorAll('.body a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    // Buttons under the text (before the QR codes are placed, so they come after them); on a slide
    // with no text, in the footer.
    const buttons = (spec.buttons || []).filter((b) => b && /^(https?:|mailto:|tel:)/i.test(b.url || ''));
    if (buttons.length && layout !== 'edge') {
      const row = document.createElement('div');
      row.className = 'buttons';
      row.innerHTML = buttons.map((b) => `<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.label || b.url)}</a>`).join('');
      const text = root.querySelector('.body') || [...root.querySelectorAll('h1, .sub')].pop();
      const footer = root.querySelector('footer');
      if (text && text.classList.contains('body')) text.appendChild(row);
      else if (text) text.after(row);
      else if (footer) footer.prepend(row);
      else { const f = document.createElement('footer'); f.appendChild(row); root.appendChild(f); }
    }
    if (!cover && urls.length) placeQR(root, urls);
    const pictures = root.querySelectorAll('.media img');
    // spec.fits[i] 'contain': that picture fits its cell (on black) instead of filling it (a live source set to Fit).
    pictures.forEach((img, i) => {
      if (shown[i] && shown[i].download) img.classList.add('download');
      if (shown[i] && (spec.fits || [])[i] === 'contain') { img.style.objectFit = 'contain'; img.style.backgroundColor = '#000'; }
    });
    // A photo edge to edge is already as large as it gets: nothing to open (a click moves on, on the web).
    if (pictures.length && spec.zoom !== false && !(edge && spec.edge === 'still')) {
      const app = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.fvPicture;
      const items = [...pictures].map((img, i) => ({ src: img.getAttribute('src'), video: shown[i] ? shown[i].video : null }));
      pictures.forEach((img, i) => {
        if (items[i].video) img.dataset.video = items[i].video;
        if (shown[i] && shown[i].site && /^https?:\/\//i.test(shown[i].site)) { img.dataset.site = shown[i].site; img.title = shown[i].site.replace(/^https?:\/\//i, '').replace(/\/$/, ''); }
        const d = shown[i] && shown[i].download;
        if (d && d.href) { img.dataset.download = d.href; img.title = d.name || ''; img.alt = d.name || ''; }
      });
      root.classList.add('zoomable');
      pictures.forEach((img, i) => img.addEventListener('click', (e) => {
        e.stopPropagation();   // the web viewer's click-to-advance stays out of it
        if (app) app.postMessage(i);
        else if (img.dataset.site) window.open(img.dataset.site, '_blank', 'noopener');
        else if (img.dataset.download) {
          const a = document.createElement('a');
          a.href = img.dataset.download; a.download = img.title || ''; a.target = '_blank'; a.rel = 'noopener';
          document.body.appendChild(a); a.click(); a.remove();
        }
        else focus(items, i);
      }));
    }
    if (Object.prototype.hasOwnProperty.call(SHADERS, spec.shader) && !hasBg) {
      const canvas = document.createElement('canvas');
      canvas.className = 'shader';
      canvas.setAttribute('aria-hidden', 'true');
      root.prepend(canvas);
      shade(canvas, SHADERS[spec.shader], t, !!spec.still);
    }
    el.innerHTML = '';
    el.appendChild(root);
    drawShaders(performance.now());
    el.fvSync = spec.syncs && !cover ? syncMedia(root, shown, spec.fits || []) : null;
    return root;
  }

  // Sync Media on the web: each video over its picture in the grid, all on one clock. The longest
  // leads; the others follow it (put right when they drift), and end where they end until it does.
  function syncMedia(root, shown, fits) {
    const pictures = [...root.querySelectorAll('.media img')];
    const grid = pictures.length ? pictures[0].parentElement : null;
    const items = [];
    pictures.forEach((img, i) => {
      const src = shown[i] && shown[i].video;
      if (!src || !grid) return;
      const v = document.createElement('video');
      v.fvSilent = !!shown[i].silent; v.muted = v.fvSilent;
      v.className = 'fv-sync'; v.playsInline = true; v.preload = 'auto'; v.poster = img.src; v.src = src;
      v.setAttribute('aria-label', tr('Video, in sync with the others on the slide'));
      const cs = getComputedStyle(img);
      Object.assign(v.style, { position: 'absolute', objectFit: fits[i] === 'contain' ? 'contain' : cs.objectFit || 'cover',
                               background: fits[i] === 'contain' ? '#000' : 'transparent', borderRadius: cs.borderRadius, cursor: 'pointer' });
      // Audio has no picture: its card stays, the clip plays unseen.
      v.addEventListener('loadedmetadata', () => { if (!v.videoWidth) v.style.opacity = '0'; });
      v.addEventListener('click', (e) => { e.stopPropagation(); sync.toggle(); });
      grid.appendChild(v);
      items.push([img, v]);
    });
    if (!items.length) return null;
    grid.style.position = 'relative';
    const place = () => items.forEach(([img, v]) => Object.assign(v.style, {
      left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.offsetWidth + 'px', height: img.offsetHeight + 'px' }));
    place();
    if (window.ResizeObserver) new ResizeObserver(place).observe(grid);
    pictures.forEach((img) => img.addEventListener('load', place));
    const videos = items.map(([, v]) => v);
    const length = (v) => (isFinite(v.duration) ? v.duration : 0);
    const lead = () => videos.reduce((a, b) => (length(b) > length(a) ? b : a));
    let playing = false, generation = 0;
    const ready = (v) => (v.readyState >= 3 ? Promise.resolve() : new Promise((ok) => {
      v.addEventListener('canplay', ok, { once: true }); setTimeout(ok, 4000);
    }));
    const at = (t) => videos.forEach((v) => { const d = length(v); v.currentTime = d ? Math.min(t, Math.max(0, d - 0.05)) : t; });
    const sync = {
      restart() {
        const mine = ++generation;
        playing = true;
        videos.forEach((v) => v.pause());
        at(0);
        Promise.all(videos.map(ready)).then(() => { if (mine === generation && playing) sync.play(); });
      },
      play() {
        playing = true;
        const t = lead().currentTime;
        videos.forEach((v) => { if (t < length(v) || v === lead()) v.play().catch(() => {}); });
      },
      pause() { playing = false; generation++; videos.forEach((v) => v.pause()); },
      toggle() { if (playing) sync.pause(); else sync.play(); return playing; },
      setMuted(m) { videos.forEach((v) => { v.muted = m || v.fvSilent; }); },
      get playing() { return playing; },
      // A replay's moment (seconds in, looping as they do) and whether it plays.
      drive(t, on) {
        const d = length(lead()), want = d ? t % d : t;
        if (Math.abs(lead().currentTime - want) > 0.35) at(want);
        if (on && !playing) sync.play();
        if (!on && playing) sync.pause();
      },
    };
    // The others follow the leader; once it ends, all begin again together.
    videos.forEach((v) => v.addEventListener('ended', () => {
      // A video on its own plays once and stays on its last frame, as a video slide does.
      if (v === lead() && playing && videos.length > 1) sync.restart();
      else if (v === lead()) playing = false;
    }));
    setInterval(() => {
      if (!playing || !root.isConnected) return;
      const l = lead(), t = l.currentTime;
      for (const v of videos) {
        if (v === l || t >= length(v)) continue;
        if (Math.abs(v.currentTime - t) > 0.25) v.currentTime = t;
        if (v.paused) v.play().catch(() => {});
      }
    }, 1000);
    return sync;
  }

  // Full screen on the web: one picture (or its video) at a time over everything, until closed.
  const ICON = { close: '<path d="M6 6l12 12M18 6L6 18"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>' };
  function focus(items, start, quiet) {
    installCSS();
    let index = start, media = null, touch = null;
    const box = document.createElement('div');
    box.className = 'fv-focus';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const button = (cls, label) => {
      const b = document.createElement('button');
      b.className = cls; b.type = 'button'; b.setAttribute('aria-label', label);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[cls]}</svg>`;
      box.appendChild(b);
      return b;
    };
    const count = document.createElement('div'); count.className = 'count';
    const show = () => {
      if (media) { if (media.pause) media.pause(); media.remove(); }
      const it = items[index];
      if (it.video) {
        media = document.createElement('video');
        media.controls = !quiet; media.autoplay = true; media.playsInline = true; media.poster = it.src;
        media.setAttribute('playsinline', ''); media.setAttribute('controlslist', 'nodownload');
        media.src = it.video;
      } else {
        media = new Image(); media.alt = ''; media.draggable = false; media.src = it.src;
      }
      media.className = 'item';
      media.addEventListener('click', (e) => e.stopPropagation());
      box.insertBefore(media, box.firstChild);
      count.textContent = `${index + 1} / ${items.length}`;
      if (it.video) media.play().catch(() => {});
    };
    const step = (d) => { const n = Math.min(Math.max(index + d, 0), items.length - 1); if (n !== index) { index = n; show(); } };
    const close = () => {
      removeEventListener('keydown', keys, true);
      if (media && media.pause) media.pause();
      box.classList.remove('on');
      setTimeout(() => box.remove(), 200);
    };
    // Captured first, so the page's own keys (next slide, Esc) wait until this closes.
    const keys = (e) => {
      const k = e.key;
      if (k === 'Escape') close();
      else if (k === 'ArrowRight') step(1);
      else if (k === 'ArrowLeft') step(-1);
      else if (![' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter'].includes(k)) return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    button('close', tr('Close')).addEventListener('click', (e) => { e.stopPropagation(); close(); });
    if (items.length > 1) {
      button('prev', tr('Previous picture')).addEventListener('click', (e) => { e.stopPropagation(); step(-1); });
      button('next', tr('Next picture')).addEventListener('click', (e) => { e.stopPropagation(); step(1); });
      box.appendChild(count);
    }
    box.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    box.addEventListener('touchstart', (e) => { if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
    box.addEventListener('touchend', (e) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    });
    ['touchstart', 'touchend'].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
    addEventListener('keydown', keys, true);
    show();
    document.body.appendChild(box);
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
    box.querySelector('.close').focus({ preventScroll: true });
    return close;
  }

  // A commentary's replay opens and closes a slide's pictures the way the presenter did (without
  // the video's own controls: the take drives it), and keeps an opened video at the recorded position.
  let openFocus = null;
  function focusPicture(el, i) {
    unfocus();
    const pictures = el.querySelectorAll('.media img');
    if (!pictures.length) return;
    const items = [...pictures].map((img) => ({ src: img.getAttribute('src'), video: img.dataset.video || null }));
    openFocus = focus(items, Math.min(Math.max(i, 0), items.length - 1), true);
  }
  function unfocus() { if (openFocus) { openFocus(); openFocus = null; } }
  function driveFocused(t, playing) {
    const v = document.querySelector('.fv-focus video.item');
    if (!v) return;
    if (Math.abs(v.currentTime - t) > 0.35 && v.readyState >= 1) v.currentTime = t;
    if (playing && v.paused) v.play().catch(() => {});
    if (!playing && !v.paused) v.pause();
  }

  // Magic Move (the app): where each picture sits, so one shared by two slides can travel between them.
  function rects() {
    return [...document.querySelectorAll('.media img')].map((img) => {
      const r = img.getBoundingClientRect();
      const cs = getComputedStyle(img);
      return { src: img.getAttribute('src'), x: r.left, y: r.top, w: r.width, h: r.height,
               fit: cs.objectFit, radius: parseFloat(cs.borderRadius) || 0, site: img.dataset.site || null };
    });
  }
  function setHidden(indexes, hidden) {
    document.querySelectorAll('.media img').forEach((img, i) => {
      if (indexes.includes(i)) img.style.visibility = hidden ? 'hidden' : '';
    });
  }

  window.FV = { render, shaders: Object.keys(SHADERS), firstURL, allURLs, fonts: FONTS, focusPicture, unfocus, driveFocused, rects, setHidden };
})();
