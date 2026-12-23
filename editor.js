/* Folio - rich text engine on top of contenteditable */
(function () {
'use strict';
const F = window.F;
const ed = F.ed = { root: null, ctx: null };
let saved = null;

const BLOCK = /^(P|H[1-6]|LI|BLOCKQUOTE|TD|TH)$/;
const STYLES = {
  normal: { tag: 'p', cls: '', name: 'Normal paragraph' }, ni: { tag: 'p', cls: 'ni', name: 'No indent' },
  title: { tag: 'h1', cls: '', name: 'Title' }, chapter: { tag: 'h2', cls: '', name: 'Chapter heading' }, sub: { tag: 'h3', cls: '', name: 'Subheading' }, minor: { tag: 'h4', cls: '', name: 'Small heading' },
  quote: { tag: 'blockquote', cls: '', name: 'Block quote' }, epi: { tag: 'p', cls: 'epi', name: 'Epigraph' }, verse: { tag: 'p', cls: 'verse', name: 'Verse / lyrics' },
  letter: { tag: 'p', cls: 'letter', name: 'Letter / typewriter' }, box: { tag: 'p', cls: 'box', name: 'Framed box' }, note: { tag: 'p', cls: 'note', name: 'Shaded note' },
  cap: { tag: 'p', cls: 'cap', name: 'Caption' }, ded: { tag: 'p', cls: 'ded', name: 'Dedication' }, sb: { tag: 'p', cls: 'sb', name: 'Scene break' }, c: { tag: 'p', cls: 'c', name: 'Centered line' }
};
ed.STYLES = STYLES;
const FONTKEYS = Object.keys(F.FONTS);

/* ---------- init ---------- */
ed.init = function (root, ctx) {
  ed.destroy(); ed.root = root; ed.ctx = ctx;
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, true); } catch (e) { }
  ed._sel = () => { const s = getSelection(); if (s.rangeCount && root.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
  document.addEventListener('selectionchange', ed._sel);
  ed._onInput = (e) => { fixEmpty(); if (e && e.inputType === 'insertParagraph') fixAfterEnter(); ctx.onChange && ctx.onChange(e); };
  root.addEventListener('input', ed._onInput);
  root.addEventListener('paste', onPaste); root.addEventListener('drop', onDrop);
  root.addEventListener('click', onClick);
  root.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, true); } catch (e) { } });
};
ed.destroy = function () {
  if (!ed.root) return; document.removeEventListener('selectionchange', ed._sel);
  ed.root.removeEventListener('input', ed._onInput); ed.root.removeEventListener('paste', onPaste); ed.root.removeEventListener('drop', onDrop); ed.root.removeEventListener('click', onClick);
  ed.root = null; saved = null;
};
const changed = () => { if (ed.ctx && ed.ctx.onChange) ed.ctx.onChange(); };
ed.changed = changed;
function fixEmpty() {
  const r = ed.root; if (!r) return;
  if (!r.firstChild || (r.childNodes.length === 1 && r.firstChild.nodeName === 'BR')) { r.innerHTML = '<p><br></p>'; const rg = document.createRange(); rg.setStart(r.firstChild, 0); rg.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); }
  else if (r.firstChild.nodeType === 3 && r.childNodes.length) { /* stray text at root: wrap */
    const p = document.createElement('p'); const nodes = []; for (const n of Array.from(r.childNodes)) { if (n.nodeType === 3 || (n.nodeType === 1 && !BLOCK.test(n.tagName) && !/^(UL|OL|TABLE|HR|DIV)$/.test(n.tagName))) nodes.push(n); else break; }
    if (nodes.length) { r.insertBefore(p, nodes[0]); nodes.forEach((n) => p.appendChild(n)); const rg = document.createRange(); rg.selectNodeContents(p); rg.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); }
  }
}
function fixAfterEnter() {
  const s = getSelection(); if (!s.rangeCount) return; let n = s.anchorNode; n = n.nodeType === 3 ? n.parentNode : n; const b = n.closest && n.closest('p,h1,h2,h3,h4'); if (!b || !ed.root.contains(b)) return;
  const prev = b.previousElementSibling; if (prev && prev !== b) {
    ['dc', 'sb', 'ded'].forEach((c) => { if (b.classList.contains(c)) b.classList.remove(c); });
    if (!b.getAttribute('class')) b.removeAttribute('class');
    if (/^H[1-4]$/.test(prev.tagName) && b.tagName === prev.tagName && !b.textContent.trim()) { /* leave */ }
  }
}

