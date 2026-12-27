// Service worker do C.R.I.S. caseiro (patch88 frente C; v106: offline de verdade).
// Update sem loop: install assume na hora (skipWaiting), activate apaga os
// caches de versões antigas e assume as abas (clients.claim) — mas NUNCA
// força reload da página; a versão nova entra no próximo carregamento/
// navegação. Bump da versão abaixo a cada deploy que mexer neste arquivo
// ou nos assets mutáveis, p/ purgar o cache velho de uma vez.
//
// v106 — dois caches:
//   C       casca + mutáveis (index, /__cris/*.js, bundle76/mesa): versionado,
//           apagado a cada bump. Network-first, cache só como reserva offline.
//   C_ASSET chunks com hash no nome, imagens e fontes: PERSISTENTE entre bumps
//           (nome com hash = conteúdo imutável; o resto revalida via SWR).
//           No activate, os chunks com hash do cache antigo são migrados p/ cá
//           antes da purga, então deploy não força rebaixar tudo de novo.
//
// Offline: o túnel do Codespace reescreve Cache-Control p/ no-store, o que
// anula o cache HTTP — mas NÃO o Cache Storage (quem grava aqui é o SW,
// explicitamente). Por isso /__cris/*.js entra no pré-cache e no fetch:
// sem shim/mesa/dados/fs a casca cacheada abria sem funcionar.
const C = 'cris-v27';
const C_ASSET = 'cris-assets-v1';
// assets que mudam no lugar (sem hash no nome): rede primeiro, cache só
// como reserva offline. Cache-first aqui prendia a mesa na versão velha.
const MUTAVEL = /\/assets\/(index-[^/]+|[^/]*bundle76|mesa-paineis76|mesa76\.css)|\/(sw\.js|manifest\.webmanifest)$/;
// chunk do Vite com hash: seguro preservar entre versões (conteúdo imutável).
// MUTAVEL tem prioridade: index-<hash>, *bundle76 e mesa-paineis76 mudam no
// lugar apesar do nome, e NUNCA são migrados nem servidos do cache persistente.
const COM_HASH = /^\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css)$/;
// pré-cache do install: casca + scripts /__cris versionados (?v=106; o
// fallback do fetch usa ignoreSearch, então casa mesmo se o index ainda
// pedir ?v=105/fs ?v=94 durante a transição de versão).
const PRE_CACHE = [
  '/',
  '/__cris/shim.js?v=106',
  '/__cris/mesa-foundry.js?v=106',
  '/__cris/dados3d.js?v=106',
  '/__cris/fs-client.js?v=106',
  '/fonts/google.css',
  '/manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // pré-cacheia a casca + /__cris p/ abrir offline; falha num item não
    // barra o install nem os outros (sem rede: entra na 1ª navegação/fetch)
    try {
      const c = await caches.open(C);
      await Promise.allSettled(PRE_CACHE.map((url) => c.add(url)));
    } catch { /* sem rede no install: a casca entra na 1ª navegação */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // migra chunks com hash + fontes dos caches antigos p/ o persistente
    // ANTES de purgar: são imutáveis, rebaixar a cada bump era desperdício.
    // Mutáveis/casca/__cris não migram (podem estar velhos). Falha por item
    // (quota etc.) só perde aquele item; ele volta no próximo fetch.
    try {
      const destino = await caches.open(C_ASSET);
      for (const nome of await caches.keys()) {
        if (nome === C || nome === C_ASSET) continue;
        const antigo = await caches.open(nome);
        for (const req of await antigo.keys()) {
          const u = new URL(req.url);
          const migra = (COM_HASH.test(u.pathname) && !MUTAVEL.test(u.pathname)) ||
            /^\/fonts\/.*\.woff2$/.test(u.pathname);
          if (!migra) continue;
          try {
            if (await destino.match(req)) continue; // já tem: não sobrescreve
            const res = await antigo.match(req);
            if (res) await destino.put(req, res);
          } catch { /* quota: segue sem migrar este */ }
        }
      }
    } catch { /* migração é otimização: nunca barra o activate */ }
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k !== C && k !== C_ASSET).map((k) => caches.delete(k)));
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

async function guardar(req, res, cacheNome) {
  if (!res || !res.ok || res.status === 206 || res.type === 'opaque') return;
  const copia = res.clone(); // antes de qualquer await: o corpo já vai p/ página
  try {
    const c = await caches.open(cacheNome || C);
    await c.put(req, copia);
  } catch { /* quota/modo privado: segue sem cache */ }
}

// rede primeiro, reserva offline do cache (ignoreSearch p/ casar ?v=105/106)
async function redePrimeiro(e, req) {
  try {
    const r = await fetch(req);
    e.waitUntil(guardar(req, r, C));
    return r;
  } catch {
    const hit = await caches.match(req, { ignoreSearch: true });
    return hit || new Response('', { status: 504 });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  // API e storage: nunca cachear. /__cris/ NÃO é mais ignorado (v106):
  // os .js de lá são parte da casca e precisam existir offline.
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/v0/')) return;
  if (req.headers.has('range')) return; // mídia com range: direto p/ rede

  // navegação: rede primeiro; sem rede, abre a casca cacheada
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const pre = e.preloadResponse ? await e.preloadResponse : null;
        const r = pre || await fetch(req);
        if (r && r.ok) e.waitUntil(guardar('/', r, C));
        return r;
      } catch {
        const casca = await caches.match('/');
        return casca || new Response('Sem conexão.', { status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  // scripts da casca em /__cris (shim, mesa-foundry, dados3d, fs-client,
  // login-client): mutáveis versionados por ?v= — rede primeiro p/ deploy
  // entrar na hora, cache como reserva offline. Outros caminhos de
  // /__cris/ (ex.: /__cris/patente) seguem direto p/ rede.
  if (u.pathname.startsWith('/__cris/')) {
    if (/\.(js|css|html)$/.test(u.pathname)) e.respondWith(redePrimeiro(e, req));
    return;
  }

  if (!/\.(js|css|png|jpg|jpeg|webp|svg|woff2?|ico|mp3|ogg)$/.test(u.pathname)) return;

  // mutável (mesa/index/sw): rede primeiro, reserva offline do cache
  if (MUTAVEL.test(u.pathname)) {
    e.respondWith(redePrimeiro(e, req));
    return;
  }

  // resto (chunks com hash, imagens, fontes): cache primeiro + revalida
  // em segundo plano (stale-while-revalidate), no cache persistente que
  // sobrevive aos bumps de versão da casca
  e.respondWith((async () => {
    const hit = await caches.match(req);
    const net = (async () => { const r = await fetch(req); await guardar(req, r, C_ASSET); return r; })().catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || new Response('', { status: 504 });
  })());
});
