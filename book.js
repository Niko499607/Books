/* Folio - book view: open-book layout, chapters, toolbar, settings, search, history */
(function () {
'use strict';
const F = window.F;
const B = F.Book = {};
const S = { book: null, chs: {}, cur: null, spread: 0, n: 1, off: 0, sp: true, scale: 1, mode: 'auto', zoom: 1, dirty: false, lastSnap: 0, snapDirty: false, base: 0, todayBase: 0 };
let el = {}, ro = null, pageObs = null;

B.current = () => S.book; B.state = () => S;

/* ================= open ================= */
B.open = async function (bookId, chapterId) {
  const book = await F.db.get('books', bookId); if (!book) return F.App.shelf();
  S.book = book; S.mode = book.mode || 'auto'; S.zoom = 1;
  const list = await F.db.by('chapters', 'bookId', book.id); S.chs = {}; list.forEach((c) => (S.chs[c.id] = c));
  book.ch = (book.ch || []).filter((id) => S.chs[id]); list.forEach((c) => { if (book.ch.indexOf(c.id) < 0) book.ch.push(c.id); });
  if (!book.ch.length) { const c = F.newChapter(book.id, 'Chapter 1', F.tpl.chapter('Chapter 1')); S.chs[c.id] = c; book.ch.push(c.id); await F.db.put('chapters', c); await F.db.put('books', book); }
  const today = F.today(); if (!book.daily || book.daily.d !== today) { book.daily = { d: today, base: sumWords() }; await F.db.put('books', book); }
  buildUI(); applyBookCSS(); await loadFonts();
  await openChapter(chapterId || book.last || book.ch[0], 'first', true);
  measureAll();
  F.persist();
};
const sumWords = () => Object.values(S.chs).reduce((a, c) => a + (c.words || 0), 0);
const order = () => S.book.ch.map((id) => S.chs[id]);
const saveBook = async () => { S.book.updated = Date.now(); await F.db.put('books', S.book); };

/* ================= UI shell ================= */
function buildUI() {
  const root = F.$('#app'); root.innerHTML = ''; document.body.classList.remove('focus');
  el.status = F.h('span', { class: 'status', text: 'Saved' });
  el.ttl = F.h('div', { class: 'ttl' }, F.h('b'), F.h('small'));
  const ib = (icon, title, fn, cls) => F.h('button', { class: 'ibtn' + (cls ? ' ' + cls : ''), title, html: F.ic(icon), onclick: fn });
  el.modeBtn = ib('pages', 'Layout', (e) => modeMenu(e.currentTarget)); el.zoomBtn = ib('zoom', 'Zoom', (e) => zoomMenu(e.currentTarget));
  const bar = F.h('div', { class: 'bar' }, ib('back', 'Back to shelf', () => B.close()), ib('list', 'Chapters', () => toggleDrawer()), el.ttl, F.h('span', { class: 'grow' }), el.status,
    ib('search', 'Find & replace (Ctrl+F)', () => openFind()), ib('note', 'Notes & references', () => F.Notes.toggle({ book: () => S.book, onDock: () => relayout() })), el.modeBtn, el.zoomBtn,
    ib('save', 'Save now (Ctrl+S)', () => { saveNow(true); }), ib('menu', 'Menu', (e) => bookMenu(e.currentTarget)));
  el.fmt = buildFmt();
  el.txt = F.h('div', { class: 'pg-txt bk', contenteditable: 'true', spellcheck: 'true' });
  el.pl = F.h('div', { class: 'paper pl' }, F.h('span', { class: 'hd' }), F.h('span', { class: 'pn' })); el.pr = F.h('div', { class: 'paper pr' }, F.h('span', { class: 'hd' }), F.h('span', { class: 'pn' }));
  el.spine = F.h('div', { class: 'spine' });
  el.vp = F.h('div', { class: 'pg-vp' }, el.pl, el.pr, el.spine, el.txt);
  el.scale = F.h('div', { class: 'bk-scale' }, el.vp);
  el.wrap = F.h('div', { class: 'bk-wrap' }, el.scale);
  el.prev = F.h('button', { class: 'nav prev', html: F.ic('back', 26), title: 'Previous page', onclick: () => flip(-1), onmousedown: (e) => e.preventDefault() });
  el.next = F.h('button', { class: 'nav next', html: F.ic('fwd', 26), title: 'Next page', onclick: () => flip(1), onmousedown: (e) => e.preventDefault() });
  el.stage = F.h('div', { class: 'stage' }, el.wrap, el.prev, el.next);
  el.info = F.h('span', { class: 'pinfo' }); el.words = F.h('span', { class: 'winfo' });
  const foot = F.h('div', { class: 'foot' }, F.h('button', { class: 'ibtn', html: F.ic('back'), onclick: () => flip(-1) }), el.info, el.words, F.h('button', { class: 'ibtn', html: F.ic('fwd'), onclick: () => flip(1) }));
  el.exitFocus = F.h('button', { class: 'exitfocus', onclick: () => document.body.classList.remove('focus'), text: 'Exit focus' });
  root.append(bar, el.fmt, el.stage, foot, el.exitFocus);
  F.ed.init(el.txt, { book: () => S.book, onChange: onEdit });
  el.txt.addEventListener('keydown', onKey); document.addEventListener('keydown', onDocKey);
  el.txt.addEventListener('load', () => relayoutSoon(), true);
  document.addEventListener('selectionchange', selSoon);
  if (ro) ro.disconnect(); ro = new ResizeObserver(() => relayoutSoon()); ro.observe(el.stage);
  el.stage.addEventListener('wheel', (e) => { if (e.ctrlKey || Math.abs(e.deltaY) < 30 || S.zoom !== 1) return; e.preventDefault(); if (Date.now() - (S.wheelT || 0) > 380) { S.wheelT = Date.now(); flip(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
  let sx = null; el.stage.addEventListener('pointerdown', (e) => { sx = e.target.closest('.pg-txt') || e.target.closest('.nav') || e.target.closest('button') ? null : [e.clientX, e.clientY]; });
  el.stage.addEventListener('pointerup', (e) => { if (!sx) return; const dx = e.clientX - sx[0], dy = e.clientY - sx[1]; if (Math.abs(dx) > 50 && Math.abs(dy) < 70) flip(dx < 0 ? 1 : -1); sx = null; });
  window.addEventListener('beforeunload', B._unload = () => { saveNow(); }); document.addEventListener('visibilitychange', B._vis = () => { if (document.hidden) saveNow(); });
  window.addEventListener('resize', relayoutSoon); window.addEventListener('orientationchange', () => setTimeout(relayoutSoon, 200));
  clearInterval(B._iv); B._iv = setInterval(() => { if (S.dirty) saveNow(); if (S.snapDirty && Date.now() - S.lastSnap > 600000) snapCurrent(); }, 15000);
}
B.close = async function () {
  await saveNow(); if (S.snapDirty) await snapCurrent(); clearInterval(B._iv); F.Notes.close(); F.ed.destroy(); F.closePop();
  document.removeEventListener('keydown', onDocKey); document.removeEventListener('selectionchange', selSoon); window.removeEventListener('beforeunload', B._unload); document.removeEventListener('visibilitychange', B._vis);
  window.removeEventListener('resize', relayoutSoon); if (ro) ro.disconnect(); S.book.last = S.cur && S.cur.id; await saveBook(); document.body.classList.remove('ndocked', 'padopen', 'focus');
  F.App.shelf();
};

/* ================= book CSS & fonts ================= */
function applyBookCSS() {
  const s = S.book.s, p = F.PAPERS[s.paper] || F.PAPERS.ivory; let st = F.$('#bkcss'); if (!st) { st = F.h('style', { id: 'bkcss' }); document.head.appendChild(st); }
  st.textContent = F.bookCSS(S.book, '.bk'); el.wrap.style.setProperty('--paper', p.bg); el.wrap.style.setProperty('--ink', p.ink);
  el.wrap.classList.toggle('night', s.paper === 'night'); el.txt.setAttribute('lang', s.lang || 'en');
}
async function loadFonts() {
  const fam = ((F.FONTS[S.book.s.font] || {}).stack || '').split(',')[0].replace(/'/g, '');
  try { await Promise.all(['', 'bold ', 'italic ', 'italic bold '].map((w) => document.fonts.load(w + '14pt "' + fam + '"', 'AaЖж'))); await document.fonts.ready; } catch (e) { }
}

/* ================= layout ================= */
const isSpread = () => (S.mode === 'auto' ? el.stage.clientWidth >= el.stage.clientHeight * 0.95 && el.stage.clientWidth > 640 : S.mode === 'spread');
let rlq = 0; const relayoutSoon = () => { if (rlq) return; rlq = requestAnimationFrame(() => { rlq = 0; relayout(); followCaret(); }); };
function relayout() {
  if (!S.cur || !el.txt || !el.txt.isConnected) return; const s = S.book.s; const sp = isSpread(); S.sp = sp; S.off = sp && s.startRight ? 1 : 0;
  const w = el.wrap.style; w.setProperty('--pw', s.pw + 'mm'); w.setProperty('--ph', s.ph + 'mm'); w.setProperty('--mt', s.mt + 'mm'); w.setProperty('--mb', s.mb + 'mm'); w.setProperty('--ms', s.ms + 'mm'); w.setProperty('--off', S.off);
  el.vp.style.width = (sp ? 2 * s.pw : s.pw) + 'mm'; el.vp.style.height = s.ph + 'mm';
  el.pr.style.display = sp ? '' : 'none'; el.spine.style.display = sp ? '' : 'none';
  const pwpx = F.mm(s.pw); S.n = Math.max(1, Math.round((el.txt.scrollWidth + F.mm(2 * s.ms)) / pwpx)); S.cur.pages = S.n;
  const vpW = F.mm(sp ? 2 * s.pw : s.pw), vpH = F.mm(s.ph), r = el.stage.getBoundingClientRect(); const aw = Math.max(80, r.width - 28), ah = Math.max(80, r.height - 20);
  const k = Math.min(aw / vpW, ah / vpH) * S.zoom; S.scale = k;
  el.vp.style.transform = 'scale(' + k + ')'; el.scale.style.width = vpW * k + 'px'; el.scale.style.height = vpH * k + 'px';
  el.stage.classList.toggle('big', vpW * k > aw + 2 || vpH * k > ah + 2);
  setSpread(S.spread, false); updateFoot();
}
const totalSpreads = () => (S.sp ? Math.ceil((S.n + S.off) / 2) : S.n);
function setSpread(i, anim) {
  const tot = totalSpreads(); i = F.clamp(i, 0, tot - 1); S.spread = i; const s = S.book.s;
  el.txt.style.transition = anim ? 'transform .26s cubic-bezier(.3,.7,.3,1)' : 'none'; el.txt.style.transform = 'translateX(' + (-i * (S.sp ? 2 : 1) * s.pw) + 'mm)';
  const L = S.sp ? 2 * i : i; paperFor(el.pl, L); if (S.sp) paperFor(el.pr, L + 1);
  el.prev.classList.toggle('dis', i === 0 && idxOf(S.cur) === 0); el.next.classList.toggle('dis', i === tot - 1 && idxOf(S.cur) === S.book.ch.length - 1);
  updateFoot();
}
function paperFor(p, slot) {
  const s = S.book.s, ok = slot >= S.off && slot < S.n + S.off; const num = S.base + (slot - S.off) + 1;
  const pn = F.$('.pn', p), hd = F.$('.hd', p); p.classList.toggle('blank', !ok);
  pn.textContent = ok && s.numPos !== 'none' && !S.cur.noNum ? num : ''; pn.className = 'pn ' + (s.numPos === 'bo' && S.sp ? (slot % 2 === 0 ? 'o-l' : 'o-r') : 'c'); pn.style.fontSize = s.numSize + 'px';
  hd.textContent = ok && s.head !== 'none' && !S.cur.noNum ? (s.head === 'title' ? S.book.title : S.book.author) : '';
}
function updateFoot() {
  const total = Object.keys(S.chs).reduce((a, id) => a + (S.chs[id].pages || 1), 0) || S.n; const L = S.sp ? 2 * S.spread : S.spread; const a = Math.max(1, S.base + L - S.off + 1), b = Math.min(total, S.base + (S.sp ? L + 1 : L) - S.off + 1);
  el.info.textContent = 'Page ' + (S.sp && b > a ? a + '–' + b : Math.min(a, total)) + ' of ' + total;
  const w = S.book.words || 0; el.words.textContent = F.fmtNum(S.cur ? S.cur.words || 0 : 0) + ' words here · ' + F.fmtNum(w) + ' in book' + (w - (S.book.daily ? S.book.daily.base : w) > 0 ? ' · +' + F.fmtNum(w - S.book.daily.base) + ' today' : '');
}
const idxOf = (c) => S.book.ch.indexOf(c.id);
async function flip(d) {
  const tot = totalSpreads(), i = S.spread + d;
  if (i >= 0 && i < tot) { setSpread(i, true); return; }
  const k = idxOf(S.cur) + d; if (k < 0) return F.toast('You are at the beginning'); if (k >= S.book.ch.length) { F.toast('End of the book — add a chapter from the chapter list'); return; }
  await openChapter(S.book.ch[k], d > 0 ? 'first' : 'last');
}
function caretToSpread() {
  if (!document.caretRangeFromPoint) return; const s = S.book.s, r = el.vp.getBoundingClientRect(), k = S.scale; const L = S.sp ? 2 * S.spread : S.spread; let slot = L; if (slot < S.off) slot++;
  const x = r.left + ((slot - L) * s.pw + s.ms + 3) * 3.7795 * k, y = r.top + (s.mt + 4) * 3.7795 * k; const rg = document.caretRangeFromPoint(x, y);
  if (rg && el.txt.contains(rg.startContainer)) { const se = getSelection(); se.removeAllRanges(); se.addRange(rg); }
}
let selQ = 0; const selSoon = () => { if (selQ) return; selQ = requestAnimationFrame(() => { selQ = 0; if (el.txt && el.txt.contains(getSelection().anchorNode)) updateFmt(); }); };
function followCaret() {
  const sel = getSelection(); if (!sel.rangeCount || !el.txt.contains(sel.anchorNode) || document.activeElement !== el.txt) return;
  const r = sel.getRangeAt(0).cloneRange(); r.collapse(false); let rc = r.getClientRects()[0] || r.getBoundingClientRect();
  if (!rc || (!rc.width && !rc.height && !rc.left)) { let n = sel.focusNode; n = n.nodeType === 3 ? n.parentElement : n; rc = n.getBoundingClientRect(); }
  const base = el.txt.getBoundingClientRect(); const x = (rc.left - base.left) / S.scale / 3.7795; const col = Math.floor(x / S.book.s.pw); const slot = col + S.off;
  const idx = S.sp ? Math.floor(slot / 2) : slot; if (idx !== S.spread && idx >= 0) setSpread(idx, true);
}

/* ================= chapters ================= */
async function openChapter(id, where, first) {
  if (!first) { await saveNow(); if (S.snapDirty) await snapCurrent(); }
  const c = S.chs[id] || S.chs[S.book.ch[0]]; S.cur = c; S.base = 0; for (const x of order()) { if (x.id === c.id) break; S.base += x.pages || 1; }
  el.txt.innerHTML = F.ed.prepareHTML(c.html); S.dirty = false; S.snapDirty = false; S.lastSnap = Date.now();
  await F.media.fill(el.txt); S.spread = 0; relayout();
  if (where === 'last') setSpread(totalSpreads() - 1, false);
  S.book.last = c.id; titleBar(); F.$$('.drawer .ci').forEach((x) => x.classList.toggle('on', x.dataset.id === c.id)); updateFmt();
  if (!first) { saveBook(); }
}
function titleBar() { F.$('b', el.ttl).textContent = S.book.title; F.$('small', el.ttl).textContent = S.cur ? S.cur.title : ''; }
async function addChapter(html, title, afterId) {
  const n = order().length + 1; const c = F.newChapter(S.book.id, title || 'Chapter ' + n, html || F.tpl.chapter(title || 'Chapter ' + n)); S.chs[c.id] = c;
  const at = afterId ? S.book.ch.indexOf(afterId) + 1 : S.book.ch.length; S.book.ch.splice(at, 0, c.id); await F.db.put('chapters', c); await saveBook();
  await openChapter(c.id, 'first'); renderDrawer(); measureAll(); return c;
}
let drawer = null;
function toggleDrawer() { if (drawer) { drawer.remove(); drawer = null; return; } drawer = F.h('div', { class: 'drawer' }); el.stage.parentNode.appendChild(drawer); renderDrawer(); }
function renderDrawer() {
  if (!drawer) return; drawer.innerHTML = '';
  const head = F.h('div', { class: 'dhead' }, F.h('b', { text: 'Chapters' }), F.h('span', { class: 'grow' }), F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: toggleDrawer }));
  const tools = F.h('div', { class: 'dtools' }, F.h('button', { class: 'btn pri', onclick: () => addChapter(null, null, S.cur && S.cur.id) }, '+ Chapter'),
    F.h('button', { class: 'btn', onclick: (e) => F.menu(e.currentTarget, [{ label: 'Title page', fn: () => addChapter(F.tpl.title(S.book), 'Title page', null).then(noNumOn) }, { label: 'Copyright page', fn: () => addChapter(F.tpl.copyright(S.book), 'Copyright', null).then(noNumOn) }, { label: 'Dedication', fn: () => addChapter(F.tpl.dedication(), 'Dedication', null).then(noNumOn) }, { label: 'Epigraph', fn: () => addChapter(F.tpl.epigraph(), 'Epigraph', null).then(noNumOn) }, { label: 'Part divider', fn: () => addChapter(F.tpl.part(), 'Part', null).then(noNumOn) }]) }, '+ Front matter'),
    F.h('button', { class: 'btn', onclick: showDeleted }, 'Deleted'));
  const list = F.h('div', { class: 'clist' });
  order().forEach((c, i) => list.appendChild(F.h('div', { class: 'ci' + (S.cur && c.id === S.cur.id ? ' on' : ''), 'data-id': c.id },
    F.h('button', { class: 'ct', onclick: () => { openChapter(c.id, 'first'); if (innerWidth < 900) toggleDrawer(); } }, F.h('span', { class: 'cn', text: c.title || 'Untitled' }), F.h('small', { text: F.fmtNum(c.words || 0) + ' words · ' + (c.pages || 1) + ' p.' + (c.noNum ? ' · no page no.' : '') })),
    F.h('button', { class: 'ibtn', html: F.ic('more'), onclick: (e) => chapterMenu(e.currentTarget, c, i) }))));
  drawer.append(head, tools, list);
}
const noNumOn = async (c) => { c.noNum = true; await F.db.put('chapters', c); renderDrawer(); relayout(); };
function chapterMenu(a, c, i) {
  F.menu(a, [{ label: 'Rename', fn: async () => { const v = await F.ask('Chapter name', c.title); if (v) { c.title = v; c.lockTitle = true; await F.db.put('chapters', c); renderDrawer(); titleBar(); } } },
    { label: 'Move up', icon: 'up', dis: i === 0, fn: () => moveCh(c, -1) }, { label: 'Move down', icon: 'down', dis: i === order().length - 1, fn: () => moveCh(c, 1) },
    { label: 'Duplicate', icon: 'copy', fn: () => dupCh(c) }, { label: c.noNum ? 'Show page numbers here' : 'Hide page numbers here', fn: async () => { c.noNum = !c.noNum; await F.db.put('chapters', c); renderDrawer(); relayout(); } },
    { label: 'History / restore', icon: 'clock', fn: () => history(c) }, { sep: true }, { label: 'Delete chapter', icon: 'trash', danger: true, fn: () => delCh(c) }]);
}
async function moveCh(c, d) { const a = S.book.ch, i = a.indexOf(c.id), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; await saveBook(); S.base = 0; for (const x of order()) { if (x.id === S.cur.id) break; S.base += x.pages || 1; } renderDrawer(); relayout(); }
async function dupCh(c) { await saveNow(); const n = F.newChapter(S.book.id, c.title + ' (copy)', c.html); n.words = c.words; n.pages = c.pages; S.chs[n.id] = n; S.book.ch.splice(S.book.ch.indexOf(c.id) + 1, 0, n.id); await F.db.put('chapters', n); await saveBook(); renderDrawer(); F.toast('Duplicated'); }
async function delCh(c) {
  if (order().length < 2) return F.toast('A book needs at least one chapter');
  if (!(await F.confirm('Delete “' + c.title + '”? A copy stays in “Deleted” so you can restore it.', { ok: 'Delete', danger: true }))) return;
  await saveNow(); await F.db.put('snaps', { id: 's' + F.uid(), chapterId: c.id, bookId: S.book.id, ts: Date.now(), html: c.html, words: c.words, title: c.title, deleted: true, noNum: c.noNum });
  const i = S.book.ch.indexOf(c.id); S.book.ch.splice(i, 1); delete S.chs[c.id]; await F.db.del('chapters', c.id); await saveBook();
  if (S.cur.id === c.id) await openChapter(S.book.ch[Math.min(i, S.book.ch.length - 1)], 'first', true); renderDrawer(); measureAll();
}
async function showDeleted() {
  const snaps = (await F.db.by('snaps', 'bookId', S.book.id)).filter((s) => s.deleted).sort((a, b) => b.ts - a.ts);
  const box = F.h('div', { class: 'hist' }); if (!snaps.length) box.appendChild(F.h('p', { class: 'msg', text: 'No deleted chapters.' }));
  snaps.forEach((s) => box.appendChild(F.h('div', { class: 'hrow' }, F.h('div', null, F.h('b', { text: s.title || 'Chapter' }), F.h('small', { text: F.fmtDT(s.ts) + ' · ' + F.fmtNum(s.words) + ' words' })), F.h('button', { class: 'btn', onclick: async () => { const c = F.newChapter(S.book.id, s.title, s.html); c.words = s.words; c.noNum = !!s.noNum; S.chs[c.id] = c; S.book.ch.push(c.id); await F.db.put('chapters', c); await F.db.del('snaps', s.id); await saveBook(); renderDrawer(); F.closeModals(); F.toast('Restored at the end of the book'); } }, 'Restore'))));
  F.modal({ title: 'Deleted chapters', body: box, buttons: [{ label: 'Close', primary: true }] });
}
async function history(c) {
  const snaps = (await F.db.by('snaps', 'chapterId', c.id)).filter((s) => !s.deleted).sort((a, b) => b.ts - a.ts);
  const box = F.h('div', { class: 'hist' }); if (!snaps.length) box.appendChild(F.h('p', { class: 'msg', text: 'No earlier versions yet. Versions are saved automatically while you write.' }));
  snaps.forEach((s) => box.appendChild(F.h('div', { class: 'hrow' }, F.h('div', null, F.h('b', { text: F.fmtDT(s.ts) }), F.h('small', { text: F.fmtNum(s.words) + ' words — ' + F.stripTags(s.html).slice(0, 70) })),
    F.h('button', { class: 'btn', onclick: async () => { if (!(await F.confirm('Restore this version? The current text is saved as a version first.', { ok: 'Restore' }))) return; await saveNow(); await snapCurrent(c); c.html = s.html; c.words = s.words; await F.db.put('chapters', c); F.closeModals(); if (S.cur.id === c.id) await openChapter(c.id, 'first', true); renderDrawer(); F.toast('Version restored'); } }, 'Restore'))));
  F.modal({ title: 'History — ' + c.title, body: box, buttons: [{ label: 'Close', primary: true }] });
}
async function snapCurrent(c) {
  c = c || S.cur; if (!c) return; const cur = c === S.cur ? F.ed.cleanHTML(el.txt) : c.html; S.lastSnap = Date.now(); S.snapDirty = false;
  await F.db.put('snaps', { id: 's' + F.uid(), chapterId: c.id, bookId: S.book.id, ts: Date.now(), html: cur, words: c.words, title: c.title });
  const all = (await F.db.by('snaps', 'chapterId', c.id)).filter((s) => !s.deleted).sort((a, b) => b.ts - a.ts); for (const s of all.slice(20)) await F.db.del('snaps', s.id);
}

/* ================= editing / saving ================= */
const saveDeb = F.debounce(() => saveNow(), 900);
const wordsDeb = F.debounce(() => { if (!S.cur) return; S.cur.words = F.words(F.ed.plain(el.txt)); S.book.words = sumWords(); updateFoot(); }, 350);
function onEdit() { S.dirty = true; S.snapDirty = true; el.status.textContent = 'Editing…'; el.status.className = 'status ed'; saveDeb(); relayoutSoon(); wordsDeb(); updateFmtSoon(); }
async function saveNow(manual) {
  if (!S.cur) return; saveDeb.cancel(); if (!S.dirty) { if (manual) { el.status.textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); F.toast('All changes are saved'); } return; }
  const c = S.cur; c.html = F.ed.cleanHTML(el.txt); c.words = F.words(F.ed.plain(el.txt)); c.pages = S.n; c.updated = Date.now();
  const h = el.txt.querySelector(':scope>h1,:scope>h2'); if (h && h.textContent.trim() && !c.lockTitle) { c.title = h.textContent.trim().slice(0, 120); titleBar(); }
  S.dirty = false; try { await F.db.put('chapters', c); S.book.words = sumWords(); await saveBook(); el.status.textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); el.status.className = 'status'; if (manual) F.toast('Saved'); }
  catch (e) { S.dirty = true; el.status.textContent = 'Save failed!'; el.status.className = 'status bad'; F.toast('Could not save: ' + (e.message || e), 5000); }
  renderDrawer(); updateFoot();
}
B.saveNow = saveNow; B.relayout = relayoutSoon;
async function measureAll() {
  const s = S.book.s; let m = F.$('.meas'); if (m) m.remove();
  const t = F.h('div', { class: 'pg-txt bk', lang: s.lang }); m = F.h('div', { class: 'bk-wrap meas' }, t); m.style.cssText = '--pw:' + s.pw + 'mm;--ph:' + s.ph + 'mm;--mt:' + s.mt + 'mm;--mb:' + s.mb + 'mm;--ms:' + s.ms + 'mm;--off:0'; document.body.appendChild(m);
  for (const c of order()) { if (S.cur && c.id === S.cur.id) continue; t.innerHTML = F.ed.prepareHTML(c.html); await new Promise((r) => setTimeout(r, 0)); const n = Math.max(1, Math.round((t.scrollWidth + F.mm(2 * s.ms)) / F.mm(s.pw))); if (n !== c.pages) { c.pages = n; F.db.put('chapters', c); } }
  m.remove(); S.base = 0; for (const x of order()) { if (S.cur && x.id === S.cur.id) break; S.base += x.pages || 1; } if (S.cur) { setSpread(S.spread, false); } renderDrawer();
}
B.remeasure = measureAll;

/* ================= keyboard ================= */
function onKey(e) {
  if (e.key === 'PageDown' || (e.altKey && e.key === 'ArrowRight')) { e.preventDefault(); flip(1).then(caretToSpread); }
  else if (e.key === 'PageUp' || (e.altKey && e.key === 'ArrowLeft')) { e.preventDefault(); flip(-1).then(caretToSpread); }
}
function onDocKey(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(true); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && el.txt) { e.preventDefault(); openFind(); }
}

/* ================= format toolbar ================= */
let fmtRefs = {};
function buildFmt() {
  const ed = F.ed; const r = fmtRefs = {};
  const keep = (e) => e.preventDefault();
  const tb = (key, html, title, fn, cls) => { const b = F.h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), title, html, onmousedown: keep, onclick: (e) => fn(e.currentTarget) }); r[key] = b; return b; };
  const sep = () => F.h('span', { class: 'vsep' });
  const ddl = (key, label, fn, w) => { const b = F.h('button', { class: 'tbtn dd', style: w ? 'min-width:' + w + 'px' : '', onmousedown: keep, onclick: (e) => fn(e.currentTarget) }, F.h('span', { text: label }), F.h('i', { html: F.ic('down', 12) })); r[key] = b; return b; };
  const bar = F.h('div', { class: 'fmt' },
    tb('undo', F.ic('undo', 18), 'Undo', () => ed.undo()), tb('redo', F.ic('redo', 18), 'Redo', () => ed.redo()), sep(),
    ddl('style', 'Normal paragraph', (a) => F.menu(a, Object.keys(ed.STYLES).map((k) => ({ label: ed.STYLES[k].name, fn: () => ed.setStyle(k) }))), 150),
    ddl('font', 'Serif', (a) => F.menu(a, Object.keys(F.FONTS).map((k) => ({ label: F.FONTS[k].name, fn: () => ed.setFont(k) }))), 90),
    tb('smin', '−', 'Smaller', () => bump(-0.5)), ddl('size', '14.5', (a) => F.menu(a, [8, 9, 10, 11, 12, 13, 14, 14.5, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((n) => ({ label: n + ' pt', fn: () => ed.setSize(n) }))), 52), tb('splus', '+', 'Bigger', () => bump(0.5)), sep(),
    tb('b', '<b>B</b>', 'Bold (Ctrl+B)', () => ed.exec('bold')), tb('i', '<i>I</i>', 'Italic (Ctrl+I)', () => ed.exec('italic')), tb('u', '<u>U</u>', 'Underline (Ctrl+U)', () => ed.exec('underline')), tb('s', '<s>S</s>', 'Strikethrough', () => ed.exec('strikeThrough')),
    tb('sup', 'x<sup>2</sup>', 'Superscript', () => ed.exec('superscript')), tb('sub', 'x<sub>2</sub>', 'Subscript', () => ed.exec('subscript')),
    tb('col', '<span class="cA">A</span>', 'Text color', (a) => colorPop(a, false)), tb('hil', F.ic('hl', 18), 'Highlight', (a) => colorPop(a, true)), sep(),
    tb('aL', F.ic('alignL', 18), 'Align left', () => ed.setAlign('left')), tb('aC', F.ic('alignC', 18), 'Center', () => ed.setAlign('center')), tb('aR', F.ic('alignR', 18), 'Align right', () => ed.setAlign('right')), tb('aJ', F.ic('alignJ', 18), 'Justify', () => ed.setAlign('justify')),
    tb('ul', F.ic('ul', 18), 'Bullet list', () => ed.list(false)), tb('ol', F.ic('ol', 18), 'Numbered list', () => ed.list(true)), tb('ind-', '⇤', 'Less indent', () => ed.indent(-1)), tb('ind+', '⇥', 'More indent', () => ed.indent(1)), sep(),
    tb('para', 'Paragraph ▾', 'Spacing, indent, drop cap, small caps…', paraMenu, 'wide'),
    tb('ins', F.ic('plus', 18) + ' Insert', 'Insert picture, drawing, table, ornament…', insertMenu, 'wide'),
    tb('pad', F.ic('hand', 18) + ' Pen', 'Handwriting pad', () => togglePad(), 'wide'),
    tb('clr', 'Tx', 'Clear formatting', () => ed.clearFormat()));
  return bar;
}
function bump(d) { const s = F.ed.state(); const cur = s ? s.sizePt : S.book.s.size; F.ed.setSize(F.clamp(Math.round((cur + d) * 2) / 2, 5, 120)); }
function colorPop(a, hil) {
  const box = F.h('div', { class: 'cpop' }); const list = hil ? F.HILITES : F.COLORS;
  list.forEach((c) => box.appendChild(F.h('button', { class: 's', style: 'background:' + c, onclick: () => { F.closePop(); hil ? F.ed.setHilite(c) : F.ed.setColor(c); } })));
  const ci = F.h('input', { type: 'color', class: 'colin', value: '#c0392b', onchange: (e) => { F.closePop(); hil ? F.ed.setHilite(e.target.value) : F.ed.setColor(e.target.value); } });
  box.append(F.h('label', { class: 'cc' }, 'Custom ', ci)); if (hil) box.appendChild(F.h('button', { class: 'btn sm', onclick: () => { F.closePop(); F.ed.setHilite(null); } }, 'No highlight'));
  F.pop(a, box, { cls: 'keeppop' });
}
function paraMenu(a) {
  const ed = F.ed; const st = ed.state() || {}; const num = (label, fn, cur, vals) => ({ label, fn: () => F.menu(a, vals.map((v) => ({ label: v[0], fn: () => fn(v[1]) })), {}) });
  F.menu(a, [
    { head: 'Paragraph' }, { label: 'First-line indent off (this paragraph)', on: !!st.ni, fn: () => ed.blockToggle('ni') }, { label: 'Drop cap (this paragraph)', on: !!st.dc, fn: () => ed.blockToggle('dc') },
    num('Line spacing ▸', (v) => ed.setLH(v), null, [['Book default', ''], ['Tight 1.15', '1.15'], ['1.3', '1.3'], ['1.5', '1.5'], ['Double 2.0', '2'], ['2.5', '2.5']]),
    num('Space above ▸', (v) => ed.setSpace(v, null), null, [['None', ''], ['0.5 line', '0.5'], ['1 line', '1'], ['2 lines', '2'], ['3 lines', '3']]),
    num('Space below ▸', (v) => ed.setSpace(null, v), null, [['None', ''], ['0.5 line', '0.5'], ['1 line', '1'], ['2 lines', '2'], ['3 lines', '3']]),
    { head: 'Letters' }, { label: 'Small caps', fn: () => ed.charClass('sc') }, { label: 'UPPERCASE look', fn: () => ed.charClass('up') }, { label: 'Wide letter spacing', fn: () => ed.charClass('ls') },
    { label: 'Link…', icon: 'link', fn: () => ed.insertLink() }, { label: 'Clear formatting', fn: () => ed.clearFormat() }
  ]);
}
const ORNS = ['* * *', '❦', '✦', '❖', '⁂', '❧', '✧', '☙', '❡', '•  •  •', '◆', '⚜', '〜〜〜'];
const CHARS = '“ ” ‘ ’ « » „ — – … • · § ¶ † ‡ ° ′ ″ ½ ¼ ¾ × ÷ ± ≈ ≠ ≤ ≥ © ® ™ € £ ¥ ← → ↑ ↓ ✓ ✗ ★ ☆ ♥ ♦ ♠ ♣ ☾ ☼ ⚔ ⚡ ✝ ☮ ∞ œ æ ß ñ é è ü ö ä'.split(' ');
function insertMenu(a) {
  const ed = F.ed; const st = ed.state() || {};
  const items = [
    { label: 'Picture from device…', icon: 'img', fn: async () => { const fs = await F.pickFiles('image/*', true); if (fs.length) ed.insertImages(fs); } },
    { label: 'Drawing / sketch…', icon: 'draw', fn: () => ed.newSketch() },
    { label: 'Table…', icon: 'table', fn: () => tablePick(a) },
    { label: 'Ornament / scene break…', icon: 'ornament', fn: () => ornPick(a) },
    { label: 'Horizontal rule', fn: () => ed.insertRule() }, { label: 'Page break', icon: 'brk', fn: () => ed.insertPageBreak() },
    { label: 'Special characters…', fn: () => charPick(a) }
  ];
  if (st.inTable) items.push({ sep: true }, { head: 'Table tools' }, { label: 'Add row below', fn: () => ed.tableOp('rowBelow') }, { label: 'Add row above', fn: () => ed.tableOp('rowAbove') }, { label: 'Add column right', fn: () => ed.tableOp('colRight') }, { label: 'Add column left', fn: () => ed.tableOp('colLeft') }, { label: 'Header row on/off', fn: () => ed.tableOp('header') }, { label: 'Delete row', fn: () => ed.tableOp('delRow') }, { label: 'Delete column', fn: () => ed.tableOp('delCol') }, { label: 'Delete table', danger: true, fn: () => ed.tableOp('delTable') });
  F.menu(a, items);
}
function tablePick(a) {
  const box = F.h('div', { class: 'tpick' }); const info = F.h('div', { class: 'sm', text: 'Choose size' });
  const grid = F.h('div', { class: 'tgrid' }); for (let r = 1; r <= 6; r++) for (let c = 1; c <= 6; c++) grid.appendChild(F.h('button', { class: 'tc', onmouseenter: () => { info.textContent = r + ' × ' + c; F.$$('.tc', grid).forEach((x, i) => x.classList.toggle('on', Math.floor(i / 6) < r && i % 6 < c)); }, onclick: () => { F.closePop(); F.ed.insertTable(r, c); } }));
  box.append(grid, info); F.pop(a, box);
}
function ornPick(a) { const box = F.h('div', { class: 'opick' }); ORNS.forEach((o) => box.appendChild(F.h('button', { class: 'btn', onclick: () => { F.closePop(); F.ed.insertOrn(o); }, text: o }))); F.pop(a, box); }
function charPick(a) { const box = F.h('div', { class: 'cgrid' }); CHARS.forEach((o) => box.appendChild(F.h('button', { class: 'btn sm', onclick: () => { F.ed.insertText(o); }, text: o }))); F.pop(a, box, { cls: 'keeppop' }); }
let padCtl = null;
function togglePad() {
  if (padCtl) { padCtl.close(); return; } F.ed.saveSel();
  padCtl = F.handPad({ lang: S.book.s.lang, onText: (t) => { F.ed.restoreSel(); F.ed.insertText(t + ' '); }, onInk: (res) => { F.ed.insertInk(res, { inline: true }); }, onClose: () => { padCtl = null; fmtRefs.pad.classList.remove('on'); relayoutSoon(); } });
  fmtRefs.pad.classList.add('on'); setTimeout(relayoutSoon, 60);
}
const updateFmtSoon = F.debounce(() => updateFmt(), 120);
function updateFmt() {
  const s = F.ed.state(); const r = fmtRefs; if (!s || !r.b) return;
  [['b', 'b'], ['i', 'i'], ['u', 'u'], ['s', 's'], ['sup', 'sup'], ['sub', 'sub'], ['ul', 'ul'], ['ol', 'ol']].forEach(([k, f]) => r[k].classList.toggle('on', !!s[f]));
  [['aL', 'left'], ['aC', 'center'], ['aR', 'right'], ['aJ', 'justify']].forEach(([k, v]) => r[k].classList.toggle('on', s.align === v));
  F.$('span', r.style).textContent = (F.ed.STYLES[s.style] || {}).name || 'Normal paragraph'; F.$('span', r.font).textContent = (F.FONTS[s.font] ? F.FONTS[s.font].name.split(' (')[0] : 'Serif');
  F.$('span', r.size).textContent = (Math.round(s.sizePt * 10) / 10).toString(); F.$('.cA', r.col).style.borderBottomColor = s.color;
}

