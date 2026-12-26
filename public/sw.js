// Service worker do C.R.I.S. caseiro (patch88 frente C).
// Update sem loop: install assume na hora (skipWaiting), activate apaga os
// caches de versões antigas e assume as abas (clients.claim) — mas NUNCA
// força reload da página; a versão nova entra no próximo carregamento/
// navegação. Bump da versão abaixo a cada deploy que mexer neste arquivo
// ou nos assets mutáveis, p/ purgar o cache velho de uma vez.
const C = 'cris-v22';
// assets que mudam no lugar (sem hash no nome): rede primeiro, cache só
// como reserva offline. Cache-first aqui prendia a mesa na versão velha.
const MUTAVEL = /\/assets\/(index-[^/]+|[^/]*bundle76|mesa-paineis76|mesa76\.css)|\/(sw\.js|manifest\.webmanifest)$/;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // pré-cacheia a casca p/ abrir offline; falha aqui não barra o install
    try {
      const c = await caches.open(C);
      await c.add('/');
    } catch { /* sem rede no install: a casca entra na 1ª navegação */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch { /* opcional */ }
    }
    await clients.claim();
  })());
});

// página pode pedir a troca imediata (ex.: aviso "nova versão") sem loop:
// só age sob mensagem explícita, nunca por conta própria
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function guardar(req, res) {
  if (!res || !res.ok || res.status === 206 || res.type === 'opaque') return;
  const copia = res.clone(); // antes de qualquer await: o corpo já vai p/ página
  try {
    const c = await caches.open(C);
    await c.put(req, copia);
  } catch { /* quota/modo privado: segue sem cache */ }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/__cris/') || u.pathname.startsWith('/v0/')) return;
  if (req.headers.has('range')) return; // mídia com range: direto p/ rede

  // navegação: rede primeiro; sem rede, abre a casca cacheada
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const pre = e.preloadResponse ? await e.preloadResponse : null;
        const r = pre || await fetch(req);
        if (r && r.ok) e.waitUntil(guardar('/', r));
        return r;
      } catch {
        const casca = await caches.match('/');
        return casca || new Response('Sem conexão.', { status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  if (!/\.(js|css|png|jpg|jpeg|webp|svg|woff2?|ico|mp3|ogg)$/.test(u.pathname)) return;

  // mutável (mesa/index/sw): rede primeiro, reserva offline do cache
  if (MUTAVEL.test(u.pathname)) {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        e.waitUntil(guardar(req, r));
        return r;
      } catch {
        const hit = await caches.match(req);
        return hit || new Response('', { status: 504 });
      }
    })());
    return;
  }

  // resto (chunks com hash, imagens, fontes): cache primeiro + revalida
  // em segundo plano (stale-while-revalidate)
  e.respondWith((async () => {
    const hit = await caches.match(req);
    const net = (async () => { const r = await fetch(req); await guardar(req, r); return r; })().catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || new Response('', { status: 504 });
  })());
});
