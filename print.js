/* Folio - print view: lays the book out with @page rules so the browser's "Save as PDF" gives real book pages */
(async function () {
'use strict'; const F = window.F;
const $ = (s) => document.querySelector(s); const msg = $('#msg');
let job; try { job = JSON.parse(localStorage.getItem('folio.print') || 'null'); } catch (e) { }
if (!job) { msg.textContent = 'Nothing to print. Open a book in Folio and choose Export.'; return; }
await F.dbOpen(); const book = await F.db.get('books', job.bookId); if (!book) { msg.textContent = 'Book not found.'; return; }
const s = book.s, P = F.PAPERS[s.paper] || F.PAPERS.ivory; document.title = book.title;
let chs = await F.db.by('chapters', 'bookId', book.id); const map = {}; chs.forEach((c) => (map[c.id] = c)); const ordered = (book.ch || []).map((i) => map[i]).filter(Boolean); chs.forEach((c) => { if (ordered.indexOf(c) < 0) ordered.push(c); });
const use = ordered.filter((c) => !job.ids || job.ids.indexOf(c.id) >= 0);
const num = (pos) => { const f = "font:" + s.numSize + "px/1 'Liberation Serif',serif;color:" + (s.printBg ? P.ink : '#000') + ';opacity:.75'; return ''; };
const nf = s.numSize + 'px';
let css = '@page{size:' + s.pw + 'mm ' + s.ph + 'mm;margin:' + s.mt + 'mm ' + s.ms + 'mm ' + s.mb + 'mm ' + s.ms + 'mm;' + (s.printBg ? 'background:' + P.bg + ';' : '');
const box = "font-family:'Liberation Serif',serif;font-size:" + nf + ';color:' + (s.printBg ? P.ink : '#222') + ';';
if (s.numPos === 'bc') css += '@bottom-center{content:counter(page);' + box + 'vertical-align:middle}';
css += '}';
if (s.numPos === 'bo') css += '@page:left{@bottom-left{content:counter(page);' + box + '}}@page:right{@bottom-right{content:counter(page);' + box + '}}';
if (s.head !== 'none') { const t = (s.head === 'title' ? book.title : book.author || '').replace(/["\\]/g, ''); css += '@page{@top-center{content:"' + t + '";font:italic ' + (s.numSize + 1) + "px 'Liberation Serif',serif;color:#444}}"; }
css += '@page nonum{@top-center{content:none}@bottom-center{content:none}@bottom-left{content:none}@bottom-right{content:none}}@page cover{margin:0;size:' + s.pw + 'mm ' + s.ph + 'mm;background:none;@top-center{content:none}@bottom-center{content:none}@bottom-left{content:none}@bottom-right{content:none}}';
$('#pg').textContent = css;
$('#bkcss').textContent = ':root{--pw:' + s.pw + 'mm;--ph:' + s.ph + 'mm;--mt:' + s.mt + 'mm;--mb:' + s.mb + 'mm;--ms:' + s.ms + 'mm;--paper:' + P.bg + ';--ink:' + P.ink + '}' + F.bookCSS(book, '.bk');
const doc = $('#doc'); const urls = [];
if (job.cover) { const cb = await F.makeCover(book); const u = URL.createObjectURL(cb); const d = document.createElement('div'); d.className = 'cv'; const im = document.createElement('img'); im.src = u; d.appendChild(im); doc.appendChild(d); }
let first = true;
for (const c of use) {
  const sec = document.createElement('section'); sec.className = 'sec bk' + (c.noNum ? ' nonum' : '') + (first ? ' first' : ''); sec.innerHTML = c.html;
  first = false;
  for (const im of sec.querySelectorAll('img[data-m]')) { const u = await F.media.url(im.getAttribute('data-m')); if (u) im.src = u; }
  doc.appendChild(sec);
}
await Promise.all([document.fonts.ready, ...Array.from(document.images).map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))]);
msg.innerHTML = '<b>' + F.esc(book.title) + '</b> — ' + use.length + ' chapter(s), page ' + s.pw + '×' + s.ph + ' mm. In the print window choose destination <b>Save as PDF</b>, margins <b>Default</b> (set by the book), and untick “Headers and footers”. Use Chrome or Edge (version 131 or newer) for page numbers.';
window.__ready = true;
$('#go').onclick = () => window.print();
if (job.auto) setTimeout(() => window.print(), 600);
})();