/* ================= menus ================= */
function modeMenu(a) { F.menu(a, [{ head: 'Page layout' }, { label: 'Automatic (open book when wide)', on: S.mode === 'auto', fn: () => setMode('auto') }, { label: 'Open book — two pages', on: S.mode === 'spread', fn: () => setMode('spread') }, { label: 'Single page', on: S.mode === 'single', fn: () => setMode('single') }]); }
function setMode(m) { S.mode = m; S.book.mode = m; saveBook(); S.spread = 0; relayout(); const L = F.$('.pg-txt'); followCaret(); }
function zoomMenu(a) { F.menu(a, [{ head: 'Zoom' }, [1, 'Fit to screen'], [1.25, '125%'], [1.5, '150%'], [2, '200%']].map((z) => (Array.isArray(z) ? { label: z[1], on: S.zoom === z[0], fn: () => { S.zoom = z[0]; relayout(); } } : z))); }
function bookMenu(a) {
  F.menu(a, [{ label: 'Book settings & page format…', icon: 'gear', fn: openSettings }, { label: 'Export (PDF book format, EPUB, text)…', icon: 'export', fn: () => F.Export.dialog(S.book, saveNow) }, { label: 'Backup / restore…', icon: 'save', fn: () => F.Export.backupDialog(S.book) },
    { sep: true }, { label: 'Focus mode (hide toolbars)', icon: 'focus', fn: () => { document.body.classList.add('focus'); setTimeout(relayoutSoon, 60); } }, { label: F.App.theme() === 'light' ? 'Dark interface' : 'Light interface', icon: F.App.theme() === 'light' ? 'moon' : 'sun', fn: () => F.App.toggleTheme() },
    { sep: true }, { label: 'Page-turn tips', fn: tips }]);
}
function tips() { F.modal({ title: 'Tips', body: '<ul class="tips"><li><b>Turn pages:</b> arrow buttons, swipe on the page margin, mouse wheel, PageUp/PageDown or Alt+←/→.</li><li><b>Writing past the page edge</b> flows onto the next page automatically.</li><li><b>Pictures:</b> tap a picture to resize, wrap text around it, add a caption or edit a drawing.</li><li><b>Pen:</b> tap into the page and write with your device’s own handwriting-to-text, or use the Pen pad.</li><li><b>Safety:</b> everything saves automatically on this device. Use Backup regularly — it makes a file you can keep anywhere.</li></ul>', buttons: [{ label: 'Got it', primary: true }] }); }

