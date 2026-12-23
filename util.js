/* Folio - utilities, UI helpers, icons */
(function () {
'use strict';
const F = window.F = {};
F.$ = (s, r = document) => r.querySelector(s);
F.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* hyperscript: h('div',{class:'x',onclick:fn,style:{}|'..',html:'..',text:'..'}, ...children) */
F.h = function (tag, attrs) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else Object.assign(el.style, v); }
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else el.appendChild(c.nodeType ? c : document.createTextNode(c)); };
  for (let i = 2; i < arguments.length; i++) add(arguments[i]);
  return el;
};
F.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
F.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
F.mm = (mm) => mm * 96 / 25.4;
F.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
F.debounce = function (fn, ms) {
  let t = null, lastArgs;
  const d = function () { lastArgs = arguments; clearTimeout(t); t = setTimeout(() => { t = null; fn.apply(null, lastArgs); }, ms); };
  d.flush = () => { if (t) { clearTimeout(t); t = null; fn.apply(null, lastArgs); } };
  d.cancel = () => { clearTimeout(t); t = null; };
  return d;
};
F.fmtDate = (ts) => { const d = new Date(ts); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
F.fmtDT = (ts) => { const d = new Date(ts); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
F.fmtNum = (n) => (n || 0).toLocaleString('en-US');
F.today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
F.slug = (s) => (s || 'book').toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'book';

/* ---------- icons (24px stroke) ---------- */
const P = {
  back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', menu: 'M4 7h16M4 12h16M4 17h16',
  book: 'M5 4h6a2 2 0 012 2v14a2 2 0 00-2-2H5zM19 4h-6a2 2 0 00-2 2v14a2 2 0 012-2h6z',
  page: 'M7 3h7l4 4v14H7zM14 3v4h4', pages: 'M3 5h8v14H3zM13 5h8v14h-8z', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01', pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', draw: 'M3 17c3-8 5-8 7-3s4 2 6-3 3-4 5 0',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14M15 5v14', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', note: 'M5 4h14v12l-4 4H5zM15 20v-4h4M8 9h8M8 13h5', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-1-3-2 .5-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L8 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2L18 17.5l2 .5 1-3-2-1z',
  export: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6', save: 'M5 4h12l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  alignL: 'M4 6h16M4 10h10M4 14h16M4 18h10', alignC: 'M4 6h16M7 10h10M4 14h16M7 18h10', alignR: 'M4 6h16M10 10h10M4 14h16M10 18h10', alignJ: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  ul: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', ol: 'M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 13h2l-2 3h2.2M3.5 19.5h2l-1 1.2 1 1.2h-2', zoom: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4M8 11h6M11 8v6',
  check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', more: 'M5 12h.01M12 12h.01M19 12h.01', copy: 'M8 8h11v12H8zM5 16V4h11',
  eraser: 'M4 16l9-9 6 6-6 6H8zM8 20h12', focus: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', moon: 'M20 14a8 8 0 11-10-10 6 6 0 0010 10z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  hl: 'M6 14l8-8 4 4-8 8H6zM4 20h8', ornament: 'M12 4l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z', brk: 'M4 12h4M10 12h4M16 12h4M12 4v5M12 15v5', cover: 'M5 3h14v18H5zM9 8h6M9 12h6',
  hand: 'M7 20v-9a1.5 1.5 0 013 0v-6a1.5 1.5 0 013 0v6M13 11a1.5 1.5 0 013 0v2a1.5 1.5 0 013 0v4a4 4 0 01-4 4h-5a4 4 0 01-4-4v-3'
};
F.ic = (n, s = 20) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[n] ? '<path d="' + P[n] + '"/>' : '') + '</svg>';

/* ---------- toast ---------- */
let toastT;
F.toast = (msg, ms = 2400) => {
  let t = F.$('#toast'); if (!t) { t = F.h('div', { id: 'toast' }); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
};

/* ---------- modal ---------- */
F.modal = function (o) {
  return new Promise((res) => {
    const ov = F.h('div', { class: 'ov' });
    const box = F.h('div', { class: 'modal' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '') });
    let closed = false;
    const close = (v) => { if (closed) return; closed = true; ov.remove(); if (o.onClose) o.onClose(); res(v === undefined ? null : v); };
    const head = F.h('div', { class: 'mh' }, F.h('b', { text: o.title || '' }), F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: () => close(null) }));
    const body = F.h('div', { class: 'mb' });
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    box.append(head, body);
    if (o.buttons && o.buttons.length) {
      const foot = F.h('div', { class: 'mf' });
      o.buttons.forEach((b) => foot.appendChild(F.h('button', {
        class: 'btn' + (b.primary ? ' pri' : '') + (b.danger ? ' danger' : ''),
        onclick: async () => { if (b.cb) { const r = await b.cb(body); if (r === false) return; } close(b.value === undefined ? b.label : b.value); }
      }, b.label)));
      box.appendChild(foot);
    }
    ov.appendChild(box);
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov && !o.sticky) close(null); });
    document.body.appendChild(ov);
    if (o.onOpen) o.onOpen(body, close);
  });
};
F.closeModals = () => F.$$('.ov').forEach((o) => o.remove());
F.confirm = (msg, o = {}) => F.modal({ title: o.title || 'Please confirm', body: F.h('p', { class: 'msg', text: msg }), buttons: [{ label: 'Cancel', value: false }, { label: o.ok || 'OK', primary: !o.danger, danger: !!o.danger, value: true }] }).then((v) => v === true);
F.ask = (title, value = '', o = {}) => {
  const inp = o.area ? F.h('textarea', { class: 'inp', rows: 4, placeholder: o.placeholder || '' }) : F.h('input', { class: 'inp', type: 'text', placeholder: o.placeholder || '' });
  inp.value = value;
  return F.modal({
    title, body: F.h('div', null, o.msg ? F.h('p', { class: 'msg', text: o.msg }) : null, inp),
    buttons: [{ label: 'Cancel', value: null }, { label: o.ok || 'OK', primary: true, cb: () => true, value: '__ok' }],
    onOpen: (b, close) => { setTimeout(() => { inp.focus(); inp.select && inp.select(); }, 30); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !o.area) { e.preventDefault(); b.parentNode.querySelector('.btn.pri').click(); } }); }
  }).then((v) => (v === '__ok' ? inp.value : null));
};

