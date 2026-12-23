/* Folio - export (PDF print view, EPUB, text, HTML), backup / restore, import */
(function () {
'use strict';
const F = window.F;
const X = F.Export = {};
const orderedChapters = async (book) => { const l = await F.db.by('chapters', 'bookId', book.id); const m = {}; l.forEach((c) => (m[c.id] = c)); const out = (book.ch || []).map((id) => m[id]).filter(Boolean); l.forEach((c) => { if (out.indexOf(c) < 0) out.push(c); }); return out; };
X.orderedChapters = orderedChapters;
const extOf = (t) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[t] || 'png');

/* ---------------- dialog ---------------- */
X.dialog = async function (book, saveFn) {
  if (saveFn) await saveFn(); const chs = await orderedChapters(book);
  const cover = F.h('input', { type: 'checkbox', checked: true }), auto = F.h('input', { type: 'checkbox', checked: true });
  const list = F.h('div', { class: 'exlist' }); const boxes = chs.map((c) => { const cb = F.h('input', { type: 'checkbox', checked: true }); list.appendChild(F.h('label', { class: 'chk2 row' }, cb, ' ' + (c.title || 'Untitled'))); return cb; });
  const s = book.s; const body = F.h('div', { class: 'settings' },
    F.h('section', { class: 'sset' }, F.h('h4', { text: 'PDF in book format' }),
      F.h('p', { class: 'msg', html: 'Uses this book’s page format: <b>' + s.pw + ' × ' + s.ph + ' mm</b>, margins ' + s.mt + '/' + s.mb + '/' + s.ms + ' mm, ' + s.size + ' pt. A print page opens; choose <b>Save as PDF</b> there (paper size and margins are set by the book automatically).' }),
      F.h('label', { class: 'chk2 row' }, cover, ' Include cover page (it counts as page 1, so the first text page is numbered 2)'), F.h('label', { class: 'chk2 row' }, auto, ' Open the print dialog automatically'),
      F.h('details', null, F.h('summary', { text: 'Choose chapters (' + chs.length + ')' }), list),
      F.h('div', { class: 'row' }, F.h('button', { class: 'btn pri', onclick: () => { const ids = chs.filter((c, i) => boxes[i].checked).map((c) => c.id); if (!ids.length) return F.toast('Select at least one chapter'); localStorage.setItem('folio.print', JSON.stringify({ bookId: book.id, cover: cover.checked, auto: auto.checked, ids })); if (!window.open('print.html', '_blank')) F.toast('Allow pop-ups for this app, then try again'); } }, 'Open PDF print view'))),
    F.h('section', { class: 'sset' }, F.h('h4', { text: 'Other formats' }), F.h('div', { class: 'row' },
      F.h('button', { class: 'btn', onclick: () => X.epub(book) }, 'EPUB e-book'), F.h('button', { class: 'btn', onclick: () => X.text(book) }, 'Plain text (.txt)'), F.h('button', { class: 'btn', onclick: () => X.html(book) }, 'Web page (.html)'),
      F.h('button', { class: 'btn', onclick: () => X.backupDialog(book) }, 'Backup file…'))));
  F.modal({ title: 'Export “' + book.title + '”', body, wide: true, buttons: [{ label: 'Close', primary: true }] });
};

/* ---------------- plain text / html ---------------- */
const htmlToText = (html) => {
  let h = html.replace(/<div class="pgb"[^>]*><\/div>/g, '\n\n\f\n\n').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h[1-6]|li|blockquote|tr|div)>/gi, '\n\n').replace(/<img[^>]*>/gi, '[image]').replace(/<[^>]+>/g, '');
  const t = document.createElement('textarea'); t.innerHTML = h; return t.value.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
};
X.text = async (book) => {
  const chs = await orderedChapters(book); let out = book.title + '\n' + (book.author ? 'by ' + book.author + '\n' : '') + '\n\n';
  chs.forEach((c) => { out += htmlToText(c.html) + '\n\n\n'; });
  F.download(new Blob([out], { type: 'text/plain;charset=utf-8' }), F.slug(book.title) + '.txt');
};
X.html = async (book) => {
  const chs = await orderedChapters(book); let body = '';
  for (const c of chs) { const d = document.createElement('div'); d.innerHTML = c.html; for (const im of F.$$('img[data-m]', d)) { const m = await F.db.get('media', im.getAttribute('data-m')); if (m) im.src = await F.blobToDataURL(m.blob); im.removeAttribute('data-m'); } F.$$('.pgb', d).forEach((e) => e.remove()); body += '<section class="bk">' + d.innerHTML + '</section><hr>'; }
  const css = F.bookCSS(book, '.bk').replace(/@media print\{[^\n]*\}/, '').replace(/calc\(var\(--ph\)[^)]*\)/g, '100%') + 'body{max-width:42em;margin:2em auto;padding:0 1em;font-family:serif}.bk{--bk:16pt;font-size:1.1em;line-height:1.5}.bk h2{margin-top:1.5em}';
  const doc = '<!doctype html><html lang="' + (book.s.lang || 'en') + '"><meta charset="utf-8"><title>' + F.esc(book.title) + '</title><style>' + css + '</style><body><h1 style="text-align:center">' + F.esc(book.title) + '</h1><p style="text-align:center"><i>' + F.esc(book.author) + '</i></p>' + body.replace(/calc\(var\(--bk\)\*([\d.]+)\)/g, '$1em');
  F.download(new Blob([doc], { type: 'text/html;charset=utf-8' }), F.slug(book.title) + '.html');
};

