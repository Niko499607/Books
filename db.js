/* Folio - storage (IndexedDB with in-memory fallback), media cache */
(function () {
'use strict';
const F = window.F;
const STORES = { books: [], chapters: ['bookId'], notes: ['bookId'], media: ['bookId'], snaps: ['chapterId'], meta: [] };
let idb = null, mem = null;

F.dbOpen = () => new Promise((res) => {
  const fallback = (why) => { mem = {}; Object.keys(STORES).forEach((s) => (mem[s] = new Map())); F.dbMemory = true; console.warn('IndexedDB unavailable, using memory:', why); res(); };
  if (!window.indexedDB) return fallback('no indexedDB');
  let r; try { r = indexedDB.open('folio', 1); } catch (e) { return fallback(e); }
  r.onupgradeneeded = () => {
    const d = r.result;
    Object.keys(STORES).forEach((n) => {
      if (d.objectStoreNames.contains(n)) return;
      const s = d.createObjectStore(n, { keyPath: n === 'meta' ? 'key' : 'id' });
      STORES[n].forEach((i) => s.createIndex(i, i));
    });
  };
  r.onsuccess = () => { idb = r.result; idb.onversionchange = () => idb.close(); res(); };
  r.onerror = () => fallback(r.error); r.onblocked = () => fallback('blocked');
});

const rq = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const keyOf = (s) => (s === 'meta' ? 'key' : 'id');
F.db = {
  get: (s, id) => (mem ? Promise.resolve(mem[s].get(id)) : rq(idb.transaction(s).objectStore(s).get(id))),
  put: (s, o) => { if (mem) { mem[s].set(o[keyOf(s)], o); return Promise.resolve(); } return rq(idb.transaction(s, 'readwrite').objectStore(s).put(o)); },
  del: (s, id) => { if (mem) { mem[s].delete(id); return Promise.resolve(); } return rq(idb.transaction(s, 'readwrite').objectStore(s).delete(id)); },
  all: (s) => (mem ? Promise.resolve(Array.from(mem[s].values())) : rq(idb.transaction(s).objectStore(s).getAll())),
  by: (s, idx, v) => (mem ? Promise.resolve(Array.from(mem[s].values()).filter((o) => o[idx] === v)) : rq(idb.transaction(s).objectStore(s).index(idx).getAll(v))),
  putMany: (s, arr) => new Promise((res, rej) => {
    if (mem) { arr.forEach((o) => mem[s].set(o[keyOf(s)], o)); return res(); }
    const t = idb.transaction(s, 'readwrite'); const st = t.objectStore(s); arr.forEach((o) => st.put(o)); t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }),
  delBy: async (s, idx, v) => { const a = await F.db.by(s, idx, v); for (const o of a) await F.db.del(s, o[keyOf(s)]); },
  getMeta: async (k, d) => { const o = await F.db.get('meta', k); return o ? o.value : d; },
  setMeta: (k, v) => F.db.put('meta', { key: k, value: v })
};

/* ---------- media ---------- */
F.media = {
  cache: new Map(),
  async add(blob, bookId, extra) {
    const id = 'm' + F.uid();
    await F.db.put('media', Object.assign({ id, bookId, blob, type: blob.type, size: blob.size, ts: Date.now() }, extra || {}));
    return id;
  },
  async get(id) { return F.db.get('media', id); },
  async url(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    const m = await F.db.get('media', id); if (!m || !m.blob) return '';
    const u = URL.createObjectURL(m.blob); this.cache.set(id, u); return u;
  },
  invalidate(id) { const u = this.cache.get(id); if (u) { URL.revokeObjectURL(u); this.cache.delete(id); } },
  /* set src of <img data-m> inside root */
  async fill(root) {
    const imgs = F.$$('img[data-m]', root);
    await Promise.all(imgs.map(async (im) => { const id = im.getAttribute('data-m'); if (im.getAttribute('data-ld') === id && im.src) return; const u = await this.url(id); if (u) { im.src = u; im.setAttribute('data-ld', id); } }));
  },
  async remove(id) { this.invalidate(id); return F.db.del('media', id); }
};

/* persistence request */
F.persist = async () => { try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { } return false; };
})();
