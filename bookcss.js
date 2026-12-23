/* Folio - book model, presets, typography CSS (shared by editor, print view and EPUB) */
(function () {
'use strict';
const F = window.F;

F.FONTS = {
  serif: { name: 'Serif (Liberation Serif)', stack: "'Liberation Serif','Times New Roman',Times,'FolioSym',serif" },
  dvserif: { name: 'Wide serif (DejaVu Serif)', stack: "'DejaVu Serif',Georgia,'FolioSym',serif" },
  sans: { name: 'Sans (Liberation Sans)', stack: "'Liberation Sans',Arial,Helvetica,'FolioSym',sans-serif" },
  mono: { name: 'Typewriter (Liberation Mono)', stack: "'Liberation Mono','Courier New',Courier,'FolioSym',monospace" },
  script: { name: 'Script (device font)', stack: "'Segoe Script','Bradley Hand','Noto Sans Display','Comic Sans MS',cursive" }
};
F.PAPERS = {
  ivory: { name: 'Ivory', bg: '#fbf7ec', ink: '#1f1b16' }, white: { name: 'White', bg: '#ffffff', ink: '#111111' },
  sepia: { name: 'Sepia', bg: '#f0e2c4', ink: '#3a2d1b' }, grey: { name: 'Grey', bg: '#e6e6e6', ink: '#1d1d1d' },
  night: { name: 'Night', bg: '#1d1d20', ink: '#d8d5cb' }
};
F.PRESETS = {
  tablet: { name: 'Tablet reader 125 × 185 mm (my earlier PDFs)', pw: 125, ph: 185, mt: 11, mb: 14, ms: 10, size: 14.5, lh: 1.38 },
  pocket: { name: 'Pocket paperback 108 × 175 mm', pw: 108, ph: 175, mt: 12, mb: 14, ms: 10, size: 10.5, lh: 1.38 },
  paperback: { name: 'Paperback 5 × 8 in (127 × 203 mm)', pw: 127, ph: 203, mt: 15, mb: 18, ms: 15, size: 11, lh: 1.38 },
  a5: { name: 'A5 148 × 210 mm', pw: 148, ph: 210, mt: 16, mb: 20, ms: 17, size: 11.5, lh: 1.4 },
  trade: { name: 'Trade 6 × 9 in (152 × 229 mm)', pw: 152, ph: 229, mt: 18, mb: 22, ms: 19, size: 12, lh: 1.4 },
  a4: { name: 'A4 210 × 297 mm', pw: 210, ph: 297, mt: 22, mb: 24, ms: 24, size: 12, lh: 1.5 },
  custom: { name: 'Custom size' }
};
F.defSettings = (preset) => {
  const p = F.PRESETS[preset] || F.PRESETS.tablet;
  return Object.assign({
    preset: preset || 'tablet', font: 'serif', justify: true, hyph: true, indent: 1.4, pspace: 0,
    chapSize: 1.5, chapBefore: 2.2, chapAfter: 1.6, sbOrn: '* * *', dropcap: false,
    numPos: 'bc', numSize: 8, head: 'none', paper: 'ivory', startRight: true, lang: 'en', printBg: false
  }, { pw: p.pw, ph: p.ph, mt: p.mt, mb: p.mb, ms: p.ms, size: p.size, lh: p.lh });
};
F.newBook = (title, author, preset) => ({
  id: 'b' + F.uid(), title: title || 'Untitled book', subtitle: '', author: author || '', created: Date.now(), updated: Date.now(),
  s: F.defSettings(preset), ch: [], cover: { color: '#2b3a67', color2: '#12151f', ink: '#f2e7c4', imageId: null }, words: 0, goal: 0, tags: ''
});
F.newChapter = (bookId, title, html) => ({ id: 'c' + F.uid(), bookId, title: title || 'Chapter', html: html || '<p><br></p>', words: 0, pages: 1, noNum: false, updated: Date.now() });

/* typography CSS for an element scope S (e.g. '.bk') */
F.bookCSS = function (b, S) {
  const s = b.s, f = F.FONTS[s.font] || F.FONTS.serif;
  const noind = [S + ' h1+p', S + ' h2+p', S + ' h3+p', S + ' h4+p', S + ' p.sb+p', S + ' p.ni', S + ' hr+p', S + ' .pgb+p', S + ' table+p', S + ' p.imgp+p', S + ' p.box+p', S + ' p.note+p', S + ' p.dc'].join(',');
  return [
    S + '{--bk:' + s.size + 'pt;font-family:' + f.stack + ';font-size:var(--bk);line-height:' + s.lh + ';text-align:' + (s.justify ? 'justify' : 'left') + ';hyphens:' + (s.hyph ? 'auto' : 'manual') + ';-webkit-hyphens:' + (s.hyph ? 'auto' : 'manual') + ';overflow-wrap:break-word;orphans:2;widows:2;font-kerning:normal}',
    S + ' p{margin:0 0 ' + s.pspace + 'em;text-indent:' + s.indent + 'em}',
    noind + '{text-indent:0}',
    S + ' h1{font-size:2.1em;line-height:1.15;text-align:center;font-weight:bold;margin:1.2em 0 .6em;text-indent:0;hyphens:manual;break-after:avoid}',
    S + ' h2{font-size:' + s.chapSize + 'em;line-height:1.2;text-align:center;font-weight:bold;margin:' + s.chapBefore + 'em 0 ' + s.chapAfter + 'em;text-indent:0;hyphens:manual;break-after:avoid}',
    S + '>h2:first-child,' + S + '>h1:first-child{margin-top:0;padding-top:' + s.chapBefore + 'em}',
    S + ' h3{font-size:1.1em;line-height:1.25;text-align:center;font-weight:bold;margin:1.6em 0 .8em;text-indent:0;hyphens:manual;break-after:avoid}',
    S + ' h4{font-size:1em;font-weight:bold;font-style:italic;text-align:left;margin:1.2em 0 .5em;text-indent:0;break-after:avoid}',
    S + ' p.c{text-align:center;text-indent:0}',
    S + ' p.sb{text-align:center;text-indent:0;margin:1.1em 0;letter-spacing:.15em}',
    S + ' p.epi{font-style:italic;text-align:right;margin:.8em 0 .8em 28%;text-indent:0}',
    S + ' p.verse{font-style:italic;margin:.5em 0 .5em 2em;text-align:left;text-indent:0}',
    S + ' p.letter{font-family:' + F.FONTS.mono.stack + ';font-size:.88em;text-align:left;margin:.7em 1em;text-indent:0;line-height:1.35}',
    S + ' p.box{border:.7pt solid currentColor;padding:.45em .8em;margin:.8em 0;text-indent:0;text-align:left;box-decoration-break:clone;-webkit-box-decoration-break:clone}',
    S + ' p.note{background:rgba(128,128,128,.16);padding:.45em .8em;margin:.8em 0;text-indent:0;text-align:left;border-left:3pt solid rgba(128,128,128,.5);box-decoration-break:clone;-webkit-box-decoration-break:clone}',
    S + ' p.cap{font-size:.8em;text-align:center;text-indent:0;font-style:italic;margin:.2em 0 .8em}',
    S + ' p.ded{font-style:italic;text-align:center;text-indent:0;margin:3em 15% 0}',
    S + ' blockquote{margin:.8em 1.6em;font-style:italic;text-indent:0}',
    S + ' blockquote p{text-indent:0}',
    S + ' ul,' + S + ' ol{margin:.4em 0;padding-left:1.8em;text-indent:0}',
    S + ' li{text-indent:0}',
    S + ' a{color:inherit;text-decoration:underline}',
    S + ' hr{border:0;border-top:.6pt solid currentColor;margin:1.2em 25%;opacity:.7}',
    S + ' hr.orn{border:0;text-align:center;margin:1em 0;opacity:1;height:auto}',
    S + ' .sc{font-variant:small-caps;letter-spacing:.03em}',
    S + ' .up{text-transform:uppercase;letter-spacing:.06em}',
    S + ' .ls{letter-spacing:.14em}',
    S + ' p.dc::first-letter{float:left;font-size:3.3em;line-height:.82;padding:.05em .08em 0 0;font-weight:bold}',
    S + ' img.im{max-width:100%;max-height:calc(var(--ph) - var(--mt) - var(--mb) - 2em);height:auto;object-fit:contain;text-indent:0}',
    S + ' p.imgp{text-indent:0;margin:.5em 0;text-align:center}',
    S + ' img.al-c{display:block;margin:.4em auto}',
    S + ' img.al-l{float:left;margin:.2em .9em .4em 0}',
    S + ' img.al-r{float:right;margin:.2em 0 .4em .9em}',
    S + ' img.al-i{display:inline-block;vertical-align:middle;margin:0 .1em}',
    S + ' img.bd{border:.7pt solid rgba(0,0,0,.65)}',
    S + ' img.sh{box-shadow:0 .15em .45em rgba(0,0,0,.4)}',
    S + ' table.tb{width:100%;border-collapse:collapse;margin:.7em 0;text-indent:0;font-size:.92em;text-align:left;break-inside:auto}',
    S + ' table.tb td,' + S + ' table.tb th{border:.6pt solid currentColor;padding:.25em .45em;vertical-align:top;text-indent:0}',
    S + ' table.tb th{background:rgba(128,128,128,.2);font-weight:bold}',
    S + ' .pgb{break-after:column;height:0;margin:0;padding:0;border:0;overflow:visible}',
    '@media print{' + S + ' .pgb{break-after:page}}'
  ].join('\n');
};

/* chapter / front-matter templates */
F.tpl = {
  chapter: (n) => '<h2>' + F.esc(n || 'Chapter') + '</h2><p><br></p>',
  title: (b) => '<p class="c" style="margin-top:28%"><br></p><h1>' + F.esc(b.title) + '</h1>' + (b.subtitle ? '<p class="c"><i>' + F.esc(b.subtitle) + '</i></p>' : '') + '<p class="c" style="margin-top:3em;font-size:1.25em">' + F.esc(b.author) + '</p>',
  copyright: (b) => '<p class="ni" style="margin-top:55%;font-size:.85em;text-align:left"><b>' + F.esc(b.title) + '</b></p><p class="ni" style="font-size:.85em;text-align:left">Copyright © ' + new Date().getFullYear() + ' ' + F.esc(b.author) + '</p><p class="ni" style="font-size:.85em;text-align:left">All rights reserved.</p><p class="ni" style="font-size:.85em;text-align:left">This is a work of fiction. Names, characters, places and incidents are products of the author’s imagination or are used fictitiously.</p>',
  dedication: () => '<p class="ded" style="margin-top:30%">For …</p>',
  epigraph: () => '<p class="epi" style="margin-top:25%">“Epigraph text.”</p><p class="epi" style="margin-top:0">— Source</p>',
  part: () => '<h1 style="margin-top:35%">Part One</h1><p class="c"><i>Subtitle</i></p>'
};

/* generated cover image (canvas) */
F.makeCover = async function (b, w = 1200, h = 1800) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const cv = b.cover || {};
  if (cv.imageId) {
    try {
      const m = await F.db.get('media', cv.imageId); const bmp = await createImageBitmap(m.blob);
      const k = Math.max(w / bmp.width, h / bmp.height); const dw = bmp.width * k, dh = bmp.height * k;
      g.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    } catch (e) { /* fall through to generated */ }
  }
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, cv.color || '#2b3a67'); gr.addColorStop(1, cv.color2 || '#12151f');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = cv.ink || '#f2e7c4'; g.globalAlpha = 0.55; g.lineWidth = 4; g.strokeRect(70, 70, w - 140, h - 140); g.lineWidth = 1.5; g.strokeRect(86, 86, w - 172, h - 172); g.globalAlpha = 1;
  g.fillStyle = cv.ink || '#f2e7c4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fam = "'Liberation Serif',serif";
  const wrap = (text, font, maxW) => { g.font = font; const words = String(text).split(/\s+/); const lines = []; let cur = ''; words.forEach((wd) => { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = t; }); if (cur) lines.push(cur); return lines; };
  let fs = 150, lines; do { lines = wrap(b.title, 'bold ' + fs + 'px ' + fam, w - 300); fs -= 8; } while (lines.length > 4 && fs > 60);
  fs += 8; const lh = fs * 1.12; let y = h * 0.38 - (lines.length - 1) * lh / 2; g.font = 'bold ' + fs + 'px ' + fam;
  lines.forEach((l) => { g.fillText(l, w / 2, y); y += lh; });
  if (b.subtitle) { g.font = 'italic 56px ' + fam; g.fillText(b.subtitle, w / 2, y + 20); }
  g.font = '64px ' + fam; g.fillText('✦', w / 2, h * 0.64); g.font = '78px ' + fam; g.fillText(b.author || '', w / 2, h * 0.84);
  return new Promise((r) => c.toBlob(r, 'image/png'));
};
})();