/* ================= settings ================= */
function openSettings() {
  const b = S.book, s = b.s; const apply = F.debounce(() => { applyBookCSS(); relayout(); measureAll(); saveBook(); titleBar(); }, 160);
  const fld = (label, input, hint) => F.h('label', { class: 'fld' }, F.h('span', { text: label }), input, hint ? F.h('small', { text: hint }) : null);
  const num = (key, o) => fld(o.label, F.h('input', { class: 'inp', type: 'number', step: o.step || 1, min: o.min, max: o.max, value: s[key], oninput: (e) => { const v = parseFloat(e.target.value); if (isFinite(v)) { s[key] = v; if (o.geo) s.preset = 'custom'; apply(); } } }), o.hint);
  const sel = (key, label, opts, onc) => fld(label, F.h('select', { class: 'inp', onchange: (e) => { let v = e.target.value; if (v === 'true') v = true; else if (v === 'false') v = false; s[key] = v; if (onc) onc(v); apply(); } }, opts.map((o) => F.h('option', { value: o[0], selected: String(s[key]) === String(o[0]) ? true : null, text: o[1] }))));
  const chk = (key, label) => F.h('label', { class: 'chk2 row' }, F.h('input', { type: 'checkbox', checked: s[key] ? true : null, onchange: (e) => { s[key] = e.target.checked; apply(); } }), ' ' + label);
  const txt = (key, label) => fld(label, F.h('input', { class: 'inp', value: b[key] || '', oninput: (e) => { b[key] = e.target.value; apply(); } }));
  const sec = (t, ...c) => F.h('section', { class: 'sset' }, F.h('h4', { text: t }), F.h('div', { class: 'g2' }, c));
  const presetSel = fld('Page size', F.h('select', { class: 'inp', onchange: (e) => { const p = F.PRESETS[e.target.value]; s.preset = e.target.value; if (p.pw) Object.assign(s, { pw: p.pw, ph: p.ph, mt: p.mt, mb: p.mb, ms: p.ms, size: p.size, lh: p.lh }); applyBookCSS(); relayout(); measureAll(); saveBook(); F.closeModals(); openSettings(); } }, Object.keys(F.PRESETS).map((k) => F.h('option', { value: k, selected: s.preset === k ? true : null, text: F.PRESETS[k].name }))));
  const coverCol = (key, label) => fld(label, F.h('input', { type: 'color', class: 'colin', value: b.cover[key], oninput: (e) => { b.cover[key] = e.target.value; saveBook(); } }));
  const body = F.h('div', { class: 'settings' },
    sec('Book', txt('title', 'Title'), txt('subtitle', 'Subtitle'), txt('author', 'Author'), sel('lang', 'Language (spelling & hyphenation)', [['en', 'English'], ['ru', 'Russian'], ['de', 'German'], ['fr', 'French'], ['es', 'Spanish'], ['it', 'Italian'], ['sr', 'Serbian']])),
    sec('Page', presetSel, num('pw', { label: 'Width, mm', geo: 1, min: 60, max: 400 }), num('ph', { label: 'Height, mm', geo: 1, min: 80, max: 500 }), num('mt', { label: 'Top margin, mm', geo: 1, min: 3, max: 60 }), num('mb', { label: 'Bottom margin, mm', geo: 1, min: 3, max: 60 }), num('ms', { label: 'Side margins, mm', geo: 1, min: 3, max: 60 }), chk('startRight', 'Open book starts on the right page (like a real book)')),
    sec('Text', sel('font', 'Font', Object.keys(F.FONTS).map((k) => [k, F.FONTS[k].name]), () => loadFonts().then(() => { relayout(); measureAll(); })), num('size', { label: 'Size, pt', step: 0.5, min: 7, max: 30 }), num('lh', { label: 'Line height', step: 0.01, min: 1, max: 2.6 }), num('indent', { label: 'First-line indent, em', step: 0.1, min: 0, max: 4 }), num('pspace', { label: 'Space between paragraphs, em', step: 0.1, min: 0, max: 2 }), chk('justify', 'Justify text'), chk('hyph', 'Hyphenate words')),
    sec('Chapters', num('chapSize', { label: 'Chapter heading size, em', step: 0.1, min: 1, max: 4 }), num('chapBefore', { label: 'Space above heading, em', step: 0.1, min: 0, max: 12 }), num('chapAfter', { label: 'Space below heading, em', step: 0.1, min: 0, max: 8 })),
    sec('Page numbers & header', sel('numPos', 'Page numbers', [['bc', 'Bottom center'], ['bo', 'Bottom outer corner'], ['none', 'None']]), num('numSize', { label: 'Number size, px', min: 6, max: 16 }), sel('head', 'Running header', [['none', 'None'], ['title', 'Book title'], ['author', 'Author name']])),
    sec('Look on screen', sel('paper', 'Paper', Object.keys(F.PAPERS).map((k) => [k, F.PAPERS[k].name]))),
    sec('Cover (used in PDF and EPUB)', coverCol('color', 'Color 1'), coverCol('color2', 'Color 2'), coverCol('ink', 'Text color'),
      F.h('div', { class: 'row' }, F.h('button', { class: 'btn', onclick: async () => { const f = (await F.pickFiles('image/*'))[0]; if (!f) return; const p = await F.imgProcess(f, 2400); b.cover.imageId = await F.media.add(p.blob, b.id, { w: p.w, h: p.h, name: 'cover' }); await saveBook(); F.toast('Cover picture set'); } }, 'Use my own cover picture'), F.h('button', { class: 'btn', onclick: () => { b.cover.imageId = null; saveBook(); F.toast('Generated cover will be used'); } }, 'Use generated cover'))),
    F.h('section', { class: 'sset' }, F.h('button', { class: 'btn danger', onclick: async () => { if (await F.confirm('Move “' + b.title + '” to the trash? You can restore it from the shelf.', { ok: 'Move to trash', danger: true })) { await saveNow(); b.deleted = Date.now(); await F.db.put('books', b); F.closeModals(); B.closeNoSave(); } } }, 'Move book to trash')));
  F.modal({ title: 'Book settings', body, wide: true, buttons: [{ label: 'Done', primary: true }], onClose: () => { apply.flush && apply.flush(); } });
}
B.closeNoSave = () => { clearInterval(B._iv); F.Notes.close(); F.ed.destroy(); document.removeEventListener('keydown', onDocKey); document.removeEventListener('selectionchange', selSoon); window.removeEventListener('beforeunload', B._unload); document.removeEventListener('visibilitychange', B._vis); window.removeEventListener('resize', relayoutSoon); if (ro) ro.disconnect(); document.body.classList.remove('ndocked', 'padopen', 'focus'); F.App.shelf(); };

