/* Marketing Automatique V3.2.5 « Noyau unique » — service worker.
   Navigation réseau d'abord + coquille locale en secours, statique en cache
   avec revalidation, jamais de cache pour les API Supabase. */
const CACHE_NAME='mkt-auto-shell-v4.15.0-dev77-multitiers';
const APP='./index.html';
const CORE=[
  APP,
  './manifest.webmanifest',
  './icon-192.png','./icon-192.svg','./icon-512.png','./icon-512.svg',
  './modules-optionnels/v553-bundle.js',
  './modules-optionnels/v557-pro.js',
  './modules-optionnels/v558-projets.js',
  './modules-optionnels/v559-v3.js',
  './modules-optionnels/v31-plateforme.js',
  './modules-optionnels/v32-continuite.js',
  './modules-optionnels/v32b-illimite.js',
  './modules-optionnels/v32c-horizon.js',
  './cadence.js', './codebarre.js', './traduction.js', './messages-n1.js', './i18n-n1.js', './qrcode.js',
  './socle-federateur.js',
  './v323-noyau.js',
  './v323-modules.js',
  './v323-reseau.js',
  './v325-pont.js',
  './v326-demandes.js',
  './v327-studio-messages.js',
  './v327-commandes-boutique.js'
];
const SUPABASE_SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  await Promise.all(CORE.map(async asset=>{
    try{const res=await fetch(asset,{cache:'reload'});if(res.ok)await cache.put(asset,res)}catch(error){console.warn('[SW V3] préchargement ignoré',asset,error)}
  }));
  try{
    const req=new Request(SUPABASE_SDK,{mode:'no-cors'});
    const res=await fetch(req);
    if(res.ok||res.type==='opaque')await cache.put(req,res);
  }catch(error){console.warn('[SW V3] SDK Supabase non mis en cache',error)}
  self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('mkt-auto-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();
});

self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin){
    if((url.hostname==='cdn.jsdelivr.net'||url.hostname==='unpkg.com')&&url.pathname.includes('/@supabase/supabase-js')){
      event.respondWith((async()=>{
        const cache=await caches.open(CACHE_NAME);
        const hit=await cache.match(req);
        if(hit)return hit;
        try{const res=await fetch(req);if(res&&(res.ok||res.type==='opaque'))await cache.put(req,res.clone());return res}
        catch(error){return hit||Response.error()}
      })());
    }
    return;
  }
  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      try{
        const res=await fetch(req);
        if(res&&res.ok){const cache=await caches.open(CACHE_NAME);await cache.put(APP,res.clone())}
        return res;
      }catch(error){
        const cache=await caches.open(CACHE_NAME);
        return (await cache.match(req))||(await cache.match(APP))||Response.error();
      }
    })());
    return;
  }
  if(url.pathname.endsWith('.html')||url.pathname.endsWith('.js')||url.pathname.endsWith('.webmanifest')||/icon-\d+\.(svg|png)$/.test(url.pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      const hit=await cache.match(req);
      const network=fetch(req).then(async res=>{
        if(res&&(res.ok||res.type==='opaque'))await cache.put(req,res.clone());
        return res;
      }).catch(()=>null);
      if(hit){event.waitUntil(network);return hit}
      const res=await network;
      return res||Response.error();
    })());
  }
});

/* Notifications push facultatives : aucun abonnement n'est créé automatiquement. */
self.addEventListener('push',event=>{
  let payload={};
  try{payload=event.data?event.data.json():{}}catch(error){payload={body:event.data?event.data.text():''}}
  const title=payload.title||'Marketing Automatique';
  const options={body:payload.body||'Nouvelle information disponible.',icon:'./icon-192.png',badge:'./icon-192.png',data:{url:payload.url||'./index.html'},tag:payload.tag||'mkt-auto'};
  event.waitUntil(self.registration.showNotification(title,options));
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=(event.notification.data&&event.notification.data.url)||'./index.html';
  event.waitUntil((async()=>{
    const list=await clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of list){if('focus' in c){await c.focus();if('navigate' in c&&target)c.navigate(target);return}}
    if(clients.openWindow)await clients.openWindow(target);
  })());
});
