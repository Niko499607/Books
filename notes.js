/* Folio - notes & references panel */
(function () {
'use strict';
const F = window.F;
const N = F.Notes = {};
const CATS = ['Notes', 'Characters', 'Places', 'Timeline', 'Research', 'References', 'Ideas', 'To-do'];
const COLORS = ['', '#d9a441', '#c0392b', '#27ae60', '#2980b9', '#8e44ad', '#16a085', '#8d6e63'];
let ctx = null, panel = null, st = { scope: 'book', cat: '', q: '', open: null };

N.isOpen = () => !!panel;
N.close = () => { if (!panel) return; flush(); panel.remove(); panel = null; document.body.classList.remove('ndocked'); if (ctx && ctx.onDock) ctx.onDock(); };
N.toggle = (c) => { if (panel) N.close(); else N.open(c); };
N.open = async function (c) {
  ctx = c || ctx; if (panel) return;
  st.docked = localStorage.getItem('folio.ndock') === '1';
  panel = F.h('div', { class: 'npanel' }); document.body.appendChild(panel);
  applyDock(); await render();
};
function applyDock() { if (!panel) return; panel.classList.toggle('docked', st.docked); document.body.classList.toggle('ndocked', st.docked); if (ctx && ctx.onDock) setTimeout(ctx.onDock, 30); }
const bookId = () => (st.scope === 'shared' ? 'global' : ctx.book().id);
async function listNotes() {
  let a = await F.db.by('notes', 'bookId', bookId()); a.sort((x, y) => y.updated - x.updated);
  return a;
}
let flush = () => { };

async function render() {
  if (!panel) return; flush(); panel.innerHTML = '';
  if (st.open) return renderEditor(st.open);
  const all = await listNotes();
  const cats = Array.from(new Set(CATS.concat(all.map((n) => n.cat).filter(Boolean))));
  const used = new Set(all.map((n) => n.cat));
  const q = st.q.toLowerCase();
  const shown = all.filter((n) => (!st.cat || n.cat === st.cat) && (!q || (n.title + ' ' + F.stripTags(n.html || '') + ' ' + (n.src || '')).toLowerCase().indexOf(q) >= 0));
  const head = F.h('div', { class: 'nphead' },
    F.h('b', { text: 'Notes & references' }), F.h('span', { class: 'grow' }),
    F.h('button', { class: 'ibtn' + (st.docked ? ' on' : ''), title: 'Dock beside the book', html: F.ic('pages'), onclick: () => { st.docked = !st.docked; localStorage.setItem('folio.ndock', st.docked ? '1' : '0'); applyDock(); } }),
    F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: N.close }));
  const scope = F.h('div', { class: 'seg' },
    F.h('button', { class: st.scope === 'book' ? 'on' : '', onclick: () => { st.scope = 'book'; st.cat = ''; render(); } }, 'This book'),
    F.h('button', { class: st.scope === 'shared' ? 'on' : '', onclick: () => { st.scope = 'shared'; st.cat = ''; render(); } }, 'Shared (all books)'));
  const search = F.h('input', { class: 'inp', type: 'search', placeholder: 'Search notes…', value: st.q, oninput: F.debounce((e) => { st.q = e.target.value; renderList(); }, 200) });
  const chips = F.h('div', { class: 'chips' }, F.h('button', { class: 'chip' + (st.cat ? '' : ' on'), onclick: () => { st.cat = ''; render(); } }, 'All (' + all.length + ')'),
    cats.filter((c) => used.has(c) || CATS.indexOf(c) < 6).map((c) => F.h('button', { class: 'chip' + (st.cat === c ? ' on' : ''), onclick: () => { st.cat = c; render(); } }, c + (used.has(c) ? ' ' + all.filter((n) => n.cat === c).length : ''))));
  const add = F.h('button', { class: 'btn pri wide', onclick: () => newNote() }, '+ New note');
  const list = F.h('div', { class: 'nlist' });
  panel.append(head, scope, search, chips, add, list);
  function renderList() {
    list.innerHTML = ''; if (!shown.length) list.appendChild(F.h('p', { class: 'empty', text: all.length ? 'No notes match.' : 'No notes yet. Add characters, places, research, links — anything you want next to the page.' }));
    shown.forEach((n) => list.appendChild(F.h('button', { class: 'ncard', onclick: () => { st.open = n.id; render(); } },
      F.h('span', { class: 'nbar', style: 'background:' + (n.color || 'transparent') }),
      F.h('b', { text: n.title || 'Untitled' }), F.h('small', { text: (n.cat || 'Notes') + ' · ' + F.fmtDate(n.updated) }),
      F.h('span', { class: 'nsn', text: (n.src ? '🔗 ' + n.src + ' — ' : '') + F.stripTags(n.html || '').slice(0, 110) }))));
  }
  renderList();
}
async function newNote() {
  const n = { id: 'n' + F.uid(), bookId: bookId(), title: '', cat: st.cat || 'Notes', src: '', html: '<p><br></p>', color: '', created: Date.now(), updated: Date.now() };
  await F.db.put('notes', n); st.open = n.id; render();
}
async function renderEditor(id) {
  const n = await F.db.get('notes', id); if (!n) { st.open = null; return render(); }
  const title = F.h('input', { class: 'inp ntitle', placeholder: 'Title', value: n.title });
  const cat = F.h('input', { class: 'inp', list: 'ncats', placeholder: 'Category', value: n.cat });
  const dl = F.h('datalist', { id: 'ncats' }, CATS.map((c) => F.h('option', { value: c })));
  const src = F.h('input', { class: 'inp', placeholder: 'Source / link (optional)', value: n.src || '' });
  const body = F.h('div', { class: 'nbody', contenteditable: 'true', spellcheck: 'true', html: n.html }); F.media.fill(body);
  const dots = F.h('div', { class: 'dots' }, COLORS.map((c) => F.h('button', { class: 'dot' + (n.color === c ? ' on' : ''), style: 'background:' + (c || '#888'), onclick: () => { n.color = c; F.$$('.dot', dots).forEach((d, i) => d.classList.toggle('on', COLORS[i] === c)); save(); } })));
  const save = F.debounce(async () => {
    n.title = title.value; n.cat = cat.value || 'Notes'; n.src = src.value;
    const c = body.cloneNode(true); F.$$('img[data-m]', c).forEach((i) => { i.removeAttribute('src'); i.removeAttribute('data-ld'); }); n.html = c.innerHTML; n.updated = Date.now(); await F.db.put('notes', n);
  }, 500);
  flush = () => { save.flush(); };
  [title, cat, src].forEach((i) => i.addEventListener('input', save)); body.addEventListener('input', save);
  body.addEventListener('change', (e) => { if (e.target.type === 'checkbox') { e.target.toggleAttribute('checked', e.target.checked); save(); } });
  body.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') F.menu(e.target, [{ label: 'Small', fn: () => { e.target.style.width = '30%'; save(); } }, { label: 'Medium', fn: () => { e.target.style.width = '60%'; save(); } }, { label: 'Large', fn: () => { e.target.style.width = '100%'; save(); } }, { sep: true }, { label: 'Remove', icon: 'trash', danger: true, fn: () => { e.target.remove(); save(); } }]); });
  const sel = { r: null }; document.addEventListener('selectionchange', function h() { if (!panel) return document.removeEventListener('selectionchange', h); const s = getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) sel.r = s.getRangeAt(0).cloneRange(); });
  const ex = (c, v) => { body.focus(); if (sel.r) { const s = getSelection(); s.removeAllRanges(); s.addRange(sel.r); } document.execCommand(c, false, v); save(); };
  const tb = (label, fn, title) => F.h('button', { class: 'tbtn', title: title || '', onmousedown: (e) => e.preventDefault(), onclick: fn, html: label });
  const bar = F.h('div', { class: 'ntb' },
    tb('<b>B</b>', () => ex('bold')), tb('<i>I</i>', () => ex('italic')), tb('<u>U</u>', () => ex('underline')), tb('H', () => ex('formatBlock', 'h3'), 'Heading'), tb('¶', () => ex('formatBlock', 'p'), 'Normal'),
    tb(F.ic('ul', 16), () => ex('insertUnorderedList')), tb('☑', () => ex('insertHTML', '<div><input type="checkbox">&nbsp;</div>'), 'Checkbox'), tb(F.ic('link', 16), async () => { const u = await F.ask('Link address', 'https://'); if (u) ex('createLink', u); }),
    tb(F.ic('img', 16), async () => { const fs = await F.pickFiles('image/*', true); for (const f of fs) { const p = await F.imgProcess(f, 1400); const mid = await F.media.add(p.blob, ctx.book().id, { w: p.w, h: p.h, name: f.name }); ex('insertHTML', '<img data-m="' + mid + '" style="width:60%;aspect-ratio:' + p.w + '/' + p.h + '"><br>'); } F.media.fill(body); save(); }, 'Add image'),
    tb(F.ic('draw', 16), async () => { const r = await F.sketch({ title: 'Sketch for note' }); if (!r) return; const mid = await F.media.add(r.blob, ctx.book().id, { w: r.w, h: r.h, name: 'sketch', ink: { strokes: r.strokes, cw: r.cw, ch: r.ch, bg: r.bg, crop: r.crop } }); ex('insertHTML', '<img data-m="' + mid + '" style="width:70%;aspect-ratio:' + r.w + '/' + r.h + '"><br>'); F.media.fill(body); save(); }, 'Sketch'));
  const head = F.h('div', { class: 'nphead' }, F.h('button', { class: 'ibtn', html: F.ic('back'), onclick: () => { st.open = null; render(); } }), F.h('b', { text: 'Note' }), F.h('span', { class: 'grow' }),
    F.h('button', { class: 'ibtn', title: 'Delete note', html: F.ic('trash'), onclick: async () => { if (await F.confirm('Delete this note?', { ok: 'Delete', danger: true })) { save.cancel(); await F.db.del('notes', n.id); st.open = null; render(); } } }),
    F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: N.close }));
  panel.append(head, title, F.h('div', { class: 'two' }, cat, dl), src, dots, bar, body);
  if (!n.title) title.focus();
}
})();