/* ---------------- EPUB ---------------- */
const xesc = F.esc;
X.epub = async function (book) {
  if (!window.JSZip) return F.toast('EPUB tools are missing');
  F.toast('Building EPUB…', 6000); const chs = await orderedChapters(book); const zip = new JSZip(); const zf = (n, d, o) => zip.file(n, d, Object.assign({ createFolders: false }, o || {})); const s = book.s;
  zf('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zf('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  let css = F.bookCSS(book, '.bk').split('\n'); css.shift(); css = css.filter((l) => l.indexOf('@media print') !== 0).join('\n').replace(/calc\(var\(--ph\)[^)]*\)/g, '100%').replace('.bk .pgb{break-after:column;', '.bk .pgb{break-after:page;page-break-after:always;');
  css = '.bk{text-align:' + (s.justify ? 'justify' : 'left') + ';hyphens:' + (s.hyph ? 'auto' : 'manual') + ';-epub-hyphens:' + (s.hyph ? 'auto' : 'manual') + '}\nbody{margin:0}\n' + css + '\n.cover{text-align:center}.cover img{max-width:100%;max-height:100%}';
  zf('OEBPS/style.css', css);
  const media = {}; const getImg = async (id) => { if (media[id] !== undefined) return media[id]; const m = await F.db.get('media', id); if (!m) return (media[id] = null); const file = id + '.' + extOf(m.type); zf('OEBPS/images/' + file, m.blob); return (media[id] = { file, type: m.type || 'image/png' }); };
  const cov = await F.makeCover(book); const covExt = extOf(cov.type); zf('OEBPS/images/cover.' + covExt, cov);
  const lang = s.lang || 'en'; const wrap = (title, inner, cls) => '<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="' + lang + '" xml:lang="' + lang + '"><head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body><div class="' + (cls || 'bk') + '">' + inner + '</div></body></html>';
  zf('OEBPS/cover.xhtml', wrap(book.title, '<img src="images/cover.' + covExt + '" alt="Cover"/>', 'cover'));
  const items = []; let i = 0;
  for (const c of chs) {
    i++; const d = document.createElement('div'); d.innerHTML = c.html;
    for (const im of F.$$('img[data-m]', d)) { const inf = await getImg(im.getAttribute('data-m')); if (!inf) { im.remove(); continue; } im.setAttribute('src', 'images/' + inf.file); ['data-m', 'data-ld', 'data-ink'].forEach((a) => im.removeAttribute(a)); if (!im.hasAttribute('alt')) im.setAttribute('alt', ''); }
    F.$$('[contenteditable]', d).forEach((e) => e.removeAttribute('contenteditable'));
    let h = d.innerHTML.replace(/calc\(var\(--bk\)\*([\d.]+)\)/g, '$1em').replace(/aspect-ratio:\s*[\d.\s/]+;?/g, '').replace(/ style=""/g, '').replace(/<(br|hr|img|input|col|wbr)\b([^>]*?)\s*\/?>/gi, '<$1$2/>').replace(/&nbsp;/g, '&#160;');
    const name = 'ch' + i + '.xhtml'; zf('OEBPS/' + name, wrap(c.title || 'Chapter ' + i, h)); items.push({ id: 'ch' + i, href: name, title: c.title || 'Chapter ' + i });
  }
  const uid = 'urn:uuid:' + ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  const imgItems = Object.keys(media).filter((k) => media[k]).map((k) => '<item id="img_' + k + '" href="images/' + media[k].file + '" media-type="' + media[k].type + '"/>').join('');
  zf('OEBPS/content.opf', '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bid" xml:lang="' + lang + '"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bid">' + uid + '</dc:identifier><dc:title>' + xesc(book.title) + '</dc:title><dc:creator>' + xesc(book.author || 'Unknown') + '</dc:creator><dc:language>' + lang + '</dc:language><meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</meta><meta name="cover" content="cover-img"/></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="cover-img" href="images/cover.' + covExt + '" media-type="' + cov.type + '" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>' + items.map((x) => '<item id="' + x.id + '" href="' + x.href + '" media-type="application/xhtml+xml"/>').join('') + imgItems + '</manifest><spine toc="ncx"><itemref idref="cover" linear="yes"/>' + items.map((x) => '<itemref idref="' + x.id + '"/>').join('') + '</spine></package>');
  zf('OEBPS/nav.xhtml', '<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="' + lang + '"><head><meta charset="utf-8"/><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + items.map((x) => '<li><a href="' + x.href + '">' + xesc(x.title) + '</a></li>').join('') + '</ol></nav></body></html>');
  zf('OEBPS/toc.ncx', '<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="' + uid + '"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>' + xesc(book.title) + '</text></docTitle><navMap>' + items.map((x, k) => '<navPoint id="np' + (k + 1) + '" playOrder="' + (k + 1) + '"><navLabel><text>' + xesc(x.title) + '</text></navLabel><content src="' + x.href + '"/></navPoint>').join('') + '</navMap></ncx>');
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  F.download(blob, F.slug(book.title) + '.epub'); F.toast('EPUB saved: ' + F.slug(book.title) + '.epub');
};

/* ---------------- backup / restore ---------------- */
async function gather(bookIds, includeGlobal) {
  const data = { format: 'folio-backup', version: 1, created: Date.now(), books: [], chapters: [], notes: [], media: [] };
  for (const id of bookIds) {
    const b = await F.db.get('books', id); if (!b) continue; data.books.push(b);
    data.chapters.push(...(await F.db.by('chapters', 'bookId', id))); data.notes.push(...(await F.db.by('notes', 'bookId', id)));
    for (const m of await F.db.by('media', 'bookId', id)) { const o = Object.assign({}, m); o.data = await F.blobToDataURL(m.blob); delete o.blob; data.media.push(o); }
  }
  if (includeGlobal) data.notes.push(...(await F.db.by('notes', 'bookId', 'global')));
  return data;
}
async function restoreData(data, opts = {}) {
  if (!data || data.format !== 'folio-backup') throw new Error('This is not a Folio backup file');
  let nb = 0;
  for (const b of data.books) {
    const clash = opts.forceCopy || (await F.db.get('books', b.id)); const map = {};
    const nid = clash ? 'b' + F.uid() : b.id; map[b.id] = nid;
    const chs = data.chapters.filter((c) => c.bookId === b.id), notes = data.notes.filter((n) => n.bookId === b.id), media = data.media.filter((m) => m.bookId === b.id);
    const sub = (str) => { let s = str || ''; Object.keys(map).forEach((k) => { if (k !== b.id) s = s.split(k).join(map[k]); }); return s; };
    if (clash) { chs.forEach((c) => (map[c.id] = 'c' + F.uid())); notes.forEach((n) => (map[n.id] = 'n' + F.uid())); media.forEach((m) => (map[m.id] = 'm' + F.uid())); }
    const nbk = JSON.parse(JSON.stringify(b)); nbk.id = nid; nbk.ch = (b.ch || []).map((id) => map[id] || id); if (nbk.cover && nbk.cover.imageId) nbk.cover.imageId = map[nbk.cover.imageId] || nbk.cover.imageId; if (clash && opts.forceCopy) nbk.title = b.title + ' (copy)'; else if (clash) nbk.title = b.title + ' (restored)'; nbk.deleted = null; nbk.last = null;
    await F.db.put('books', nbk);
    for (const c of chs) { const n = Object.assign({}, c, { id: map[c.id] || c.id, bookId: nid, html: clash ? sub(c.html) : c.html }); await F.db.put('chapters', n); }
    for (const n of notes) await F.db.put('notes', Object.assign({}, n, { id: map[n.id] || n.id, bookId: nid, html: clash ? sub(n.html) : n.html }));
    for (const m of media) { const o = Object.assign({}, m, { id: map[m.id] || m.id, bookId: nid, blob: F.dataURLToBlob(m.data) }); delete o.data; await F.db.put('media', o); }
    nb++;
  }
  for (const n of data.notes.filter((n) => n.bookId === 'global')) if (!(await F.db.get('notes', n.id))) await F.db.put('notes', n);
  return nb;
}
X.cloneBook = async (id) => { const d = await gather([id], false); await restoreData(d, { forceCopy: true }); };
X.backup = async (scope, book) => {
  F.toast('Preparing backup…', 5000); const ids = scope === 'all' ? (await F.db.all('books')).filter((b) => !b.deleted).map((b) => b.id) : [book.id];
  const data = await gather(ids, scope === 'all'); const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const name = 'folio-' + (scope === 'all' ? 'all-books' : F.slug(book.title)) + '-' + F.today() + '.json'; await F.download(blob, name); await F.db.setMeta('lastBackup', Date.now()); F.toast('Backup saved: ' + name, 4500);
};
X.restore = async (file) => { const d = JSON.parse(await F.readText(file)); const n = await restoreData(d); F.toast(n + ' book(s) restored'); return n; };
X.backupDialog = (book) => {
  const body = F.h('div', null, F.h('p', { class: 'msg', text: 'A backup is a single file holding your books, pictures and notes. Keep a copy somewhere other than this device (cloud drive, e-mail to yourself).' }),
    F.h('div', { class: 'row' }, book ? F.h('button', { class: 'btn pri', onclick: () => X.backup('book', book) }, 'Back up this book') : null, F.h('button', { class: 'btn' + (book ? '' : ' pri'), onclick: () => X.backup('all') }, 'Back up everything')),
    F.h('p', { class: 'msg', text: 'To restore, choose a backup file. Books that already exist are kept as separate copies, never overwritten.' }),
    F.h('div', { class: 'row' }, F.h('button', { class: 'btn', onclick: async () => { const f = (await F.pickFiles('.json,application/json'))[0]; if (!f) return; try { await X.restore(f); F.closeModals(); F.App.shelf(); } catch (e) { F.toast('Could not restore: ' + e.message, 5000); } } }, 'Restore from file…')));
  F.modal({ title: 'Backup & restore', body, buttons: [{ label: 'Close', primary: true }] });
};

/* ---------------- import text / html as a new book ---------------- */
X.importText = async function (file) {
  const raw = await F.readText(file); const name = file.name.replace(/\.[^.]+$/, ''); const isHtml = /\.html?$/i.test(file.name); const chapters = [];
  if (isHtml) {
    const d = new DOMParser().parseFromString(raw, 'text/html'); const clean = document.createElement('div'); clean.innerHTML = F.ed.sanitize(d.body.innerHTML); let cur = null;
    Array.from(clean.children).forEach((n) => { if (/^H[12]$/.test(n.tagName)) { cur = { title: n.textContent.trim().slice(0, 80) || 'Chapter', html: '' }; chapters.push(cur); } if (!cur) { cur = { title: 'Chapter 1', html: '' }; chapters.push(cur); } cur.html += n.outerHTML; });
  } else {
    const isHead = (l) => l.length < 90 && (/^#{1,2}\s+\S/.test(l) || /^(chapter|part|prologue|epilogue|глава|часть)\b/i.test(l));
    let cur = null, para = []; const inl = (t) => F.esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])[*_]([^*_]+)[*_]/g, '$1<i>$2</i>');
    const flush = () => { if (para.length && cur) cur.html += '<p>' + inl(para.join(' ')) + '</p>'; para = []; };
    raw.replace(/\r/g, '').split('\n').forEach((line) => {
      const l = line.trim(); if (!l) { flush(); return; }
      if (isHead(l)) { flush(); cur = { title: l.replace(/^#+\s*/, ''), html: '<h2>' + F.esc(l.replace(/^#+\s*/, '')) + '</h2>' }; chapters.push(cur); return; }
      if (/^(\*\s?){3,}$|^-{3,}$/.test(l)) { flush(); if (!cur) { cur = { title: 'Chapter 1', html: '' }; chapters.push(cur); } cur.html += '<p class="sb">* * *</p>'; return; }
      if (!cur) { cur = { title: 'Chapter 1', html: '<h2>Chapter 1</h2>' }; chapters.push(cur); } para.push(l);
    }); flush();
  }
  if (!chapters.length) throw new Error('Nothing to import');
  const book = F.newBook(name, '', 'tablet'); for (const c of chapters) { const ch = F.newChapter(book.id, c.title, c.html || '<p><br></p>'); ch.words = F.words(F.stripTags(ch.html)); book.ch.push(ch.id); await F.db.put('chapters', ch); } book.words = 0; await F.db.put('books', book); return { book, n: chapters.length };
};
})();
