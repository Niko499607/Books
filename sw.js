const C='folio-v1';
const FILES=['./','index.html','manifest.json','print.html','app.css','fonts.css','util.js','db.js','bookcss.js','ink.js','editor.js','notes.js','book.js','export.js','shelf.js','app.js','print.js','jszip.min.js','icon-192.png','icon-512.png'].concat(['dvserif','mono','sans','serif'].flatMap(f=>['r','b','i','bi'].map(v=>''+f+'-'+v+'.woff')),['symbols.woff']);
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{if(r&&r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