/* ---------- popovers / menus ---------- */
let curPop = null;
F.closePop = () => { if (curPop) { curPop.remove(); curPop = null; document.removeEventListener('pointerdown', outside, true); } };
function outside(e) { if (curPop && !curPop.contains(e.target) && !(e.target.closest && e.target.closest('.keeppop'))) F.closePop(); }
F.pop = function (anchor, el, o = {}) {
  F.closePop();
  const p = F.h('div', { class: 'pop' + (o.cls ? ' ' + o.cls : '') });
  p.addEventListener('mousedown', (e) => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) e.preventDefault(); });
  p.appendChild(el); document.body.appendChild(p); curPop = p;
  const place = () => {
    const a = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
    const pw = p.offsetWidth, ph = p.offsetHeight, W = innerWidth, H = innerHeight;
    let x = o.right ? a.right - pw : a.left, y = o.above ? a.top - ph - 6 : a.bottom + 6;
    if (y + ph > H - 6) y = Math.max(6, (o.above ? a.bottom + 6 : a.top - ph - 6));
    if (y + ph > H - 6) y = Math.max(6, H - ph - 6);
    x = F.clamp(x, 6, Math.max(6, W - pw - 6)); p.style.left = x + 'px'; p.style.top = y + 'px';
  };
  place(); requestAnimationFrame(place);
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  return p;
};
F.menu = function (anchor, items, o = {}) {
  const m = F.h('div', { class: 'menu' });
  items.forEach((it) => {
    if (!it) return;
    if (it.sep) { m.appendChild(F.h('div', { class: 'sep' })); return; }
    if (it.head) { m.appendChild(F.h('div', { class: 'mhead', text: it.head })); return; }
    m.appendChild(F.h('button', {
      class: 'mi' + (it.danger ? ' danger' : '') + (it.on ? ' on' : '') + (it.dis ? ' dis' : ''), disabled: it.dis ? true : null,
      onclick: (e) => { if (!it.keep) F.closePop(); if (it.fn) it.fn(e); }
    }, it.icon ? F.h('span', { class: 'mic', html: F.ic(it.icon, 18) }) : F.h('span', { class: 'mic' }, it.on ? '✓' : ''), F.h('span', { class: 'ml', text: it.label }), it.hint ? F.h('i', { text: it.hint }) : null));
  });
  return F.pop(anchor, m, Object.assign({ cls: 'menupop' }, o));
};

/* ---------- blobs / files ---------- */
F.blobToDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
F.dataURLToBlob = (u) => { const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(u); const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: m[1] || 'application/octet-stream' }); };
F.readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });
F.download = async (blob, name) => {
  const a = F.h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
};
F.pickFiles = (accept, multiple) => new Promise((res) => {
  const i = F.h('input', { type: 'file', accept: accept || '*/*', multiple: multiple ? true : null, style: 'position:fixed;left:-999px' });
  i.addEventListener('change', () => { res(Array.from(i.files || [])); i.remove(); }); document.body.appendChild(i);
  i.addEventListener('cancel', () => { res([]); i.remove(); }); i.click();
});
F.imgInfo = (blob) => new Promise((res) => { const u = URL.createObjectURL(blob); const im = new Image(); im.onload = () => { res({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(u); }; im.onerror = () => { res({ w: 0, h: 0 }); URL.revokeObjectURL(u); }; im.src = u; });
/* downscale an image file to max edge, keep PNG for transparency-ish png, else jpeg */
F.imgProcess = async (file, max = 1800) => {
  let bmp; try { bmp = await createImageBitmap(file); } catch (e) { const i = await F.imgInfo(file); return { blob: file, w: i.w, h: i.h }; }
  let { width: w, height: h } = bmp; const k = Math.min(1, max / Math.max(w, h));
  if (k === 1 && file.size < 900000) { bmp.close && bmp.close(); return { blob: file, w, h }; }
  const cw = Math.round(w * k), ch = Math.round(h * k); const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  c.getContext('2d').drawImage(bmp, 0, 0, cw, ch); bmp.close && bmp.close();
  const png = /png|gif|webp/.test(file.type) && file.size < 3000000;
  const blob = await new Promise((r) => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.9));
  return { blob, w: cw, h: ch };
};
F.words = (text) => { const m = (text || '').match(/[^\s\u200b]+/g); return m ? m.length : 0; };
F.stripTags = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent || ''; };

/* palettes */
F.COLORS = ['#000000', '#3d3d3d', '#7a7a7a', '#b5b5b5', '#ffffff', '#7a1f1f', '#c0392b', '#e67e22', '#d4a017', '#f1c40f', '#1e5b2a', '#27ae60', '#16a085', '#1f4f8f', '#2980b9', '#5dade2', '#4b2a7a', '#8e44ad', '#c2185b', '#e91e63', '#5d4037', '#8d6e63', '#a1887f', '#c9b79c'];
F.HILITES = ['#fff176', '#ffd54f', '#ffb74d', '#ff8a80', '#f48fb1', '#ce93d8', '#9fa8da', '#81d4fa', '#80deea', '#a5d6a7', '#c5e1a5', '#e0e0e0'];
})();
