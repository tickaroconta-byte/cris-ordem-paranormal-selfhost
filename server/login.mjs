/**
 * Página de login do self-host (/__cris/login) + OAuth opcional do Google.
 */
import { config } from './config.mjs';
import { sendText, readJson, sendJson, baseUrl, setCookie, parseCookies } from './http-util.mjs';
import { createSession, upsertAccount, findAccountByEmail, getAccount } from './store.mjs';
import { createIdToken, createRefreshToken } from './tokens.mjs';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function page({ title, body, script = '' }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d0b09">
<title>${esc(title)}</title>
<link rel="icon" href="/assets/cris-icon-CsAI_VB6.png">
<link rel="stylesheet" href="/fonts/google.css">
<link rel="preload" as="script" href="/__cris/shim.js?v=104">
<link rel="preload" as="script" href="/__cris/fs-client.js?v=94">
<link rel="modulepreload" href="/assets/index-FKYNTR2V.js?v=tour94">
<link rel="preload" as="style" href="/assets/index-JsIibfMf.css">
<style>
  :root { color-scheme: dark;
    --d-bg:#0d0b09; --d-sup:#15120f; --d-sup2:#1b1813; --d-inset:#0a0908;
    --d-linha:#2e2a23; --d-linha2:#453d31; --d-linha-forte:#6b5f4c;
    --d-txt:#ece5d8; --d-mut:#a99d88; --d-faint:#9c8f7a;
    --d-acento:#b08a4f; --d-perigo:#a63d34; --d-perigo-txt:#cf7a6e;
    --d-ok:#6d7f57; --d-ok-txt:#8a9c6e; --d-invertido:#171310;
    --d-sangue:#b3232f; --d-morte:#9aa0a8; --d-energia:#7a5aa6;
    --d-conhecimento:#c9a227; --d-medo:#4f8f86;
    --d-raio:3px; --d-raio-card:4px;
    --d-serif:Georgia,'Times New Roman',serif;
    --d-rotulo:'Barlow',Roboto,system-ui,sans-serif;
    --d-sans:'Inter',Roboto,system-ui,-apple-system,'Segoe UI',sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: flex; align-items: flex-start; justify-content: center;
    padding: clamp(16px, 5dvh, 56px) 16px calc(32px + env(safe-area-inset-bottom));
    background: var(--d-bg); color: var(--d-txt); font-family: var(--d-sans); }
  .card { position: relative; width: min(460px, 92vw); background: var(--d-sup); border: 1px solid var(--d-linha);
    border-radius: var(--d-raio-card); padding: 28px; overflow: hidden; box-shadow: 0 24px 64px rgba(0,0,0,.55); }
  /* sigilo existente como marca d'água sutil atrás do card (Ritual Contido) */
  .card::before { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none;
    background: url(/icon-512.png) center 38% / 340px no-repeat;
    filter: grayscale(1) sepia(.45); opacity: .055; }
  .card > * { position: relative; z-index: 1; }
  .filete-elementos { height: 3px; margin: -28px -28px 22px;
    background: linear-gradient(90deg, var(--d-sangue) 0 20%, var(--d-morte) 20% 40%, var(--d-energia) 40% 60%, var(--d-conhecimento) 60% 80%, var(--d-medo) 80% 100%); }
  .logo { display: block; width: 74px; height: 74px; object-fit: contain; margin: 0 auto 8px; filter: grayscale(1) brightness(1.65) sepia(.32); }
  h1 { text-align: center; font-family: var(--d-serif); font-size: 1.35rem; margin: 0 0 6px; color: var(--d-txt);
    letter-spacing: .06em; text-transform: uppercase; }
  p.sub { text-align: center; margin: 0 0 14px; font-size: .85rem; line-height: 1.55; color: var(--d-mut); }
  .carimbo { width: fit-content; margin: 0 auto 18px; font-family: var(--d-rotulo); font-size: .68rem; font-weight: 700;
    letter-spacing: .2em; text-transform: uppercase; color: var(--d-mut); text-align: center;
    border: 1px solid var(--d-linha2); outline: 1px solid var(--d-linha); outline-offset: 2px;
    border-radius: var(--d-raio); padding: 5px 10px; }
  label { display: block; font-family: var(--d-rotulo); font-size: .75rem; font-weight: 600; text-transform: uppercase;
    letter-spacing: .12em; color: var(--d-mut); margin: 14px 0 6px; }
  .sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
    clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  input { width: 100%; min-height: 48px; padding: 10px 12px; border-radius: var(--d-raio);
    border: 1px solid var(--d-linha-forte); background: var(--d-inset); color: var(--d-txt);
    font-family: inherit; font-size: 1rem; }
  input::placeholder { color: var(--d-faint); opacity: 1; }
  input:focus { outline: 2px solid var(--d-acento); outline-offset: 1px; }
  button { cursor: pointer; border: 0; border-radius: var(--d-raio); min-height: 48px; padding: 11px 14px;
    font-family: var(--d-rotulo); font-size: .95rem; font-weight: 600; }
  button:focus-visible, .account:focus-visible { outline: 2px solid var(--d-acento); outline-offset: 2px; }
  .primary { width: 100%; margin-top: 18px; background: var(--d-txt); color: var(--d-invertido);
    text-transform: uppercase; letter-spacing: .06em; }
  .primary:hover { background: #d9cfba; }
  .ghost { width: 100%; margin-top: 10px; background: transparent; border: 1px solid var(--d-linha-forte); color: var(--d-txt); }
  .ghost:hover { background: var(--d-sup2); }
  .senha-row { display: flex; gap: 8px; align-items: stretch; }
  .senha-row input { flex: 1 1 auto; min-width: 0; width: auto; }
  .toggle-senha { width: auto; margin: 0; flex: 0 0 auto; white-space: nowrap; padding: 11px 16px; }
  .accounts { display: flex; flex-direction: column; gap: 8px; margin-bottom: 6px; max-height: 260px; overflow-y: auto; padding-right: 2px; }
  .account { display: flex; align-items: center; gap: 10px; min-height: 56px; background: var(--d-sup2);
    border: 1px solid var(--d-linha); border-radius: var(--d-raio); padding: 9px 12px; text-align: left;
    color: inherit; width: 100%; font-family: var(--d-sans); }
  .account:hover { border-color: var(--d-acento); }
  .avatar { width: 38px; height: 38px; border-radius: 50%; background: var(--d-sup2); border: 1px solid var(--d-linha2);
    display: grid; place-items: center; font-weight: 700; object-fit: contain; flex: 0 0 auto; }
  .account[aria-pressed="true"] { border-color: var(--d-acento); background: var(--d-sup2); box-shadow: 0 0 0 1px var(--d-acento); }
  .account small { display: block; color: var(--d-mut); font-weight: 400; }
  .account-count { margin: 6px 0 0; font-size: .75rem; color: var(--d-faint); }
  #acc-search { margin-bottom: 10px; }
  .divider { margin: 18px 0 4px; font-family: var(--d-rotulo); font-size: .72rem; font-weight: 600;
    text-transform: uppercase; letter-spacing: .12em; color: var(--d-faint); }
  .error { margin-top: 12px; border: 1px solid var(--d-perigo); background: rgba(166,61,52,.14);
    border-radius: var(--d-raio); padding: 10px 12px; color: var(--d-perigo-txt); font-size: .85rem; min-height: 1.1em; }
  .error:empty { display: none; }
  .ok { margin-top: 12px; text-align: center; color: var(--d-ok-txt); font-size: .9rem; }
</style>
</head>
<body>
<div class="card"><div class="filete-elementos" aria-hidden="true"></div>${body}</div>
<script>window.CRIS_API_KEY = ${JSON.stringify(config.apiKey)};</script>
<script src="/__cris/login-client.js"></script>
<script>${script}</script>
</body>
</html>`;
}

export function renderLoginPage(req, res, url) {
  const google = !!config.googleClientId;
  const body = `
  <img class="logo" src="/icon-192.png" alt="">
  <h1>C.R.I.S.</h1>
  <p class="sub">Central de Registro e Investigação Sobrenatural<br>Entre com sua conta de agente da Ordem.</p>
  <div class="carimbo" aria-hidden="true">Acesso restrito — Ordo Realitas</div>
  <div id="accounts-box" style="display:none">
    <div class="divider" style="margin-top:0">Contas neste servidor</div>
    <label class="sr-only" for="acc-search">Buscar conta pelo nome do agente</label>
    <input id="acc-search" type="search" placeholder="Buscar conta pelo nome do agente" autocomplete="off">
    <div class="accounts" id="accounts"></div>
    <div class="account-count" id="acc-count"></div>
  </div>
  ${google ? `<button class="ghost" id="google">Entrar com Google</button><div class="divider">ou</div>` : ''}
  <form id="form">
    <label for="email">E-mail</label>
    <input id="email" type="email" autocomplete="email" placeholder="agente@ordem.com">
    <label for="name">Nome do agente</label>
    <input id="name" type="text" maxlength="60" placeholder="Opcional">
    <label for="password">Senha da conta</label>
    <div class="senha-row">
      <input id="password" type="password" autocomplete="current-password" placeholder="Sua senha">
      <button type="button" id="toggle-password" class="ghost toggle-senha" aria-pressed="false">Mostrar</button>
    </div>
    <p class="account-count">Primeira vez nesta conta? A senha digitada vira a senha dela. Depois, só entra com ela.</p>
    <button class="primary" type="submit">Entrar / Criar conta</button>
  </form>
  <div class="error" id="error" role="status" aria-live="polite"></div>`;

  const script = `
  var errorEl = document.getElementById('error');
  function showError(msg) { errorEl.className = 'error'; errorEl.textContent = msg ? ('⚠ ' + msg) : ''; }

  function done(data) {
    return CrisLogin.writeSession(data.user, data.tokens).then(function () {
      errorEl.className = 'ok';
      errorEl.textContent = 'Entrando...';
      CrisLogin.finish();
    }).catch(function (e) {
      errorEl.className = 'error';
      errorEl.textContent = 'Sessão não gravou neste navegador: ' + (e && e.message ? e.message : e);
    });
  }

  var box = document.getElementById('accounts-box');
  var list = document.getElementById('accounts');
  var countEl = document.getElementById('acc-count');
  var searchEl = document.getElementById('acc-search');
  var debounceTimer = null;
  var selectedAccountId = '';

  function renderAccounts(data, q) {
    if (!data.accounts || !data.accounts.length) {
      if (!q) { box.style.display = 'none'; return; }
      list.innerHTML = '';
      countEl.textContent = 'Nenhuma conta encontrada.';
      return;
    }
    box.style.display = '';
    var html = '';
    data.accounts.forEach(function (a) {
      var initial = (a.displayName || '?').trim().charAt(0).toUpperCase();
      var foto = a.photoURL ? '<img class="avatar" src="' + escapeHtml(a.photoURL) + '" alt="">' : '<span class="avatar">' + initial + '</span>';
      html += '<button type="button" class="account" aria-pressed="false" data-id="' + escapeHtml(a.id || '') + '" data-name="' + escapeHtml(a.displayName || '') + '" data-has-password="' + (a.hasPassword ? '1' : '') + '">' +
        foto +
        '<span><b>' + escapeHtml(a.displayName || 'Agente') + '</b><small>' + escapeHtml(a.patente || '') + '</small></span></button>';
    });
    list.innerHTML = html;
    var shown = data.accounts.length;
    var total = data.total != null ? data.total : shown;
    countEl.textContent = total > shown
      ? 'Mostrando ' + shown + ' de ' + total + ' — refine a busca para ver outras'
      : (total > 1 ? total + ' contas' : '');
    list.querySelectorAll('.account').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedAccountId = btn.getAttribute('data-id') || '';
        list.querySelectorAll('.account').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        document.getElementById('email').value = '';
        document.getElementById('email').placeholder = 'Conta selecionada: ' + (btn.getAttribute('data-name') || '');
        document.getElementById('name').value = btn.getAttribute('data-name') || '';
        var pw = document.getElementById('password');
        pw.focus();
        errorEl.className = 'ok';
        errorEl.textContent = btn.getAttribute('data-has-password')
          ? 'Digite a senha desta conta e toque em Entrar.'
          : 'Conta sem senha ainda: digite uma senha para criar a dela e toque em Entrar.';
      });
    });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function loadAccounts(q) {
    fetch('/api/auth/accounts' + (q ? '?q=' + encodeURIComponent(q) : ''))
      .then(function (r) { return r.json(); })
      .then(function (data) { renderAccounts(data, q); })
      .catch(function () {});
  }

  loadAccounts('');

  searchEl.addEventListener('input', function () {
    clearTimeout(debounceTimer);
    var q = searchEl.value.trim();
    debounceTimer = setTimeout(function () { loadAccounts(q); }, 250);
  });

  var googleBtn = document.getElementById('google');
  if (googleBtn) googleBtn.addEventListener('click', function () {
    location.href = '/api/auth/google/start?return=' + encodeURIComponent(new URLSearchParams(location.search).get('return') || '/');
  });

  var togglePw = document.getElementById('toggle-password');
  if (togglePw) togglePw.addEventListener('click', function () {
    var pw = document.getElementById('password');
    pw.type = pw.type === 'password' ? 'text' : 'password';
    togglePw.textContent = pw.type === 'password' ? 'Mostrar' : 'Ocultar';
    togglePw.setAttribute('aria-pressed', pw.type === 'text' ? 'true' : 'false');
    pw.focus();
  });

  document.getElementById('email').addEventListener('input', function () { if (this.value.trim()) selectedAccountId = ''; });
  document.getElementById('form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    errorEl.className = 'ok';
    errorEl.textContent = 'Entrando...';
    var email = document.getElementById('email').value.trim();
    var name = document.getElementById('name').value.trim();
    var password = document.getElementById('password').value;
    if (!email && !selectedAccountId) { showError('Digite seu e-mail ou toque numa conta acima.'); return; }
    var payload = email ? { email: email, displayName: name, password: password } : { accountId: selectedAccountId, password: password };
    CrisLogin.login(payload).then(done).catch(function (e) {
      var msgs = { 'registration-closed': 'Cadastro fechado neste servidor.', 'wrong-password': 'Senha errada para esta conta.', 'password-required': 'Esta conta tem senha: digite a senha dela.', 'password-too-short': 'Senha muito curta: mínimo 4 caracteres.' };
      showError(msgs[e.message] || ('Não foi possível entrar: ' + e.message));
    });
  });`;

  sendText(res, 200, page({ title: 'Entrar — C.R.I.S.', body, script }), 'text/html; charset=utf-8');
}

/* ------------------------------- OAuth Google ------------------------------- */

export function oauthStart(req, res, url) {
  if (!config.googleClientId) return sendText(res, 404, 'Google OAuth não configurado');
  const rawReturn = url.searchParams.get('return') || '/';
  const returnTo = (rawReturn.startsWith('/') && !rawReturn.startsWith('//') && !rawReturn.includes('\\')) ? rawReturn : '/';
  const redirectUri = `${baseUrl(req)}/api/auth/google/callback`;
  const state = Buffer.from(JSON.stringify({ returnTo, t: Date.now() })).toString('base64url');
  const p = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.writeHead(302, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}` });
  res.end();
}