/* ---------- selection helpers ---------- */
ed.saveSel = () => ed._sel && ed._sel();
ed.restoreSel = function () {
  if (!ed.root) return; ed.root.focus({ preventScroll: true });
  if (!saved) return; const s = getSelection(); s.removeAllRanges(); try { s.addRange(saved); } catch (e) { }
};
ed.hasSel = () => !!saved;
function curRange() { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; }
function blocksInSel() {
  const r = curRange(); if (!r || !ed.root.contains(r.commonAncestorContainer)) return [];
  const out = [];
  const w = document.createTreeWalker(ed.root, NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => (BLOCK.test(n.tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (r.intersectsNode(n) && !n.querySelector('p,h1,h2,h3,h4,li,blockquote,td,th') && !n.closest('.pgb')) out.push(n); }
  if (!out.length) { let n = r.startContainer; n = n.nodeType === 3 ? n.parentNode : n; while (n && n !== ed.root && !BLOCK.test(n.tagName)) n = n.parentNode; if (n && n !== ed.root) out.push(n); }
  return out;
}
ed.blocks = blocksInSel;
function retag(el, tag) {
  if (el.tagName.toLowerCase() === tag) return el;
  const s = getSelection(); const a = s.anchorNode, ao = s.anchorOffset, f = s.focusNode, fo = s.focusOffset;
  const n = document.createElement(tag); n.className = el.className; if (el.getAttribute('style')) n.setAttribute('style', el.getAttribute('style'));
  while (el.firstChild) n.appendChild(el.firstChild); el.replaceWith(n);
  try { if (a && a.isConnected && f && f.isConnected) s.setBaseAndExtent(a, ao, f, fo); } catch (e) { }
  return n;
}
function wrapMarker(fn) {
  const r = curRange(); if (!r) return;
  if (r.collapsed) {
    const sp = document.createElement('span'); sp.appendChild(document.createTextNode('\u200b')); fn(sp); r.insertNode(sp);
    const nr = document.createRange(); nr.setStart(sp.firstChild, 1); nr.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(nr); return;
  }
  document.execCommand('styleWithCSS', false, true); document.execCommand('fontSize', false, '7');
  F.$$('font[size="7"],[style*="xxx-large"]', ed.root).forEach((el) => {
    let sp = el;
    if (el.tagName === 'FONT') { sp = document.createElement('span'); while (el.firstChild) sp.appendChild(el.firstChild); el.replaceWith(sp); } else sp.style.removeProperty('font-size');
    if (!sp.getAttribute('style')) sp.removeAttribute('style'); fn(sp);
  });
}
const act = (fn) => { ed.restoreSel(); fn(); ed.saveSel(); changed(); };

/* ---------- character formatting ---------- */
ed.exec = (cmd, val) => act(() => document.execCommand(cmd, false, val == null ? null : val));
ed.setSize = (pt) => act(() => { const k = +(pt / ed.ctx.book().s.size).toFixed(4); wrapMarker((sp) => { sp.style.fontSize = 'calc(var(--bk)*' + k + ')'; }); });
ed.setFont = (key) => act(() => { const st = (F.FONTS[key] || F.FONTS.serif).stack; wrapMarker((sp) => { sp.style.fontFamily = st; }); });
ed.setColor = (c) => act(() => document.execCommand('foreColor', false, c));
ed.setHilite = (c) => act(() => { if (c) document.execCommand('hiliteColor', false, c); else document.execCommand('hiliteColor', false, 'transparent'); });
ed.charClass = (cls) => act(() => {
  const r = curRange(); if (!r) return; let n = r.startContainer; n = n.nodeType === 3 ? n.parentNode : n;
  const on = n.closest && n.closest('.' + cls) && ed.root.contains(n.closest('.' + cls));
  if (on) { F.$$('.' + cls, ed.root).forEach((e) => { if (r.intersectsNode(e)) { e.classList.remove(cls); if (!e.getAttribute('class')) e.removeAttribute('class'); if (e.tagName === 'SPAN' && !e.getAttribute('style') && !e.className) { while (e.firstChild) e.parentNode.insertBefore(e.firstChild, e); e.remove(); } } }); }
  else wrapMarker((sp) => sp.classList.add(cls));
});
ed.letterSpacing = (em) => act(() => wrapMarker((sp) => { sp.style.letterSpacing = em + 'em'; }));
ed.clearFormat = () => act(() => {
  document.execCommand('removeFormat'); blocksInSel().forEach((b) => { b.removeAttribute('style'); });
  const r = curRange(); if (r) F.$$('span', ed.root).forEach((e) => { if (r.intersectsNode(e) && (e.getAttribute('style') || e.className)) { e.removeAttribute('style'); e.removeAttribute('class'); } });
});

/* ---------- paragraph formatting ---------- */
ed.setStyle = (key) => act(() => {
  const st = STYLES[key]; if (!st) return;
  blocksInSel().forEach((b) => {
    if (b.tagName === 'LI' || b.tagName === 'TD' || b.tagName === 'TH') return;
    const keepAlign = false; b = retag(b, st.tag); b.className = st.cls; if (!keepAlign) b.style.textAlign = ''; if (!b.getAttribute('style')) b.removeAttribute('style'); if (!b.className) b.removeAttribute('class');
    if (key === 'sb' && !b.textContent.trim()) b.textContent = ed.ctx.book().s.sbOrn || '* * *';
  });
});
ed.blockToggle = (cls) => act(() => { const bs = blocksInSel(); const on = bs.every((b) => b.classList.contains(cls)); bs.forEach((b) => { if (b.tagName === 'LI') return; b.classList.toggle(cls, !on); if (!b.getAttribute('class')) b.removeAttribute('class'); }); });
ed.setAlign = (a) => act(() => document.execCommand({ left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' }[a]));
ed.setLH = (v) => act(() => blocksInSel().forEach((b) => { b.style.lineHeight = v || ''; if (!b.getAttribute('style')) b.removeAttribute('style'); }));
ed.setSpace = (before, after) => act(() => blocksInSel().forEach((b) => { if (before != null) b.style.marginTop = before === '' ? '' : before + 'em'; if (after != null) b.style.marginBottom = after === '' ? '' : after + 'em'; if (!b.getAttribute('style')) b.removeAttribute('style'); }));
ed.indent = (dir) => act(() => blocksInSel().forEach((b) => { const cur = parseFloat(b.style.marginLeft) || 0; const nv = Math.max(0, cur + dir * 1.5); b.style.marginLeft = nv ? nv + 'em' : ''; if (!b.getAttribute('style')) b.removeAttribute('style'); }));
ed.list = (ordered) => act(() => document.execCommand(ordered ? 'insertOrderedList' : 'insertUnorderedList'));
ed.undo = () => { ed.root.focus({ preventScroll: true }); document.execCommand('undo'); changed(); };
ed.redo = () => { ed.root.focus({ preventScroll: true }); document.execCommand('redo'); changed(); };

/* current state for the toolbar */
ed.state = function () {
  const r = curRange(); const o = {}; if (!r || !ed.root || !ed.root.contains(r.commonAncestorContainer)) return null;
  let n = r.startContainer; n = n.nodeType === 3 ? n.parentNode : n;
  const q = (c) => { try { return document.queryCommandState(c); } catch (e) { return false; } };
  o.b = q('bold'); o.i = q('italic'); o.u = q('underline'); o.s = q('strikeThrough'); o.sup = q('superscript'); o.sub = q('subscript'); o.ul = q('insertUnorderedList'); o.ol = q('insertOrderedList');
  const cs = getComputedStyle(n); o.sizePt = Math.round(parseFloat(cs.fontSize) * 0.75 * 10) / 10;
  o.align = cs.textAlign === 'start' ? 'left' : cs.textAlign; o.color = cs.color;
  const ff = (cs.fontFamily || '').toLowerCase(); o.font = FONTKEYS.find((k) => ff.indexOf(F.FONTS[k].stack.split(',')[0].replace(/'/g, '').toLowerCase()) === 0) || 'serif';
  const b = n.closest && n.closest('p,h1,h2,h3,h4,blockquote,li'); o.block = b; o.style = 'normal';
  if (b) { const t = b.tagName.toLowerCase(); for (const k in STYLES) { const s = STYLES[k]; if (s.tag === t && (s.cls ? b.classList.contains(s.cls) : !b.className)) { o.style = k; break; } } if (!STYLES[o.style] || (o.style === 'normal' && t !== 'p')) { const m = Object.keys(STYLES).find((k) => STYLES[k].tag === t); if (m) o.style = m; } o.dc = b.classList.contains('dc'); o.ni = b.classList.contains('ni'); }
  o.inTable = !!(n.closest && n.closest('table')); return o;
};

/* ---------- inserts ---------- */
function afterBlock(node) {
  const bs = blocksInSel(); let b = bs.length ? bs[bs.length - 1] : null;
  if (b) { const t = b.closest('table'); if (t) b = t; const l = b.closest('ul,ol'); if (l) b = l; if (b.parentNode.tagName === 'BLOCKQUOTE') b = b.parentNode; }
  if (b && ed.root.contains(b)) b.after(node); else ed.root.appendChild(node);
}
ed.insertBlock = (htmlStr, trailingP) => act(() => {
  const t = document.createElement('template'); t.innerHTML = htmlStr; const nodes = Array.from(t.content.childNodes);
  const anchor = nodes[0];
  let ref = null; nodes.forEach((n, i) => { if (i === 0) afterBlock(n); else ref.after(n); ref = n; });
  if (trailingP !== false && ref && !ref.nextElementSibling) ref.after(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
  const last = ref || anchor; if (last && last.nextElementSibling) { const rg = document.createRange(); rg.setStart(last.nextElementSibling, 0); rg.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); }
});
ed.insertOrn = (g) => ed.insertBlock('<p class="sb">' + F.esc(g || '❦') + '</p>');
ed.insertRule = () => ed.insertBlock('<hr>');
ed.insertPageBreak = () => ed.insertBlock('<div class="pgb" contenteditable="false"></div>');
ed.insertText = (t) => act(() => document.execCommand('insertText', false, t));
ed.insertLink = async () => {
  ed.saveSel(); const url = await F.ask('Link address', 'https://'); if (url == null) return; act(() => { if (!url || url === 'https://') document.execCommand('unlink'); else document.execCommand('createLink', false, url); });
};
ed.insertTable = (rows, cols) => {
  let h = '<table class="tb"><tbody>'; for (let r = 0; r < rows; r++) { h += '<tr>'; for (let c = 0; c < cols; c++) h += '<td><br></td>'; h += '</tr>'; } h += '</tbody></table>';
  ed.insertBlock(h);
};
ed.tableOp = (op) => act(() => {
  const r = curRange(); if (!r) return; let n = r.startContainer; n = n.nodeType === 3 ? n.parentNode : n; const td = n.closest('td,th'), tb = n.closest('table'); if (!td || !tb) return;
  const tr = td.parentNode, ci = Array.prototype.indexOf.call(tr.children, td), rows = Array.from(tb.rows);
  const mk = (tag) => Object.assign(document.createElement(tag || 'td'), { innerHTML: '<br>' });
  if (op === 'rowBelow') { const nr = document.createElement('tr'); for (let i = 0; i < tr.children.length; i++) nr.appendChild(mk()); tr.after(nr); }
  else if (op === 'rowAbove') { const nr = document.createElement('tr'); for (let i = 0; i < tr.children.length; i++) nr.appendChild(mk()); tr.before(nr); }
  else if (op === 'colRight') rows.forEach((rw) => { const c = rw.children[ci]; if (c) c.after(mk(c.tagName.toLowerCase())); });
  else if (op === 'colLeft') rows.forEach((rw) => { const c = rw.children[ci]; if (c) c.before(mk(c.tagName.toLowerCase())); });
  else if (op === 'delRow') { if (rows.length > 1) tr.remove(); else tb.remove(); }
  else if (op === 'delCol') { if (tr.children.length > 1) rows.forEach((rw) => rw.children[ci] && rw.children[ci].remove()); else tb.remove(); }
  else if (op === 'delTable') tb.remove();
  else if (op === 'header') { const first = rows[0]; const isH = first.children[0] && first.children[0].tagName === 'TH'; Array.from(first.children).forEach((c) => { const nn = document.createElement(isH ? 'td' : 'th'); nn.innerHTML = c.innerHTML; c.replaceWith(nn); }); }
});

/* ---------- images ---------- */
ed.imageHTML = (id, w, h, o = {}) => '<img class="im ' + (o.al || 'al-c') + '" data-m="' + id + '" alt="' + F.esc(o.alt || '') + '" ' + (o.ink ? 'data-ink="1" ' : '') + 'style="' + (o.style || ('width:' + (o.pct || 70) + '%')) + ';aspect-ratio:' + w + '/' + h + '">';
ed.insertImages = async (files) => {
  const bid = ed.ctx.book().id; let n = 0;
  for (const f of files) {
    if (!/^image\//.test(f.type)) continue;
    const p = await F.imgProcess(f); const id = await F.media.add(p.blob, bid, { w: p.w, h: p.h, name: f.name || 'image' });
    const pct = p.w > p.h * 1.1 ? 80 : (p.h > p.w * 1.1 ? 55 : 65);
    ed.insertBlock('<p class="imgp">' + ed.imageHTML(id, p.w, p.h, { pct }) + '</p>', true); n++;
  }
  await F.media.fill(ed.root); changed(); if (n) F.toast(n > 1 ? n + ' images added' : 'Image added — tap it to resize or align');
};
ed.insertInk = async (res, o = {}) => {
  const bid = ed.ctx.book().id; const id = await F.media.add(res.blob, bid, { w: res.w, h: res.h, name: 'drawing', ink: o.ink || null });
  if (o.inline) { ed.restoreSel(); const html = ed.imageHTML(id, res.w, res.h, { al: 'al-i', ink: !!o.ink, style: 'height:1.7em;width:auto' }); document.execCommand('insertHTML', false, html + '&nbsp;'); }
  else ed.insertBlock('<p class="imgp">' + ed.imageHTML(id, res.w, res.h, { ink: !!o.ink, pct: o.pct || 75 }) + '</p>', true);
  await F.media.fill(ed.root); changed();
};
ed.newSketch = async () => {
  ed.saveSel(); const r = await F.sketch({ title: 'New drawing' }); if (!r) return;
  await ed.insertInk(r, { ink: { strokes: r.strokes, cw: r.cw, ch: r.ch, bg: r.bg, crop: r.crop }, pct: Math.min(85, Math.max(30, Math.round(r.w / (r.h) * 38))) });
};
async function editSketch(img) {
  const id = img.getAttribute('data-m'); const m = await F.db.get('media', id); if (!m || !m.ink) { F.toast('This picture has no editable strokes'); return; }
  const r = await F.sketch({ title: 'Edit drawing', strokes: m.ink.strokes, w: m.ink.cw, h: m.ink.ch, bg: m.ink.bg, crop: m.ink.crop, okLabel: 'Save' }); if (!r) return;
  m.blob = r.blob; m.w = r.w; m.h = r.h; m.ink = { strokes: r.strokes, cw: r.cw, ch: r.ch, bg: r.bg, crop: r.crop }; await F.db.put('media', m);
  F.media.invalidate(id); F.$$('img[data-m="' + id + '"]', ed.root).forEach((i) => { i.removeAttribute('data-ld'); i.style.aspectRatio = r.w + '/' + r.h; }); await F.media.fill(ed.root); changed();
}
function onClick(e) {
  const t = e.target;
  if (t.tagName === 'IMG' && t.hasAttribute('data-m')) { showImgTools(t); return; }
  if (t.classList && t.classList.contains('pgb')) { F.menu(t, [{ label: 'Remove page break', icon: 'trash', fn: () => { t.remove(); changed(); } }]); }
}
function showImgTools(img) {
  const box = F.h('div', { class: 'imgtools' });
  const w = F.h('input', { type: 'range', min: 8, max: 100, value: parseFloat(img.style.width) || 60, oninput: (e) => { img.style.width = e.target.value + '%'; img.style.height = ''; wl.textContent = e.target.value + '%'; changed(); } });
  const wl = F.h('span', { class: 'sm', text: (parseFloat(img.style.width) || 60) + '%' });
  const setAl = (c) => { ['al-l', 'al-c', 'al-r', 'al-i'].forEach((x) => img.classList.remove(x)); img.classList.add(c); if (c === 'al-i') { } changed(); };
  const tog = (c) => { img.classList.toggle(c); changed(); };
  const b = (label, fn) => F.h('button', { class: 'btn sm', onclick: fn }, label);
  box.append(F.h('div', { class: 'row' }, F.h('span', { class: 'lbl', text: 'Width' }), w, wl),
    F.h('div', { class: 'row' }, b('Float left', () => setAl('al-l')), b('Center', () => setAl('al-c')), b('Float right', () => setAl('al-r')), b('Inline', () => { img.style.width = ''; img.style.height = '1.7em'; setAl('al-i'); })),
    F.h('div', { class: 'row' }, b('Border', () => tog('bd')), b('Shadow', () => tog('sh')), b('Full width', () => { img.style.width = '100%'; img.style.height = ''; setAl('al-c'); w.value = 100; wl.textContent = '100%'; }),
      b('Caption', () => { const p = img.closest('p'); const cp = document.createElement('p'); cp.className = 'cap'; cp.textContent = 'Caption'; (p || img).after(cp); F.closePop(); changed(); })),
    F.h('div', { class: 'row' }, b('Alt text', async () => { const v = await F.ask('Picture description (for e-readers)', img.alt || ''); if (v != null) { img.alt = v; changed(); } }),
      img.hasAttribute('data-ink') ? b('Edit drawing', () => { F.closePop(); editSketch(img); }) : null,
      b('Remove', () => { const p = img.closest('p.imgp'); (p && p.textContent.trim() === '' ? p : img).remove(); F.closePop(); changed(); })));
  F.pop(img, box, { cls: 'imgpop' });
}
ed.showImgTools = showImgTools;

/* ---------- paste / drop ---------- */
const ALLOW = /^(P|BR|B|STRONG|I|EM|U|S|STRIKE|SUB|SUP|H1|H2|H3|H4|BLOCKQUOTE|UL|OL|LI|A|HR|SPAN|TABLE|TBODY|THEAD|TR|TD|TH|DIV)$/;
function sanitizeNode(src, dst) {
  src.childNodes.forEach((n) => {
    if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
    if (n.nodeType !== 1) return; const t = n.tagName;
    if (/^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|IMG|SVG|CANVAS|IFRAME|OBJECT)$/.test(t)) return;
    if (!ALLOW.test(t)) { sanitizeNode(n, dst); return; }
    const st = n.getAttribute('style') || ''; let tag = t === 'DIV' ? 'P' : t;
    if (t === 'SPAN') {
      let cur = dst; const mk = (x) => { const e = document.createElement(x); cur.appendChild(e); cur = e; };
      if (/font-weight:\s*(bold|[6-9]00)/i.test(st)) mk('b'); if (/font-style:\s*italic/i.test(st)) mk('i'); if (/text-decoration[^;]*underline/i.test(st)) mk('u');
      sanitizeNode(n, cur); return;
    }
    if ((t === 'B' || t === 'STRONG') && /font-weight:\s*(normal|400)/i.test(st)) { sanitizeNode(n, dst); return; }
    const e = document.createElement(tag); if (t === 'A') { const h = n.getAttribute('href'); if (h && /^(https?:|mailto:)/i.test(h)) e.setAttribute('href', h); }
    const al = /text-align:\s*(left|right|center|justify)/i.exec(st); if (al && /^(P|H\d|BLOCKQUOTE|LI|TD|TH)$/.test(tag)) e.style.textAlign = al[1];
    sanitizeNode(n, e); dst.appendChild(e);
  });
}
ed.sanitize = (html) => { const d = new DOMParser().parseFromString(html, 'text/html'); const o = document.createElement('div'); sanitizeNode(d.body, o); return o.innerHTML; };
function onPaste(e) {
  const cd = e.clipboardData; if (!cd) return;
  const files = Array.from(cd.files || []).filter((f) => /^image\//.test(f.type));
  if (files.length) { e.preventDefault(); ed.insertImages(files); return; }
  const html = cd.getData('text/html');
  if (html && !e.shiftKey) { e.preventDefault(); const clean = ed.sanitize(html); if (clean.trim()) document.execCommand('insertHTML', false, clean); else document.execCommand('insertText', false, cd.getData('text/plain')); changed(); }
}
function onDrop(e) {
  const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((f) => /^image\//.test(f.type));
  if (files.length) { e.preventDefault(); ed.insertImages(files); }
}

/* ---------- serialization ---------- */
ed.cleanHTML = function (root) {
  const c = (root || ed.root).cloneNode(true);
  F.$$('img[data-m]', c).forEach((i) => { i.removeAttribute('src'); i.removeAttribute('data-ld'); });
  F.$$('[contenteditable]', c).forEach((e) => e.removeAttribute('contenteditable'));
  F.$$('span', c).forEach((s) => { if (!s.textContent.replace(/\u200b/g, '') && !s.querySelector('img')) s.remove(); });
  let h = c.innerHTML.replace(/\u200b/g, '');
  return h.replace(/<div class="pgb"( contenteditable="false")?><\/div>/g, '<div class="pgb"></div>');
};
ed.prepareHTML = (html) => (html || '<p><br></p>').replace(/<div class="pgb"><\/div>/g, '<div class="pgb" contenteditable="false"></div>');
ed.text = (root) => (root || ed.root).innerText || '';

/* find helpers for search */
ed.textRange = function (root, start, len) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let pos = 0, sN, sO, eN, eO;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const l = n.nodeValue.length; if (sN == null && start < pos + l) { sN = n; sO = start - pos; }
    if (sN != null && start + len <= pos + l) { eN = n; eO = start + len - pos; break; } pos += l;
  }
  if (!sN || !eN) return null; const r = document.createRange(); r.setStart(sN, sO); r.setEnd(eN, eO); return r;
};
ed.plain = (root) => { let s = ''; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) s += n.nodeValue; return s; };
})();
