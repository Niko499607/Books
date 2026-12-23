/* Folio - bookshelf */
(function () {
'use strict';
const F = window.F; const Sh = F.Shelf = {};
const coverStyle = (b) => { const c = b.cover || {}; return 'background:linear-gradient(135deg,' + (c.color || '#2b3a67') + ',' + (c.color2 || '#12151f') + ');color:' + (c.ink || '#f2e7c4'); };
Sh.render = async function () {
  const root = F.$('#app'); root.innerHTML = ''; document.body.classList.remove('ndocked', 'padopen', 'focus');
  const all = (await F.db.all('books')); const books = all.filter((b) => !b.deleted).sort((a, b) => (b.updated || 0) - (a.updated || 0)); const trash = all.filter((b) => b.deleted);
  const lastB = await F.db.getMeta('lastBackup', 0); const wrap = F.h('div', { class: 'shelf' });
  wrap.appendChild(F.h('div', { class: 'shead' }, F.h('h1', null, 'Folio', F.h('span', { text: ' ✦' })), F.h('span', { class: 'grow' }),
    F.h('button', { class: 'btn pri', onclick: () => Sh.newBook() }, '+ New book'),
    F.h('button', { class: 'btn', onclick: (e) => Sh.menu(e.currentTarget, trash) }, 'More ▾'),
    F.h('button', { class: 'ibtn', title: 'Light / dark', html: F.ic(F.App.theme() === 'light' ? 'moon' : 'sun'), onclick: () => { F.App.toggleTheme(); Sh.render(); } })));
  const days = (Date.now() - lastB) / 864e5;
  if (books.length && (!lastB || days > 7)) wrap.appendChild(F.h('div', { class: 'banner' }, F.h('span', { class: 'grow', text: lastB ? 'Last backup was ' + Math.floor(days) + ' days ago. Your books live only in this browser, so save a backup file now and then.' : 'You have not made a backup yet. Your books live only in this browser — save a backup file to be safe.' }), F.h('button', { class: 'btn pri sm', onclick: () => F.Export.backup('all').then(() => Sh.render()) }, 'Back up everything')));
  if (!books.length) {
    wrap.appendChild(F.h('div', { class: 'welcome' }, F.h('h2', { text: 'Your library is empty' }), F.h('p', { text: 'Create a book and start filling its pages. Each book has its own pages, chapters, notes and format. Everything is saved on this device and works offline.' }),
      F.h('div', { class: 'row', style: 'justify-content:center' }, F.h('button', { class: 'btn pri', onclick: () => Sh.newBook() }, 'Create your first book'), F.h('button', { class: 'btn', onclick: () => Sh.importBackup() }, 'Restore a backup'))));
  } else {
    const grid = F.h('div', { class: 'books' });
    for (const b of books) {
      const words = b.words || 0; const cv = F.h('div', { class: 'cover', style: coverStyle(b), onclick: () => F.Book.open(b.id) }, F.h('b', { text: b.title }), b.subtitle ? F.h('i', { text: b.subtitle }) : null, F.h('div', { class: 'orn', text: '✦' }), F.h('i', { text: b.author || '' }));
      if (b.cover && b.cover.imageId) F.media.url(b.cover.imageId).then((u) => { if (u) { cv.style.backgroundImage = 'url(' + u + ')'; cv.style.backgroundSize = 'cover'; cv.innerHTML = ''; } });
      grid.appendChild(F.h('div', { class: 'bookcard' }, cv, F.h('div', { class: 'bmeta' }, F.h('div', null, F.h('b', { text: b.title }), F.fmtNum(words) + ' words · ' + (b.ch || []).length + ' ch. · ' + F.fmtDate(b.updated)), F.h('button', { class: 'ibtn', html: F.ic('more'), onclick: (e) => Sh.bookMenu(e.currentTarget, b) }))));
    }
    grid.appendChild(F.h('button', { class: 'newcard', onclick: () => Sh.newBook() }, F.h('span', { style: 'font-size:34px', text: '+' }), 'New book'));
    wrap.appendChild(grid);
  }
  root.appendChild(wrap);
};
Sh.menu = (a, trash) => F.menu(a, [{ label: 'Import text / HTML file as a book…', icon: 'page', fn: Sh.importText }, { label: 'Restore from backup file…', icon: 'save', fn: Sh.importBackup }, { label: 'Back up everything…', icon: 'export', fn: () => F.Export.backupDialog(null) }, { sep: true }, { label: 'Trash (' + trash.length + ')…', icon: 'trash', fn: () => Sh.trash(), dis: !trash.length }, { label: 'Storage info…', icon: 'gear', fn: Sh.storage }], { right: true });
Sh.bookMenu = (a, b) => F.menu(a, [{ label: 'Open', icon: 'book', fn: () => F.Book.open(b.id) }, { label: 'Rename / author…', icon: 'pen', fn: () => Sh.rename(b) }, { label: 'Cover…', icon: 'cover', fn: () => Sh.coverDlg(b) }, { label: 'Duplicate', icon: 'copy', fn: async () => { await F.Export.cloneBook(b.id); Sh.render(); } }, { label: 'Back up this book…', icon: 'export', fn: () => F.Export.backupDialog(b) }, { sep: true }, { label: 'Move to trash', icon: 'trash', danger: true, fn: async () => { b.deleted = Date.now(); await F.db.put('books', b); F.toast('Moved to trash'); Sh.render(); } }], { right: true });
Sh.newBook = function () {
  const t = F.h('input', { class: 'inp', placeholder: 'Title', value: '' }), au = F.h('input', { class: 'inp', placeholder: 'Author name' });
  F.db.getMeta('author', '').then((v) => { au.value = v; });
  const pre = F.h('select', { class: 'inp' }); Object.keys(F.PRESETS).filter((k) => k !== 'custom').forEach((k) => pre.appendChild(F.h('option', { value: k, text: F.PRESETS[k].name })));
  F.modal({ title: 'New book', body: F.h('div', { class: 'settings' }, F.h('label', { class: 'fld' }, F.h('span', { text: 'Title' }), t), F.h('label', { class: 'fld' }, F.h('span', { text: 'Author' }), au), F.h('label', { class: 'fld' }, F.h('span', { text: 'Page format (can be changed later)' }), pre)),
    buttons: [{ label: 'Cancel', value: null }, { label: 'Create', primary: true, value: 'ok' }], onOpen: () => setTimeout(() => t.focus(), 30) }).then(async (v) => {
    if (v !== 'ok') return; const b = F.newBook(t.value.trim() || 'Untitled book', au.value.trim(), pre.value); if (au.value.trim()) F.db.setMeta('author', au.value.trim());
    const c = F.newChapter(b.id, 'Chapter 1', F.tpl.chapter('Chapter 1')); b.ch.push(c.id); await F.db.put('chapters', c); await F.db.put('books', b); F.Book.open(b.id);
  });
};
Sh.rename = async (b) => { const t = await F.ask('Book title', b.title); if (!t) return; const a = await F.ask('Author', b.author || ''); b.title = t; if (a !== null) b.author = a; b.updated = Date.now(); await F.db.put('books', b); Sh.render(); };
Sh.coverDlg = (b) => {
  const c = b.cover = b.cover || {}; const mk = (k, label) => { const i = F.h('input', { type: 'color', class: 'colin', value: c[k] || '#222222', onchange: () => (c[k] = i.value) }); return F.h('label', { class: 'fld' }, F.h('span', { text: label }), i); };
  const sub = F.h('input', { class: 'inp', value: b.subtitle || '', placeholder: 'Subtitle (optional)' });
  const body = F.h('div', { class: 'settings' }, F.h('label', { class: 'fld' }, F.h('span', { text: 'Subtitle' }), sub), F.h('div', { class: 'row' }, mk('color', 'Color 1'), mk('color2', 'Color 2'), mk('ink', 'Text')),
    F.h('div', { class: 'row' }, F.h('button', { class: 'btn', onclick: async () => { const f = (await F.pickFiles('image/*'))[0]; if (!f) return; const p = await F.imgProcess(f, 1600); c.imageId = await F.media.add(p.blob || p, b.id); F.toast('Cover picture set'); } }, 'Use my own picture…'), F.h('button', { class: 'btn', onclick: () => { c.imageId = null; F.toast('Using generated cover'); } }, 'Generated cover')),
    F.h('p', { class: 'sm', text: 'The cover appears on the shelf, in the EPUB and as the first PDF page.' }));
  F.modal({ title: 'Cover', body, buttons: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: 'ok' }] }).then(async (v) => { if (v !== 'ok') return; b.subtitle = sub.value; b.updated = Date.now(); await F.db.put('books', b); Sh.render(); });
};
Sh.importBackup = async () => { const f = (await F.pickFiles('.json,application/json'))[0]; if (!f) return; try { await F.Export.restore(f); Sh.render(); } catch (e) { F.toast('Could not restore: ' + e.message, 5000); } };
Sh.importText = async () => { const f = (await F.pickFiles('.txt,.md,.html,.htm,text/plain,text/html'))[0]; if (!f) return; try { const r = await F.Export.importText(f); F.toast('Imported “' + r.book.title + '” with ' + r.n + ' chapter(s)'); Sh.render(); } catch (e) { F.toast('Import failed: ' + e.message, 5000); } };
Sh.trash = async () => {
  const tr = (await F.db.all('books')).filter((b) => b.deleted); const body = F.h('div');
  const draw = () => { body.innerHTML = ''; if (!tr.length) body.appendChild(F.h('p', { class: 'empty', text: 'Trash is empty.' })); tr.forEach((b) => body.appendChild(F.h('div', { class: 'hrow', style: 'display:flex;gap:8px;align-items:center;padding:6px 0' }, F.h('span', { class: 'grow', text: b.title }), F.h('button', { class: 'btn sm', onclick: async () => { b.deleted = null; await F.db.put('books', b); tr.splice(tr.indexOf(b), 1); draw(); Sh.render(); } }, 'Restore'), F.h('button', { class: 'btn sm danger', onclick: async () => { if (!(await F.confirm('Delete “' + b.title + '” forever? This cannot be undone.', { danger: true, ok: 'Delete forever' }))) return; for (const s of ['chapters', 'notes', 'media', 'snaps']) { const k = s === 'snaps' ? null : 'bookId'; if (k) await F.db.delBy(s, k, b.id); } for (const c of (b.ch || [])) await F.db.delBy('snaps', 'chapterId', c); await F.db.del('books', b.id); tr.splice(tr.indexOf(b), 1); draw(); Sh.render(); } }, 'Delete forever')))); };
  draw(); F.modal({ title: 'Trash', body, buttons: [{ label: 'Close', primary: true }] });
};
Sh.storage = async () => { let t = 'Storage estimate unavailable.'; try { const e = await navigator.storage.estimate(); t = 'Used about ' + (e.usage / 1048576).toFixed(1) + ' MB of ' + Math.round(e.quota / 1048576) + ' MB available.'; } catch (e) { } const p = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; F.modal({ title: 'Storage', body: F.h('div', null, F.h('p', { class: 'msg', text: t }), F.h('p', { class: 'msg', text: p ? 'Storage is marked persistent: the browser will not clear it automatically.' : 'The browser may clear this data if the device runs low on space. Installing the app (Add to Home screen / Install) and making backups protects your work.' }), F.dbMemory ? F.h('p', { class: 'msg', text: 'WARNING: this browser blocks permanent storage, so nothing will be kept after closing. Use a normal (non-private) window.' }) : null), buttons: [{ label: 'Close', primary: true }] }); };
})();