/* ================= find & replace ================= */
let findP = null;
function openFind() {
  if (findP) { findP.remove(); findP = null; return; }
  const q = F.h('input', { class: 'inp', placeholder: 'Find…', type: 'search' }), rp = F.h('input', { class: 'inp', placeholder: 'Replace with…' }), cs = F.h('input', { type: 'checkbox' });
  const res = F.h('div', { class: 'fres' }); const sum = F.h('div', { class: 'sm' });
  const chPlain = (c) => { if (S.cur && c.id === S.cur.id) return F.ed.plain(el.txt); const d = document.createElement('div'); d.innerHTML = c.html; return F.ed.plain(d); };
  const find = () => {
    res.innerHTML = ''; const term = q.value; if (!term) { sum.textContent = ''; return; } let total = 0; const fl = cs.checked ? 'g' : 'gi'; const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), fl);
    order().forEach((c) => {
      const t = chPlain(c); const hits = []; let m; re.lastIndex = 0; while ((m = re.exec(t)) && hits.length < 500) { hits.push(m.index); if (m.index === re.lastIndex) re.lastIndex++; }
      if (!hits.length) return; total += hits.length; res.appendChild(F.h('div', { class: 'fch', text: c.title + ' — ' + hits.length }));
      hits.slice(0, 40).forEach((ix) => res.appendChild(F.h('button', { class: 'fhit', onclick: () => gotoHit(c.id, ix, term.length) }, '…' + t.slice(Math.max(0, ix - 30), ix).replace(/\s+/g, ' ') + '', F.h('mark', { text: t.substr(ix, term.length) }), t.slice(ix + term.length, ix + term.length + 40).replace(/\s+/g, ' ') + '…')));
    });
    sum.textContent = total + ' match' + (total === 1 ? '' : 'es') + ' in the book';
  };
  async function gotoHit(cid, ix, len) { if (S.cur.id !== cid) await openChapter(cid, 'first'); const r = F.ed.textRange(el.txt, ix, len); if (!r) return; el.txt.focus({ preventScroll: true }); const se = getSelection(); se.removeAllRanges(); se.addRange(r); relayout(); const rc = r.getClientRects()[0]; if (rc) { const base = el.txt.getBoundingClientRect(); const col = Math.floor((rc.left - base.left) / S.scale / 3.7795 / S.book.s.pw); const slot = col + S.off; setSpread(S.sp ? Math.floor(slot / 2) : slot, true); } }
  async function replaceAll() {
    const term = q.value; if (!term) return; if (!(await F.confirm('Replace “' + term + '” with “' + rp.value + '” in the whole book? (Matches split by formatting are skipped.)', { ok: 'Replace all' }))) return;
    await saveNow(); const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs.checked ? 'g' : 'gi'); let count = 0;
    for (const c of order()) {
      const d = document.createElement('div'); d.innerHTML = c.html; let ch = 0; const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); const nodes = []; for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
      nodes.forEach((n) => { const nv = n.nodeValue.replace(re, () => { ch++; return rp.value; }); if (nv !== n.nodeValue) n.nodeValue = nv; });
      if (ch) { count += ch; await snapCurrent(c).catch(() => { }); c.html = d.innerHTML; c.words = F.words(F.ed.plain(d)); await F.db.put('chapters', c); }
    }
    await openChapter(S.cur.id, 'first', true); renderDrawer(); F.toast(count + ' replaced'); find();
  }
  findP = F.h('div', { class: 'fpanel' }, F.h('div', { class: 'nphead' }, F.h('b', { text: 'Find & replace' }), F.h('span', { class: 'grow' }), F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: () => { findP.remove(); findP = null; } })),
    q, rp, F.h('div', { class: 'row' }, F.h('label', { class: 'chk2' }, cs, ' Match case'), F.h('span', { class: 'grow' }), F.h('button', { class: 'btn', onclick: find }, 'Find all'), F.h('button', { class: 'btn danger', onclick: replaceAll }, 'Replace all')), sum, res);
  document.body.appendChild(findP); q.addEventListener('input', F.debounce(find, 250)); q.focus();
}
})();
