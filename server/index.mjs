#!/usr/bin/env node
/**
 * C.R.I.S. — servidor self-host
 * ------------------------------------------------------------------
 * Serve a cópia estática do site e substitui o backend do Firebase
 * (Auth + Firestore + Storage) por endpoints locais.
 *
 * Uso: node server/index.mjs   (ou npm start)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';
import { load, saveNow } from './store.mjs';
import { serveStatic } from './static.mjs';
import { handleApi } from './api.mjs';
import { handleFirebaseRest } from './firebase-rest.mjs';
import { handleFirestoreRest } from './firestore-rest.mjs';
import { handleStorage } from './storage.mjs';
import { renderLoginPage, oauthStart, oauthCallback } from './login.mjs';
import { renderAdminPage } from './admin-page.mjs';
import { handleLivrosFiles } from './livros-files.mjs';
import { adminState } from './admin-store.mjs';
import { sendJson } from './http-util.mjs';

load();

/* -------- backup automático diário dos dados -------- */
function autoBackup() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const destRoot = path.join(path.dirname(config.dataDir), '..', 'backups');
    const dest = path.join(destRoot, 'auto-' + day);
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
      fs.cpSync(config.dataDir, dest, { recursive: true });
      console.log('[backup] automático criado:', dest);
    }
    const autos = fs.readdirSync(destRoot).filter(n => n.startsWith('auto-')).sort();
    while (autos.length > 14) {
      fs.rmSync(path.join(destRoot, autos.shift()), { recursive: true, force: true });
    }
  } catch (e) { console.error('[backup] falhou', e.message); }
}
autoBackup();
setInterval(autoBackup, 6 * 60 * 60 * 1000).unref();


/* -------- senha do grupo (acesso publico via Funnel) -------- */
const GATE_PASSWORD = process.env.GATE_PASSWORD || '';
function gatePassword(){ return adminState().gatePassword || process.env.GATE_PASSWORD || ''; }
function gateToken(){ return crypto.createHash('sha256').update('cris-gate:' + gatePassword()).digest('hex'); }
function gateOk(req) {
  if (!gatePassword()) return true;
  if (req.headers['tailscale-user-login']) return true; // ja autenticado no tailnet
  const host = String(req.headers.host || '');
  const forwarded = req.headers['x-forwarded-for'];
  if (!forwarded && !host.endsWith('.ts.net')) return true; // localhost / LAN direta
  const cookies = String(req.headers.cookie || '');
  return cookies.split(';').some(c => c.trim() === 'cris_gate=' + gateToken());
}
function gatePage(res, erro) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0d0b09"><title>C.R.I.S. — senha do grupo</title><style>:root{color-scheme:dark}*{box-sizing:border-box}body{background:#0d0b09;color:#ece5d8;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;display:grid;place-items:center;min-height:100vh;min-height:100dvh;margin:0;padding:16px}form{background:#15120f;border:1px solid #2e2a23;padding:0 28px 28px;border-radius:4px;width:min(340px,92vw);text-align:center;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.55)}.filete{height:3px;margin:0 -28px 24px;background:linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%)}h1{font-family:Georgia,'Times New Roman',serif;letter-spacing:.08em;text-transform:uppercase;margin:0 0 6px}p{color:#a99d88;margin:0 0 8px}.carimbo{display:inline-block;margin:4px 0 14px;font-size:10.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#a99d88;border:1px solid #453d31;outline:1px solid #2e2a23;outline-offset:2px;border-radius:3px;padding:5px 10px}input,button{width:100%;min-height:48px;padding:12px;border-radius:3px;margin-top:12px;font-size:16px;font-family:inherit}input{background:#0a0908;color:#ece5d8;border:1px solid #6b5f4c}input:focus{outline:2px solid #b08a4f;outline-offset:1px}button{background:#ece5d8;color:#171310;border:0;font-weight:700;text-transform:uppercase;letter-spacing:.06em;cursor:pointer}button:hover{background:#d9cfba}button:focus-visible{outline:2px solid #b08a4f;outline-offset:2px}.mostrar{background:transparent;border:1px solid #6b5f4c;color:#ece5d8;text-transform:none;letter-spacing:0;font-weight:600}.mostrar:hover{background:#1b1813}.erro{color:#cf7a6e}</style></head><body><form method="POST" action="/__cris/gate"><div class="filete" aria-hidden="true"></div><h1>C.R.I.S.</h1><p>Digite a senha do grupo</p><span class="carimbo" aria-hidden="true">Acesso restrito — Ordo Realitas</span>${erro ? '<p class="erro" role="alert">Senha errada</p>' : ''}<input type="password" name="senha" id="senha" autocomplete="current-password" aria-label="Senha do grupo" autofocus><button type="button" class="mostrar" onclick="var i=document.getElementById('senha');i.type=i.type==='password'?'text':'password';this.textContent=i.type==='password'?'Mostrar senha':'Ocultar senha'">Mostrar senha</button><button>Entrar</button></form></body></html>`);
}
async function handleGate(req, res, url) {
  if (url.pathname === '/__cris/gate' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 4096) break; }
    const senha = new URLSearchParams(body).get('senha') || '';
    const ok = gatePassword() && crypto.timingSafeEqual(Buffer.from(crypto.createHash('sha256').update(senha).digest('hex')), Buffer.from(crypto.createHash('sha256').update(gatePassword()).digest('hex')));
    if (ok) {
      res.writeHead(302, { 'Set-Cookie': `cris_gate=${gateToken()}; Path=/; Max-Age=${60*60*24*180}; HttpOnly; SameSite=Lax; Secure`, Location: '/' });
      res.end();
    } else gatePage(res, true);
    return true;
  }
  if (!gateOk(req)) { gatePage(res, false); return true; }
  return false;
}


