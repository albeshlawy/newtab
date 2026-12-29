/* Glass New Tab — offline support (page: network first with a 2.5 s limit, saved copy as fallback) */
const CACHE='glass-newtab-v7';
const ASSETS='glass-newtab-assets-v7';
const WAIT_MS=2500; // on a weak connection, stop waiting for the network after this and show the saved copy
self.addEventListener('install',e=>{
  e.waitUntil(
    caches.open(CACHE)
      .then(c=>fetch('./newtab.html',{cache:'reload'}).then(r=>{ if(r&&r.ok) return c.put('./newtab.html',r); }).catch(()=>{}))
      .then(()=>self.skipWaiting())
  );
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==ASSETS).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  // The page: newest version from the network if it answers within WAIT_MS, otherwise the saved copy at once
  if(req.mode==='navigate' || (url.origin===location.origin && url.pathname.endsWith('.html'))){
    e.respondWith(caches.open(CACHE).then(async c=>{
      const hit=await c.match('./newtab.html');
      const net=fetch(req.url,{cache:'no-store',credentials:'same-origin'}).then(r=>{ if(r&&r.ok) c.put('./newtab.html',r.clone()); return r; });
      if(!hit) return net.catch(()=>new Response('Offline',{status:503}));
      const slow=new Promise(res=>setTimeout(()=>res(null),WAIT_MS));
      const r=await Promise.race([net.catch(()=>null),slow]);
      if(r && r.ok) return r;
      e.waitUntil(net.catch(()=>{})); // let the slow download finish in the background so the cache is fresh next time
      return hit;
    }));
    return;
  }
  // Icons, backgrounds, fonts and font stylesheets: from cache, refresh in background
  const d=req.destination;
  if(d==='image'||d==='font'||d==='style'||url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.open(ASSETS).then(async c=>{
      const hit=await c.match(req);
      const net=fetch(req).then(r=>{ if(r && (r.ok||r.type==='opaque')) c.put(req,r.clone()); return r; }).catch(()=>hit);
      if(hit){ e.waitUntil(net.catch(()=>{})); return hit; }
      return net;
    }));
  }
});
