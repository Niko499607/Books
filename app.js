/* Folio - boot */
(function () {
'use strict';
const F = window.F; const A = F.App = {};
A.theme = () => document.documentElement.getAttribute('data-theme') || 'dark';
A.toggleTheme = () => { const t = A.theme() === 'light' ? 'dark' : 'light'; document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('folio.theme', t); } catch (e) { } };
A.shelf = () => F.Shelf.render();
(async function boot() {
  try { document.documentElement.setAttribute('data-theme', localStorage.getItem('folio.theme') || 'dark'); } catch (e) { }
  await F.dbOpen();
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(() => { });
  const p = new URLSearchParams(location.search);
  if (p.get('book')) { const b = await F.db.get('books', p.get('book')); if (b) return F.Book.open(b.id); }
  A.shelf();
})();
})();