export async function oauthCallback(req, res, url) {
  if (!config.googleClientId || !config.googleClientSecret) return sendText(res, 404, 'Google OAuth não configurado');
  const code = url.searchParams.get('code');
  if (!code) return sendText(res, 400, 'código ausente');
  const redirectUri = `${baseUrl(req)}/api/auth/google/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return sendText(res, 502, 'falha ao obter token do Google: ' + await tokenRes.text());
  const tokenJson = await tokenRes.json();

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  if (!userRes.ok) return sendText(res, 502, 'falha ao obter dados do usuário');
  const gu = await userRes.json();

  let account = findAccountByEmail(gu.email);
  if (!account) {
    account = upsertAccount({ uid: gu.sub, email: gu.email, displayName: gu.name || gu.email, photoURL: gu.picture, provider: 'google' });
  } else {
    account = upsertAccount({ uid: account.uid, email: gu.email, displayName: gu.name || account.displayName, photoURL: gu.picture, provider: 'google' });
  }

  const session = createSession(account.uid);
  setCookie(res, config.cookieName, session, { req });

  const tokens = {
    idToken: createIdToken(account),
    refreshToken: createRefreshToken(account.uid),
    expiresIn: config.tokenTtlSeconds,
    expirationTime: Date.now() + config.tokenTtlSeconds * 1000,
  };

  // garante users/<uid>
  try {
    const { getDoc, setDoc } = await import('./store.mjs');
    if (!getDoc(`users/${account.uid}`)) {
      setDoc(`users/${account.uid}`, {
        uid: account.uid, name: account.displayName, email: account.email, pictureURL: account.photoURL || '',
        pictureFullPath: '', tier: 0, campaignsId: [], notifications: [], createdAt: Date.now(),
      });
    }
  } catch { /* ignora */ }

  const body = `
  <h1>Entrando com Google...</h1>
  <p class="sub">${esc(account.email)}</p>`;
  const script = `
  var data = ${JSON.stringify({ user: { uid: account.uid, email: account.email, displayName: account.displayName, photoURL: account.photoURL, provider: account.provider, createdAt: account.createdAt }, tokens }).replace(/</g, '\\u003c')};
  CrisLogin.writeSession(data.user, data.tokens).then(function () {
    CrisLogin.finish();
  });`;
  sendText(res, 200, page({ title: 'Entrar — C.R.I.S.', body, script }), 'text/html; charset=utf-8');
}