const server = http.createServer(async (req, res) => {
  const started = Date.now();
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400); res.end('bad request'); return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');

  try {
    if (await handleGate(req, res, url)) return;
    /* ------------------------------ login UI ------------------------------ */
    if (url.pathname === '/__cris/admin') { renderAdminPage(req, res); return; }
    /* arquivos dos livros (PDF/ZIP só logado, fora de public/) */
    if (url.pathname.startsWith('/__cris/livros/')) {
      if (handleLivrosFiles(req, res, url)) return;
      sendJson(res, 404, { error: 'not-found' }); return;
    }
    if (url.pathname.startsWith('/campanha-publica/')) {
      const { getDoc } = await import('./store.mjs');
      const id = decodeURIComponent(url.pathname.split('/')[2] || '');
      const mesa = getDoc('mesaExtras/' + id);
      const camp = getDoc('campaigns/' + id);
      const escHtml = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
      if (!mesa?.data?.publica) { res.writeHead(404, {'Content-Type':'text/html; charset=utf-8'}); res.end('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0d0b09"><title>Campanha não pública — C.R.I.S.</title><style>:root{color-scheme:dark}*{box-sizing:border-box}body{background:#0d0b09;color:#ece5d8;font-family:system-ui,-apple-system,\'Segoe UI\',sans-serif;display:grid;place-items:center;min-height:100vh;min-height:100dvh;margin:0;text-align:center;padding:24px}main{background:#15120f;border:1px solid #2e2a23;border-radius:4px;padding:0 32px 30px;width:min(420px,92vw);overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.55)}.filete{height:3px;margin:0 -32px 26px;background:linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%)}h1{font-family:Georgia,\'Times New Roman\',serif;letter-spacing:.06em;text-transform:uppercase;margin:0 0 8px}p{color:#a99d88;line-height:1.6}.carimbo{display:inline-block;margin:6px 0 16px;font-size:10.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#a99d88;border:1px solid #453d31;outline:1px solid #2e2a23;outline-offset:2px;border-radius:3px;padding:5px 10px}a{color:#c9a227;display:inline-flex;align-items:center;min-height:44px;padding:0 6px}a:focus-visible{outline:2px solid #b08a4f;outline-offset:2px;border-radius:3px}</style></head><body><main><div class="filete" aria-hidden="true"></div><h1>Arquivo selado</h1><p>Esta campanha não está pública.</p><span class="carimbo" aria-hidden="true">Ordo Realitas</span><p><a href="/">Voltar ao C.R.I.S.</a></p></main></body></html>'); return; }
      const d = mesa.data;
      const nome = camp?.data?.name || 'Campanha';
      const desc = String(camp?.data?.description || camp?.data?.descricao || 'Registro público da campanha no C.R.I.S. — Ordem Paranormal.').slice(0, 200);
      const capa = camp?.data?.imgURL || camp?.data?.imageURL || camp?.data?.coverURL || '';
      const fmtData = v => { const dt = new Date(v); return isNaN(dt) ? escHtml(v) : dt.toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' }); };
      const quests = d.quests || [];
      const feitas = quests.filter(q => q.feita).length;
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      res.end('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0d0b09"><title>' +
        escHtml(nome) + ' — C.R.I.S.</title><meta name="description" content="' + escHtml(desc) + '">' +
        '<meta property="og:title" content="' + escHtml(nome) + ' — C.R.I.S."><meta property="og:description" content="' + escHtml(desc) + '">' +
        (capa ? '<meta property="og:image" content="' + escHtml(capa) + '">' : '') +
        '<style>:root{color-scheme:dark}*{box-sizing:border-box}body{font-family:Inter,system-ui,sans-serif;background:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),radial-gradient(55% 40% at 108% 112%,rgba(179,35,47,.05),transparent 65%),#0d0b09;color:#ece5d8;padding:0 20px 48px;max-width:820px;margin:auto}.filete{height:3px;margin:0 -20px 28px;background:linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%)}h1{font-family:Georgia,serif;letter-spacing:.06em;text-transform:uppercase;margin:.2em 0}.sub{color:#a99d88;letter-spacing:.14em;text-transform:uppercase;font-size:.72rem;font-weight:700}.card{background:#15120f;border:1px solid #2e2a23;border-left:2px solid #b08a4f;border-radius:4px;padding:18px;margin:14px 0;box-shadow:0 14px 34px rgba(0,0,0,.45)}img.capa{width:100%;max-height:340px;object-fit:contain;border-radius:4px;border:1px solid #453d31}img{max-width:100%;border-radius:4px}.barra{height:8px;border-radius:2px;background:#26221c;overflow:hidden}.barra i{display:block;height:100%;background:#b08a4f}.feita{color:#8a9c6e}.cta{display:inline-flex;align-items:center;background:#ece5d8;color:#171310;text-decoration:none;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border-radius:3px;padding:.75rem 1.4rem;min-height:48px}</style></head><body>' +
        '<div class="filete"></div><p class="sub">C.R.I.S. · Ordem Paranormal · registro público</p><h1>' + escHtml(nome) + '</h1><p>' + escHtml(desc) + '</p>' +
        (capa ? '<img class="capa" src="' + escHtml(capa) + '" alt="">' : '') +
        (quests.length ? '<section class="card"><h2>Missões · ' + feitas + '/' + quests.length + '</h2><div class="barra"><i style="width:' + Math.round(feitas / quests.length * 100) + '%"></i></div>' + quests.map(q => '<p class="' + (q.feita ? 'feita' : '') + '">' + (q.feita ? '✓ ' : '○ ') + escHtml(q.titulo) + '</p>').join('') + '</section>' : '') +
        ((d.diario||[]).length ? '<section class="card"><h2>Diário</h2>' + d.diario.slice(-8).map(x => '<p>' + escHtml(x.texto) + '</p>').join('') + '</section>' : '') +
        ((d.artes||[]).length ? '<section class="card"><h2>Artes</h2>' + d.artes.map(a => '<figure><img src="' + escHtml(a.url) + '" alt=""><figcaption>' + escHtml(a.titulo || '') + '</figcaption></figure>').join('') + '</section>' : '') +
        ((d.sessoes||[]).length ? '<section class="card"><h2>Sessões</h2>' + d.sessoes.map(x => '<p>' + fmtData(x.quando) + '</p>').join('') + '</section>' : '') +
        '<p><a class="cta" href="/">Entrar no C.R.I.S.</a></p></body></html>');
      return;
    }
    if (url.pathname === '/__cris/login') { renderLoginPage(req, res, url); return; }
    if (url.pathname === '/api/auth/google/start') { oauthStart(req, res, url); return; }
    if (url.pathname === '/api/auth/google/callback') { await oauthCallback(req, res, url); return; }

    /* ------------------------------ API local ------------------------------ */
    if (url.pathname.startsWith('/api/')) {
      const handled = await handleApi(req, res, url);
      if (handled !== false) return;
      sendJson(res, 404, { error: 'not-found' });
      return;
    }

    /* -------------------------- Firebase compat --------------------------- */
    if (url.pathname.startsWith('/__fb/identity/') || url.pathname.startsWith('/__fb/securetoken/')) {
      const handled = await handleFirebaseRest(req, res, url);
      if (handled !== false) return;
      sendJson(res, 404, { error: { code: 404, message: 'not found' } });
      return;
    }
    if (url.pathname.startsWith('/__fb/googleapis/')) {
      // relyingparty v3 (usado apenas por fluxos legados)
      return sendJson(res, 200, {});
    }
    if (url.pathname.startsWith('/__fb/firestore/')) {
      return handleFirestoreRest(req, res, url);
    }

    /* ------------------------- Firebase Storage (REST) --------------------- */
    if (url.pathname.startsWith('/v0/b/')) {
      const handled = await handleStorage(req, res, url);
      if (handled !== false) return;
    }

    /* ------------------------------ estáticos ------------------------------ */
    if (serveStatic(req, res, url)) return;

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('404');
  } catch (err) {
    console.error('[erro]', req.method, url.pathname, err);
    if (!res.headersSent) sendJson(res, 500, { error: 'internal' });
    else res.end();
  } finally {
    if (process.env.ACCESS_LOG === '1') {
      console.log(`${req.method} ${url.pathname}${url.search} ${res.statusCode} ${Date.now() - started}ms`);
    }
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.on('connection', (socket) => socket.setNoDelay(true));

server.listen(config.port, config.host, () => {
  console.log(`\n  C.R.I.S. self-host rodando em http://localhost:${config.port}`);
  console.log(`  Dados: ${config.dataDir}`);
  console.log(`  Google OAuth: ${config.googleClientId ? 'ativo' : 'desativado (login local)'}\n`);
});

function shutdown() {
  try { saveNow(); } catch { /* ignora */ }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
