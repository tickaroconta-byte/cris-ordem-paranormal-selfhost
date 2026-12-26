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
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="/assets/cris-icon-CsAI_VB6.png">
<link rel="preload" as="script" href="/__cris/shim.js?v=101">
<link rel="preload" as="script" href="/__cris/fs-client.js?v=94">
<link rel="modulepreload" href="/assets/index-FKYNTR2V.js?v=tour94">
<link rel="preload" as="style" href="/assets/index-JsIibfMf.css">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    background: #0f0b16; color: #fff3ff; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .card { width: min(460px, 92vw); background: linear-gradient(180deg,#1d1330,#120c1e); border: 1px solid #4c2a86; border-radius: 18px; padding: 0 28px 28px; overflow:hidden; box-shadow: 0 30px 80px rgba(0,0,0,.65), 0 0 44px rgba(124,58,237,.22); }
  .filete { height:4px; margin:0 -28px 22px; background:linear-gradient(90deg,#c81e3a,#a347ff,#e8b93c,#2dd4bf,#8b93a7); }
  .logo { display:block; width:74px; height:74px; object-fit:contain; margin:0 auto 8px; filter:drop-shadow(0 8px 22px rgba(163,71,255,.55)); }
  h1 { text-align:center; font-family:Georgia,serif; letter-spacing:.06em; text-transform:uppercase; }
  p.sub { text-align:center; }
  h1 { font-size: 1.35rem; margin: 0 0 6px; color: #c69cff; letter-spacing: .02em; }
  p.sub { margin: 0 0 18px; font-size: .85rem; color: #b9a8d0; }
  label { display: block; font-size: .75rem; text-transform: uppercase; letter-spacing: .08em; color: #b59be0; margin: 14px 0 6px; }
  input { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #3a2b52; background: #0f0b16; color: #fff; font-size: .95rem; }
  input:focus { outline: 2px solid #a347ff; outline-offset: 1px; }
  button { cursor: pointer; border: 0; border-radius: 8px; padding: 11px 14px; font-size: .92rem; font-weight: 600; }
  .primary { width: 100%; margin-top: 18px; background: #a347ff; color: #fff; }
  .primary:hover { background: #b566ff; }
  .ghost { width: 100%; margin-top: 10px; background: #2a1f3a; color: #e8d9ff; }
  .ghost:hover { background: #38294d; }
  .accounts { display: flex; flex-direction: column; gap: 8px; margin-bottom: 6px; max-height: 260px; overflow-y: auto; padding-right: 2px; }
  .account { display: flex; align-items: center; gap: 10px; background: #21172e; border: 1px solid #3a2b52; border-radius: 10px;
    padding: 9px 12px; text-align: left; color: inherit; width: 100%; }
  .account:hover { border-color: #a347ff; }
  .avatar { width: 38px; height: 38px; border-radius: 50%; background: #2a1450; border:2px solid #a347ff; display: grid; place-items: center; font-weight: 700; object-fit: contain; flex:0 0 auto; }
  .account[aria-pressed="true"] { border-color:#c4b5fd; background:#2a1450; box-shadow:0 0 0 1px #7c3aed; }
  .error { border:1px solid #c81e3a; background:rgba(200,30,58,.14); border-radius:10px; padding:10px 12px; }
  .error:empty { display:none; } .ok { text-align:center; }
  .account small { display: block; color: #b9a8d0; font-weight: 400; }
  .account-count { margin: 6px 0 0; font-size: .72rem; color: #8d7aa8; }
  #acc-search { margin-bottom: 10px; }
  .divider { margin: 18px 0 4px; font-size: .72rem; text-transform: uppercase; letter-spacing: .12em; color: #7e6a9b; }
  .error { margin-top: 12px; color: #ff8f8f; font-size: .85rem; min-height: 1.1em; }
  .ok { margin-top: 12px; color: #8fffb0; font-size: .9rem; }
</style>
</head>
<body>
<div class="card">${body}</div>
<script>window.CRIS_API_KEY = ${JSON.stringify(config.apiKey)};</script>
<script src="/__cris/login-client.js"></script>
<script>${script}</script>
</body>
</html>`;
}

export function renderLoginPage(req, res, url) {
  const google = !!config.googleClientId;
  const body = `
  <div class="filete"></div>
  <img class="logo" src="/icon-192.png" alt="">
  <h1>C.R.I.S.</h1>
  <p class="sub">Central de Registro e Investigação Sobrenatural<br>Entre com sua conta de agente da Ordem.</p>
  <div id="accounts-box" style="display:none">
    <div class="divider" style="margin-top:0">Contas neste servidor</div>
    <input id="acc-search" type="search" placeholder="Buscar conta pelo nome do agente" autocomplete="off">
    <div class="accounts" id="accounts"></div>
    <div class="account-count" id="acc-count"></div>
  </div>
  ${google ? `<button class="ghost" id="google">Entrar com Google</button><div class="divider">ou</div>` : ''}
  <form id="form">
    <label for="email">E-mail</label>
    <input id="email" type="email" autocomplete="email" placeholder="agente@ordem.com (ou toque numa conta acima)">
    <label for="name">Nome do agente</label>
    <input id="name" type="text" maxlength="60" placeholder="Opcional">
    <label for="password">Senha da conta</label>
    <div style="display:flex;gap:8px;align-items:stretch">
      <input id="password" type="password" autocomplete="current-password" placeholder="Sua senha (mín. 4 caracteres)" style="flex:1 1 auto;min-width:0;width:auto">
      <button type="button" id="toggle-password" class="ghost" style="white-space:nowrap;flex:0 0 auto;width:auto;padding:11px 16px">Mostrar</button>
    </div>
    <p class="account-count">Primeira vez nesta conta? A senha digitada vira a senha dela. Depois, só entra com ela.</p>
    <button class="primary" type="submit">Entrar / Criar conta</button>
  </form>
  <div class="error" id="error"></div>`;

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
