/* cris-storage-local: Firebase Storage -> servidor local */
(function () {
  var ORIGIN = 'https://firebasestorage.googleapis.com';
  function local(u) {
    return (typeof u === 'string' && u.indexOf(ORIGIN) === 0) ? u.slice(ORIGIN.length) : u;
  }
  var origFetch = window.fetch;
  if (origFetch) window.fetch = function (input, init) {
    if (typeof input === 'string') input = local(input);
    else if (input && input.url) input = new Request(local(input.url), input);
    return origFetch.call(this, input, init);
  };
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    arguments[1] = local(url);
    return origOpen.apply(this, arguments);
  };
})();

/*
 * C.R.I.S. — self-host shim
 * ------------------------------------------------------------------
 * Carregado antes do bundle da aplicação. Responsável por:
 *  1. redirecionar os hosts do Google (Firebase Auth) para o servidor local;
 *  2. evitar requisições a terceiros (GTM, typekit, gapi);
 *  3. expor utilidades compartilhadas (window.CRIS).
 */
(function () {
  'use strict';

  var HOSTS = [
    ['https://firestore.googleapis.com', '/__fb/firestore'],
    ['http://firestore.googleapis.com', '/__fb/firestore'],
    ['https://identitytoolkit.googleapis.com', '/__fb/identity'],
    ['http://identitytoolkit.googleapis.com', '/__fb/identity'],
    ['https://securetoken.googleapis.com', '/__fb/securetoken'],
    ['http://securetoken.googleapis.com', '/__fb/securetoken'],
    ['https://www.googleapis.com', '/__fb/googleapis'],
    ['http://www.googleapis.com', '/__fb/googleapis']
  ];

  function rewrite(url) {
    if (typeof url !== 'string') {
      try { url = String(url); } catch (e) { return url; }
    }
    for (var i = 0; i < HOSTS.length; i++) {
      if (url.indexOf(HOSTS[i][0]) === 0) {
        return HOSTS[i][1] + url.slice(HOSTS[i][0].length);
      }
    }
    return url;
  }

  window.CRIS = window.CRIS || {};
  window.CRIS.rewrite = rewrite;

  /* ---------------------- fetch ---------------------- */
  if (window.fetch) {
    var origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        if (typeof input === 'string' || input instanceof URL) {
          input = rewrite(String(input));
        } else if (input && input.url) {
          var rw = rewrite(input.url);
          if (rw !== input.url) input = new Request(rw, input);
        }
      } catch (e) { /* ignora */ }
      return origFetch(input, init);
    };
  }

  /* ---------------------- XMLHttpRequest ---------------------- */
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var args = Array.prototype.slice.call(arguments);
    args[1] = rewrite(url);
    return origOpen.apply(this, args);
  };

  /* ---------------------- scripts de terceiros ---------------------- */
  // GTM / analytics / gapi não existem no self-host: devolve um script vazio
  // para não gerar erros de rede nem timeouts.
  var OFFLINE_SCRIPTS = [
    'googletagmanager.com',
    'google-analytics.com',
    'apis.google.com',
    'use.typekit.net',
    'pagead2.googlesyndication.com',
    'adservice.google.com'
  ];

  function isOfflineScript(url) {
    if (!url) return false;
    for (var i = 0; i < OFFLINE_SCRIPTS.length; i++) {
      if (url.indexOf(OFFLINE_SCRIPTS[i]) !== -1) return true;
    }
    return false;
  }

  var origCreateElement = document.createElement.bind(document);
  document.createElement = function (tag, options) {
    var el = origCreateElement(tag, options);
    if (String(tag).toLowerCase() === 'script') {
      var desc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
      if (desc && desc.set) {
        try {
          Object.defineProperty(el, 'src', {
            configurable: true,
            get: function () { return desc.get.call(this); },
            set: function (value) {
              if (isOfflineScript(String(value))) {
                // script vazio (dispara onload)
                this.setAttribute('data-cris-offline', String(value));
                desc.set.call(this, 'data:text/javascript,');
              } else {
                desc.set.call(this, rewrite(String(value)));
              }
            }
          });
        } catch (e) { /* ignora */ }
      }
    }
    return el;
  };

  /* ---------------------- popups de login ---------------------- */
  window.CRIS.loginUrl = function (returnTo) {
    var url = '/__cris/login';
    if (returnTo) url += '?return=' + encodeURIComponent(returnTo);
    return url;
  };

  /* ------------------ domínio original -> host local ------------------ */
  // Vários links do app eram absolutos para crisordemparanormal.com (convite de
  // campanha, compartilhar ficha, portrait do OBS...). Os bundles já foram
  // corrigidos, mas isto garante que qualquer sobra aponte para o host atual.
  var OLD_HOST = /^https?:\/\/(www\.)?crisordemparanormal\.com(\/|$)/i;
  function localize(url) {
    if (typeof url !== 'string' || !OLD_HOST.test(url)) return url;
    return window.location.origin + url.replace(OLD_HOST, '/');
  }
  window.CRIS.localize = localize;

  function fixOldHost() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (OLD_HOST.test(href)) links[i].setAttribute('href', localize(href));
    }
  }

  function startFix() {
    fixOldHost();
    if (!window.MutationObserver || !document.documentElement) return;
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].addedNodes && muts[i].addedNodes.length) { fixOldHost(); return; }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startFix);
  else startFix();

  // links copiados ("Copiar" do convite, compartilhar ficha) também saem locais
  if (navigator.clipboard && navigator.clipboard.writeText) {
    var origWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = function (text) {
      return origWriteText(localize(text));
    };
  }
})();

/* cris-restore: se o cookie de sessao existe mas o IndexedDB do Firebase
   esta vazio (ex.: navegador do celular bloqueou a gravacao no login),
   restaura a sessao a partir do servidor e recarrega uma vez. */
(function () {
  try {
    if (sessionStorage.getItem('cris-restore-tried')) return;
  } catch (e) { return; }
  function idbHasUser(cb) {
    try {
      var req = indexedDB.open('firebaseLocalStorageDb', 1);
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' }); } catch (e) {}
      };
      req.onsuccess = function () {
        try {
          var tx = req.result.transaction(['firebaseLocalStorage'], 'readonly');
          var get = tx.objectStore('firebaseLocalStorage').getAll();
          get.onsuccess = function () { cb(!!(get.result && get.result.length)); };
          get.onerror = function () { cb(false); };
        } catch (e) { cb(false); }
      };
      req.onerror = function () { cb(false); };
    } catch (e) { cb(false); }
  }
  idbHasUser(function (has) {
    if (has) return;
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.user || !data.tokens) return;
        var sc = document.createElement('script');
        sc.src = '/__cris/login-client.js';
        sc.onload = function () {
          window.CrisLogin.writeSession(data.user, data.tokens).then(function () {
            try { sessionStorage.setItem('cris-restore-tried', '1'); } catch (e) {}
            location.reload();
          }).catch(function () {});
        };
        document.head.appendChild(sc);
      })
      .catch(function () {});
  });
})();

/* Remove o popup de encerramento do C.R.I.S. original (banner cris-end-banner) */
(function () {
  var style = document.createElement('style');
  style.textContent = 'img[src*="cris-end"],.carousel-container,.carousel-button,.ads-container,.ad-img-container,'
    + '.icon-links-container,a[href*="twitch.tv/powered_by_soul"],'
    + '.notification-container:has(a[href*="x.com/CrisOrdemPrnml"]),'
    + 'a[href*="discord.gg/c-r-i-s"],a[href*="twitter.com/CrisOrdemPrnml"]{display:none!important}'
    /* título da home não fica atrás do hambúrguer no mobile */
    + '@media (max-width:900px){.open-header-button{z-index:60}}';
  (document.head || document.documentElement).appendChild(style);
  function kill() {
    var imgs = document.querySelectorAll('img[src*="cris-end-banner"]');
    for (var i = 0; i < imgs.length; i++) {
      var el = imgs[i];
      for (var up = 0; up < 4 && el.parentElement; up++) {
        el = el.parentElement;
        var pos = getComputedStyle(el).position;
        if (pos === 'fixed' || pos === 'absolute') { el.remove(); break; }
      }
      if (imgs[i].isConnected) imgs[i].remove();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kill);
  else kill();
  new MutationObserver(kill).observe(document.documentElement, { childList: true, subtree: true });
})();


/* Botão "Excluir conta" na página de perfil */
(function () {
  var meuUidDel = null;
  fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
    .then(function (d) { meuUidDel = d && d.user && d.user.uid; }).catch(function () {});
  function inject() {
    var m = location.pathname.match(/^\/perfil\/([^/]+)/);
    var existente = document.getElementById('cris-delete-account');
    if (!m || !meuUidDel || m[1] !== meuUidDel) { if (existente) existente.remove(); return; }
    if (existente) return;
    var box = document.createElement('div');
    box.id = 'cris-delete-account';
    box.style.cssText = 'margin:24px auto;max-width:520px;padding:0 16px 32px;text-align:center';
    box.innerHTML = '<button type="button" style="background:#3a0d16;color:#ff8fa3;border:1px solid #7a1f33;border-radius:10px;padding:12px 20px;font-size:.95rem;font-weight:600;cursor:pointer;width:100%">Excluir minha conta</button>';
    box.querySelector('button').addEventListener('click', function () {
      if (!confirm('Excluir sua conta de vez? Isso apaga seu login e perfil. Suas fichas continuam no servidor, mas sem dono.')) return;
      var senha = prompt('Digite a senha da sua conta para confirmar:');
      if (senha === null) return;
      fetch('/api/auth/delete-account', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: senha })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok) { alert(res.d && res.d.error === 'wrong-password' ? 'Senha errada. Conta não excluída.' : 'Não foi possível excluir: ' + (res.d && res.d.error)); return; }
          try { indexedDB.deleteDatabase('firebaseLocalStorageDb'); } catch (e) {}
          alert('Conta excluída.');
          location.href = '/__cris/login';
        }).catch(function (e) { alert('Erro: ' + e.message); });
    });
    if (!document.body) return;
    document.body.appendChild(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);
  else inject();
  new MutationObserver(inject).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(inject, 1500);
})();


/* Foto: corte livre em qualquer proporção + área de corte maior */
(function () {
  var style = document.createElement('style');
  style.id = 'cris-foto-css';
  style.textContent = [
    '.cropper,.cropper-img{height:min(52vh,540px)!important;min-height:260px}',
    '@media (max-width:700px){.cropper,.cropper-img{height:46dvh!important;min-height:240px}.modal-width{max-height:92dvh!important}.buttons-container{position:sticky;bottom:0;background:#1c1c22;padding:12px 0;z-index:5}}',
    '.modal-width{height:auto!important;max-height:94vh;overflow-y:auto}',
    '.profile-picture{object-fit:cover!important;width:7rem!important;height:9.33rem!important}',
    '.profile-picture-container,.profile-picture-container button{width:7rem!important;height:9.33rem!important}',
    'img[class*="picture"]{object-fit:cover}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);
})();

/* Opção "Mudar foto" no menu ao tocar na foto de perfil */
(function () {
  var uid = null;
  function fetchUid(cb) {
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.user) uid = d.user.uid || d.user.id; if (cb) cb(); })
      .catch(function () { if (cb) cb(); });
  }
  fetchUid();
  function inject() {
    var btns = document.querySelectorAll('.dropdown-container .button-container button');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].textContent.trim() !== 'Ver Perfil') continue;
      var row = btns[i].closest('.button-container');
      var parent = row && row.parentElement;
      if (!parent || parent.querySelector('[data-cris-mudar-foto]')) return;
      var clone = row.cloneNode(true);
      clone.setAttribute('data-cris-mudar-foto', '1');
      var cb = clone.querySelector('button');
      if (cb) cb.textContent = ' Mudar foto ';
      clone.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var go = function () { location.href = uid ? ('/perfil/' + uid + '?mudar-foto=1') : '/perfil?mudar-foto=1'; };
        if (uid) go(); else fetchUid(go);
      }, true);
      parent.insertBefore(clone, row.nextSibling);
      return;
    }
  }
  new MutationObserver(inject).observe(document.documentElement, { childList: true, subtree: true });
  if (location.search.indexOf('mudar-foto=1') >= 0) {
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      var btn = null;
      var all = document.querySelectorAll('button');
      for (var i = 0; i < all.length; i++) {
        if ((all[i].getAttribute('aria-label') || '') === 'foto agente') btn = all[i];
      }
      if (!btn) btn = document.querySelector('.profile-picture-container button');
      if (btn) { btn.click(); clearInterval(iv); }
      if (tries > 40) clearInterval(iv);
    }, 300);
  }
})();


/* Registro de erros do cliente no servidor (diagnóstico) */
(function () {
  function log(kind, msg) {
    try {
      fetch('/api/debug-log', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kind, msg: String(msg).slice(0, 1500), url: location.href }) });
    } catch (e) {}
  }
  window.addEventListener('error', function (e) { log('error', (e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || '')); });
  window.addEventListener('unhandledrejection', function (e) { log('rejection', (e.reason && (e.reason.stack || e.reason.message)) || e.reason); });
  window.CRIS = window.CRIS || {}; window.CRIS.log = log;
})();

/* Envio da foto de perfil direto pelo shim (contorna o componente) */
(function () {
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest && ev.target.closest('button');
    if (!btn || btn.textContent.trim() !== 'Confirmar') return;
    var modal = btn.closest('.modal-content') || document;
    if (!/Foto de Perfil/.test(modal.textContent || '')) return;
    var canvas = modal.querySelector('canvas');
    var usarOriginal = window.__crisModoCorte ? null : (window.__crisFotoOriginal || null);
    if (!canvas && !usarOriginal) { window.CRIS && CRIS.log && CRIS.log('foto-shim', 'sem canvas'); return; }
    var pegarBlob = usarOriginal ? function (cb) { cb(usarOriginal); } : function (cb) { canvas.toBlob(cb, 'image/jpeg', 0.92); };
    pegarBlob(function (blob) {
      if (!blob) { window.CRIS && CRIS.log && CRIS.log('foto-shim', 'blob null'); return; }
      fetch('/api/auth/session', { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var uid = d && d.user && (d.user.uid || d.user.id);
          if (!uid) throw new Error('sem sessao');
          var name = 'images/' + Date.now() + '-' + Math.random().toString(36).slice(2);
          return fetch('/v0/b/cris-ordem-paranormal.appspot.com/o?name=' + encodeURIComponent(name), {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob
          }).then(function (r) {
            if (!r.ok) throw new Error('upload ' + r.status);
            return r.json();
          }).then(function (m) {
            var url = '/v0/b/cris-ordem-paranormal.appspot.com/o/' + encodeURIComponent(name) +
              '?alt=media' + (m.downloadTokens ? '&token=' + m.downloadTokens : '');
            return fetch('/api/fs/update', {
              method: 'POST', credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: 'users/' + uid, data: { pictureURL: url, pictureFullPath: name } })
            }).then(function (r) {
              if (!r.ok) throw new Error('update ' + r.status);
              window.CRIS && CRIS.log && CRIS.log('foto-shim', 'ok ' + name);
              location.reload();
            });
          });
        })
        .catch(function (e) {
          window.CRIS && CRIS.log && CRIS.log('foto-shim-erro', e && e.message);
          alert('Erro ao enviar foto: ' + (e && e.message));
        });
    });
  }, true);
  /* Guarda o arquivo original e mostra ele inteiro no modal */
  document.addEventListener('change', function (ev) {
    var input = ev.target;
    if (!input || input.type !== 'file' || !input.files || !input.files[0]) return;
    var modal = input.closest && input.closest('.modal-content');
    if (!modal || !/Foto de Perfil/.test(modal.textContent || '')) return;
    window.__crisFotoOriginal = input.files[0];
    window.__crisModoCorte = false;
    var url = URL.createObjectURL(input.files[0]);
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      var area = modal.querySelector('.cropper, .cropper-img') || modal.querySelector('.buttons-container') || modal.lastElementChild;
      if (area && !modal.querySelector('.cris-foto-inteira-preview')) {
        var img = document.createElement('img');
        img.className = 'cris-foto-inteira-preview';
        img.src = url;
        img.style.cssText = 'width:100%;max-height:62dvh;object-fit:contain;display:block;background:#111';
        if (area.classList && (area.classList.contains('cropper') || area.classList.contains('cropper-img'))) area.style.display = 'none';
        area.parentNode.insertBefore(img, area);
        if (!Array.from(modal.querySelectorAll('button')).some(function (b) { return b.textContent.trim() === 'Confirmar'; })) {
          var conf = document.createElement('button');
          conf.type = 'button'; conf.textContent = 'Confirmar';
          conf.style.cssText = 'width:100%;padding:.7rem;margin-top:.6rem;border-radius:3px;border:1px solid #ece5d8;background:#ece5d8;color:#171310;font-weight:700;cursor:pointer';
          img.parentNode.insertBefore(conf, img.nextSibling);
        }
        var barra = document.createElement('div');
        barra.style.cssText = 'display:flex;gap:.5rem;margin:.6rem 0';
        function botao(txt, corte) {
          var b = document.createElement('button');
          b.type = 'button'; b.textContent = txt;
          b.style.cssText = 'flex:1;padding:.55rem;border-radius:3px;border:1px solid #453d31;cursor:pointer;font-weight:600';
          function pintar() {
            var ativo = !!window.__crisModoCorte === corte;
            b.style.background = ativo ? '#ece5d8' : 'transparent'; b.style.color = ativo ? '#171310' : '#ece5d8';
          }
          b._pintar = pintar; pintar();
          b.addEventListener('click', function () {
            window.__crisModoCorte = corte;
            img.style.display = corte ? 'none' : 'block';
            if (area.classList && (area.classList.contains('cropper') || area.classList.contains('cropper-img'))) area.style.display = corte ? '' : 'none';
            barra.querySelectorAll('button').forEach(function (x) { x._pintar(); });
          });
          return b;
        }
        barra.appendChild(botao('Foto inteira', false));
        barra.appendChild(botao('Cortar', true));
        img.parentNode.insertBefore(barra, img);
        clearInterval(iv);
      }
      if (tries > 40) clearInterval(iv);
    }, 150);
  }, true);
})();

/* Perfil no celular: banner embaixo, sem cobrir o nome */
(function () {
  var style = document.createElement('style');
  style.id = 'cris-perfil-mobile-css';
  style.textContent = [
    '@media (max-width:700px){',
    '.user-profile-card{flex-wrap:wrap!important}',
    '.user-profile-info-container{flex:1 1 10rem;min-width:0}',
    '.user-profile-info input{width:100%!important;box-sizing:border-box}',
    '.user-profile-tier-container{position:static!important;order:3;flex:0 0 100%;display:flex;justify-content:center;margin-top:.75rem}',
    '.user-profile-tier-container img,.user-profile-tier-container .banner{max-height:11rem;width:auto}',
    '}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);
})();

/* Corte de foto maior no celular pra caber a foto inteira */
(function () {
  var style = document.createElement('style');
  style.id = 'cris-crop-grande-css';
  style.textContent = [
    '@media (max-width:700px){.cropper,.cropper-img{height:62dvh!important;min-height:320px}}',
    '.profile-picture{object-fit:contain!important;background:#111}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);
})();

/* Banner da patente no canto superior direito, sem cobrir o nome */
(function () {
  var style = document.createElement('style');
  style.id = 'cris-banner-canto-css';
  style.textContent = [
    '@media (max-width:700px){',
    '.user-profile-tier-container{position:absolute!important;right:.5rem;top:.5rem;order:initial;flex:none;display:block;margin:0}',
    '.user-profile-tier-container img,.user-profile-tier-container .banner{width:5.2rem!important;height:auto!important;max-height:none}',
    '.user-profile-info-container{padding-right:5.8rem;box-sizing:border-box}',
    '}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);
})();

/* Foto de perfil inteira, sem barra preta */
(function () {
  var style = document.createElement('style');
  style.id = 'cris-foto-inteira-css';
  style.textContent = '.profile-picture-container,.profile-picture-container button{height:auto!important}.profile-picture{width:7rem!important;height:auto!important;max-height:10rem;object-fit:cover!important;display:block}';
  (document.head || document.documentElement).appendChild(style);
})();

/* Cache local (service worker) pra fluir + atualizacao automatica (v99):
 * sessao aberta nao pode ficar presa na versao antiga depois do deploy.
 * Quando um SW novo assume o controle (skipWaiting+claim no sw.js),
 * recarrega UMA vez (guard em sessionStorage); a primeira instalacao
 * (sem controller anterior) nao recarrega. Tambem procura update ao
 * voltar pra aba e a cada 60s, e mostra o marcador de versao discreto. */
(function () {
  var VERSAO = 'v106'; /* ficha/escudo/mesa dossie, offline SW, defer */
  window.CRIS = window.CRIS || {}; window.CRIS.versao = VERSAO;
  function marcador() {
    if (!document.body || document.getElementById('cris-versao')) return;
    var el = document.createElement('div'); el.id = 'cris-versao';
    el.textContent = 'C.R.I.S. ' + VERSAO;
    el.title = 'Versao do C.R.I.S. carregada nesta sessao';
    el.style.cssText = 'position:fixed;right:.6rem;bottom:.6rem;z-index:99990;pointer-events:none;' +
      'background:rgba(13,11,9,.72);border:1px solid #2e2a23;color:#9c8f7a;' +
      'border-radius:3px;padding:.14rem .42rem;font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;opacity:.62';
    if (window.innerWidth <= 1023) el.style.bottom = 'calc(76px + env(safe-area-inset-bottom))';
    document.body.appendChild(el);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', marcador);
  else marcador();
  if (!('serviceWorker' in navigator)) return;
  var tinhaController = !!navigator.serviceWorker.controller;
  var recarregando = false;
  /* v106: nunca recarregar sozinho no meio da Mesa Virtual; avisa e
     aplica ao sair da mesa (guard nao consumido enquanto na mesa) */
  var reloadPendente = false;
  function naMesa() {
    return location.pathname.indexOf('/mesa-virtual/') === 0 ||
      !!(document.body && document.body.classList.contains('cris-na-mesa'));
  }
  function tentarReload() {
    if (!reloadPendente || recarregando || naMesa()) return;
    try {
      if (sessionStorage.getItem('cris-sw-reload-' + VERSAO)) return;
      sessionStorage.setItem('cris-sw-reload-' + VERSAO, '1');
    } catch (e) {}
    recarregando = true;
    location.reload();
  }
  function avisarNovaVersao() {
    if (document.getElementById('cris-nova-versao') || !document.body) return;
    var el = document.createElement('button');
    el.id = 'cris-nova-versao';
    el.type = 'button';
    el.textContent = 'Nova versão disponível — recarregar';
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);' +
      'bottom:calc(84px + env(safe-area-inset-bottom));z-index:99991;cursor:pointer;' +
      'background:rgba(13,11,9,.88);border:1px solid #b08a4f;color:#ece5d8;' +
      'border-radius:3px;padding:.45rem .8rem;font-size:11px;font-weight:600;' +
      'letter-spacing:.08em;text-transform:uppercase';
    el.onclick = function () { el.remove();
      try { sessionStorage.setItem('cris-sw-reload-' + VERSAO, '1'); } catch (e) {}
      recarregando = true; location.reload(); };
    document.body.appendChild(el);
  }
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!tinhaController) { tinhaController = true; return; } /* 1a instalacao */
    if (recarregando) return;
    reloadPendente = true;
    if (naMesa()) {
      avisarNovaVersao();
      var vigia = setInterval(function () {
        if (!naMesa()) { clearInterval(vigia); tentarReload(); }
      }, 2000);
    } else {
      tentarReload();
    }
  });
  navigator.serviceWorker.register('/sw.js').then(function (reg) {
    var procurar = function () { try { reg.update(); } catch (e) {} };
    document.addEventListener('visibilitychange', function () { if (!document.hidden) procurar(); });
    setInterval(procurar, 60000);
  }).catch(function () {});
})();

/* Modal de foto próprio (webview não trava) */
(function () {
  function abrir() {
    if (document.getElementById('cris-foto-modal')) return;
    var ov = document.createElement('div');
    ov.id = 'cris-foto-modal';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:99999;display:flex;align-items:center;justify-content:center;padding:1rem';
    ov.innerHTML = '<div style="background:#1f1f23;color:#fff;border-radius:10px;max-width:520px;width:100%;max-height:92dvh;overflow:auto;padding:1.2rem">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Foto de Perfil</h2><button id="cf-fechar" style="background:none;border:0;color:#fff;font-size:1.4rem;cursor:pointer">×</button></div>' +
      '<div id="cf-corpo" style="margin-top:1rem"><button id="cf-escolher" style="width:100%;padding:.8rem;border-radius:3px;border:1px solid #ece5d8;background:#ece5d8;color:#171310;font-weight:700;cursor:pointer">Selecionar Imagem</button></div>' +
      '<input id="cf-file" type="file" accept="image/*" style="display:none"></div>';
    document.body.appendChild(ov);
    var file = ov.querySelector('#cf-file'), corpo = ov.querySelector('#cf-corpo');
    ov.querySelector('#cf-fechar').onclick = function () { ov.remove(); };
    ov.querySelector('#cf-escolher').onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files[0]; if (!f) return;
      window.__crisFotoOriginal = f; window.__crisModoCorte = false;
      var url = URL.createObjectURL(f);
      corpo.innerHTML = '<div style="display:flex;gap:.5rem;margin-bottom:.6rem">' +
        '<button id="cf-inteira" style="flex:1;padding:.55rem;border-radius:3px;border:1px solid #ece5d8;background:#ece5d8;color:#171310;font-weight:600;cursor:pointer">Foto inteira</button>' +
        '<button id="cf-cortar" style="flex:1;padding:.55rem;border-radius:3px;border:1px solid #453d31;background:transparent;color:#a99d88;font-weight:600;cursor:pointer">Cortar</button></div>' +
        '<img id="cf-img" src="' + url + '" style="width:100%;max-height:55dvh;object-fit:contain;display:block;background:#111">' +
        '<canvas id="cf-canvas" style="display:none;width:100%;background:#111;touch-action:none"></canvas>' +
        '<p id="cf-dica" style="display:none;color:#aaa;font-size:.85rem">Arraste pra mover o corte. Use os botões + e − pra zoom.</p>' +
        '<div id="cf-zoom" style="display:none;gap:.5rem;margin:.5rem 0"><button id="cf-menos" style="flex:1;padding:.5rem;border-radius:6px;border:1px solid #555;background:#2a2a2e;color:#fff;cursor:pointer">−</button><button id="cf-mais" style="flex:1;padding:.5rem;border-radius:6px;border:1px solid #555;background:#2a2a2e;color:#fff;cursor:pointer">+</button></div>' +
        '<button id="cf-confirmar" style="width:100%;padding:.8rem;margin-top:.7rem;border-radius:3px;border:1px solid #ece5d8;background:#ece5d8;color:#171310;font-weight:700;cursor:pointer">Confirmar</button>';
      var img = corpo.querySelector('#cf-img'), canvas = corpo.querySelector('#cf-canvas');
      var corte = { x: 0, y: 0, escala: 1, imgObj: null };
      function desenhar() {
        if (!corte.imgObj) return;
        var w = canvas.width = canvas.clientWidth * 2, h = canvas.height = Math.round(w * 0.9);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
        var iw = corte.imgObj.width, ih = corte.imgObj.height;
        var base = Math.max(w / iw, h / ih) * corte.escala;
        var dw = iw * base, dh = ih * base;
        corte.x = Math.min(0, Math.max(w - dw, corte.x));
        corte.y = Math.min(0, Math.max(h - dh, corte.y));
        ctx.drawImage(corte.imgObj, corte.x, corte.y, dw, dh);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, w - 8, h - 8);
      }
      var im = new Image();
      im.onload = function () { corte.imgObj = im; };
      im.src = url;
      function modo(cortar) {
        window.__crisModoCorte = cortar;
        img.style.display = cortar ? 'none' : 'block';
        canvas.style.display = cortar ? 'block' : 'none';
        corpo.querySelector('#cf-dica').style.display = cortar ? 'block' : 'none';
        corpo.querySelector('#cf-zoom').style.display = cortar ? 'flex' : 'none';
        corpo.querySelector('#cf-inteira').style.background = cortar ? 'transparent' : '#ece5d8'; corpo.querySelector('#cf-inteira').style.color = cortar ? '#a99d88' : '#171310';
        corpo.querySelector('#cf-cortar').style.background = cortar ? '#ece5d8' : 'transparent'; corpo.querySelector('#cf-cortar').style.color = cortar ? '#171310' : '#a99d88';
        if (cortar) setTimeout(desenhar, 30);
      }
      corpo.querySelector('#cf-inteira').onclick = function () { modo(false); };
      corpo.querySelector('#cf-cortar').onclick = function () { modo(true); };
      corpo.querySelector('#cf-mais').onclick = function () { corte.escala = Math.min(4, corte.escala * 1.2); desenhar(); };
      corpo.querySelector('#cf-menos').onclick = function () { corte.escala = Math.max(1, corte.escala / 1.2); desenhar(); };
      var arrastando = null;
      canvas.addEventListener('pointerdown', function (e) { arrastando = { x: e.clientX, y: e.clientY, cx: corte.x, cy: corte.y }; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', function (e) { if (!arrastando) return; corte.x = arrastando.cx + (e.clientX - arrastando.x) * 2; corte.y = arrastando.cy + (e.clientY - arrastando.y) * 2; desenhar(); });
      canvas.addEventListener('pointerup', function () { arrastando = null; });
      corpo.querySelector('#cf-confirmar').onclick = function () {
        var btn = this; btn.textContent = 'Enviando...'; btn.disabled = true;
        function enviar(blob) {
          fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
            var uid = d && d.user && (d.user.uid || d.user.id);
            if (!uid) throw new Error('sem sessao');
            var name = 'images/' + Date.now() + '-' + Math.random().toString(36).slice(2);
            return fetch('/v0/b/cris-ordem-paranormal.appspot.com/o?name=' + encodeURIComponent(name), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob })
              .then(function (r) { if (!r.ok) throw new Error('upload ' + r.status); return r.json(); })
              .then(function (m) {
                var u = '/v0/b/cris-ordem-paranormal.appspot.com/o/' + encodeURIComponent(name) + '?alt=media' + (m.downloadTokens ? '&token=' + m.downloadTokens : '');
                return fetch('/api/fs/update', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'users/' + uid, data: { pictureURL: u, pictureFullPath: name } }) });
              });
          }).then(function () { location.reload(); }).catch(function (e) { alert('Erro ao enviar foto: ' + e.message); btn.textContent = 'Confirmar'; btn.disabled = false; });
        }
        if (window.__crisModoCorte) canvas.toBlob(enviar, 'image/jpeg', 0.92);
        else enviar(f);
      };
    };
  }
  document.addEventListener('click', function (ev) {
    var alvo = ev.target.closest && ev.target.closest('.profile-picture-container button, .profile-picture');
    if (alvo && /^\/perfil\//.test(location.pathname)) { ev.preventDefault(); ev.stopPropagation(); abrir(); }
  }, true);
  if (/[?&]mudar-foto=1/.test(location.search)) {
    var t = setInterval(function () { if (document.querySelector('.profile-picture-container')) { clearInterval(t); abrir(); } }, 400);
    setTimeout(function () { clearInterval(t); }, 12000);
  }
})();

/* Watchdog: perfil preso no spinner recarrega uma vez */
(function () {
  if (!/^\/perfil\//.test(location.pathname)) return;
  setTimeout(function () {
    var carregado = document.querySelector('.user-profile-container');
    if (!carregado && !sessionStorage.getItem('cris-perfil-reload')) {
      sessionStorage.setItem('cris-perfil-reload', '1');
      location.reload();
    }
  }, 9000);
})();

/* Avatar do topo sempre circular; limpa ?mudar-foto após abrir */
(function () {
  var st = document.createElement('style');
  st.textContent = 'header img,nav img{max-height:2.6rem!important;width:auto!important;object-fit:cover!important;border-radius:999px!important}';
  document.head.appendChild(st);
  if (/[?&]mudar-foto=1/.test(location.search)) {
    setTimeout(function () { history.replaceState(null, '', location.pathname); }, 1500);
  }
})();

/* Campo nome maior no perfil mobile */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:700px){.user-profile-info-container{padding-right:4.4rem!important}.user-profile-tier-container img,.tier-picture{width:4rem!important}.user-profile-info input{width:100%!important;min-width:0!important}}';
  document.head.appendChild(st);
})();

/* Prefetch das abas em idle: trocar de aba sem esperar baixar chunk */
(function () {
  var chunks = ['CampaignPage-HDEnHJzr.js?v=tour94','UserProfile-XMPSYckg.js?v=tour94'];
  function prefetch() {
    var conn = navigator.connection || {};
    if (conn.saveData || /2g/.test(conn.effectiveType || '')) return;
    chunks.forEach(function (c, i) {
      setTimeout(function () {
        var l = document.createElement('link');
        l.rel = 'prefetch'; l.as = 'script'; l.href = '/assets/' + c;
        document.head.appendChild(l);
      }, i * 300);
    });
  }
  if ('requestIdleCallback' in window) requestIdleCallback(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);
})();

/* Avatar do menu lateral: quadrado redondo, sem sobrepor */
(function () {
  var st = document.createElement('style');
  st.textContent = 'img#user-button.profile-picture[alt="foto agente"]{width:3.2rem!important;height:3.2rem!important;max-height:3.2rem!important;object-fit:cover!important;border-radius:999px!important;flex:none!important} .notification-badge,.badge{position:relative!important;top:auto!important;right:auto!important;margin-left:-.6rem!important;align-self:flex-start!important}';
  document.head.appendChild(st);
})();

/* Menu mobile opaco tela cheia: pagina nao aparece atras */
(function () {
  function fix() {
    if (window.innerWidth > 1022) return;
    document.querySelectorAll('.nav-link').forEach(function (a) {
      if (!/Agentes/.test(a.textContent)) return;
      var el = a;
      for (var i = 0; i < 8 && el.parentElement; i++) {
        el = el.parentElement;
        var cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.position === 'absolute') {
          el.style.background = '#0b0b10';
          el.style.width = 'min(86vw,340px)'; el.style.maxWidth = '340px'; el.style.boxShadow = '0 0 0 100vmax rgba(0,0,0,.72), 8px 0 32px rgba(0,0,0,.6)';
          el.style.height = '100dvh'; el.style.minHeight = '100dvh';
          el.style.zIndex = '9990'; el.style.overflowY = 'auto';
          break;
        }
      }
    });
  }
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(fix, 1500);
})();

/* Menu mobile bonito: badge colado, banner arredondado */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:900px){html,body{overflow-x:hidden!important;max-width:100vw!important}img{max-width:100%!important}.nav-link{padding:.85rem .2rem!important}}';
  document.head.appendChild(st);
})();

/* Topo do menu: banner+avatar alinhados, badge no avatar */
(function () {
  function fix() {
    var av = document.querySelector('img#user-button.profile-picture[alt="foto agente"]'); if (av && av.closest('.card')) return;
    if (!av || av.offsetWidth===0) return; var _r=av.getBoundingClientRect(); if(_r.width===0||_r.top<0) return;
    var row = av.parentElement;
    for (var i = 0; i < 4 && row; i++) {
      if (row.querySelectorAll('img').length >= 2) break;
      row = row.parentElement;
    }
    if (!row) return;
    row.style.display = 'flex'; row.style.alignItems = 'center';
    row.style.gap = '.6rem'; row.style.justifyContent = 'flex-end';
    row.querySelectorAll('img').forEach(function (im) {
      if (im === av) return;
      im.style.height = '3.2rem'; im.style.width = 'auto';
      im.style.borderRadius = '.6rem'; im.style.objectFit = 'cover';
    });
    av.style.position = 'relative';
    document.querySelectorAll('span,div').forEach(function (el) {
      if (el.children.length === 0 && /^\d+$/.test(el.textContent.trim()) && el.offsetWidth > 0 && el.offsetWidth < 60) {
        var r = el.getBoundingClientRect(), a = av.getBoundingClientRect();
        if (Math.abs(r.top - a.top) < 120) {
          el.style.position = '';
          el.style.left = (a.right - 14) + 'px';
          el.style.top = (a.top - 6) + 'px';
          el.style.zIndex = '9995'; el.style.margin = '0';
        }
      }
    });
  }
  setInterval(fix, 1200);
})();

/* Botoes perfil mobile sem vazar */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:700px){button{max-width:100%!important} .user-profile-container button{flex:1 1 30%!important;font-size:.8rem!important;padding:.6rem .3rem!important;white-space:normal!important}}';
  document.head.appendChild(st);
})();

/* Foto inteira grande no cartao do perfil + excluir embaixo */
(function () {
  var st = document.createElement('style');
  st.textContent = '.profile-picture{width:7.5rem!important;height:auto!important;max-height:11rem!important;object-fit:contain!important;border-radius:.5rem!important;background:#111!important}.profile-picture-container,.profile-picture-container button{width:auto!important;height:auto!important}';
  document.head.appendChild(st);
  setInterval(function () {
    var del = document.getElementById('cris-delete-account');
    var card = document.querySelector('.user-profile-container');
    if (del && card && card.parentElement && del.previousElementSibling !== card) {
      card.parentElement.insertBefore(del, card.nextSibling);
    }
  }, 1500);
})();



/* Nome inteiro no perfil */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:700px){.user-profile-info input{font-size:.95rem!important}}';
  document.head.appendChild(st);
})();


/* Perfil bonito sem glitch: CSS puro, sem intervalo */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:900px){html,body{overflow-x:hidden!important;max-width:100vw!important}img{max-width:100%!important}'
    + '.user-profile-info input{font-size:.75rem!important;width:100%!important;box-sizing:border-box!important}.tier-picture{width:3rem!important}.profile-picture-container .profile-picture{width:7.5rem!important;height:auto!important;max-height:11rem!important;object-fit:contain!important;border-radius:.5rem!important}.button-container{display:grid!important;grid-template-columns:2fr 1fr!important;gap:.4rem!important;padding:0 .8rem!important;box-sizing:border-box!important}.toggle-button-container{display:grid!important;grid-template-columns:1fr 1fr!important;gap:.4rem!important;width:100%!important;min-width:0!important}.button-container>*{min-width:0!important}.button-container button{width:100%!important;min-width:0!important;height:auto!important;min-height:2.6rem!important;font-size:.62rem!important;line-height:1.15!important;padding:.45rem .3rem!important;white-space:normal!important;margin:0!important}'
    + '}';
  document.head.appendChild(st);
})();

/* Dropdown conta bonito no mobile */
(function () {
  var st = document.createElement('style');
  st.textContent = '@media (max-width:900px){.dropdown-container{width:15rem!important;max-width:88vw!important;padding:.3rem!important}.dropdown-container .button-container{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start!important;gap:.55rem!important;padding:.35rem .45rem!important;grid-template-columns:none!important}.dropdown-container .button-container>*{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start!important;gap:.7rem!important;padding:.3rem .5rem!important}.dropdown-container .button-container>*>*{flex:0 0 auto!important}.dropdown-container button{width:auto!important;text-align:left!important;font-size:.95rem!important}}';
  document.head.appendChild(st);
})();

/* Notificações do admin + link Admin */
(function () {
  var style = document.createElement('style');
  style.textContent = '.notification-number,.notification-number-button-2{display:none!important}.cris-notif-badge{background:#e11d63;color:#fff;border-radius:999px;min-width:1.4rem;height:1.4rem;display:inline-flex;align-items:center;justify-content:center;font-size:.8rem;font-weight:700;margin-left:.4rem;padding:0 .3rem}';
  document.head.appendChild(style);
  function readIds(){ try{return JSON.parse(localStorage.getItem('cris-notif-read')||'[]')}catch(e){return[]} }
  function markRead(ids){ localStorage.setItem('cris-notif-read',JSON.stringify(ids)); }
  async function fetchNotifs(){ try{var r=await fetch('/api/notifications');var j=await r.json();return j.notifications||[]}catch(e){return[]} }
  async function updateBadge(){
    if(document.hidden) return;
    var list=await fetchNotifs(), read=readIds();
    var unread=list.filter(function(n){return read.indexOf(n.id)<0}).length;
    document.querySelectorAll('.cris-notif-badge').forEach(function(b){b.remove()});
    if(!unread) return;
    document.querySelectorAll('button').forEach(function(b){
      if(b.textContent.trim()==='Notificações'){
        var s=document.createElement('span');s.className='cris-notif-badge';s.textContent=unread;b.appendChild(s);
      }
    });
  }
  async function openNotifs(){
    var list=await fetchNotifs();
    var ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:99999;display:grid;place-items:center;padding:1rem;box-sizing:border-box';
    var box=document.createElement('div');
    box.style.cssText='background:#15120f;border:1px solid #453d31;border-radius:4px;max-width:560px;width:100%;max-height:85dvh;overflow:auto;padding:1.2rem;color:#eee;box-sizing:border-box';
    var h='<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Novidades</h2><button id="cn-x" style="background:none;border:0;color:#fff;font-size:1.4rem;cursor:pointer">✕</button></div>';
    if(!list.length) h+='<p style="color:#a99d88">Nenhuma notificação por enquanto.</p>';
    list.forEach(function(n){
      var d=document.createElement('div');d.style.cssText='border:1px solid #2e2a23;border-radius:4px;padding:.9rem;margin-top:.8rem';
      var t=document.createElement('b');t.textContent=n.title;
      var b=document.createElement('div');b.style.cssText='color:#ece5d8;margin-top:.3rem;white-space:pre-wrap';b.textContent=n.body||'';
      var dt=document.createElement('small');dt.style.color='#9c8f7a';dt.textContent=new Date(n.createdAt).toLocaleString('pt-BR');
      d.appendChild(t);d.appendChild(b);d.appendChild(dt);box.appendChild(d);
    });
    box.insertAdjacentHTML('afterbegin',h);
    ov.appendChild(box);document.body.appendChild(ov);
    markRead(list.map(function(n){return n.id}));
    function close(){ov.remove();updateBadge()}
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    box.querySelector('#cn-x').addEventListener('click',close);
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest('button');
    if(b && b.textContent.trim().replace(/\d+$/,'').trim()==='Notificações'){
      e.preventDefault();e.stopPropagation();openNotifs();
    }
  },true);
  /* selo do papel (Mestre/Jogador) + Escudo do Mestre no dropdown;
   * link Admin só pra conta admin */
  fetch('/api/admin/me').then(function(r){return r.json()}).then(function(j){
    if(j.role){
      setInterval(function(){
        document.querySelectorAll('.dropdown-container .button-container').forEach(function(row){
          if(!row.textContent.includes('Desconectar')) return;
          var box=row.parentNode;
          if(!box.querySelector('#cris-papel-selo')){
            var selo=document.createElement('div');selo.id='cris-papel-selo';
            selo.textContent=j.role==='mestre'?'★ Mestre':'Jogador';
            selo.style.cssText='display:inline-block;margin:.35rem .5rem .15rem;padding:.14rem .6rem;border-radius:2px;font-size:.72rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border:1px solid #453d31;'+(j.role==='mestre'?'background:rgba(176,138,79,.14);color:#c9a86a':'background:transparent;color:#a99d88');
            box.insertBefore(selo,box.firstChild);
          }
          /* Escudo do Mestre é por campanha (/escudo-do-mestre/:id):
           * atalho só pra mestre/admin, leva pra lista de campanhas */
          if(j.mestre && !document.getElementById('cris-escudo-link')){
            var clone=row.cloneNode(true);clone.id='cris-escudo-link';
            var btn=clone.querySelector('button');if(btn)btn.textContent='Escudo do Mestre';
            clone.addEventListener('click',function(){location.href='/campanhas'});
            box.insertBefore(clone,row);
          }
        });
      },800);
    }
    if(!j.admin) return;
    setInterval(function(){
      document.querySelectorAll('.dropdown-container .button-container').forEach(function(row){
        if(row.textContent.includes('Desconectar') && !document.getElementById('cris-admin-link')){
          var clone=row.cloneNode(true);clone.id='cris-admin-link';
          var btn=clone.querySelector('button');if(btn)btn.textContent='Admin';
          clone.addEventListener('click',function(){location.href='/__cris/admin'});
          row.parentNode.insertBefore(clone,row);
        }
      });
    },800);
  }).catch(function(){});
  setInterval(updateBadge,3000);updateBadge();
})();


/* Avisos do admin + contador real + limpeza de cache antigo */
(function () {
  try {
    if (!localStorage.getItem('cris-cache-v59') && window.caches) {
      localStorage.setItem('cris-cache-v59','1');
      caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k)}))}).then(function(){location.reload()});
      return;
    }
  } catch(e) {}
  function cleanBadges(){
    document.querySelectorAll('.notification-number,.notification-number-button-2').forEach(function(el){ el.style.display='none'; el.textContent=''; });
  }
  setInterval(cleanBadges, 800); cleanBadges();
  fetch('/api/banner').then(function(r){return r.json()}).then(function(j){
    var list=j.banners||[];
    if(!list.length) return;
    var wrap=document.createElement('div');
    wrap.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(5.8rem + env(safe-area-inset-bottom));z-index:9998;display:flex;flex-direction:column;gap:.4rem;align-items:center;width:max-content;max-width:94vw';
    var dispensados=[];
    try{dispensados=JSON.parse(localStorage.getItem('cris-banners-dismiss')||'[]')}catch(e){}
    list.filter(function(b){return dispensados.indexOf(b.id||b.text)<0}).slice(0,2).forEach(function(b){
      var d=document.createElement('div');
      d.style.cssText='background:#1b1813;color:#ece5d8;padding:.45rem .5rem .45rem .9rem;border:1px solid #453d31;border-left:3px solid #b08a4f;border-radius:3px;max-width:94vw;text-align:center;font-weight:600;font-size:.85rem;box-shadow:0 4px 16px rgba(0,0,0,.5);display:flex;gap:.5rem;align-items:center';
      var span=document.createElement('span'); span.textContent=b.text; d.appendChild(span);
      var x=document.createElement('button'); x.type='button'; x.textContent='✕'; x.setAttribute('aria-label','Dispensar aviso');
      x.style.cssText='background:transparent;color:#a99d88;border:1px solid #453d31;border-radius:3px;width:36px;height:36px;min-width:36px;cursor:pointer;font-weight:900';
      x.addEventListener('click',function(){
        try{var l=JSON.parse(localStorage.getItem('cris-banners-dismiss')||'[]');l.push(b.id||b.text);localStorage.setItem('cris-banners-dismiss',JSON.stringify(l.slice(-30)))}catch(e){}
        d.remove();
      });
      d.appendChild(x);
      wrap.appendChild(d);
    });
    document.body.appendChild(wrap);
  }).catch(function(){});
})();

(function(){var st=document.createElement('style');st.textContent='@media (max-width:900px){.dropdown-container{width:13.5rem!important;padding:.2rem!important}.dropdown-container .button-container{padding:.15rem .3rem!important;gap:.4rem!important}.dropdown-container button{font-size:.9rem!important}}';document.head.appendChild(st);})();

/* Aba Livros: biblioteca dos livros de Ordem Paranormal (conteúdo
 * compartilhado uid "livros-ordem"). Rota própria /livros (menu e
 * deep-link), renderizada em overlay sobre o app pra não mexer nas
 * rotas/abas existentes; clique numa entrada abre a ficha/detalhe
 * homebrew existente. Docs com hidden:true (admin) não aparecem. */
(function () {
  var BOOKS = [
    { key: 'regras', titulo: 'Livro de Regras', capa: '/img/livros/regras.jpg', descricao: 'O livro base do sistema: criação de agentes, regras de investigação e combate, rituais, itens e o Outro Lado. É daqui que saem as regras que a mesa usa em toda sessão.' },
    { key: 'sah', titulo: 'Sobrevivendo ao Horror', capa: '/img/livros/sah.jpg', descricao: 'Expansão de horror e sobrevivência: novas origens, trilhas e regras pra campanhas mais tensas, com criaturas e itens voltados ao medo de continuar vivo.' },
    { key: 'as01', titulo: 'Arquivos Secretos 01', capa: '/img/livros/as01.jpg', descricao: 'Dossiê de missão da Ordem envolvendo Agatha e os Transtornados. Traz ameaças, rituais e itens ligados ao caso, prontos pra usar ou adaptar na mesa.' },
    { key: 'as02', titulo: 'Arquivos Secretos 02', capa: '/img/livros/as02.jpg', descricao: 'Dossiê ligado ao Hexatombe e aos Mascarados, com fauna paranormal, assassinos e rituais do Labirinto. Um dos volumes mais cheios de conteúdo jogável.' },
    { key: 'as03', titulo: 'Arquivos Secretos 03', capa: '/img/livros/as03.jpg', descricao: 'Dossiê com Psikolera, Couraças e Pássaros, cheio de aliados e fichas de pessoas. Bom pra povoar a campanha com NPCs e reforços pra equipe.' },
    { key: 'as04', titulo: 'Arquivos Secretos 04', capa: '/img/livros/as04.jpg', descricao: 'Dossiê do Anfitrião e das Regras Caóticas, com ameaças que mudam de forma e crescem de perigo. Poucas fichas, mas bem diferentes do comum.' },
    { key: 'as05', titulo: 'Arquivos Secretos 05', capa: '/img/livros/as05.jpg', descricao: 'Dossiê da Transmissão e da TV Varminho: o paranormal invadindo telas e sinais. Criaturas, perigos e itens com clima de mídia assombrada.' },
    { key: 'as06', titulo: 'Arquivos Secretos 06', capa: '/img/livros/as06.jpg', descricao: 'Dossiê da Panacea, com ameaças experimentais de altíssimo perigo e elementos misturados. Material pra campanhas avançadas e chefes de arco.' },
    { key: 'as07', titulo: 'Arquivos Secretos 07', capa: '/img/livros/as07.jpg', descricao: 'Dossiê dos Vampyrus, com vampirismo, formas mais poderosas e itens amaldiçoados. Pra mesas que querem o Sangue no centro da história.' },
    { key: 'as09', titulo: 'Arquivos Secretos 09', capa: '/img/livros/as09.jpg', descricao: 'Dossiê dos Hell Hunters, com membros que podem virar aliados, drones e equipamentos de caça. Ótimo pra dar apoio (ou rivalidade) à equipe.' },
    { key: 'vendeta', titulo: 'Vendeta Oculta', capa: '/img/livros/vendeta.jpg', descricao: 'Aventura pronta de investigação e vingança, com NPCs, itens e aliados próprios. Descrições aqui são sem spoiler: o mestre decide o que revelar.' }
  ];
  var TIPOS = [
    { key: 'criaturas', label: 'Criaturas', col: 'homebrewCreatures', rota: '/homebrews/ameacas/' },
    { key: 'poderes', label: 'Poderes', col: 'homebrewPowers', rota: '/homebrews/habilidade/' },
    { key: 'rituais', label: 'Rituais', col: 'homebrewRituals', rota: '/homebrews/ritual/' },
    { key: 'itens', label: 'Itens', col: 'homebrewItems', rota: '/homebrews/item/' }
  ];
  /* Seções de arquivos além da estante (manifesto /__cris/livros/arquivos.json) */
  var SECOES = [
    { key: 'estante', label: 'Estante' },
    { key: 'fichas', label: 'Fichas' },
    { key: 'extras', label: 'Extras' },
    { key: 'playtest', label: 'Playtest' },
    { key: 'hqs', label: 'HQs' },
    { key: 'guia-errata', label: 'Guia & Errata' }
  ];
  var cache = null; /* {bookKey: {tipoKey: [docs]}} */
  var ocultos = null; /* admin: {livros:Set, elementos:Set} — jogador não recebe os docs (servidor filtra) */
  var arquivos = null; /* null = manifesto ainda não chegou; [] = vazio/indisponível */
  var permissoes = null; /* permissões deste player (manifesto); null = tudo liberado */
  var arquivosPromise = null;
  var galerias = {}; /* extraId -> galeria do ZIP (ou 'carregando'/'erro') */
  var estado = { livro: null, tipo: 'todos', q: '', secao: 'estante', extra: null };

  function livroDoId(id) {
    id = String(id || '');
    if (/^livro-sah-/.test(id)) return 'sah';
    if (/^livro-vendeta-/.test(id)) return 'vendeta';
    var m = id.match(/^livro-as(\d\d)-/);
    if (m) return 'as' + m[1];
    if (/^livro-/.test(id)) return 'regras';
    return null;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function textoPlano(html) {
    var d = document.createElement('div');
    d.innerHTML = String(html || '');
    return (d.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function meta(tipo, d) {
    var partes = [];
    if (tipo === 'criaturas') {
      if (d.vd != null && d.vd !== '') partes.push('VD ' + d.vd);
      if (d.element && d.element !== 'nenhum') partes.push(d.element);
      if (d.creatureType) partes.push(d.creatureType);
    } else if (tipo === 'rituais') {
      if (d.circle) partes.push(d.circle + 'º círculo');
      if (d.element) partes.push(d.element);
      if (d.execution) partes.push(d.execution);
    } else if (tipo === 'itens') {
      var tipos = { weapon: 'Arma', armor: 'Proteção', equipment: 'Equipamento', cursed: 'Item amaldiçoado', general: 'Item geral' };
      if (d.itemType) partes.push(tipos[d.itemType] || d.itemType);
      if (d.damage) partes.push(d.damage);
      if (d.category != null && d.category !== '') partes.push('Cat. ' + d.category);
    } else if (tipo === 'poderes') {
      var t = textoPlano(d.description);
      if (t) partes.push(t.length > 90 ? t.slice(0, 90) + '…' : t);
    }
    return partes.join(' · ');
  }

  /* ---- arquivos (PDFs dos livros + seções) ----
   * Manifesto: GET /__cris/livros/arquivos.json
   *   { arquivos: [{ id, titulo, secao, livroId, tamanho, tipo, disponivel }] }
   * Download/abertura: GET /__cris/livros/arquivo/<id> (PDF do livro: <livroId>).
   * Defensivo: se o manifesto ainda não existir/falhar, a estante segue
   * normal, as seções mostram estado vazio e o botão de PDF fica ativo
   * (só desabilita quando o manifesto diz disponivel:false). */
  function secaoKey(s) {
    var n = semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!n) return '';
    if (n.indexOf('ficha') === 0) return 'fichas';
    if (n.indexOf('extra') === 0) return 'extras';
    if (n.replace(/-/g, '').indexOf('playtest') === 0) return 'playtest';
    if (n === 'hq' || n === 'hqs' || n.indexOf('quadrinho') === 0) return 'hqs';
    if (n.indexOf('guia') >= 0 || n.indexOf('errata') >= 0) return 'guia-errata';
    return n; /* ex.: 'livros' (PDFs da estante) ou seção desconhecida */
  }
  function ehSecaoArquivo(key) {
    return SECOES.some(function (s) { return s.key === key && key !== 'estante'; });
  }
  function formatarTamanho(t) {
    if (t == null || t === '') return '';
    var n = typeof t === 'number' ? t : (/^[\d.,]+$/.test(String(t).trim())
      ? parseFloat(String(t).replace(',', '.')) : NaN);
    if (!isFinite(n) || n < 0) return String(t); /* já vem formatado do servidor */
    var un = ['B', 'KB', 'MB', 'GB'], i = 0;
    while (n >= 1024 && i < un.length - 1) { n /= 1024; i++; }
    var txt = i === 0 ? String(Math.round(n))
      : n.toFixed(n >= 100 ? 0 : 1).replace('.', ',').replace(/,0$/, '');
    return txt + ' ' + un[i];
  }
  function formatarTipo(t) {
    if (!t) return '';
    var s = String(t).trim();
    if (s.indexOf('/') >= 0) s = s.split('/').pop(); /* application/pdf -> pdf */
    s = s.replace(/^(x-|vnd\.)/, '').split(';')[0].trim();
    var mapa = { jpeg: 'JPG', 'octet-stream': 'Arquivo', plain: 'TXT' };
    s = mapa[s.toLowerCase()] || s;
    return s.length > 12 ? s.slice(0, 12).toUpperCase() : s.toUpperCase();
  }
  function carregarArquivos() {
    if (arquivosPromise) return arquivosPromise;
    arquivosPromise = fetch('/__cris/livros/arquivos.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.permissoes) permissoes = j.permissoes;
        var lista = Array.isArray(j) ? j : (j && (j.arquivos || j.files)) || [];
        arquivos = lista.filter(function (a) { return a && a.id != null && a.id !== ''; });
      })
      .catch(function () { arquivos = []; })
      .then(function () {
        /* atualiza a tela se já estiver aberta (botão de PDF, contagens) */
        var ov = document.getElementById('cris-livros');
        if (ov && cache) render(ov);
        return arquivos;
      });
    return arquivosPromise;
  }
  /* Entrada do manifesto referente ao PDF de um livro da estante (ou null).
   * Não confunde com arquivo de seção que só referencia o livro (livroId). */
  function arquivoDoLivro(key) {
    if (!arquivos) return null;
    var melhor = null, melhorNota = -1;
    arquivos.forEach(function (a) {
      if (a.livroId !== key && a.id !== key) return;
      var sec = secaoKey(a.secao);
      var ehPdf = formatarTipo(a.tipo) === 'PDF';
      var nota = -1;
      if (sec === 'livro' || sec === 'livros' || sec === 'pdf' || sec === 'pdfs' || sec === 'estante') nota = 4;
      else if (a.id === key) nota = 3;
      else if (ehPdf && !ehSecaoArquivo(sec)) nota = 2;
      if (nota > melhorNota) { melhorNota = nota; melhor = a; }
    });
    return melhorNota >= 0 ? melhor : null;
  }
  function arquivosDaSecao(key) {
    if (!arquivos) return [];
    return arquivos.filter(function (a) { return secaoKey(a.secao) === key; })
      .sort(function (a, b) {
        return String(a.titulo || a.id).localeCompare(String(b.titulo || b.id), 'pt-BR');
      });
  }

  function carregar() {
    if (cache) return Promise.resolve(cache);
    var dados = {};
    BOOKS.forEach(function (b) {
      dados[b.key] = {};
      TIPOS.forEach(function (t) { dados[b.key][t.key] = []; });
    });
    var visibilidade = fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (sess) {
        if (!sess || !sess.user || !sess.user.admin) return null; /* nao-admin nao chama endpoint admin */
        return fetch('/api/admin/homebrew-visibility', { credentials: 'same-origin' })
          .then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (j) {
        if (j) ocultos = { livros: new Set(j.hiddenBooks || []), elementos: new Set(j.hiddenHomebrew || []) };
      }).catch(function () {});
    return Promise.all([visibilidade].concat(TIPOS.map(function (t) {
      return fetch('/api/fs/query', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection: t.col, filters: [{ field: 'uid', op: '==', value: 'livros-ordem' }] })
      }).then(function (r) { return r.json(); }).then(function (j) {
        (j.docs || []).forEach(function (doc) {
          var d = doc.data || {};
          if (d.hidden === true) return; /* oculto pelo admin */
          var id = d.id || String(doc.path || '').split('/')[1] || '';
          var livro = livroDoId(id);
          if (!livro || !dados[livro]) return;
          d.id = id;
          dados[livro][t.key].push(d);
        });
      });
    }))).then(function () {
      BOOKS.forEach(function (b) {
        TIPOS.forEach(function (t) {
          dados[b.key][t.key].sort(function (a, b2) {
            return String(a.name || '').localeCompare(String(b2.name || ''), 'pt-BR');
          });
        });
      });
      cache = dados;
      return dados;
    });
  }
  function livrosVisiveis() {
    var negados = (permissoes && permissoes.deniedBooks) || [];
    return BOOKS.filter(function (b) { return negados.indexOf(b.key) < 0; });
  }
  function secoesVisiveis() {
    var negadas = (permissoes && permissoes.deniedSections) || [];
    return SECOES.filter(function (s) { return s.key === 'estante' || negadas.indexOf(s.key) < 0; });
  }
  function totalLivro(b) {
    return TIPOS.reduce(function (s, t) { return s + cache[b.key][t.key].length; }, 0);
  }

  var CSS = `
  #cris-livros{
    --cl-bg:#0b0912; --cl-card:#171126; --cl-card2:#1d1533;
    --cl-borda:#342452; --cl-borda-forte:#5b3a99;
    --cl-texto:#f4efff; --cl-suave:#c9bce8;
    --cl-energia:#7a5aa6; --cl-energia-esc:#4a3866;
    --cl-conhecimento:#e8b64c; --cl-sangue:#c62f45;
    --cl-morte:#8f8aa3; --cl-medo:#f5f1e6;
    --cl-top-h:190px; /* altura real do header, medida no JS da busca PDF */
    position:fixed; inset:0; z-index:9996; isolation:isolate;
    background:
      radial-gradient(90% 45% at 85% -5%, rgba(163,71,255,.22), transparent 60%),
      radial-gradient(70% 40% at 0% 0%, rgba(198,47,69,.13), transparent 55%),
      radial-gradient(80% 50% at 50% 115%, rgba(232,182,76,.10), transparent 60%),
      linear-gradient(180deg,#120d1e 0%,var(--cl-bg) 45%);
    color:var(--cl-texto); overflow-y:auto; -webkit-overflow-scrolling:touch;
    font-family:inherit; -webkit-tap-highlight-color:transparent;
  }
  #cris-livros *{box-sizing:border-box}
  /* sigilo: anel de marcas em CSS puro, atrás de tudo, sem capturar toque */
  #cris-livros::before{
    content:""; position:fixed; z-index:0; pointer-events:none;
    width:min(80vw,560px); aspect-ratio:1; border-radius:50%;
    right:max(-190px,-24vw); top:calc(env(safe-area-inset-top,0px) - 120px);
    border:1px solid rgba(163,71,255,.20);
    background:repeating-conic-gradient(from 0deg,
      rgba(232,182,76,.28) 0deg 1deg, transparent 1deg 10deg);
    -webkit-mask:radial-gradient(closest-side,transparent 76%,#000 77%,#000 93%,transparent 94%);
            mask:radial-gradient(closest-side,transparent 76%,#000 77%,#000 93%,transparent 94%);
    opacity:.55; animation:cl-girar 160s linear infinite;
  }
  #cris-livros::after{
    content:""; position:fixed; z-index:0; pointer-events:none;
    width:340px; aspect-ratio:1; border-radius:50%;
    left:-150px; bottom:-150px;
    border:1px solid rgba(198,47,69,.18);
    background:repeating-conic-gradient(from 12deg,
      rgba(163,71,255,.22) 0deg 1deg, transparent 1deg 15deg);
    -webkit-mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 90%,transparent 91%);
            mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 90%,transparent 91%);
    opacity:.5;
  }
  @keyframes cl-girar{to{transform:rotate(360deg)}}
  #cris-livros button:focus-visible,
  #cris-livros a:focus-visible,
  #cris-livros input:focus-visible{
    outline:2px solid var(--cl-conhecimento); outline-offset:2px;
  }
  .cl-wrap{
    position:relative; z-index:1; max-width:1180px; margin:0 auto;
    padding:0 1rem calc(6.5rem + env(safe-area-inset-bottom,0px));
  }
  
  /* ---------- header ---------- */
  .cl-top{
    position:sticky; top:0; z-index:3; margin:0 -1rem;
    padding:calc(.85rem + env(safe-area-inset-top,0px)) 1rem .75rem;
    background:linear-gradient(180deg,rgba(18,13,30,.97),rgba(11,9,18,.92));
    -webkit-backdrop-filter:blur(14px) saturate(1.25);
            backdrop-filter:blur(14px) saturate(1.25);
    border-bottom:1px solid var(--cl-borda);
    box-shadow:0 14px 34px rgba(0,0,0,.38);
  }
  .cl-top::after{ /* fio dos cinco elementos */
    content:""; position:absolute; left:0; right:0; bottom:-1px; height:2px;
    background:linear-gradient(90deg,var(--cl-sangue),var(--cl-conhecimento),
      var(--cl-energia),var(--cl-morte),var(--cl-medo));
    opacity:.8;
  }
  .cl-top-row{display:flex; align-items:center; gap:.7rem}
  .cl-btn{
    min-height:44px; padding:.55rem 1rem; flex:none; cursor:pointer;
    background:rgba(29,21,51,.85); color:#e3ccff;
    border:1px solid var(--cl-borda-forte); border-radius:999px;
    font:inherit; font-size:.9rem; font-weight:700;
  }
  .cl-btn:active{background:var(--cl-energia-esc); color:#fff}
  .cl-titulo{flex:1; min-width:0}
  .cl-titulo h1{
    margin:0; font-size:clamp(1.3rem,5.6vw,1.9rem); line-height:1.12;
    font-weight:800; letter-spacing:.01em; overflow-wrap:anywhere;
  }
  .cl-titulo h1::before{
    content:"◆ "; color:var(--cl-conhecimento); font-size:.62em;
    vertical-align:.28em;
  }
  .cl-titulo p{margin:.2rem 0 0; color:var(--cl-suave); font-size:.85rem; line-height:1.35}
  .cl-busca{
    width:100%; height:52px; margin-top:.75rem;
    padding:.8rem 1rem .8rem 2.8rem; border-radius:14px;
    border:1px solid var(--cl-borda); color:#fff; font-size:1rem; outline:none;
    background-color:rgba(23,17,38,.94);
    background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23c9bce8' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E");
    background-repeat:no-repeat; background-position:1rem center; background-size:20px;
  }
  .cl-busca::placeholder{color:#9d8fc4}
  .cl-busca:focus{
    border-color:var(--cl-energia);
    box-shadow:0 0 0 3px rgba(163,71,255,.28);
  }
  
  /* ---------- chips (seções + tipos) ---------- */
  .cl-chips{
    display:flex; gap:.5rem; margin-top:.65rem; padding:.15rem .1rem .35rem;
    overflow-x:auto; scrollbar-width:none; scroll-snap-type:x proximity;
  }
  .cl-chips::-webkit-scrollbar{display:none}
  .cl-chip{
    flex:none; min-height:44px; padding:.55rem 1rem; cursor:pointer;
    scroll-snap-align:start; white-space:nowrap;
    background:rgba(23,17,38,.9); color:#d8c8ff;
    border:1px solid var(--cl-borda); border-radius:999px;
    font:inherit; font-size:.9rem; font-weight:650;
    transition:border-color .15s, background .15s, transform .15s;
  }
  .cl-chip:active{transform:scale(.97)}
  .cl-chip.ativo{
    background:linear-gradient(135deg,var(--cl-energia-esc),var(--cl-energia));
    border-color:#c07dff; color:#fff;
    box-shadow:0 6px 18px rgba(122,31,169,.45);
  }
  /* seções em dourado (Conhecimento) pra diferenciar dos tipos em roxo */
  .cl-secoes .cl-chip{
    font-size:.84rem; letter-spacing:.05em; text-transform:uppercase;
  }
  .cl-secoes .cl-chip.ativo{
    background:linear-gradient(135deg,#f0c66d,#d99a2b);
    border-color:#ffe1a0; color:#221503;
    box-shadow:0 6px 18px rgba(217,154,43,.35);
  }
  @media (max-width:700px){
    .cl-chips{
      -webkit-mask-image:linear-gradient(90deg,#000 92%,transparent);
              mask-image:linear-gradient(90deg,#000 92%,transparent);
    }
  }
  
  /* ---------- estante: cards de capa ---------- */
  .cl-grid{display:grid; grid-template-columns:repeat(2,1fr); gap:1rem; margin-top:1.25rem}
  @media (min-width:700px){.cl-grid{grid-template-columns:repeat(3,1fr)}}
  @media (min-width:1000px){.cl-grid{grid-template-columns:repeat(4,1fr)}}
  .cl-livro{
    position:relative; display:flex; flex-direction:column; width:100%;
    padding:0; overflow:hidden; cursor:pointer; text-align:left;
    background:linear-gradient(180deg,var(--cl-card2),var(--cl-card));
    border:1px solid var(--cl-borda); border-radius:18px; color:var(--cl-texto);
    font:inherit; box-shadow:0 12px 30px rgba(0,0,0,.38);
    transition:transform .18s ease, border-color .18s ease, box-shadow .18s ease;
  }
  .cl-livro::before{ /* lombada */
    content:""; position:absolute; z-index:2; inset:0 auto 0 0; width:4px;
    background:linear-gradient(180deg,var(--cl-sangue),var(--cl-conhecimento),var(--cl-energia));
    opacity:.75;
  }
  .cl-livro:active{transform:scale(.99); border-color:var(--cl-energia)}
  .cl-livro img{
    width:100%; aspect-ratio:444/596; object-fit:cover; display:block;
    background:var(--cl-card2); border-bottom:1px solid var(--cl-borda);
    transition:transform .25s ease;
  }
  .cl-livro-info{
    display:flex; flex-direction:column; gap:.35rem; flex:1;
    padding:.8rem .9rem 1rem;
  }
  .cl-livro-info b{font-size:1.02rem; line-height:1.25}
  .cl-livro-info span{color:var(--cl-suave); font-size:.8rem; line-height:1.5}
  .cl-livro-info .cl-total{
    align-self:flex-start; margin-top:auto; padding:.18rem .6rem;
    background:rgba(163,71,255,.18); color:#e3ccff;
    border:1px solid rgba(163,71,255,.5); border-radius:999px;
    font-size:.75rem; font-weight:750;
  }
  @media (hover:hover){
    .cl-livro:hover{
      transform:translateY(-4px); border-color:var(--cl-borda-forte);
      box-shadow:0 18px 40px rgba(0,0,0,.5),0 0 0 1px rgba(163,71,255,.25);
    }
    .cl-livro:hover img{transform:scale(1.03)}
    .cl-item:hover{border-color:var(--cl-borda-forte); transform:translateX(2px)}
    .cl-btn:hover,.cl-chip:hover{border-color:var(--cl-energia)}
  }
  
  /* ---------- listas de entradas ---------- */
  .cl-grupo{margin-top:1.6rem}
  .cl-grupo h2{
    display:flex; align-items:center; gap:.7rem; margin:0 0 .65rem;
    font-size:.92rem; letter-spacing:.12em; text-transform:uppercase; color:#e9e2ff;
  }
  .cl-grupo h2::before{content:"◆"; color:var(--cl-conhecimento); font-size:.65em}
  .cl-grupo h2::after{
    content:""; flex:1; height:1px;
    background:linear-gradient(90deg,var(--cl-borda-forte),transparent);
  }
  .cl-item{
    display:flex; align-items:center; gap:.7rem; width:100%; min-height:56px;
    text-align:left; cursor:pointer; font:inherit; color:var(--cl-texto);
    background:linear-gradient(180deg,rgba(29,21,51,.75),rgba(20,15,34,.9));
    border:1px solid var(--cl-borda); border-radius:14px;
    padding:.85rem 1rem; margin-bottom:.55rem;
    transition:transform .15s ease, border-color .15s ease, background .15s ease;
  }
  .cl-item:active{border-color:var(--cl-energia); background:#1d1433}
  .cl-item-txt{flex:1; min-width:0}
  .cl-item-txt b{display:block; font-size:.98rem; line-height:1.3}
  .cl-item-txt span{
    display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;
    overflow:hidden; color:var(--cl-suave); font-size:.82rem;
    line-height:1.45; margin-top:.15rem;
  }
  .cl-seta{color:var(--cl-energia); font-size:1.35rem; flex:none}
  .cl-vazio{
    margin-top:1.25rem; padding:2.5rem 1.25rem; text-align:center;
    color:var(--cl-suave); line-height:1.65;
    background:rgba(23,17,38,.55); border:1px dashed var(--cl-borda-forte);
    border-radius:16px;
  }
  .cl-oculto{
    display:inline-block; vertical-align:middle; margin-left:.3rem;
    padding:.1rem .55rem; border-radius:999px;
    background:rgba(198,47,69,.16); color:#ffb3c1;
    border:1px solid rgba(198,47,69,.55);
    font-size:.68rem; font-weight:750;
  }
  
  /* ---------- cabeçalho do livro / extra ---------- */
  .cl-cabeca{
    position:relative; overflow:hidden;
    display:flex; gap:1.1rem; align-items:stretch;
    margin-top:1.25rem; padding:1rem;
    background:linear-gradient(135deg,rgba(29,21,51,.92),rgba(18,13,30,.94));
    border:1px solid var(--cl-borda); border-radius:20px;
    box-shadow:0 16px 38px rgba(0,0,0,.42);
  }
  .cl-cabeca::before{ /* mini-sigilo no canto do dossiê */
    content:""; position:absolute; width:190px; aspect-ratio:1; border-radius:50%;
    right:-70px; top:-80px; pointer-events:none;
    border:1px solid rgba(163,71,255,.25);
    background:repeating-conic-gradient(from 0deg,
      rgba(232,182,76,.35) 0deg 1deg, transparent 1deg 12deg);
    -webkit-mask:radial-gradient(closest-side,transparent 70%,#000 71%,#000 92%,transparent 93%);
            mask:radial-gradient(closest-side,transparent 70%,#000 71%,#000 92%,transparent 93%);
    opacity:.6;
  }
  .cl-cabeca img{
    width:118px; aspect-ratio:444/596; object-fit:cover; flex:none;
    align-self:flex-start; border-radius:12px;
    border:1px solid var(--cl-borda-forte);
    box-shadow:0 12px 28px rgba(0,0,0,.5);
  }
  .cl-cabeca-txt{
    position:relative; flex:1; min-width:0;
    display:flex; flex-direction:column; justify-content:flex-end; padding:.1rem 0;
  }
  .cl-cabeca h2{margin:0; font-size:clamp(1.3rem,5vw,1.7rem); line-height:1.15}
  .cl-cabeca p{margin:.35rem 0 0; color:var(--cl-suave); font-size:.85rem; line-height:1.5}
  .cl-cabeca p.cl-desc{color:#e9e2ff; font-size:.9rem; line-height:1.55; margin-top:.55rem}
  .cl-pdf-wrap{margin-bottom:auto; padding-bottom:.8rem}
  .cl-pdf-botoes{display:flex; flex-wrap:wrap; gap:.5rem}
  .cl-pdf{
    display:inline-flex; align-items:center; justify-content:center; gap:.45rem;
    min-height:44px; padding:.65rem 1.05rem; border-radius:999px;
    background:linear-gradient(135deg,var(--cl-energia-esc),var(--cl-energia));
    color:#fff; border:1px solid #c07dff; text-decoration:none;
    font:inherit; font-size:.92rem; font-weight:800; cursor:pointer;
    box-shadow:0 8px 22px rgba(122,31,169,.45);
  }
  .cl-pdf:active{filter:brightness(1.18)}
  .cl-pdf.baixar{
    background:rgba(29,21,51,.85); border-color:var(--cl-borda-forte);
    color:#d8c8ff; box-shadow:none;
  }
  .cl-pdf:disabled{
    background:#241d38; color:#8d7fb8; border-color:var(--cl-borda);
    box-shadow:none; cursor:not-allowed;
  }
  .cl-pdf-meta{display:block; color:var(--cl-suave); font-size:.78rem; margin-top:.45rem}
  
  /* ---------- arquivos, extras, galeria ---------- */
  .cl-arq{cursor:default}
  .cl-arq:active{border-color:var(--cl-borda); background:linear-gradient(180deg,rgba(29,21,51,.75),rgba(20,15,34,.9))}
  .cl-arq-acoes{display:flex; gap:.5rem; flex:none}
  .cl-btn-mini{
    display:inline-flex; align-items:center; justify-content:center;
    min-height:44px; padding:.6rem 1rem; border-radius:999px;
    background:rgba(29,21,51,.85); color:#d8c8ff;
    border:1px solid var(--cl-borda-forte); text-decoration:none;
    font-size:.88rem; font-weight:700; cursor:pointer;
  }
  .cl-btn-mini.primario{
    background:linear-gradient(135deg,var(--cl-energia-esc),var(--cl-energia));
    border-color:#c07dff; color:#fff;
  }
  .cl-btn-mini:active{filter:brightness(1.22)}
  .cl-btn-mini.desabilitado{opacity:.45; cursor:not-allowed}
  @media (max-width:560px){
    .cl-arq{flex-wrap:wrap}
    .cl-arq-acoes{width:100%}
    .cl-arq-acoes .cl-btn-mini{flex:1}
  }
  .cl-extra-card{cursor:pointer}
  .cl-extra-card.indisponivel{opacity:.55; cursor:not-allowed}
  .cl-pdf-card{cursor:default}
  .cl-pdf-card.indisponivel{opacity:.55}
  .cl-pdf-card .cl-arq-acoes{padding:0 .9rem 1rem}
  .cl-pdf-card .cl-arq-acoes .cl-btn-mini{flex:1}
  .cl-galeria-grid{display:grid; grid-template-columns:repeat(3,1fr); gap:.7rem; margin-bottom:.7rem}
  @media (min-width:700px){.cl-galeria-grid{grid-template-columns:repeat(4,1fr)}}
  @media (min-width:1000px){.cl-galeria-grid{grid-template-columns:repeat(5,1fr)}}
  .cl-thumb{
    display:block; overflow:hidden; text-decoration:none; color:var(--cl-texto);
    background:var(--cl-card); border:1px solid var(--cl-borda); border-radius:14px;
    transition:transform .15s ease, border-color .15s ease;
  }
  .cl-thumb:active{border-color:var(--cl-energia)}
  @media (hover:hover){.cl-thumb:hover{transform:translateY(-3px); border-color:var(--cl-borda-forte)}}
  .cl-thumb img{
    width:100%; aspect-ratio:1/1; object-fit:contain; display:block;
    background:repeating-conic-gradient(#1a1429 0% 25%,#120e1e 0% 50%) 0 0/18px 18px;
  }
  .cl-thumb span{
    display:block; padding:.55rem .65rem .65rem; font-size:.74rem; line-height:1.35;
    color:#e9e2ff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  }
  .cl-thumb span small{display:block; color:var(--cl-suave); font-size:.68rem; margin-top:.1rem}
  .cl-audio{width:100%; margin-top:.5rem; height:2.75rem; accent-color:var(--cl-energia)}
  .cl-arq-txt-audio{flex:1 1 100%; min-width:0}
  
  /* ---------- busca dentro dos PDFs (flutuante) ---------- */
  .cl-sr{
    position:absolute; width:1px; height:1px; margin:-1px; padding:0;
    overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; border:0;
  }
  .cl-pb-fab{
    position:fixed; z-index:6;
    right:calc(1rem + env(safe-area-inset-right,0px));
    bottom:calc(1rem + env(safe-area-inset-bottom,0px));
    display:inline-flex; align-items:center; gap:.55rem;
    min-height:52px; padding:.8rem 1.1rem; border-radius:999px;
    background:linear-gradient(135deg,var(--cl-energia-esc),var(--cl-energia));
    color:#fff; border:1px solid #c07dff; cursor:pointer;
    font:inherit; font-size:.95rem; font-weight:800;
    box-shadow:0 14px 34px rgba(0,0,0,.55),0 0 0 4px rgba(163,71,255,.16);
    transition:transform .15s ease, filter .15s ease;
  }
  .cl-pb-fab svg{width:20px; height:20px; flex:none}
  .cl-pb-fab:active{transform:scale(.97); filter:brightness(1.15)}
  .cl-pb-fab[hidden],.cl-pb-painel[hidden]{display:none}
  .cl-pb-painel{
    position:fixed; z-index:7; left:0; right:0; bottom:0;
    /* nunca sobe por cima do header/busca principal: --cl-top-h é medido no JS */
    max-height:min(68dvh, calc(100dvh - var(--cl-top-h) - .75rem));
    display:flex; flex-direction:column;
    padding:.55rem 1rem calc(1rem + env(safe-area-inset-bottom,0px));
    background:linear-gradient(180deg,#1e1536,#120d1e);
    border:1px solid var(--cl-borda-forte); border-bottom:0;
    border-radius:22px 22px 0 0;
    box-shadow:0 -20px 52px rgba(0,0,0,.6);
    animation:cl-pb-sobe .22s ease-out;
  }
  .cl-pb-painel::before{ /* alça do bottom-sheet */
    content:""; width:44px; height:5px; border-radius:999px;
    background:var(--cl-borda-forte); margin:.1rem auto .7rem; flex:none;
  }
  @keyframes cl-pb-sobe{from{transform:translateY(18px); opacity:.5}}
  .cl-pb-cabeca{display:flex; align-items:flex-start; gap:.8rem}
  .cl-pb-cabeca h2{margin:0; font-size:1.05rem; line-height:1.25}
  .cl-pb-cabeca h2::before{content:"◆ "; color:var(--cl-conhecimento); font-size:.62em; vertical-align:.28em}
  .cl-pb-cabeca p{margin:.2rem 0 0; color:var(--cl-suave); font-size:.82rem; line-height:1.45}
  .cl-pb-fechar{margin-left:auto; min-width:44px; padding:.55rem .8rem}
  .cl-pb-form{display:flex; gap:.5rem; margin-top:.8rem}
  .cl-pb-form .cl-busca{margin-top:0; flex:1; min-width:0}
  .cl-pb-form .cl-pdf{flex:none}
  .cl-pb-status{
    margin:.7rem 0 0; min-height:1.25em;
    color:var(--cl-suave); font-size:.85rem; line-height:1.45;
  }
  .cl-pb-resultados{
    list-style:none; margin:.6rem 0 0; padding:0 .1rem .25rem 0;
    display:grid; gap:.55rem; overflow-y:auto;
    overscroll-behavior:contain; -webkit-overflow-scrolling:touch;
  }
  .cl-pb-item a{
    display:block; padding:.8rem .9rem; text-decoration:none;
    color:var(--cl-texto); border-radius:14px;
    background:rgba(23,17,38,.85); border:1px solid var(--cl-borda);
    transition:border-color .15s ease, background .15s ease;
  }
  .cl-pb-item a:active{border-color:var(--cl-energia); background:#1d1433}
  @media (hover:hover){.cl-pb-item a:hover{border-color:var(--cl-borda-forte)}}
  .cl-pb-item-top{
    display:flex; align-items:baseline; justify-content:space-between; gap:.7rem;
  }
  .cl-pb-item-top b{font-size:.95rem; line-height:1.3}
  .cl-pb-pagina{
    flex:none; white-space:nowrap; padding:.16rem .6rem; border-radius:999px;
    background:rgba(232,182,76,.14); color:#ffd98a;
    border:1px solid rgba(232,182,76,.5);
    font-size:.75rem; font-weight:800;
  }
  .cl-pb-trecho{
    display:block; margin-top:.45rem;
    color:var(--cl-suave); font-size:.88rem; line-height:1.55;
    overflow-wrap:anywhere;
  }
  .cl-pb-trecho mark{
    background:rgba(232,182,76,.34); color:#fff;
    border-radius:3px; padding:0 .14em;
  }
  .cl-pb-sugestoes{display:flex; flex-wrap:wrap; gap:.45rem; margin-top:.7rem}
  .cl-pb-sugestoes .cl-chip{min-height:40px; padding:.45rem .85rem; font-size:.86rem}
  .cl-pb-resultados .cl-vazio{margin-top:0}
  .cl-pb-erro{
    border-color:rgba(198,47,69,.6); color:#ffb3c1;
    background:rgba(198,47,69,.12);
  }
  .cl-pb-skeleton{
    height:78px; border-radius:14px; border:1px solid var(--cl-borda);
    background:linear-gradient(100deg,var(--cl-card) 40%,var(--cl-card2) 50%,var(--cl-card) 60%);
    background-size:200% 100%; animation:cl-pb-brilho 1.2s linear infinite;
  }
  @keyframes cl-pb-brilho{to{background-position:-200% 0}}
  @media (min-width:700px){
    .cl-pb-fab{
      right:calc(1.25rem + env(safe-area-inset-right,0px));
      bottom:calc(1.25rem + env(safe-area-inset-bottom,0px));
    }
    .cl-pb-painel{
      left:auto; width:min(460px, calc(100vw - 2.5rem));
      right:calc(1.25rem + env(safe-area-inset-right,0px));
      bottom:calc(1.25rem + env(safe-area-inset-bottom,0px));
      border-bottom:1px solid var(--cl-borda-forte); border-radius:22px;
      padding-bottom:1rem;
    }
    .cl-pb-painel::before{display:none}
  }
  
  /* ---------- ajustes finos mobile (390px) ---------- */
  @media (max-width:480px){
    .cl-wrap{padding-left:.85rem; padding-right:.85rem}
    .cl-top{margin:0 -.85rem; padding-left:.85rem; padding-right:.85rem}
    .cl-grid{gap:.75rem}
    .cl-btn{padding:.55rem .8rem}
    .cl-cabeca{gap:.85rem; padding:.85rem}
    .cl-cabeca img{width:92px}
    .cl-pdf-botoes .cl-pdf{
      flex:1 1 auto; padding-left:.6rem; padding-right:.6rem; font-size:.88rem;
    }
    .cl-pb-fab{padding:.75rem 1rem; font-size:.92rem}
    .cl-pb-painel{padding-left:.85rem; padding-right:.85rem}
  }
  @media (prefers-reduced-motion:reduce){
    #cris-livros::before{animation:none}
    .cl-pb-painel,.cl-pb-skeleton{animation:none}
    #cris-livros *{transition:none !important}
  }
  `;

  /* Rota própria /livros: o servidor já entrega o index.html (SPA
   * fallback) e o overlay monta por cima. Abrir pelo menu empurra
   * /livros no histórico (voltar do navegador fecha e retorna à
   * página anterior); fechar no X/Esc faz o mesmo caminho. Deep-link
   * direto em /livros abre a estante; fechar aí vai pra home. */
  var rotaEmpurrada = false;
  function ehRotaLivros() {
    return location.pathname === '/livros' || location.pathname === '/livros/';
  }
  function fecharInterno() {
    var ov = document.getElementById('cris-livros');
    if (ov) ov.remove();
    document.documentElement.style.overflow = '';
    document.querySelectorAll('[data-cris-livros]').forEach(function (a) { a.classList.remove('link-border'); });
  }
  function fechar() {
    window.__crisLivrosFechando = Date.now();
    if (rotaEmpurrada) {
      rotaEmpurrada = false;
      history.back(); /* popstate fecha o overlay */
      /* se o voltar não sair de /livros (histórico estranho), fecha na mão */
      setTimeout(function () {
        if (document.getElementById('cris-livros') && ehRotaLivros()) {
          history.replaceState(null, '', '/');
          fecharInterno();
        }
      }, 350);
    } else if (ehRotaLivros()) {
      location.href = '/';
    } else {
      fecharInterno();
    }
  }

  function abrir() {
    if (document.getElementById('cris-livros')) return;
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.user) { location.href = '/__cris/login?return=' + encodeURIComponent('/livros'); return; }
        montar();
      })
      .catch(montar);
  }

  function ligarBuscaPdf(ov) {
    var fab = ov.querySelector('#cl-pb-fab');
    var painel = ov.querySelector('#cl-pb-painel');
    var form = ov.querySelector('#cl-pb-form');
    var input = ov.querySelector('#cl-pb-input');
    var status = ov.querySelector('#cl-pb-status');
    var lista = ov.querySelector('#cl-pb-resultados');
    var timer = null, ctrl = null, seq = 0, cacheBusca = {};
    if (permissoes && permissoes.pdfs === false) fab.hidden = true;
  
    function medirHeader() { /* painel nunca cobre a busca principal */
      var top = ov.querySelector('.cl-top');
      if (top) ov.style.setProperty('--cl-top-h', top.offsetHeight + 'px');
    }
    function abrirPainel() {
      medirHeader();
      painel.hidden = false; fab.hidden = true;
      fab.setAttribute('aria-expanded', 'true');
      input.focus({ preventScroll: true });
    }
    function fecharPainel(devolverFoco) {
      painel.hidden = true;
      fab.hidden = !!(permissoes && permissoes.pdfs === false);
      fab.setAttribute('aria-expanded', 'false');
      if (ctrl) ctrl.abort();
      if (devolverFoco !== false) fab.focus({ preventScroll: true });
    }
    fab.addEventListener('click', abrirPainel);
    ov.querySelector('#cl-pb-fechar').addEventListener('click', function () { fecharPainel(); });
    /* Esc fecha só o painel; o handler atual (document) fecharia o overlay */
    ov.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !painel.hidden) { ev.stopPropagation(); fecharPainel(); }
    }, true);
    ov.querySelectorAll('#cl-pb-sugestoes .cl-chip').forEach(function (c) {
      c.addEventListener('click', function () {
        input.value = c.getAttribute('data-q'); buscar(input.value);
      });
    });
  
    function destacar(trecho, q) { /* escapa tudo, só o termo vira <mark> */
      var texto = String(trecho || ''), baixo = texto.toLowerCase();
      var alvo = q.toLowerCase(), out = '', i = 0, pos;
      while ((pos = baixo.indexOf(alvo, i)) >= 0) {
        out += esc(texto.slice(i, pos)) + '<mark>' +
          esc(texto.slice(pos, pos + alvo.length)) + '</mark>';
        i = pos + alvo.length;
      }
      return out + esc(texto.slice(i));
    }
    function mostrar(html, textoStatus) {
      lista.innerHTML = html;
      status.textContent = textoStatus || '';
    }
    function renderResultados(j, q) {
      var res = (j && j.resultados) || [];
      if (!res.length) {
        mostrar('<li class="cl-vazio">Nada nos PDFs para “' + esc(q) + '”.<br>' +
          'A busca é pelo texto exato — tente com ou sem acento, ou um termo mais curto.</li>',
          'Nenhum resultado para “' + q + '”.');
        return;
      }
      mostrar(res.map(function (r) {
        var pagina = parseInt(r.pagina, 10) || 1;
        return '<li class="cl-pb-item"><a href="/__cris/livros/arquivo/' +
          encodeURIComponent(r.id) + '#page=' + pagina +
          '" target="_blank" rel="noopener">' +
          '<span class="cl-pb-item-top"><b>' + esc(r.titulo) + '</b>' +
          '<span class="cl-pb-pagina">p. ' + pagina + ' do PDF</span></span>' +
          '<span class="cl-pb-trecho">' + destacar(r.trecho, q) + '</span></a></li>';
      }).join(''),
      res.length + (res.length === 1 ? ' resultado' : ' resultados') +
        ' para “' + q + '”' +
        (res.length >= 60 ? ' — limite da busca, refine o termo.' : ''));
    }
    function buscar(qBruto) {
      var q = String(qBruto || '').trim();
      if (q.length < 3) {
        if (ctrl) ctrl.abort();
        mostrar('', q ? 'Digite pelo menos 3 letras…' : '');
        return;
      }
      var chave = q.toLowerCase();
      if (cacheBusca[chave]) { renderResultados(cacheBusca[chave], q); return; }
      if (ctrl) ctrl.abort(); /* nunca duas buscas em paralelo */
      ctrl = window.AbortController ? new AbortController() : null;
      var meu = ++seq;
      painel.setAttribute('aria-busy', 'true');
      mostrar('<li class="cl-pb-skeleton" aria-hidden="true"></li>' +
        '<li class="cl-pb-skeleton" aria-hidden="true"></li>' +
        '<li class="cl-pb-skeleton" aria-hidden="true"></li>',
        'Procurando em todos os PDFs… a primeira busca pode demorar um pouco.');
      fetch('/__cris/livros/busca?q=' + encodeURIComponent(q), {
        credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        if (!r.ok) { var e = new Error('http'); e.status = r.status; throw e; }
        return r.json();
      }).then(function (j) {
        if (meu !== seq) return;
        cacheBusca[chave] = j;
        renderResultados(j, q);
      }).catch(function (e) {
        if (meu !== seq || (e && e.name === 'AbortError')) return;
        var msg = e && e.status === 401
          ? 'Sua sessão expirou. Recarregue a página e entre de novo.'
          : e && e.status === 403
            ? 'Você não tem acesso a essa busca.'
            : 'Não foi possível buscar agora. Confira a conexão e tente de novo.';
        mostrar('<li class="cl-vazio cl-pb-erro">' + esc(msg) + '</li>', msg);
      }).then(function () {
        if (meu === seq) painel.removeAttribute('aria-busy');
      });
    }
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { buscar(input.value); }, 450);
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); clearTimeout(timer); buscar(input.value);
    });
  }

  function montar() {
    if (document.getElementById('cris-livros')) return;
    if (!document.getElementById('cris-livros-css')) {
      var st = document.createElement('style');
      st.id = 'cris-livros-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    estado = { livro: null, tipo: 'todos', q: '', secao: 'estante', extra: null };
    var ov = document.createElement('div');
    ov.id = 'cris-livros';
    ov.innerHTML =
      '<div class="cl-wrap">' +
        '<div class="cl-top">' +
          '<div class="cl-top-row">' +
            '<button type="button" class="cl-btn" id="cl-voltar" style="display:none">← Livros</button>' +
            '<div class="cl-titulo"><h1 id="cl-h1">Livros</h1><p id="cl-sub">Ordem Paranormal — conteúdo da mesa</p></div>' +
            '<button type="button" class="cl-btn" id="cl-fechar" aria-label="Fechar">✕</button>' +
          '</div>' +
          '<div class="cl-chips cl-secoes" id="cl-secoes"></div>' +
          '<input class="cl-busca" id="cl-busca" type="search" placeholder="Buscar criatura, poder, ritual, item…" autocomplete="off">' +
          '<div class="cl-chips" id="cl-chips"></div>' +
        '</div>' +
        '<div id="cl-corpo"><div class="cl-vazio">Carregando a biblioteca…</div></div>' +
      '</div>' +
      /* ---- HTML: acrescentar no ov.innerHTML do montar(), após o .cl-wrap ---- */
      '<button type="button" class="cl-pb-fab" id="cl-pb-fab" ' +
        'aria-haspopup="dialog" aria-expanded="false" aria-controls="cl-pb-painel">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/>' +
        '<path d="m20 20-3.5-3.5"/></svg>Buscar nos PDFs</button>' +
      '<section class="cl-pb-painel" id="cl-pb-painel" role="dialog" aria-modal="false" ' +
        'aria-labelledby="cl-pb-titulo" hidden>' +
        '<div class="cl-pb-cabeca"><div>' +
          '<h2 id="cl-pb-titulo">Buscar nos PDFs</h2>' +
          '<p>Procura no texto de todos os PDFs que você pode ver.</p></div>' +
          '<button type="button" class="cl-btn cl-pb-fechar" id="cl-pb-fechar" ' +
            'aria-label="Fechar busca nos PDFs">✕</button></div>' +
        '<form class="cl-pb-form" id="cl-pb-form" role="search">' +
          '<label class="cl-sr" for="cl-pb-input">Termo nos PDFs</label>' +
          '<input class="cl-busca" id="cl-pb-input" type="search" autocomplete="off" ' +
            'enterkeyhint="search" placeholder="Ex.: ritual, sanidade, Outro Lado…">' +
          '<button type="submit" class="cl-pdf">Buscar</button></form>' +
        '<div class="cl-pb-sugestoes" id="cl-pb-sugestoes">' +
          '<button type="button" class="cl-chip" data-q="ritual">ritual</button>' +
          '<button type="button" class="cl-chip" data-q="sanidade">sanidade</button>' +
          '<button type="button" class="cl-chip" data-q="Outro Lado">Outro Lado</button></div>' +
        '<p class="cl-pb-status" id="cl-pb-status" aria-live="polite"></p>' +
        '<ul class="cl-pb-resultados" id="cl-pb-resultados"></ul>' +
      '</section>';;
    document.body.appendChild(ov);
    document.documentElement.style.overflow = 'hidden';
    document.querySelectorAll('[data-cris-livros]').forEach(function (a) { a.classList.add('link-border'); });
    ov.querySelector('#cl-fechar').addEventListener('click', fechar);
    ov.querySelector('#cl-voltar').addEventListener('click', function () {
      if (estado.extra) { estado.extra = null; } /* galeria -> seção do extra */
      else { estado.livro = null; estado.secao = 'estante'; }
      estado.tipo = 'todos'; estado.q = '';
      ov.querySelector('#cl-busca').value = '';
      ov.scrollTop = 0;
      render(ov);
    });
    var busca = ov.querySelector('#cl-busca');
    busca.addEventListener('input', function () { estado.q = busca.value; renderCorpo(ov); });
    ligarBuscaPdf(ov);
    carregarArquivos(); /* em paralelo; ao chegar, render() atualiza a tela */
    carregar().then(function () { render(ov); }).catch(function () {
      ov.querySelector('#cl-corpo').innerHTML = '<div class="cl-vazio">Não foi possível carregar os livros.<br>Confira a conexão e tente de novo.</div>';
    });
  }

  function extraAberto() {
    if (!estado.extra || !arquivos) return null;
    return arquivos.filter(function (a) { return a.id === estado.extra; })[0] || null;
  }
  function render(ov) {
    var pbFab = ov.querySelector('#cl-pb-fab');
    var pbPainel = ov.querySelector('#cl-pb-painel');
    if (pbFab) pbFab.hidden = !!(permissoes && permissoes.pdfs === false) || !!(pbPainel && !pbPainel.hidden);
    var livro = BOOKS.filter(function (b) { return b.key === estado.livro; })[0];
    var secao = SECOES.filter(function (s) { return s.key === estado.secao; })[0] || SECOES[0];
    var extra = extraAberto();
    var emArquivos = !livro && secao.key !== 'estante';
    ov.querySelector('#cl-voltar').style.display = (livro || emArquivos) ? '' : 'none';
    ov.querySelector('#cl-voltar').textContent = extra ? '← ' + secao.label : '← Livros';
    ov.querySelector('#cl-h1').textContent = livro ? livro.titulo
      : extra ? (extra.titulo || extra.id) : (emArquivos ? secao.label : 'Livros');
    var total = BOOKS.reduce(function (s, b) { return s + totalLivro(b); }, 0);
    ov.querySelector('#cl-sub').textContent = livro
      ? totalLivro(livro) + ' entradas neste livro'
      : extra
        ? (extra.extra ? extra.extra.total + ' arquivos neste extra' : 'extra da mesa')
        : emArquivos
          ? (arquivos ? arquivosDaSecao(secao.key).length + ' arquivos da mesa'
                      : 'arquivos da mesa')
          : total + ' entradas em ' + livrosVisiveis().filter(function (b) { return ocultos || totalLivro(b) > 0; }).length + ' livros';
    ov.querySelector('#cl-busca').placeholder = extra
      ? 'Buscar neste extra…'
      : emArquivos ? 'Buscar arquivo…' : 'Buscar criatura, poder, ritual, item…';
    /* chips de seção: Estante + arquivos (Fichas, Extras, Playtest, HQs, Guia & Errata) */
    var ativa = livro ? 'estante' : secao.key;
    ov.querySelector('#cl-secoes').innerHTML = secoesVisiveis().map(function (s) {
      var n = s.key === 'estante'
        ? livrosVisiveis().filter(function (b) { return ocultos || totalLivro(b) > 0; }).length
        : (arquivos ? arquivosDaSecao(s.key).length : null);
      return '<button type="button" class="cl-chip' + (ativa === s.key ? ' ativo' : '') +
        '" data-secao="' + s.key + '">' + esc(s.label) + (n == null ? '' : ' · ' + n) + '</button>';
    }).join('');
    ov.querySelectorAll('#cl-secoes .cl-chip').forEach(function (c) {
      c.addEventListener('click', function () {
        estado.secao = c.getAttribute('data-secao');
        estado.livro = null; estado.extra = null; estado.tipo = 'todos'; estado.q = '';
        ov.querySelector('#cl-busca').value = '';
        ov.scrollTop = 0;
        render(ov);
      });
    });
    /* chips de tipo só fazem sentido na estante/livro */
    ov.querySelector('#cl-chips').style.display = emArquivos ? 'none' : '';
    /* chips de tipo com contagens do escopo atual */
    var chips = [{ key: 'todos', label: 'Tudo' }].concat(TIPOS);
    ov.querySelector('#cl-chips').innerHTML = chips.map(function (t) {
      var n = t.key === 'todos'
        ? (livro ? totalLivro(livro) : total)
        : (livro ? cache[livro.key][t.key].length
                 : BOOKS.reduce(function (s, b) { return s + cache[b.key][t.key].length; }, 0));
      return '<button type="button" class="cl-chip' + (estado.tipo === t.key ? ' ativo' : '') +
        '" data-tipo="' + t.key + '">' + t.label + ' · ' + n + '</button>';
    }).join('');
    ov.querySelectorAll('#cl-chips .cl-chip').forEach(function (c) {
      c.addEventListener('click', function () { estado.tipo = c.getAttribute('data-tipo'); render(ov); });
    });
    renderCorpo(ov);
  }

  function itemHtml(tipo, d, livroTitulo) {
    var m = meta(tipo.key, d);
    var sub = [livroTitulo, m].filter(Boolean).join(' — ');
    var oculto = ocultos && (ocultos.elementos.has(tipo.col + '/' + d.id) || ocultos.livros.has(livroDoId(d.id)));
    return '<button type="button" class="cl-item" data-rota="' + tipo.rota + esc(d.id) + '">' +
      '<span class="cl-item-txt"><b>' + esc(d.name || d.id) +
      (oculto ? ' <span class="cl-oculto">escondido dos jogadores</span>' : '') + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="cl-seta">›</span></button>';
  }
  function ligarItens(ov) {
    ov.querySelectorAll('.cl-item').forEach(function (el) {
      el.addEventListener('click', function () { location.href = el.getAttribute('data-rota'); });
    });
  }

  /* PDF avulso vira card com capa (1ª página), igual ao card de extra,
   * mantendo Abrir/Baixar */
  function arquivoItemHtml(a) {
    var url = '/__cris/livros/arquivo/' + encodeURIComponent(a.id);
    var disponivel = a.disponivel !== false;
    var metaArq = [formatarTipo(a.tipo), formatarTamanho(a.tamanho)].filter(Boolean).join(' · ');
    var acoes = disponivel
      ? '<a class="cl-btn-mini primario" href="' + esc(url) + '" target="_blank" rel="noopener">Abrir</a>' +
        '<a class="cl-btn-mini" href="' + esc(url) + '" download>Baixar</a>'
      : '<span class="cl-btn-mini desabilitado" aria-disabled="true">Abrir</span>' +
        '<span class="cl-btn-mini desabilitado" aria-disabled="true">Baixar</span>';
    return '<div class="cl-livro cl-pdf-card' + (disponivel ? '' : ' indisponivel') + '">' +
      '<img src="' + esc(a.capa || ('/__cris/livros/capa/' + encodeURIComponent(a.id))) +
      '" alt="Capa: ' + esc(a.titulo || a.id) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">' +
      '<span class="cl-livro-info"><b>' + esc(a.titulo || a.id) +
      (a.escondido ? ' <span class="cl-oculto">escondido</span>' : '') +
      (disponivel ? '' : ' <span class="cl-oculto">não enviado</span>') + '</b>' +
      (metaArq ? '<span>' + esc(metaArq) + '</span>' : '') + '</span>' +
      '<span class="cl-arq-acoes">' + acoes + '</span></div>';
  }

  /* contagens do extra p/ card/cabeçalho: "189 arquivos · 188 imagens · 1 outro" */
  function contagensExtraTexto(c) {
    if (!c) return '';
    var partes = [c.total + (c.total === 1 ? ' arquivo' : ' arquivos')];
    if (c.imagens) partes.push(c.imagens + (c.imagens === 1 ? ' imagem' : ' imagens'));
    if (c.pdfs) partes.push(c.pdfs + (c.pdfs === 1 ? ' PDF' : ' PDFs'));
    if (c.audios) partes.push(c.audios + (c.audios === 1 ? ' áudio' : ' áudios'));
    if (c.outros) partes.push(c.outros + (c.outros === 1 ? ' outro' : ' outros'));
    return partes.join(' · ');
  }
  function extraCardHtml(a) {
    var disponivel = a.disponivel !== false;
    if (a.semGaleria) {
      var urlZip = '/__cris/livros/arquivo/' + encodeURIComponent(a.id);
      return '<div class="cl-livro cl-pdf-card' + (disponivel ? '' : ' indisponivel') + '">' +
        '<img src="' + esc(a.capa || ('/__cris/livros/capa/' + encodeURIComponent(a.id))) +
        '" alt="Capa: ' + esc(a.titulo || a.id) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">' +
        '<span class="cl-livro-info"><b>' + esc(a.titulo || a.id) + '</b>' +
        '<span>' + esc(formatarTamanho(a.tamanho)) + '</span></span>' +
        '<span class="cl-arq-acoes">' + (disponivel
          ? '<a class="cl-btn-mini primario" href="' + esc(urlZip) + '" download>Baixar ZIP</a>'
          : '<span class="cl-btn-mini desabilitado" aria-disabled="true">Baixar ZIP</span>') +
        '</span></div>';
    }
    var metaCard = [contagensExtraTexto(a.extra), formatarTamanho(a.tamanho)]
      .filter(Boolean).join(' · ');
    return '<button type="button" class="cl-livro cl-extra-card' + (disponivel ? '' : ' indisponivel') +
      '" data-extra="' + esc(a.id) + '"' + (disponivel ? '' : ' disabled') + '>' +
      '<img src="' + esc(a.capa || ('/__cris/livros/capa/' + encodeURIComponent(a.id))) +
      '" alt="Capa: ' + esc(a.titulo || a.id) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">' +
      '<span class="cl-livro-info"><b>' + esc(a.titulo || a.id) +
      (a.escondido ? ' <span class="cl-oculto">escondido</span>' : '') +
      (disponivel ? '' : ' <span class="cl-oculto">não enviado</span>') + '</b>' +
      (metaCard ? '<span>' + esc(metaCard) + '</span>' : '') +
      '<span class="cl-total">' + (disponivel ? 'Abrir galeria' : 'ZIP não enviado') + '</span>' +
      '</span></button>';
  }

  function renderArquivos(ov, corpo, secao, q) {
    if (!arquivos) {
      corpo.innerHTML = '<div class="cl-vazio">Carregando os arquivos…</div>';
      return;
    }
    var lista = arquivosDaSecao(secao.key).filter(function (a) {
      return !q || semAcento(a.titulo || a.id).indexOf(q) >= 0;
    });
    if (!lista.length) {
      corpo.innerHTML = '<div class="cl-vazio">' + (q
        ? 'Nada encontrado para “' + esc(estado.q) + '” em ' + esc(secao.label) + '.'
        : 'Nenhum arquivo em ' + esc(secao.label) + ' ainda.<br>Quando forem enviados, aparecem aqui.') +
        '</div>';
      return;
    }
    /* tudo card com capa na mesma grade: ZIP abre galeria, PDF Abrir/Baixar */
    corpo.innerHTML = '<div class="cl-grid">' + lista.map(function (a) {
      return formatarTipo(a.tipo) === 'ZIP' ? extraCardHtml(a) : arquivoItemHtml(a);
    }).join('') + '</div>';
    corpo.querySelectorAll('[data-extra]').forEach(function (el) {
      el.addEventListener('click', function () {
        estado.extra = el.getAttribute('data-extra');
        estado.q = '';
        ov.querySelector('#cl-busca').value = '';
        ov.scrollTop = 0;
        render(ov);
      });
    });
  }

  /* ---- galeria de dentro do ZIP (pastas internas) ---- */
  function carregarGaleria(ov, id) {
    if (galerias[id]) return;
    galerias[id] = 'carregando';
    fetch('/__cris/livros/extra/' + encodeURIComponent(id) + '.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { galerias[id] = j || 'erro'; })
      .catch(function () { galerias[id] = 'erro'; })
      .then(function () { if (estado.extra === id) renderCorpo(ov); });
  }
  function entradaLinhaHtml(e) {
    var metaE = [formatarTipo(e.ext), formatarTamanho(e.tamanho)].filter(Boolean).join(' · ');
    var nome = esc(e.nome) + (e.mestre ? ' <span class="cl-oculto">só mestre</span>' : '');
    if (e.ext === 'mp3' || e.ext === 'ogg' || e.ext === 'm4a') {
      return '<div class="cl-item cl-arq"><span class="cl-arq-txt-audio">' +
        '<span class="cl-item-txt"><b>' + nome + '</b>' +
        (metaE ? '<span>' + esc(metaE) + '</span>' : '') + '</span>' +
        '<audio class="cl-audio" controls preload="metadata" src="' + esc(e.url) + '"></audio></span>' +
        '<span class="cl-arq-acoes"><a class="cl-btn-mini" href="' + esc(e.url) +
        '?download=1" download>Baixar</a></span></div>';
    }
    var abre = e.tipo === 'pdf';
    return '<div class="cl-item cl-arq"><span class="cl-item-txt"><b>' + nome + '</b>' +
      (metaE ? '<span>' + esc(metaE) + '</span>' : '') + '</span>' +
      '<span class="cl-arq-acoes">' +
      (abre ? '<a class="cl-btn-mini primario" href="' + esc(e.url) + '" target="_blank" rel="noopener">Abrir</a>' : '') +
      '<a class="cl-btn-mini' + (abre ? '' : ' primario') + '" href="' + esc(e.url) +
      '?download=1" download>Baixar</a></span></div>';
  }
  function renderGaleria(ov, corpo, extra, q) {
    var g = galerias[extra.id];
    if (!g || g === 'carregando') {
      carregarGaleria(ov, extra.id);
      corpo.innerHTML = '<div class="cl-vazio">Abrindo o ZIP…</div>';
      return;
    }
    if (g === 'erro') {
      corpo.innerHTML = '<div class="cl-vazio">Não foi possível abrir este extra.<br>' +
        'O ZIP pode não ter sido enviado ainda.</div>';
      return;
    }
    var metaCab = [contagensExtraTexto(g.contagens), formatarTamanho(g.tamanhoZip || g.tamanho)]
      .filter(Boolean).join(' · ');
    var cabeca = '<div class="cl-cabeca"><img src="' + esc(g.capa) + '" alt="Capa: ' +
      esc(g.titulo) + '"><div class="cl-cabeca-txt">' +
      '<div class="cl-pdf-wrap"><a class="cl-pdf" href="' + esc(g.urlZip) +
      '" download>Baixar ZIP completo</a>' +
      '<span class="cl-pdf-meta">' + esc(formatarTamanho(g.tamanhoZip || g.tamanho)) + '</span></div>' +
      '<h2>' + esc(g.titulo) +
      (g.escondido ? ' <span class="cl-oculto">escondido dos jogadores</span>' : '') + '</h2>' +
      '<p>' + esc(metaCab) + '</p></div></div>';
    var html = '', achados = 0;
    (g.grupos || []).forEach(function (grupo) {
      var entradas = grupo.entradas.filter(function (e) {
        return !q || semAcento(grupo.pasta + '/' + e.nome).indexOf(q) >= 0;
      });
      if (!entradas.length) return;
      achados += entradas.length;
      var imagens = entradas.filter(function (e) { return e.tipo === 'imagem' && e.thumb; });
      var resto = entradas.filter(function (e) { return !(e.tipo === 'imagem' && e.thumb); });
      var doMestre = entradas.some(function (e) { return e.mestre; });
      html += '<div class="cl-grupo"><h2>' + esc(grupo.pasta || 'Arquivos') + ' · ' + entradas.length +
        (doMestre ? ' <span class="cl-oculto">apenas para o mestre</span>' : '') + '</h2>';
      if (imagens.length) {
        html += '<div class="cl-galeria-grid">' + imagens.map(function (e) {
          var baixa = e.ext === 'tif' || e.ext === 'tiff';
          return '<a class="cl-thumb" href="' + esc(e.url) + (baixa ? '?download=1" download' : '" target="_blank" rel="noopener') +
            ' title="' + esc(e.nome) + '">' +
            '<img src="' + esc(e.thumb) + '" alt="' + esc(e.nome) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">' +
            '<span>' + esc(e.nome) + '<small>' +
            esc([formatarTipo(e.ext), formatarTamanho(e.tamanho)].filter(Boolean).join(' · ')) +
            (e.mestre ? ' · só mestre' : '') + '</small></span></a>';
        }).join('') + '</div>';
      }
      html += resto.map(entradaLinhaHtml).join('') + '</div>';
    });
    corpo.innerHTML = cabeca + (achados ? html
      : '<div class="cl-vazio">Nada encontrado para “' + esc(estado.q) + '” neste extra.</div>');
  }

  /* Botão "Abrir PDF" da página do livro (ao lado da capa, acima do título).
   * Só desabilita se o manifesto disser disponivel:false pra este livro. */
  function pdfBtnHtml(livro) {
    if (permissoes && permissoes.pdfs === false) return '';
    var a = arquivoDoLivro(livro.key);
    if (a && a.disponivel === false) {
      return '<div class="cl-pdf-wrap"><button type="button" class="cl-pdf" disabled ' +
        'title="O PDF deste livro ainda não foi enviado">PDF não enviado</button></div>';
    }
    var metaPdf = a ? [formatarTipo(a.tipo) || 'PDF', formatarTamanho(a.tamanho)]
      .filter(Boolean).join(' · ') : '';
    var urlPdf = (a && a.url) || ('/__cris/livros/arquivo/' + encodeURIComponent(a ? a.id : livro.key));
    return '<div class="cl-pdf-wrap"><span class="cl-pdf-botoes">' +
      '<a class="cl-pdf" href="' + esc(urlPdf) +
      '" target="_blank" rel="noopener">Abrir PDF ↗</a>' +
      '<a class="cl-pdf baixar" href="' + esc(urlPdf) + '?download=1" download>Baixar PDF ↓</a>' +
      '</span>' +
      (metaPdf ? '<span class="cl-pdf-meta">' + esc(metaPdf) + '</span>' : '') + '</div>';
  }

  function renderCorpo(ov) {
    var corpo = ov.querySelector('#cl-corpo');
    var q = semAcento(estado.q.trim());
    var livro = BOOKS.filter(function (b) { return b.key === estado.livro; })[0];

    /* galeria de um extra (ZIP) aberto */
    var extra = extraAberto();
    if (!livro && extra) { renderGaleria(ov, corpo, extra, q); return; }

    /* seção de arquivos (Fichas, Extras, Playtest, HQs, Guia & Errata) */
    if (!livro && estado.secao !== 'estante') {
      var secao = SECOES.filter(function (s) { return s.key === estado.secao; })[0];
      if (secao) { renderArquivos(ov, corpo, secao, q); return; }
    }

    /* busca ou filtro de tipo sem livro aberto: lista em todos os livros */
    if (!livro && (q || estado.tipo !== 'todos')) {
      var html = '', achados = 0;
      TIPOS.forEach(function (t) {
        if (estado.tipo !== 'todos' && estado.tipo !== t.key) return;
        var itens = [];
        BOOKS.forEach(function (b) {
          cache[b.key][t.key].forEach(function (d) {
            if (q && semAcento(d.name).indexOf(q) < 0) return;
            itens.push(itemHtml(t, d, b.titulo));
          });
        });
        if (itens.length) {
          achados += itens.length;
          html += '<div class="cl-grupo"><h2>' + t.label + ' · ' + itens.length + '</h2>' +
            itens.slice(0, 200).join('') +
            (itens.length > 200 ? '<div class="cl-vazio">Mostrando 200 de ' + itens.length + ' — refine a busca.</div>' : '') +
            '</div>';
        }
      });
      corpo.innerHTML = achados ? html : '<div class="cl-vazio">Nada encontrado para “' + esc(estado.q) + '”.</div>';
      ligarItens(ov);
      return;
    }

    /* estante de livros */
    if (!livro) {
      /* jogador não vê livro vazio/escondido (servidor já filtra os docs);
         admin vê todos, com selo nos escondidos */
      var visiveis = livrosVisiveis().filter(function (b) { return ocultos || totalLivro(b) > 0; });
      corpo.innerHTML = '<div class="cl-grid">' + visiveis.map(function (b) {
        var contagens = TIPOS.filter(function (t) { return cache[b.key][t.key].length; })
          .map(function (t) { return cache[b.key][t.key].length + ' ' + t.label.toLowerCase(); }).join(' · ');
        return '<button type="button" class="cl-livro" data-livro="' + b.key + '">' +
          '<img src="' + b.capa + '" alt="Capa: ' + esc(b.titulo) + '" loading="lazy">' +
          '<span class="cl-livro-info"><b>' + esc(b.titulo) +
          (ocultos && ocultos.livros.has(b.key) ? ' <span class="cl-oculto">escondido</span>' : '') + '</b>' +
          '<span>' + esc(contagens || 'sem entradas') + '</span>' +
          '<span class="cl-total">' + totalLivro(b) + ' entradas</span></span></button>';
      }).join('') + '</div>';
      corpo.querySelectorAll('.cl-livro').forEach(function (el) {
        el.addEventListener('click', function () {
          estado.livro = el.getAttribute('data-livro');
          estado.extra = null;
          estado.secao = 'estante';
          estado.tipo = 'todos'; estado.q = '';
          ov.querySelector('#cl-busca').value = '';
          ov.scrollTop = 0;
          render(ov);
        });
      });
      return;
    }

    /* dentro de um livro */
    var contagens = TIPOS.filter(function (t) { return cache[livro.key][t.key].length; })
      .map(function (t) { return cache[livro.key][t.key].length + ' ' + t.label.toLowerCase(); }).join(' · ');
    var cabeca = '<div class="cl-cabeca"><img src="' + livro.capa + '" alt="Capa: ' + esc(livro.titulo) + '">' +
      '<div class="cl-cabeca-txt">' + pdfBtnHtml(livro) +
      '<h2>' + esc(livro.titulo) + '</h2><p>' + esc(contagens) + '</p>' +
      (livro.descricao ? '<p class="cl-desc">' + esc(livro.descricao) + '</p>' : '') + '</div></div>';
    var grupos = '', achados2 = 0;
    TIPOS.forEach(function (t) {
      if (estado.tipo !== 'todos' && estado.tipo !== t.key) return;
      var itens = cache[livro.key][t.key].filter(function (d) {
        return !q || semAcento(d.name).indexOf(q) >= 0;
      });
      if (!itens.length) return;
      achados2 += itens.length;
      grupos += '<div class="cl-grupo"><h2>' + t.label + ' · ' + itens.length + '</h2>' +
        itens.map(function (d) { return itemHtml(t, d, null); }).join('') + '</div>';
    });
    corpo.innerHTML = cabeca + (achados2 ? grupos
      : '<div class="cl-vazio">Nada encontrado para “' + esc(estado.q) + '” neste livro.</div>');
    ligarItens(ov);
  }

  /* item "Livros" nos menus (desktop e mobile), logo após Homebrew */
  function inject() {
    document.querySelectorAll('.nav-link').forEach(function (a) {
      if (a.textContent.trim() !== 'Homebrew') return;
      var pai = a.parentElement;
      if (!pai || pai.querySelector('[data-cris-livros]')) return;
      var clone = a.cloneNode(false);
      clone.removeAttribute('id');
      clone.classList.remove('link-border');
      clone.setAttribute('data-cris-livros', '1');
      clone.setAttribute('href', '/livros');
      if (ehRotaLivros()) clone.classList.add('link-border');
      clone.textContent = ' Livros ';
      clone.style.cursor = 'pointer';
      clone.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (!ehRotaLivros()) {
          history.pushState({ crisLivros: 1 }, '', '/livros');
          rotaEmpurrada = true;
        }
        abrir();
      });
      pai.insertBefore(clone, a.nextSibling);
    });
  }
  new MutationObserver(inject).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(inject, 1500);
  inject();

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && document.getElementById('cris-livros')) fechar();
  });
  /* voltar/avançar do navegador acompanha a rota */
  window.addEventListener('popstate', function (ev) {
    if (ehRotaLivros()) {
      /* voltou/avançou pra uma entrada /livros que nós empurramos:
       * fechar continua sendo history.back() */
      rotaEmpurrada = !!(ev.state && ev.state.crisLivros);
      abrir();
    } else { rotaEmpurrada = false; fecharInterno(); }
  });
  /* deep-link /livros (e o #livros antigo, convertido pra rota) */
  if (location.hash.indexOf('#livros') === 0 && !ehRotaLivros()) {
    history.replaceState(null, '', '/livros');
  }
  if (ehRotaLivros()) {
    var tentativas = 0;
    var iv = setInterval(function () {
      tentativas++;
      if (document.body && (document.querySelector('.nav-link') || tentativas > 6)) { clearInterval(iv); abrir(); }
    }, 400);
  }
  window.addEventListener('hashchange', function () {
    if (location.hash.indexOf('#livros') === 0 && !ehRotaLivros()) {
      history.pushState({ crisLivros: 1 }, '', '/livros');
      rotaEmpurrada = true;
      abrir();
    }
  });
  /* qualquer link /livros (menu, busca, colado) abre a estante, nunca o 404 do SPA */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href="/livros"],a[href="/livros/"]');
    if (!a || a.hasAttribute('data-cris-livros')) return;
    ev.preventDefault(); ev.stopPropagation();
    if (!ehRotaLivros()) { history.pushState({ crisLivros: 1 }, '', '/livros'); rotaEmpurrada = true; }
    abrir();
  }, true);
  setInterval(function () {
    if (ehRotaLivros() && !document.getElementById('cris-livros')
        && Date.now() - (window.__crisLivrosFechando || 0) > 2500) abrir();
  }, 1500);
  window.CRIS = window.CRIS || {};
  window.CRIS.abrirLivros = abrir;
})();

/* Contador do Homebrew em tempo real: o bundle mostra só o pessoal
 * ("Homebrew 0"), mas a lista mistura o conteúdo compartilhado dos
 * livros. Troca o rótulo pelo total visível (pessoal + livros,
 * respeitando o que o admin escondeu): "Homebrew 1004 · seus 0/10".
 * Atualiza instantaneamente: SSE do servidor empurra o total a cada
 * criar/apagar/esconder/reexibir; escrita local também invalida na
 * hora; polling curto só como fallback se o SSE cair. Só o texto
 * muda — o limite de criação segue contando apenas o pessoal. */
(function () {
  var contagem = null;
  var buscando = false;
  var rotuloVisivel = false;
  var fonte = null;       /* EventSource */
  var sseOk = false;
  var ultimoEvento = 0;

  function receber(j) {
    if (j && typeof j.total === 'number') { contagem = j; aplicar(); }
  }
  function buscar() {
    if (buscando) return;
    buscando = true;
    fetch('/api/homebrew/count', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(receber)
      .catch(function () {})
      .then(function () { buscando = false; });
  }
  function abrirSSE() {
    if (fonte || !window.EventSource) return;
    try {
      fonte = new EventSource('/api/homebrew/count/stream');
      fonte.addEventListener('count', function (ev) {
        sseOk = true; ultimoEvento = Date.now();
        try { receber(JSON.parse(ev.data)); } catch (e) {}
      });
      fonte.onerror = function () { sseOk = false; };
    } catch (e) { fonte = null; }
  }
  function fecharSSE() {
    if (fonte) { try { fonte.close(); } catch (e) {} fonte = null; sseOk = false; }
  }
  /* escrita local (criar/apagar homebrew, admin esconder) invalida já,
   * sem esperar o SSE voltar — o SSE confirma logo em seguida */
  var fetchOriginal = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var promessa = fetchOriginal.apply(this, arguments);
    if (/\/(api\/fs\/(set|update|add|delete)|api\/admin\/(homebrew-visibility|content\/delete))/.test(url)) {
      promessa.then(function (r) { if (r && r.ok) buscar(); }).catch(function () {});
    }
    return promessa;
  };

  var podeCriar = null;
  function checarCriar() {
    fetch('/api/me/permissions', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) podeCriar = j.criarHomebrew !== false; })
      .catch(function () {});
  }
  function aplicar() {
    var achou = false;
    document.querySelectorAll('h3').forEach(function (el) {
      var txt = el.textContent.trim().replace(/\s+/g, ' ');
      var m = txt.match(/^Homebrew (\d+)(?:\/(\d+))?$/) ||
              txt.match(/^Homebrew \d+ · seus (\d+)(?:\/(\d+))?$/);
      if (!m) return;
      achou = true;
      if (!contagem) return;
      var limite = m[2] ? '/' + m[2] : '';
      var novo = 'Homebrew ' + contagem.total + ' · seus ' + contagem.personal + limite;
      if (txt !== novo) el.textContent = novo;
    });
    /* player sem permissão de criar: some o botão Adicionar do Homebrew */
    if (achou && podeCriar === false) {
      document.querySelectorAll('button').forEach(function (b) {
        if (b.textContent.trim() === 'Adicionar') b.style.display = 'none';
      });
    }
    if (achou && podeCriar === null) checarCriar();
    if (achou && !rotuloVisivel) { buscar(); abrirSSE(); }
    if (!achou && rotuloVisivel) fecharSSE();
    rotuloVisivel = achou;
  }
  setInterval(aplicar, 500);
  /* fallback: SSE caído/sem evento há muito tempo -> polling de 3s */
  setInterval(function () {
    if (rotuloVisivel && (!sseOk || Date.now() - ultimoEvento > 60000)) buscar();
  }, 3000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && rotuloVisivel) buscar();
  });
  aplicar();
})();

/* ===== Polimento 72: busca global (Ctrl+K) + favoritos/recentes ===== */
(function () {
  var uid = null;
  fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.user) uid = d.user.uid; }).catch(function () {});
  function chave(tipo) { return 'cris-' + tipo + '-' + (uid || 'anon'); }
  function ler(tipo) { try { return JSON.parse(localStorage.getItem(chave(tipo)) || '[]'); } catch (e) { return []; } }
  function gravar(tipo, lista) { try { localStorage.setItem(chave(tipo), JSON.stringify(lista.slice(0, 30))); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* recentes: registra rotas de detalhe visitadas */
  var ultimaRota = '';
  setInterval(function () {
    var rota = location.pathname;
    if (rota === ultimaRota) return;
    if (!/^\/(agente|ameaca|campanha|homebrews\/(ameacas|habilidade|ritual|item))\//.test(rota)) { ultimaRota = rota; return; }
    var h = Array.prototype.find.call(document.querySelectorAll('h1,h2'), function (el) {
      return el.getClientRects().length && el.textContent.trim();
    });
    var nome = h ? h.textContent.trim().slice(0, 80) : '';
    if (!nome) return; /* espera o título carregar */
    ultimaRota = rota;
    var lista = ler('recentes').filter(function (x) { return x.rota !== rota; });
    lista.unshift({ rota: rota, nome: nome, tipo: 'Recente', ts: Date.now() });
    gravar('recentes', lista.slice(0, 12));
  }, 1200);

  var st = document.createElement('style');
  st.textContent =
    '#cris-busca{position:fixed;inset:0;background:rgba(5,5,10,.72);z-index:100000;display:grid;place-items:start center;padding:8vh 1rem 1rem;box-sizing:border-box}' +
    '.cb-caixa{width:min(560px,100%);background:#12101c;border:1px solid #3b2a5e;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.6);overflow:hidden;font-family:inherit}' +
    '#cris-busca-input{width:100%;box-sizing:border-box;background:#0a0a10;color:#fff;border:0;border-bottom:1px solid #3b2a5e;padding:1rem 1.1rem;font-size:1.05rem;outline:none}' +
    '.cb-lista{max-height:55vh;overflow:auto;padding:.4rem}' +
    '.cb-grupo{color:#b79ced;font-size:.72rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:.55rem .7rem .25rem}' +
    '.cb-item{display:flex;align-items:center;gap:.6rem;width:100%;box-sizing:border-box;background:none;border:0;color:#eee;text-align:left;padding:.6rem .7rem;border-radius:10px;cursor:pointer;font-size:.98rem}' +
    '.cb-item.sel,.cb-item:hover{background:#241a3d}' +
    '.cb-tipo{flex:0 0 auto;background:#3b2a5e;color:#d9c8ff;border-radius:999px;padding:.12rem .55rem;font-size:.72rem;font-weight:700}' +
    '.cb-nome{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cb-meta{color:#9a93ad;font-size:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:38%}' +
    '.cb-fav{flex:0 0 auto;background:none;border:0;color:#6f6790;font-size:1.05rem;cursor:pointer;padding:.1rem .25rem}' +
    '.cb-fav.on{color:#ffd166}' +
    '.cb-vazio{color:#9a93ad;padding:1rem;text-align:center}' +
    '.cb-rodape{color:#6f6790;font-size:.75rem;padding:.5rem .9rem;border-top:1px solid #241a3d}';
  document.head.appendChild(st);

  var aberto = null;
  function fechar() { if (aberto) { aberto.remove(); aberto = null; } }
  function ehFav(rota) { return ler('fav').some(function (x) { return x.rota === rota; }); }
  function alternarFav(item) {
    var lista = ler('fav');
    if (ehFav(item.rota)) lista = lista.filter(function (x) { return x.rota !== item.rota; });
    else lista.unshift({ rota: item.rota, nome: item.nome, tipo: item.tipo, ts: Date.now() });
    gravar('fav', lista);
  }
  function abrir() {
    if (aberto) { fechar(); return; }
    var ov = document.createElement('div');
    ov.id = 'cris-busca'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Busca global');
    ov.innerHTML = '<div class="cb-caixa"><input id="cris-busca-input" type="search" placeholder="Buscar criatura, poder, ritual, item, ficha…" autocomplete="off">' +
      '<div class="cb-lista"></div><div class="cb-rodape">↑↓ navegar · Enter abrir · ★ favorito · Esc fechar</div></div>';
    document.body.appendChild(ov); aberto = ov;
    var input = ov.querySelector('#cris-busca-input'), listaEl = ov.querySelector('.cb-lista');
    var itens = [], sel = 0, timer = null;
    function desenhar(grupos) {
      itens = [];
      var html = '';
      grupos.forEach(function (g) {
        if (!g.itens.length) return;
        html += '<div class="cb-grupo">' + esc(g.titulo) + '</div>';
        g.itens.forEach(function (it) {
          var i = itens.length; itens.push(it);
          html += '<button type="button" class="cb-item' + (i === sel ? ' sel' : '') + '" data-i="' + i + '">' +
            '<span class="cb-tipo">' + esc(it.tipo) + '</span><span class="cb-nome">' + esc(it.nome) + '</span>' +
            (it.meta ? '<span class="cb-meta">' + esc(it.meta) + '</span>' : '') +
            '<span class="cb-fav' + (ehFav(it.rota) ? ' on' : '') + '" data-fav="' + i + '" title="Favoritar">★</span></button>';
        });
      });
      listaEl.innerHTML = html || '<div class="cb-vazio">Nada encontrado.</div>';
      listaEl.querySelectorAll('.cb-item').forEach(function (el) {
        el.addEventListener('click', function (ev) {
          var fav = ev.target.closest('[data-fav]');
          var it = itens[Number(el.getAttribute('data-i'))];
          if (fav) { ev.stopPropagation(); alternarFav(it); desenhar(grupos); return; }
          fechar(); location.href = it.rota;
        });
      });
    }
    function inicial() {
      sel = 0;
      desenhar([{ titulo: 'Favoritos', itens: ler('fav') }, { titulo: 'Recentes', itens: ler('recentes') }]);
      if (!itens.length) listaEl.innerHTML = '<div class="cb-vazio">Digite pra buscar em tudo: criaturas, poderes, rituais, itens e suas fichas.</div>';
    }
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var q = input.value.trim();
      if (q.length < 2) { inicial(); return; }
      timer = setTimeout(function () {
        fetch('/api/search?q=' + encodeURIComponent(q), { credentials: 'same-origin' })
          .then(function (r) { return r.json(); })
          .then(function (d) { sel = 0; desenhar([{ titulo: 'Resultados', itens: (d && d.results) || [] }]); })
          .catch(function () {});
      }, 220);
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        sel = Math.max(0, Math.min(itens.length - 1, sel + (ev.key === 'ArrowDown' ? 1 : -1)));
        listaEl.querySelectorAll('.cb-item').forEach(function (el, i) { el.classList.toggle('sel', i === sel); });
        var el = listaEl.querySelectorAll('.cb-item')[sel]; if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter' && itens[sel]) { fechar(); location.href = itens[sel].rota; }
    });
    ov.addEventListener('click', function (ev) { if (ev.target === ov) fechar(); });
    inicial();
    setTimeout(function () { input.focus(); }, 30);
  }
  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); abrir(); }
    else if (ev.key === 'Escape') fechar();
  });
  /* item "Buscar" nos menus, depois de Livros */
  function injectBusca() {
    document.querySelectorAll('[data-cris-livros]').forEach(function (livros) {
      var pai = livros.parentElement;
      if (!pai || pai.querySelector('[data-cris-busca]')) return;
      var clone = livros.cloneNode(false);
      clone.removeAttribute('data-cris-livros'); clone.classList.remove('link-border');
      clone.setAttribute('data-cris-busca', '1'); clone.setAttribute('href', '#buscar');
      clone.textContent = ' Buscar ';
      clone.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); abrir(); });
      pai.insertBefore(clone, livros.nextSibling);
    });
  }
  new MutationObserver(injectBusca).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(injectBusca, 1500); injectBusca();
})();

/* ===== Polimento 72: compartilhar + instalar app + aviso offline ===== */
(function () {
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:1.2rem;transform:translateX(-50%);background:#1b1813;color:#ece5d8;border:1px solid #453d31;border-radius:3px;padding:.6rem 1.1rem;z-index:100001;font-size:.9rem;box-shadow:0 10px 30px rgba(0,0,0,.5)';
    if (!document.body) return;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }
  window.__crisToast = toast;

  /* botão compartilhar em rotas de detalhe */
  function injectShare() {
    var detalhe = /^\/(ameaca|campanha\/(?!entrar|adicionar-agente)|homebrews\/(ameacas|habilidade|ritual|item))\//.test(location.pathname);
    var btn = document.getElementById('cris-share');
    if (!detalhe) { if (btn) btn.remove(); return; }
    if (btn || !document.body) return;
    btn = document.createElement('button');
    btn.id = 'cris-share'; btn.type = 'button'; btn.textContent = 'Compartilhar';
    btn.setAttribute('aria-label', 'Compartilhar link desta página');
    btn.style.cssText = 'position:fixed;right:1rem;bottom:calc(5.6rem + env(safe-area-inset-bottom));z-index:99998;min-height:44px;background:#15120f;color:#ece5d8;border:1px solid #453d31;border-radius:3px;padding:.65rem 1.15rem;font-weight:700;font-size:.9rem;cursor:pointer;box-shadow:0 10px 26px rgba(0,0,0,.5)';
    btn.addEventListener('click', function () {
      var dados = { title: document.title, url: location.href };
      if (navigator.share) navigator.share(dados).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () {
        toast('Link copiado ✓');
      });
    });
    document.body.appendChild(btn);
  }
  setInterval(injectShare, 1200); injectShare();

  /* instalar como app (PWA) */
  var promptInstalar = null;
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault(); promptInstalar = ev;
    try {
      var dismiss = Number(localStorage.getItem('cris-instalar-dismiss')) || 0;
      if (dismiss && Date.now() - dismiss < 7 * 24 * 3600 * 1000) return;
    } catch (e) {}
    if (!window.__crisSessao) return; /* deslogado nao ve */
    if (document.getElementById('cris-instalar')) return;
    var b = document.createElement('button');
    b.id = 'cris-instalar'; b.type = 'button'; b.textContent = 'Instalar app';
    b.style.cssText = 'position:fixed;left:1rem;bottom:calc(5.6rem + env(safe-area-inset-bottom));z-index:99998;min-height:44px;background:#12101c;color:#d9c8ff;border:1px solid #3b2a5e;border-radius:999px;padding:.6rem 1.05rem;font-weight:700;font-size:.88rem;cursor:pointer';
    b.addEventListener('click', function () {
      b.remove();
      if (promptInstalar) { promptInstalar.prompt(); promptInstalar = null; }
      try { localStorage.setItem('cris-instalar-dismiss', String(Date.now())); } catch (e) {}
    });
    document.body.appendChild(b);
    setTimeout(function () { b.remove(); }, 30000);
  });

  /* aviso sem conexão */
  function rede() {
    var el = document.getElementById('cris-offline');
    if (navigator.onLine) { if (el) el.remove(); return; }
    if (el || !document.body) return;
    el = document.createElement('div'); el.id = 'cris-offline';
    el.textContent = 'Sem conexão — mostrando o que já carregou.';
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:100002;background:#7a1f33;color:#fff;text-align:center;padding:.45rem;font-size:.85rem;font-weight:600';
    document.body.appendChild(el);
  }
  window.addEventListener('online', rede); window.addEventListener('offline', rede); rede();
})();

/* ===== Tema Ordem Paranormal (site todo, só visual) ===== */
(function () {
  var st = document.createElement('style'); st.id = 'cris-tema-ordem';
  st.textContent =
    ':root{--op-sangue:#b3232f;--op-morte:#9aa0a8;--op-energia:#7a5aa6;--op-conhecimento:#c9a227;--op-medo:#4f8f86}' +
    '::selection{background:rgba(163,71,255,.55);color:#fff}' +
    '::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track{background:#0a0a10}' +
    '::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#5b21b6,#2a1450);border-radius:8px;border:2px solid #0a0a10}' +
    'body{background:#07070c}' +
    'header,[class*=header i],[class*=navbar i]{scrollbar-width:thin}' +
    'button{transition:filter .15s,transform .1s}button:active{transform:scale(.97)}' +
    'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--op-energia);outline-offset:2px}' +
    '.virtual-table-container{background:radial-gradient(120% 90% at 50% 0%,#241040 0%,#0a0a10 62%)!important}' +
    '.virtual-table-container .navbar-container{border-right:1px solid rgba(163,71,255,.35)!important;box-shadow:4px 0 24px rgba(0,0,0,.55)}' +
    '.virtual-table-container .initial-view-content .title{letter-spacing:.05em;text-shadow:0 4px 34px rgba(163,71,255,.55)}' +
    '.virtual-table-container .token-component{filter:drop-shadow(0 6px 14px rgba(0,0,0,.65))}' +
    '.virtual-table-container .token-component-active{border:2px solid var(--op-energia)!important;border-radius:8px;box-shadow:0 0 0 2px rgba(163,71,255,.35),0 0 26px rgba(163,71,255,.55)}' +
    '.virtual-table-container .zoom-button-container{border:1px solid rgba(163,71,255,.5);border-radius:12px;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.55)}' +
    '.virtual-table-container .map-container{touch-action:none;overscroll-behavior:none}' +
    '.virtual-table-container .token-component .token-img{object-fit:cover;border-radius:50%;-webkit-user-drag:none;user-select:none}' +
    '.virtual-table-container .token-component .handle{min-width:22px!important;min-height:22px!important}' +
    /* tema completo v74: aura, cards, títulos, inputs, modais */
    'body{background:radial-gradient(110% 60% at 50% -10%,rgba(124,58,237,.20),transparent 60%),radial-gradient(70% 45% at 90% 110%,rgba(200,30,58,.10),transparent 60%),#07070c!important;background-attachment:fixed!important}' +
    'h1,h2{letter-spacing:.02em;text-shadow:0 3px 26px rgba(163,71,255,.35)}' +
    '[class*=card i]{border-color:rgba(163,71,255,.28)!important;box-shadow:0 14px 36px rgba(0,0,0,.45)}' +
    '[class*=modal i],[role=dialog]{border-color:rgba(163,71,255,.4)!important}' +
    'input,select,textarea{background-color:rgba(10,8,20,.85)!important;border-color:rgba(163,71,255,.35)!important;color:#f3efff!important}' +
    'input:focus,select:focus,textarea:focus{border-color:var(--op-energia)!important;box-shadow:0 0 0 3px rgba(163,71,255,.25)!important}' +
    '[class*=primary i]button,button[class*=primary i]{box-shadow:0 8px 24px rgba(124,58,237,.4)}' +
    'a{color:#c9a7ff}a:hover{color:#e6d4ff}' +
    '[class*=badge i],[class*=chip i],[class*=tag i]{border-color:rgba(163,71,255,.4)!important}' +
    'table th{color:#d9c8ff!important;letter-spacing:.04em}' +
    '[class*=sidebar i],[class*=drawer i],[class*=menu i]{scrollbar-width:thin}' +
    '@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}' +
    /* tema v81: filete dos 5 elementos, vidro roxo, alvos de toque */
    'body::before{content:"";position:fixed;left:0;right:0;top:0;height:3px;z-index:100000;pointer-events:none;background:linear-gradient(90deg,var(--op-sangue),var(--op-energia),var(--op-conhecimento),var(--op-medo),var(--op-morte));opacity:.85}' +
    '[class*=card i]{border-radius:4px!important}' +
    '@media (hover:hover){[class*=card i]{transition:transform .18s,box-shadow .18s,border-color .18s}[class*=card i]:hover{transform:translateY(-2px);border-color:rgba(196,181,253,.55)!important;box-shadow:0 20px 44px rgba(0,0,0,.55),0 0 30px rgba(124,58,237,.22)}}' +
    /* cartão expandido (ritual/poder/item): fundo contínuo, imagem sem caixa — internos sem tema próprio */
    '.card .card-info-image-container,.card .card-image,.card .card-footer,.card-image-full{border-color:transparent!important;box-shadow:none!important;background-image:none!important;border-radius:0!important}' +
    '@media (hover:hover){.card .card-info-image-container:hover,.card .card-footer:hover{transform:none;border-color:transparent!important;box-shadow:none!important}.card .card-image:hover{transform:none;border-color:var(--color-primary)!important;box-shadow:none!important}}' +
    'h1,h2,h3{color:#f3efff}' +
    '[class*=modal i],[role=dialog]{box-shadow:0 30px 80px rgba(0,0,0,.7),0 0 44px rgba(124,58,237,.18)}' +
    '@media (max-width:1023px){button,a[href]{-webkit-tap-highlight-color:transparent}input,select,textarea{font-size:16px!important}}' +
    '';
  document.head.appendChild(st);
})();

/* ===== Abertura da Mesa: UM loading so, ate o mapa estar enquadrado =====
 * v99 (video Belzebu 25/12): eram 2-3 loadings (overlay do shim + "Entrando
 * na mesa" + LoadingView do bundle) e o overlay sumia assim que a navbar
 * aparecia, mostrando o mapa gigante a 100% cortado; meio segundo depois o
 * auto-ajuste mudava o zoom (80%) parecendo um segundo carregamento.
 * Agora o overlay unico fica ate a mesa sinalizar o mapa enquadrado
 * (window.__crisMapaPronto, setado pelo autoAjustar) ou ate a tela inicial/
 * sem-cena estabilizar; na campanha, clicar em Mesa abre outra aba, entao o
 * overlay nao fica preso cobrindo a campanha. */
(function () {
  /* um loading visual so: enquanto o overlay da mesa esta up, o
   * .loading-container nativo do bundle (LoadingView) fica escondido;
   * fora da mesa/a pos o overlay sair, o nativo volta ao normal. */
  var stLoad = document.createElement('style'); stLoad.id = 'cris-mesa-loading-css';
  stLoad.textContent = 'body.cris-mesa-carregando .loading-container{display:none!important}';
  (document.head || document.documentElement).appendChild(stLoad);
  var overlay = null, timer = null, inicio = 0, rotaMesa = false, semMapaDesde = 0, mostrando = false;
  function mostrar() {
    if (!document.body) return;
    if (!overlay) {
      overlay = document.createElement('div'); overlay.id = 'cris-mesa-loading';
      overlay.setAttribute('role', 'status'); overlay.setAttribute('aria-label', 'Abrindo a Mesa Virtual');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100003;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;background:radial-gradient(90% 70% at 50% 0%,#1b1813,#0d0b09 70%);color:#ece5d8;text-align:center;padding:1.5rem';
      overlay.innerHTML = '<div style="width:54px;height:54px;border-radius:50%;border:5px solid rgba(176,138,79,.25);border-top-color:#b08a4f;animation:cris-girar .8s linear infinite"></div>' +
        '<style>@keyframes cris-girar{to{transform:rotate(360deg)}}</style>' +
        '<div style="font-size:1.25rem;font-weight:800">Abrindo a Mesa Virtual…</div>' +
        '<div class="cml-dica" style="color:#a99d88;font-size:.92rem;max-width:22rem">Carregando mapa, tokens e dados. Na primeira vez pode demorar um pouco.</div>' +
        '<button type="button" class="cml-recarregar" style="display:none;background:#ece5d8;color:#171310;border:1px solid #ece5d8;border-radius:3px;padding:.7rem 1.3rem;font-weight:800;min-height:48px;cursor:pointer">Recarregar</button>';
      overlay.querySelector('.cml-recarregar').addEventListener('click', function () { location.reload(); });
      document.body.appendChild(overlay);
    }
    if (mostrando) return;
    mostrando = true;
    window.__crisMapaPronto = ''; /* fit de uma entrada anterior nao libera esta */
    document.body.classList.add('cris-mesa-carregando');
    overlay.style.display = 'flex'; inicio = Date.now(); semMapaDesde = 0;
    var btn = overlay.querySelector('.cml-recarregar'); if (btn) btn.style.display = 'none';
    clearInterval(timer);
    timer = setInterval(function () {
      if (location.pathname.indexOf('/mesa-virtual/') !== 0) { esconder(); return; }
      var pronto = window.__crisMapaPronto === location.pathname;
      var semAcesso = document.getElementById('cris-mesa-sem-acesso');
      var inicial = document.querySelector('.initial-view-container,.no-scene-container');
      var mapa = document.querySelector('.map-img');
      if (semAcesso || pronto) { esconder(); return; }
      /* v101: reentrar na mesa (SPA/resize) podia nao redisparar o fit e o
         overlay ficava preso pra sempre; mapa+tokens na tela = libera */
      if (mapa && document.querySelector('.token-component') &&
          Date.now() - inicio > 6000) { esconder(); return; }
      /* tela inicial/sem cena (sem mapa): espera estabilizar 1,2s e libera */
      if (inicial && !mapa) {
        if (!semMapaDesde) semMapaDesde = Date.now();
        else if (Date.now() - semMapaDesde > 1200) { esconder(); return; }
      } else semMapaDesde = 0;
      if (Date.now() - inicio > 25000) {
        var dica = overlay.querySelector('.cml-dica');
        if (dica) dica.textContent = 'Tá demorando mais que o normal — a conexão com o PC pode estar lenta.';
        if (btn) btn.style.display = 'block';
      }
    }, 150);
  }
  function esconder() {
    clearInterval(timer); mostrando = false;
    if (overlay) overlay.style.display = 'none';
    if (document.body) document.body.classList.remove('cris-mesa-carregando');
  }
  /* entra na mesa (carga direta ou navegacao SPA): mostra; sai: esconde.
   * Sem handler de clique: o botao da campanha abre a mesa em outra aba e
   * o overlay daquela aba cuida do carregamento (nao cobre a campanha). */
  setInterval(function () {
    var naMesa = location.pathname.indexOf('/mesa-virtual/') === 0;
    if (naMesa && !rotaMesa) mostrar();
    if (!naMesa && rotaMesa) esconder();
    rotaMesa = naMesa;
  }, 200);
  if (location.pathname.indexOf('/mesa-virtual/') === 0) {
    rotaMesa = true;
    if (document.body) mostrar(); else document.addEventListener('DOMContentLoaded', mostrar);
  }
  /* aquecer a mesa em idle na página da campanha: import() baixa o chunk + dependências */
  var aqueceu = false;
  function aquecer() {
    if (aqueceu || !document.querySelector('.vtt-button')) return;
    var conn = navigator.connection || {};
    if (conn.saveData || /2g/.test(conn.effectiveType || '')) return;
    aqueceu = true;
    var l = document.createElement('link');
    l.rel = 'modulepreload'; l.href = '/assets/VirtualTablePage-bundle76.js?v=tour94';
    document.head.appendChild(l);
    var c = document.createElement('link');
    c.rel = 'stylesheet'; c.href = '/assets/mesa76.css';
    document.head.appendChild(c);
    import('/assets/VirtualTablePage-bundle76.js?v=tour94').catch(function () { aqueceu = false; });
  }
  setInterval(aquecer, 2000);
  /* paineis pesados (ficha/escudo) em idle depois que a mesa ja abriu */
  var aqueceuPaineis = false;
  setInterval(function () {
    if (aqueceuPaineis || location.pathname.indexOf('/mesa-virtual/') !== 0) return;
    if (!document.querySelector('.virtual-table-container')) return;
    var conn = navigator.connection || {};
    if (conn.saveData || /2g/.test(conn.effectiveType || '')) return;
    aqueceuPaineis = true;
    var baixar = function () { import('/assets/mesa-paineis76.js?v=tour94').catch(function () { aqueceuPaineis = false; }); };
    if ('requestIdleCallback' in window) requestIdleCallback(baixar, { timeout: 5000 }); else setTimeout(baixar, 2000);
  }, 2000);
  if ('requestIdleCallback' in window) requestIdleCallback(aquecer, { timeout: 3000 });
  else setTimeout(aquecer, 1500);
})();

/* ===== Mesa Virtual: dados animados + chat/iniciativa + toque + ajuste ===== */
(function () {
  var st = document.createElement('style');
  st.textContent =
    '#cris-mesa-btn{position:fixed;right:.8rem;top:.8rem;z-index:99997;background:linear-gradient(135deg,#7c3aed,#4c1d95);color:#fff;border:1px solid rgba(216,180,254,.55);border-radius:999px;padding:.65rem 1rem;font-weight:800;font-size:.9rem;cursor:pointer;box-shadow:0 10px 28px rgba(124,58,237,.5);min-height:44px}' +
    '#cris-mesa-painel{position:fixed;right:.8rem;top:4.4rem;z-index:99997;width:min(360px,calc(100vw - 1.6rem));max-height:calc(100dvh - 6rem);overflow:auto;overscroll-behavior:contain;background:linear-gradient(180deg,rgba(26,17,46,.98),rgba(10,10,16,.98));border:1px solid #4c2a86;border-radius:18px;color:#eee;padding:.9rem;box-sizing:border-box;box-shadow:0 24px 60px rgba(0,0,0,.65)}' +
    '#cris-mesa-painel h3{margin:.2rem 0 .6rem;font-size:.95rem;color:#d9c8ff;letter-spacing:.03em}' +
    '.cm-abas{display:flex;gap:.4rem;margin-bottom:.8rem}.cm-abas button{flex:1;background:#17102a;color:#cbb8ff;border:1px solid #3b2a5e;border-radius:999px;padding:.55rem .3rem;font-weight:800;cursor:pointer;min-height:44px}' +
    '.cm-abas button.cm-ativa{background:#7c3aed;color:#fff;border-color:#a78bfa}' +
    '.cm-dados{display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.7rem}' +
    '.cm-dados button{background:#241a3d;color:#fff;border:1px solid #4c2a86;border-radius:12px;padding:.6rem .8rem;font-weight:800;cursor:pointer;min-height:44px;min-width:52px;font-size:1rem}' +
    '.cm-dados button:hover,.cm-dados button:active{background:#4c2a86}.cm-dados button:disabled{opacity:.45}' +
    '.cm-resultado{display:none;background:radial-gradient(120% 140% at 50% 0%,#3b1470,#120a24);border:1px solid #7c3aed;border-radius:14px;padding:.7rem;text-align:center;margin-bottom:.7rem}' +
    '.cm-resultado b{font-size:1.7rem;color:#fff}.cm-resultado small{display:block;color:#cbb8ff;margin-top:.15rem;word-break:break-word}' +
    '.cm-lista{display:flex;flex-direction:column;gap:.35rem;margin-bottom:.7rem;font-size:.92rem}' +
    '.cm-msg{background:#0a0a10;border:1px solid #2a1a4d;border-radius:10px;padding:.5rem .65rem;word-break:break-word}' +
    '.cm-msg b{color:#b79ced}.cm-msg.cm-rolagem{border-color:#7c3aed;background:#1a0f33}' +
    '.cm-linha{display:flex;gap:.4rem}.cm-linha input{flex:1;min-width:0;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;padding:.6rem .7rem;font-size:16px;min-height:44px;box-sizing:border-box}' +
    '.cm-linha button{background:#7c3aed;color:#fff;border:0;border-radius:10px;padding:.6rem .95rem;font-weight:800;cursor:pointer;min-height:44px}' +
    '.cm-ini{display:flex;justify-content:space-between;align-items:center;background:#0a0a10;border:1px solid #2a1a4d;border-radius:10px;padding:.5rem .65rem}' +
    '.cm-ini button{background:transparent;border:0;color:#f0abfc;font-size:1.05rem;cursor:pointer;min-width:40px;min-height:40px}' +
    '.cm-skins{display:grid;grid-template-columns:repeat(3,1fr);gap:.45rem;margin-bottom:.7rem}' +
    '.cm-skin{background:#17102a;border:1px solid #3b2a5e;border-radius:12px;color:#e9d5ff;padding:.45rem .2rem;cursor:pointer;font-weight:700;font-size:.78rem;min-height:64px;display:flex;flex-direction:column;align-items:center;gap:.25rem}' +
    '.cm-skin img{width:34px;height:34px;object-fit:contain}' +
    '.cm-skin.cm-ativa{border-color:#c4b5fd;background:#2a1450;box-shadow:0 0 0 1px #7c3aed,0 6px 18px rgba(124,58,237,.45)}' +
    '.cm-erro{display:none;background:#3d0f1e;border:1px solid #c81e3a;color:#fecdd3;border-radius:10px;padding:.55rem .7rem;margin-bottom:.7rem;font-size:.9rem}' +
    '.cm-ferramentas{display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.7rem}.cm-ferramentas button{flex:1;background:#17102a;color:#e9d5ff;border:1px solid #4c2a86;border-radius:12px;padding:.6rem .4rem;font-weight:800;cursor:pointer;min-height:44px}' +
    '#cris-dado-overlay{transition:opacity .55s ease;position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;pointer-events:none;background:radial-gradient(60% 50% at 50% 55%,rgba(76,29,149,.35),transparent 70%)}' +
    '.cm-dado3d{width:128px;height:128px;position:relative;transform-style:preserve-3d}' +
    '.cm-face{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:3rem;font-weight:900;color:#fff;background:linear-gradient(145deg,#5b21b6,#1e0a3d);border:2px solid #c4b5fd;border-radius:22px;box-shadow:inset 0 0 34px rgba(0,0,0,.65),0 24px 50px rgba(0,0,0,.6);backface-visibility:hidden;text-shadow:0 3px 14px rgba(0,0,0,.8)}' +
    '.cm-dado-legenda{position:absolute;left:50%;transform:translateX(-50%);bottom:16dvh;background:rgba(10,10,16,.92);border:1px solid #7c3aed;color:#fff;border-radius:999px;padding:.55rem 1.1rem;font-weight:800;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}' +
    '#cris-mesa-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(118px + env(safe-area-inset-bottom));z-index:99998;display:none;background:rgba(18,12,34,.97);border:1px solid #7c3aed;color:#fff;border-radius:14px;padding:.7rem 1rem;font-weight:700;box-shadow:0 18px 44px rgba(0,0,0,.6);max-width:92vw;text-align:center}' +
    '@media (max-width:1023px){#cris-mesa-btn{top:auto;bottom:calc(112px + env(safe-area-inset-bottom));right:.6rem;padding:.6rem .8rem;font-size:.85rem}' +
    '#cris-mesa-painel{left:.5rem;right:.5rem;top:auto;bottom:calc(112px + env(safe-area-inset-bottom));width:auto;max-height:calc(100dvh - 190px)}}' +
    /* Chat Portrait (84): avatar+nome+elemento, balões de fala sobre o token */
    '.cm-msg{display:flex;gap:.6rem;align-items:flex-start;padding:.55rem .65rem;border-radius:14px}' +
    '.cm-avatar{flex:0 0 auto;width:42px;height:42px;border-radius:50%;object-fit:cover;border:2px solid var(--cm-cor,#a347ff);box-shadow:0 0 0 2px rgba(0,0,0,.55),0 6px 16px rgba(0,0,0,.55),0 0 14px var(--cm-cor,#a347ff);background:#17102a}' +
    '.cm-avatar-inicial{display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-weight:900;font-size:1.15rem;color:#fff;text-shadow:0 1px 3px #000}' +
    '.cm-msg-corpo{flex:1;min-width:0}' +
    '.cm-msg-topo{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;line-height:1.2}' +
    '.cm-msg-topo b{color:#fff;font-size:.92rem}' +
    '.cm-el-badge{display:inline-flex;align-items:center;gap:.25rem;border:1px solid var(--cm-cor,#a347ff);color:#fff;background:rgba(0,0,0,.45);border-radius:999px;padding:.08rem .45rem .08rem .3rem;font-size:.68rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase}' +
    '.cm-msg-hora{color:#8f7cc0;font-size:.7rem;margin-left:auto}' +
    '.cm-msg-texto{margin-top:.2rem;color:#efe9ff;word-break:break-word;line-height:1.4}' +
    '.cm-msg.cm-minha{background:linear-gradient(135deg,rgba(124,58,237,.28),rgba(10,10,16,.9));border-color:rgba(163,71,255,.55)}' +
    '.cm-msg.cm-rolagem .cm-msg-texto{font-weight:800;color:#f0abfc}' +
    '.cm-balao{position:absolute;z-index:62;pointer-events:none;transform:translate(-50%,-100%);--cm-k:1;max-width:calc(240px*var(--cm-k));animation:cm-balao-entra .28s cubic-bezier(.2,1.4,.4,1)}' +
    '.cm-balao-caixa{position:relative;background:linear-gradient(180deg,rgba(26,17,46,.97),rgba(8,7,14,.97));border:calc(1.5px*var(--cm-k)) solid var(--cm-cor,#a347ff);border-radius:calc(16px*var(--cm-k));padding:calc(8px*var(--cm-k)) calc(11px*var(--cm-k));box-shadow:0 calc(12px*var(--cm-k)) calc(30px*var(--cm-k)) rgba(0,0,0,.7),0 0 calc(20px*var(--cm-k)) var(--cm-cor,#a347ff);color:#fff;font-size:calc(14px*var(--cm-k));font-weight:700;line-height:1.35;text-align:center;word-break:break-word}' +
    '.cm-balao-caixa::after{content:"";position:absolute;left:50%;bottom:calc(-9px*var(--cm-k));width:calc(14px*var(--cm-k));height:calc(14px*var(--cm-k));transform:translateX(-50%) rotate(45deg);background:rgba(8,7,14,.97);border-right:calc(1.5px*var(--cm-k)) solid var(--cm-cor,#a347ff);border-bottom:calc(1.5px*var(--cm-k)) solid var(--cm-cor,#a347ff)}' +
    '.cm-balao-nome{display:flex;align-items:center;justify-content:center;gap:calc(5px*var(--cm-k));font-family:Georgia,serif;font-size:calc(11px*var(--cm-k));letter-spacing:.1em;text-transform:uppercase;color:var(--cm-cor,#c4b5fd);margin-bottom:calc(3px*var(--cm-k))}' +
    '.cm-balao.cm-saindo{transition:opacity .5s,transform .5s;opacity:0;transform:translate(-50%,-112%)}' +
    '@keyframes cm-balao-entra{from{opacity:0;transform:translate(-50%,-86%) scale(.85)}to{opacity:1;transform:translate(-50%,-100%) scale(1)}}' +
    '@media (prefers-reduced-motion:reduce){.cm-balao{animation:none}}' +
    /* Extras da mesa (84): quest/calendário/som/handout/clima/macros/loja/diário/pistas/portas/armadilhas */
    '.cm-sec{border:1px solid #3b2a5e;border-radius:14px;margin-bottom:.55rem;background:rgba(10,10,16,.55);overflow:hidden}' +
    '.cm-sec>summary{cursor:pointer;padding:.7rem .8rem;font-weight:900;color:#e9d5ff;list-style:none;min-height:44px;box-sizing:border-box;display:flex;align-items:center;gap:.45rem}' +
    '.cm-sec>summary::-webkit-details-marker{display:none}.cm-sec>summary::after{content:"›";margin-left:auto;color:#a78bfa;font-size:1.2rem}' +
    '.cm-sec[open]>summary::after{transform:rotate(90deg)}' +
    '.cm-sec-corpo{padding:0 .8rem .8rem}' +
    '.cm-item{display:flex;gap:.5rem;align-items:flex-start;background:#0a0a10;border:1px solid #2a1a4d;border-radius:11px;padding:.55rem .65rem;margin-bottom:.45rem;word-break:break-word}' +
    '.cm-item>div{flex:1;min-width:0}.cm-item small{color:#a992d6;display:block;line-height:1.35}' +
    '.cm-item button{background:#241a3d;color:#e9d5ff;border:1px solid #4c2a86;border-radius:9px;min-width:40px;min-height:40px;cursor:pointer;font-weight:800;flex:0 0 auto}' +
    '.cm-item .cm-feita{opacity:.55;text-decoration:line-through}' +
    '.cm-tag{display:inline-block;border:1px solid #7c3aed;color:#d9c8ff;border-radius:999px;padding:.05rem .45rem;font-size:.68rem;font-weight:800;margin-left:.35rem;vertical-align:1px}' +
    '.cm-grid2{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}.cm-grid2 button,.cm-wide{background:#17102a;color:#e9d5ff;border:1px solid #4c2a86;border-radius:11px;padding:.6rem .45rem;font-weight:800;cursor:pointer;min-height:44px;width:100%}' +
    '.cm-grid2 button.cm-ativa,.cm-wide.cm-ativa{background:linear-gradient(135deg,#8b3dff,#5b21b6);color:#fff}' +
    '.cm-campo{width:100%;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;padding:.6rem .7rem;font-size:16px;min-height:44px;box-sizing:border-box;margin-bottom:.45rem}' +
    'textarea.cm-campo{min-height:76px;resize:vertical}' +
    '.cm-tray{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap;margin-bottom:.6rem}' +
    '.cm-tray .cm-tray-d{display:flex;align-items:center;gap:.2rem;background:#17102a;border:1px solid #3b2a5e;border-radius:11px;padding:.25rem}' +
    '.cm-tray button{background:#241a3d;color:#fff;border:0;border-radius:8px;min-width:38px;min-height:40px;font-weight:900;cursor:pointer}' +
    '.cm-tray b{min-width:1.4rem;text-align:center}' +
    '.cm-hotbar{display:flex;gap:.4rem;flex-wrap:wrap}.cm-hotbar button{background:linear-gradient(180deg,#2a1450,#120a24);color:#fff;border:1px solid #7c3aed;border-radius:12px;min-width:52px;min-height:52px;padding:.35rem;font-weight:900;cursor:pointer;font-size:.8rem}' +
    '.cm-ini-foto{width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #7c3aed;flex:0 0 auto}' +
    '.cm-ini.cm-turno{border-color:#f0abfc;background:#2a1450;box-shadow:0 0 0 1px #a347ff,0 8px 22px rgba(124,58,237,.45)}' +
    '.cm-ini-nome{flex:1;min-width:0}.cm-ini-nome small{color:#a992d6;display:block}' +
    '#cm-clima{position:fixed;inset:0;z-index:99990;pointer-events:none;overflow:hidden}' +
    '#cm-clima i{position:absolute;top:-4%;border-radius:99px;opacity:.75;animation:cm-cair linear infinite}' +
    '@keyframes cm-cair{to{transform:translateY(112dvh) translateX(var(--cm-dx,0))}}' +
    '#cm-clima.cm-nevoa{background:radial-gradient(70% 45% at 30% 85%,rgba(203,213,225,.20),transparent 70%),radial-gradient(60% 40% at 75% 95%,rgba(148,163,184,.16),transparent 70%);animation:cm-nevoa-mexe 9s ease-in-out infinite alternate}' +
    '@keyframes cm-nevoa-mexe{from{transform:translateX(-2%)}to{transform:translateX(2%)}}' +
    '#cm-visao{position:fixed;inset:0;z-index:99989;pointer-events:none}' +
    '.cm-mundi{position:relative;border-radius:14px;overflow:hidden;border:1px solid #4c2a86;margin-bottom:.5rem;background:#0a0a10}' +
    '.cm-mundi img{width:100%;display:block}' +
    '.cm-pin{position:absolute;transform:translate(-50%,-100%);background:none;border:0;cursor:pointer;font-size:1.35rem;filter:drop-shadow(0 3px 6px #000);padding:6px}' +
    '.cm-pin span{display:block;font-size:.62rem;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap}' +
    '@media (prefers-reduced-motion:reduce){#cm-clima i,#cm-clima.cm-nevoa{animation:none}}' +
    'body.cm-espectador #cris-mesa-btn,body.cm-espectador #cris-mesa-painel,body.cm-espectador #cf-tools,body.cm-espectador .navbar-container,body.cm-espectador .zoom-button-container{display:none!important}' +
    'body.cm-tv #cris-mesa-btn,body.cm-tv #cf-tools,body.cm-tv .navbar-container{display:none!important}' +
    'body.cm-alto-contraste{filter:contrast(1.25) saturate(1.1)}' +
    'body.cm-sem-movimento *,body.cm-sem-movimento *::before,body.cm-sem-movimento *::after{animation:none!important;transition:none!important}' +
    'body.cm-tv .map-img{filter:saturate(1.15) contrast(1.06)}' +
    'body.cm-iluminacao .token-component{filter:drop-shadow(10px 14px 10px rgba(0,0,0,.75))}' +
    'body.cm-iluminacao .map-container{box-shadow:inset 0 0 180px rgba(0,0,0,.85)}' +
    '#cm-mapa-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;pointer-events:none}' +
    '.cm-burst{position:fixed;left:50%;top:42%;z-index:100001;pointer-events:none;font-size:2.6rem;animation:cm-burst 1.4s ease-out forwards;text-shadow:0 0 26px currentColor}' +
    '@keyframes cm-burst{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1}100%{opacity:0;transform:translate(-50%,-130%) scale(1.7)}}' +
    '.cm-tela-cheia{position:fixed;inset:0;z-index:100002;background:#050508;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:1.4rem;text-align:center;color:#fff}' +
    '.cm-tela-cheia img{max-width:min(920px,94vw);max-height:68dvh;border-radius:18px;border:1px solid #a347ff;box-shadow:0 30px 90px rgba(0,0,0,.8)}' +
    '.cm-tela-cheia h2{font-family:Georgia,serif;letter-spacing:.1em;margin:0}' +
    '.cm-tela-cheia p{max-width:640px;color:#d9c8ff;line-height:1.55}' +
    '.cm-tela-cheia button{background:linear-gradient(135deg,#8b3dff,#5b21b6);color:#fff;border:0;border-radius:999px;padding:.7rem 1.4rem;font-weight:900;cursor:pointer;min-height:48px}' +
    /* ===== Aba dedicada de Módulos (85) + tema da campanha que pinta de verdade ===== */
    'body{--cm-tema:#b08a4f;--cm-tema2:#6e5636}' +
    'body[data-tema-campanha="sangue"]{--cm-tema:#b3232f;--cm-tema2:#6e1a22}' +
    'body[data-tema-campanha="conhecimento"]{--cm-tema:#c9a227;--cm-tema2:#7d6414}' +
    'body[data-tema-campanha="medo"]{--cm-tema:#4f8f86;--cm-tema2:#2e554f}' +
    'body[data-tema-campanha="roxo"]{--cm-tema:#7a5aa6;--cm-tema2:#4a3866}' +
    '#cris-mesa-btn{background:linear-gradient(135deg,var(--cm-tema2),#1a0f33)!important;border-color:var(--cm-tema)!important;box-shadow:0 10px 28px rgba(0,0,0,.55),0 0 22px var(--cm-tema)}' +
    '#cris-mesa-painel{border-color:var(--cm-tema)}' +
    'body.cris-na-mesa .map-img{box-shadow:0 0 0 1px var(--cm-tema),0 30px 80px rgba(0,0,0,.75),0 0 70px var(--cm-tema)}' +
    '#cm-modulos-aba{position:fixed;inset:0;z-index:99998;display:none;flex-direction:column;background:radial-gradient(90% 55% at 50% -8%,rgba(124,58,237,.42),transparent 62%),radial-gradient(55% 40% at 108% 112%,rgba(200,30,58,.18),transparent 65%),radial-gradient(50% 38% at -8% 105%,rgba(59,130,246,.12),transparent 65%),#07070c;color:#f3efff}' +
    '#cm-modulos-aba.aberta{display:flex}' +
    '.cm-mod-topo{flex:0 0 auto;padding:calc(.7rem + env(safe-area-inset-top)) .9rem .65rem;border-bottom:1px solid rgba(163,71,255,.35);background:linear-gradient(180deg,rgba(26,17,46,.92),rgba(10,10,16,.88));backdrop-filter:blur(14px)}' +
    '.cm-mod-topo::before{content:"";display:block;height:3px;margin:-.7rem -.9rem .65rem;background:linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%)}' +
    '.cm-mod-linha{display:flex;align-items:center;gap:.6rem;max-width:980px;margin:0 auto;width:100%}' +
    '.cm-mod-titulo{flex:1;min-width:0}.cm-mod-titulo h2{margin:0;font-family:Georgia,serif;font-size:1.28rem;letter-spacing:.06em;text-transform:uppercase}' +
    '.cm-mod-titulo small{color:#b79ced;display:block;margin-top:.1rem;font-size:.8rem}' +
    '.cm-mod-fechar{flex:0 0 auto;width:46px;height:46px;border-radius:50%;background:#17102a;color:#fff;border:1px solid var(--cm-tema);font-size:1.1rem;font-weight:900;cursor:pointer}' +
    '.cm-mod-busca{max-width:980px;margin:.65rem auto 0;width:100%;display:block;background:rgba(7,7,12,.9);color:#fff;border:1px solid rgba(163,71,255,.5);border-radius:999px;padding:.7rem 1.05rem;font-size:16px;min-height:48px;box-sizing:border-box;outline:none}' +
    '.cm-mod-busca:focus{border-color:var(--cm-tema);box-shadow:0 0 0 2px rgba(163,71,255,.35),0 0 24px rgba(124,58,237,.35)}' +
    '.cm-mod-cats{display:flex;gap:.45rem;overflow-x:auto;padding:.6rem .1rem .15rem;max-width:980px;margin:0 auto;width:100%;scrollbar-width:none;box-sizing:border-box}' +
    '.cm-mod-cats::-webkit-scrollbar{display:none}' +
    '.cm-mod-cat{flex:0 0 auto;background:#17102a;color:#d9c8ff;border:1px solid #3b2a5e;border-radius:999px;padding:.5rem .9rem;font-weight:800;cursor:pointer;min-height:42px;font-size:.88rem}' +
    '.cm-mod-cat.cm-ativa{background:linear-gradient(135deg,var(--cm-tema2),#2a1450);color:#fff;border-color:var(--cm-tema);box-shadow:0 6px 18px rgba(0,0,0,.45),0 0 16px var(--cm-tema)}' +
    '.cm-mod-corpo{flex:1 1 auto;overflow:auto;overscroll-behavior:contain;padding:.85rem .9rem calc(1.2rem + env(safe-area-inset-bottom))}' +
    '.cm-mod-corpo .cm-modulos{max-width:980px;margin:0 auto}' +
    '@media (min-width:760px){.cm-mod-corpo .cm-modulos{display:grid;grid-template-columns:1fr 1fr;gap:.7rem;align-items:start}.cm-mod-corpo .cm-sec{margin-bottom:0}}' +
    '#cm-modulos-aba .cm-sec{border:1px solid rgba(163,71,255,.38);border-radius:16px;background:linear-gradient(180deg,rgba(30,18,54,.72),rgba(11,9,19,.9));box-shadow:0 14px 34px rgba(0,0,0,.45),inset 0 1px 0 rgba(216,180,254,.12);margin-bottom:.65rem}' +
    '#cm-modulos-aba .cm-sec>summary{padding:.85rem .9rem;font-size:.98rem;letter-spacing:.02em}' +
    '#cm-modulos-aba .cm-sec[open]{border-color:var(--cm-tema);box-shadow:0 16px 40px rgba(0,0,0,.5),0 0 22px rgba(124,58,237,.28)}' +
    '.cm-sec-cat{display:inline-block;margin-left:.45rem;border:1px solid rgba(163,71,255,.55);color:#cbb8ff;border-radius:999px;padding:.05rem .5rem;font-size:.64rem;font-weight:900;letter-spacing:.07em;text-transform:uppercase;vertical-align:2px}' +
    '.cm-mod-vazio{max-width:980px;margin:2rem auto;text-align:center;color:#b79ced;line-height:1.6}' +
    '.cm-tensao-linha{display:flex;flex-wrap:wrap;gap:.4rem}.cm-tensao-linha button{flex:1 1 40px;min-height:46px}' +
    '@keyframes cm-dano-flash{0%{opacity:.85}100%{opacity:0}}' +
    '.cm-dano-flash{position:fixed;inset:0;z-index:100000;pointer-events:none;background:radial-gradient(75% 65% at 50% 50%,transparent 45%,rgba(200,30,58,.55) 100%);animation:cm-dano-flash .8s ease-out forwards}' +
    '.cm-cura-flash{background:radial-gradient(75% 65% at 50% 50%,transparent 45%,rgba(52,211,153,.45) 100%)}';
  document.head.appendChild(st);


  /* ===== Tema Ordem Paranormal da Mesa (77) ===== */
  var stTema = document.createElement('style');
  stTema.textContent =
    'body.cris-na-mesa{background:#07070c!important}' +
    'body.cris-na-mesa .virtual-table-container{background:radial-gradient(90% 60% at 50% -10%,rgba(124,58,237,.28),transparent 60%),radial-gradient(60% 45% at 105% 110%,rgba(200,30,58,.14),transparent 65%),radial-gradient(50% 40% at -5% 105%,rgba(59,130,246,.10),transparent 65%),#07070c;min-height:100dvh}' +
    'body.cris-na-mesa .map-container{background-image:linear-gradient(rgba(163,71,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(163,71,255,.045) 1px,transparent 1px);background-size:44px 44px}' +
    'body.cris-na-mesa .map-img{border-radius:14px;box-shadow:0 0 0 1px rgba(163,71,255,.45),0 30px 80px rgba(0,0,0,.75),0 0 70px rgba(124,58,237,.22)}' +
    /* toolbar desktop + mobile */
    'body.cris-na-mesa .navbar-container{background:linear-gradient(180deg,rgba(24,14,44,.94),rgba(9,8,15,.96))!important;border-color:rgba(163,71,255,.35)!important;box-shadow:0 18px 50px rgba(0,0,0,.65),inset 0 1px 0 rgba(216,180,254,.14);backdrop-filter:blur(14px)}' +
    'body.cris-na-mesa .navbar-container .button{border-radius:14px;margin:6px;transition:background .18s,transform .18s,box-shadow .18s}' +
    'body.cris-na-mesa .navbar-container .button:hover{background:rgba(124,58,237,.22);box-shadow:inset 0 0 0 1px rgba(196,181,253,.45),0 8px 22px rgba(124,58,237,.35);transform:translateY(-1px)}' +
    'body.cris-na-mesa .navbar-container img{filter:drop-shadow(0 4px 10px rgba(124,58,237,.45))}' +
    '@media (max-width:1023px){body.cris-na-mesa .navbar-container{height:86px!important;padding:8px 10px calc(8px + env(safe-area-inset-bottom))!important;border-top:1px solid rgba(163,71,255,.4)!important;border-radius:20px 20px 0 0}' +
    'body.cris-na-mesa .navbar-container .button{margin:0;padding:4px 2px;min-width:58px;text-align:center;font-size:11px!important;color:#d9c8ff!important}' +
    'body.cris-na-mesa .navbar-container .button img{height:30px!important;width:auto!important;margin:0 auto 2px}}' +
    /* zoom compacto em pilula de vidro */
    'body.cris-na-mesa .zoom-button-container{z-index:9998;background:rgba(16,10,30,.88);border:1px solid rgba(163,71,255,.5);border-radius:999px;padding:3px;box-shadow:0 14px 36px rgba(0,0,0,.6),0 0 24px rgba(124,58,237,.28);backdrop-filter:blur(12px);overflow:hidden}' +
    'body.cris-na-mesa .zoom-button{width:38px!important;height:38px!important;background:linear-gradient(145deg,#7c3aed,#4c1d95)!important;border:0!important;border-radius:999px!important;color:#fff;font-size:18px;font-weight:800}' +
    'body.cris-na-mesa .zoom-button:hover{filter:brightness(1.18)}' +
    'body.cris-na-mesa .zoom-value{width:56px!important;height:38px!important;line-height:38px!important;background:transparent!important;border:0!important;font-size:14px!important;font-weight:800;color:#e9d5ff!important}' +
    '@media (max-width:1023px){body.cris-na-mesa .zoom-button-container{flex-direction:row!important;right:auto!important;left:.6rem;bottom:calc(96px + env(safe-area-inset-bottom))!important;transform:none!important}}' +
    /* tela criar cena / sem cena: cartao de vidro em tela cheia */
    'body.cris-na-mesa .no-scene-container,body.cris-na-mesa .initial-view-container{position:fixed!important;inset:0;z-index:9000;width:100%!important;min-height:100dvh!important;background:radial-gradient(80% 55% at 50% -5%,rgba(124,58,237,.5),transparent 62%),radial-gradient(55% 40% at 110% 115%,rgba(200,30,58,.22),transparent 65%),linear-gradient(180deg,#0d0718,#07070c 70%)!important;padding:1rem;box-sizing:border-box;overflow:auto}' +
    'body.cris-na-mesa .initial-view-content,body.cris-na-mesa .no-scene-container>*{width:min(560px,94vw)!important;max-height:calc(100dvh - 2rem);overflow:auto;background:linear-gradient(180deg,rgba(30,18,54,.88),rgba(11,9,19,.94));border:1px solid rgba(163,71,255,.45);border-radius:24px;padding:1.6rem 1.4rem!important;box-shadow:0 34px 90px rgba(0,0,0,.72),0 0 60px rgba(124,58,237,.22),inset 0 1px 0 rgba(216,180,254,.16);backdrop-filter:blur(16px);box-sizing:border-box}' +
    'body.cris-na-mesa .initial-view-content h1,body.cris-na-mesa .no-scene-container h1{font-size:clamp(1.15rem,6vw,2rem)!important;word-break:break-word;max-width:100%;line-height:1.18!important;letter-spacing:.02em;text-transform:none!important;text-shadow:0 4px 26px rgba(163,71,255,.55);margin:.4rem 0 .2rem!important;overflow-wrap:anywhere}' +
    'body.cris-na-mesa .initial-view-content img,body.cris-na-mesa .no-scene-container img{filter:drop-shadow(0 0 18px rgba(163,71,255,.65))}' +
    'body.cris-na-mesa .text-input{background:rgba(7,7,12,.85)!important;border:1px solid rgba(163,71,255,.4)!important;border-radius:12px!important;min-height:48px}' +
    'body.cris-na-mesa .text-input:focus{outline:2px solid rgba(163,71,255,.75);outline-offset:1px}' +
    'body.cris-na-mesa .img-input-label{display:flex!important;align-items:center;justify-content:center;min-height:150px;border:1.5px dashed rgba(196,181,253,.55);border-radius:16px;background:radial-gradient(80% 100% at 50% 0%,rgba(124,58,237,.16),rgba(7,7,12,.55));padding:1rem;box-sizing:border-box;cursor:pointer;transition:border-color .18s,background .18s}' +
    'body.cris-na-mesa .img-input-label:hover{border-color:#c4b5fd;background:radial-gradient(80% 100% at 50% 0%,rgba(124,58,237,.3),rgba(7,7,12,.55))}' +
    'body.cris-na-mesa .confirm-button,body.cris-na-mesa .choose-button{border-radius:999px!important;min-height:46px;font-weight:800!important;letter-spacing:.02em}' +
    'body.cris-na-mesa .confirm-button{background:linear-gradient(135deg,#8b3dff,#5b21b6)!important;color:#fff!important;border:1px solid rgba(216,180,254,.6)!important;box-shadow:0 12px 30px rgba(124,58,237,.5)}' +
    'body.cris-na-mesa .choose-button{background:rgba(23,16,42,.9)!important;color:#e9d5ff!important;border:1px solid rgba(163,71,255,.5)!important}' +
    /* paineis e modais da mesa */
    'body.cris-na-mesa .vtt-modal-content{background:linear-gradient(180deg,rgba(28,17,50,.97),rgba(10,9,17,.98))!important;border:1px solid rgba(163,71,255,.42)!important;border-radius:20px!important;box-shadow:0 30px 80px rgba(0,0,0,.7);backdrop-filter:blur(14px)}' +
    'body.cris-na-mesa .vtt-modal-title,body.cris-na-mesa .modal-title{color:#e9d5ff!important;letter-spacing:.03em}' +
    'body.cris-na-mesa .scene-card,body.cris-na-mesa .token-card,body.cris-na-mesa .card{border:1px solid #2e2a23!important;border-radius:4px!important}' +
    'body.cris-na-mesa .token-component-active{border-color:#c4b5fd!important;box-shadow:0 0 0 2px rgba(163,71,255,.75),0 0 26px rgba(163,71,255,.65);border-radius:50%}' +
    'body.cris-na-mesa .initial-view-content *{max-width:100%!important;box-sizing:border-box}' +
    'body.cris-na-mesa .initial-view-content{scrollbar-width:thin;scrollbar-color:#7c3aed transparent}' +
    'body.cris-na-mesa .img-input-container,body.cris-na-mesa .img-preview-container{background:transparent!important;border:0!important;width:100%!important}' +
    'body.cris-na-mesa .img-input-label{width:100%!important}' +
    'body.cris-na-mesa .initial-view-content .title,body.cris-na-mesa .initial-view-content .campaign-title{font-size:clamp(1.2rem,6vw,1.9rem)!important;line-height:1.2!important;overflow-wrap:anywhere;text-align:center}' +
    'body.cris-na-mesa .initial-view-content{overflow-x:hidden!important}' +
    'body.cris-na-mesa .img-input,body.cris-na-mesa .img-preview{background:transparent!important;border:0!important}' +
    'body.cris-na-mesa .initial-view-content button{border-radius:999px!important;min-height:48px;font-weight:800!important;background:rgba(23,16,42,.92)!important;color:#e9d5ff!important;border:1px solid rgba(163,71,255,.55)!important;padding:.7rem 1.1rem}' +
    'body.cris-na-mesa .initial-view-content button:last-of-type{background:linear-gradient(135deg,#8b3dff,#5b21b6)!important;color:#fff!important;box-shadow:0 12px 30px rgba(124,58,237,.5)}' +
    'body.cris-na-mesa .cris-mobile-button img{filter:drop-shadow(0 0 14px rgba(163,71,255,.7))}' +
    '@media (prefers-reduced-motion:reduce){body.cris-na-mesa .navbar-container .button{transition:none}}' +
    /* proporcao mobile (78): cartao centrado 92vw altura auto, toolbar/zoom/chat proporcionais */
    '@media (max-width:1023px){' +
    'body.cris-na-mesa .initial-view-container,body.cris-na-mesa .no-scene-container{display:flex!important;align-items:center;justify-content:center;padding:16px 4vw!important}' +
    'body.cris-na-mesa .initial-view-content,body.cris-na-mesa .no-scene-container>*{width:min(560px,92vw)!important;height:auto!important;min-height:0!important;max-height:calc(100dvh - 32px)!important;margin:auto!important;padding:20px 18px!important;gap:12px;flex:0 1 auto!important;align-self:center;justify-content:flex-start!important}' +
    'body.cris-na-mesa .initial-view-content>*{flex:0 0 auto!important;margin-top:0!important;margin-bottom:0!important}' +
    'body.cris-na-mesa .initial-view-content .cris-mobile-button-container img{width:48px!important;height:auto}' +
    'body.cris-na-mesa .initial-view-content .title{font-size:clamp(1.05rem,5.4vw,1.55rem)!important;line-height:1.25!important;letter-spacing:.03em;word-spacing:.12em;text-align:center;overflow-wrap:anywhere;margin:2px 0 0!important}' +
    'body.cris-na-mesa .initial-view-content .sub-title{font-size:.95rem!important;line-height:1.35;text-align:center;margin:0!important}' +
    'body.cris-na-mesa .initial-view-content .cris-mobile-button-container{height:auto!important;margin:0!important;padding:0!important}' +
    'body.cris-na-mesa .initial-view-content .inputs-column{width:100%;height:auto!important;flex:0 0 auto!important;display:flex;flex-direction:column;justify-content:flex-start!important;gap:14px}' +
    'body.cris-na-mesa .initial-view-content .input-container,body.cris-na-mesa .initial-view-content .img-input-container,body.cris-na-mesa .initial-view-content .img-preview-container{height:auto!important;flex:0 0 auto!important;margin:0!important}' +
    'body.cris-na-mesa .initial-view-content .input-label{font-size:.9rem;margin-bottom:6px}' +
    'body.cris-na-mesa .initial-view-content .text-input{width:100%!important;min-height:46px;font-size:16px}' +
    'body.cris-na-mesa .initial-view-content .img-input,body.cris-na-mesa .initial-view-content .img-preview{height:auto!important;min-height:0!important}' +
    'body.cris-na-mesa .img-input-label{min-height:118px!important;padding:14px!important;font-size:.98rem;text-align:center}' +
    'body.cris-na-mesa .initial-view-content button{width:100%;min-height:46px;padding:.6rem 1rem}' +
    'body.cris-na-mesa:has(.initial-view-container) #cris-mesa-btn,body.cris-na-mesa:has(.no-scene-container) #cris-mesa-btn,body.cris-na-mesa:has(.initial-view-container) .zoom-button-container{display:none!important}' +
    'body.cris-na-mesa .navbar-container{height:calc(68px + env(safe-area-inset-bottom))!important;padding:6px 6px calc(6px + env(safe-area-inset-bottom))!important}' +
    'body.cris-na-mesa .navbar-container .button{flex:1 1 0;min-width:0!important;padding:2px 1px;font-size:10.5px!important;line-height:1.15}' +
    'body.cris-na-mesa .navbar-container .button img{height:25px!important;margin:0 auto 1px}' +
    'body.cris-na-mesa .zoom-button-container{left:10px;bottom:calc(80px + env(safe-area-inset-bottom))!important;padding:2px}' +
    'body.cris-na-mesa .zoom-button{width:34px!important;height:34px!important;font-size:16px}' +
    'body.cris-na-mesa .zoom-value{width:46px!important;height:34px!important;line-height:34px!important;font-size:13px!important}' +
    '#cris-mesa-btn{right:10px;bottom:calc(80px + env(safe-area-inset-bottom));padding:.55rem .8rem;font-size:.84rem;min-height:42px}' +
    '#cris-mesa-painel{left:10px;right:10px;bottom:calc(132px + env(safe-area-inset-bottom));max-height:calc(100dvh - 150px)}' +
    '}';
  document.head.appendChild(stTema);

  var meuNome = 'Agente', meuUid = null, campanhaId = null, poll = null, logId = null, donoCampanha = null;
  var meuAvatar = '', meuElemento = '', baloesVistos = null, tokensCache = [], agentesCache = [], metaCache = {}, cacheTs = 0;
  var docCache = {}, somTocadoTs = 0, climaAtual = '', visaoOn = false, tray = {}, idiomaFalar = '', idiomasConhecidos = null;
  var cenasCache = [], cenaAtualId = '', notifVistaTs = null;
  var npcAtual = null, modBusca = '', modCategoria = 'todos', modAbertos = null, fonteUi = 100;
  try { fonteUi = Math.max(80, Math.min(140, Number(localStorage.getItem('cris-fonte-ui')) || 100)); } catch (e) {}
  if (fonteUi !== 100) document.documentElement.style.fontSize = fonteUi + '%';
  var IDIOMAS = [['', 'Comum'], ['latim', 'Latim ritual'], ['sangue', 'Língua do Sangue'], ['morte', 'Sussurro da Morte'], ['energia', 'Estática'], ['conhecimento', 'Sigilos'], ['medo', 'Língua do Medo']];
  function souMestre() { return !!(meuUid && donoCampanha && meuUid === donoCampanha); }
  function ehMestre() { return souMestre(); }
  try {
    if (localStorage.getItem('cris-contraste') === '1') document.body.classList.add('cm-alto-contraste');
    if (localStorage.getItem('cris-sem-movimento') === '1') document.body.classList.add('cm-sem-movimento');
  } catch (e) {}
  function aplicarIdiomaShell(lang) {
    var textos = {
      pt: { dados: 'Dados', chat: 'Chat', iniciativa: 'Iniciativa', modulos: 'Módulos',
        titulo: 'Módulos da mesa', busca: 'Buscar módulo… (ex.: clima, dano, quest)', fechar: 'Fechar módulos' },
      en: { dados: 'Dice', chat: 'Chat', iniciativa: 'Initiative', modulos: 'Modules',
        titulo: 'Table modules', busca: 'Search modules… (e.g. weather, damage, quest)', fechar: 'Close modules' },
      es: { dados: 'Dados', chat: 'Chat', iniciativa: 'Iniciativa', modulos: 'Módulos',
        titulo: 'Módulos de la mesa', busca: 'Buscar módulo… (ej.: clima, daño, misión)', fechar: 'Cerrar módulos' }
    };
    var t = textos[lang] || textos.pt;
    document.querySelectorAll('#cris-mesa-painel [data-aba]').forEach(function (b) {
      var chave = b.getAttribute('data-aba');
      if (t[chave]) b.textContent = t[chave];
    });
    var h = document.querySelector('#cm-modulos-aba .cm-mod-topo h2');
    if (h) h.textContent = t.titulo;
    var busca = document.querySelector('.cm-mod-busca');
    if (busca) busca.placeholder = t.busca;
    var fechar = document.querySelector('.cm-mod-fechar');
    if (fechar) fechar.setAttribute('aria-label', t.fechar);
  }
  function salvarCampo(campo, valor, msgOk) {
    docCache[campo] = valor;
    return garantirDoc().then(function () {
      var d = {}; d[campo] = valor;
      return api('/api/fs/update', { path: caminho(), data: d });
    }).then(function () { if (msgOk) toast(msgOk); atualizar(); })
      .catch(function () { erro('Não consegui salvar. Tenta de novo.'); });
  }
  /* mutação sobre o doc fresco: não apaga o que outra pessoa acabou de gravar */
  function mutarCampo(campo, fn, msgOk) {
    return garantirDoc().then(function (doc) {
      var valor = fn(doc ? doc[campo] : undefined, doc || {});
      docCache[campo] = valor;
      var d = {}; d[campo] = valor;
      return api('/api/fs/update', { path: caminho(), data: d });
    }).then(function () { if (msgOk) toast(msgOk); atualizar(); })
      .catch(function () { erro('Não consegui salvar. Tenta de novo.'); });
  }
  function lista(campo) { return (docCache[campo] || []).slice(); }
  function addItem(campo, item, max, msgOk) {
    return mutarCampo(campo, function (atual) {
      var l = (atual || []).slice(); l.push(item); return l.slice(-(max || 60));
    }, msgOk);
  }
  function delItem(campo, id) {
    return mutarCampo(campo, function (atual) {
      return (atual || []).filter(function (i) { return i.id !== id; });
    }, 'Removido.');
  }
  function novoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function embaralhar(texto, idioma) {
    var runas = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    var seed = 0; for (var i = 0; i < idioma.length; i++) seed += idioma.charCodeAt(i) * (i + 3);
    return String(texto).split('').map(function (c, i) {
      if (/\s/.test(c)) return c;
      return runas[(c.charCodeAt(0) * 7 + seed + i * 3) % runas.length];
    }).join('');
  }
  function conheceIdioma(idioma) {
    if (!idioma) return true;
    if (idiomasConhecidos === null) {
      try { idiomasConhecidos = JSON.parse(localStorage.getItem('cris-idiomas' + (meuUid ? '-' + meuUid : '')) || '[]'); }
      catch (e) { idiomasConhecidos = []; }
    }
    return idiomasConhecidos.indexOf(idioma) >= 0 || idioma === meuElemento;
  }
  var ELEMENTOS_CHAT = {
    sangue: { nome: 'Sangue', cor: '#b3232f', icone: '<path d="M12.2 2.8c2.9 4.6 6.1 8.1 5.9 11.2-.2 3.6-2.8 6-6.1 5.9-3.2-.1-5.7-2.7-5.5-6.2.2-3.2 3-6.6 5.7-10.9z"/>' },
    morte: { nome: 'Morte', cor: '#9aa0a8', icone: '<path d="M12.2 2.8v14.4M6.8 8.1h10.5M7.9 21.2h8.4M9.1 17.4h6.1"/>' },
    energia: { nome: 'Energia', cor: '#7a5aa6', icone: '<path d="M13.4 2.4 5.2 13.6h5.1L9.4 21.6l8.4-11.4h-5.2z"/>' },
    conhecimento: { nome: 'Conhecimento', cor: '#c9a227', icone: '<path d="M2.2 12.1c2.4-3.9 5.8-6 9.9-5.9 4 .1 7.3 2.3 9.7 6-2.5 3.8-5.9 5.9-9.9 5.8-4-.1-7.2-2.3-9.7-5.9z"/><circle cx="12.1" cy="12.1" r="3.1"/>' },
    medo: { nome: 'Medo', cor: '#4f8f86', icone: '<path d="M12.1 12.2c.2-1.8 2.2-2.6 3.6-1.5 1.7 1.3 1.4 4.2-.5 5.5-2.3 1.6-5.8.4-6.9-2.2-1.3-3.1.9-6.7 4.2-7.3 3.9-.7 7.6 2.4 7.7 6.4.1 4.7-3.9 8.4-8.6 8.2"/>' }
  };
  function elInfo(k) { return ELEMENTOS_CHAT[k] || null; }
  function elSvg(k, tam) { var e = elInfo(k); if (!e) return '';
    return '<svg viewBox="0 0 24 24" width="' + tam + '" height="' + tam + '" fill="none" stroke="' + e.cor + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="filter:url(#cf-rabisco)" aria-hidden="true">' + e.icone + '</svg>'; }
  function avatarHtml(m) {
    var e = elInfo(m.elemento), cor = e ? e.cor : '#a347ff';
    if (m.avatar) return '<img class="cm-avatar" style="--cm-cor:' + cor + '" src="' + esc(m.avatar) + '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;cm-avatar cm-avatar-inicial&quot; style=&quot;--cm-cor:' + cor + ';background:radial-gradient(circle at 38% 30%,' + cor + ',#17102a 78%)&quot;>' + esc(String(m.autor || '?').trim().charAt(0).toUpperCase()) + '</span>\'">';
    return '<span class="cm-avatar cm-avatar-inicial" style="--cm-cor:' + cor + ';background:radial-gradient(circle at 38% 30%,' + cor + ',#17102a 78%)">' + esc(String(m.autor || '?').trim().charAt(0).toUpperCase()) + '</span>';
  }
  function tokenDoAutor(m) {
    var autor = String(m.autor || '').trim().toLowerCase();
    var agente = agentesCache.find(function (a) {
      return (m.uid && a.uid === m.uid) || String(a.player || '').trim().toLowerCase() === autor || String(a.name || '').trim().toLowerCase() === autor;
    });
    return tokensCache.find(function (t) {
      var meta = metaCache[t.id] || {};
      return (agente && meta.charId === agente.id) ||
        String(t.name || '').trim().toLowerCase() === autor ||
        (agente && String(t.name || '').trim().toLowerCase() === String(agente.name || '').trim().toLowerCase());
    }) || null;
  }
  function mostrarBalao(m) {
    var img = document.querySelector('.map-img'), token = tokenDoAutor(m);
    if (!img || !token || !token.styles) return false;
    var e = elInfo(m.elemento), cor = e ? e.cor : '#a347ff';
    var id = 'cm-balao-' + String(token.id).replace(/[^a-zA-Z0-9_-]/g, '');
    var velho = document.getElementById(id); if (velho) velho.remove();
    var rect = img.getBoundingClientRect();
    var zoom = rect.width && img.offsetWidth ? rect.width / img.offsetWidth : 1;
    var k = Math.max(1, Math.min(4.5, 1 / Math.max(zoom, 0.12)));
    var el = document.createElement('div');
    el.id = id; el.className = 'cm-balao';
    el.style.setProperty('--cm-k', k.toFixed(2));
    el.style.setProperty('--cm-cor', cor);
    el.style.left = (token.styles.x + (token.styles.w || 150) / 2) + 'px';
    el.style.top = (token.styles.y - 118 * k) + 'px';
    el.innerHTML = '<div class="cm-balao-caixa"><div class="cm-balao-nome">' + elSvg(m.elemento, Math.round(14 * k)) + esc(m.autor) + (e ? ' · ' + e.nome : '') + '</div>' + esc(String(m.texto || '').slice(0, 220)) + '</div>';
    img.appendChild(el);
    var dur = Math.max(3200, Math.min(8000, 2600 + String(m.texto || '').length * 55));
    setTimeout(function () { el.classList.add('cm-saindo'); }, dur);
    setTimeout(function () { el.remove(); }, dur + 550);
    return true;
  }
  function refrescarTokens(doc) {
    if (doc && doc.foundry) metaCache = doc.foundry.tokensMeta || {};
    if (Date.now() - cacheTs < 5000) return Promise.resolve();
    cacheTs = Date.now();
    return Promise.all([
      api('/api/fs/get', { path: 'vtt/' + campanhaId }).catch(function () { return null; }),
      api('/api/fs/query', { collection: 'characters', filters: [{ field: 'campaignDocId', op: '==', value: campanhaId }] }).catch(function () { return null; })
    ]).then(function (rs) {
      var vtt = rs[0] && rs[0].doc && rs[0].doc.data;
      if (vtt && vtt.cenas) {
        cenasCache = vtt.cenas;
        var cena = vtt.cenas.find(function (c) { return c.id === vtt.currentPlayersCena; }) ||
          vtt.cenas.find(function (c) { return c.id === vtt.currentCena; }) || vtt.cenas[0];
        tokensCache = (cena && cena.tokens) || [];
        var novaCena = (cena && cena.id) || '';
        if (novaCena && cenaAtualId && novaCena !== cenaAtualId) {
          var trilha = (docCache.trilhas || {})[novaCena];
          if (trilha) tocarSom(trilha, true);
        }
        cenaAtualId = novaCena;
      }
      if (rs[1] && rs[1].docs) agentesCache = rs[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data); });
    }).catch(function () {});
  }
  var ultimoLogTs = 0, rolando = false, cenaAjustada = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(rota, corpo) {
    return fetch(rota, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status)); return d; }); });
  }
  function caminho() { return 'mesaExtras/' + campanhaId; }
  function lerDoc() { return api('/api/fs/get', { path: caminho() }).then(function (d) { return (d && d.doc && d.doc.data) || null; }); }
  function garantirDoc() {
    return lerDoc().then(function (doc) {
      if (doc) return doc;
      return api('/api/fs/set', { path: caminho(), data: { mensagens: [], iniciativa: [] }, merge: true })
        .then(function () { return { mensagens: [], iniciativa: [] }; });
    });
  }
  function erro(msg) {
    var el = document.querySelector('#cris-mesa-painel .cm-erro');
    if (el) {
      el.textContent = msg; el.style.display = 'block';
      clearTimeout(el._t); el._t = setTimeout(function () { el.style.display = 'none'; }, 6000);
    }
    toast('⚠ ' + msg);
  }
  function toast(msg) {
    var el = document.getElementById('cris-mesa-toast');
    if (!el) { el = document.createElement('div'); el.id = 'cris-mesa-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.style.display = 'block';
    clearTimeout(el._t); el._t = setTimeout(function () { el.style.display = 'none'; }, 4500);
  }
  function desenhar(doc) {
    if (!doc) return;
    docCache = doc;
    vozProcessarSinal(doc);
    aplicarClimaESom(doc);
    aplicarLuxos(doc);
    var notifs = (doc.notificacoes || []).filter(function (n) { return n.ts && Date.now() - n.ts < 60000 && (!n.autorUid || n.autorUid !== meuUid); });
    if (notifVistaTs === null) { notifVistaTs = notifs.length ? Math.max.apply(null, notifs.map(function (n) { return n.ts; })) : 0; }
    else notifs.forEach(function (n) {
      if (n.ts > notifVistaTs) { notifVistaTs = n.ts; toast('🔔 ' + n.titulo); }
    });
    var msgs = (doc.mensagens || []).slice(-40);
    refrescarTokens(doc).then(function () {
      var novas = msgs.filter(function (m) { return !m.rolagem && m.ts && Date.now() - m.ts < 15000; });
      if (baloesVistos === null) { baloesVistos = {}; novas.forEach(function (m) { baloesVistos[m.ts] = true; }); return; }
      novas.forEach(function (m) {
        if (!baloesVistos[m.ts]) { baloesVistos[m.ts] = true; mostrarBalao(m); }
      });
    });
    var painel = document.getElementById('cris-mesa-painel'); if (!painel) return;
    painel.querySelector('.cm-chat').innerHTML = msgs.length
      ? msgs.map(function (m) {
          var e = elInfo(m.elemento), cor = e ? e.cor : '#a347ff';
          var hora = m.ts ? new Date(m.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
          return '<div class="cm-msg' + (m.rolagem ? ' cm-rolagem' : '') + ((meuUid && m.uid === meuUid) ? ' cm-minha' : '') + '" style="--cm-cor:' + cor + '">' +
            avatarHtml(m) +
            '<div class="cm-msg-corpo"><div class="cm-msg-topo"><b>' + esc(m.autor) + '</b>' +
            (e ? '<span class="cm-el-badge">' + elSvg(m.elemento, 13) + e.nome + '</span>' : '') +
            '<span class="cm-msg-hora">' + hora + '</span></div>' +
            '<div class="cm-msg-texto">' + esc((m.idioma && !(meuUid && m.uid === meuUid) && !conheceIdioma(m.idioma)) ? embaralhar(m.texto, m.idioma) : m.texto) + '</div>' +
            (m.idioma ? '<small style="color:#8f7cc0">🗣 ' + esc((IDIOMAS.find(function (x) { return x[0] === m.idioma; }) || [m.idioma, m.idioma])[1]) + ((!(meuUid && m.uid === meuUid) && !conheceIdioma(m.idioma)) ? ' (você não entende)' : '') + '</small>' : '') +
            '</div></div>';
        }).join('')
      : '<div class="cm-msg">Nenhuma mensagem ainda. Rola um dado ou manda um oi.</div>';
    var ini = (doc.iniciativa || []).slice().sort(function (a, b) { return b.valor - a.valor; });
    var turnoNome = doc.turnoAtual || (ini[0] && ini[0].nome) || '';
    painel.querySelector('.cm-iniciativa').innerHTML = (ini.length
      ? ini.map(function (i) {
          var ag = agentesCache.find(function (a) { return String(a.name || '').toLowerCase() === String(i.nome).toLowerCase() || String(a.player || '').toLowerCase() === String(i.nome).toLowerCase(); });
          var foto = i.avatar || (ag && (ag.sheetPictureURL || ag.pictureURL)) || '';
          var conds = (doc.condicoesDuracao || []).filter(function (c) { return c.nome === i.nome; });
          return '<div class="cm-ini' + (i.nome === turnoNome ? ' cm-turno' : '') + '">' +
            (foto ? '<img class="cm-ini-foto" src="' + esc(foto) + '" alt="">' : '<span class="cm-avatar cm-avatar-inicial" style="width:38px;height:38px;background:radial-gradient(circle at 38% 30%,#a347ff,#17102a 78%)">' + esc(String(i.nome).charAt(0).toUpperCase()) + '</span>') +
            '<span class="cm-ini-nome"><b>' + esc(i.nome) + '</b>' + (i.nome === turnoNome ? '<span class="cm-tag">turno</span>' : '') +
            (conds.length ? '<small>' + conds.map(function (c) { return esc(c.condicao) + ' · ' + c.rodadas + ' rodada(s)'; }).join(' · ') + '</small>' : '') + '</span>' +
            '<span><b>' + esc(i.valor) + '</b><button type="button" class="cm-ini-del" data-nome="' + esc(i.nome) + '" aria-label="Remover">×</button></span></div>';
        }).join('') +
        '<div class="cm-ferramentas" style="margin-top:.6rem"><button type="button" class="cm-proximo-turno">▶ Próximo turno</button><button type="button" class="cm-ini-auto">Iniciativa automática</button></div>'
      : '<div class="cm-msg">Sem iniciativa. Adiciona nome e valor abaixo.</div>');
    var btnTurno = painel.querySelector('.cm-proximo-turno');
    if (btnTurno) btnTurno.addEventListener('click', function () {
      var idx = ini.findIndex(function (i) { return i.nome === turnoNome; });
      var prox = ini[(idx + 1) % ini.length];
      var conds = (docCache.condicoesDuracao || []).map(function (c) {
        return c.nome === prox.nome ? Object.assign({}, c, { rodadas: c.rodadas - 1 }) : c;
      }).filter(function (c) { return c.rodadas > 0; });
      garantirDoc().then(function () {
        return api('/api/fs/update', { path: caminho(), data: { turnoAtual: prox.nome, condicoesDuracao: conds } });
      }).then(function () { enviar('▶ Turno de ' + prox.nome, true); atualizar(); })
        .catch(function () { erro('Não consegui passar o turno.'); });
    });
    var btnAuto = painel.querySelector('.cm-ini-auto');
    if (btnAuto) btnAuto.addEventListener('click', function () {
      var listaIni = agentesCache.map(function (a) {
        return { nome: a.name || 'Agente', valor: 1 + Math.floor(Math.random() * 20) + (((a.attributes || {}).dex) || 0), avatar: a.sheetPictureURL || '' };
      });
      if (!listaIni.length) { erro('Sem agentes na campanha.'); return; }
      garantirDoc().then(function () {
        return api('/api/fs/update', { path: caminho(), data: { iniciativa: listaIni, turnoAtual: listaIni.slice().sort(function (a, b) { return b.valor - a.valor; })[0].nome } });
      }).then(function () { enviar('⚡ Iniciativa automática rolada pra todos os agentes!', true); atualizar(); })
        .catch(function () { erro('Não consegui rolar a iniciativa.'); });
    });
    desenharExtras(painel, doc);
    painel.querySelectorAll('.cm-ini-del').forEach(function (b) {
      b.addEventListener('click', function () { removerIniciativa(b.getAttribute('data-nome')); });
    });
    var chat = painel.querySelector('.cm-chat'); chat.scrollTop = chat.scrollHeight;
  }
  function atualizar() { if (!document.hidden) lerDoc().then(desenhar).catch(function () {}); }
  function appendMensagem(msg) {
    return garantirDoc().then(function () {
      return api('/api/fs/update', { path: caminho(), data: { mensagens: { __op: 'arrayUnion', values: [msg] } } });
    }).then(atualizar);
  }
  function enviar(texto, rolagem) {
    var msg = { autor: meuNome, texto: texto, ts: Date.now() + Math.random(), uid: meuUid || '', avatar: meuAvatar || '', elemento: meuElemento || '', idioma: rolagem ? '' : (idiomaFalar || '') };
    if (rolagem) msg.rolagem = true;
    /* otimista: quem enviou ve na hora (antes so via trocando de aba) */
    try {
      var otimista = Object.assign({}, docCache, { mensagens: ((docCache.mensagens || []).concat([msg])).slice(-80) });
      desenhar(otimista);
    } catch (e) {}
    return appendMensagem(msg).then(function () {
      if (docCache.discordWebhook && !rolagem) {
        fetch(docCache.discordWebhook, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: '💬 ' + meuNome + ': ' + texto }) }).catch(function () {});
      }
    }).catch(function () {
      try {
        var fila = JSON.parse(localStorage.getItem('cris-fila-offline') || '[]');
        fila.push({ campanhaId: campanhaId, msg: msg });
        localStorage.setItem('cris-fila-offline', JSON.stringify(fila.slice(-50)));
        toast('Offline: mensagem na fila, sobe ao reconectar.');
      } catch (e) { erro('Não consegui enviar (sessão ou conexão). Tenta de novo.'); }
    });
  }
  function gravarIniciativa(lista) {
    return garantirDoc().then(function () {
      return api('/api/fs/update', { path: caminho(), data: { iniciativa: lista } });
    }).then(atualizar).catch(function () { erro('Não consegui salvar a iniciativa.'); });
  }
  function removerIniciativa(nome) {
    lerDoc().then(function (doc) {
      gravarIniciativa(((doc && doc.iniciativa) || []).filter(function (i) { return i.nome !== nome; }));
    }).catch(function () { erro('Não consegui ler a iniciativa.'); });
  }
  /* --- dados: notação NdS, kh/kl, +/- --- */
  function rolarNotacao(notacao) {
    var m = String(notacao).trim().toLowerCase().replace(/\s+/g, '').match(/^(\d*)d(\d+)(kh|kl)?(\d*)([+-]\d+)?$/);
    if (!m) return null;
    var n = Math.min(20, Math.max(1, parseInt(m[1] || '1', 10))), lados = parseInt(m[2], 10);
    if (!(lados >= 2 && lados <= 1000)) return null;
    var dados = []; for (var i = 0; i < n; i++) dados.push(1 + Math.floor(Math.random() * lados));
    var usados = dados.slice();
    if (m[3]) {
      var k = Math.min(n, Math.max(1, parseInt(m[4] || '1', 10)));
      usados = dados.slice().sort(function (a, b) { return m[3] === 'kh' ? b - a : a - b; }).slice(0, k);
    }
    var mod = m[5] ? parseInt(m[5], 10) : 0;
    var total = usados.reduce(function (a, b) { return a + b; }, 0) + mod;
    return { notacao: n + 'd' + lados + (m[3] ? m[3] + (m[4] || '1') : '') + (mod ? (mod > 0 ? '+' : '') + mod : ''),
      dados: dados, usados: usados, mod: mod, total: total, lados: lados };
  }

  var SKIN_KEY='cris-dado-skin';
  function skinAtual(){try{return localStorage.getItem(SKIN_KEY+(meuUid?'-'+meuUid:''))||'cris';}catch(e){return 'cris';}}
  function skinInfo(){var k=skinAtual();return (window.CrisDados3D&&CrisDados3D.SKINS[k])||{label:'C.R.I.S.',img:'/img/skins/energia-skin-dice-icon.webp',cor:'#a347ff'};}
  function animarDado(resultado, legenda, skinChave) {
    var lista=(resultado.dados||[]).map(function(v){return {lados:resultado.lados,valor:v};});
    if(window.CrisDados3D){CrisDados3D.rolar({dados:lista,skin:skinChave||skinAtual(),legenda:legenda});return;}
    animarDadoCss(resultado,legenda);
  }
  var filaDadoCss=Promise.resolve();
  function animarDadoCss(resultado, legenda) {
    var p=filaDadoCss.then(function(){return animarDadoCssUma(resultado,legenda);}); filaDadoCss=p.catch(function(){}); return p;
  }
  function animarDadoCssUma(resultado, legenda) {
    return new Promise(function(resolve){
    var ov = document.getElementById('cris-dado-overlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'cris-dado-overlay'; document.body.appendChild(ov); }
    var faces = resultado.dados.slice(0, 6);
    ov.innerHTML = '<div style="display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;padding:1rem">' +
      faces.map(function (v) {
        return '<div class="cm-dado3d">' +
          '<div class="cm-face" style="transform:translateZ(64px)">' + v + '</div>' +
          '<div class="cm-face" style="transform:rotateY(90deg) translateZ(64px)">' + (1 + Math.floor(Math.random() * resultado.lados)) + '</div>' +
          '<div class="cm-face" style="transform:rotateX(90deg) translateZ(64px)">' + (1 + Math.floor(Math.random() * resultado.lados)) + '</div>' +
          '<div class="cm-face" style="transform:rotateY(180deg) translateZ(64px)">' + (1 + Math.floor(Math.random() * resultado.lados)) + '</div></div>';
      }).join('') + '</div><div class="cm-dado-legenda">' + esc(legenda) + '</div>';
    ov.style.opacity='1'; ov.style.display = 'flex';
    try { var audio = new Audio('/assets/dice-roll-8rICIfwE.mp3'); audio.volume = .7; audio.play().catch(function () {}); } catch (e) {}
    ov.querySelectorAll('.cm-dado3d').forEach(function (cubo, idx) {
      var voltas = 2 + Math.floor(Math.random() * 2);
      cubo.animate([
        { transform: 'translateY(-46dvh) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(.6)', opacity: 0 },
        { transform: 'translateY(4dvh) rotateX(' + (360 * voltas) + 'deg) rotateY(' + (270 * voltas) + 'deg) rotateZ(38deg) scale(1.06)', opacity: 1, offset: .72 },
        { transform: 'translateY(0) rotateX(' + (360 * voltas) + 'deg) rotateY(' + (360 * voltas) + 'deg) rotateZ(0deg) scale(1)', opacity: 1 }
      ], { duration: 1150 + idx * 130, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
    });
    setTimeout(function(){ov.style.opacity='0';},3400);
    setTimeout(function(){ov.style.display='none';resolve(true);},3980);
    });
  }
  function gravarLogOficial(r) {
    if (!logId) return Promise.resolve();
    var msg = { sender: meuNome, timestamp: Date.now(),
      content: { title: meuNome + ' rolou ' + r.notacao, total: r.total,
        output: r.notacao + ' [' + r.dados.join(', ') + ']' + (r.mod ? ' ' + (r.mod > 0 ? '+' : '') + r.mod : '') + ' = ' + r.total,
        notation: r.notacao, skinDice: { label: skinInfo().label, img: skinInfo().img, color: skinInfo().cor }, dados: r.dados, lados: r.lados, skin: skinAtual() },
      contentType: 'roll', isPrivate: false };
    return api('/api/fs/update', { path: 'campaignLogs/' + logId, data: { campaignLogMessages: { __op: 'arrayUnion', values: [msg] } } })
      .catch(function () {});
  }
  function rolar(notacao) {
    if (rolando) return;
    var r = rolarNotacao(notacao);
    if (!r) { erro('Notação inválida. Ex.: 1d20, 3d20kh1, 2d6+3'); return; }
    rolando = true;
    var painel = document.getElementById('cris-mesa-painel');
    var PENALIDADES = { 'sangrando': -2, 'aterrorizado': -2, 'envenenado': -2, 'cego': -5, 'agarrado': -2, 'queimando': -2, 'congelado': -2, 'caído': -2, 'caido': -2 };
    var penalidade = 0, condsAplicadas = [];
    (docCache.condicoesDuracao || []).forEach(function (c) {
      if (String(c.nome).toLowerCase() === String(meuNome).toLowerCase() ||
          agentesCache.some(function (a) { return a.uid === meuUid && String(a.name).toLowerCase() === String(c.nome).toLowerCase(); })) {
        var pen = PENALIDADES[String(c.condicao).toLowerCase()];
        if (pen) { penalidade += pen; condsAplicadas.push(c.condicao + ' ' + pen); }
      }
    });
    if (penalidade) { r.total += penalidade; r.mod = (r.mod || 0) + penalidade; }
    var secreta = !!(painel.querySelector('.cm-secreta') && painel.querySelector('.cm-secreta').checked);
    painel.querySelectorAll('[data-dado],.cm-rolar-custom').forEach(function (b) { b.disabled = true; });
    var legenda = meuNome + ' rolou ' + r.notacao + ': ' + r.total;
    animarDado(r, legenda);
    var caixa = painel.querySelector('.cm-resultado');
    caixa.style.display = 'block';
    caixa.innerHTML = '<b>' + r.total + '</b><small>' + esc(r.notacao + ' [' + r.dados.join(', ') + ']' + (r.mod ? ' ' + (r.mod > 0 ? '+' : '') + r.mod : '')) + '</small>';
    if (r.dados.indexOf(20) >= 0 && r.lados === 20) burstElemento('✦ CRÍTICO ✦', (elInfo(meuElemento) || {}).cor || '#f0abfc');
    if (r.dados.indexOf(1) >= 0 && r.lados === 20) burstElemento('☠ FALHA CRÍTICA', '#e11d48');
    if (secreta) {
      addItem('rolagensSecretas', { id: novoId(), autor: meuNome, notacao: r.notacao, total: r.total, ts: Date.now() });
      enviar('rolou em segredo 🤫', true);
    } else {
      enviar('rolou ' + r.notacao + ': ' + r.total + ' [' + r.dados.join(', ') + ']' + (condsAplicadas.length ? ' (condições: ' + condsAplicadas.join(', ') + ')' : ''), true);
      gravarLogOficial(r);
    }
    setTimeout(function () {
      rolando = false;
      painel.querySelectorAll('[data-dado],.cm-rolar-custom').forEach(function (b) { b.disabled = false; });
    }, 900);
  }
  function vigiarLog() {
    if (!logId || document.hidden) return;
    api('/api/fs/get', { path: 'campaignLogs/' + logId }).then(function (d) {
      var msgs = (d && d.doc && d.doc.data && d.doc.data.campaignLogMessages) || [];
      msgs.forEach(function (m) {
        var ts = Number(m.timestamp) || 0;
        if (ts > ultimoLogTs) {
          if (ultimoLogTs && m.sender && m.sender !== meuNome && m.content && m.content.total != null) {
            var dd=(m.content.dados&&m.content.dados.length)?m.content.dados:null;
            if(dd) animarDado({dados:dd,lados:m.content.lados||20},
              m.sender+' rolou '+(m.content.notation||'')+': '+m.content.total, m.content.skin);
            else toast(m.sender + ' rolou ' + (m.content.notation || '') + ': ' + m.content.total);
          }
          ultimoLogTs = ts;
        }
      });
    }).catch(function () {});
  }
  /* --- mapa/token: ajuste, tamanho, toque --- */
  function zoomAtual() {
    var el = document.querySelector('.zoom-value');
    return el ? parseInt(el.textContent, 10) || 100 : null;
  }
  function clicarZoom(vezes) {
    var btn = document.querySelector(vezes > 0 ? '.zoom-button-right' : '.zoom-button-left');
    if (!btn) return;
    for (var i = 0; i < Math.abs(vezes); i++) btn.click();
  }
  function areaUtilMapa() {
    /* area util = viewport fora da navbar (desktop: a esquerda; mobile:
     * embaixo), com respiro de 8px. Toolbar/zoom/chat sao flutuantes por
     * cima do mapa, nao encolhem a area (senao o mapa nao preenche). */
    var esq = 0, baixo = innerHeight;
    var nav = document.querySelector('.navbar-container');
    if (nav) {
      var r = nav.getBoundingClientRect();
      if (r.width > 0 && r.height > r.width) esq = Math.max(esq, r.right);
      else if (r.width > 0 && r.top > innerHeight / 2) baixo = Math.min(baixo, r.top);
    }
    var area = { esq: esq + 8, dir: innerWidth - 8, topo: 8, baixo: baixo - 8 };
    area.largura = Math.max(160, area.dir - area.esq);
    area.altura = Math.max(160, area.baixo - area.topo);
    return area;
  }
  /* Fit CONTAIN exato (integracao v99): sem boost cover (cortava o mapa
   * nos dois eixos) e sem ceil do zoom de 10 em 10 (estourava a area).
   * O zoom do bundle vai pro passo de 10 mais perto (rotulo/arrasto de
   * token coerentes) e a escala final e afinada na CSS var que o bundle
   * usa pro transform do .map-img; zoom manual depois sobrescreve a var
   * pelo proprio bundle. Sem transicao durante o ajuste e o "pronto" so
   * e sinalizado apos conferir o retangulo estavel dentro da area:
   * o overlay nao some no meio de um resize (flash). */
  var fitEsperado = null, fitToken = 0;
  function aplicarEscalaFina(img, escala) {
    for (var i = 0; i < img.style.length; i++) {
      var nome = img.style[i];
      if (nome.indexOf('--') === 0 && /scale\(/.test(img.style.getPropertyValue(nome))) {
        img.style.setProperty(nome, 'scale(' + escala + ')');
        return;
      }
    }
    img.style.transform = 'scale(' + escala + ')'; /* fallback sem var */
  }
  function ajustarMapa(opcoes) {
    var img = document.querySelector('.map-img'), atual = zoomAtual();
    if (!img || !atual) return false;
    var w = img.offsetWidth, h = img.offsetHeight;
    if (!w || !h) return false; /* imagem da cena ainda nao decodificou */
    var ocultar = !!(opcoes && opcoes.ocultar);
    var cont = document.querySelector('.map-container');
    var area = areaUtilMapa();
    var escala = Math.min(area.largura / w, area.altura / h, 2);
    var alvoX = area.esq + (area.largura - w * escala) / 2;
    var alvoY = area.topo + (area.altura - h * escala) / 2;
    var passo = Math.max(10, Math.min(200, Math.round(escala * 100 / 10) * 10));
    var token = ++fitToken;
    window.__crisMapaPronto = '';
    if (ocultar && cont) cont.style.visibility = 'hidden';
    img.style.transition = 'none';
    clicarZoom(Math.round((passo - atual) / 10));
    aplicarEscalaFina(img, escala);
    var posicionar = function () {
      if (!cont) return;
      cont.style.paddingLeft = alvoX + 'px';
      cont.style.paddingTop = alvoY + 'px';
      cont.scrollLeft = 0; cont.scrollTop = 0;
      var r = img.getBoundingClientRect(); /* corrige qualquer desvio */
      if (Math.abs(r.x - alvoX) > 1) cont.scrollLeft += r.x - alvoX;
      if (Math.abs(r.y - alvoY) > 1) cont.scrollTop += r.y - alvoY;
    };
    posicionar();
    /* o Vue processa os cliques de zoom async e sobrescreve a var com o
     * passo de 10: reaplica a escala fina no frame seguinte. */
    requestAnimationFrame(function () {
      if (token === fitToken && zoomAtual() === passo) { aplicarEscalaFina(img, escala); posicionar(); }
    });
    fitEsperado = { escala: escala, passo: passo, x: alvoX, y: alvoY, area: area };
    var tentativas = 0;
    var liberar = function () {
      img.style.transition = '';
      if (cont) cont.style.visibility = '';
      window.__crisMapaPronto = location.pathname;
    };
    var verificar = function () {
      if (token !== fitToken) return; /* um ajuste mais novo assumiu */
      if (zoomAtual() !== passo) { liberar(); return; } /* usuario zoomou: nao briga */
      var r = img.getBoundingClientRect();
      var escalaReal = r.width / w;
      var dentro = r.x >= area.esq - 2 && r.y >= area.topo - 2 &&
        r.right <= area.dir + 2 && r.bottom <= area.baixo + 2;
      var estavel = Math.abs(escalaReal - escala) / escala < 0.02 &&
        Math.abs(r.x - alvoX) <= 3 && Math.abs(r.y - alvoY) <= 3;
      if (dentro && estavel) { liberar(); return; }
      if (++tentativas <= 4) { aplicarEscalaFina(img, escala); posicionar(); setTimeout(verificar, 140); return; }
      liberar(); /* nao prende o overlay pra sempre */
    };
    setTimeout(verificar, 160);
    setTimeout(function () { if (cont && token === fitToken) cont.style.visibility = ''; }, 2500);
    return true;
  }
  var assinaturaMapa = '';
  function autoAjustar() {
    var img = document.querySelector('.map-img');
    if (!img) return;
    /* so enquadra quando a imagem decodificou (tamanho natural) e de novo
     * quando a cena/tamanho muda; nunca marca como feito antes da hora. */
    if (!img.offsetWidth || !img.offsetHeight || !zoomAtual()) return;
    var assinatura = location.pathname + ':' + img.offsetWidth + 'x' + img.offsetHeight + ':' +
      (getComputedStyle(img).backgroundImage || '').slice(0, 120);
    if (assinatura === assinaturaMapa) {
      /* se um re-render do bundle resetou a escala fina (volta pro passo
       * de 10, que pode cortar), reaplica; zoom manual muda o rotulo e
       * nao e desfeito; pan do usuario nao mexe na escala. */
      if (fitEsperado && zoomAtual() === fitEsperado.passo) {
        var escalaReal = img.getBoundingClientRect().width / img.offsetWidth;
        if (Math.abs(escalaReal - fitEsperado.escala) / fitEsperado.escala > 0.02) {
          assinaturaMapa = ''; autoAjustar();
        }
      }
      return;
    }
    /* troca de cena com a mesa ja aberta: esconde ate o fit estabilizar
     * (a imagem nova decodifica em etapas e o mapa pulava visivel). */
    var trocaDeCena = window.__crisMapaPronto === location.pathname;
    if (ajustarMapa({ ocultar: trocaDeCena })) assinaturaMapa = assinatura;
  }
  var toque = null;
  function ligarToque() {
    var cont = document.querySelector('.map-container');
    if (!cont || cont._crisToque) return;
    cont._crisToque = true;
    cont.style.touchAction = 'none';
    cont.addEventListener('touchstart', function (ev) {
      if (ev.target.closest('#cris-mesa-painel,#cris-mesa-btn,.navbar-container')) return;
      if (ev.touches.length === 2) {
        toque = { tipo: 'pinch', dist: Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY), zoom: zoomAtual() };
      } else if (ev.touches.length === 1 && !ev.target.closest('.token-component')) {
        toque = { tipo: 'pan', x: ev.touches[0].clientX, y: ev.touches[0].clientY, sl: cont.scrollLeft, st: cont.scrollTop };
      } else toque = null;
    }, { passive: true });
    cont.addEventListener('touchmove', function (ev) {
      if (!toque) return;
      if (toque.tipo === 'pinch' && ev.touches.length === 2) {
        ev.preventDefault();
        var dist = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
        var alvo = Math.max(10, Math.min(200, Math.round(toque.zoom * dist / toque.dist / 10) * 10));
        var atual = zoomAtual();
        if (alvo !== atual) clicarZoom(Math.round((alvo - atual) / 10));
      } else if (toque.tipo === 'pan' && ev.touches.length === 1) {
        ev.preventDefault();
        cont.scrollLeft = toque.sl - (ev.touches[0].clientX - toque.x);
        cont.scrollTop = toque.st - (ev.touches[0].clientY - toque.y);
      }
    }, { passive: false });
    cont.addEventListener('touchend', function () { toque = null; }, { passive: true });
  }
  /* ===== Módulos nativos da mesa (84) ===== */
  var CLIMAS = [['', 'Limpo'], ['chuva', 'Chuva'], ['neve', 'Neve'], ['nevoa', 'Névoa'], ['fagulhas', 'Fagulhas'], ['sangue', 'Chuva de Sangue']];
  var climaSomAtual = null, trilhaCombateTocando = '';
  function aplicarClimaESom(doc) {
    var clima = (doc.clima && doc.clima.tipo) || '';
    var climaSom = (doc.clima && doc.clima.somUrl) || '';
    if (clima !== climaAtual || climaSom !== climaSomAtual) {
      climaAtual = clima;
      var velho = document.getElementById('cm-clima'); if (velho) velho.remove();
      if (clima && document.body) {
        var ov = document.createElement('div'); ov.id = 'cm-clima';
        if (clima === 'nevoa') ov.className = 'cm-nevoa';
        else {
          var conf = { chuva: ['#7dd3fc', 2, 14, .55], neve: ['#fff', 5, 5, 3.2], fagulhas: ['#f59e0b', 4, 4, 2.4], sangue: ['#e11d48', 3, 12, .8] }[clima] || ['#fff', 3, 8, 1.5];
          var html = '';
          for (var i = 0; i < 70; i++) {
            html += '<i style="left:' + (Math.random() * 100) + '%;width:' + conf[1] + 'px;height:' + conf[2] + 'px;background:' + conf[0] +
              ';animation-duration:' + (conf[3] * (0.7 + Math.random() * 0.7)) + 's;animation-delay:-' + (Math.random() * 4) + 's;--cm-dx:' + (Math.random() * 60 - 30) + 'px"></i>';
          }
          ov.innerHTML = html;
        }
        document.body.appendChild(ov);
      }
      climaSomAtual = climaSom;
      if (clima && climaSom) tocarSom(climaSom, true, 'clima');
      else if (!clima) pararSom('clima');
    }
    var som = doc.somTocando;
    if (som && som.ts && som.ts !== somTocadoTs && Date.now() - som.ts < 30000) {
      somTocadoTs = som.ts;
      if (som.url) tocarSom(som.url, false, 'soundboard');
    }
    aplicarVisao();
  }
  var audioMod = null, audioDono = '';
  function tocarSom(url, loop, dono) {
    if (!url) return;
    try {
      if (!audioMod) {
        audioMod = new Audio();
        audioMod.addEventListener('error', function () {
          if (audioMod.src) erro('Não consegui tocar esse som — confere se a URL é direta (mp3/ogg).');
        });
      }
      audioDono = dono || 'mesa';
      audioMod.loop = !!loop;
      var absoluta = new URL(url, location.href).href;
      if (audioMod.src !== absoluta) audioMod.src = url;
      audioMod.volume = 0.8;
      var promessa = audioMod.play();
      if (promessa) promessa.catch(function (e) {
        if (e && e.name === 'NotAllowedError') toast('Som da mesa bloqueado pelo navegador — toca em qualquer botão pra liberar.');
        else erro('Não consegui tocar esse som — confere se a URL é direta (mp3/ogg).');
      });
    } catch (e) { erro('URL de som inválida.'); }
  }
  function pararSom(dono) {
    if (dono && audioDono && audioDono !== dono) return;
    if (audioMod) { try { audioMod.pause(); audioMod.removeAttribute('src'); audioMod.load(); } catch (e) {} }
    audioDono = '';
    if (dono === 'clima') climaSomAtual = null;
    if (dono === 'combate') trilhaCombateTocando = '';
  }
  function aplicarVisao() {
    var velho = document.getElementById('cm-visao');
    if (!visaoOn) { if (velho) velho.remove(); return; }
    var img = document.querySelector('.map-img');
    var meu = tokenDoAutor({ autor: meuNome, uid: meuUid });
    if (!img || !meu || !meu.styles || !document.body) return;
    var rect = img.getBoundingClientRect();
    var zoom = rect.width && img.offsetWidth ? rect.width / img.offsetWidth : 1;
    var cx = rect.left + (meu.styles.x + (meu.styles.w || 150) / 2) * zoom;
    var cy = rect.top + (meu.styles.y + (meu.styles.h || 150) / 2) * zoom;
    var raio = Math.max(140, 420 * zoom);
    if (!velho) { velho = document.createElement('div'); velho.id = 'cm-visao'; document.body.appendChild(velho); }
    velho.style.background = 'radial-gradient(circle ' + raio + 'px at ' + cx + 'px ' + cy + 'px, transparent 55%, rgba(2,2,6,.88) 100%)';
  }
  function itemHtml(campo, i, corpo, botoes) {
    return '<div class="cm-item"><div>' + corpo + '</div>' + (botoes || '') +
      '<button type="button" data-del="' + campo + ':' + esc(i.id) + '" aria-label="Excluir">×</button></div>';
  }

  var cutsceneVista = 0, temaAtual = '', videoAtual = '', morteVista = {};
  function cutsceneJaVista(ts) {
    try { return JSON.parse(sessionStorage.getItem('cris-cutscene-vistas') || '[]').indexOf(String(ts)) >= 0; } catch (e) { return false; }
  }
  function marcarCutsceneVista(ts) {
    cutsceneVista = ts;
    try {
      var l = JSON.parse(sessionStorage.getItem('cris-cutscene-vistas') || '[]');
      if (l.indexOf(String(ts)) < 0) { l.push(String(ts)); sessionStorage.setItem('cris-cutscene-vistas', JSON.stringify(l.slice(-30))); }
    } catch (e) {}
  }
  function burstElemento(simbolo, cor) {
    if (!document.body) return;
    var el = document.createElement('div');
    el.className = 'cm-burst'; el.textContent = simbolo; el.style.color = cor || '#a347ff';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1500);
  }
  function telaCheia(titulo, texto, img) {
    var velha = document.getElementById('cm-tela-cheia'); if (velha) velha.remove();
    var ov = document.createElement('div');
    ov.id = 'cm-tela-cheia'; ov.className = 'cm-tela-cheia';
    ov.innerHTML = (img ? '<img src="' + esc(img) + '" alt="">' : '') +
      '<h2>' + esc(titulo) + '</h2><p>' + esc(texto || '') + '</p><button type="button">Continuar</button>';
    ov.querySelector('button').addEventListener('click', function () { ov.remove(); });
    document.body.appendChild(ov);
    return ov;
  }
  function aplicarLuxos(doc) {
    var tema = doc.tema || 'roxo';
    if (tema !== temaAtual && document.body) {
      temaAtual = tema;
      var cores = { roxo: '#a347ff', sangue: '#e11d48', conhecimento: '#e4b303', medo: '#5b6cff' };
      document.documentElement.style.setProperty('--cris-elemento', cores[tema] || cores.roxo);
      document.body.dataset.temaCampanha = tema;
    }
    var video = doc.mapaVideo || '';
    var imgMapa = document.querySelector('.map-img');
    var videoEl = document.getElementById('cm-mapa-video');
    if (video !== videoAtual || (video && imgMapa && !videoEl) || (!video && videoEl)) {
      if (videoEl) videoEl.remove();
      if (video && imgMapa) {
        videoAtual = video;
        var v = document.createElement('video');
        v.id = 'cm-mapa-video'; v.src = video; v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
        v.style.zIndex = '0';
        v.addEventListener('error', function () {
          erro('Mapa animado não carregou — confere se a URL é mp4/webm direta.');
          v.remove(); videoAtual = '__erro__' + video;
        }, true);
        imgMapa.appendChild(v);
        var pv = v.play();
        if (pv) pv.catch(function () {});
      } else if (!video) videoAtual = '';
      /* sem .map-img ainda: não marca como aplicado, tenta no próximo poll */
    }
    var cut = doc.cutscene;
    if (cut && cut.ts && cut.ts !== cutsceneVista && !cutsceneJaVista(cut.ts) && Date.now() - cut.ts < 60000) {
      marcarCutsceneVista(cut.ts);
      telaCheia('Cutscene', cut.texto || '', cut.img || '');
      if (cut.som) tocarSom(cut.som, false, 'cutscene');
    }
    var combateUrl = (doc.trilhaCombate && doc.trilhaCombate.on && doc.trilhaCombate.url &&
      (doc.iniciativa || []).length) ? doc.trilhaCombate.url : '';
    if (combateUrl && combateUrl !== trilhaCombateTocando) {
      trilhaCombateTocando = combateUrl;
      tocarSom(combateUrl, true, 'combate');
    } else if (!combateUrl && trilhaCombateTocando) {
      pararSom('combate');
    }
    agentesCache.forEach(function (a) {
      if (a.currentPv > 0) delete morteVista[a.id + ':morte'];
      if (a.currentSan > 0) delete morteVista[a.id + ':loucura'];
      var chave = a.id + ':' + (a.currentPv <= 0 ? 'morte' : a.currentSan <= 0 ? 'loucura' : '');
      if ((a.currentPv <= 0 || a.currentSan <= 0) && !morteVista[chave]) {
        morteVista[chave] = true;
        telaCheia(a.currentPv <= 0 ? '☠ ' + (a.name || 'Agente') + ' caiu' : '🧠 ' + (a.name || 'Agente') + ' enlouqueceu',
          a.currentPv <= 0 ? 'O Outro Lado cobra seu preço. Testes de morte começam agora.' : 'A sanidade acabou. O Medo assume o controle.', '');
      }
    });
  }

  var CATEGORIAS_MOD = [
    ['todos', 'Todos'], ['investigacao', 'Investigação'], ['mundo', 'Mundo'],
    ['combate', 'Combate'], ['mestre', 'Mestre'], ['ferramentas', 'Ferramentas'],
    ['cena', 'Cena viva'], ['campanha', 'Campanha']
  ];
  var CAT_POR_TITULO = {
    'Quest Log': 'investigacao', 'Diário da sessão': 'investigacao', 'Pistas da investigação': 'investigacao',
    'Quadro de pistas': 'investigacao', 'Geradores e tabelas': 'investigacao', 'Mestre local e minigame': 'investigacao',
    'Calendário': 'mundo', 'Mapa-múndi': 'mundo', 'Clima e visão': 'mundo', 'Portas e trancas': 'mundo',
    'SoundBoard': 'mundo', 'Handouts / Jornal': 'mundo', 'Loja e inventário compartilhado': 'mundo',
    'Gerador de NPC e nomes': 'mundo', 'Editor de mapas': 'mundo',
    'Macros / Hotbar': 'combate', 'Condições com duração': 'combate', 'Ameaça balanceada e encontro rápido': 'combate',
    'Dano e cura no token': 'combate', 'Rituais: custo e árvore': 'combate', 'Sanidade e exposição paranormal': 'combate',
    'Relógio de tensão': 'combate', 'Regras: probabilidade, dano, DT e build': 'combate',
    'Armadilhas (só mestre)': 'mestre', 'Telas secretas do mestre': 'mestre', 'Notificações da campanha': 'mestre',
    'Criador guiado de agente': 'ferramentas', 'Trilha por cena e biblioteca': 'ferramentas',
    'Exportar e resumo da sessão': 'ferramentas', 'Modo espectador e busca nos livros': 'ferramentas',
    'Ajuda, acessibilidade e atalhos': 'ferramentas', 'Compêndio e homebrew guiado': 'ferramentas',
    'Loja da Ordem, cartas e exportar Foundry': 'ferramentas',
    'Voz, câmera e RA': 'cena', 'Cena viva: vídeo, tema, TV e cutscene': 'cena', 'Tarô paranormal': 'cena',
    'Sessões e presença': 'campanha', 'Enquete da mesa': 'campanha', 'Links entre personagens': 'campanha',
    'Estatísticas e conquistas': 'campanha', 'Mural e linha do tempo': 'campanha',
    'Discord, offline e retrospectiva': 'campanha', 'Campanha pública, artes e ranking': 'campanha'
  };
  function semAcentoMod(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function aplicarFiltroModulos() {
    var caixa = document.querySelector('.cm-modulos'); if (!caixa) return;
    var q = semAcentoMod(modBusca).trim(), visiveis = 0;
    caixa.querySelectorAll('details.cm-sec').forEach(function (d) {
      var okCat = modCategoria === 'todos' || d.getAttribute('data-cat') === modCategoria;
      var okBusca = !q || semAcentoMod(d.getAttribute('data-titulo') + ' ' + d.textContent).indexOf(q) >= 0;
      var mostrar = okCat && okBusca;
      d.style.display = mostrar ? '' : 'none';
      if (mostrar) visiveis++;
    });
    var vazio = caixa.querySelector('.cm-mod-vazio');
    if (!visiveis && !vazio) {
      vazio = document.createElement('div'); vazio.className = 'cm-mod-vazio';
      vazio.innerHTML = 'Nenhum módulo encontrado.<br>Limpa a busca ou troca a categoria.';
      caixa.appendChild(vazio);
    } else if (visiveis && vazio) vazio.remove();
    var cont = document.querySelector('.cm-mod-contagem');
    if (cont) cont.textContent = visiveis + ' módulo(s) · busca e categorias pra achar rápido';
  }
  function abrirAbaModulos() {
    var aba = document.getElementById('cm-modulos-aba');
    var caixa = document.querySelector('.cm-modulos');
    if (!aba || !caixa) return;
    var corpo = aba.querySelector('.cm-mod-corpo');
    if (caixa.parentNode !== corpo) corpo.appendChild(caixa);
    aba.classList.add('aberta');
    aba.setAttribute('aria-hidden', 'false');
    var painel = document.getElementById('cris-mesa-painel');
    if (painel) painel.style.display = 'none';
    aplicarFiltroModulos();
    try { aplicarIdiomaShell(localStorage.getItem('cris-ui-lang') || 'pt'); } catch (e) {}
    atualizar();
  }
  function fecharAbaModulos() {
    var aba = document.getElementById('cm-modulos-aba');
    if (!aba) return;
    aba.classList.remove('aberta');
    aba.setAttribute('aria-hidden', 'true');
    var destino = document.querySelector('#cris-mesa-painel [data-secao="modulos"] .cm-modulos-slot');
    var caixa = document.querySelector('.cm-modulos');
    if (destino && caixa && caixa.parentNode !== destino) destino.appendChild(caixa);
  }
  var ultimoExtrasHash = '';
  function desenharExtras(painel, doc) {
    var caixa = document.querySelector('.cm-modulos'); if (!caixa) return;
    var hash = '';
    try {
      hash = JSON.stringify(doc) + '|' + souMestre() + '|' + visaoOn + '|' + idiomaFalar + '|' +
        (idiomasConhecidos || []).join(',') + '|' + meuNome + '|' + meuElemento + '|' + cenaAtualId + '|' +
        cenasCache.map(function (c) { return c.id + ':' + (c.name || '') + ':' + ((c.tokens || []).length); }).join(',') + '|' +
        agentesCache.map(function (a) {
          return a.id + ':' + a.name + ':' + a.currentPv + '/' + a.maxPv + ':' + a.currentSan + '/' + a.maxSan +
            ':' + a.currentPe + '/' + a.maxPe + ':' + (a.patent || '');
        }).join(',');
    } catch (e) {}
    if (hash && hash === ultimoExtrasHash && caixa.children.length) return;
    ultimoExtrasHash = hash;
    var mestre = souMestre();
    var quests = doc.quests || [], diario = doc.diario || [], pistas = doc.pistas || [];
    var cal = doc.calendario || { data: '', hora: '', eventos: [] };
    var sons = doc.sons || [], handouts = doc.handouts || [], macros = doc.macros || [];
    var loja = doc.loja || [], inventario = doc.inventario || [];
    var mundi = doc.mundi || { img: '', pins: [] };
    var portas = doc.portas || [], armadilhas = doc.armadilhas || [];
    var clima = (doc.clima && doc.clima.tipo) || '';
    function sec(titulo, icone, corpo, aberta) {
      var cat = CAT_POR_TITULO[titulo] || 'ferramentas';
      var rotulo = (CATEGORIAS_MOD.find(function (c) { return c[0] === cat; }) || [])[1] || '';
      return '<details class="cm-sec" data-cat="' + cat + '" data-titulo="' + esc(titulo) + '"' +
        (aberta ? ' open' : '') + '><summary>' + icone + '<span>' + titulo +
        '<span class="cm-sec-cat">' + rotulo + '</span></span></summary><div class="cm-sec-corpo">' + corpo + '</div></details>';
    }
    var ico = function (d) { return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#c4b5fd" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" style="filter:url(#cf-rabisco)" aria-hidden="true">' + d + '</svg>'; };
    var html = '';
    /* Missões */
    html += sec('Quest Log', ico('<path d="M6.2 3.4h11.6v17.2H6.2z"/><path d="M9.2 8.2h5.8M9.2 12.1h5.8M9.2 16h3.6"/>'),
      (quests.length ? quests.map(function (q) {
        return itemHtml('quests', q, '<b class="' + (q.feita ? 'cm-feita' : '') + '">' + esc(q.titulo) + '</b>' + (q.desc ? '<small>' + esc(q.desc) + '</small>' : ''),
          '<button type="button" data-quest-toggle="' + esc(q.id) + '" aria-label="Concluir">' + (q.feita ? '↩' : '✓') + '</button>');
      }).join('') : '<div class="cm-item"><div>Nenhuma missão ainda.</div></div>') +
      '<input class="cm-campo" id="cm-quest-titulo" placeholder="Nova missão…" maxlength="90">' +
      '<input class="cm-campo" id="cm-quest-desc" placeholder="Detalhe (opcional)" maxlength="220">' +
      '<button type="button" class="cm-wide" id="cm-quest-add">Adicionar missão</button>', true);
    html += sec('Diário da sessão', ico('<path d="M5.4 4.2c2.4-1 4.8-1 6.8.2 2-1.2 4.4-1.2 6.8-.2v15c-2.4-1-4.8-1-6.8.2-2-1.2-4.4-1.2-6.8-.2z"/><path d="M12.2 4.4v15"/>'),
      (diario.length ? diario.slice(-12).reverse().map(function (d) {
        return itemHtml('diario', d, '<b>' + esc(d.autor) + '</b><small>' + esc(d.texto) + '</small>');
      }).join('') : '<div class="cm-item"><div>Sem registros.</div></div>') +
      '<textarea class="cm-campo" id="cm-diario-texto" placeholder="O que aconteceu na sessão…" maxlength="600"></textarea>' +
      '<button type="button" class="cm-wide" id="cm-diario-add">Registrar</button>');
    html += sec('Pistas da investigação', ico('<circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.4 21 20.8"/>'),
      (pistas.length ? pistas.map(function (pl) {
        var e = elInfo(pl.elemento);
        return itemHtml('pistas', pl, '<b>' + esc(pl.titulo) + '</b>' + (e ? '<span class="cm-tag" style="border-color:' + e.cor + '">' + e.nome + '</span>' : '') + (pl.desc ? '<small>' + esc(pl.desc) + '</small>' : ''));
      }).join('') : '<div class="cm-item"><div>Nenhuma pista coletada.</div></div>') +
      '<input class="cm-campo" id="cm-pista-titulo" placeholder="Nova pista…" maxlength="90">' +
      '<input class="cm-campo" id="cm-pista-desc" placeholder="Onde / detalhe" maxlength="220">' +
      '<button type="button" class="cm-wide" id="cm-pista-add">Adicionar pista</button>');
    /* Mundo */
    html += sec('Calendário', ico('<rect x="3.6" y="5.2" width="16.8" height="15.4" rx="2.4"/><path d="M3.6 10h16.8M8 3v4.4M16.2 3v4.4"/>'),
      '<div class="cm-item"><div><b>' + esc(cal.data || 'Data não definida') + (cal.hora ? ' · ' + esc(cal.hora) : '') + '</b><small>Tempo dentro do jogo</small></div></div>' +
      (mestre ? '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-cal-data" placeholder="Ex.: 12 de outubro" maxlength="40" value="' + esc(cal.data || '') + '"><input id="cm-cal-hora" placeholder="23:40" maxlength="12" style="flex:0 0 6rem" value="' + esc(cal.hora || '') + '"></div>' +
        '<div class="cm-grid2" style="margin-bottom:.45rem"><button type="button" id="cm-cal-salvar">Definir</button><button type="button" id="cm-cal-avancar">+1 hora</button></div>' : '') +
      ((cal.eventos || []).length ? cal.eventos.map(function (ev) { return itemHtml('__cal', ev, '<b>' + esc(ev.titulo) + '</b><small>' + esc(ev.quando || '') + '</small>'); }).join('') : '') +
      '<input class="cm-campo" id="cm-cal-evento" placeholder="Evento (ex.: lua cheia)…" maxlength="90">' +
      '<button type="button" class="cm-wide" id="cm-cal-evento-add">Adicionar evento</button>');
    html += sec('Mapa-múndi', ico('<path d="M8.8 4.2 3.4 6v13.8l5.4-1.9 6.4 2 5.4-1.9V4.2l-5.4 1.9z"/><path d="M8.8 4.2v13.7M15.2 6.1v13.8"/>'),
      (mundi.img ? '<div class="cm-mundi" id="cm-mundi"><img src="' + esc(mundi.img) + '" alt="Mapa-múndi">' +
        (mundi.pins || []).map(function (pin) {
          return '<button type="button" class="cm-pin" data-pin="' + esc(pin.id) + '" style="left:' + pin.x + '%;top:' + pin.y + '%" title="' + esc(pin.nome) + '">📍<span>' + esc(pin.nome) + '</span></button>';
        }).join('') + '</div><small style="color:#a992d6">Toque no mapa pra cravar um pin · toque num pin pra remover</small>' : '<div class="cm-item"><div>Sem mapa-múndi. Cole a URL da imagem abaixo.</div></div>') +
      '<input class="cm-campo" id="cm-mundi-url" placeholder="URL da imagem do mapa-múndi" value="' + esc(mundi.img || '') + '">' +
      '<input class="cm-campo" id="cm-mundi-pin" placeholder="Nome do próximo pin…" maxlength="50">' +
      '<button type="button" class="cm-wide" id="cm-mundi-salvar">Salvar mapa</button>');
    html += sec('Clima e visão', ico('<path d="M6.8 10.2a4.2 4.2 0 1 1 1-8.2 5.6 5.6 0 0 1 10.6 2.6 3.9 3.9 0 0 1-1.6 7.2H8.2"/><path d="M7.6 15.8l-1 3.4M12.4 15.8l-1 3.4M17 15.8l-1 3.4"/>'),
      '<div class="cm-grid2">' + CLIMAS.map(function (c) {
        return '<button type="button" data-clima="' + c[0] + '" class="' + (clima === c[0] ? 'cm-ativa' : '') + '"' + (mestre ? '' : ' disabled') + '>' + c[1] + '</button>';
      }).join('') + '</div>' +
      (mestre ? '<input class="cm-campo" id="cm-clima-som" placeholder="URL do som do clima (loop, opcional)" value="' + esc((doc.clima && doc.clima.somUrl) || '') + '">' : '') +
      '<button type="button" class="cm-wide' + (visaoOn ? ' cm-ativa' : '') + '" id="cm-visao-btn" style="margin-top:.45rem">' + (visaoOn ? 'Visão do token: ligada' : 'Visão do token: desligada') + '</button>' +
      '<small style="color:#a992d6">Escurece tudo fora do alcance do seu token.</small>');
    html += sec('Portas e trancas', ico('<path d="M6.4 21V4.6a1.8 1.8 0 0 1 1.8-1.8h7.6a1.8 1.8 0 0 1 1.8 1.8V21"/><circle cx="14.6" cy="12.4" r="1.1" fill="currentColor"/><path d="M3.8 21h16.6"/>'),
      (portas.length ? portas.map(function (po) {
        return itemHtml('portas', po, '<b>' + esc(po.nome) + '</b><span class="cm-tag">' + (po.trancada ? '🔒 trancada' : 'aberta') + '</span>',
          mestre ? '<button type="button" data-porta="' + esc(po.id) + '">' + (po.trancada ? 'Abrir' : 'Trancar') + '</button>' : '');
      }).join('') : '<div class="cm-item"><div>Nenhuma porta registrada.</div></div>') +
      (mestre ? '<input class="cm-campo" id="cm-porta-nome" placeholder="Nova porta (ex.: porta do porão)…" maxlength="70">' +
        '<button type="button" class="cm-wide" id="cm-porta-add">Adicionar porta</button>' : ''));
    if (mestre) html += sec('Armadilhas (só mestre)', ico('<path d="M4.2 19.8 12.2 5.4l8 14.4z"/><path d="M12.2 10.4v4.4"/><circle cx="12.2" cy="17.2" r=".9" fill="currentColor"/>'),
      (armadilhas.length ? armadilhas.map(function (a) {
        return itemHtml('armadilhas', a, '<b>' + esc(a.nome) + '</b><span class="cm-tag">' + (a.disparada ? 'disparada' : a.revelada ? 'revelada' : 'oculta') + '</span>' + (a.desc ? '<small>' + esc(a.desc) + '</small>' : ''),
          '<button type="button" data-armadilha="' + esc(a.id) + '">' + (a.disparada ? 'Rearmar' : a.revelada ? 'Disparar' : 'Revelar') + '</button>');
      }).join('') : '<div class="cm-item"><div>Nenhuma armadilha.</div></div>') +
      '<input class="cm-campo" id="cm-armadilha-nome" placeholder="Nova armadilha…" maxlength="70">' +
      '<input class="cm-campo" id="cm-armadilha-desc" placeholder="Efeito / DT" maxlength="160">' +
      '<button type="button" class="cm-wide" id="cm-armadilha-add">Armar</button>');
    /* Som e handouts */
    html += sec('SoundBoard', ico('<path d="M4.4 10v4.2h3.4l5.4 4.4V5.4l-5.4 4.6z"/><path d="M16.2 9.2a4.4 4.4 0 0 1 0 5.8M18.8 6.8a8 8 0 0 1 0 10.6"/>'),
      (sons.length ? sons.map(function (sm) {
        return itemHtml('sons', sm, '<b>' + esc(sm.nome) + '</b>', '<button type="button" data-som="' + esc(sm.id) + '" aria-label="Tocar pra mesa">▶</button>');
      }).join('') : '<div class="cm-item"><div>Nenhum som. Adicione nome + URL de mp3.</div></div>') +
      '<input class="cm-campo" id="cm-som-nome" placeholder="Nome (ex.: grito, trovão)…" maxlength="60">' +
      '<input class="cm-campo" id="cm-som-url" placeholder="URL do mp3">' +
      '<div class="cm-grid2"><button type="button" id="cm-som-add">Adicionar som</button><button type="button" id="cm-som-parar">■ Parar som</button></div>');
    html += sec('Handouts / Jornal', ico('<path d="M6.2 3.4h11.6v17.2H6.2z"/><path d="M9.2 8.2h5.8M9.2 12.1h5.8M9.2 16h3.6"/>'),
      (handouts.filter(function (h) { return h.visivel || mestre; }).length ? handouts.filter(function (h) { return h.visivel || mestre; }).map(function (h) {
        return itemHtml('handouts', h, '<b>' + esc(h.titulo) + '</b>' + (h.visivel ? '' : '<span class="cm-tag">oculto</span>') + '<small>' + esc(h.texto) + '</small>',
          mestre ? '<button type="button" data-handout="' + esc(h.id) + '">' + (h.visivel ? 'Ocultar' : 'Mostrar') + '</button>' : '');
      }).join('') : '<div class="cm-item"><div>Nenhum handout visível.</div></div>') +
      (mestre ? '<input class="cm-campo" id="cm-handout-titulo" placeholder="Título do handout…" maxlength="80">' +
        '<textarea class="cm-campo" id="cm-handout-texto" placeholder="Texto da carta / jornal / bilhete…" maxlength="1200"></textarea>' +
        '<button type="button" class="cm-wide" id="cm-handout-add">Criar handout</button>' : ''));
    /* Loja */
    html += sec('Loja e inventário compartilhado', ico('<path d="M4.6 8.2h14.8l-1.4 11.4H6z"/><path d="M8.6 8.2a3.6 3.6 0 0 1 7 0"/>'),
      '<h3 style="margin:.2rem 0 .5rem">Loja</h3>' +
      (loja.length ? loja.map(function (it) {
        return itemHtml('loja', it, '<b>' + esc(it.nome) + '</b><span class="cm-tag">' + esc(it.preco || '—') + '</span>',
          '<button type="button" data-comprar="' + esc(it.id) + '">Pegar</button>');
      }).join('') : '<div class="cm-item"><div>Loja vazia.</div></div>') +
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-loja-nome" placeholder="Item da loja…" maxlength="70"><input id="cm-loja-preco" placeholder="Preço" maxlength="24" style="flex:0 0 6.4rem"></div>' +
      '<button type="button" class="cm-wide" id="cm-loja-add">Adicionar à loja</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Inventário da equipe</h3>' +
      (inventario.length ? inventario.map(function (it) {
        return itemHtml('inventario', it, '<b>' + esc(it.nome) + '</b>' + (it.peso ? '<span class="cm-tag">' + esc(it.peso) + ' kg</span>' : '') + (it.dono ? '<small>com ' + esc(it.dono) + '</small>' : ''));
      }).join('') +
      '<div class="cm-item"><div><b>Peso total: ' + inventario.reduce(function (a, it) { return a + (Number(it.peso) || 0); }, 0).toFixed(1) + ' kg</b></div></div>'
      : '<div class="cm-item"><div>Inventário vazio.</div></div>') +
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-inv-nome" placeholder="Item pro inventário…" maxlength="70"><input id="cm-inv-peso" type="number" min="0" step="0.1" placeholder="kg" style="flex:0 0 5.4rem"></div>' +
      '<button type="button" class="cm-wide" id="cm-inv-add">Guardar no inventário</button>');
    /* Ferramentas */
    html += sec('Gerador de NPC e nomes', ico('<circle cx="12.1" cy="8.2" r="3.6"/><path d="M5.2 20.6c1-3.8 3.8-5.8 6.9-5.8s5.9 2 6.9 5.8"/>'),
      '<div class="cm-item"><div id="cm-npc-resultado">Toque em gerar pra criar um NPC rápido.</div></div>' +
      '<div class="cm-grid2"><button type="button" id="cm-npc-gerar">Gerar NPC</button><button type="button" id="cm-npc-salvar">Salvar no diário</button></div>');
    html += sec('Macros / Hotbar', ico('<rect x="3.6" y="3.6" width="7" height="7" rx="1.6"/><rect x="13.6" y="3.6" width="7" height="7" rx="1.6"/><rect x="3.6" y="13.6" width="7" height="7" rx="1.6"/><rect x="13.6" y="13.6" width="7" height="7" rx="1.6"/>'),
      '<div class="cm-hotbar" style="margin-bottom:.55rem">' + (macros.length ? macros.map(function (mc) {
        return '<button type="button" data-macro="' + esc(mc.id) + '" title="' + esc(mc.comando) + '">' + esc(mc.nome) + '</button>';
      }).join('') : '<span style="color:#a992d6">Sem macros. Ex.: nome “Tiro”, comando 1d20+5</span>') + '</div>' +
      (macros.length ? macros.map(function (mc) { return itemHtml('macros', mc, '<b>' + esc(mc.nome) + '</b><small>' + esc(mc.comando) + '</small>'); }).join('') : '') +
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-macro-nome" placeholder="Nome" maxlength="24"><input id="cm-macro-cmd" placeholder="1d20+5 ou texto" maxlength="120"></div>' +
      '<button type="button" class="cm-wide" id="cm-macro-add">Adicionar macro</button>');
    html += sec('Condições com duração', ico('<path d="M12.2 3.4a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6z"/><path d="M12.2 7.4v5l3.4 2"/>'),
      ((doc.condicoesDuracao || []).length ? doc.condicoesDuracao.map(function (c) {
        return itemHtml('condicoesDuracao', c, '<b>' + esc(c.nome) + '</b><small>' + esc(c.condicao) + ' · ' + c.rodadas + ' rodada(s) — cai no turno dele</small>');
      }).join('') : '<div class="cm-item"><div>Nenhuma condição ativa.</div></div>') +
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-cond-nome" placeholder="Quem" maxlength="50"><input id="cm-cond-cond" placeholder="Condição" maxlength="40"><input id="cm-cond-rodadas" type="number" min="1" max="99" value="3" style="flex:0 0 4.6rem"></div>' +
      '<button type="button" class="cm-wide" id="cm-cond-add">Aplicar condição</button>');

    /* ===== Pacotes 85/86/87 ===== */
    var ameaca = doc.ameacaGerada || null;
    html += sec('Criador guiado de agente', ico('<path d="M12.2 3.4v17.2M3.6 12h17.2"/>'),
      '<input class="cm-campo" id="cm-criador-nome" placeholder="1) Nome do agente…" maxlength="60">' +
      '<select class="cm-campo" id="cm-criador-classe"><option>Combatente</option><option>Especialista</option><option>Ocultista</option></select>' +
      '<input class="cm-campo" id="cm-criador-origem" placeholder="3) Origem (ex.: investigador)" maxlength="60">' +
      '<select class="cm-campo" id="cm-criador-atributo"><option value="str">Atributo forte: Força</option><option value="dex">Agilidade</option><option value="int">Intelecto</option><option value="con">Vigor</option><option value="pre">Presença</option></select>' +
      '<button type="button" class="cm-wide" id="cm-criador-criar">Criar agente na campanha</button>');
    html += sec('Ameaça balanceada e encontro rápido', ico('<path d="M12.1 3.8c3.5-.2 6.2 2.5 6.1 6-.1 3-1.9 5.1-4.2 5.9l.1 3.1h-3.9l.1-3.2C8 14.7 6.1 12.6 6 9.7c-.1-3.4 2.7-6.1 6.1-5.9z"/><circle cx="9.5" cy="10.1" r="1" fill="currentColor"/><circle cx="14.7" cy="10" r="1" fill="currentColor"/>'),
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-ameaca-nex" type="number" min="5" max="99" value="25" aria-label="NEX do grupo"><input id="cm-ameaca-qtd" type="number" min="1" max="10" value="3" aria-label="Quantidade" style="flex:0 0 5rem"></div>' +
      '<small style="color:#a992d6">NEX médio do grupo · quantidade de ameaças</small>' +
      (ameaca ? '<div class="cm-item"><div><b>' + esc(ameaca.nome) + '</b><span class="cm-tag">VD ' + ameaca.vd + '</span><small>PV ' + ameaca.pv + ' · Defesa ' + ameaca.defesa + ' · Dano ' + esc(ameaca.dano) + ' · ' + esc(ameaca.habilidade) + '</small></div></div>' : '') +
      '<div class="cm-grid2"><button type="button" id="cm-ameaca-gerar">Gerar ameaça</button><button type="button" id="cm-encontro">Encontro rápido</button></div>' +
      '<small style="color:#a992d6">Encontro rápido joga as ameaças na iniciativa.</small>');
    html += sec('Trilha por cena e biblioteca', ico('<path d="M9.2 18.4V5.6l10-2v12.8"/><circle cx="6.8" cy="18.4" r="2.6"/><circle cx="16.8" cy="16.4" r="2.6"/>'),
      '<input class="cm-campo" id="cm-trilha-url" placeholder="URL da trilha da cena atual (loop)" value="' + esc((doc.trilhas || {})[cenaAtualId] || '') + '">' +
      '<button type="button" class="cm-wide" id="cm-trilha-salvar">Salvar trilha desta cena</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Biblioteca de mapas</h3>' +
      (cenasCache.length ? cenasCache.map(function (c) {
        return '<div class="cm-item"><div><b>' + esc(c.name || 'Cena') + '</b>' +
          (c.id === cenaAtualId ? '<span class="cm-tag">atual</span>' : '') +
          '<small>' + ((c.tokens || []).length) + ' token(s)</small></div>' +
          '<button type="button" data-cena-lib="' + esc(c.id) + '">Exibir</button></div>';
      }).join('') : '<div class="cm-item"><div>Sem cenas ainda — cria uma na mesa.</div></div>') +
      '<h3 style="margin:.9rem 0 .5rem">Biblioteca de tokens</h3>' +
      '<div class="cm-grid2">' + ['/icon-192.png', '/icon-512.png', '/img/skins/sangue-skin-dice-icon.webp', '/img/skins/morte-skin-dice-icon.webp'].map(function (u, i) {
        return '<button type="button" data-token-lib="' + u + '">Token ' + (i + 1) + '</button>';
      }).join('') + '</div>' +
      '<input class="cm-campo" id="cm-token-nome" placeholder="Nome do token…" maxlength="50" style="margin-top:.45rem">');
    html += sec('Exportar e resumo da sessão', ico('<path d="M12.2 3.6v11.8M7.4 10.8l4.8 4.8 4.8-4.8M4.6 20.6h15"/>'),
      '<select class="cm-campo" id="cm-export-agente">' + agentesCache.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name || 'Agente') + '</option>'; }).join('') + '</select>' +
      '<div class="cm-grid2"><button type="button" id="cm-export-ficha">Ficha em PDF</button><button type="button" id="cm-export-campanha">Exportar campanha</button></div>' +
      '<button type="button" class="cm-wide" id="cm-resumo" style="margin-top:.45rem">Gerar resumo da sessão</button>');
    html += sec('Notificações da campanha', ico('<path d="M6.4 16.8a5.8 5.8 0 0 1-.4-11.4 5.8 5.8 0 0 1 11.6.2c.5 4.6 1.6 6.8 3 8.4H4.8c.8-1 1.4-2 1.6-3.2z" transform="translate(0,2)"/><path d="M10 20.4a2.4 2.4 0 0 0 4.4 0"/>'),
      ((doc.notificacoes || []).length ? doc.notificacoes.slice(-8).reverse().map(function (n) {
        return itemHtml('notificacoes', n, '<b>' + esc(n.titulo) + '</b>' + (n.texto ? '<small>' + esc(n.texto) + '</small>' : ''));
      }).join('') : '<div class="cm-item"><div>Sem notificações.</div></div>') +
      '<input class="cm-campo" id="cm-notif-titulo" placeholder="Aviso pra mesa…" maxlength="90">' +
      '<button type="button" class="cm-wide" id="cm-notif-add">Enviar notificação</button>');
    if (mestre) html += sec('Telas secretas do mestre', ico('<path d="M5.4 10.6V8a6.8 6.8 0 0 1 13.6 0v2.6"/><rect x="4.4" y="10.6" width="15.6" height="10" rx="2"/><circle cx="12.2" cy="15.4" r="1.6"/>'),
      '<h3 style="margin:.2rem 0 .5rem">Rolagens secretas</h3>' +
      ((doc.rolagensSecretas || []).length ? doc.rolagensSecretas.slice(-8).reverse().map(function (r) {
        return '<div class="cm-item"><div><b>' + esc(r.autor) + '</b> rolou ' + esc(r.notacao) + ': <b>' + r.total + '</b></div></div>';
      }).join('') : '<div class="cm-item"><div>Nenhuma rolagem secreta. Marque “secreta” nos Dados.</div></div>') +
      '<h3 style="margin:.9rem 0 .5rem">Diário de segredos</h3>' +
      ((doc.notasSecretas || []).length ? doc.notasSecretas.map(function (n) { return itemHtml('notasSecretas', n, '<small>' + esc(n.texto) + '</small>'); }).join('') : '<div class="cm-item"><div>Sem segredos anotados.</div></div>') +
      '<textarea class="cm-campo" id="cm-segredo-texto" placeholder="Segredo só do mestre…" maxlength="600"></textarea>' +
      '<button type="button" class="cm-wide" id="cm-segredo-add">Guardar segredo</button>');
    html += sec('Dano e cura no token', ico('<path d="M10.2 6.2c.3-2 1.4-3.4 3.1-3.9M13.4 2.4c1.6.4 2.6 1.7 2.7 3.6M10.4 6.4C8 5.2 5.3 6.6 4.9 9.2c-.4 3 2 5.3 4.2 7.3 1 2.1 1.9 4.1 2.8 6.1.8-2.2 1.8-4.3 3-6.3 2.3-1.8 4.5-4.1 4.2-7.1-.3-2.7-3-4.2-5.5-3.1-1.1.5-2.1.6-3.2.3z"/>'),
      '<select class="cm-campo" id="cm-dano-agente">' + agentesCache.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name || 'Agente') + ' · PV ' + (a.currentPv != null ? a.currentPv : '?') + '/' + (a.maxPv != null ? a.maxPv : '?') + '</option>'; }).join('') + '</select>' +
      '<div class="cm-linha"><input id="cm-dano-valor" type="number" min="1" max="999" value="5" style="flex:0 0 6rem"><button type="button" id="cm-dano-aplicar" style="background:#9e1420">− Dano</button><button type="button" id="cm-cura-aplicar" style="background:#166534">+ Cura</button></div>');
    html += sec('Rituais: custo e árvore', ico('<circle cx="12.1" cy="12.1" r="8.6"/><path d="M12.1 3.6v17M3.6 12.1h17M6.2 6.2l11.8 11.8M17.9 6.2 6.1 17.9"/>'),
      '<div class="cm-item"><div><b>1º círculo</b><small>Decadência · Cicatrização · Luz</small></div></div>' +
      '<div class="cm-item"><div><b>2º círculo</b><small>Paradoxo · Miasma · → exige 1º círculo do elemento</small></div></div>' +
      '<div class="cm-item"><div><b>3º círculo</b><small>Anular · Vínculo · → exige 2º círculo</small></div></div>' +
      '<div class="cm-item"><div><b>4º círculo</b><small>Medo Tangível · → exige 3º círculo</small></div></div>' +
      '<select class="cm-campo" id="cm-ritual-agente">' + agentesCache.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name || 'Agente') + ' · PE ' + (a.currentPe != null ? a.currentPe : '?') + ' · SAN ' + (a.currentSan != null ? a.currentSan : '?') + '</option>'; }).join('') + '</select>' +
      '<div class="cm-linha"><input id="cm-ritual-nome" placeholder="Ritual…" maxlength="60"><input id="cm-ritual-pe" type="number" min="0" max="99" value="2" aria-label="Custo PE" style="flex:0 0 5rem"><input id="cm-ritual-san" type="number" min="0" max="99" value="0" aria-label="Custo SAN" style="flex:0 0 5rem"></div>' +
      '<button type="button" class="cm-wide" id="cm-ritual-cobrar" style="margin-top:.45rem">Conjurar e cobrar custo</button>');
    html += sec('Sanidade e exposição paranormal', ico('<path d="M2.2 12.1c2.4-3.9 5.8-6 9.9-5.9 4 .1 7.3 2.3 9.7 6-2.5 3.8-5.9 5.9-9.9 5.8-4-.1-7.2-2.3-9.7-5.9z"/><circle cx="12.1" cy="12.1" r="3.1"/>'),
      agentesCache.map(function (a) {
        var exp = (doc.exposicao || {})[a.id] || 0;
        var pctSan = a.maxSan ? Math.round((a.currentSan || 0) / a.maxSan * 100) : 100;
        return '<div class="cm-item"><div><b>' + esc(a.name || 'Agente') + '</b><small>SAN ' + (a.currentSan != null ? a.currentSan : '?') + '/' + (a.maxSan != null ? a.maxSan : '?') + (pctSan <= 30 ? ' · ⚠ efeitos: sussurros, vultos, paranoia' : '') + ' · Exposição ' + exp + '%</small>' +
          '<div class="cris-exposicao-barra"><i style="width:' + exp + '%;background:linear-gradient(180deg,#8e24aa,#6d1b9e 55%,#6d1b9e)"></i></div></div>' +
          '<span style="display:flex;flex-direction:column;gap:.3rem">' +
          '<button type="button" data-exposicao="' + esc(a.id) + '" data-exposicao-delta="5">+5%</button>' +
          '<button type="button" data-exposicao="' + esc(a.id) + '" data-exposicao-delta="-5">−5%</button>' +
          '<button type="button" data-exposicao="' + esc(a.id) + '" data-exposicao-delta="0">Zerar</button></span></div>';
      }).join('') +
      '<div class="cm-item"><div id="cm-sanidade-res">Sorteia um efeito pra cena.</div></div>' +
      '<button type="button" class="cm-wide" id="cm-sanidade-efeito">Sortear efeito de sanidade</button>');
    html += sec('Sessões e presença', ico('<rect x="3.6" y="5.2" width="16.8" height="15.4" rx="2.4"/><path d="M3.6 10h16.8M8 3v4.4M16.2 3v4.4"/>'),
      ((doc.sessoes || []).length ? doc.sessoes.map(function (ss) {
        var presentes = ss.presentes || [];
        return itemHtml('sessoes', ss, '<b>' + esc(ss.quando) + '</b><small>' + (presentes.length ? 'Confirmados: ' + esc(presentes.join(', ')) : 'Ninguém confirmou ainda') + '</small>',
          '<button type="button" data-presenca="' + esc(ss.id) + '">' + (presentes.indexOf(meuNome) >= 0 ? 'Desconfirmar' : 'Vou!') + '</button>');
      }).join('') : '<div class="cm-item"><div>Nenhuma sessão marcada.</div></div>') +
      '<input class="cm-campo" id="cm-sessao-quando" placeholder="Ex.: sábado 20h" maxlength="60">' +
      '<button type="button" class="cm-wide" id="cm-sessao-add">Marcar sessão</button>');
    var enquete = doc.enquete || null;
    html += sec('Enquete da mesa', ico('<path d="M5.4 20.4V10M12.1 20.4V4.6M18.8 20.4v-7"/>'),
      (enquete ? '<div class="cm-item"><div><b>' + esc(enquete.pergunta) + '</b></div></div>' +
        enquete.opcoes.map(function (op, i) {
          var votos = Object.values(enquete.votos || {}).filter(function (v) { return v === i; }).length;
          var total = Object.keys(enquete.votos || {}).length || 1;
          return '<button type="button" class="cm-wide" data-voto="' + i + '" style="margin-bottom:.4rem;text-align:left">' + esc(op) + ' · ' + votos + ' voto(s) (' + Math.round(votos / total * 100) + '%)</button>';
        }).join('') : '<div class="cm-item"><div>Sem enquete aberta.</div></div>') +
      '<input class="cm-campo" id="cm-enquete-pergunta" placeholder="Pergunta…" maxlength="110">' +
      '<input class="cm-campo" id="cm-enquete-opcoes" placeholder="Opções separadas por vírgula" maxlength="220">' +
      '<button type="button" class="cm-wide" id="cm-enquete-criar">Abrir enquete</button>');
    html += sec('Quadro de pistas', ico('<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="8" r="2.4"/><circle cx="10" cy="18" r="2.4"/><path d="M8.2 7.2 15.8 8M7.2 8.2 9.2 15.8M16.8 10.2 12 16.2"/>'),
      (pistas.length ? '<div style="position:relative;min-height:' + Math.max(120, pistas.length * 44) + 'px;background:radial-gradient(80% 80% at 50% 20%,rgba(124,58,237,.18),rgba(10,10,16,.6));border:1px solid #3b2a5e;border-radius:14px;overflow:hidden">' +
        '<svg style="position:absolute;inset:0;width:100%;height:100%" preserveAspectRatio="none" viewBox="0 0 100 100">' +
        pistas.map(function (pl, i) {
          if (!i) return '';
          var a = posPista(i - 1, pistas.length), b = posPista(i, pistas.length);
          return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="#e11d48" stroke-width="0.7" stroke-dasharray="2 1.4"/>';
        }).join('') + '</svg>' +
        pistas.map(function (pl, i) {
          var pos = posPista(i, pistas.length);
          return '<div style="position:absolute;left:' + pos.x + '%;top:' + pos.y + '%;transform:translate(-50%,-50%);background:#17102a;border:1px solid #a347ff;border-radius:10px;padding:.35rem .55rem;font-size:.74rem;font-weight:800;color:#fff;max-width:42%;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,.6)">📌 ' + esc(pl.titulo) + '</div>';
        }).join('') + '</div>' : '<div class="cm-item"><div>Adicione pistas pra montar o quadro com fios.</div></div>'));
    html += sec('Geradores e tabelas', ico('<path d="M12.2 2.8 20.9 7.7l-.3 9.4-8.2 4.8-8.7-5.1.4-8.9z"/><path d="M12.2 2.8l-.6 9.3 9.3-4.4M11.6 12.1l9 5M11.6 12.1l.8 9.8M4.1 7.9l7.5 4.2"/>'),
      '<div class="cm-grid2"><button type="button" id="cm-npc-rapido">NPC rápido</button><button type="button" id="cm-caso-gerar">Gerar caso/missão</button></div>' +
      '<div class="cm-grid2" style="margin-top:.45rem"><button type="button" data-tabela="complicacao">Tabela: complicação</button><button type="button" data-tabela="loot">Tabela: achado</button>' +
      '<button type="button" data-tabela="clima">Tabela: clima</button><button type="button" data-tabela="sussurro">Tabela: sussurro</button></div>' +
      '<div class="cm-item" style="margin-top:.5rem"><div id="cm-gerador-res">Resultado aparece aqui e no chat.</div></div>');
    var tensao = doc.tensao || 0;
    html += sec('Relógio de tensão', ico('<circle cx="12.1" cy="12.1" r="8.8"/><path d="M12.1 12.1 12.1 6.4M12.1 12.1l4 2.4"/>'),
      '<div class="cm-tensao-linha" style="margin-bottom:.55rem">' +
      [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
        return '<button type="button" data-tensao="' + i + '" aria-label="Tensão ' + i + '" style="border-radius:10px;border:1px solid ' + (i <= tensao ? '#e11d48' : '#3b2a5e') + ';background:' + (i <= tensao ? 'linear-gradient(180deg,#e11d48,#7f1d2d)' : '#17102a') + ';color:#fff;font-weight:900;cursor:pointer">' + i + '</button>';
      }).join('') + '</div>' +
      '<small style="color:#a992d6;display:block;margin-bottom:.5rem">Tensão ' + tensao + '/8 — tocar no mesmo número zera.</small>' +
      '<button type="button" class="cm-wide" id="cm-tensao-zerar">Zerar tensão</button>');
    html += sec('Links entre personagens', ico('<circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><path d="M9.4 9.4l5.2 5.2"/>'),
      ((doc.relacoes || []).length ? doc.relacoes.map(function (r) {
        return itemHtml('relacoes', r, '<b>' + esc(r.de) + '</b> — ' + esc(r.tipo) + ' → <b>' + esc(r.para) + '</b>');
      }).join('') : '<div class="cm-item"><div>Sem relações registradas.</div></div>') +
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-rel-de" placeholder="Quem" maxlength="50"><input id="cm-rel-tipo" placeholder="Relação" maxlength="40"><input id="cm-rel-para" placeholder="Com quem" maxlength="50"></div>' +
      '<button type="button" class="cm-wide" id="cm-rel-add">Adicionar relação</button>');
    var stats = estatisticasRolagens(doc);
    html += sec('Estatísticas e conquistas', ico('<path d="M5.4 20.4V10M12.1 20.4V4.6M18.8 20.4v-7"/>'),
      (stats.length ? stats.map(function (st) {
        return '<div class="cm-item"><div><b>' + esc(st.autor) + '</b><small>' + st.rolagens + ' rolagem(ns) · média ' + st.media + ' · maior ' + st.maior + (st.criticos ? ' · ' + st.criticos + ' crítico(s) 20' : '') + '</small></div></div>';
      }).join('') : '<div class="cm-item"><div>Role dados pra gerar estatísticas.</div></div>') +
      conquistasHtml(doc, stats));
    html += sec('Modo espectador e busca nos livros', ico('<path d="M2.2 12.1c2.4-3.9 5.8-6 9.9-5.9 4 .1 7.3 2.3 9.7 6-2.5 3.8-5.9 5.9-9.9 5.8-4-.1-7.2-2.3-9.7-5.9z"/><circle cx="12.1" cy="12.1" r="3.1"/>'),
      '<button type="button" class="cm-wide" id="cm-espectador">Entrar no modo espectador</button>' +
      '<div class="cm-linha" style="margin-top:.55rem"><input id="cm-busca-pdf" placeholder="Buscar dentro dos PDFs…" maxlength="80"><button type="button" id="cm-busca-pdf-btn">Buscar</button></div>' +
      '<div id="cm-busca-pdf-resultado" style="margin-top:.5rem"></div>');

    /* ===== Luxos viáveis (88) ===== */
    html += sec('Voz, câmera e RA', ico('<path d="M12.2 3.4a3.4 3.4 0 0 1 3.4 3.4v5a3.4 3.4 0 0 1-6.8 0v-5a3.4 3.4 0 0 1 3.4-3.4z"/><path d="M5.6 11.4a6.6 6.6 0 0 0 13.2 0M12.2 18v3.4"/>'),
      '<video id="cm-voz-video" autoplay playsinline muted style="width:100%;border-radius:14px;background:#000;display:none;margin-bottom:.5rem"></video>' +
      '<div class="cm-grid2"><button type="button" id="cm-voz-entrar">Entrar na voz/câmera</button><button type="button" id="cm-voz-sair">Sair</button>' +
      '<button type="button" id="cm-voz-mudo">Mudo</button><button type="button" id="cm-ra">RA do mapa (câmera)</button></div>' +
      '<div id="cm-voz-status" role="status" style="display:none;margin:.45rem 0;padding:.55rem .7rem;border:1px solid #7c3aed;border-radius:12px;background:rgba(124,58,237,.16);color:#fff;font-weight:700"></div>' +
      '<small style="color:#a992d6">WebRTC 1:1 com sinalização pela mesa; RA usa a câmera com o mapa sobreposto (WebXR quando o aparelho suporta).</small>' +
      '<div class="cm-grid2" style="margin-top:.5rem"><button type="button" id="cm-gravar">● Gravar sessão</button><button type="button" id="cm-transcrever">Transcrever fala</button></div>' +
      '<div id="cm-transcricao" style="margin-top:.45rem"></div>');
    html += sec('Cena viva: vídeo, tema, TV e cutscene', ico('<rect x="3.4" y="5.4" width="17.2" height="13.2" rx="2.4"/><path d="M10.4 9.4l5 2.8-5 2.8z"/>'),
      '<input class="cm-campo" id="cm-video-url" placeholder="URL do mapa animado (mp4/webm)" value="' + esc(doc.mapaVideo || '') + '">' +
      '<button type="button" class="cm-wide" id="cm-video-salvar">Aplicar mapa animado</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Tema da campanha</h3><div class="cm-grid2">' +
      [['roxo', 'C.R.I.S. roxo'], ['sangue', 'Sangue'], ['conhecimento', 'Conhecimento'], ['medo', 'Medo']].map(function (t) {
        return '<button type="button" data-tema="' + t[0] + '" class="' + ((doc.tema || 'roxo') === t[0] ? 'cm-ativa' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="cm-grid2" style="margin-top:.5rem"><button type="button" id="cm-tv">Modo TV</button><button type="button" id="cm-foto">Modo foto</button>' +
      '<button type="button" id="cm-iluminacao">Iluminação e sombras</button><button type="button" id="cm-trilha-combate">' +
      ((doc.trilhaCombate && doc.trilhaCombate.on) ? 'Trilha de combate: ligada' : 'Trilha reage ao combate') + '</button></div>' +
      '<input class="cm-campo" id="cm-trilha-combate-url" placeholder="URL da trilha de combate (mp3/ogg, loop)" value="' + esc((doc.trilhaCombate || {}).url || '') + '">' +
      '<h3 style="margin:.9rem 0 .5rem">Cutscene</h3>' +
      '<input class="cm-campo" id="cm-cut-img" placeholder="URL da imagem da cutscene">' +
      '<input class="cm-campo" id="cm-cut-texto" placeholder="Texto da cutscene…" maxlength="220">' +
      '<input class="cm-campo" id="cm-cut-som" placeholder="URL do som (opcional)">' +
      '<button type="button" class="cm-wide" id="cm-cut-disparar">Disparar cutscene pra mesa</button>');
    html += sec('Tarô paranormal', ico('<rect x="6.4" y="3.2" width="11.2" height="17.6" rx="2"/><path d="M12.1 7.4l1.4 3 3.2.3-2.4 2.1.8 3.1-3-1.7-2.9 1.7.7-3.1-2.4-2.1 3.2-.3z"/>'),
      ((doc.taro || []).length ? '<div style="display:flex;gap:.5rem;justify-content:center;margin-bottom:.55rem">' + doc.taro.map(function (c) {
        return '<div style="flex:1;background:linear-gradient(180deg,#241a3d,#0a0812);border:1px solid #a347ff;border-radius:14px;padding:.7rem .4rem;text-align:center"><div style="font-size:1.7rem">' + esc(c.simbolo) + '</div><b style="font-family:Georgia,serif">' + esc(c.nome) + '</b><small style="display:block;color:#a992d6;margin-top:.25rem">' + esc(c.significado) + '</small></div>';
      }).join('') + '</div>' : '<div class="cm-item"><div>Nenhuma tiragem ainda.</div></div>') +
      '<button type="button" class="cm-wide" id="cm-taro-tirar">Tirar 3 cartas pra mesa</button>');
    html += sec('Mural e linha do tempo', ico('<path d="M4.6 5.4h15.2v13.2H4.6z"/><path d="M8 9.4h4M8 13h7M14.6 9.4h2.6"/>'),
      '<div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-bottom:.55rem">' +
      ((doc.mural || []).length ? doc.mural.map(function (n) {
        return '<div style="flex:1 1 42%;background:linear-gradient(180deg,#2a1450,#120a24);border:1px solid #7c3aed;border-radius:12px;padding:.6rem;transform:rotate(' + ((n.id.charCodeAt(0) % 5) - 2) + 'deg)"><b>' + esc(n.autor) + '</b>' +
          '<button type="button" data-del="mural:' + esc(n.id) + '" aria-label="Remover bilhete" style="float:right;background:transparent;border:0;color:#c4b5fd;cursor:pointer;min-width:44px;min-height:44px">×</button>' +
          '<div style="color:#e9d5ff;font-size:.9rem">' + esc(n.texto) + '</div></div>';
      }).join('') : '<div class="cm-item"><div>Mural vazio.</div></div>') + '</div>' +
      '<input class="cm-campo" id="cm-mural-texto" placeholder="Bilhete pro mural…" maxlength="160">' +
      '<button type="button" class="cm-wide" id="cm-mural-add">Pregar no mural</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Linha do tempo</h3>' +
      linhaTempoHtml(doc));
    html += sec('Discord, offline e retrospectiva', ico('<path d="M5.4 7.4a14 14 0 0 1 13.6 0l1.2 9.4a12 12 0 0 1-4.4 2l-.8-1.6a10 10 0 0 1-5.6 0l-.8 1.6a12 12 0 0 1-4.4-2z"/><circle cx="9" cy="13.4" r="1.1" fill="currentColor"/><circle cx="15.4" cy="13.4" r="1.1" fill="currentColor"/>'),
      '<input class="cm-campo" id="cm-discord-url" placeholder="URL do webhook do Discord" value="' + esc(doc.discordWebhook || '') + '">' +
      '<div class="cm-grid2"><button type="button" id="cm-discord-salvar">Salvar webhook</button><button type="button" id="cm-discord-testar">Mandar aviso</button></div>' +
      '<div class="cm-item" style="margin-top:.5rem"><div><b>Offline PWA</b><small>' + (navigator.onLine ? 'Online — mensagens sincronizam na hora.' : 'Offline — mensagens ficam na fila e sobem ao reconectar.') + '</small></div></div>' +
      '<button type="button" class="cm-wide" id="cm-retrospectiva">Gerar retrospectiva da campanha</button>');
    html += sec('Mestre local e minigame', ico('<path d="M12.2 3.4l1.8 5 5.2.4-4 3.4 1.3 5.1-4.3-2.8-4.2 2.8 1.3-5.1-4-3.4 5.2-.4z"/>'),
      '<div class="cm-item"><div id="cm-mestre-local">Gerador local (sem chave externa): cenas, falas e reviravoltas.</div></div>' +
      '<div class="cm-grid2"><button type="button" id="cm-ia-cena">Gerar cena</button><button type="button" id="cm-ia-reviravolta">Reviravolta</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Minigame: cofre de sigilos</h3>' +
      '<div class="cm-item"><div id="cm-minigame">Memorize a sequência de sigilos e repita. Acertar revela uma pista.</div></div>' +
      '<div class="cm-grid2"><button type="button" id="cm-minigame-iniciar">Iniciar minigame</button><button type="button" data-sigilo="0">🩸 Sangue</button>' +
      '<button type="button" data-sigilo="1">👁 Conhecimento</button><button type="button" data-sigilo="2">⚡ Energia</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Avatar 3D do agente</h3>' +
      '<div id="cm-avatar3d" style="perspective:700px;display:flex;justify-content:center;padding:.6rem"><div id="cm-avatar3d-card" style="width:150px;height:190px;border-radius:18px;background:linear-gradient(180deg,#2a1450,#0a0812);border:1px solid #a347ff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.5rem;transition:transform .25s;box-shadow:0 24px 50px rgba(0,0,0,.65)">' +
      (meuAvatar ? '<img src="' + esc(meuAvatar) + '" alt="" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:3px solid #a347ff">' : '<div style="font-size:3rem">🕵</div>') +
      '<b style="font-family:Georgia,serif">' + esc(meuNome) + '</b><small style="color:#a992d6">' + esc((elInfo(meuElemento) || {}).nome || 'Sem elemento') + '</small></div></div>' +
      '<small style="color:#a992d6">Passe o dedo/mouse sobre o card pra girar.</small>');

    /* ===== Pacotes 89/90/91 ===== */
    html += sec('Ajuda, acessibilidade e atalhos', ico('<circle cx="12.1" cy="12.1" r="8.8"/><path d="M9.8 9.4a2.6 2.6 0 1 1 3.9 2.2c-.9.5-1.5 1-1.5 2.2"/><circle cx="12.2" cy="17.4" r=".9" fill="currentColor"/>'),
      '<div class="cm-item"><div><b>Tutorial rápido</b><small>1) Crie uma cena e tokens. 2) Role dados no painel. 3) Use Módulos pra quests, clima e handouts. 4) Chat mostra retrato e balão sobre o token.</small></div></div>' +
      '<div class="cm-grid2"><button type="button" id="cm-fonte-mais">Fonte maior</button><button type="button" id="cm-fonte-menos">Fonte menor</button>' +
      '<button type="button" id="cm-contraste">Alto contraste</button><button type="button" id="cm-sem-movimento">Reduzir movimento</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Tema do elemento</h3><div class="cm-grid2">' +
      Object.keys(ELEMENTOS_CHAT).map(function (k) { return '<button type="button" data-tema-elemento="' + k + '">' + ELEMENTOS_CHAT[k].nome + '</button>'; }).join('') + '</div>' +
      '<h3 style="margin:.9rem 0 .5rem">Idioma da interface</h3><div class="cm-grid2">' +
      [['pt', 'Português'], ['en', 'English'], ['es', 'Español']].map(function (l) { return '<button type="button" data-ui-lang="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div>' +
      '<div class="cm-item" style="margin-top:.55rem"><div><b>Atalhos de teclado</b><small>C chat · D dados · I iniciativa · M módulos · ? ajuda</small></div></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Changelog</h3>' +
      '<div class="cm-item"><div><small>v99 Campanha sem tela branca nem painel duplicado, mesa abre com um loading só e mapa enquadrado, atualização automática · v97 Módulos da mesa sem pular de lugar ao abrir, cards sem texto cortado · v96 Tokens em disco circular no tamanho da grade, barras encostadas no token · v95 Painel Cenas mobile sem sobreposição e troca visível, cards de agente bonitos sem vazar (engrenagem pequena, PV/SAN dentro) · v94 Correções da auditoria: perfil, ficha do dono, campanha, mesa (iniciativa/token/chat), admin, login sem expor contas, mobile sem sobreposição · v93 Módulos · v92 módulos completos · v87 elemento</small></div></div>');
    html += sec('Editor de mapas', ico('<path d="M4.6 20.4 20.4 4.6M4.6 4.6h15.8v15.8H4.6z"/><path d="M4.6 12.4h15.8M12.4 4.6v15.8"/>'),
      '<div class="cm-grid2" style="margin-bottom:.5rem">' +
      [['chao', 'Chão'], ['parede', 'Parede'], ['porta', 'Porta'], ['janela', 'Janela'], ['prop', 'Prop'], ['luz', 'Luz'], ['sala', 'Sala'], ['apagar', 'Apagar']].map(function (f) {
        return '<button type="button" data-editor-ferramenta="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div>' +
      '<canvas id="cm-editor" width="480" height="320" style="width:100%;border-radius:14px;border:1px solid #4c2a86;background:#0a0a10;touch-action:none"></canvas>' +
      '<div class="cm-grid2" style="margin-top:.5rem"><button type="button" id="cm-editor-procedural">Gerar procedural</button><button type="button" id="cm-editor-grade">Grade on/off</button>' +
      '<button type="button" id="cm-editor-exportar">Exportar imagem</button><button type="button" id="cm-editor-cena">Usar como cena da mesa</button></div>' +
      '<small style="color:#a992d6">Pinte com dedo/mouse. Sala: toque em dois cantos.</small>');
    html += sec('Compêndio e homebrew guiado', ico('<path d="M6.2 3.4h11.6v17.2H6.2z"/><path d="M9.2 8.2h5.8M9.2 12.1h5.8"/>'),
      '<div class="cm-linha" style="margin-bottom:.5rem"><input id="cm-compendio-q" placeholder="Buscar no compêndio unificado…" maxlength="80"><button type="button" id="cm-compendio-btn">Buscar</button></div>' +
      '<div id="cm-compendio-res"></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Criar homebrew guiado</h3>' +
      '<select class="cm-campo" id="cm-hb-tipo"><option value="homebrewItems">Item</option><option value="homebrewPowers">Poder</option><option value="homebrewRituals">Ritual</option><option value="homebrewCreatures">Criatura</option></select>' +
      '<input class="cm-campo" id="cm-hb-nome" placeholder="Nome…" maxlength="80">' +
      '<textarea class="cm-campo" id="cm-hb-desc" placeholder="Descrição / efeito…" maxlength="600"></textarea>' +
      '<button type="button" class="cm-wide" id="cm-hb-criar">Criar homebrew</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Favoritos e marcações</h3>' +
      '<div id="cm-favoritos"></div>' +
      '<div class="cm-linha"><input id="cm-marcacao" placeholder="Marcação de leitura (livro + página)…" maxlength="120"><button type="button" id="cm-marcacao-add">Marcar</button></div>');
    html += sec('Regras: probabilidade, dano, DT e build', ico('<path d="M5.4 20.4V10M12.1 20.4V4.6M18.8 20.4v-7"/>'),
      '<div class="cm-linha" style="margin-bottom:.45rem"><input id="cm-prob-notacao" placeholder="1d20+5" maxlength="24"><input id="cm-prob-dt" type="number" value="15" aria-label="DT" style="flex:0 0 5.4rem"><button type="button" id="cm-prob-btn">Simular</button></div>' +
      '<div id="cm-prob-res"></div>' +
      '<div class="cm-linha" style="margin:.55rem 0"><input id="cm-dano-notacao" placeholder="Dano ex.: 2d8+3" maxlength="24"><button type="button" id="cm-dano-calc">Dano médio</button></div>' +
      '<div id="cm-dano-res"></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Build planner</h3>' +
      '<div class="cm-linha" style="margin-bottom:.45rem"><select id="cm-build-classe" style="flex:1;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;min-height:44px"><option>Combatente</option><option>Especialista</option><option>Ocultista</option></select>' +
      '<input id="cm-build-nex" type="number" min="5" max="99" value="25" aria-label="NEX" style="flex:0 0 5.4rem"><button type="button" id="cm-build-btn">Planejar</button></div>' +
      '<div id="cm-build-res"></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Referência rápida</h3>' +
      '<div class="cm-item"><div><small>DT = 10 + atributo + bônus · Crítico natural 20 · Falha crítica 1 · Morte: 3 marcas · Enlouquecimento: 3 marcas · PE por turno sobe com NEX</small></div></div>');
    html += sec('Campanha pública, artes e ranking', ico('<circle cx="12.1" cy="12.1" r="8.8"/><path d="M3.6 12.1h17M12.1 3.6c2.6 2.6 3.9 5.4 3.9 8.5s-1.3 5.9-3.9 8.5c-2.6-2.6-3.9-5.4-3.9-8.5s1.3-5.9 3.9-8.5z"/>'),
      '<div class="cm-grid2"><button type="button" id="cm-publica-toggle">' + (doc.publica ? 'Página pública: ligada' : 'Página pública: desligada') + '</button>' +
      '<button type="button" id="cm-publica-copiar">Copiar link público</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Mural de artes</h3>' +
      ((doc.artes || []).length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.45rem;margin-bottom:.5rem">' + doc.artes.map(function (a) {
        return '<figure style="margin:0;position:relative"><img src="' + esc(a.url) + '" alt="" loading="lazy" onerror="this.style.opacity=.25" style="width:100%;border-radius:12px;border:1px solid #4c2a86">' +
          '<button type="button" data-del="artes:' + esc(a.id) + '" aria-label="Remover arte" style="position:absolute;right:.25rem;top:.25rem;background:rgba(10,8,18,.9);color:#fff;border:1px solid #7c3aed;border-radius:999px;min-width:44px;min-height:44px;cursor:pointer">×</button>' +
          '<figcaption style="font-size:.75rem;color:#cbb8ff">' + esc(a.titulo || '') + '</figcaption></figure>';
      }).join('') + '</div>' : '<div class="cm-item"><div>Sem artes no mural.</div></div>') +
      '<input class="cm-campo" id="cm-arte-url" placeholder="URL da arte">' +
      '<input class="cm-campo" id="cm-arte-titulo" placeholder="Título da arte" maxlength="70">' +
      '<button type="button" class="cm-wide" id="cm-arte-add">Adicionar arte</button>' +
      '<h3 style="margin:.9rem 0 .5rem">Ranking de agentes</h3>' + rankingHtml(doc) +
      '<h3 style="margin:.9rem 0 .5rem">Comparador de agentes</h3>' +
      '<div class="cm-linha"><select id="cm-comp-a" style="flex:1;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;min-height:44px">' + agentesCache.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name || 'Agente') + '</option>'; }).join('') + '</select>' +
      '<select id="cm-comp-b" style="flex:1;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;min-height:44px">' + agentesCache.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name || 'Agente') + '</option>'; }).join('') + '</select>' +
      '<button type="button" id="cm-comp-btn">Comparar</button></div><div id="cm-comp-res" style="margin-top:.5rem"></div>');
    html += sec('Loja da Ordem, cartas e exportar Foundry', ico('<path d="M4.6 8.2h14.8l-1.4 11.4H6z"/><path d="M8.6 8.2a3.6 3.6 0 0 1 7 0"/>'),
      [['Recruta', 'Kit de investigação'], ['Operador', 'Arma ritualística'], ['Agente Especial', 'Armadura leve'], ['Oficial de Operações', 'Item amaldiçoado controlado'], ['Agente de Elite', 'Relíquia da Ordem']].map(function (it) {
        return '<div class="cm-item"><div><b>' + it[1] + '</b><small>Patente mínima: ' + it[0] + '</small></div><button type="button" data-loja-ordem="' + esc(it[1]) + '" data-patente-min="' + esc(it[0]) + '">Pegar</button></div>';
      }).join('') +
      '<div class="cm-grid2" style="margin-top:.5rem"><button type="button" id="cm-carta-evento">Carta de evento</button><button type="button" id="cm-export-foundry">Exportar pro Foundry</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Gerador de nomes e locais</h3>' +
      '<div class="cm-item"><div id="cm-nomes-res">Nomes, locais e trilha da investigação da cena.</div></div>' +
      '<div class="cm-grid2"><button type="button" id="cm-nomes-gerar">Gerar nome/local</button><button type="button" id="cm-trilha-cena">Pistas desta cena</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Mapa de relações</h3>' + mapaRelacoesHtml(doc) +
      '<h3 style="margin:.9rem 0 .5rem">Comentários do diário</h3>' +
      ((doc.diarioComentarios || []).length ? doc.diarioComentarios.slice(-6).map(function (c) {
        return itemHtml('diarioComentarios', c, '<b>' + esc(c.autor) + '</b><small>' + esc(c.texto) + '</small>');
      }).join('') : '<div class="cm-item"><div>Sem comentários.</div></div>') +
      '<div class="cm-linha"><input id="cm-comentario" placeholder="Comentar o diário…" maxlength="240"><button type="button" id="cm-comentario-add">Comentar</button></div>' +
      '<h3 style="margin:.9rem 0 .5rem">Gerador de token</h3>' +
      '<div class="cm-linha"><input id="cm-token-gerado-nome" placeholder="Nome/iniciais do token" maxlength="30"><button type="button" id="cm-token-gerar">Gerar token</button></div>' +
      '<div id="cm-token-gerado" style="margin-top:.5rem;text-align:center"></div>');

    /* abertos por título (índice deslocava quando seção de mestre entrava);
       primeira pintura usa o padrão do HTML, depois respeita o que a pessoa fez */
    if (caixa.children.length) {
      modAbertos = {};
      caixa.querySelectorAll('details.cm-sec').forEach(function (d) {
        modAbertos[d.getAttribute('data-titulo')] = !!d.open;
      });
    }
    var foco = document.activeElement && caixa.contains(document.activeElement) ? document.activeElement.id : '';
    var focoSel = null;
    try {
      if (foco && document.activeElement.selectionStart != null) {
        focoSel = [document.activeElement.selectionStart, document.activeElement.selectionEnd];
      }
    } catch (e) {}
    /* só preserva campo que a pessoa mexeu (dirty) + todo select;
       formulário enviado limpa porque o clique limpa o dirty (ver ligarLimpeza) */
    var valores = {};
    caixa.querySelectorAll('input,textarea,select').forEach(function (el) {
      if (el.id && ((el.tagName === 'SELECT' && el.value !== '') || el.dataset.cmDirty === '1')) valores[el.id] = el.value;
    });
    var rolagemPainel = painel ? painel.scrollTop : 0;
    var corpoAba = document.querySelector('#cm-modulos-aba .cm-mod-corpo');
    var rolagemAba = corpoAba ? corpoAba.scrollTop : 0;
    /* resultados transitórios (probabilidade, compêndio, token…) sobrevivem ao re-render de sincronização */
    var resultados = {};
    ['cm-build-res', 'cm-busca-pdf-resultado', 'cm-comp-res', 'cm-compendio-res', 'cm-dano-res',
     'cm-nomes-res', 'cm-npc-resultado', 'cm-prob-res', 'cm-token-gerado', 'cm-transcricao',
     'cm-mestre-local', 'cm-minigame', 'cm-gerador-res', 'cm-sanidade-res', 'cm-favoritos', 'cm-voz-status'].forEach(function (id) {
      var el = caixa.querySelector('#' + id);
      if (el && el.innerHTML) resultados[id] = el.innerHTML;
    });
    var canvasVelho = caixa.querySelector('#cm-editor');
    var canvasImg = null;
    try { if (canvasVelho) canvasImg = canvasVelho.toDataURL(); } catch (e) {}
    var videoVelho = caixa.querySelector('#cm-voz-video');
    var streamVelho = videoVelho && videoVelho.srcObject ? videoVelho.srcObject : null;
    caixa.innerHTML = html;
    if (modAbertos) {
      caixa.querySelectorAll('details.cm-sec').forEach(function (d) {
        var t = d.getAttribute('data-titulo');
        if (t in modAbertos) d.open = !!modAbertos[t];
      });
    }
    Object.keys(valores).forEach(function (id) {
      var el = caixa.querySelector('#' + id);
      if (el && valores[id] !== '') { el.value = valores[id]; if (el.tagName !== 'SELECT') el.dataset.cmDirty = '1'; }
    });
    /* select de agente que nasceu vazio: assume a 1a opcao valida */
    caixa.querySelectorAll('select').forEach(function (el) {
      if (el.value === '' && el.options.length && el.options[0].value !== '') el.selectedIndex = 0;
    });
    Object.keys(resultados).forEach(function (id) {
      var el = caixa.querySelector('#' + id);
      if (el && el.innerHTML !== resultados[id]) el.innerHTML = resultados[id];
      if (el && id === 'cm-voz-status' && el.innerHTML) el.style.display = 'block';
    });
    if (canvasImg) {
      var canvasNovo = caixa.querySelector('#cm-editor');
      if (canvasNovo) {
        var imgC = new Image();
        imgC.onload = function () { try { canvasNovo.getContext('2d').drawImage(imgC, 0, 0); } catch (e) {} };
        imgC.src = canvasImg;
      }
    }
    if (streamVelho) {
      var videoNovo = caixa.querySelector('#cm-voz-video');
      if (videoNovo) { videoNovo.srcObject = streamVelho; videoNovo.style.display = 'block'; }
    }
    if (foco) {
      var f = caixa.querySelector('#' + foco);
      if (f) {
        try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
        if (focoSel && f.setSelectionRange) { try { f.setSelectionRange(focoSel[0], focoSel[1]); } catch (e) {} }
      }
    }
    ligarExtras(painel, caixa, doc);
    ligarExtras2(painel, caixa, doc);
    ligarExtras3(painel, caixa, doc);
    ligarExtras4(painel, caixa, doc);
    ligarLimpezaEDirty(caixa);
    aplicarFiltroModulos();
    if (painel && rolagemPainel) painel.scrollTop = rolagemPainel;
    var corpoAba2 = document.querySelector('#cm-modulos-aba .cm-mod-corpo');
    if (corpoAba2 && rolagemAba) corpoAba2.scrollTop = rolagemAba;
  }
  /* marca campo mexido e limpa formulário depois do envio (sem duplicar no re-toque) */
  var LIMPAR_APOS = {
    'cm-quest-add': ['cm-quest-titulo', 'cm-quest-desc'], 'cm-diario-add': ['cm-diario-texto'],
    'cm-pista-add': ['cm-pista-titulo', 'cm-pista-desc'], 'cm-cal-evento-add': ['cm-cal-evento'],
    'cm-porta-add': ['cm-porta-nome'], 'cm-armadilha-add': ['cm-armadilha-nome', 'cm-armadilha-desc'],
    'cm-som-add': ['cm-som-nome', 'cm-som-url'], 'cm-handout-add': ['cm-handout-titulo', 'cm-handout-texto'],
    'cm-loja-add': ['cm-loja-nome', 'cm-loja-preco'], 'cm-inv-add': ['cm-inv-nome', 'cm-inv-peso'],
    'cm-macro-add': ['cm-macro-nome', 'cm-macro-cmd'], 'cm-cond-add': ['cm-cond-nome'],
    'cm-criador-criar': ['cm-criador-nome', 'cm-criador-origem'], 'cm-notif-add': ['cm-notif-titulo'],
    'cm-segredo-add': ['cm-segredo-texto'], 'cm-sessao-add': ['cm-sessao-quando'],
    'cm-enquete-criar': ['cm-enquete-pergunta', 'cm-enquete-opcoes'],
    'cm-rel-add': ['cm-rel-de', 'cm-rel-para', 'cm-rel-tipo'], 'cm-mural-add': ['cm-mural-texto'],
    'cm-arte-add': ['cm-arte-url', 'cm-arte-titulo'], 'cm-comentario-add': ['cm-comentario'],
    'cm-hb-criar': ['cm-hb-nome', 'cm-hb-desc'], 'cm-marcacao-add': ['cm-marcacao'],
    'cm-token-nome': [], 'cm-ritual-cobrar': ['cm-ritual-nome']
  };
  function ligarLimpezaEDirty(caixa) {
    caixa.querySelectorAll('input,textarea').forEach(function (el) {
      el.addEventListener('input', function () { el.dataset.cmDirty = '1'; });
    });
    caixa.querySelectorAll('button').forEach(function (b) {
      if (!b.id || !LIMPAR_APOS[b.id]) return;
      b.addEventListener('click', function () {
        var campos = LIMPAR_APOS[b.id];
        setTimeout(function () {
          campos.forEach(function (id) {
            var el = caixa.querySelector('#' + id);
            if (el) { el.value = ''; delete el.dataset.cmDirty; }
          });
        }, 60);
      });
    });
    /* favorito do compêndio sobrevive ao re-render (delegação) */
    if (!caixa.dataset.cmFavLigado) {
      caixa.dataset.cmFavLigado = '1';
      caixa.addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('[data-favorito]') : null;
        if (!b) return;
        var favs = [];
        try { favs = JSON.parse(localStorage.getItem('cris-favoritos') || '[]'); } catch (e) {}
        var nome = b.getAttribute('data-favorito');
        if (favs.indexOf(nome) < 0) favs.push(nome);
        try {
          localStorage.setItem('cris-favoritos', JSON.stringify(favs));
          toast('Favoritado: ' + nome);
        } catch (e) { erro('Não consegui salvar o favorito neste aparelho.'); }
        ultimoExtrasHash = ''; atualizar();
      });
    }
  }
  var NPC_NOMES = ['Valéria', 'Otávio', 'Mirela', 'Caetano', 'Iara', 'Rogério', 'Beatriz', 'Anselmo', 'Cecília', 'Dante', 'Lúcia', 'Heitor'];
  var NPC_SOBRENOMES = ['Mourão', 'Sales', 'Peixoto', 'Brandão', 'Cardoso', 'Freitas', 'Macedo', 'Vilela', 'Rangel', 'Serrano'];
  var NPC_PAPEIS = ['porteiro que viu demais', 'médica legista aposentada', 'colecionador de relíquias', 'padre em crise de fé', 'jornalista investigativa', 'coveiro do cemitério velho', 'antiquário suspeito', 'enfermeira do turno da noite'];
  var NPC_TRACOS = ['fala sussurrando', 'nunca olha nos olhos', 'coleciona chaves', 'cheira a incenso', 'tem uma cicatriz em forma de sigilo', 'repete a última palavra dos outros', 'só aparece quando chove', 'conhece seu nome sem você dizer'];
  function gerarNpc() {
    var r = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var els = Object.keys(ELEMENTOS_CHAT);
    return { nome: r(NPC_NOMES) + ' ' + r(NPC_SOBRENOMES), papel: r(NPC_PAPEIS), traco: r(NPC_TRACOS), elemento: r(els) };
  }
  function posPista(i, total) {
    var cols = total <= 2 ? total : 3;
    var linha = Math.floor(i / cols), col = i % cols;
    var linhas = Math.ceil(total / cols);
    return { x: cols === 1 ? 50 : 18 + col * (64 / Math.max(1, cols - 1)), y: linhas === 1 ? 50 : 18 + linha * (64 / Math.max(1, linhas - 1)) };
  }
  function estatisticasRolagens(doc) {
    var por = {};
    (doc.mensagens || []).forEach(function (m) {
      if (!m.rolagem) return;
      var mm = String(m.texto).match(/:\s*(-?\d+)\s*\[/);
      if (!mm) return;
      var total = Number(mm[1]);
      if (!por[m.autor]) por[m.autor] = { autor: m.autor, rolagens: 0, soma: 0, maior: total, criticos: 0 };
      por[m.autor].rolagens++; por[m.autor].soma += total;
      por[m.autor].maior = Math.max(por[m.autor].maior, total);
      if (/\b20\b/.test(String(m.texto).split('[')[1] || '')) por[m.autor].criticos++;
    });
    return Object.values(por).map(function (st) {
      st.media = (st.soma / st.rolagens).toFixed(1); return st;
    }).sort(function (a, b) { return b.rolagens - a.rolagens; });
  }
  function conquistasHtml(doc, stats) {
    var conquistas = [];
    if ((doc.quests || []).some(function (q) { return q.feita; })) conquistas.push('🏆 Caso encerrado');
    if (stats.some(function (s) { return s.criticos > 0; })) conquistas.push('🎲 Crítico natural');
    if ((doc.pistas || []).length >= 3) conquistas.push('🔍 Investigação afiada');
    if ((doc.diario || []).length >= 3) conquistas.push('📓 Cronista da mesa');
    if ((doc.tensao || 0) >= 8) conquistas.push('⏰ Tensão máxima');
    if (!conquistas.length) return '<small style="color:#a992d6">Conquistas aparecem conforme a mesa joga.</small>';
    return '<div style="display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.4rem">' +
      conquistas.map(function (c) { return '<span class="cm-tag" style="font-size:.78rem;padding:.3rem .6rem">' + c + '</span>'; }).join('') + '</div>';
  }
  function ligarExtras2(painel, caixa, doc) {
    var q = function (sel) { return caixa.querySelector(sel); };
    var val = function (sel) { var el = q(sel); return el ? el.value.trim() : ''; };
    var add = function (sel, fn) { var el = q(sel); if (el) el.addEventListener('click', fn); };
    add('#cm-criador-criar', function () {
      var nome = val('#cm-criador-nome'); if (!nome) { erro('Dá um nome pro agente.'); return; }
      if (!meuUid) { erro('Sessão ainda carregando — espera um segundo e tenta de novo.'); return; }
      var btnCriar = q('#cm-criador-criar');
      if (btnCriar.disabled) return;
      btnCriar.disabled = true; btnCriar.textContent = 'Criando…';
      var classe = val('#cm-criador-classe') || 'Combatente';
      var forte = val('#cm-criador-atributo') || 'str';
      var attrs = { str: 1, dex: 1, int: 1, con: 1, pre: 1 }; attrs[forte] = 3;
      var base = { Combatente: [20, 12, 4], Especialista: [16, 14, 6], Ocultista: [14, 16, 8] }[classe] || [16, 14, 5];
      var id = 'agente-' + novoId();
      api('/api/fs/set', { path: 'characters/' + id, data: {
        name: nome, player: meuNome, uid: meuUid || '', campaignDocId: campanhaId, attributes: attrs,
        backgroundName: val('#cm-criador-origem'), className: classe, nex: '5%', peTurn: '1', movement: 9,
        currentPv: base[0], maxPv: base[0], currentSan: base[1], maxSan: base[1], currentPe: base[2], maxPe: base[2],
        currentPd: 0, maxPd: 0, protectionDefense: 0, bonusDefense: 0, currentProtection: '', resistances: '',
        proficiencies: '', skills: [], attacks: [], powers: [], rituals: [], ritualsDc: 0, patent: 'Recruta',
        prestigePoints: 0, inventory: [], itemsLimit: { I: 2, II: 0, III: 0, IV: 0 },
        currentItemsLimit: { I: 0, II: 0, III: 0, IV: 0 }, creditsLimit: 'Baixo', maxLoad: 0, currentLoad: 0,
        description: { anotation: '', physical: '', personal: '', history: '', goal: '' },
        deathMarks: [false, false, false], madnessMarks: [false, false, false], deathMode: false, madnessMode: false,
        sheetPictureURL: meuAvatar || '', statsClass: classe, canDMEdit: true, canAnyoneEdit: false, private: false,
        isSobrevivendoAoHorror: false } })
        .then(function () { enviar('Novo agente criado: ' + nome + ' (' + classe + ')', true); cacheTs = 0; atualizar(); toast('Agente criado: ' + nome); })
        .catch(function () { erro('Não consegui criar o agente.'); })
        .then(function () { btnCriar.disabled = false; btnCriar.textContent = 'Criar agente guiado'; });
    });
    var gerarAmeaca = function () {
      var nex = Math.max(5, Math.min(99, Number(val('#cm-ameaca-nex')) || 25));
      var vd = Math.max(20, Math.round(nex * 2.4));
      var nomes = ['O Colecionador de Vozes', 'A Viúva do Corredor', 'Cão de Cinzas', 'O Homem do Relógio', 'Mãe de Vidro'];
      var habs = ['teleporta entre sombras', 'imita a voz de um agente', 'regenera fora da luz', 'causa medo ao ser olhada', 'atravessa paredes finas'];
      return { nome: nomes[Math.floor(Math.random() * nomes.length)], vd: vd,
        pv: Math.round(vd * 1.8), defesa: 14 + Math.round(nex / 10),
        dano: (1 + Math.floor(nex / 25)) + 'd8+' + Math.floor(nex / 10),
        habilidade: habs[Math.floor(Math.random() * habs.length)] };
    };
    add('#cm-ameaca-gerar', function () { var a = gerarAmeaca(); salvarCampo('ameacaGerada', a, 'Ameaça gerada: ' + a.nome + ' (VD ' + a.vd + ').'); });
    add('#cm-encontro', function () {
      var qtd = Math.max(1, Math.min(10, Number(val('#cm-ameaca-qtd')) || 3));
      var novas = [];
      for (var i = 0; i < qtd; i++) {
        var a = gerarAmeaca();
        novas.push({ nome: a.nome + ' ' + (i + 1), valor: 1 + Math.floor(Math.random() * 20), avatar: '' });
      }
      mutarCampo('iniciativa', function (atual) {
        return (atual || []).concat(novas).slice(-30);
      }, qtd + ' ameaça(s) na aba Iniciativa.');
      enviar('⚔ Encontro rápido: ' + qtd + ' ameaça(s) entraram na iniciativa!', true);
    });
    add('#cm-trilha-salvar', function () {
      if (!cenaAtualId) { erro('Cena ainda carregando — espera um segundo.'); return; }
      var url = val('#cm-trilha-url');
      mutarCampo('trilhas', function (atual) {
        var trilhas = Object.assign({}, atual || {});
        trilhas[cenaAtualId] = url;
        return trilhas;
      }, url ? 'Trilha da cena salva e tocando.' : 'Trilha da cena removida.');
      if (url) tocarSom(url, true, 'trilha'); else pararSom('trilha');
    });
    add('#cm-som-parar', function () { pararSom(); toast('Som da mesa parado.'); });
    caixa.querySelectorAll('[data-token-lib]').forEach(function (b) {
      b.addEventListener('click', function () {
        api('/api/fs/get', { path: 'vtt/' + campanhaId }).then(function (d) {
          var vtt = d && d.doc && d.doc.data; if (!vtt || !vtt.cenas) throw new Error('sem vtt');
          var cena = vtt.cenas.find(function (c) { return c.id === (cenaAtualId || vtt.currentPlayersCena || vtt.currentCena); }) || vtt.cenas[0];
          if (!cena) throw new Error('sem cena');
          cena.tokens = (cena.tokens || []).concat([{ id: 'tok-' + novoId(), name: val('#cm-token-nome') || 'Token', imgURL: b.getAttribute('data-token-lib'), styles: { x: 600, y: 700, w: 150, h: 150 } }]);
          return api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt });
        }).then(function () { toast('Token adicionado à cena.'); cacheTs = 0; atualizar(); })
          .catch(function () { erro('Não consegui adicionar o token.'); });
      });
    });
    caixa.querySelectorAll('[data-cena-lib]').forEach(function (b) {
      b.addEventListener('click', function () {
        var cenaId = b.getAttribute('data-cena-lib');
        api('/api/fs/get', { path: 'vtt/' + campanhaId }).then(function (d) {
          var vtt = d && d.doc && d.doc.data; if (!vtt) throw new Error('sem vtt');
          vtt.currentCena = cenaId; vtt.currentPlayersCena = cenaId;
          return api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt });
        }).then(function () {
          toast('Cena exibida pra mesa. Recarregando…');
          setTimeout(function () { location.reload(); }, 700);
        }).catch(function () { erro('Não consegui trocar de cena.'); });
      });
    });
    add('#cm-export-ficha', function () {
      var a = agentesCache.find(function (x) { return x.id === val('#cm-export-agente'); });
      if (!a) { erro('Nenhum agente pra exportar.'); return; }
      var w = window.open('', '_blank');
      if (!w) { erro('Popup bloqueado — libera pra exportar.'); return; }
      w.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha — ' + esc(a.name) + '</title>' +
        '<style>body{font-family:Georgia,serif;background:#0a0a10;color:#f3efff;padding:32px}h1{letter-spacing:.08em}b{letter-spacing:.14em}.barra{height:22px;border:1px solid rgba(255,255,255,.45);border-radius:4px;overflow:hidden;background:linear-gradient(180deg,#26262e,#141419);margin:4px 0 14px;box-shadow:inset 0 3px 8px rgba(0,0,0,.8)}.barra i{display:block;height:100%;box-shadow:inset 0 3px 5px rgba(255,255,255,.30),inset 0 -5px 8px rgba(0,0,0,.45)}table{border-collapse:collapse}td{border:1px solid #4c2a86;padding:8px 14px}@media print{body{background:#fff;color:#111}}</style></head><body>' +
        '<h1>' + esc(a.name || 'Agente') + '</h1><p>' + esc(a.className || '') + ' · NEX ' + esc(a.nex || '') + ' · ' + esc(a.backgroundName || '') + ' · Jogador: ' + esc(a.player || '') + '</p>' +
        [['VIDA', a.currentPv, a.maxPv, '#9e1420', '#c1272d'], ['SANIDADE', a.currentSan, a.maxSan, '#6d1b9e', '#8e24aa'], ['ESFORÇO', a.currentPe, a.maxPe, '#c07f02', '#e0a106']].map(function (b) {
          var pct = b[2] ? Math.round((b[1] || 0) / b[2] * 100) : 0;
          return '<b>' + b[0] + ' ' + (b[1] || 0) + '/' + (b[2] || 0) + '</b><div class="barra"><i style="width:' + pct + '%;background:linear-gradient(180deg,' + b[4] + ',' + b[3] + ' 55%,' + b[3] + ')"></i></div>';
        }).join('') +
        '<table><tr><td>Força ' + ((a.attributes || {}).str || 0) + '</td><td>Agilidade ' + ((a.attributes || {}).dex || 0) + '</td><td>Intelecto ' + ((a.attributes || {}).int || 0) + '</td><td>Vigor ' + ((a.attributes || {}).con || 0) + '</td><td>Presença ' + ((a.attributes || {}).pre || 0) + '</td></tr></table>' +
        '<p>Patente: ' + esc(a.patent || '') + '</p><script>setTimeout(function(){window.print()},400)<\/script></body></html>');
      w.document.close();
      toast('Ficha aberta — usa Imprimir → Salvar como PDF.');
    });
    add('#cm-export-campanha', function () {
      Promise.all([
        api('/api/fs/get', { path: 'campaigns/' + campanhaId }).catch(function () { return null; }),
        api('/api/fs/get', { path: 'vtt/' + campanhaId }).catch(function () { return null; })
      ]).then(function (rs) {
        var pacote = { exportadoEm: new Date().toISOString(), campanha: rs[0] && rs[0].doc && rs[0].doc.data,
          vtt: rs[1] && rs[1].doc && rs[1].doc.data, mesa: docCache, agentes: agentesCache };
        if (!pacote.campanha) { erro('Campanha não encontrada pra exportar.'); return; }
        var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'campanha-' + campanhaId + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        toast('Backup da campanha baixado (JSON).');
      }).catch(function () { erro('Não consegui exportar a campanha.'); });
    });
    add('#cm-resumo', function () {
      var linhas = ['Resumo da sessão — ' + new Date().toLocaleDateString('pt-BR')];
      (docCache.diario || []).slice(-6).forEach(function (d) { linhas.push('• ' + d.texto); });
      var feitas = (docCache.quests || []).filter(function (x) { return x.feita; });
      if (feitas.length) linhas.push('Missões concluídas: ' + feitas.map(function (x) { return x.titulo; }).join('; '));
      if ((docCache.pistas || []).length) linhas.push('Pistas: ' + docCache.pistas.map(function (x) { return x.titulo; }).join('; '));
      if (linhas.length < 2) { erro('Sem diário/missões/pistas ainda pra resumir.'); return; }
      var texto = linhas.join('\n');
      addItem('handouts', { id: novoId(), titulo: 'Resumo da sessão', texto: texto, visivel: true }, 60,
        'Resumo criado em Handouts / Jornal.');
      enviar('📓 Resumo da sessão gerado nos Handouts.', true);
    });
    add('#cm-notif-add', function () {
      var t = val('#cm-notif-titulo'); if (!t) { erro('Escreve o aviso.'); return; }
      addItem('notificacoes', { id: novoId(), titulo: t, texto: 'por ' + meuNome, autorUid: meuUid || '', ts: Date.now() }, 60, 'Aviso enviado pra mesa.');
    });
    add('#cm-segredo-add', function () { var t = val('#cm-segredo-texto'); if (!t) { erro('Escreve o segredo.'); return; } addItem('notasSecretas', { id: novoId(), texto: t }, 60, 'Segredo guardado.'); });
    var danoCura = function (sinal) {
      var idAgente = val('#cm-dano-agente');
      var valor = Math.round(Number(val('#cm-dano-valor')));
      if (!idAgente) { erro('Nenhum agente selecionado.'); return; }
      if (!isFinite(valor) || valor < 1) { erro('Valor de dano/cura precisa ser 1 ou mais.'); return; }
      api('/api/fs/get', { path: 'characters/' + idAgente }).then(function (d) {
        var a = d && d.doc && d.doc.data;
        if (!a) throw new Error('sem agente');
        var teto = a.maxPv > 0 ? a.maxPv : (a.currentPv || 0);
        var novo = Math.max(0, Math.min(teto, (a.currentPv || 0) + sinal * valor));
        return api('/api/fs/update', { path: 'characters/' + idAgente, data: { currentPv: novo } })
          .then(function () { return { a: a, novo: novo }; });
      }).then(function (r) {
        var flash = document.createElement('div');
        flash.className = 'cm-dano-flash' + (sinal > 0 ? ' cm-cura-flash' : '');
        document.body.appendChild(flash);
        setTimeout(function () { flash.remove(); }, 850);
        burstElemento(sinal < 0 ? '💥 −' + valor + ' PV' : '💚 +' + valor + ' PV', sinal < 0 ? '#e11d48' : '#34d399');
        toast(r.a.name + ': PV ' + r.novo + '/' + (r.a.maxPv || '?'));
        enviar((sinal < 0 ? '💥 ' : '💚 ') + r.a.name + (sinal < 0 ? ' sofreu ' : ' curou ') + valor + ' de PV (' + r.novo + '/' + (r.a.maxPv || '?') + ')', true);
        cacheTs = 0; atualizar();
      }).catch(function () { erro('Não consegui atualizar o PV.'); });
    };
    add('#cm-dano-aplicar', function () { danoCura(-1); });
    add('#cm-cura-aplicar', function () { danoCura(1); });
    add('#cm-ritual-cobrar', function () {
      var idAgente = val('#cm-ritual-agente');
      if (!idAgente) { erro('Nenhum agente selecionado.'); return; }
      var pe = Math.max(0, Math.round(Number(val('#cm-ritual-pe')) || 0));
      var san = Math.max(0, Math.round(Number(val('#cm-ritual-san')) || 0));
      var nomeRitual = val('#cm-ritual-nome') || 'um ritual';
      api('/api/fs/get', { path: 'characters/' + idAgente }).then(function (d) {
        var a = d && d.doc && d.doc.data;
        if (!a) throw new Error('sem agente');
        if ((a.currentPe || 0) < pe) { erro(a.name + ' só tem ' + (a.currentPe || 0) + ' PE — ritual custa ' + pe + '.'); return null; }
        if ((a.currentSan || 0) < san) { erro(a.name + ' só tem ' + (a.currentSan || 0) + ' SAN — ritual custa ' + san + '.'); return null; }
        var novoPe = (a.currentPe || 0) - pe, novoSan = (a.currentSan || 0) - san;
        return api('/api/fs/update', { path: 'characters/' + idAgente, data: { currentPe: novoPe, currentSan: novoSan } })
          .then(function () { return { a: a, novoPe: novoPe, novoSan: novoSan }; });
      }).then(function (r) {
        if (!r) return;
        burstElemento('🌀', (elInfo(meuElemento) || {}).cor || '#a347ff');
        toast(r.a.name + ' conjurou ' + nomeRitual + ' (PE ' + r.novoPe + ', SAN ' + r.novoSan + ').');
        enviar('🌀 ' + r.a.name + ' conjurou ' + nomeRitual + ' (−' + pe + ' PE, −' + san + ' SAN)', true);
        cacheTs = 0; atualizar();
      }).catch(function () { erro('Não consegui cobrar o ritual.'); });
    });
    caixa.querySelectorAll('[data-exposicao]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-exposicao');
        var delta = Number(b.getAttribute('data-exposicao-delta') || 5);
        mutarCampo('exposicao', function (atual) {
          var exp = Object.assign({}, atual || {});
          exp[id] = delta === 0 ? 0 : Math.max(0, Math.min(100, (exp[id] || 0) + delta));
          return exp;
        }, delta === 0 ? 'Exposição zerada.' : 'Exposição ' + (delta > 0 ? '+' : '') + delta + '%.');
      });
    });
    add('#cm-sanidade-efeito', function () {
      var efeitos = ['ouve o próprio nome sussurrado', 'vê vultos na periferia', 'tem certeza de que está sendo seguido', 'ri sem motivo por 1 minuto', 'esquece o rosto de um aliado', 'sente o Outro Lado respirando perto'];
      var efeito = efeitos[Math.floor(Math.random() * efeitos.length)];
      var resSan = q('#cm-sanidade-res');
      if (resSan) resSan.innerHTML = '<b>🧠 Efeito:</b> ' + esc(efeito);
      enviar('🧠 Efeito de sanidade: ' + efeito, true);
    });
    add('#cm-sessao-add', function () { var t = val('#cm-sessao-quando'); if (!t) { erro('Marca quando é a sessão.'); return; } addItem('sessoes', { id: novoId(), quando: t, presentes: [] }, 60, 'Sessão marcada.'); });
    caixa.querySelectorAll('[data-presenca]').forEach(function (b) {
      b.addEventListener('click', function () {
        mutarCampo('sessoes', function (atual) { return (atual || []).map(function (ss) {
          if (ss.id !== b.getAttribute('data-presenca')) return ss;
          var presentes = (ss.presentes || []).slice();
          var i = presentes.indexOf(meuNome);
          if (i >= 0) presentes.splice(i, 1); else presentes.push(meuNome);
          return Object.assign({}, ss, { presentes: presentes });
        }); }, 'Presença atualizada.');
      });
    });
    add('#cm-enquete-criar', function () {
      var pergunta = val('#cm-enquete-pergunta');
      var opcoes = val('#cm-enquete-opcoes').split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
      if (!pergunta || opcoes.length < 2) { erro('Pergunta + pelo menos 2 opções.'); return; }
      if (docCache.enquete && docCache.enquete.pergunta &&
          !window.confirm('Já tem enquete aberta. Criar outra zera os votos. Continuar?')) return;
      salvarCampo('enquete', { pergunta: pergunta, opcoes: opcoes, votos: {} }, 'Enquete aberta.');
      enviar('📊 Enquete aberta: ' + pergunta, true);
    });
    caixa.querySelectorAll('[data-voto]').forEach(function (b) {
      b.addEventListener('click', function () {
        var voto = Number(b.getAttribute('data-voto'));
        mutarCampo('enquete', function (atual) {
          var enquete = Object.assign({}, atual || {});
          enquete.votos = Object.assign({}, enquete.votos || {});
          enquete.votos[meuUid || meuNome] = voto;
          return enquete;
        }, 'Voto registrado.');
      });
    });
    var ecoGerador = function (texto) {
      var el = q('#cm-gerador-res');
      if (el) el.innerHTML = '<b>' + esc(texto) + '</b>';
    };
    add('#cm-npc-rapido', function () {
      var npc = gerarNpc();
      ecoGerador('🧑 ' + npc.nome + ' — ' + npc.papel + '; ' + npc.traco);
      enviar('🧑 NPC: ' + npc.nome + ' — ' + npc.papel + '; ' + npc.traco, true);
    });
    add('#cm-caso-gerar', function () {
      var r = function (a) { return a[Math.floor(Math.random() * a.length)]; };
      var caso = r(['Desaparecimentos', 'Mortes sem explicação', 'Sussurros nas paredes', 'Um culto em formação', 'Animais mortos em círculo']) +
        ' em ' + r(['um orfanato desativado', 'uma estação de metrô', 'um hospital antigo', 'uma fazenda isolada', 'um prédio condenado']) +
        '; pista inicial: ' + r(['uma foto que muda sozinha', 'um diário com páginas arrancadas', 'pegadas que somem no meio', 'um sino que toca sem vento']) + '.';
      ecoGerador('🗂 ' + caso);
      addItem('quests', { id: novoId(), titulo: 'Caso: ' + caso.split(' em ')[0], desc: caso, feita: false }, 60, 'Caso gerado no Quest Log.');
      enviar('🗂 Novo caso gerado no Quest Log.', true);
    });
    var TABELAS = {
      complicacao: ['A luz acaba', 'Alguém grita lá fora', 'Um aliado some por 1 minuto', 'O celular toca sem número', 'Algo bate na porta 3 vezes', 'O mapa muda sozinho'],
      loot: ['Munição', 'Kit de primeiros socorros', 'Chave antiga', 'Documento rasgado', 'Amuleto rachado', 'Lanterna com bateria'],
      clima: ['Chuva forte', 'Névoa densa', 'Vento cortante', 'Céu vermelho', 'Silêncio absoluto', 'Tempestade distante'],
      sussurro: ['“Ele já sabe seu nome…”', '“Não olhe pra trás.”', '“Faltam três dias.”', '“A porta era pra estar fechada.”', '“Você ouviu isso também?”', '“Corre.”']
    };
    caixa.querySelectorAll('[data-tabela]').forEach(function (b) {
      b.addEventListener('click', function () {
        var tabela = TABELAS[b.getAttribute('data-tabela')] || [];
        if (!tabela.length) { erro('Tabela desconhecida.'); return; }
        var sorteio = tabela[Math.floor(Math.random() * tabela.length)];
        ecoGerador('🎲 ' + sorteio);
        enviar('🎲 ' + sorteio, true);
      });
    });
    caixa.querySelectorAll('[data-tensao]').forEach(function (b) {
      b.addEventListener('click', function () { var n = Number(b.getAttribute('data-tensao')); salvarCampo('tensao', docCache.tensao === n ? 0 : n, 'Relógio de tensão: ' + (docCache.tensao === n ? 0 : n) + '/8.'); });
    });
    add('#cm-tensao-zerar', function () { salvarCampo('tensao', 0, 'Tensão zerada.'); });
    add('#cm-rel-add', function () {
      var de = val('#cm-rel-de'), tipo = val('#cm-rel-tipo'), para = val('#cm-rel-para');
      if (!de || !para) { erro('Preenche quem e com quem.'); return; } addItem('relacoes', { id: novoId(), de: de, tipo: tipo || 'conhece', para: para }, 60, 'Relação adicionada.');
    });
    add('#cm-espectador', function () {
      document.body.classList.add('cm-espectador');
      var sair = document.createElement('button');
      sair.id = 'cm-espectador-sair'; sair.type = 'button'; sair.textContent = '👁 Espectador — sair';
      sair.style.cssText = 'position:fixed;right:.7rem;top:.7rem;z-index:100000;background:rgba(10,8,18,.92);color:#fff;border:1px solid #a347ff;border-radius:999px;padding:.6rem 1rem;font-weight:800;cursor:pointer;min-height:44px';
      sair.addEventListener('click', function () {
        document.body.classList.remove('cm-espectador'); sair.remove();
        var p2 = document.getElementById('cris-mesa-painel'); if (p2) p2.style.display = 'block';
      });
      document.body.appendChild(sair);
      var painelEl = document.getElementById('cris-mesa-painel'); if (painelEl) painelEl.style.display = 'none';
    });
    var buscarPdf = function () {
      var termo = val('#cm-busca-pdf');
      if (termo.length < 3) { erro('Busca nos PDFs precisa de pelo menos 3 letras.'); return; }
      var caixaRes = q('#cm-busca-pdf-resultado');
      if (caixaRes) caixaRes.innerHTML = '<small style="color:#a992d6">Buscando nos PDFs… (primeira vez demora)</small>';
      fetch('/__cris/livros/busca?q=' + encodeURIComponent(termo), { credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (d) {
          var res = (d && d.resultados) || [];
          var alvo = q('#cm-busca-pdf-resultado');
          if (!alvo) return;
          alvo.innerHTML = res.length ? res.slice(0, 12).map(function (r) {
            return '<div class="cm-item"><div><b>' + esc(r.titulo) + '</b><span class="cm-tag">pág. ' + r.pagina + '</span><small>' + esc(r.trecho) + '</small></div>' +
              '<a class="cm-tag" style="padding:.45rem .7rem;text-decoration:none" target="_blank" rel="noopener" href="/__cris/livros/arquivo/' + esc(r.id) + '#page=' + r.pagina + '">Abrir</a></div>';
          }).join('') : '<div class="cm-item"><div>Nada encontrado nos PDFs disponíveis pra “' + esc(termo) + '”.</div></div>';
        }).catch(function () {
          var alvo = q('#cm-busca-pdf-resultado');
          if (alvo) alvo.innerHTML = '<div class="cm-item"><div>Busca indisponível agora (sessão ou servidor).</div></div>';
          erro('Busca nos PDFs indisponível agora.');
        });
    };
    add('#cm-busca-pdf-btn', buscarPdf);
    var campoBuscaPdf = q('#cm-busca-pdf');
    if (campoBuscaPdf) campoBuscaPdf.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') buscarPdf(); });
  }

  function linhaTempoHtml(doc) {
    var eventos = [];
    (doc.diario || []).forEach(function (d) { eventos.push({ ts: d.ts || 0, texto: '📓 ' + d.texto }); });
    (doc.quests || []).filter(function (q) { return q.feita; }).forEach(function (q) { eventos.push({ ts: 1, texto: '🏆 Missão concluída: ' + q.titulo }); });
    (doc.notificacoes || []).forEach(function (n) { eventos.push({ ts: n.ts || 0, texto: '🔔 ' + n.titulo }); });
    (doc.sessoes || []).forEach(function (ss) { eventos.push({ ts: 2, texto: '📅 Sessão: ' + ss.quando }); });
    if (!eventos.length) return '<div class="cm-item"><div>Sem eventos ainda.</div></div>';
    return eventos.sort(function (a, b) { return a.ts - b.ts; }).slice(-10).map(function (e) {
      return '<div class="cm-item"><div>' + esc(e.texto) + '</div></div>';
    }).join('');
  }
  var vozStream = null, vozPC = null, gravador = null, gravacaoChunks = [], minigameSeq = [], minigamePos = 0;
  var vozPapel = '', vozRemotoUid = '', vozIceVistos = {}, vozAnswerVista = 0;
  function vozEnviarIce(candidato) {
    api('/api/fs/update', { path: caminho(), data: {
      ['vozIce_' + (meuUid || meuNome)]: { __op: 'arrayUnion', values: [JSON.stringify(candidato)] }
    } }).catch(function () {});
  }
  /* sinalização WebRTC 1:1: quem entra segundo responde (answer), quem chamou aplica */
  function vozProcessarSinal(doc) {
    if (!vozPC || !doc) return;
    var offer = doc.vozOffer;
    if (vozPapel === 'chamando' && doc.vozAnswer && doc.vozAnswer.para === (meuUid || meuNome) &&
        doc.vozAnswer.ts !== vozAnswerVista && vozPC.signalingState === 'have-local-offer') {
      vozAnswerVista = doc.vozAnswer.ts;
      vozRemotoUid = doc.vozAnswer.uid || vozRemotoUid;
      try {
        vozPC.setRemoteDescription(new RTCSessionDescription(JSON.parse(doc.vozAnswer.sdp)))
          .then(function () { toast('Voz/câmera conectada com ' + (doc.vozAnswer.de || 'a mesa') + '.'); })
          .catch(function () { erro('Não consegui conectar a voz/câmera.'); });
      } catch (e) {}
    }
    if (vozRemotoUid) {
      var ices = doc['vozIce_' + vozRemotoUid] || [];
      if (typeof ices === 'string') ices = [ices];
      ices.forEach(function (bruto) {
        if (vozIceVistos[bruto]) return;
        vozIceVistos[bruto] = true;
        try {
          vozPC.addIceCandidate(new RTCIceCandidate(JSON.parse(bruto))).catch(function () {});
        } catch (e) {}
      });
    }
  }
  function vozStatus(msg) {
    var el = document.querySelector('#cm-voz-status');
    if (el) { el.textContent = msg; el.style.display = msg ? 'block' : 'none'; }
  }
  function vozErroMsg(e, aparelho) {
    var nome = e && e.name;
    if (!window.isSecureContext) return 'Voz/câmera precisa de HTTPS (ou localhost). Abra pelo endereço seguro da mesa.';
    if (nome === 'NotAllowedError' || nome === 'SecurityError')
      return 'Permissão de ' + aparelho + ' negada ou bloqueada neste site. Clique no cadeado/ícone ao lado do endereço, permita câmera e microfone, recarregue e tente de novo.';
    if (nome === 'NotFoundError' || nome === 'OverconstrainedError')
      return 'Nenhum(a) ' + aparelho + ' encontrado(a) neste aparelho.';
    if (nome === 'NotReadableError' || nome === 'AbortError')
      return 'Câmera/microfone em uso por outro app ou indisponível agora. Feche o outro app e tente de novo.';
    return 'Não consegui acessar ' + aparelho + (nome ? ' (' + nome + ')' : '') + '. Tente de novo.';
  }
  function ligarExtras3(painel, caixa, doc) {
    var q = function (sel) { return caixa.querySelector(sel); };
    var val = function (sel) { var el = q(sel); return el ? el.value.trim() : ''; };
    var add = function (sel, fn) { var el = q(sel); if (el) el.addEventListener('click', fn); };
    add('#cm-voz-entrar', function () {
      if (vozPC) { toast('Você já está na voz/câmera.'); return; }
      if (!window.isSecureContext) { vozStatus(vozErroMsg(null, 'câmera/microfone')); erro(vozErroMsg(null, 'câmera/microfone')); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { vozStatus('Este navegador não suporta voz/câmera.'); erro('Este navegador não suporta voz/câmera.'); return; }
      vozStatus('Pedindo permissão de câmera e microfone… aceite no aviso do navegador.');
      toast('Pedindo permissão de câmera e microfone…');
      var pegarMidia = navigator.mediaDevices.getUserMedia({ audio: true, video: true })
        .catch(function (e1) {
          if (e1 && (e1.name === 'NotFoundError' || e1.name === 'OverconstrainedError' || e1.name === 'NotReadableError')) {
            vozStatus('Sem câmera utilizável — tentando entrar só com microfone…');
            return navigator.mediaDevices.getUserMedia({ audio: true });
          }
          throw e1;
        });
      pegarMidia.then(function (stream) {
        vozStream = stream;
        vozStatus(stream.getVideoTracks().length ? 'Câmera e microfone liberados — conectando…' : 'Microfone liberado (sem câmera) — conectando…');
        var v = document.querySelector('#cm-voz-video');
        if (v) { v.srcObject = stream; v.muted = true; v.style.display = 'block'; }
        vozPC = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        stream.getTracks().forEach(function (t) { vozPC.addTrack(t, stream); });
        vozPC.ontrack = function (ev) {
          var v2 = document.querySelector('#cm-voz-video');
          if (v2 && ev.streams[0]) { v2.srcObject = ev.streams[0]; v2.muted = false; v2.style.display = 'block'; }
          toast('Voz/câmera da mesa conectada.');
        };
        vozPC.onicecandidate = function (ev) { if (ev.candidate) vozEnviarIce(ev.candidate); };
        return lerDoc().then(function (docFresco) {
          var offer = docFresco && docFresco.vozOffer;
          var offerValida = offer && offer.uid !== (meuUid || '') && offer.de !== meuNome &&
            Date.now() - (offer.ts || 0) < 10 * 60 * 1000;
          if (offerValida) {
            vozPapel = 'respondendo';
            vozRemotoUid = offer.uid || offer.de;
            return vozPC.setRemoteDescription(new RTCSessionDescription(JSON.parse(offer.sdp)))
              .then(function () { return vozPC.createAnswer(); })
              .then(function (answer) { return vozPC.setLocalDescription(answer); })
              .then(function () {
                return salvarCampo('vozAnswer', { de: meuNome, uid: meuUid || meuNome,
                  para: offer.uid || offer.de, sdp: JSON.stringify(vozPC.localDescription), ts: Date.now() });
              })
              .then(function () { vozStatus('Atendendo a voz/câmera de ' + offer.de + '…'); toast('Atendendo a voz/câmera de ' + offer.de + '…'); });
          }
          vozPapel = 'chamando';
          return vozPC.createOffer().then(function (o) { return vozPC.setLocalDescription(o); })
            .then(function () {
              return salvarCampo('vozOffer', { de: meuNome, uid: meuUid || meuNome,
                sdp: JSON.stringify(vozPC.localDescription), ts: Date.now() });
            })
            .then(function () { vozStatus('Na voz/câmera — esperando outra pessoa entrar pra conectar.'); toast('Na voz/câmera — esperando outra pessoa entrar pra conectar.'); });
        });
      }).then(function () { enviar('🎙 Entrou na voz/câmera da mesa.', true); })
        .catch(function (e) {
          if (vozStream) vozStream.getTracks().forEach(function (t) { t.stop(); });
          vozStream = null; vozPC = null; vozPapel = '';
          vozStatus(vozErroMsg(e, 'câmera/microfone'));
          erro(vozErroMsg(e, 'câmera/microfone'));
        });
    });
    add('#cm-voz-sair', function () {
      if (!vozPC && !vozStream) { toast('Você não está na voz/câmera.'); return; }
      if (vozStream) vozStream.getTracks().forEach(function (t) { t.stop(); });
      if (vozPC) vozPC.close();
      vozStream = null; vozPC = null; vozPapel = ''; vozRemotoUid = ''; vozIceVistos = {};
      var v = document.querySelector('#cm-voz-video');
      if (v) { v.srcObject = null; v.style.display = 'none'; }
      if (docCache.vozOffer && (docCache.vozOffer.uid === (meuUid || meuNome))) salvarCampo('vozOffer', null);
      vozStatus('');
      toast('Saiu da voz/câmera.');
    });
    add('#cm-voz-mudo', function () {
      if (!vozStream) { erro('Entra na voz primeiro.'); return; }
      vozStream.getAudioTracks().forEach(function (t) { t.enabled = !t.enabled; });
      toast(vozStream.getAudioTracks()[0] && vozStream.getAudioTracks()[0].enabled ? 'Microfone aberto.' : 'Microfone mudo.');
    });
    add('#cm-ra', function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { erro('Câmera indisponível neste aparelho.'); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
        var ov = document.createElement('div'); ov.id = 'cm-ra-ov';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#000';
        var cenaRa = cenasCache.find(function (c) { return c.id === cenaAtualId; }) || cenasCache[0] || {};
        ov.innerHTML = '<video autoplay playsinline style="width:100%;height:100%;object-fit:cover;opacity:.9"></video>' +
          (cenaRa.imgURL ? '<img src="' + esc(cenaRa.imgURL) + '" alt="" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotateX(38deg);width:min(88vw,640px);max-height:62dvh;object-fit:contain;opacity:.62;border:2px solid rgba(163,71,255,.85);border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.7);pointer-events:none">' : '') +
          '<div style="position:absolute;inset:12% 8%;border:2px dashed rgba(163,71,255,.8);border-radius:18px;pointer-events:none;display:flex;align-items:flex-end;justify-content:center;padding:1rem;color:#fff;font-weight:900;text-shadow:0 2px 10px #000">RA do mapa — aponte pra mesa</div>' +
          '<button type="button" style="position:absolute;right:.8rem;top:.8rem;background:rgba(10,8,18,.92);color:#fff;border:1px solid #a347ff;border-radius:999px;padding:.6rem 1rem;font-weight:800;cursor:pointer;min-height:44px">Sair da RA</button>';
        document.body.appendChild(ov);
        ov.querySelector('video').srcObject = stream;
        ov.querySelector('button').addEventListener('click', function () {
          stream.getTracks().forEach(function (t) { t.stop(); }); ov.remove();
        });
        if (navigator.xr) toast('WebXR detectado — RA por câmera ativa.');
      }).catch(function (e) { vozStatus(vozErroMsg(e, 'câmera')); erro(vozErroMsg(e, 'câmera')); });
    });
    add('#cm-gravar', function () {
      if (gravador && gravador.state === 'recording') { gravador.stop(); return; }
      if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') { erro('Gravação não suportada neste navegador.'); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        gravacaoChunks = [];
        gravador = new MediaRecorder(stream);
        gravador.ondataavailable = function (ev) { if (ev.data.size) gravacaoChunks.push(ev.data); };
        gravador.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          var blob = new Blob(gravacaoChunks, { type: 'audio/webm' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = 'sessao-' + Date.now() + '.webm';
          document.body.appendChild(a); a.click(); a.remove();
          var btnRec = document.querySelector('#cm-gravar');
          if (btnRec) btnRec.textContent = '● Gravar sessão';
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          toast('Gravação baixada.');
        };
        gravador.start();
        var btnRec2 = document.querySelector('#cm-gravar');
        if (btnRec2) btnRec2.textContent = '■ Parar e baixar gravação';
        toast('Gravando seu microfone… toque de novo pra parar e baixar.');
      }).catch(function (e) { vozStatus(vozErroMsg(e, 'microfone')); erro(vozErroMsg(e, 'microfone')); });
    });
    add('#cm-transcrever', function () {
      var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
      var caixaT = q('#cm-transcricao');
      if (!Rec) { caixaT.innerHTML = '<small style="color:#a992d6">Transcrição não suportada neste navegador (Chrome suporta).</small>'; return; }
      var rec = new Rec(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = true;
      caixaT.innerHTML = '<small style="color:#a992d6">Ouvindo… fale agora.</small>';
      rec.onresult = function (ev) {
        var texto = '';
        for (var i = 0; i < ev.results.length; i++) texto += ev.results[i][0].transcript;
        var alvoT = document.querySelector('#cm-transcricao');
        if (alvoT) alvoT.innerHTML = '<div class="cm-item"><div>' + esc(texto) + '</div></div>';
        if (ev.results[ev.results.length - 1].isFinal && texto.trim()) {
          addItem('diario', { id: novoId(), autor: meuNome, texto: '🎙 ' + texto.trim(), ts: Date.now() });
        }
      };
      rec.onerror = function () { caixaT.innerHTML = '<small>Transcrição interrompida.</small>'; };
      rec.start();
    });
    add('#cm-video-salvar', function () {
      var url = val('#cm-video-url');
      if (url && !/\.(mp4|webm)(\?|#|$)/i.test(url)) { erro('Mapa animado precisa ser URL direta de mp4 ou webm.'); return; }
      salvarCampo('mapaVideo', url, url ? 'Mapa animado aplicado pra mesa.' : 'Mapa animado removido.');
    });
    caixa.querySelectorAll('[data-tema]').forEach(function (b) {
      b.addEventListener('click', function () { salvarCampo('tema', b.getAttribute('data-tema'), 'Tema da campanha aplicado pra mesa toda.'); });
    });
    add('#cm-tv', function () {
      document.body.classList.add('cm-tv');
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
      var sair = document.createElement('button');
      sair.textContent = '📺 Modo TV — sair';
      sair.style.cssText = 'position:fixed;right:.8rem;top:.8rem;z-index:100000;background:rgba(10,8,18,.92);color:#fff;border:1px solid #a347ff;border-radius:999px;padding:.6rem 1rem;font-weight:800;cursor:pointer;min-height:44px';
      sair.addEventListener('click', function () {
        document.body.classList.remove('cm-tv'); sair.remove();
        if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
        var pTv = document.getElementById('cris-mesa-painel'); if (pTv) pTv.style.display = 'block';
      });
      document.addEventListener('fullscreenchange', function aoSairFs() {
        if (!document.fullscreenElement && document.body.classList.contains('cm-tv')) {
          document.body.classList.remove('cm-tv'); sair.remove();
          document.removeEventListener('fullscreenchange', aoSairFs);
        }
      });
      document.body.appendChild(sair);
      var painelEl = document.getElementById('cris-mesa-painel'); if (painelEl) painelEl.style.display = 'none';
    });
    add('#cm-foto', function () {
      document.body.classList.add('cm-espectador');
      var painelEl = document.getElementById('cris-mesa-painel'); if (painelEl) painelEl.style.display = 'none';
      toast('Modo foto: UI escondida — tire o print. Toque na tela pra voltar.');
      var voltar = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        document.body.classList.remove('cm-espectador');
        document.removeEventListener('click', voltar, true);
        var pFoto = document.getElementById('cris-mesa-painel'); if (pFoto) pFoto.style.display = 'block';
      };
      window.__crisFotoVoltar = voltar;
      setTimeout(function () { document.addEventListener('click', voltar, true); }, 600);
    });
    add('#cm-iluminacao', function () {
      var on = document.body.classList.toggle('cm-iluminacao');
      toast(on ? 'Iluminação e sombras ligadas.' : 'Iluminação desligada.');
    });
    add('#cm-trilha-combate', function () {
      var atual = !!(docCache.trilhaCombate && docCache.trilhaCombate.on);
      var url = val('#cm-trilha-combate-url') || (docCache.trilhaCombate || {}).url || '';
      if (!atual && !url) { erro('Cola a URL da trilha de combate primeiro.'); return; }
      salvarCampo('trilhaCombate', { on: !atual, url: url },
        !atual ? 'Trilha de combate ligada (toca com iniciativa aberta).' : 'Trilha de combate desligada.');
      if (atual) pararSom('combate');
    });
    add('#cm-cut-disparar', function () {
      if (!val('#cm-cut-img') && !val('#cm-cut-texto')) { erro('Cutscene precisa de imagem ou texto.'); return; }
      var cutTs = Date.now();
      marcarCutsceneVista(cutTs); /* quem disparou nao fica preso na propria cutscene */
      salvarCampo('cutscene', { img: val('#cm-cut-img'), texto: val('#cm-cut-texto'), som: val('#cm-cut-som'), ts: cutTs },
        'Cutscene disparada pra mesa.');
    });
    add('#cm-taro-tirar', function () {
      var cartas = [
        ['🩸', 'O Sangue', 'desejo e sacrifício'], ['💀', 'A Morte', 'um fim necessário'],
        ['⚡', 'A Energia', 'caos e mudança'], ['👁', 'O Conhecimento', 'a verdade cobra preço'],
        ['🌑', 'O Medo', 'o que observa de volta'], ['🗝', 'A Chave', 'uma porta se abre'],
        ['🕯', 'A Vela', 'luz frágil na névoa'], ['🪞', 'O Espelho', 'alguém não é quem parece'],
        ['⏳', 'A Ampulheta', 'o tempo está acabando'], ['🐺', 'A Fera', 'instinto sobre razão']
      ];
      var tiragem = cartas.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3)
        .map(function (c) { return { simbolo: c[0], nome: c[1], significado: c[2] }; });
      salvarCampo('taro', tiragem, 'Tarô tirado pra mesa.');
      enviar('🔮 Tarô: ' + tiragem.map(function (c) { return c.nome; }).join(' · '), true);
    });
    add('#cm-mural-add', function () { var t = val('#cm-mural-texto'); if (!t) { erro('Escreve o bilhete.'); return; } addItem('mural', { id: novoId(), autor: meuNome, texto: t }, 60, 'Bilhete no mural.'); });
    add('#cm-discord-salvar', function () {
      var url = val('#cm-discord-url');
      if (url && url.indexOf('discord.com/api/webhooks/') < 0 && url.indexOf('discordapp.com/api/webhooks/') < 0) {
        erro('Isso não parece URL de webhook do Discord.'); return;
      }
      salvarCampo('discordWebhook', url, url ? 'Webhook salvo.' : 'Webhook removido.');
    });
    add('#cm-discord-testar', function () {
      var url = val('#cm-discord-url') || docCache.discordWebhook;
      if (!url) { erro('Cole a URL do webhook primeiro.'); return; }
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '🔔 C.R.I.S.: aviso da mesa por ' + meuNome }) })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          toast('Aviso mandado pro Discord.');
        })
        .catch(function () { erro('Discord recusou o webhook.'); });
    });
    add('#cm-retrospectiva', function () {
      var stats = estatisticasRolagens(docCache);
      var texto = 'Retrospectiva da campanha\n' +
        'Missões concluídas: ' + (docCache.quests || []).filter(function (x) { return x.feita; }).length + '/' + (docCache.quests || []).length + '\n' +
        'Pistas coletadas: ' + (docCache.pistas || []).length + '\n' +
        'Registros no diário: ' + (docCache.diario || []).length + '\n' +
        stats.map(function (st) { return st.autor + ': ' + st.rolagens + ' rolagens, média ' + st.media + ', ' + st.criticos + ' crítico(s)'; }).join('\n');
      addItem('handouts', { id: novoId(), titulo: 'Retrospectiva da campanha', texto: texto, visivel: true }, 60, 'Retrospectiva em Handouts / Jornal.');
      enviar('📜 Retrospectiva gerada nos Handouts.', true);
    });
    var gerarCenaLocal = function (reviravolta) {
      var r = function (a) { return a[Math.floor(Math.random() * a.length)]; };
      var texto = reviravolta
        ? 'Reviravolta: ' + r(['o aliado era o culto', 'a vítima está viva e escondida', 'o ritual já começou', 'a pista principal era falsa', 'alguém da equipe foi marcado']) + '.'
        : 'Cena: ' + r(['um corredor que respira', 'uma sala de espera vazia às 3h', 'um porão inundado de água negra', 'um cemitério sob neblina', 'uma estação abandonada']) +
          ', ' + r(['cheiro de ferro e incenso', 'um sino tocando longe', 'pegadas molhadas no teto', 'fotografias viradas pra parede']) + '.';
      var elLocal = document.querySelector('#cm-mestre-local');
      if (elLocal) elLocal.textContent = texto;
      return texto;
    };
    add('#cm-ia-cena', function () { gerarCenaLocal(false); });
    add('#cm-ia-reviravolta', function () { gerarCenaLocal(true); });
    add('#cm-minigame-iniciar', function () {
      minigameSeq = [0, 1, 2].map(function () { return Math.floor(Math.random() * 3); });
      minigamePos = 0;
      var nomes = ['🩸 Sangue', '👁 Conhecimento', '⚡ Energia'];
      var elMini = document.querySelector('#cm-minigame');
      if (elMini) elMini.textContent = 'Sequência: ' + minigameSeq.map(function (i) { return nomes[i]; }).join(' → ') + ' — repita nos botões!';
      setTimeout(function () {
        var el = document.querySelector('#cm-minigame');
        if (el && minigameSeq.length) el.textContent = 'Agora repita a sequência de memória…';
      }, 3500);
    });
    caixa.querySelectorAll('[data-sigilo]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!minigameSeq.length) { erro('Inicia o minigame primeiro.'); return; }
        if (Number(b.getAttribute('data-sigilo')) === minigameSeq[minigamePos]) {
          minigamePos++;
          if (minigamePos >= minigameSeq.length) {
            minigameSeq = [];
            (document.querySelector('#cm-minigame') || {}).textContent = 'Cofre aberto! Uma pista foi revelada.';
            addItem('pistas', { id: novoId(), titulo: 'Segredo do cofre de sigilos', desc: 'Revelado no minigame por ' + meuNome, elemento: meuElemento || '', cena: cenaAtualId || '' }, 60, 'Pista revelada no cofre!');
          } else (document.querySelector('#cm-minigame') || {}).textContent = 'Certo… ' + minigamePos + '/' + minigameSeq.length;
        } else {
          minigameSeq = []; minigamePos = 0;
          (document.querySelector('#cm-minigame') || {}).textContent = 'Sigilo errado — o cofre se fecha. Tente de novo.';
        }
      });
    });
    var card = q('#cm-avatar3d-card');
    if (card) {
      var girar = function (ev) {
        var r = card.getBoundingClientRect();
        var x = ((ev.clientX - r.left) / r.width - 0.5) * 36;
        var y = ((ev.clientY - r.top) / r.height - 0.5) * -28;
        card.style.transform = 'rotateY(' + x + 'deg) rotateX(' + y + 'deg)';
      };
      card.style.touchAction = 'none';
      card.addEventListener('pointermove', girar);
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    }
  }

  function rankingHtml(doc) {
    var stats = estatisticasRolagens(doc);
    if (!stats.length) return '<div class="cm-item"><div>Ranking aparece com as rolagens.</div></div>';
    return stats.map(function (st, i) {
      return '<div class="cm-item"><div><b>' + (i + 1) + 'º ' + esc(st.autor) + '</b><small>' + st.rolagens + ' rolagens · média ' + st.media + ' · ' + st.criticos + ' crítico(s)</small></div></div>';
    }).join('');
  }
  function mapaRelacoesHtml(doc) {
    var rels = doc.relacoes || [];
    if (!rels.length) return '<div class="cm-item"><div>Adicione relações pra ver o mapa.</div></div>';
    var nomes = [];
    rels.forEach(function (r) { [r.de, r.para].forEach(function (n) { if (nomes.indexOf(n) < 0) nomes.push(n); }); });
    var pos = {};
    nomes.forEach(function (n, i) {
      var ang = i / nomes.length * Math.PI * 2;
      pos[n] = { x: 50 + Math.cos(ang) * 36, y: 50 + Math.sin(ang) * 36 };
    });
    return '<div style="position:relative;min-height:190px;background:radial-gradient(80% 80% at 50% 20%,rgba(124,58,237,.18),rgba(10,10,16,.6));border:1px solid #3b2a5e;border-radius:14px;overflow:hidden">' +
      '<svg style="position:absolute;inset:0;width:100%;height:100%" preserveAspectRatio="none" viewBox="0 0 100 100">' +
      rels.map(function (r) { return '<line x1="' + pos[r.de].x + '" y1="' + pos[r.de].y + '" x2="' + pos[r.para].x + '" y2="' + pos[r.para].y + '" stroke="#a347ff" stroke-width="0.6"/>'; }).join('') + '</svg>' +
      nomes.map(function (n) {
        return '<div style="position:absolute;left:' + pos[n].x + '%;top:' + pos[n].y + '%;transform:translate(-50%,-50%);background:#17102a;border:1px solid #a347ff;border-radius:999px;padding:.3rem .6rem;font-size:.74rem;font-weight:900;color:#fff;white-space:nowrap">' + esc(n) + '</div>';
      }).join('') + '</div>';
  }
  var editorGrade = true, editorFerramenta = 'chao', editorCelulas = {}, editorSalaInicio = null;
  function desenharEditor(caixa) {
    var canvas = caixa.querySelector('#cm-editor'); if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var cols = 24, rows = 16, cw = canvas.width / cols, ch = canvas.height / rows;
    ctx.fillStyle = '#111118'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    var cores = { chao: '#2a2438', parede: '#e5e7eb', porta: '#b45309', janela: '#38bdf8', prop: '#7c3aed', luz: '#fde68a' };
    Object.keys(editorCelulas).forEach(function (k) {
      var partes = k.split(','), x = Number(partes[0]), y = Number(partes[1]);
      ctx.fillStyle = cores[editorCelulas[k]] || '#333';
      ctx.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
      if (editorCelulas[k] === 'luz') {
        var grad = ctx.createRadialGradient((x + .5) * cw, (y + .5) * ch, 2, (x + .5) * cw, (y + .5) * ch, cw * 3.2);
        grad.addColorStop(0, 'rgba(253,230,138,.55)'); grad.addColorStop(1, 'rgba(253,230,138,0)');
        ctx.fillStyle = grad; ctx.fillRect((x - 3) * cw, (y - 3) * ch, cw * 7, ch * 7);
      }
    });
    if (editorGrade) {
      ctx.strokeStyle = 'rgba(163,71,255,.22)'; ctx.lineWidth = 1;
      for (var i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, canvas.height); ctx.stroke(); }
      for (var j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(canvas.width, j * ch); ctx.stroke(); }
    }
  }
  function ligarExtras4(painel, caixa, doc) {
    var q = function (sel) { return caixa.querySelector(sel); };
    var val = function (sel) { var el = q(sel); return el ? el.value.trim() : ''; };
    var add = function (sel, fn) { var el = q(sel); if (el) el.addEventListener('click', fn); };
    var aplicarFonte = function () {
      document.documentElement.style.fontSize = fonteUi + '%';
      try { localStorage.setItem('cris-fonte-ui', String(fonteUi)); } catch (e) {}
      toast('Fonte em ' + fonteUi + '%.');
    };
    add('#cm-fonte-mais', function () { fonteUi = Math.min(140, fonteUi + 10); aplicarFonte(); });
    add('#cm-fonte-menos', function () { fonteUi = Math.max(80, fonteUi - 10); aplicarFonte(); });
    add('#cm-contraste', function () {
      var on = document.body.classList.toggle('cm-alto-contraste');
      try { localStorage.setItem('cris-contraste', on ? '1' : '0'); } catch (e) {}
      toast('Alto contraste ' + (on ? 'ligado' : 'desligado') + '.');
    });
    add('#cm-sem-movimento', function () {
      var on = document.body.classList.toggle('cm-sem-movimento');
      try { localStorage.setItem('cris-sem-movimento', on ? '1' : '0'); } catch (e) {}
      toast('Movimento reduzido ' + (on ? 'ligado' : 'desligado') + '.');
    });
    caixa.querySelectorAll('[data-tema-elemento]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-tema-elemento');
        meuElemento = k;
        document.documentElement.style.setProperty('--cris-elemento', ELEMENTOS_CHAT[k].cor);
        document.body.dataset.elemento = k;
        try { localStorage.setItem('cris-elemento-' + (meuUid || 'eu'), k); } catch (e) {}
        if (meuUid) api('/api/fs/update', { path: 'users/' + meuUid, data: { elemento: k } }).catch(function () {});
        toast('Tema ' + ELEMENTOS_CHAT[k].nome + ' aplicado e salvo.');
      });
    });
    caixa.querySelectorAll('[data-ui-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        var lang = b.getAttribute('data-ui-lang');
        try { localStorage.setItem('cris-ui-lang', lang); } catch (e) {}
        aplicarIdiomaShell(lang);
        toast(lang === 'pt' ? 'Idioma: Português.' : lang === 'en' ? 'Language: English (menu shell).' : 'Idioma: Español (menú).');
      });
    });
    /* editor de mapas */
    desenharEditor(caixa);
    caixa.querySelectorAll('[data-editor-ferramenta]').forEach(function (b) {
      b.addEventListener('click', function () { editorFerramenta = b.getAttribute('data-editor-ferramenta'); toast('Ferramenta: ' + b.textContent); });
    });
    var canvas = q('#cm-editor');
    if (canvas) {
      var pintando = false;
      var celula = function (ev) {
        var r = canvas.getBoundingClientRect();
        return { x: Math.floor((ev.clientX - r.left) / r.width * 24), y: Math.floor((ev.clientY - r.top) / r.height * 16) };
      };
      var pintar = function (ev) {
        var c = celula(ev);
        if (c.x < 0 || c.y < 0 || c.x >= 24 || c.y >= 16) return;
        if (editorFerramenta === 'sala') {
          if (!editorSalaInicio) { editorSalaInicio = c; toast('Sala: toque no canto oposto.'); return; }
          var x1 = Math.min(editorSalaInicio.x, c.x), x2 = Math.max(editorSalaInicio.x, c.x);
          var y1 = Math.min(editorSalaInicio.y, c.y), y2 = Math.max(editorSalaInicio.y, c.y);
          for (var x = x1; x <= x2; x++) for (var y = y1; y <= y2; y++) {
            editorCelulas[x + ',' + y] = (x === x1 || x === x2 || y === y1 || y === y2) ? 'parede' : 'chao';
          }
          editorSalaInicio = null;
        } else if (editorFerramenta === 'apagar') delete editorCelulas[c.x + ',' + c.y];
        else editorCelulas[c.x + ',' + c.y] = editorFerramenta;
        desenharEditor(caixa);
      };
      canvas.addEventListener('pointerdown', function (ev) { pintando = true; canvas.setPointerCapture(ev.pointerId); pintar(ev); });
      var ultimaCelula = null;
      canvas.addEventListener('pointerdown', function (ev) { ultimaCelula = celula(ev); });
      canvas.addEventListener('pointermove', function (ev) {
        if (!pintando || editorFerramenta === 'sala') return;
        var atual = celula(ev);
        if (ultimaCelula) {
          var passos = Math.max(Math.abs(atual.x - ultimaCelula.x), Math.abs(atual.y - ultimaCelula.y), 1);
          for (var pi = 1; pi <= passos; pi++) {
            var px = Math.round(ultimaCelula.x + (atual.x - ultimaCelula.x) * pi / passos);
            var py = Math.round(ultimaCelula.y + (atual.y - ultimaCelula.y) * pi / passos);
            if (px < 0 || py < 0 || px >= 24 || py >= 16) continue;
            if (editorFerramenta === 'apagar') delete editorCelulas[px + ',' + py];
            else editorCelulas[px + ',' + py] = editorFerramenta;
          }
          desenharEditor(caixa);
        } else pintar(ev);
        ultimaCelula = atual;
      });
      canvas.addEventListener('pointerup', function () { pintando = false; });
    }
    add('#cm-editor-grade', function () { editorGrade = !editorGrade; desenharEditor(caixa); toast('Grade do editor ' + (editorGrade ? 'ligada.' : 'desligada.')); });
    add('#cm-editor-procedural', function () {
      if (Object.keys(editorCelulas).length && !confirm('Gerar mapa procedural apaga o desenho atual do editor. Continuar?')) return;
      editorCelulas = {};
      for (var s = 0; s < 4; s++) {
        var x1 = 1 + Math.floor(Math.random() * 14), y1 = 1 + Math.floor(Math.random() * 9);
        var w = 4 + Math.floor(Math.random() * 6), h = 3 + Math.floor(Math.random() * 4);
        for (var x = x1; x < Math.min(23, x1 + w); x++) for (var y = y1; y < Math.min(15, y1 + h); y++) {
          editorCelulas[x + ',' + y] = (x === x1 || y === y1 || x === x1 + w - 1 || y === y1 + h - 1) ? 'parede' : 'chao';
        }
        editorCelulas[(x1 + Math.floor(w / 2)) + ',' + (y1 + h - 1)] = 'porta';
        editorCelulas[(x1 + 1) + ',' + (y1 + 1)] = 'luz';
        editorCelulas[(x1 + w - 2) + ',' + (y1 + 1)] = 'prop';
      }
      desenharEditor(caixa);
      toast('Mapa procedural gerado.');
    });
    add('#cm-editor-exportar', function () {
      var c = q('#cm-editor'); if (!c) return;
      var a = document.createElement('a');
      a.href = c.toDataURL('image/png'); a.download = 'mapa-cris.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Mapa do editor baixado como PNG.');
    });
    add('#cm-editor-cena', function () {
      var c = q('#cm-editor'); if (!c) return;
      if (!Object.keys(editorCelulas).length && !confirm('O editor está vazio. Criar cena mesmo assim?')) return;
      var img = c.toDataURL('image/png');
      api('/api/fs/get', { path: 'vtt/' + campanhaId }).then(function (d) {
        var vtt = d && d.doc && d.doc.data; if (!vtt) throw new Error('sem vtt');
        vtt.cenas = (vtt.cenas || []).concat([{ id: 'cena-' + novoId(), name: 'Mapa do editor', imgURL: img, tokens: [] }]);
        vtt.currentCena = vtt.cenas[vtt.cenas.length - 1].id;
        vtt.currentPlayersCena = vtt.currentCena;
        return api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt });
      }).then(function () { toast('Cena criada a partir do editor. Recarregando…'); setTimeout(function () { location.reload(); }, 800); })
        .catch(function () { erro('Não consegui criar a cena.'); });
    });
    /* compêndio/homebrew/favoritos */
    var pintarFavoritos = function () {
      var caixaFav = q('#cm-favoritos'); if (!caixaFav) return;
      var favs = [], marcas = [];
      try { favs = JSON.parse(localStorage.getItem('cris-favoritos') || '[]'); } catch (e) {}
      try { marcas = JSON.parse(localStorage.getItem('cris-marcacoes') || '[]'); } catch (e) {}
      caixaFav.innerHTML = (favs.length ? favs.map(function (f) { return '<div class="cm-item"><div>★ ' + esc(f) + '</div></div>'; }).join('') : '') +
        (marcas.length ? marcas.map(function (mm) { return '<div class="cm-item"><div>🔖 ' + esc(mm) + '</div></div>'; }).join('') : '') ||
        '<div class="cm-item"><div>Sem favoritos/marcações ainda.</div></div>';
    };
    pintarFavoritos();
    var buscarCompendio = function () {
      var termo = val('#cm-compendio-q'), res = q('#cm-compendio-res');
      if (!termo) { erro('Escreve o que buscar no compêndio.'); return; }
      if (res) res.innerHTML = '<small style="color:#a992d6">Buscando…</small>';
      fetch('/api/search?q=' + encodeURIComponent(termo), { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) {
          var lista = (d && (d.results || d.resultados)) || [];
          var alvo = document.querySelector('#cm-compendio-res');
          if (!alvo) return;
          alvo.innerHTML = lista.length ? lista.slice(0, 12).map(function (r) {
            var nome = r.nome || r.name || r.title || r.id || 'Item';
            var meta = [r.tipo || r.type || r.collection || '', r.meta || ''].filter(Boolean).join(' · ');
            return '<div class="cm-item"><div><b>' + esc(nome) + '</b><small>' + esc(meta) + '</small></div>' +
              (r.rota ? '<a class="cm-tag" style="padding:.45rem .7rem;text-decoration:none" href="' + esc(r.rota) + '">Abrir</a>' : '') +
              '<button type="button" data-favorito="' + esc(nome) + '" aria-label="Favoritar">★</button></div>';
          }).join('') : '<div class="cm-item"><div>Nada no compêndio pra “' + esc(termo) + '”.</div></div>';
        }).catch(function () {
          var alvo = document.querySelector('#cm-compendio-res');
          if (alvo) alvo.innerHTML = '<div class="cm-item"><div>Busca indisponível agora.</div></div>';
          erro('Compêndio indisponível agora.');
        });
    };
    add('#cm-compendio-btn', buscarCompendio);
    var campoComp = q('#cm-compendio-q');
    if (campoComp) campoComp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') buscarCompendio(); });
    add('#cm-hb-criar', function () {
      var nome = val('#cm-hb-nome'); if (!nome) { erro('Dá um nome pro homebrew.'); return; }
      var tipo = val('#cm-hb-tipo') || 'homebrewItems';
      var id = 'hb-' + novoId();
      var desc = val('#cm-hb-desc');
      api('/api/fs/set', { path: tipo + '/' + id, data: {
        name: nome, title: nome, description: desc, descricao: desc,
        uid: meuUid || '', ownerId: meuUid || '', shared: false,
        createdAt: Date.now(), tipo: tipo
      } })
        .then(function () { toast('Homebrew criado: ' + nome); enviar('✨ Homebrew novo: ' + nome, true); })
        .catch(function () { erro('Não consegui criar o homebrew.'); });
    });
    add('#cm-marcacao-add', function () {
      var t = val('#cm-marcacao'); if (!t) { erro('Escreve a marcação.'); return; }
      var marcas = [];
      try { marcas = JSON.parse(localStorage.getItem('cris-marcacoes') || '[]'); } catch (e) {}
      marcas.push(t);
      try { localStorage.setItem('cris-marcacoes', JSON.stringify(marcas.slice(-30))); } catch (e) { erro('Não consegui salvar a marcação neste aparelho.'); return; }
      pintarFavoritos(); toast('Marcação salva.');
    });
    /* regras */
    add('#cm-prob-btn', function () {
      var notacao = val('#cm-prob-notacao') || '1d20';
      var dtBruto = val('#cm-prob-dt');
      var dt = dtBruto === '' ? 15 : Number(dtBruto);
      if (!isFinite(dt)) { erro('DT inválida.'); return; }
      var amostra = rolarNotacao(notacao);
      if (!amostra) { erro('Notação inválida.'); return; }
      var sucessos = 0, total = 4000;
      for (var i = 0; i < total; i++) if (rolarNotacao(notacao).total >= dt) sucessos++;
      q('#cm-prob-res').innerHTML = '<div class="cm-item"><div><b>' + Math.round(sucessos / total * 100) + '%</b> de chance de ' + esc(notacao) + ' ≥ DT ' + dt + '</div></div>';
    });
    add('#cm-dano-calc', function () {
      var notacao = val('#cm-dano-notacao') || '1d6';
      var m = notacao.toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
      if (!m) { erro('Notação inválida (ex.: 2d6+3).'); return; }
      var n = Number(m[1] || 1), lados = Number(m[2]), mod = Number(m[3] || 0);
      if (n < 1 || n > 100 || lados < 2 || lados > 1000) { erro('Dado inválido: usa 1–100 dados de 2–1000 lados.'); return; }
      var media = n * (lados + 1) / 2 + mod;
      q('#cm-dano-res').innerHTML = '<div class="cm-item"><div>Dano médio de ' + esc(notacao) + ': <b>' + media.toFixed(1) + '</b> (mín ' + (n + mod) + ', máx ' + (n * lados + mod) + ')</div></div>';
    });
    add('#cm-build-btn', function () {
      var classe = val('#cm-build-classe') || 'Combatente';
      var nex = Math.max(5, Math.min(99, Number(val('#cm-build-nex')) || 25));
      var niveis = Math.floor(nex / 5);
      var base = { Combatente: [20, 12, 4, 4, 2, 2], Especialista: [16, 14, 6, 3, 3, 3], Ocultista: [14, 16, 8, 2, 2, 4] }[classe];
      q('#cm-build-res').innerHTML = '<div class="cm-item"><div><b>' + classe + ' NEX ' + nex + '%</b><small>PV ' + (base[0] + niveis * base[3]) +
        ' · SAN ' + (base[1] + niveis * base[4]) + ' · PE ' + (base[2] + niveis * base[5]) + ' (estimativa de build)</small></div></div>';
    });
    /* campanha pública/artes/comparador */
    add('#cm-publica-toggle', function () {
      if (!ehMestre()) { erro('Só o mestre liga/desliga a página pública.'); return; }
      if (!docCache.publica && !confirm('Ligar a página pública expõe nome e resumo da campanha pra quem tiver o link. Continuar?')) return;
      salvarCampo('publica', !docCache.publica, !docCache.publica ? 'Página pública ligada.' : 'Página pública desligada.');
    });
    add('#cm-publica-copiar', function () {
      if (!docCache.publica) { erro('Página pública está desligada — o link daria 404. Liga primeiro.'); return; }
      var link = location.origin + '/campanha-publica/' + campanhaId;
      if (navigator.clipboard) navigator.clipboard.writeText(link)
        .then(function () { toast('Link público copiado.'); })
        .catch(function () { toast(link); });
      else toast(link);
    });
    add('#cm-arte-add', function () {
      var url = val('#cm-arte-url');
      if (!url) { erro('Cola a URL da arte.'); return; }
      if (!/^https?:\/\//i.test(url)) { erro('URL da arte precisa começar com http(s)://'); return; }
      addItem('artes', { id: novoId(), url: url, titulo: val('#cm-arte-titulo') || 'Arte da campanha', autor: meuNome }, 60, 'Arte no mural.');
    });
    add('#cm-comp-btn', function () {
      var a = agentesCache.find(function (x) { return x.id === val('#cm-comp-a'); });
      var b = agentesCache.find(function (x) { return x.id === val('#cm-comp-b'); });
      if (!a || !b) { erro('Precisa de dois agentes.'); return; }
      var linha = function (rotulo, va, vb) {
        return '<div class="cm-item"><div>' + rotulo + '</div><b>' + va + '</b><span>×</span><b>' + vb + '</b></div>';
      };
      q('#cm-comp-res').innerHTML = '<div class="cm-item"><div><b>' + esc(a.name) + '</b></div><span>×</span><div><b>' + esc(b.name) + '</b></div></div>' +
        linha('PV', (a.currentPv || 0) + '/' + (a.maxPv || 0), (b.currentPv || 0) + '/' + (b.maxPv || 0)) +
        linha('SAN', (a.currentSan || 0) + '/' + (a.maxSan || 0), (b.currentSan || 0) + '/' + (b.maxSan || 0)) +
        linha('PE', (a.currentPe || 0) + '/' + (a.maxPe || 0), (b.currentPe || 0) + '/' + (b.maxPe || 0)) +
        linha('NEX', a.nex || '?', b.nex || '?');
    });
    caixa.querySelectorAll('[data-loja-ordem]').forEach(function (b) {
      b.addEventListener('click', function () {
        var item = b.getAttribute('data-loja-ordem');
        var minima = b.getAttribute('data-patente-min') || 'Recruta';
        var ordem = ['Recruta', 'Operador', 'Agente Especial', 'Oficial de Operações', 'Agente de Elite'];
        var meuAgente = agentesCache.find(function (a) { return a.ownerId === meuUid || a.uid === meuUid; }) || agentesCache[0];
        if (!meuAgente) { erro('Sem agente na campanha pra pegar item.'); return; }
        var minhaPatente = meuAgente.patent || meuAgente.patente || 'Recruta';
        if (ordem.indexOf(minhaPatente) < ordem.indexOf(minima)) {
          erro('Patente insuficiente: ' + item + ' pede ' + minima + ' (você é ' + minhaPatente + ').');
          return;
        }
        if (!confirm('Pegar “' + item + '” na Loja da Ordem?')) return;
        addItem('inventario', { id: novoId(), nome: item, dono: meuNome, peso: 1, origem: 'Loja da Ordem' }, 120, 'Item da Ordem no inventário.')
          .then(function () { enviar('🏅 ' + meuNome + ' pegou na Loja da Ordem: ' + item, true); });
      });
    });
    add('#cm-carta-evento', function () {
      var cartas = ['🃏 Evento: um aliado chega com uma pista', '🃏 Evento: o ritual acelera', '🃏 Evento: alguém perde um item importante', '🃏 Evento: a névoa fecha as saídas', '🃏 Evento: um NPC revela um segredo'];
      var carta = cartas[Math.floor(Math.random() * cartas.length)];
      enviar(carta, true); toast(carta);
    });
    add('#cm-export-foundry', function () {
      var cena = cenasCache.find(function (c) { return c.id === cenaAtualId; }) || cenasCache[0];
      if (!cena) { erro('Sem cena pra exportar pro Foundry.'); return; }
      var pacote = { name: cena.name || 'Cena C.R.I.S.', img: cena.imgURL || '', grid: { size: 150, distance: 1.5, units: 'm' },
        tokens: (cena.tokens || []).map(function (t) {
          return { name: t.name || 'Token', x: (t.styles || {}).x || 0, y: (t.styles || {}).y || 0,
            width: ((t.styles || {}).w || 150) / 150, height: ((t.styles || {}).h || 150) / 150,
            texture: { src: t.imgURL || '' } };
        }),
        walls: Object.keys(editorCelulas).filter(function (k) { return editorCelulas[k] === 'parede'; }).map(function (k) {
          var p = k.split(','); return { c: [Number(p[0]) * 150, Number(p[1]) * 150, (Number(p[0]) + 1) * 150, Number(p[1]) * 150] };
        }) };
      var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'cena-foundry.json';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Cena exportada em JSON pro Foundry.');
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
    add('#cm-nomes-gerar', function () {
      var npc = gerarNpc();
      var locais = ['Orfanato Santa Bruma', 'Estação Séptima', 'Hospital das Cinzas', 'Fazenda Três Cruzes', 'Prédio Mirante'];
      q('#cm-nomes-res').textContent = npc.nome + ' · ' + locais[Math.floor(Math.random() * locais.length)];
    });
    add('#cm-trilha-cena', function () {
      var pistasCena = (docCache.pistas || []).filter(function (pl) { return !pl.cena || pl.cena === cenaAtualId; });
      q('#cm-nomes-res').textContent = pistasCena.length
        ? 'Pistas desta cena: ' + pistasCena.map(function (pl) { return pl.titulo; }).join('; ')
        : 'Nenhuma pista nesta cena ainda.';
    });
    add('#cm-comentario-add', function () {
      var t = val('#cm-comentario');
      if (!t) { erro('Escreve o comentário.'); return; }
      addItem('diarioComentarios', { id: novoId(), autor: meuNome, texto: t }, 120, 'Comentário no diário.');
    });
    add('#cm-token-gerar', function () {
      var nome = val('#cm-token-gerado-nome') || meuNome;
      if (!nome.trim()) { erro('Dá um nome pro token.'); return; }
      var canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
      var ctx = canvas.getContext('2d');
      var cor = (elInfo(meuElemento) || {}).cor || '#a347ff';
      ctx.fillStyle = '#0a0812'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, 7); ctx.fill();
      ctx.strokeStyle = cor; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(128, 128, 116, 0, 7); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 92px Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nome.trim().split(/\s+/).map(function (x) { return x[0]; }).join('').slice(0, 2).toUpperCase(), 128, 134);
      var url = canvas.toDataURL('image/png');
      q('#cm-token-gerado').innerHTML = '<img src="' + url + '" alt="Token gerado" style="width:110px;height:110px;border-radius:50%">' +
        '<div><a href="' + url + '" download="token-' + esc(nome) + '.png" style="color:#c4b5fd;font-weight:800">Baixar token PNG</a></div>';
      toast('Token gerado — baixa o PNG e usa na biblioteca de tokens.');
    });
  }

  function ligarExtras(painel, caixa, doc) {
    var q = function (sel) { return caixa.querySelector(sel); };
    var val = function (sel) { var el = q(sel); return el ? el.value.trim() : ''; };
    caixa.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var bruto = b.getAttribute('data-del');
        var corte = bruto.indexOf(':');
        var campo = bruto.slice(0, corte), id = bruto.slice(corte + 1);
        if (!window.confirm('Excluir este item da mesa?')) return;
        if (campo === '__cal') {
          mutarCampo('calendario', function (atual) {
            var cal = Object.assign({}, atual || {});
            cal.eventos = (cal.eventos || []).filter(function (e) { return e.id !== id; });
            return cal;
          }, 'Evento removido.');
        } else delItem(campo, id);
      });
    });
    caixa.querySelectorAll('[data-quest-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        mutarCampo('quests', function (atual) {
          return (atual || []).map(function (x) {
            return x.id === b.getAttribute('data-quest-toggle') ? Object.assign({}, x, { feita: !x.feita }) : x;
          });
        }, 'Missão atualizada.');
      });
    });
    var add = function (sel, fn) { var el = q(sel); if (el) el.addEventListener('click', fn); };
    add('#cm-quest-add', function () { var t = val('#cm-quest-titulo'); if (!t) { erro('Escreve o título da missão.'); return; } addItem('quests', { id: novoId(), titulo: t, desc: val('#cm-quest-desc'), feita: false }, 60, 'Missão adicionada.'); });
    add('#cm-diario-add', function () { var t = val('#cm-diario-texto'); if (!t) { erro('Escreve o registro do diário.'); return; } addItem('diario', { id: novoId(), autor: meuNome, texto: t, ts: Date.now() }, 60, 'Registrado no diário.'); });
    add('#cm-pista-add', function () { var t = val('#cm-pista-titulo'); if (!t) { erro('Escreve a pista.'); return; } addItem('pistas', { id: novoId(), titulo: t, desc: val('#cm-pista-desc'), elemento: meuElemento || '', cena: cenaAtualId || '' }, 60, 'Pista coletada.'); });
    add('#cm-cal-salvar', function () {
      mutarCampo('calendario', function (atual) {
        return Object.assign({}, atual || {}, { data: val('#cm-cal-data'), hora: val('#cm-cal-hora') });
      }, 'Calendário atualizado.');
    });
    add('#cm-cal-avancar', function () {
      mutarCampo('calendario', function (atual) {
        var cal = Object.assign({}, atual || {});
        var digitada = val('#cm-cal-hora');
        var m = String(digitada || cal.hora || '0:00').match(/(\d+):(\d+)/);
        var h = m ? (Number(m[1]) + 1) % 24 : 1, min = m ? m[2] : '00';
        cal.hora = String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0');
        if (h === 0) toast('Virou meia-noite — confere a data.');
        return cal;
      }, 'Hora avançada.');
    });
    add('#cm-cal-evento-add', function () {
      var t = val('#cm-cal-evento'); if (!t) { erro('Escreve o evento.'); return; }
      mutarCampo('calendario', function (atual) {
        var cal = Object.assign({}, atual || {});
        cal.eventos = (cal.eventos || []).concat([{ id: novoId(), titulo: t,
          quando: (val('#cm-cal-data') || cal.data || '') + ' ' + (val('#cm-cal-hora') || cal.hora || '') }]).slice(-40);
        return cal;
      }, 'Evento no calendário.');
    });
    add('#cm-mundi-salvar', function () {
      var url = val('#cm-mundi-url');
      if (!url && !window.confirm('URL vazia apaga a imagem do mapa-múndi. Continuar?')) return;
      mutarCampo('mundi', function (atual) {
        return Object.assign({}, atual || { pins: [] }, { img: url });
      }, url ? 'Mapa-múndi atualizado.' : 'Mapa-múndi limpo.');
    });
    var mundiEl = q('#cm-mundi');
    if (mundiEl) mundiEl.addEventListener('click', function (ev) {
      var pinBtn = ev.target.closest('[data-pin]');
      if (pinBtn) {
        if (!window.confirm('Remover este pin?')) return;
        mutarCampo('mundi', function (atual) {
          var mundi = Object.assign({}, atual || { pins: [] });
          mundi.pins = (mundi.pins || []).filter(function (x) { return x.id !== pinBtn.getAttribute('data-pin'); });
          return mundi;
        }, 'Pin removido.');
        return;
      }
      var r = mundiEl.getBoundingClientRect();
      var nome = val('#cm-mundi-pin') || 'Local';
      var px = Math.round((ev.clientX - r.left) / r.width * 100);
      var py = Math.round((ev.clientY - r.top) / r.height * 100);
      mutarCampo('mundi', function (atual) {
        var mundi = Object.assign({}, atual || { pins: [] });
        mundi.pins = (mundi.pins || []).concat([{ id: novoId(), nome: nome, x: px, y: py }]).slice(-60);
        return mundi;
      }, 'Pin cravado: ' + nome);
    });
    caixa.querySelectorAll('[data-clima]').forEach(function (b) {
      b.addEventListener('click', function () {
        salvarCampo('clima', { tipo: b.getAttribute('data-clima'), somUrl: val('#cm-clima-som'), ts: Date.now() }, b.getAttribute('data-clima') ? 'Clima aplicado pra mesa.' : 'Clima limpo.');
      });
    });
    add('#cm-visao-btn', function () {
      visaoOn = !visaoOn;
      if (visaoOn && !tokenDoAutor({ autor: meuNome, uid: meuUid })) {
        visaoOn = false;
        erro('Não achei seu token nesta cena — visão precisa de um token com seu nome.');
        return;
      }
      aplicarVisao(); desenhar(docCache);
      toast(visaoOn ? 'Visão do token ligada.' : 'Visão do token desligada.');
    });
    add('#cm-porta-add', function () { var t = val('#cm-porta-nome'); if (!t) { erro('Dá um nome pra porta.'); return; } addItem('portas', { id: novoId(), nome: t, trancada: true }, 60, 'Porta criada (trancada).'); });
    caixa.querySelectorAll('[data-porta]').forEach(function (b) {
      b.addEventListener('click', function () {
        var porta = lista('portas').find(function (x) { return x.id === b.getAttribute('data-porta'); });
        burstElemento(porta && porta.trancada ? '🔓' : '🔒', '#e4b303');
        try { var somPorta = new Audio('/assets/dice-roll-8rICIfwE.mp3'); somPorta.volume = 0.35; somPorta.play().catch(function () {}); } catch (e) {}
        mutarCampo('portas', function (atual) {
          return (atual || []).map(function (x) {
            return x.id === b.getAttribute('data-porta') ? Object.assign({}, x, { trancada: !x.trancada }) : x;
          });
        }, porta && porta.trancada ? 'Porta aberta.' : 'Porta trancada.');
      });
    });
    add('#cm-armadilha-add', function () { var t = val('#cm-armadilha-nome'); if (!t) { erro('Dá um nome pra armadilha.'); return; } addItem('armadilhas', { id: novoId(), nome: t, desc: val('#cm-armadilha-desc'), revelada: false, disparada: false }, 60, 'Armadilha armada (oculta).'); });
    caixa.querySelectorAll('[data-armadilha]').forEach(function (b) {
      b.addEventListener('click', function () {
        mutarCampo('armadilhas', function (atual) { return (atual || []).map(function (x) {
          if (x.id !== b.getAttribute('data-armadilha')) return x;
          if (x.disparada) return Object.assign({}, x, { disparada: false, revelada: false });
          if (x.revelada) { enviar('⚠ Armadilha disparada: ' + x.nome + (x.desc ? ' — ' + x.desc : ''), true); return Object.assign({}, x, { disparada: true }); }
          enviar('⚠ Armadilha revelada: ' + x.nome, true);
          return Object.assign({}, x, { revelada: true });
        }); }, 'Armadilha atualizada.');
      });
    });
    add('#cm-som-add', function () { var n = val('#cm-som-nome'), u = val('#cm-som-url'); if (!n || !u) { erro('Preenche nome e URL direta do som (mp3/ogg).'); return; } addItem('sons', { id: novoId(), nome: n, url: u }, 60, 'Som adicionado ao SoundBoard.'); });
    caixa.querySelectorAll('[data-som]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sm = lista('sons').find(function (x) { return x.id === b.getAttribute('data-som'); });
        if (!sm) { erro('Som não encontrado.'); return; }
        tocarSom(sm.url, false);
        salvarCampo('somTocando', { url: sm.url, nome: sm.nome, ts: Date.now() }, 'Tocando: ' + sm.nome);
      });
    });
    add('#cm-handout-add', function () { var t = val('#cm-handout-titulo'); if (!t) { erro('Dá um título pro handout.'); return; } addItem('handouts', { id: novoId(), titulo: t, texto: val('#cm-handout-texto'), visivel: false }, 60, 'Handout criado oculto — toca em Mostrar pra liberar.'); });
    caixa.querySelectorAll('[data-handout]').forEach(function (b) {
      b.addEventListener('click', function () {
        mutarCampo('handouts', function (atual) {
          return (atual || []).map(function (x) {
            return x.id === b.getAttribute('data-handout') ? Object.assign({}, x, { visivel: !x.visivel }) : x;
          });
        }, 'Handout atualizado.');
      });
    });
    add('#cm-loja-add', function () { var t = val('#cm-loja-nome'); if (!t) { erro('Dá um nome pro item da loja.'); return; } addItem('loja', { id: novoId(), nome: t, preco: val('#cm-loja-preco') }, 60, 'Item na loja.'); });
    caixa.querySelectorAll('[data-comprar]').forEach(function (b) {
      b.addEventListener('click', function () {
        var it = lista('loja').find(function (x) { return x.id === b.getAttribute('data-comprar'); });
        if (!it) return;
        if (!window.confirm('Pegar "' + it.nome + '"' + (it.preco ? ' por ' + it.preco : '') + '?')) return;
        garantirDoc().then(function (docFresco) {
          var lojaAtual = (docFresco && docFresco.loja) || [];
          if (!lojaAtual.some(function (x) { return x.id === it.id; })) throw new Error('ja-foi');
          return api('/api/fs/update', { path: caminho(), data: {
            loja: lojaAtual.filter(function (x) { return x.id !== it.id; }),
            inventario: (((docFresco && docFresco.inventario) || [])).concat([{ id: novoId(), nome: it.nome, dono: meuNome, peso: 0 }]).slice(-80)
          } });
        }).then(function () { toast('Pegou: ' + it.nome); enviar('Pegou da loja: ' + it.nome, true); atualizar(); })
          .catch(function () { erro('Não consegui pegar o item.'); });
      });
    });
    add('#cm-inv-add', function () { var t = val('#cm-inv-nome'); if (!t) { erro('Dá um nome pro item.'); return; } var peso = Number(val('#cm-inv-peso')); if (!isFinite(peso) || peso < 0) peso = 0; addItem('inventario', { id: novoId(), nome: t, dono: meuNome, peso: peso }, 80, 'Item no inventário.'); });
    add('#cm-npc-gerar', function () {
      npcAtual = gerarNpc();
      var e = elInfo(npcAtual.elemento);
      q('#cm-npc-resultado').innerHTML = '<b>' + esc(npcAtual.nome) + '</b>' + (e ? '<span class="cm-tag" style="border-color:' + e.cor + '">' + e.nome + '</span>' : '') +
        '<small>' + esc(npcAtual.papel) + ' · ' + esc(npcAtual.traco) + '</small>';
    });
    add('#cm-npc-salvar', function () {
      if (!npcAtual) { erro('Gera um NPC primeiro.'); return; }
      addItem('diario', { id: novoId(), autor: meuNome, texto: 'NPC: ' + npcAtual.nome + ' — ' + npcAtual.papel + '; ' + npcAtual.traco + ' (afinidade ' + (elInfo(npcAtual.elemento) || {}).nome + ')', ts: Date.now() }, 60, 'NPC salvo no diário.');
    });
    add('#cm-macro-add', function () { var n = val('#cm-macro-nome'), c = val('#cm-macro-cmd'); if (!n || !c) { erro('Preenche nome e comando da macro (ex.: 1d20+5).'); return; } addItem('macros', { id: novoId(), nome: n, comando: c }, 60, 'Macro criada.'); });
    caixa.querySelectorAll('[data-macro]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mc = lista('macros').find(function (x) { return x.id === b.getAttribute('data-macro'); });
        if (!mc) return;
        if (rolarNotacao(mc.comando)) rolar(mc.comando); else enviar(mc.comando);
      });
    });
    add('#cm-cond-add', function () {
      var nome = val('#cm-cond-nome'), cond = val('#cm-cond-cond');
      var rodadas = Math.max(1, Math.min(99, Number(val('#cm-cond-rodadas')) || 1));
      if (!nome || !cond) { erro('Preenche quem e qual condição.'); return; }
      var conhecidos = (docCache.iniciativa || []).map(function (i) { return i.nome; })
        .concat(agentesCache.map(function (a) { return a.name; }));
      if (conhecidos.length && conhecidos.indexOf(nome) < 0) {
        erro('"' + nome + '" não está na iniciativa nem nos agentes — confere o nome pra condição valer.');
        return;
      }
      addItem('condicoesDuracao', { id: novoId(), nome: nome, condicao: cond, rodadas: rodadas }, 60, 'Condição aplicada em ' + nome + '.');
    });
  }

  function montar() {
    var m = location.pathname.match(/^\/mesa-virtual\/([^/]+)/);
    var btn = document.getElementById('cris-mesa-btn'), painel = document.getElementById('cris-mesa-painel');
    var instalar = document.getElementById('cris-instalar');
    if (!m) {
      if (document.body) document.body.classList.remove('cris-na-mesa');
      if (btn) btn.remove(); if (painel) painel.remove();
      var abaFora = document.getElementById('cm-modulos-aba'); if (abaFora) abaFora.remove();
      if (poll) { clearInterval(poll); poll = null; }
      campanhaId = null; logId = null; ultimoLogTs = 0; climaAtual = '__fora'; visaoOn = false; ultimoExtrasHash = '';
      ['cm-clima', 'cm-visao'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
      return;
    }
    if (document.body) document.body.classList.add('cris-na-mesa');
    if (instalar) instalar.remove();
    ligarToque(); autoAjustar();
    if (campanhaId === m[1] && btn) return;
    campanhaId = m[1]; logId = null; ultimoLogTs = 0; baloesVistos = null; tokensCache = []; agentesCache = []; cacheTs = 0;
    fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.user) { meuNome = d.user.displayName || meuNome; meuUid = d.user.uid; meuAvatar = d.user.photoURL || meuAvatar; }
        try { meuElemento = localStorage.getItem('cris-elemento' + (meuUid ? '-' + meuUid : '')) || meuElemento; } catch (e) {}
        if (meuUid) api('/api/fs/get', { path: 'users/' + meuUid }).then(function (u) {
          var doc = u && u.doc && u.doc.data;
          if (doc) { meuAvatar = doc.pictureURL || meuAvatar; meuElemento = doc.elemento || meuElemento; }
        }).catch(function () {});
      }).catch(function () {});
    api('/api/fs/get', { path: 'campaigns/' + campanhaId }).then(function (d) {
      var c = d && d.doc && d.doc.data;
      if (c) { logId = c.campaignLogId || null; donoCampanha = c.uid || null; vigiarLog(); }
    }).catch(function () {});
    if (btn) btn.remove(); if (painel) painel.remove();
    btn = document.createElement('button'); btn.id = 'cris-mesa-btn'; btn.type = 'button'; btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" style="vertical-align:-4px;filter:url(#cf-rabisco)"><path d="M12.2 2.8 20.9 7.7l-.3 9.4-8.2 4.8-8.7-5.1.4-8.9z"/><path d="M12.2 2.8l-.6 9.3 9.3-4.4M11.6 12.1l9 5M11.6 12.1l.8 9.8M4.1 7.9l7.5 4.2"/></svg> Chat · Dados';
    painel = document.createElement('div'); painel.id = 'cris-mesa-painel'; painel.style.display = 'none';
    painel.setAttribute('role', 'dialog'); painel.setAttribute('aria-label', 'Chat, dados e iniciativa da mesa');
    painel.innerHTML =
      '<div class="cm-abas"><button type="button" data-aba="dados" class="cm-ativa">Dados</button>' +
      '<button type="button" data-aba="chat">Chat</button><button type="button" data-aba="iniciativa">Iniciativa</button>' +
      '<button type="button" data-aba="modulos">Módulos</button>' +
      '<button type="button" class="cm-fechar" aria-label="Fechar">✕</button></div>' +
      '<div class="cm-erro"></div>' +
      '<section data-secao="dados"><h3>Dados rápidos</h3><div class="cm-dados">' +
      [4, 6, 8, 10, 12, 20, 100].map(function (d) { return '<button type="button" data-dado="' + d + '">d' + d + '</button>'; }).join('') + '</div>' +
      '<div class="cm-resultado"></div>' +
      '<h3>Calculadora de dados</h3><div class="cm-tray">' +
      [4, 6, 8, 10, 12, 20, 100].map(function (d) { return '<span class="cm-tray-d"><button type="button" data-tray-menos="' + d + '">−</button><b><span data-tray-n="' + d + '">' + (tray[d] || 0) + '</span>d' + d + '</b><button type="button" data-tray-mais="' + d + '">+</button></span>'; }).join('') +
      '<span class="cm-tray-d"><button type="button" data-tray-mod="-1">−</button><b>mod <span data-tray-mod-n>0</span></b><button type="button" data-tray-mod="1">+</button></span>' +
      '<button type="button" class="cm-tray-rolar" style="background:linear-gradient(135deg,#8b3dff,#5b21b6);min-width:74px">Rolar bandeja</button></div>' +
      '<div class="cm-linha"><input class="cm-notacao" placeholder="Ex.: 3d20kh1+5" maxlength="24"><button type="button" class="cm-rolar-custom">Rolar</button></div>' +
      '<label style="display:flex;align-items:center;gap:.5rem;margin-top:.55rem;color:#d9c8ff;font-weight:700;min-height:44px"><input type="checkbox" class="cm-secreta" style="width:24px;height:24px;accent-color:#8b3dff"> Rolagem secreta (só o mestre vê o resultado)</label>' +
      '<h3 style="margin-top:.9rem">Skin do dado</h3><div class="cm-skins"></div>' +
      '<h3 style="margin-top:.9rem">Mapa e tokens</h3><div class="cm-ferramentas">' +
      '<button type="button" class="cm-ajustar">Ajustar mapa</button>' +
      '<button type="button" class="cm-token-mais">Tokens +</button>' +
      '<button type="button" class="cm-token-menos">Tokens −</button>' +
      '<button type="button" class="cm-exibir">Exibir cena pros jogadores</button>' +
      '<button type="button" class="cm-meu-token">Centralizar meu token</button></div></section>' +
      '<section data-secao="chat" style="display:none"><h3>Chat da mesa</h3>' +
      '<div class="cm-lista cm-chat" style="max-height:42dvh;overflow:auto;overscroll-behavior:contain"></div>' +
      '<div class="cm-linha" style="margin-bottom:.45rem"><select class="cm-idioma" aria-label="Idioma" style="flex:1;background:#0a0a10;color:#fff;border:1px solid #3b2a5e;border-radius:10px;min-height:44px;padding:.5rem"></select>' +
      '<button type="button" class="cm-idioma-conhece" title="Marcar idioma como conhecido">Conheço</button></div>' +
      '<div class="cm-linha"><input class="cm-chat-input" placeholder="Mensagem pra mesa…" maxlength="500"><button type="button" class="cm-chat-enviar">Enviar</button></div></section>' +
      '<section data-secao="modulos" style="display:none"><h3>Módulos da mesa</h3><div class="cm-modulos-slot"><div class="cm-modulos"></div></div></section>' +
      '<section data-secao="iniciativa" style="display:none"><h3>Iniciativa</h3>' +
      '<div class="cm-lista cm-iniciativa"></div>' +
      '<div class="cm-linha"><input class="cm-ini-nome-input" placeholder="Nome" aria-label="Nome na iniciativa"><input class="cm-ini-valor" type="number" placeholder="Valor" style="flex:0 0 5.6rem"><button type="button" class="cm-ini-add">+</button></div>' +
      '<div class="cm-ferramentas" style="margin-top:.6rem"><button type="button" class="cm-ini-rolar">Rolar minha iniciativa (1d20)</button></div></section>';
    if (!document.body) return;
    var abaMod = document.getElementById('cm-modulos-aba');
    if (abaMod) abaMod.remove();
    abaMod = document.createElement('div');
    abaMod.id = 'cm-modulos-aba';
    abaMod.setAttribute('role', 'dialog');
    abaMod.setAttribute('aria-label', 'Módulos da mesa');
    abaMod.setAttribute('aria-hidden', 'true');
    abaMod.innerHTML =
      '<div class="cm-mod-topo"><div class="cm-mod-linha">' +
      '<div class="cm-mod-titulo"><h2>Módulos da mesa</h2>' +
      '<small class="cm-mod-contagem">Organizados por categoria</small></div>' +
      '<button type="button" class="cm-mod-fechar" aria-label="Fechar módulos">✕</button></div>' +
      '<input class="cm-mod-busca" type="search" placeholder="Buscar módulo… (ex.: clima, loja, tarô)" autocomplete="off" aria-label="Buscar módulo">' +
      '<div class="cm-mod-cats" role="tablist">' +
      CATEGORIAS_MOD.map(function (c) {
        return '<button type="button" class="cm-mod-cat' + (modCategoria === c[0] ? ' cm-ativa' : '') +
          '" data-cat-mod="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="cm-mod-corpo"></div>';
    document.body.appendChild(btn); document.body.appendChild(painel); document.body.appendChild(abaMod);
    abaMod.querySelector('.cm-mod-fechar').addEventListener('click', fecharAbaModulos);
    var buscaMod = abaMod.querySelector('.cm-mod-busca');
    buscaMod.value = modBusca;
    buscaMod.addEventListener('input', function () { modBusca = buscaMod.value; aplicarFiltroModulos(); });
    abaMod.querySelectorAll('[data-cat-mod]').forEach(function (b) {
      b.addEventListener('click', function () {
        modCategoria = b.getAttribute('data-cat-mod');
        abaMod.querySelectorAll('[data-cat-mod]').forEach(function (x) { x.classList.toggle('cm-ativa', x === b); });
        aplicarFiltroModulos();
      });
    });
    (function(){var caixa=painel.querySelector('.cm-skins');if(!caixa||!window.CrisDados3D)return;
      Object.keys(CrisDados3D.SKINS).forEach(function(k){var sk=CrisDados3D.SKINS[k];
        var b=document.createElement('button');b.type='button';b.className='cm-skin'+(k===skinAtual()?' cm-ativa':'');
        b.innerHTML='<img alt="" src="'+sk.img+'"><span>'+sk.label+'</span>';
        b.addEventListener('click',function(){
          try{localStorage.setItem(SKIN_KEY+(meuUid?'-'+meuUid:''),k);}catch(e){}
          caixa.querySelectorAll('.cm-skin').forEach(function(x){x.classList.remove('cm-ativa');});
          b.classList.add('cm-ativa');
          animarDado({dados:[20],lados:20},'Skin '+sk.label,k);
        });
        caixa.appendChild(b);});
    })();
    ['wheel', 'touchmove'].forEach(function (tipo) {
      painel.addEventListener(tipo, function (ev) { ev.stopPropagation(); }, { passive: true });
    });
    btn.addEventListener('click', function () {
      painel.style.display = painel.style.display === 'none' ? 'block' : 'none';
      if (painel.style.display === 'block') { atualizar(); vigiarLog(); }
    });
    painel.querySelector('.cm-fechar').addEventListener('click', function () { painel.style.display = 'none'; });
    painel.querySelectorAll('[data-aba]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-aba') === 'modulos') { abrirAbaModulos(); return; }
        fecharAbaModulos();
        painel.querySelectorAll('[data-aba]').forEach(function (x) { x.classList.toggle('cm-ativa', x === b); });
        painel.querySelectorAll('[data-secao]').forEach(function (s) {
          s.style.display = s.getAttribute('data-secao') === b.getAttribute('data-aba') ? 'block' : 'none';
        });
        atualizar();
      });
    });
    painel.querySelectorAll('[data-dado]').forEach(function (b) {
      b.addEventListener('click', function () { rolar('1d' + b.getAttribute('data-dado')); });
    });
    painel.querySelector('.cm-rolar-custom').addEventListener('click', function () {
      rolar(painel.querySelector('.cm-notacao').value);
    });
    painel.querySelector('.cm-notacao').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') rolar(ev.target.value); });
    painel.querySelector('.cm-ajustar').addEventListener('click', ajustarMapa);
    painel.querySelector('.cm-token-mais').addEventListener('click', function () { escalarTokens(1.3); });
    painel.querySelector('.cm-token-menos').addEventListener('click', function () { escalarTokens(0.77); });
    painel.querySelector('.cm-meu-token').addEventListener('click', function () {
      var meu = agentesCache.find(function (a) { return a.uid && a.uid === meuUid; });
      var tok = tokensCache.find(function (t) {
        var meta = metaCache[t.id] || {};
        return (meu && meta.charId === meu.id) || (meu && String(t.name || '').toLowerCase() === String(meu.name || '').toLowerCase());
      });
      var cont = document.querySelector('.map-container'), img = document.querySelector('.map-img');
      if (!tok || !tok.styles || !cont || !img) { erro('Não achei seu token nesta cena.'); return; }
      var zoom = img.getBoundingClientRect().width / (img.offsetWidth || 1);
      cont.scrollTo({ left: (tok.styles.x + (tok.styles.w || 150) / 2) * zoom - cont.clientWidth / 2,
        top: (tok.styles.y + (tok.styles.h || 150) / 2) * zoom - cont.clientHeight / 2, behavior: 'smooth' });
      toast('Seu token está no centro ✓');
    });
    painel.querySelector('.cm-exibir').addEventListener('click', function () {
      api('/api/fs/get', { path: 'vtt/' + campanhaId }).then(function (d) {
        var vtt = d && d.doc && d.doc.data;
        if (!vtt || !vtt.currentCena) { erro('Nenhuma cena selecionada.'); return; }
        vtt.currentPlayersCena = vtt.currentCena;
        return api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt })
          .then(function () { toast('Cena exibida pros jogadores.'); });
      }).catch(function () { erro('Não consegui exibir a cena.'); });
    });
    function mandarChat() {
      var input = painel.querySelector('.cm-chat-input'), texto = input.value.trim();
      if (!texto) return; input.value = ''; enviar(texto);
    }
    (function () {
      var sel = painel.querySelector('.cm-idioma');
      sel.innerHTML = IDIOMAS.map(function (x) { return '<option value="' + x[0] + '">🗣 ' + x[1] + '</option>'; }).join('');
      sel.addEventListener('change', function () { idiomaFalar = sel.value; });
      painel.querySelector('.cm-idioma-conhece').addEventListener('click', function () {
        if (!sel.value) { toast('Comum todo mundo entende.'); return; }
        conheceIdioma(sel.value);
        if (idiomasConhecidos.indexOf(sel.value) < 0) idiomasConhecidos.push(sel.value);
        try { localStorage.setItem('cris-idiomas' + (meuUid ? '-' + meuUid : ''), JSON.stringify(idiomasConhecidos)); } catch (e) {}
        toast('Idioma marcado como conhecido.');
        atualizar();
      });
      var trayMod = 0;
      var pintarTray = function () {
        painel.querySelectorAll('[data-tray-n]').forEach(function (el) { el.textContent = tray[el.getAttribute('data-tray-n')] || 0; });
        painel.querySelector('[data-tray-mod-n]').textContent = (trayMod > 0 ? '+' : '') + trayMod;
      };
      painel.querySelectorAll('[data-tray-mais]').forEach(function (b) {
        b.addEventListener('click', function () { var d = b.getAttribute('data-tray-mais'); tray[d] = Math.min(10, (tray[d] || 0) + 1); pintarTray(); });
      });
      painel.querySelectorAll('[data-tray-menos]').forEach(function (b) {
        b.addEventListener('click', function () { var d = b.getAttribute('data-tray-menos'); tray[d] = Math.max(0, (tray[d] || 0) - 1); pintarTray(); });
      });
      painel.querySelectorAll('[data-tray-mod]').forEach(function (b) {
        b.addEventListener('click', function () { trayMod = Math.max(-20, Math.min(20, trayMod + Number(b.getAttribute('data-tray-mod')))); pintarTray(); });
      });
      painel.querySelector('.cm-tray-rolar').addEventListener('click', function () {
        var partes = Object.keys(tray).filter(function (d) { return tray[d] > 0; });
        if (!partes.length) { erro('Coloca pelo menos um dado na bandeja.'); return; }
        var total = trayMod, detalhe = [], dadosAnim = [];
        partes.forEach(function (d) {
          for (var i = 0; i < tray[d]; i++) {
            var v = 1 + Math.floor(Math.random() * Number(d));
            total += v; detalhe.push(v + ' (d' + d + ')'); dadosAnim.push({ dados: [v], lados: Number(d) });
          }
        });
        var notacao = partes.map(function (d) { return tray[d] + 'd' + d; }).join('+') + (trayMod ? (trayMod > 0 ? '+' : '') + trayMod : '');
        animarDado(dadosAnim[0], meuNome + ' rolou ' + notacao + ': ' + total);
        var caixa = painel.querySelector('.cm-resultado');
        caixa.style.display = 'block';
        caixa.innerHTML = '<b>' + total + '</b><small>' + esc(notacao + ' [' + detalhe.join(', ') + ']') + '</small>';
        var secretaTray = !!(painel.querySelector('.cm-secreta') && painel.querySelector('.cm-secreta').checked);
        if (secretaTray) {
          addItem('rolagensSecretas', { id: novoId(), autor: meuNome, notacao: notacao, total: total, ts: Date.now() });
          enviar('rolou em segredo 🤫', true);
        } else {
          enviar('rolou ' + notacao + ': ' + total + ' [' + detalhe.join(', ') + ']', true);
        }
      });
    })();
    painel.querySelector('.cm-chat-enviar').addEventListener('click', mandarChat);
    painel.querySelector('.cm-chat-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') mandarChat(); });
    painel.querySelector('.cm-ini-add').addEventListener('click', function () {
      var nome = painel.querySelector('.cm-ini-nome-input').value.trim() || meuNome;
      var bruto = painel.querySelector('.cm-ini-valor').value;
      if (bruto === '' || !isFinite(Number(bruto))) { erro('Informa o valor da iniciativa.'); return; }
      lerDoc().then(function (doc) {
        var lista = ((doc && doc.iniciativa) || []).filter(function (i) { return i.nome !== nome; })
          .concat([{ nome: nome, valor: Number(bruto), avatar: nome === meuNome ? meuAvatar : '' }]).slice(-30);
        gravarIniciativa(lista);
      }).catch(function () { erro('Não consegui ler a iniciativa.'); });
    });
    painel.querySelector('.cm-ini-rolar').addEventListener('click', function () {
      var valor = 1 + Math.floor(Math.random() * 20);
      rolarNotacao; animarDado({ dados: [valor], lados: 20 }, meuNome + ' iniciativa: ' + valor);
      lerDoc().then(function (doc) {
        var lista = ((doc && doc.iniciativa) || []).filter(function (i) { return i.nome !== meuNome; })
          .concat([{ nome: meuNome, valor: valor, avatar: meuAvatar }]).slice(-30);
        gravarIniciativa(lista);
      }).catch(function () { erro('Não consegui salvar a iniciativa.'); });
    });
    if (poll) clearInterval(poll);
    poll = setInterval(function () {
      vigiarLog();
      atualizar();
      if (navigator.onLine) {
        try {
          var fila = JSON.parse(localStorage.getItem('cris-fila-offline') || '[]');
          var minhas = fila.filter(function (f) { return f.campanhaId === campanhaId; });
          if (minhas.length) {
            minhas.forEach(function (f) {
              appendMensagem(f.msg).then(function () {
                try {
                  var atual = JSON.parse(localStorage.getItem('cris-fila-offline') || '[]');
                  localStorage.setItem('cris-fila-offline', JSON.stringify(atual.filter(function (x) {
                    return !(x.campanhaId === f.campanhaId && x.msg && f.msg && x.msg.ts === f.msg.ts);
                  })));
                } catch (e) {}
              }).catch(function () {});
            });
          }
        } catch (e) {}
      }
    }, 2500);
  }
  window.addEventListener('wheel', function (ev) {
    if (campanhaId && !ev.ctrlKey && !ev.metaKey && !ev.target.closest('#cris-mesa-painel')) ev.stopImmediatePropagation();
  }, { capture: true, passive: false });
  var resizeT = null, ultimoVw = innerWidth, ultimoVh = innerHeight;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var mudou = Math.abs(innerWidth - ultimoVw) > 2 || Math.abs(innerHeight - ultimoVh) > 40;
      ultimoVw = innerWidth; ultimoVh = innerHeight;
      if (campanhaId && mudou) { assinaturaMapa = ''; autoAjustar(); }
    }, 300);
  });
  document.addEventListener('keydown', function (ev) {
    if (!campanhaId || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var alvo = ev.target;
    if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)) return;
    if (ev.key === 'Escape') { fecharAbaModulos(); return; }
    if (ev.key === '?') {
      abrirAbaModulos();
      setTimeout(function () {
        var ajuda = document.querySelector('details.cm-sec[data-titulo^="Ajuda"]');
        if (ajuda) { ajuda.open = true; ajuda.scrollIntoView({ block: 'start' }); }
      }, 350);
      return;
    }
    var mapa = { c: 'chat', d: 'dados', i: 'iniciativa', m: 'modulos' };
    var aba = mapa[ev.key.toLowerCase()];
    if (aba) {
      var painel = document.getElementById('cris-mesa-painel');
      var btn = document.getElementById('cris-mesa-btn');
      if (painel && painel.style.display === 'none' && btn) btn.click();
      var b = document.querySelector('#cris-mesa-painel [data-aba="' + aba + '"]');
      if (b) b.click();
    }
  });
  setInterval(montar, 1200); montar();
})();

/* ===== Barras da ficha estilo referência: medalhão + veias (v86) ===== */
(function () {
  var veias = 'data:image/svg+xml;utf8,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='40' viewBox='0 0 160 40'><g fill='none' stroke='#000' stroke-opacity='.30' stroke-width='1.2'><path d='M0 24 C26 10 46 32 74 18 S126 8 160 22'/><path d='M10 40 C34 22 58 36 88 24 S136 16 160 30'/><path d='M40 0 C48 14 40 24 54 40'/><path d='M104 0 C96 16 112 24 102 40'/><path d='M74 18 C84 10 94 14 104 6'/></g><g fill='none' stroke='#fff' stroke-opacity='.15'><path d='M0 13 C32 5 56 21 86 11 S134 3 160 11'/></g></svg>");
  var TIPOS = {
    'VIDA': { cor: '#9e1420', cor2: '#c1272d', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M10.2 6.2c.3-2 1.4-3.4 3.1-3.9M13.4 2.4c1.6.4 2.6 1.7 2.7 3.6M10.4 6.4C8 5.2 5.3 6.6 4.9 9.2c-.4 3 2 5.3 4.2 7.3 1 2.1 1.9 4.1 2.8 6.1.8-2.2 1.8-4.3 3-6.3 2.3-1.8 4.5-4.1 4.2-7.1-.3-2.7-3-4.2-5.5-3.1-1.1.5-2.1.6-3.2.3z"/><path d="M8.2 9.8c1.2 1.3 2.8 1.8 4.5 1.4M9.6 13.4c1.4.7 3 .6 4.4-.3" opacity=".8"/></svg>' },
    'MORRENDO': { cor: '#621a1a', cor2: '#b22222', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M10.2 6.2c.3-2 1.4-3.4 3.1-3.9M13.4 2.4c1.6.4 2.6 1.7 2.7 3.6M10.4 6.4C8 5.2 5.3 6.6 4.9 9.2c-.4 3 2 5.3 4.2 7.3 1 2.1 1.9 4.1 2.8 6.1.8-2.2 1.8-4.3 3-6.3 2.3-1.8 4.5-4.1 4.2-7.1-.3-2.7-3-4.2-5.5-3.1-1.1.5-2.1.6-3.2.3z"/><path d="M8.2 9.8c1.2 1.3 2.8 1.8 4.5 1.4M9.6 13.4c1.4.7 3 .6 4.4-.3" opacity=".8"/></svg>' },
    'SANIDADE': { cor: '#6d1b9e', cor2: '#8e24aa', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M12.1 4.2v15.6M11.9 6.1C10.6 4.3 7.9 3.9 6.2 5.3 4.7 6.6 4.5 8.7 5.7 10.1c-1.6.7-2.2 2.6-1.3 4.1.8 1.4 2.6 1.9 4.1 1.3.9 1.5 2.1 2.2 3.6 2.1M12.2 6.1c1.3-1.8 4-2.2 5.7-.8 1.5 1.3 1.7 3.4.5 4.8 1.6.7 2.2 2.6 1.3 4.1-.8 1.4-2.6 1.9-4.1 1.3-.9 1.5-2.1 2.2-3.5 2.1M8.3 8.2c.9-.5 1.9-.2 2.4.7M15.8 8.2c-.9-.5-1.9-.2-2.4.7M7.6 12.6c.8.6 1.8.5 2.5-.2M16.5 12.6c-.8.6-1.8.5-2.5-.2"/></svg>' },
    'ENLOUQUECENDO': { cor: '#46295a', cor2: '#7b2dbe', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M12.1 4.2v15.6M11.9 6.1C10.6 4.3 7.9 3.9 6.2 5.3 4.7 6.6 4.5 8.7 5.7 10.1c-1.6.7-2.2 2.6-1.3 4.1.8 1.4 2.6 1.9 4.1 1.3.9 1.5 2.1 2.2 3.6 2.1M12.2 6.1c1.3-1.8 4-2.2 5.7-.8 1.5 1.3 1.7 3.4.5 4.8 1.6.7 2.2 2.6 1.3 4.1-.8 1.4-2.6 1.9-4.1 1.3-.9 1.5-2.1 2.2-3.5 2.1M8.3 8.2c.9-.5 1.9-.2 2.4.7M15.8 8.2c-.9-.5-1.9-.2-2.4.7M7.6 12.6c.8.6 1.8.5 2.5-.2M16.5 12.6c-.8.6-1.8.5-2.5-.2"/></svg>' },
    'ESFORÇO': { cor: '#c07f02', cor2: '#e0a106', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" style="filter:url(#cf-rabisco)"><path d="M12.2 2.4l2.4 5.8 6.1.4-4.7 4.1 1.5 6-5.4-3.2-5.3 3.2 1.5-6L3.7 8.6l6-.5z"/><circle cx="12.1" cy="11.2" r="2"/></svg>' },
    'DETERMINAÇÃO': { cor: '#0089a8', cor2: '#22b8d8', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" style="filter:url(#cf-rabisco)"><path d="M12.2 2.4l2.4 5.8 6.1.4-4.7 4.1 1.5 6-5.4-3.2-5.3 3.2 1.5-6L3.7 8.6l6-.5z"/><circle cx="12.1" cy="11.2" r="2"/></svg>' }
  };
  if (!document.getElementById('cf-rabisco-def')) { var _d=document.createElement('div'); _d.id='cf-rabisco-def'; _d.innerHTML='<svg width="0" height="0" style="position:absolute"><defs><filter id="cf-rabisco"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.7"/></filter></defs></svg>'; (document.body||document.documentElement).appendChild(_d); }
  var st = document.createElement('style'); st.id = 'cris-barras-ficha';
  st.textContent =
    '.info-bar-container{position:relative;padding-left:2.1rem}' +
    '.info-bar-container.master-info-bar-container{padding-left:1.55rem}' +
    '.cris-medalhao{position:absolute;left:0;bottom:-.35rem;width:3.7rem;height:3.7rem;border-radius:50%;z-index:3;display:flex;align-items:center;justify-content:center;border:2.5px solid rgba(255,255,255,.92);box-shadow:0 6px 18px rgba(0,0,0,.7),inset 0 0 12px rgba(0,0,0,.45);pointer-events:none}' +
    '.cris-medalhao::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:1px dashed rgba(255,255,255,.4)}' +
    '.cris-medalhao svg{width:2.3rem;height:2.3rem;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}' +
    '.master-info-bar-container .cris-medalhao{width:2.2rem;height:2.2rem;bottom:-.15rem}.master-info-bar-container .cris-medalhao svg{width:1.35rem;height:1.35rem}' +
    '.info-bar-label{text-align:left!important;font-family:Georgia,serif;letter-spacing:.14em;color:#fff!important;padding-left:.4rem}' +
    '.info-bar{border:1px solid rgba(255,255,255,.45)!important;border-radius:4px;background:linear-gradient(180deg,#26262e,#17171d);overflow:hidden;box-shadow:inset 0 3px 8px rgba(0,0,0,.8)}' +
    '.info-bar-fill{box-shadow:inset 0 3px 5px rgba(255,255,255,.30),inset 0 -5px 8px rgba(0,0,0,.45)}' +
    '.info-bar-fill::after{content:"";position:absolute;inset:0;background-image:url("' + veias + '");background-size:160px 100%;pointer-events:none}' +
    '.info-bar-input{background:transparent!important;border:0!important;font-weight:900;text-shadow:0 1px 3px #000;text-align:center}' +
    '@media (max-width:1023px){.info-bar-container{padding-left:1.9rem}.cris-medalhao{width:3.3rem;height:3.3rem}.cris-medalhao svg{width:2rem;height:2rem}}';
  (document.head || document.documentElement).appendChild(st);
  function decorar() {
    document.querySelectorAll('.info-bar-container').forEach(function (c) {
      var label = c.querySelector('.info-bar-label');
      var nome = label ? label.textContent.trim().toUpperCase() : '';
      var t = TIPOS[nome];
      if (!t) return;
      var m = c.querySelector(':scope > .cris-medalhao');
      if (!m) { m = document.createElement('span'); m.className = 'cris-medalhao'; c.appendChild(m); }
      if (m.dataset.tipo !== nome) {
        m.dataset.tipo = nome;
        m.style.background = 'radial-gradient(circle at 38% 30%,' + t.cor2 + ',' + t.cor + ' 72%)';
        m.innerHTML = t.icone;
      }
    });
  }
  setInterval(decorar, 900); decorar();
  /* v104: cards/exposicao reaproveitam TIPOS+veias da ficha (sem copiar) */
  window.CrisBarrasFicha = { TIPOS: TIPOS, veias: veias };
})();

/* ===== Escolha seu elemento: escolher / teste de personalidade / aleatório (v87) ===== */
(function () {
  var ELEMENTOS = {
    sangue: { nome: 'Sangue', cor: '#b3232f', desc: 'Sentimento, dor e desejo. Você sente tudo na pele — e devolve na mesma intensidade.', icone: '<path d="M12.2 2.8c2.9 4.6 6.1 8.1 5.9 11.2-.2 3.6-2.8 6-6.1 5.9-3.2-.1-5.7-2.7-5.5-6.2.2-3.2 3-6.6 5.7-10.9z"/><path d="M9.4 14.6c.3 1.9 1.6 3.1 3.4 3.2" opacity=".75"/>' },
    morte: { nome: 'Morte', cor: '#9aa0a8', desc: 'Tempo, fim e inevitável. Você aceita o que acaba — e usa cada segundo que resta.', icone: '<path d="M12.2 2.8v14.4M6.8 8.1h10.5M7.9 21.2h8.4M9.1 17.4h6.1"/>' },
    energia: { nome: 'Energia', cor: '#7a5aa6', desc: 'Caos, mudança e possibilidade. Você é a faísca que ninguém consegue prever.', icone: '<path d="M13.4 2.4 5.2 13.6h5.1L9.4 21.6l8.4-11.4h-5.2z"/>' },
    conhecimento: { nome: 'Conhecimento', cor: '#c9a227', desc: 'Segredo, padrão e verdade. Você precisa entender — mesmo o que não devia ser entendido.', icone: '<path d="M2.2 12.1c2.4-3.9 5.8-6 9.9-5.9 4 .1 7.3 2.3 9.7 6-2.5 3.8-5.9 5.9-9.9 5.8-4-.1-7.2-2.3-9.7-5.9z"/><circle cx="12.1" cy="12.1" r="3.1"/>' },
    medo: { nome: 'Medo', cor: '#4f8f86', desc: 'O desconhecido que olha de volta. Você encara o abismo — e ele pisca primeiro.', icone: '<path d="M12.1 12.2c.2-1.8 2.2-2.6 3.6-1.5 1.7 1.3 1.4 4.2-.5 5.5-2.3 1.6-5.8.4-6.9-2.2-1.3-3.1.9-6.7 4.2-7.3 3.9-.7 7.6 2.4 7.7 6.4.1 4.7-3.9 8.4-8.6 8.2"/>' }
  };
  var PERGUNTAS = [
    ['Numa cena de crime paranormal, você primeiro…', [['sangue','Sente o cheiro e o clima do lugar'],['conhecimento','Procura padrões e pistas escondidas'],['energia','Testa algo arriscado pra ver o que acontece'],['morte','Reconstrói os últimos minutos da vítima'],['medo','Escuta o silêncio — algo ainda está aqui']]],
    ['Seu maior medo é…', [['medo','Não saber o que está te observando'],['morte','Perder alguém sem poder fazer nada'],['sangue','Não sentir mais nada'],['conhecimento','Descobrir uma verdade que muda tudo'],['energia','Ficar preso numa vida sem mudança']]],
    ['Numa briga, seu estilo é…', [['sangue','Corpo a corpo, sem recuar'],['energia','Imprevisível, usa o ambiente'],['conhecimento','Calcula o ponto fraco antes'],['morte','Espera o erro fatal do outro'],['medo','Assusta antes de encostar']]],
    ['Escolha um objeto:', [['conhecimento','Um diário cheio de anotações'],['sangue','Uma lâmina que já foi usada'],['morte','Um relógio parado'],['energia','Um isqueiro que nunca apaga'],['medo','Uma chave sem fechadura']]],
    ['O que te move?', [['energia','A adrenalina do impossível'],['sangue','Proteger quem você ama'],['conhecimento','Entender o Outro Lado'],['medo','Encarar o que ninguém encara'],['morte','Dar sentido ao fim das coisas']]],
    ['Seu pesadelo recorrente envolve…', [['medo','Uma presença no escuro do quarto'],['morte','Chegar tarde demais'],['sangue','Mãos sujas que não lavam'],['energia','Um lugar que muda toda vez'],['conhecimento','Uma frase que você não consegue ler']]],
    ['Num ritual, seu papel seria…', [['conhecimento','Decifrar e conduzir os símbolos'],['sangue','Oferecer o sacrifício'],['energia','Canalizar a energia bruta'],['morte','Marcar o tempo exato'],['medo','Fazer a pergunta proibida']]],
    ['Depois da missão, você…', [['sangue','Comemora com a equipe até cair'],['morte','Visita quem não voltou'],['conhecimento','Escreve tudo que aprendeu'],['energia','Já quer a próxima missão'],['medo','Fica acordado, ouvindo a casa']]]
  ];
  var uid = '';
  function svgEl(k, tam) { return '<svg viewBox="0 0 24 24" width="' + tam + '" height="' + tam + '" fill="none" stroke="' + ELEMENTOS[k].cor + '" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" style="filter:url(#cf-rabisco)" aria-hidden="true">' + ELEMENTOS[k].icone + '</svg>'; }
  function atual() { try { return localStorage.getItem('cris-elemento' + (uid ? '-' + uid : '')) || ''; } catch (e) { return ''; } }
  function aplicarTema(k) {
    var e = ELEMENTOS[k]; if (!e) return;
    document.documentElement.style.setProperty('--cris-elemento', e.cor);
    document.body.dataset.elemento = k;
    var st = document.getElementById('cris-elemento-tema');
    if (!st) { st = document.createElement('style'); st.id = 'cris-elemento-tema'; document.head.appendChild(st); }
    st.textContent = 'body[data-elemento]::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(60% 40% at 50% 0%,' + e.cor + '26,transparent 70%)}';
  }
  function salvar(k, origem) {
    try {
      localStorage.setItem('cris-elemento' + (uid ? '-' + uid : ''), k);
      localStorage.setItem('cris-dado-skin' + (uid ? '-' + uid : ''), k);
    } catch (e) {}
    aplicarTema(k); atualizarBotao();
    if (uid) fetch('/api/fs/set', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'users/' + uid, data: { elemento: k, afinidade: ELEMENTOS[k].nome, elementoOrigem: origem }, merge: true }) }).catch(function () {});
  }
  var st = document.createElement('style'); st.id = 'cris-elemento-css';
  st.textContent =
    '#cris-elemento-btn{position:fixed;left:.7rem;bottom:calc(9.2rem + env(safe-area-inset-bottom));min-height:44px;z-index:99990;display:flex;align-items:center;gap:.45rem;padding:.55rem .85rem;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(10,8,18,.92);color:#fff;font-weight:800;font-size:.86rem;cursor:pointer;box-shadow:0 12px 32px rgba(0,0,0,.6);touch-action:manipulation}' +
    '#cris-elemento-ov{position:fixed;inset:0;z-index:100001;background:rgba(4,3,10,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:1rem;box-sizing:border-box}' +
    '.ce-card{width:min(560px,100%);max-height:calc(100dvh - 2rem);overflow:auto;background:linear-gradient(180deg,#17102a,#090812);border:1px solid rgba(163,71,255,.55);border-radius:22px;color:#f3efff;padding:1.2rem;box-sizing:border-box;box-shadow:0 30px 80px rgba(0,0,0,.75)}' +
    '.ce-card h2{margin:.1rem 0 .3rem;font-family:Georgia,serif;letter-spacing:.06em;text-align:center}' +
    '.ce-sub{text-align:center;color:#b9a8e8;margin:0 0 1rem;font-size:.92rem}' +
    '.ce-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:.6rem}' +
    '.ce-el{background:rgba(255,255,255,.04);border:1.5px solid rgba(255,255,255,.18);border-radius:16px;color:#fff;padding:.8rem .4rem;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:.35rem;font-weight:800;min-height:104px;touch-action:manipulation}' +
    '.ce-el small{font-weight:400;color:#cbb8ff;font-size:.72rem;line-height:1.3}' +
    '.ce-modos{display:flex;flex-direction:column;gap:.55rem;margin-top:.9rem}' +
    '.ce-modos button,.ce-op{background:rgba(23,16,42,.95);color:#e9d5ff;border:1px solid rgba(163,71,255,.5);border-radius:14px;padding:.85rem;font-weight:800;cursor:pointer;min-height:52px;text-align:left;touch-action:manipulation;width:100%}' +
    '.ce-modos button{text-align:center}' +
    '.ce-op{margin:.35rem 0;font-weight:600}' +
    '.ce-prog{height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;margin:.6rem 0 1rem}.ce-prog i{display:block;height:100%;background:linear-gradient(90deg,#8b3dff,#e11d48);transition:width .3s}' +
    '.ce-resultado{text-align:center}.ce-resultado .ce-grande{display:flex;justify-content:center;margin:.6rem 0}' +
    '.ce-fechar{float:right;background:none;border:0;color:#cbb8ff;font-size:1.2rem;cursor:pointer;width:44px;height:44px}';
  document.head.appendChild(st);
  function fechar() { var o = document.getElementById('cris-elemento-ov'); if (o) o.remove(); }
  function abrir() {
    fechar();
    var ov = document.createElement('div'); ov.id = 'cris-elemento-ov';
    ov.innerHTML = '<div class="ce-card" role="dialog" aria-label="Escolha seu elemento"><button class="ce-fechar" aria-label="Fechar">✕</button><h2>Escolha seu elemento</h2><p class="ce-sub">Sua afinidade define o tema do site e a skin dos seus dados.</p><div class="ce-grid">' +
      Object.keys(ELEMENTOS).map(function (k) { return '<button class="ce-el" data-el="' + k + '" style="border-color:' + ELEMENTOS[k].cor + '88">' + svgEl(k, 44) + ELEMENTOS[k].nome + '<small>' + ELEMENTOS[k].desc.split('.')[0] + '.</small></button>'; }).join('') +
      '</div><div class="ce-modos"><button id="ce-teste">Teste de personalidade</button><button id="ce-aleatorio">Escolha por mim</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('.ce-fechar').onclick = fechar;
    ov.addEventListener('click', function (e) { if (e.target === ov) fechar(); });
    ov.querySelectorAll('[data-el]').forEach(function (b) { b.onclick = function () { resultado(b.dataset.el, 'escolha'); }; });
    ov.querySelector('#ce-aleatorio').onclick = function () { var ks = Object.keys(ELEMENTOS); resultado(ks[Math.floor(Math.random() * ks.length)], 'aleatorio'); };
    ov.querySelector('#ce-teste').onclick = function () { quiz(0, {}); };
    function quiz(i, pontos) {
      if (i >= PERGUNTAS.length) {
        var melhor = Object.keys(ELEMENTOS).sort(function (a, b) { return (pontos[b] || 0) - (pontos[a] || 0); })[0];
        resultado(melhor, 'teste'); return;
      }
      var q = PERGUNTAS[i];
      ov.querySelector('.ce-card').innerHTML = '<button class="ce-fechar" aria-label="Fechar">✕</button><h2>Teste de personalidade</h2><p class="ce-sub">Pergunta ' + (i + 1) + ' de ' + PERGUNTAS.length + '</p><div class="ce-prog"><i style="width:' + Math.round(i / PERGUNTAS.length * 100) + '%"></i></div><p style="font-weight:800;font-size:1.05rem">' + q[0] + '</p>' +
        q[1].map(function (op) { return '<button class="ce-op" data-el="' + op[0] + '">' + op[1] + '</button>'; }).join('');
      ov.querySelector('.ce-fechar').onclick = fechar;
      ov.querySelectorAll('.ce-op').forEach(function (b) { b.onclick = function () { pontos[b.dataset.el] = (pontos[b.dataset.el] || 0) + 1; quiz(i + 1, pontos); }; });
    }
    function resultado(k, origem) {
      salvar(k, origem);
      ov.querySelector('.ce-card').innerHTML = '<div class="ce-resultado"><h2>Seu elemento é ' + ELEMENTOS[k].nome + '</h2><div class="ce-grande">' + svgEl(k, 110) + '</div><p class="ce-sub">' + ELEMENTOS[k].desc + '</p><p class="ce-sub">Tema e skin do dado aplicados.</p><div class="ce-modos"><button id="ce-ok">Confirmar</button><button id="ce-refazer">Refazer</button></div></div>';
      ov.querySelector('#ce-ok').onclick = fechar;
      ov.querySelector('#ce-refazer').onclick = abrir;
    }
  }
  function atualizarBotao() {
    var b = document.getElementById('cris-elemento-btn'); if (!b) return;
    var k = atual();
    b.innerHTML = (k ? svgEl(k, 20) : '') + (k ? 'Elemento: ' + ELEMENTOS[k].nome : 'Escolha seu elemento');
    if (k) b.style.borderColor = ELEMENTOS[k].cor;
  }
  function montar() {
    if (!/^\/(perfil|agentes)/.test(location.pathname)) { var velho = document.getElementById('cris-elemento-btn'); if (velho) velho.remove(); return; }
    if (document.getElementById('cris-elemento-btn') || !document.body) return;
    var b = document.createElement('button'); b.id = 'cris-elemento-btn'; b.type = 'button';
    b.onclick = abrir; document.body.appendChild(b); atualizarBotao();
  }
  fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (s) {
    uid = (s.user && s.user.uid) || s.uid || '';
    var k = atual(); if (k) aplicarTema(k);
    montar();
  }).catch(function () { montar(); });
  setInterval(montar, 1500);
  window.CrisElemento = { abrir: abrir, atual: atual, salvar: salvar };
})();

/* ===== v94 (tour86): correções de auditoria + polimento Ordem =====
 * Perfil/ficha/campanha/mesa/livros/homebrew/mobile. Escopo mínimo:
 * CSS + watchdogs + painéis próprios, sem reescrever o bundle. */
(function () {
  'use strict';
  var sessao = null, sessaoPromise = null;
  function buscarSessao() {
    if (!sessaoPromise) {
      sessaoPromise = fetch('/api/auth/session', { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) { sessao = d && d.user ? d.user : null; window.__crisSessao = sessao; return sessao; })
        .catch(function () { return null; });
    }
    return sessaoPromise;
  }
  buscarSessao();
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast94(msg) {
    if (window.__crisToast) { window.__crisToast(msg); return; }
    var t = document.createElement('div'); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:6rem;transform:translateX(-50%);z-index:100005;background:#241a3d;color:#fff;border:1px solid #7c3aed;border-radius:999px;padding:.65rem 1.1rem;font-weight:700;max-width:92vw;text-align:center';
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3800);
  }
  function apiFs(rota, corpo) {
    return fetch(rota, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json(); });
  }

  var st = document.createElement('style'); st.id = 'cris-v94-css';
  st.textContent =
    /* respiro pro rodapé fixo nunca cobrir conteúdo */
    '@media (max-width:1023px){body{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}' +
    '.main-content{padding-bottom:calc(72px + env(safe-area-inset-bottom))}}' +
    /* hambúrguer: barra própria, título não fica atrás */
    '@media (max-width:900px){.open-header-button{position:fixed!important;top:.55rem!important;left:.55rem!important;z-index:99992;width:46px!important;height:46px!important;min-height:46px!important;max-height:46px!important;border-radius:14px;background:rgba(18,12,34,.94)!important;border:1px solid rgba(163,71,255,.55)!important;display:grid;place-items:center;box-shadow:0 10px 26px rgba(0,0,0,.55)}' +
    '.open-header-img{width:24px;height:24px;object-fit:contain}' +
    'h1{padding-left:3.4rem} .header-content h1,.nav-container h1{padding-left:0}}' +
    /* drawer com identidade */
    '.cris-drawer-id{display:flex;gap:.7rem;align-items:center;padding:.9rem;border:1px solid rgba(163,71,255,.45);border-radius:16px;background:linear-gradient(135deg,rgba(124,58,237,.28),rgba(10,10,16,.9));margin:.4rem}' +
    '.cris-drawer-id img{width:52px;height:52px;border-radius:50%;object-fit:contain;border:2px solid #a347ff;background:#17102a;flex:0 0 auto}' +
    '.cris-drawer-id b{display:block;color:#fff}.cris-drawer-id small{color:#cbb8ff;display:block}' +
    '.header-content img[class*=profile],.header-content img[class*=avatar]{border-radius:50%!important;object-fit:contain!important}' +
    /* escudo: abas roláveis numa linha, sem ficar sob o hambúrguer */
    '@media (max-width:1023px){.tab-nav-container{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden;padding:.45rem .5rem .45rem 3.9rem!important;scrollbar-width:none;-webkit-overflow-scrolling:touch;mask-image:linear-gradient(90deg,#000 92%,transparent)}' +
    '.tab-nav-container::-webkit-scrollbar{display:none}' +
    '.tab-nav-container .tab,.tab-nav-container button{flex:0 0 auto!important;min-height:44px;white-space:nowrap}}' +
    '.cris-escudo-titulo{font-family:Georgia,serif;letter-spacing:.05em;color:#f3efff;padding:.4rem 1rem 0 4.2rem;margin:0;font-size:1.05rem}' +
    '@media (min-width:1024px){.cris-escudo-titulo{padding-left:1rem}}' +
    /* cartão expandido: fundo contínuo transparente, sem caixa cinza interna */
    '.card .content,.card .card-content,.card .card-footer,.card .card-info-container,.card .card-info-image-container,.card .sheet-content,.card .only-sheet-content-container,.card .item-info-container{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important}' +
    '.card .card-image,.card .card-image-full{background:transparent!important;border-color:transparent!important;box-shadow:none!important}' +
    '.card img{object-fit:contain}' +
    /* criar ameaça: campos nunca fora da tela no mobile */
    '@media (max-width:700px){.form-container,.input-container,.input-row{max-width:100%!important;box-sizing:border-box;flex-wrap:wrap!important}' +
    '.form-container input,.form-container select,.form-container textarea{max-width:100%!important;min-width:0!important;box-sizing:border-box}' +
    '.input-row>*{flex:1 1 42%!important;min-width:0!important}}' +
    /* alvos de toque + foco */
    '.tab-nav-container .tab,.nav-link{min-height:40px;display:inline-flex;align-items:center}' +
    'button,a[href]{touch-action:manipulation}' +
    /* skeleton / empty / painel home */
    '.cris-skeleton{max-width:880px;margin:2rem auto;padding:1rem}' +
    '.cris-skeleton i{display:block;height:18px;border-radius:99px;margin:.7rem 0;background:linear-gradient(90deg,rgba(124,58,237,.18),rgba(163,71,255,.45),rgba(124,58,237,.18));background-size:200% 100%;animation:cris-skel 1.2s linear infinite}' +
    '@keyframes cris-skel{to{background-position:-200% 0}}' +
    '.cris-painel-agente{max-width:1060px;margin:1rem auto .4rem;padding:0 1rem;box-sizing:border-box}' +
    '.cris-painel-agente .cris-painel-card{min-height:104px}' +
    '.cris-painel-extra{min-height:44px}' +
    '.cris-painel-card{background:linear-gradient(180deg,rgba(30,18,54,.82),rgba(11,9,19,.94));border:1px solid rgba(163,71,255,.45);border-radius:18px;padding:1rem 1.1rem;box-shadow:0 16px 40px rgba(0,0,0,.5)}' +
    '.cris-painel-card h2{margin:.1rem 0 .6rem;font-family:Georgia,serif;letter-spacing:.05em;font-size:1.15rem}' +
    '.cris-atalhos{display:flex;flex-wrap:wrap;gap:.55rem}.cris-atalhos a{background:#17102a;border:1px solid #4c2a86;color:#e9d5ff;border-radius:999px;padding:.6rem 1rem;font-weight:800;text-decoration:none;min-height:44px;display:inline-flex;align-items:center;box-sizing:border-box}' +
    '.cris-atalhos a:hover{border-color:#c4b5fd;background:#2a1450}' +
    '.cris-mini-barra{height:8px;border-radius:99px;background:#232329;overflow:hidden;margin:.25rem 0 .5rem}.cris-mini-barra i{display:block;height:100%}' +
    '.cris-card-extra{margin-top:.5rem;font-size:.82rem;color:#d9c8ff;line-height:1.45}' +
    '.cris-busca-agentes{width:100%;max-width:520px;display:block;margin:.6rem auto;background:rgba(7,7,12,.9);color:#fff;border:1px solid rgba(163,71,255,.5);border-radius:999px;padding:.65rem 1rem;font-size:16px;min-height:46px;box-sizing:border-box}' +
    /* módulos: cor por categoria + fade nos chips */
    '.cm-mod-cats{mask-image:linear-gradient(90deg,#000 90%,transparent)}' +
    '@media(max-width:900px){.cris-painel-agente{margin-top:4.4rem}.cris-painel-agente .cris-painel-card h2{padding-left:3.2rem}}' +
    '@media(max-width:760px){.cris-painel-agente{padding:0 .7rem}.cris-painel-agente .cris-painel-card{min-height:132px}}' +
    '.cf-token-info,.cf-dano-flutuante{pointer-events:none!important}' +
    'body:has(#cm-modulos-aba.aberta) .cf-token-info,body:has(#cris-mesa-painel[style*="block"]) .cf-token-info{display:none!important}' +
    '.cm-sec[data-cat="combate"]{border-left:4px solid #c81e3a!important}.cm-sec[data-cat="investigacao"]{border-left:4px solid #e8b93c!important}' +
    '.cm-sec[data-cat="mesa"]{border-left:4px solid #a347ff!important}.cm-sec[data-cat="social"]{border-left:4px solid #2dd4bf!important}' +
    '.cm-sec[data-cat="mestre"]{border-left:4px solid #8b93a7!important}' +
    '.cris-fav-mod{float:right;background:none;border:0;color:#e8b93c;font-size:1.15rem;min-width:44px;min-height:44px;cursor:pointer}' +
    /* imagem quebrada: placeholder Ordem, sem alt visível */
    'img.cris-img-quebrada{object-fit:contain!important;background:radial-gradient(circle at 50% 35%,rgba(124,58,237,.5),#120a24 72%)!important;color:transparent!important;font-size:0!important}' +
    /* ferramentas da ficha mobile sem clip */
    '@media (max-width:1023px){.customize-button{max-width:calc(100vw - 7rem)!important;white-space:normal!important;text-align:center}' +
    '.apps-button{z-index:99991!important;min-width:52px;min-height:52px}}' +
    /* gear de card em tamanho são (o img TEM a classe settings-button) */
    '.settings-button img,.settings-img,img.settings-button{width:22px!important;height:22px!important;min-width:0!important;min-height:0!important;max-width:22px!important;object-fit:contain;flex:0 0 auto}' +
    '.card .settings-button-container{position:absolute!important;top:.4rem;right:.4rem;z-index:6;height:auto!important;margin:0!important}' +
    '.card button.settings-button{width:44px;height:44px;min-width:44px;min-height:44px;display:grid;place-items:center;padding:0;border-radius:12px;background:rgba(18,12,34,.72);border:1px solid rgba(163,71,255,.4);cursor:pointer}' +
    '.card button.settings-button:active{background:rgba(124,58,237,.55)}' +
    '.card .settings-container{z-index:7;bottom:.5rem;right:.5rem}' +
    '.card .settings-container .icon{width:12px!important;height:12px!important;min-width:0!important;min-height:0!important}' +
    /* card de agente (campanha + /agentes): dossiê Ordem, sem vazar */
    '.card.cris-agent-card{width:min(100%,560px)!important;min-width:0!important;height:auto!important;min-height:150px;margin-inline:auto;overflow:hidden;box-sizing:border-box;align-items:stretch!important;justify-content:flex-start!important;background:linear-gradient(135deg,rgba(42,20,80,.88),rgba(11,9,19,.96) 62%)!important;border:1px solid rgba(163,71,255,.5)!important;border-radius:18px!important;box-shadow:0 16px 38px rgba(0,0,0,.55),inset 0 1px 0 rgba(216,180,254,.18)!important}' +
    '.card.cris-agent-card>div:has(>.card-img){flex:0 0 104px!important;width:104px!important;align-self:stretch;position:relative}' +
    '.card.cris-agent-card>div:has(>.card-img):after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 62%,rgba(11,9,19,.72));pointer-events:none}' +
    '.card.cris-agent-card .card-img{width:104px!important;height:100%!important;min-height:150px;max-height:none!important;max-width:none!important;object-fit:cover!important;object-position:top center;border-radius:0!important;display:block}' +
    '.card.cris-agent-card .card-content{flex:1 1 auto!important;min-width:0!important;width:auto!important;margin:0!important;padding:.75rem .9rem .85rem;box-sizing:border-box}' +
    '.card.cris-agent-card .name{width:auto!important;max-width:100%;height:auto!important;min-height:1.45rem;line-height:1.25!important;font-size:1.08rem;font-weight:800;letter-spacing:.01em;padding-right:3.1rem;box-sizing:border-box}' +
    '.card.cris-agent-card .class{width:auto!important;height:auto!important;line-height:1.35!important;color:#d8b4fe;font-weight:700}' +
    '.card.cris-agent-card .register-date{height:auto!important;line-height:1.35!important;color:#a99bc9}' +
    '.card.cris-agent-card .cris-card-extra{margin-top:.6rem;padding-top:.55rem;border-top:1px solid rgba(163,71,255,.28);font-size:.8rem;color:#e9d5ff;line-height:1.35}' +
    '.cris-barra-linha{display:flex;justify-content:space-between;align-items:baseline;gap:.6rem;font-weight:800;letter-spacing:.04em}' +
    '.cris-barra-linha b{font-size:.72rem}.cris-barra-linha span{color:#fff;font-variant-numeric:tabular-nums}' +
    '.card.cris-agent-card .cris-mini-barra{height:9px;margin:.18rem 0 .45rem;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.08);box-shadow:inset 0 1px 3px rgba(0,0,0,.7)}' +
    '.card.cris-agent-card .cris-mini-barra i{border-radius:99px;box-shadow:0 0 10px rgba(255,255,255,.18)}' +
    '.cris-card-meta{display:inline-flex;flex-wrap:wrap;gap:.35rem;margin-top:.15rem}' +
    '.cris-card-meta span{background:rgba(124,58,237,.22);border:1px solid rgba(163,71,255,.45);color:#e9d5ff;border-radius:999px;padding:.18rem .6rem;font-weight:800;font-size:.72rem;letter-spacing:.03em}' +
    '.card.cris-agent-card .sheet-button-container{margin:.65rem 0 0!important;justify-content:flex-end}' +
    '.card.cris-agent-card .card-button{min-height:42px;padding:.55rem 1.05rem;border-radius:999px!important;font-size:.85rem;font-weight:800;box-shadow:0 8px 22px rgba(124,58,237,.45)}' +
    '.card:has(.card-img){max-width:100%!important;box-sizing:border-box}' +
    '.cards-container:has(.cris-agent-card){grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))!important}' +
    '.cards-container:has(.cris-agent-card)>div{min-width:0!important}' +
    '@media (max-width:700px){.card:has(.card-img){width:min(100%,560px)!important;height:auto!important;min-height:8rem;margin-inline:auto;overflow:hidden}.card:has(.card-img) .card-content{min-width:0!important;width:auto!important;flex:1 1 auto!important}.card:has(.card-img) .name,.card:has(.card-img) .class{width:auto!important;padding-right:3.1rem;box-sizing:border-box}}' +
    '@media (max-width:480px){.card.cris-agent-card{min-height:138px}.card.cris-agent-card>div:has(>.card-img){flex-basis:84px!important;width:84px!important}.card.cris-agent-card .card-img{width:84px!important;min-height:138px}.card.cris-agent-card .card-content{padding:.65rem .75rem .75rem}.card.cris-agent-card .name{font-size:1rem}}' +
    /* novo agente: contador de pontos */
    '#cris-pontos-atributos{position:sticky;top:.6rem;z-index:50;max-width:520px;margin:.6rem auto;text-align:center;background:#15120f;border:1px solid #453d31;border-top:2px solid #b08a4f;color:#ece5d8;border-radius:3px;padding:.6rem 1rem;font-weight:800;box-shadow:0 12px 30px rgba(0,0,0,.55)}' +
    /* ordenação ameaças */
    '#cris-ordenar-ameacas{display:flex;gap:.45rem;justify-content:center;flex-wrap:wrap;margin:.6rem auto}' +
    '#cris-ordenar-ameacas button{background:transparent;color:#a99d88;border:1px solid #453d31;border-radius:3px;padding:.5rem .95rem;font-weight:700;min-height:44px;cursor:pointer;font-family:Barlow,Roboto,sans-serif;letter-spacing:.06em;text-transform:uppercase;font-size:.78rem}' +
    '#cris-ordenar-ameacas button.ativa{background:#ece5d8;color:#171310;border-color:#ece5d8}' +
    '@media (max-width:1022px){html,body{overflow-x:clip!important;max-width:100%!important}img,video{max-width:100%!important}' +
    '.open-header-button{position:fixed!important;top:.55rem!important;left:.55rem!important;z-index:99992;width:46px!important;height:46px!important;min-height:46px!important;max-height:46px!important;border-radius:14px;background:rgba(18,12,34,.94)!important;border:1px solid rgba(163,71,255,.55)!important;display:grid;place-items:center;box-shadow:0 10px 26px rgba(0,0,0,.55)}' +
    '.open-header-img{width:24px;height:24px;object-fit:contain}' +
    '.home-container .home-margin{width:auto!important;margin:0!important;padding:1rem 1rem 3rem!important;box-sizing:border-box}' +
    '.home-container .home-margin{padding-top:4.2rem!important}' +
    '.home-container .title{font-size:clamp(1.35rem,6vw,1.75rem)!important;overflow-wrap:anywhere}' +
    '.home-container .text{font-size:1rem!important;line-height:1.55}' +
    '.home-container .img{max-width:min(20rem,100%)!important;height:auto}' +
    '.home-container .catarse-button{width:min(14rem,100%)!important;min-height:44px}' +
    '.home-container .home-button{width:min(10rem,100%)!important;min-height:44px}' +
    '.cris-painel-agente{margin-top:4.4rem}}' +
    '@media (prefers-reduced-motion:reduce){.cris-skeleton i{animation:none}}';
  (document.head || document.documentElement).appendChild(st);

  /* ---------- erro visível ao salvar (401/403) ---------- */
  var ultimoErroSalvar = 0;
  window.addEventListener('cris-write-error', function (ev) {
    var status = ev.detail && ev.detail.status;
    if (Date.now() - ultimoErroSalvar < 4000) return;
    ultimoErroSalvar = Date.now();
    if (status === 401) toast94('⚠ Sessão expirada — não salvou. Entra de novo pra continuar.');
    else if (status === 403) toast94('⚠ Sem permissão pra salvar isso (conteúdo compartilhado é só do admin).');
    else if (status >= 500) toast94('⚠ O servidor falhou ao salvar. Tenta de novo.');
  });

  /* ---------- /perfil sem uid -> perfil logado; título por rota ---------- */
  function tituloRota() {
    var p = location.pathname;
    var mapa = [[/^\/agentes/, 'Agentes'], [/^\/novo-agente/, 'Novo agente'], [/^\/campanhas/, 'Campanhas'],
      [/^\/campanha\//, 'Campanha'], [/^\/escudo-do-mestre/, 'Escudo do Mestre'], [/^\/homebrews/, 'Homebrew'],
      [/^\/livros/, 'Livros'], [/^\/perfil/, 'Perfil'], [/^\/mesa-virtual/, 'Mesa Virtual'], [/^\/ameacas/, 'Ameaças']];
    for (var i = 0; i < mapa.length; i++) if (mapa[i][0].test(p)) { document.title = mapa[i][1] + ' · C.R.I.S.'; return; }
    if (p === '/') document.title = 'C.R.I.S. - Ordem Paranormal';
  }
  function perfilSemUid() {
    if (location.pathname !== '/perfil' && location.pathname !== '/perfil/') return;
    buscarSessao().then(function (u) {
      if (u && u.uid && (location.pathname === '/perfil' || location.pathname === '/perfil/')) {
        location.replace('/perfil/' + u.uid + location.search);
      }
    });
  }

  /* ---------- Esc fecha menu/modais; aria-labels ---------- */
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    var fecharBtn = document.querySelector('.close-header-button');
    var headerAberto = document.querySelector('.header:not(.header-closed),.nav-container');
    if (fecharBtn && fecharBtn.getClientRects().length && headerAberto && innerWidth <= 1022) { fecharBtn.click(); return; }
    ['cris-elemento-ov', 'cris-notif-ov'].forEach(function (id) {
      var ov = document.getElementById(id); if (ov) ov.remove();
    });
    var modal = document.querySelector('.modal-container .close-icon, [role=dialog] .close-icon');
    if (modal) modal.click();
  });
  function ariaLabels() {
    var hb = document.querySelector('.open-header-button');
    if (hb && !hb.getAttribute('aria-label')) hb.setAttribute('aria-label', 'Abrir menu');
    document.querySelectorAll('.close-icon').forEach(function (img) {
      var b = img.closest('button'); if (b && !b.getAttribute('aria-label')) b.setAttribute('aria-label', 'Fechar');
    });
    document.querySelectorAll('button:not([aria-label])').forEach(function (b) {
      var img = b.querySelector('img[alt]');
      if (img && !(b.innerText || '').trim()) b.setAttribute('aria-label', img.alt);
    });
    var app = document.getElementById('app');
    if (app && !app.getAttribute('role')) app.setAttribute('role', 'main');
  }

  /* ---------- drawer com nome/patente/elemento ---------- */
  var PATENTES = ['Sem patente', 'Mundano', 'Recruta', 'Operador', 'Agente Especial', 'Agente de Elite', 'Parceiro', 'Equipe'];
  var perfilCache = null;
  function drawerIdentidade() {
    var nav = document.querySelector('.header-content, .nav-container');
    if (window.innerWidth > 1022) {
      var idDesktop = document.querySelector('.cris-drawer-id');
      if (idDesktop) idDesktop.remove();
      return;
    }
    if (!nav || nav.querySelector('.cris-drawer-id') || !sessao) return;
    var box = document.createElement('div'); box.className = 'cris-drawer-id';
    box.innerHTML = '<img alt="" src="' + esc(sessao.photoURL || '/icon-192.png') + '"><div><b>' +
      esc(sessao.displayName || 'Agente') + '</b><small class="cris-drawer-sub">Agente da Ordem</small></div>';
    nav.insertBefore(box, nav.firstChild);
    if (!perfilCache) {
      perfilCache = apiFs('/api/fs/get', { path: 'users/' + sessao.uid }).then(function (d) {
        return d && d.doc && d.doc.data;
      }).catch(function () { return null; });
    }
    perfilCache.then(function (doc) {
      if (!doc) return;
      var sub = box.querySelector('.cris-drawer-sub');
      var partes = [PATENTES[Math.max(0, Math.min(7, Number(doc.tier) || 0))]];
      if (doc.afinidade || doc.elemento) partes.push(doc.afinidade || doc.elemento);
      if (sub) sub.textContent = partes.join(' · ');
      var img = box.querySelector('img');
      if (img && doc.pictureURL) img.src = doc.pictureURL;
      var nome = box.querySelector('b');
      if (nome && doc.name) nome.textContent = doc.name;
    });
  }

  /* ---------- imagem quebrada -> placeholder Ordem ---------- */
  document.addEventListener('error', function (ev) {
    var img = ev.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.crisFallback) return;
    img.dataset.crisFallback = '1';
    img.classList.add('cris-img-quebrada');
    if (!img.src.endsWith('/icon-192.png')) img.src = '/icon-192.png';
    img.alt = '';
  }, true);

  /* Insercao segura de painel proprio (v99): NUNCA querySelector(
   * '.main-content, #app') — #app e ancestral e vem primeiro no documento,
   * entao o painel entrava como primeiro filho do #app, ACIMA da navbar,
   * empurrando a pagina (navbar no meio da tela) e como no estranho dentro
   * da arvore do Vue (risco de conteudo sumir num re-render). Painel entra
   * ABAIXO do header, como irmao do conteudo da rota. */
  function inserirAbaixoDoHeader(el) {
    var main = document.querySelector('.main-content');
    if (main && main.parentElement) { main.parentElement.insertBefore(el, main); return true; }
    var home = document.querySelector('.home-container');
    if (home && home.parentElement) { home.parentElement.insertBefore(el, home); return true; }
    var header = document.querySelector('.header');
    var caixa = header && header.parentElement && header.parentElement.parentElement;
    if (caixa && header.parentElement.nextSibling) {
      caixa.insertBefore(el, header.parentElement.nextSibling); return true;
    }
    return false;
  }

  /* ---------- Mesa do Agente no menu (v104) ----------
   * Antes o painel morava na home logada e escondia a pagina inicial
   * inteira (glitch de troca de pagina). Agora a home volta a ser so
   * pagina inicial e os atalhos Continuar/Ultima campanha/Mesa Virtual
   * vivem onde navegacao mora: no drawer mobile, logo abaixo do bloco
   * de identidade e acima dos links; no desktop, no topo do menu de
   * perfil (dropdown do avatar), que e o equivalente do drawer. */
  var painelMenuUid = '';
  var painelMenuHtml = '';
  function painelMenuLinha(href, icone, rotulo, nome, extra) {
    return '<a class="cris-mesa-linha" href="' + esc(href) + '">' +
      '<span class="cris-mesa-icone" aria-hidden="true">' + icone + '</span>' +
      '<span class="cris-mesa-txt"><small>' + esc(rotulo) + '</small><strong>' + esc(nome) + '</strong></span>' +
      (extra ? '<span class="cris-mesa-pv">' + esc(extra) + '</span>' : '') +
      '<span class="cris-mesa-seta" aria-hidden="true">›</span></a>';
  }
  function painelMenuMontar() {
    var wrap = document.createElement('section');
    wrap.className = 'cris-painel-agente cris-painel-menu'; wrap.id = 'cris-painel-agente';
    wrap.setAttribute('aria-label', 'Mesa do agente');
    wrap.innerHTML = '<div class="cris-mesa-rotulo"><span>Mesa do agente</span><b>Continuar</b></div>' +
      '<div class="cris-painel-extra">' +
      (painelMenuHtml || '<div class="cris-mesa-vazio">Carregando seu último registro…</div>') + '</div>';
    return wrap;
  }
  function painelMenu() {
    if (!sessao || !document.body) return;
    var existente = document.getElementById('cris-painel-agente');
    /* alvo: drawer mobile (abaixo da identidade) ou dropdown de perfil */
    var alvo = null, referencia = null;
    if (window.innerWidth <= 1022) {
      var nav = document.querySelector('.header-content, .nav-container');
      if (nav) {
        alvo = nav;
        var idBox = nav.querySelector('.cris-drawer-id');
        referencia = idBox ? idBox.nextSibling : nav.firstChild;
      }
    } else {
      var drop = document.querySelector('.dropdown-container');
      if (drop) { alvo = drop; referencia = drop.firstChild; }
    }
    if (!alvo) { if (existente) existente.remove(); return; }
    if (existente && existente.parentElement === alvo) return;
    if (existente) existente.remove();
    var wrap = painelMenuMontar();
    alvo.insertBefore(wrap, referencia);
    if (painelMenuUid === sessao.uid) return;
    painelMenuUid = sessao.uid;
    Promise.all([
      apiFs('/api/fs/query', { collection: 'characters', filters: [{ field: 'uid', op: '==', value: sessao.uid }] }).catch(function () { return {}; }),
      apiFs('/api/fs/query', { collection: 'campaigns', filters: [{ field: 'uid', op: '==', value: sessao.uid }] }).catch(function () { return {}; })
    ]).then(function (rs) {
      var agentes = (rs[0].docs || []).map(function (d) { return Object.assign({ id: d.id }, d.data); });
      var camps = (rs[1].docs || []).map(function (d) { return Object.assign({ id: d.id }, d.data); });
      var favs = [], recentes = [];
      try {
        favs = JSON.parse(localStorage.getItem('cris-fav-' + sessao.uid) || '[]');
        recentes = JSON.parse(localStorage.getItem('cris-recentes-' + sessao.uid) || '[]');
      } catch (e) {}
      var html = '';
      if (agentes.length) {
        var a = agentes[agentes.length - 1];
        html += painelMenuLinha('/agente/' + a.id, '✦', 'Continuar', a.name || 'agente sem nome',
          a.currentPv != null ? 'PV ' + a.currentPv + '/' + (a.maxPv || '?') : '');
      }
      if (camps.length) {
        var c = camps[camps.length - 1];
        html += painelMenuLinha('/campanha/' + c.id, '▦', 'Última campanha', c.name || 'sem nome', '');
        html += painelMenuLinha('/mesa-virtual/' + c.id, '⬡', 'Entrar', 'Mesa Virtual', '');
      }
      var lista = favs.concat(recentes).slice(0, 6);
      if (lista.length) {
        html += '<div class="cris-mesa-favs"><small>Favoritos e recentes</small><div>' +
          lista.map(function (x) { return '<a href="' + esc(x.rota || '#') + '">' + esc(x.nome || x.rota || '') + '</a>'; }).join('') + '</div></div>';
      }
      if (!html) {
        html = painelMenuLinha('/novo-agente', '✦', 'Nenhum agente ainda', 'Criar o primeiro', '');
      }
      painelMenuHtml = html;
      var extra = document.querySelector('#cris-painel-agente .cris-painel-extra');
      if (extra) extra.innerHTML = html;
    });
  }

  /* ---------- skeleton em rota vazia (sem vazio falso) ---------- */
  var rotaDesde = Date.now(), rotaAtual = location.pathname;
  function skeleton() {
    if (location.pathname !== rotaAtual) { rotaAtual = location.pathname; rotaDesde = Date.now(); }
    var app = document.getElementById('app');
    var sk = document.getElementById('cris-skeleton');
    var vazio = app && (app.innerText || '').trim().length < 30;
    if (vazio && Date.now() - rotaDesde > 900 && !sk && document.body) {
      sk = document.createElement('div'); sk.id = 'cris-skeleton'; sk.className = 'cris-skeleton';
      sk.setAttribute('role', 'status'); sk.setAttribute('aria-label', 'Carregando');
      sk.innerHTML = '<i style="width:55%"></i><i></i><i style="width:80%"></i><i style="width:65%"></i>';
      sk.style.cssText = 'position:fixed;left:0;right:0;top:96px;z-index:99989;pointer-events:none';
      document.body.appendChild(sk);
    } else if ((!vazio || Date.now() - rotaDesde > 12000) && sk) sk.remove();
  }

  /* ---------- homebrew compartilhado: esconder Editar/Deletar ---------- */
  var HB_COLECOES = { ameacas: 'homebrewCreatures', habilidade: 'homebrewPowers', ritual: 'homebrewRituals', item: 'homebrewItems' };
  var hbCache = {};
  function esconderEdicaoHomebrew() {
    if (!sessao || sessao.admin) return;
    var m = location.pathname.match(/^\/homebrews\/(ameacas|habilidade|ritual|item)\/([^/]+)/);
    function aplicar(podeEditar) {
      if (podeEditar) return;
      document.querySelectorAll('button,a').forEach(function (b) {
        var t = (b.innerText || '').trim().toLowerCase();
        if (/^(editar|deletar|excluir|remover)$/.test(t) || b.classList.contains('edit-button') || b.classList.contains('delete-button')) {
          b.style.display = 'none'; b.dataset.crisOculto = '1';
        }
      });
      document.querySelectorAll('.settings-button,.settings-container').forEach(function (b) { b.style.display = 'none'; });
    }
    if (m) {
      var chave = HB_COLECOES[m[1]] + '/' + m[2];
      if (!(chave in hbCache)) {
        hbCache[chave] = null;
        apiFs('/api/fs/get', { path: chave }).then(function (d) {
          var doc = d && d.doc && d.doc.data;
          hbCache[chave] = !!(doc && doc.uid === sessao.uid && doc.shared !== true);
        }).catch(function () { hbCache[chave] = false; });
      }
      if (hbCache[chave] === false) aplicar(false);
      return;
    }
    if (/^\/homebrews\/?$/.test(location.pathname)) {
      /* lista: card cujo nome é de doc compartilhado perde a engrenagem */
      if (!hbCache.__nomes) {
        hbCache.__nomes = new Set();
        Object.values(HB_COLECOES).forEach(function (col) {
          apiFs('/api/fs/query', { collection: col, filters: [{ field: 'uid', op: '==', value: sessao.uid }] })
            .then(function (d) {
              (d.docs || []).forEach(function (doc) {
                if (doc.data && (doc.data.shared === true || doc.data.uid === 'livros-ordem')) {
                  hbCache.__nomes.add(String(doc.data.name || '').trim().toLowerCase());
                }
              });
            }).catch(function () {});
        });
      }
      document.querySelectorAll('.card').forEach(function (card) {
        var nome = (card.querySelector('.name,.title,h3,h2') || {}).textContent || '';
        if (hbCache.__nomes.has(nome.trim().toLowerCase())) {
          card.querySelectorAll('.settings-button,.settings-container,.edit-button,.delete-button').forEach(function (b) { b.style.display = 'none'; });
        }
      });
    }
  }

  /* ---------- autor do detalhe = livro-fonte ---------- */
  function autorLivroFonte() {
    document.querySelectorAll('.card,.content').forEach(function (el) {
      if (el.dataset.crisAutor) return;
      var texto = el.innerText || '';
      if (!/Autor(?:a)?:?\s*[^\n]{2,60}/i.test(texto) || !/livros-ordem|compartilhad/i.test(texto)) return;
      el.dataset.crisAutor = '1';
      /* troca so o no de texto: innerHTML= recriava todos os filhos e
       * quebrava as referencias do Vue (conteudo sumia num re-render). */
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var no;
      while ((no = walker.nextNode())) {
        if (/Autor(?:a)?:?\s*\S/i.test(no.nodeValue)) {
          no.nodeValue = no.nodeValue.replace(/Autor(?:a)?:?\s*[^\n]{2,60}/i,
            'Fonte: livro da Ordem (conteúdo compartilhado)');
          break;
        }
      }
    });
  }

  /* ---------- empty state com limpar filtros ---------- */
  function emptyComLimpar() {
    document.querySelectorAll('div,p,h3').forEach(function (el) {
      if (el.dataset.crisEmpty || el.children.length > 2) return;
      var t = (el.innerText || '').trim();
      if (/^(nenhum|nenhuma|nada encontrado|sem resultados)/i.test(t) && t.length < 90 && !el.closest('#cris-painel-agente,.cris-painel-card,#cm-modulos-aba,#cris-mesa-painel,[data-cris-empty]') && document.querySelector('input[type=search],input[placeholder*=usca i],input[placeholder*=iltr i]')) {
        el.dataset.crisEmpty = '1';
        var btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = 'Limpar busca e filtros';
        btn.style.cssText = 'display:block;margin:.7rem auto;background:transparent;color:#ece5d8;border:1px solid #453d31;border-radius:3px;padding:.6rem 1.1rem;font-weight:800;min-height:48px;cursor:pointer';
        btn.addEventListener('click', function () {
          document.querySelectorAll('input[type=search],input[placeholder*=usca i],input[placeholder*=iltr i]').forEach(function (i) {
            i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
          });
          document.querySelectorAll('select').forEach(function (s) { s.selectedIndex = 0; s.dispatchEvent(new Event('change', { bubbles: true })); });
        });
        if (el.parentNode) el.parentNode.insertBefore(btn, el.nextSibling);
      }
    });
  }

  /* ---------- ficha do dono somente-leitura: watchdog ---------- */
  var fichaWatchdog = {};
  function fichaDonoWatchdog() {
    var m = location.pathname.match(/^\/agente\/([^/]+)/);
    if (!m || !sessao) return;
    var id = m[1];
    var disabled = document.querySelectorAll('.sheet-input[disabled]').length;
    if (!disabled || fichaWatchdog[id]) return;
    fichaWatchdog[id] = 'checando';
    apiFs('/api/fs/get', { path: 'characters/' + id }).then(function (d) {
      var doc = d && d.doc && d.doc.data;
      if (!doc || doc.uid !== sessao.uid) { fichaWatchdog[id] = 'nao-dono'; return; }
      setTimeout(function () {
        if (location.pathname.indexOf('/agente/' + id) !== 0) return;
        if (!document.querySelectorAll('.sheet-input[disabled]').length) return;
        var chave = 'cris-ficha-reload-' + id;
        try {
          if (sessionStorage.getItem(chave)) return;
          sessionStorage.setItem(chave, '1');
        } catch (e) {}
        location.reload();
      }, 3500);
    }).catch(function () { fichaWatchdog[id] = ''; });
  }

  /* ---------- cards de agente: mini PV/SAN/NEX/patente + busca ---------- */
  var agentesInfo = null;
  function cardsAgente() {
    if (!/^\/agentes\/?$/.test(location.pathname) || !sessao) return;
    if (!document.querySelector('.cris-busca-agentes') && document.body) {
      var busca = document.createElement('input');
      busca.className = 'cris-busca-agentes'; busca.type = 'search';
      busca.placeholder = 'Buscar agente pelo nome…'; busca.setAttribute('aria-label', 'Buscar agente');
      busca.addEventListener('input', function () {
        var q = busca.value.trim().toLowerCase();
        document.querySelectorAll('.card').forEach(function (card) {
          card.style.display = !q || (card.innerText || '').toLowerCase().includes(q) ? '' : 'none';
        });
      });
      if (!inserirAbaixoDoHeader(busca)) return;
    }
    if (!agentesInfo) {
      agentesInfo = {};
      apiFs('/api/fs/query', { collection: 'characters', filters: [{ field: 'uid', op: '==', value: sessao.uid }] })
        .then(function (d) {
          (d.docs || []).forEach(function (doc) { agentesInfo[String((doc.data || {}).name || '').trim().toLowerCase()] = doc.data; });
        }).catch(function () {});
      return;
    }
    document.querySelectorAll('.card:has(> .card-content > .register-date)').forEach(function (card) {
      card.classList.add('cris-agent-card');
      if (card.querySelector('.cris-card-extra')) return;
      var nome = ((card.querySelector('.name') || {}).textContent || '').trim().toLowerCase();
      var a = agentesInfo[nome]; if (!a) return;
      var extra = document.createElement('div'); extra.className = 'cris-card-extra';
      var barra = function (atual, max, tipo) {
        var F = (window.CrisBarrasFicha && window.CrisBarrasFicha.TIPOS[tipo]) ||
          { cor: '#9e1420', cor2: '#c1272d', icone: '' };
        var pct = max > 0 ? Math.max(0, Math.min(100, (Number(atual) || 0) / max * 100)) : 0;
        var runas = '<svg class="cris-runas" viewBox="0 0 100 100" aria-hidden="true"><text><textPath href="#cris-runas-circulo" textLength="274" lengthAdjust="spacingAndGlyphs">ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ</textPath></text></svg>';
        return '<div class="cris-barra-card" data-tipo="' + tipo + '">' +
          '<div class="cris-barra-topo"><b>' + tipo + '</b></div>' +
          '<span class="cris-medalhao-card" style="background:radial-gradient(circle at 38% 30%,' + F.cor2 + ',' + F.cor + ' 72%)">' + runas + F.icone + '</span>' +
          '<div class="cris-mini-barra" role="meter" aria-label="' + tipo + ' ' + (atual || 0) + ' de ' + (max || 0) + '">' +
          '<i style="width:' + pct + '%;background:linear-gradient(180deg,' + F.cor2 + ',' + F.cor + ' 55%,' + F.cor + ')"></i>' +
          '<span class="cris-barra-valor"><span class="cris-seta" aria-hidden="true">&lsaquo;</span><b>' + (atual || 0) + '/' + (max || 0) + '</b><span class="cris-seta" aria-hidden="true">&rsaquo;</span></span></div></div>';
      };
      extra.innerHTML = barra(a.currentPv, a.maxPv, 'VIDA') + barra(a.currentSan, a.maxSan, 'SANIDADE') + barra(a.currentPe, a.maxPe, 'ESFORÇO') +
        '<span class="cris-card-meta"><span>NEX ' + esc(a.nex || a.nexString || '—') + '</span>' +
        (a.patent ? '<span>' + esc(a.patent) + '</span>' : '') +
        (a.backgroundName ? '<span>' + esc(a.backgroundName) + '</span>' : '') + '</span>';
      card.classList.add('cris-agent-card');
      var conteudo = card.querySelector('.card-content') || card;
      var btnFicha = conteudo.querySelector('.sheet-button-container');
      if (btnFicha) conteudo.insertBefore(extra, btnFicha); else conteudo.appendChild(extra);
    });
  }

  /* ---------- exportar ficha JSON (gear da lista + ficha) ---------- */
  function exportarJson(id) {
    apiFs('/api/fs/get', { path: 'characters/' + id }).then(function (d) {
      var doc = d && d.doc && d.doc.data;
      if (!doc) { toast94('Não achei a ficha pra exportar.'); return; }
      var blob = new Blob([JSON.stringify(Object.assign({ id: id }, doc), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ficha-' + String(doc.name || id).replace(/[^\w-]+/g, '-').toLowerCase() + '.json';
      a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast94('Ficha exportada em JSON ✓');
    }).catch(function () { toast94('Não consegui exportar a ficha.'); });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button,a');
    if (!b) return;
    var t = (b.innerText || '').trim().toLowerCase();
    if (t !== 'exportar' && t !== 'exportar json') return;
    var m = location.pathname.match(/^\/agente\/([^/]+)/);
    if (m) { ev.preventDefault(); exportarJson(m[1]); }
  }, true);
  function botaoExportarFicha() {
    var m = location.pathname.match(/^\/agente\/([^/]+)/);
    if (!m || document.getElementById('cris-exportar-ficha')) return;
    var tools = document.querySelector('.sheet-tools-container');
    if (!tools) return;
    var b = document.createElement('button');
    b.id = 'cris-exportar-ficha'; b.type = 'button'; b.textContent = 'Exportar JSON';
    b.style.cssText = 'background:#17102a;color:#e9d5ff;border:1px solid #4c2a86;border-radius:999px;padding:.5rem .9rem;font-weight:800;min-height:40px;cursor:pointer;margin:.3rem';
    b.addEventListener('click', function () { exportarJson(m[1]); });
    tools.appendChild(b);
  }

  /* ---------- novo agente: contador de pontos + validação ---------- */
  function novoAgente() {
    if (!/^\/novo-agente/.test(location.pathname)) return;
    var inputs = document.querySelectorAll('input[type=number]');
    var attrs = Array.prototype.filter.call(inputs, function (i) {
      var v = Number(i.value); return v >= 0 && v <= 9 && i.getClientRects().length;
    }).slice(0, 5);
    if (attrs.length === 5) {
      var soma = attrs.reduce(function (s, i) { return s + (Number(i.value) || 0); }, 0);
      var restantes = 9 - soma;
      var box = document.getElementById('cris-pontos-atributos');
      if (!box) { box = document.createElement('div'); box.id = 'cris-pontos-atributos'; document.body.appendChild(box); }
      box.textContent = restantes > 0 ? 'Pontos de atributo restantes: ' + restantes
        : restantes === 0 ? 'Atributos completos ✓ (9 pontos distribuídos)'
        : '⚠ ' + (-restantes) + ' ponto(s) acima do limite';
      box.style.borderColor = restantes < 0 ? '#c81e3a' : '#a347ff';
    }
  }
  document.addEventListener('click', function (ev) {
    if (!/^\/novo-agente/.test(location.pathname)) return;
    var b = ev.target.closest && ev.target.closest('button');
    if (!b || !/finalizar|criar agente|concluir/i.test(b.innerText || '')) return;
    var nomeInput = Array.prototype.find.call(document.querySelectorAll('input[type=text],input:not([type])'), function (i) {
      return /nome/i.test(i.placeholder || '') && i.getClientRects().length;
    });
    if (nomeInput && !nomeInput.value.trim()) {
      ev.preventDefault(); ev.stopPropagation();
      toast94('⚠ Dá um nome pro agente antes de finalizar.');
      nomeInput.focus();
    }
  }, true);

  /* ---------- campanha: hero + cards com barras; escudo título/empty ---------- */
  var campanhaInfo = {};
  function campanhaHero() {
    var m = location.pathname.match(/^\/campanha\/([^/]+)$/);
    var escudo = location.pathname.match(/^\/escudo-do-mestre\/([^/]+)/);
    var id = (m || escudo || [])[1];
    if (!id || id === 'entrar' || id === 'adicionar-agente') return;
    if (!campanhaInfo[id]) {
      campanhaInfo[id] = 'buscando';
      Promise.all([
        apiFs('/api/fs/get', { path: 'campaigns/' + id }).catch(function () { return {}; }),
        apiFs('/api/fs/query', { collection: 'characters', filters: [{ field: 'campaignDocId', op: '==', value: id }] }).catch(function () { return {}; })
      ]).then(function (rs) {
        campanhaInfo[id] = {
          camp: rs[0] && rs[0].doc && rs[0].doc.data,
          agentes: (rs[1].docs || []).map(function (d) { return Object.assign({ id: d.id }, d.data); })
        };
      });
      return;
    }
    var info = campanhaInfo[id];
    if (info === 'buscando' || !info.camp) return;
    if (escudo && !document.querySelector('.cris-escudo-titulo')) {
      var h = document.createElement('h2'); h.className = 'cris-escudo-titulo';
      h.textContent = 'Escudo do Mestre · ' + (info.camp.name || 'Campanha');
      inserirAbaixoDoHeader(h);
    }
    if (escudo && /AGENTES/i.test(document.body.innerText || '') &&
        !document.querySelector('.master-screen-chars-container') &&
        !document.querySelector('.cris-escudo-vazio') && info.agentes.length === 0) {
      var vazio = document.createElement('div'); vazio.className = 'cris-escudo-vazio cris-painel-card';
      vazio.style.cssText = 'max-width:640px;margin:1rem auto;text-align:center';
      vazio.innerHTML = '<h2>Nenhum agente na campanha ainda</h2><p style="color:#cbb8ff">Adiciona agentes na página da campanha pra eles aparecerem aqui no escudo.</p>' +
        '<div class="cris-atalhos" style="justify-content:center"><a href="/campanha/' + esc(id) + '">Ir pra campanha</a></div>';
      var alvoV = document.querySelector('.tab-content-container, .screen-master-content, .main-content');
      if (alvoV) alvoV.appendChild(vazio);
    }
    /* v99: sem "hero" na campanha — a pagina ja tem nome, capa, descricao,
     * botao Mesa Virtual e Escudo do Mestre. O hero duplicava titulo/botoes,
     * entrava atrasado acima da navbar empurrando tudo e era um no estranho
     * na arvore do Vue. Limpa o de sessoes antigas e mantem so as barras. */
    var heroVelho = document.getElementById('cris-campanha-hero');
    if (heroVelho) heroVelho.remove();
    /* barras nos cards de agente da campanha */
    document.querySelectorAll('.card:has(> .card-content > .register-date)').forEach(function (card) {
      card.classList.add('cris-agent-card');
      if (card.querySelector('.cris-card-extra')) return;
      var nome = ((card.querySelector('.name') || {}).textContent || '').trim().toLowerCase();
      var a = info.agentes.find(function (x) { return String(x.name || '').trim().toLowerCase() === nome; });
      if (!a) return;
      var extra = document.createElement('div'); extra.className = 'cris-card-extra';
      var barra = function (atual, max, tipo) {
        var F = (window.CrisBarrasFicha && window.CrisBarrasFicha.TIPOS[tipo]) ||
          { cor: '#9e1420', cor2: '#c1272d', icone: '' };
        var pct = max > 0 ? Math.max(0, Math.min(100, (Number(atual) || 0) / max * 100)) : 0;
        var runas = '<svg class="cris-runas" viewBox="0 0 100 100" aria-hidden="true"><text><textPath href="#cris-runas-circulo" textLength="274" lengthAdjust="spacingAndGlyphs">ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ</textPath></text></svg>';
        return '<div class="cris-barra-card" data-tipo="' + tipo + '">' +
          '<div class="cris-barra-topo"><b>' + tipo + '</b></div>' +
          '<span class="cris-medalhao-card" style="background:radial-gradient(circle at 38% 30%,' + F.cor2 + ',' + F.cor + ' 72%)">' + runas + F.icone + '</span>' +
          '<div class="cris-mini-barra" role="meter" aria-label="' + tipo + ' ' + (atual || 0) + ' de ' + (max || 0) + '">' +
          '<i style="width:' + pct + '%;background:linear-gradient(180deg,' + F.cor2 + ',' + F.cor + ' 55%,' + F.cor + ')"></i>' +
          '<span class="cris-barra-valor"><span class="cris-seta" aria-hidden="true">&lsaquo;</span><b>' + (atual || 0) + '/' + (max || 0) + '</b><span class="cris-seta" aria-hidden="true">&rsaquo;</span></span></div></div>';
      };
      extra.innerHTML = barra(a.currentPv, a.maxPv, 'VIDA') + barra(a.currentSan, a.maxSan, 'SANIDADE') + barra(a.currentPe, a.maxPe, 'ESFORÇO') +
        '<span class="cris-card-meta"><span>NEX ' + esc(a.nex || '—') + '</span>' +
        (a.player ? '<span>' + esc(a.player) + '</span>' : '') + '</span>';
      card.classList.add('cris-agent-card');
      var conteudoCamp = card.querySelector('.card-content') || card;
      var btnFichaCamp = conteudoCamp.querySelector('.sheet-button-container');
      if (btnFichaCamp) conteudoCamp.insertBefore(extra, btnFichaCamp); else conteudoCamp.appendChild(extra);
    });
  }

  /* ---------- ameaças: ordenação VD/nome ---------- */
  function ordenarAmeacas() {
    if (!/ameacas|creatures/i.test(location.pathname)) return;
    if (document.getElementById('cris-ordenar-ameacas')) return;
    var cards = document.querySelectorAll('.card');
    if (cards.length < 3) return;
    var pai = cards[0].parentElement; if (!pai) return;
    var box = document.createElement('div'); box.id = 'cris-ordenar-ameacas';
    box.innerHTML = '<button type="button" data-ord="nome">Ordenar: nome</button><button type="button" data-ord="vd">Ordenar: VD</button>';
    pai.parentElement.insertBefore(box, pai);
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      box.querySelectorAll('button').forEach(function (x) { x.classList.toggle('ativa', x === b); });
      var lista = Array.prototype.slice.call(pai.querySelectorAll(':scope > .card, :scope > div'));
      lista.sort(function (a, b2) {
        if (b.dataset.ord === 'vd') {
          var vd = function (el) { var mm = (el.innerText || '').match(/VD\s*([\d.,/]+)/i); return mm ? parseFloat(mm[1].replace(',', '.')) || 0 : 0; };
          return vd(a) - vd(b2);
        }
        return (a.innerText || '').localeCompare(b2.innerText || '', 'pt-BR');
      });
      lista.forEach(function (el) { pai.appendChild(el); });
    });
  }

  /* ---------- perfil: trocar senha ---------- */
  function trocarSenhaPerfil() {
    if (!/^\/perfil\//.test(location.pathname) || !sessao) return;
    var uidRota = location.pathname.split('/')[2];
    if (uidRota !== sessao.uid || document.getElementById('cris-trocar-senha')) return;
    var box = document.createElement('div'); box.id = 'cris-trocar-senha';
    box.style.cssText = 'margin:1rem auto;max-width:520px;padding:0 16px;text-align:center';
    box.innerHTML = '<button type="button" style="background:#17102a;color:#e9d5ff;border:1px solid #4c2a86;border-radius:10px;padding:12px 20px;font-weight:700;cursor:pointer;width:100%;min-height:48px">Trocar senha da conta</button>';
    box.querySelector('button').addEventListener('click', function () {
      var atual = prompt('Senha atual da conta:'); if (atual === null) return;
      var nova = prompt('Nova senha (mínimo 4 caracteres):'); if (nova === null) return;
      if (nova.length < 4) { toast94('⚠ Senha muito curta: mínimo 4 caracteres.'); return; }
      fetch('/api/auth/change-password', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: atual, newPassword: nova }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          toast94(res.ok ? 'Senha trocada ✓' : res.d.error === 'wrong-password' ? '⚠ Senha atual errada.' : '⚠ Não consegui trocar a senha.');
        }).catch(function () { toast94('⚠ Não consegui trocar a senha.'); });
    });
    var del = document.getElementById('cris-delete-account');
    if (del && del.parentElement) del.parentElement.insertBefore(box, del);
    else if (document.body) document.body.appendChild(box);
  }

  /* ---------- módulos: favoritos/recentes ---------- */
  var modulosOrdenadosNestaAbertura = false;
  function modulosFavoritos() {
    var aba = document.getElementById('cm-modulos-aba');
    if (!aba || !aba.classList.contains('aberta')) { modulosOrdenadosNestaAbertura = false; return; }
    aba.querySelectorAll('details.cm-sec').forEach(function (d) {
      var titulo = d.getAttribute('data-titulo') || (d.querySelector('summary') || {}).textContent || '';
      titulo = titulo.trim(); if (!titulo) return;
      if (!d.dataset.cat) {
        var cat = (d.querySelector('.cm-sec-cat') || {}).textContent || '';
        d.dataset.cat = cat.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      }
      var summary = d.querySelector('summary');
      if (summary && !summary.querySelector('.cris-fav-mod')) {
        var favs = [];
        try { favs = JSON.parse(localStorage.getItem('cris-mod-fav') || '[]'); } catch (e) {}
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cris-fav-mod';
        b.textContent = favs.includes(titulo) ? '★' : '☆';
        b.setAttribute('aria-label', 'Favoritar módulo ' + titulo);
        b.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          var lista = [];
          try { lista = JSON.parse(localStorage.getItem('cris-mod-fav') || '[]'); } catch (e) {}
          lista = lista.includes(titulo) ? lista.filter(function (x) { return x !== titulo; }) : lista.concat([titulo]);
          try { localStorage.setItem('cris-mod-fav', JSON.stringify(lista)); } catch (e) {}
          b.textContent = lista.includes(titulo) ? '★' : '☆';
          /* sem reordenar na hora: o card pularia de lugar na frente da pessoa;
             favorito/recente só ordena na próxima abertura da aba (v97) */
        });
        summary.appendChild(b);
      }
      if (!d.dataset.crisRecente) {
        d.dataset.crisRecente = '1';
        d.addEventListener('toggle', function () {
          if (!d.open) return;
          try {
            var rec = JSON.parse(localStorage.getItem('cris-mod-recentes') || '[]').filter(function (x) { return x !== titulo; });
            rec.unshift(titulo);
            localStorage.setItem('cris-mod-recentes', JSON.stringify(rec.slice(0, 8)));
          } catch (e) {}
        });
      }
    });
    /* ordena favoritos/recentes uma vez por abertura; o tick de 1,4s reordenando
       fazia o módulo recém-aberto pular pro topo e quebrar a grade (v97) */
    if (!modulosOrdenadosNestaAbertura) {
      modulosOrdenadosNestaAbertura = true;
      ordenarModulosFav();
    }
  }
  var ordenandoMod = false;
  function ordenarModulosFav() {
    if (ordenandoMod) return;
    var corpo = document.querySelector('#cm-modulos-aba .cm-modulos');
    if (!corpo) return;
    var favs = [], rec = [];
    try {
      favs = JSON.parse(localStorage.getItem('cris-mod-fav') || '[]');
      rec = JSON.parse(localStorage.getItem('cris-mod-recentes') || '[]');
    } catch (e) {}
    if (!favs.length && !rec.length) return;
    var secs = Array.prototype.slice.call(corpo.querySelectorAll(':scope > details.cm-sec'));
    if (secs.length < 2) return;
    var peso = function (d) {
      var t = (d.getAttribute('data-titulo') || '').trim();
      if (favs.includes(t)) return 0;
      var i = rec.indexOf(t); return i >= 0 ? 1 + i / 100 : 2;
    };
    var ordenadas = secs.slice().sort(function (a, b) { return peso(a) - peso(b); });
    if (ordenadas.every(function (d, i) { return d === secs[i]; })) return;
    ordenandoMod = true;
    ordenadas.forEach(function (d) { corpo.appendChild(d); });
    setTimeout(function () { ordenandoMod = false; }, 50);
  }

  /* ---------- busca PDF: sem e-mails no snippet ---------- */
  function limparSnippetsPdf() {
    document.querySelectorAll('#cris-livros .cl-pb-item, #cris-livros li').forEach(function (li) {
      if (li.dataset.crisLimpo) return;
      if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(li.innerText || '')) {
        li.dataset.crisLimpo = '1';
        li.innerHTML = li.innerHTML.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail oculto]');
      }
    });
  }

  /* mesa de nao-membro: mensagem clara em vez de spinner infinito */
  var mesaAcessoChecado = {};
  function mesaNaoMembro() {
    var m = location.pathname.match(/^\/mesa-virtual\/([^/]+)/);
    if (!m || !sessao || mesaAcessoChecado[m[1]]) return;
    mesaAcessoChecado[m[1]] = 'checando';
    apiFs('/api/fs/get', { path: 'campaigns/' + m[1] }).then(function (d) {
      var camp = d && d.doc && d.doc.data;
      var membros = [].concat(camp && camp.players || [], camp && camp.members || []);
      var membro = camp && (camp.uid === sessao.uid || camp.ownerId === sessao.uid || membros.indexOf(sessao.uid) >= 0);
      mesaAcessoChecado[m[1]] = membro ? 'membro' : 'fora';
      if (membro) return;
      setTimeout(function () {
        if (location.pathname.indexOf('/mesa-virtual/' + m[1]) !== 0) return;
        if (document.querySelector('.map-img,.virtual-table-container .token-component')) return;
        var load = document.getElementById('cris-mesa-loading'); if (load) load.style.display = 'none';
        if (document.getElementById('cris-mesa-sem-acesso')) return;
        var ov = document.createElement('div'); ov.id = 'cris-mesa-sem-acesso';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100004;display:flex;align-items:center;justify-content:center;padding:1.2rem;background:radial-gradient(90% 70% at 50% 0%,#1b1813,#0d0b09 70%);color:#ece5d8;text-align:center';
        ov.innerHTML = '<div style="max-width:440px"><h2 style="font-family:Georgia,serif;letter-spacing:.05em">' +
          (camp ? 'Você ainda não entrou nesta campanha' : 'Campanha não encontrada') + '</h2>' +
          '<p style="color:#a99d88;line-height:1.55">' + (camp
            ? 'A mesa é só pra quem já entrou pelo convite do mestre. Pede o link de convite pra ele e entra por lá — depois a mesa abre normal.'
            : 'Confere se o link da mesa está certo ou pede um novo pro mestre.') + '</p>' +
          '<div class="cris-atalhos" style="justify-content:center"><a href="/campanhas">Minhas campanhas</a>' +
          (camp ? '<a href="/campanha/' + esc(m[1]) + '">Página da campanha</a>' : '') + '</div></div>';
        document.body.appendChild(ov);
      }, 2500);
    }).catch(function () { mesaAcessoChecado[m[1]] = ''; });
  }

  /* Watchdog da campanha em branco (P0 video 25/12: conteudo some, so
   * navbar/painel): se a rota da campanha ja mostrou conteudo e o miolo
   * some (ou nunca aparece), recarrega UMA vez por campanha a cada 60s.
   * A causa estrutural (no estranho no #app + innerHTML) foi removida
   * acima; isto e a rede de seguranca pra qualquer re-render quebrado. */
  var campanhaVista = '', campanhaBrancoDesde = 0, campanhaDesde = 0, campanhaRota = '';
  function watchdogCampanha() {
    var m = location.pathname.match(/^\/campanha\/([^/]+)$/);
    if (!m || m[1] === 'entrar' || m[1] === 'adicionar-agente') {
      campanhaVista = ''; campanhaBrancoDesde = 0; campanhaDesde = 0; campanhaRota = ''; return;
    }
    if (campanhaRota !== m[1]) { campanhaRota = m[1]; campanhaDesde = Date.now(); campanhaBrancoDesde = 0; }
    var main = document.querySelector('.main-content');
    var temConteudo = !!(main && (main.innerText || '').trim().length > 40 &&
      document.querySelector('.campaign-name,.cards-container,.no-agents-container'));
    if (temConteudo) { campanhaVista = m[1]; campanhaBrancoDesde = 0; return; }
    var carregando = !!document.querySelector('.loading-container');
    var sumiu = campanhaVista === m[1] && !carregando;
    var nuncaVeio = !campanhaVista && Date.now() - campanhaDesde > 14000 && !carregando;
    if (!sumiu && !nuncaVeio) { campanhaBrancoDesde = 0; return; }
    if (!campanhaBrancoDesde) { campanhaBrancoDesde = Date.now(); return; }
    if (Date.now() - campanhaBrancoDesde < 2800) return;
    var chave = 'cris-campanha-branco-' + m[1];
    try {
      var ultimo = Number(sessionStorage.getItem(chave)) || 0;
      if (Date.now() - ultimo < 60000) return;
      sessionStorage.setItem(chave, String(Date.now()));
    } catch (e) {}
    if (window.CRIS && CRIS.log) CRIS.log('campanha-branco', (sumiu ? 'sumiu' : 'nunca-veio') + ' ' + m[1]);
    location.reload();
  }

  function tick94() {
    watchdogCampanha();
    tituloRota(); perfilSemUid(); ariaLabels(); drawerIdentidade(); painelMenu(); skeleton();
    esconderEdicaoHomebrew(); autorLivroFonte(); emptyComLimpar(); fichaDonoWatchdog();
    cardsAgente(); botaoExportarFicha(); novoAgente(); campanhaHero(); ordenarAmeacas();
    trocarSenhaPerfil(); modulosFavoritos(); limparSnippetsPdf(); mesaNaoMembro();
  }
  setInterval(tick94, 1400);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick94);
  else tick94();
})();

/* ===== v95 (cenas87): painel Cenas mobile sem sobreposicao + troca visivel =====
 * Bug video Belzebu 2026-12-25: toolbar esquerda (#cf-tools z99996), zoom e
 * Chat-Dados ficavam POR CIMA do painel Cenas (modal do bundle), cortando os
 * cartoes e o botao EXIBIR; e exibir cena pros jogadores nao fechava o painel,
 * parecendo que nao trocou. Correcao minima: com qualquer modal da mesa aberto,
 * esconde os overlays flutuantes; ao exibir/parar cena, fecha o painel. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v95-css';
  st.textContent =
    'body.cris-na-mesa:has(.modal-container) #cf-tools,' +
    'body.cris-na-mesa:has(.modal-container) #cf-painel,' +
    'body.cris-na-mesa:has(.modal-container) #cf-audio-btn,' +
    'body.cris-na-mesa:has(.modal-container) .zoom-button-container,' +
    'body.cris-na-mesa:has(.modal-container) #cris-mesa-painel,' +
    'body.cris-na-mesa:has(.modal-container) #cris-mesa-btn,' +
    'body.cris-na-mesa:has(.vtt-modal-container) #cf-tools,' +
    'body.cris-na-mesa:has(.vtt-modal-container) .zoom-button-container,' +
    'body.cris-na-mesa:has(.vtt-modal-container) #cris-mesa-painel,' +
    'body.cris-na-mesa:has(.vtt-modal-container) #cris-mesa-btn,' +
    'body.cris-na-mesa:has(.sheet-modal-container) #cf-tools,' +
    'body.cris-na-mesa:has(.sheet-modal-container) .zoom-button-container,' +
    'body.cris-na-mesa:has(.sheet-modal-container) #cris-mesa-painel,' +
    'body.cris-na-mesa:has(.sheet-modal-container) #cris-mesa-btn,' +
    'body.cris-na-mesa:has(.master-screen-modal-container) #cf-tools,' +
    'body.cris-na-mesa:has(.master-screen-modal-container) .zoom-button-container,' +
    'body.cris-na-mesa:has(.master-screen-modal-container) #cris-mesa-painel,' +
    'body.cris-na-mesa:has(.master-screen-modal-container) #cris-mesa-btn' +
    '{display:none!important}' +
    /* painel acima de qualquer overlay restante, lista rolavel ate o fim */
    'body.cris-na-mesa .modal-container{z-index:99997!important}' +
    /* v101: ficha do agente acima de trilho/chat/dados; toque nos botoes
       da navbar/cards sem atraso nem cancelamento por gesto do mapa */
    'body.cris-na-mesa .sheet-modal-container{z-index:99997!important}' +
    'body.cris-na-mesa .navbar-container .button,body.cris-na-mesa .card-container{touch-action:manipulation;cursor:pointer}' +
    '@media (max-width:1023px){body.cris-na-mesa .modal-container{height:calc(100dvh - 68px - env(safe-area-inset-bottom))!important}' +
    'body.cris-na-mesa .sheet-modal-container{height:calc(100dvh - 68px - env(safe-area-inset-bottom))!important;width:100%!important;max-width:100%!important}' +
    'body.cris-na-mesa .scene-card{cursor:pointer;touch-action:manipulation}' +
    'body.cris-na-mesa .scene-card .card-button{min-height:44px}' +
    /* v101: lista flex encolhia os cards (flex-shrink) e os textos se
       sobrepunham ao rolar; card nao encolhe e a lista rola de verdade */
    'body.cris-na-mesa .modal-list-container{overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;padding:4px 2px 18px;box-sizing:border-box}' +
    'body.cris-na-mesa .scene-card{flex:0 0 auto!important;box-sizing:border-box;min-height:132px;overflow:hidden}' +
    'body.cris-na-mesa .scene-card .card-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}';
  (document.head || document.documentElement).appendChild(st);

  /* v101: EXIBIR/tocar numa cena troca mestre E jogadores juntos.
   * Causa do video 26/12: o bundle so gravava currentPlayersCena no
   * EXIBIR (a vista do mestre usa currentCena) e o toast antigo saia
   * sem confirmar nada. O bundle agora grava os dois campos numa
   * escrita so; aqui o shim so CONFIRMA relendo o vtt antes de fechar
   * o painel e anunciar — toast nunca mente. */
  var confirmandoCena = false;
  document.addEventListener('click', function (ev) {
    var card = ev.target && ev.target.closest ? ev.target.closest('.scene-card') : null;
    if (!card) return;
    var btn = ev.target.closest('.card-button');
    if (!btn && ev.target.closest('button')) return; /* editar cena */
    var m = location.pathname.match(/^\/mesa-virtual\/([^/]+)/);
    if (!m || confirmandoCena) return;
    var parando = !!(btn && /PARAR/.test(btn.textContent || ''));
    var nome = ((card.querySelector('.card-name') || {}).textContent || '').trim();
    var campanhaId = decodeURIComponent(m[1]);
    confirmandoCena = true;
    var tentativas = 0;
    var conferir = function () {
      fetch('/api/fs/get', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: 'vtt/' + campanhaId }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var vtt = d && d.doc && d.doc.data;
          var cena = vtt && (vtt.cenas || []).find(function (c) {
            return String(c.name || '').trim() === nome;
          });
          var ok = !!(vtt && cena && (parando
            ? vtt.currentPlayersCena === ''
            : vtt.currentCena === cena.id && vtt.currentPlayersCena === cena.id));
          if (ok) {
            confirmandoCena = false;
            var fechar = document.querySelector('.modal-container .modal-header button');
            if (fechar) fechar.click();
            if (window.__crisToast) window.__crisToast(parando
              ? 'Cena escondida dos jogadores'
              : 'Cena exibida para os jogadores: ' + nome);
          } else if (++tentativas <= 8) setTimeout(conferir, 350);
          else {
            confirmandoCena = false;
            if (window.__crisToast) window.__crisToast('Não consegui confirmar a troca de cena — tenta de novo');
          }
        })
        .catch(function () {
          if (++tentativas <= 8) setTimeout(conferir, 350);
          else confirmandoCena = false;
        });
    };
    setTimeout(conferir, 450);
  }, true);
})();

/* ===== v97 (modulos87): cards de Modulos sem texto cortado/sobreposto =====
 * Video Belzebu 2026-12-25 desktop: titulo longo quebrava o selo de categoria
 * pra segunda linha (card mais alto que o vizinho), estrela solta no meio,
 * texto negrito achatado; abrir um modulo reordenava a grade (recentes no
 * tick) e o card aberto deixava um buraco enorme na outra coluna, com itens
 * altos de botoes empilhados. Correcao: titulo flexivel com respiro, selo
 * sem quebra, estrela+seta encostadas a direita, modulo aberto em largura
 * cheia no desktop e botoes do item em linha. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v97-css';
  st.textContent =
    '#cm-modulos-aba .cm-sec>summary{align-items:center;gap:.5rem;padding:.65rem .8rem;' +
    'min-height:56px;line-height:1.3;font-weight:800;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}' +
    '#cm-modulos-aba .cm-sec>summary>svg{flex:0 0 auto}' +
    '#cm-modulos-aba .cm-sec>summary>span{flex:1 1 auto;min-width:0;line-height:1.3;overflow-wrap:anywhere}' +
    '#cm-modulos-aba .cm-sec-cat{white-space:nowrap;vertical-align:1px}' +
    '#cm-modulos-aba .cris-fav-mod{float:none;flex:0 0 44px;margin-left:auto;padding:0;line-height:1}' +
    '#cm-modulos-aba .cm-sec>summary::after{margin-left:0;flex:0 0 auto;line-height:1}' +
    '#cm-modulos-aba .cm-item{align-items:center;line-height:1.35}' +
    '#cm-modulos-aba .cm-item b{line-height:1.3;-webkit-font-smoothing:antialiased}' +
    '#cm-modulos-aba .cm-item>span{display:flex!important;flex-direction:row!important;' +
    'flex-wrap:wrap;gap:.35rem;align-items:center;justify-content:flex-end;flex:0 0 auto}' +
    '#cm-modulos-aba .cm-item button{line-height:1.2;padding:.35rem .6rem}' +
    '@media (min-width:760px){' +
    '#cm-modulos-aba .cm-mod-corpo .cm-sec[open]{grid-column:1/-1}' +
    '#cm-modulos-aba .cm-sec[open] .cm-sec-corpo{max-width:860px}' +
    '}' +
    '@media (max-width:759px){' +
    '#cm-modulos-aba .cm-sec>summary{padding:.6rem .65rem;gap:.4rem}' +
    '#cm-modulos-aba .cris-fav-mod{flex-basis:40px;min-width:40px}' +
    '#cm-modulos-aba .cm-item{flex-wrap:wrap}' +
    '#cm-modulos-aba .cm-item>span{justify-content:flex-start}' +
    '}';
  (document.head || document.documentElement).appendChild(st);
})();

(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v102-css';
  st.textContent = `/* ===== v102: redesign dossie profissional =====
   Subtrai a camada neon/glass/pill das versoes anteriores e os residuos
   do C.R.I.S. antigo. So pele + ocultacao de residuo: nenhuma geometria
   funcional da mesa (toolbar, barras 67px, lista de cenas 132px, bottom
   nav 68px, zoom/chat) e alterada. */
:root{
  --d-bg:#0d0b09; --d-sup:#15120f; --d-sup2:#1b1813; --d-inset:#0a0908;
  --d-linha:#2e2a23; --d-linha2:#453d31;
  --d-txt:#ece5d8; --d-mut:#a99d88; --d-faint:#7d7263;
  --d-acento:#b08a4f; --d-perigo:#a63d34; --d-ok:#6d7f57;
  --d-sangue:#b3232f; --d-energia:#7a5aa6; --d-conhecimento:#c9a227;
  --d-morte:#9aa0a8; --d-medo:#4f8f86;
  --d-raio:3px; --d-raio-card:4px;
  --d-serif:Georgia,'Times New Roman',serif;
  --d-rotulo:'Barlow',Roboto,sans-serif;
  --d-sans:'Inter',Roboto,system-ui,sans-serif;
  --color-primary:#b08a4f; --color-secondary:#241c15;
  --color-smoky-black:#0d0b09; --color-light-black:#1b1813;
  --color-black:#0a0908; --color-dark-gray:#2e2a23;
  --color-white:#ece5d8; --color-gray:rgba(236,229,216,.12);
  --color-off-white:#a99d88; --color-red:#a63d34; --color-green:#6d7f57;
  --op-sangue:#b3232f; --op-morte:#9aa0a8; --op-energia:#7a5aa6;
  --op-conhecimento:#c9a227; --op-medo:#4f8f86;
}
html body{background:var(--d-bg)!important;background-image:none!important;
  color:var(--d-txt);font-family:var(--d-sans)}
html body::before{display:none!important}
::selection{background:rgba(176,138,79,.4);color:#fff}
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-track{background:var(--d-inset)}
::-webkit-scrollbar-thumb{background:#3a342a;border-radius:2px;border:2px solid var(--d-inset)}
html body h1,html body h2,html body h3{color:var(--d-txt);text-shadow:none!important}
html body a{color:var(--d-txt)}
html body a:hover{color:#fff}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,
textarea:focus-visible,summary:focus-visible{
  outline:2px solid var(--d-acento)!important;outline-offset:2px;box-shadow:none!important}
button{transition:background-color .15s,border-color .15s,color .15s}
button:active{transform:none}

/* --- header / nav / drawer / footer --- */
html body .header,html body header{background:#100e0b!important;
  border-bottom:1px solid var(--d-linha);box-shadow:none!important;backdrop-filter:none!important}
html body .header-line{background:var(--d-linha)!important;background-image:none!important;height:1px!important}
html body .cris-icon,html body .cris-text{filter:grayscale(1) brightness(1.65) sepia(.32)}
html body .nav-link{font-family:var(--d-rotulo);font-size:.82rem;font-weight:600;
  letter-spacing:.1em;text-transform:uppercase;color:var(--d-mut)}
html body .nav-link:hover,html body .nav-link.link-border{color:var(--d-txt)}
html body .nav-link.link-border{border-bottom:2px solid var(--d-acento)}
html body .open-header-button,html body .close-header-button{
  background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;color:var(--d-txt)}
html body .cris-drawer-id{background:transparent!important;background-image:none!important;
  border:0!important;border-bottom:1px solid var(--d-linha)!important;border-radius:0!important;
  box-shadow:none!important}
html body .cris-drawer-id img{border:1px solid var(--d-linha);border-radius:var(--d-raio);background:var(--d-sup2)}
html body .cris-drawer-id small{color:var(--d-mut);text-transform:uppercase;
  letter-spacing:.1em;font-size:.7rem}
html body .dropdown-container{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:0 18px 44px rgba(0,0,0,.55)!important}
html body .footer-container{background:#100e0b!important;border-top:1px solid var(--d-linha)}
html body .footer-text{color:var(--d-faint);font-size:.78rem;line-height:1.55}
/* residuos antigos: promo/social/institucional fora; texto legal fica */
html body .footer-links-container,html body .footer-links-row,
html body a[href="https://jamboeditora.com.br"],
html body .nav-link[href="/__cris/patente"],
html body .switch-container{display:none!important}

/* --- botoes / inputs / rotulos / abas --- */
html body .button-primary,html body button.button-primary{
  background:var(--d-txt)!important;color:#171310!important;border:1px solid var(--d-txt)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.06em;text-transform:uppercase}
html body .button-primary:hover{background:#fff!important}
html body .button-secondary,html body .home-button,html body .customize-button,
html body .new-button,html body .button-naked{
  background:transparent!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  box-shadow:none!important;font-family:var(--d-rotulo);font-weight:600;
  letter-spacing:.06em;text-transform:uppercase}
html body .button-secondary:hover,html body .home-button:hover,
html body .new-button:hover{background:var(--d-sup2)!important}
html body input,html body select,html body textarea,
html body .input-primary,html body .text-input{
  background-color:var(--d-inset)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;box-shadow:none!important}
html body input:focus,html body select:focus,html body textarea:focus{
  border-color:var(--d-acento)!important;box-shadow:none!important}
html body label,html body .label,html body table th{
  font-family:var(--d-rotulo);letter-spacing:.12em;text-transform:uppercase;color:var(--d-mut)}
html body .tab,html body .sheet-tab,html body .tab-secondary,html body .source-button{
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase}
html body [class*=badge i],html body [class*=chip i],html body [class*=tag i]{
  border-radius:2px!important;box-shadow:none!important}

/* --- cards genericos (enumerados, sem [class*=card] amplo) --- */
html body .card,html body .card-gray,html body .card-black,
html body .char-status-card-container,html body .settings-container{
  background-color:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .card:hover{transform:none!important;box-shadow:none!important;
  border-color:var(--d-linha2)!important}
html body .card .name,html body .homebrew-title,html body .campaign-name{
  font-family:var(--d-serif);letter-spacing:.02em;color:var(--d-txt)}
html body .primary-card-button{border-radius:2px!important;box-shadow:none!important;
  background:transparent!important;border:1px solid var(--d-linha2)!important;color:var(--d-txt)!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase}
html body .info-container{background:var(--d-sup)!important;border:1px solid var(--d-linha);
  border-radius:var(--d-raio)!important;color:var(--d-mut)}
html body .no-content{font-family:var(--d-serif);color:var(--d-mut)}
html body .lds-dual-ring:after{border-color:var(--d-acento) transparent var(--d-acento) transparent;border-width:2px}
html body .toast,html body .toast-wrapper{background:var(--d-sup2)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;box-shadow:none!important}
html body .not-found-container{border:1px solid var(--d-linha);background:var(--d-sup);
  border-radius:var(--d-raio-card);max-width:560px;margin:4rem auto;padding:2.5rem}
html body .not-found-container h1{font-family:var(--d-serif)}

/* --- modais --- */
html body .modal-container,html body .modal-content,html body [role=dialog]{
  border-color:var(--d-linha2)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:0 24px 64px rgba(0,0,0,.55)!important;backdrop-filter:none!important}
html body .modal-content,html body .vtt-modal-content{
  background:var(--d-sup)!important;background-image:none!important}
html body .modal-header,html body .vtt-modal-title{font-family:var(--d-serif);color:var(--d-txt)}

/* --- home: logado sem marketing; deslogado so o essencial --- */
html body .home-container .content-column-container,
html body .home-container .catarse-button-container{display:none!important}
html body .home-container .title{font-family:var(--d-serif);font-weight:600;letter-spacing:.02em}
html body .home-container .title .underline{border-bottom:2px solid var(--d-acento)}
html body .home-container .text{font-size:1.02rem;line-height:1.65;color:var(--d-mut);max-width:62ch}
html body .home-container .text .bold{color:var(--d-txt)}
html body .home-container .img{border:1px solid var(--d-linha);border-radius:var(--d-raio)}
html body .cris-painel-agente{max-width:880px;margin:1.5rem auto;padding:0 1rem}
html body .cris-painel-card{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:none!important;padding:0!important;overflow:hidden}
html body .cris-painel-card h2{font-family:var(--d-serif);text-transform:uppercase;
  letter-spacing:.12em;font-size:.95rem;color:var(--d-mut);
  padding:1rem 1.1rem .7rem;margin:0;border-bottom:1px solid var(--d-linha)}
html body .cris-painel-extra{padding:.4rem 0 .8rem}
html body .cris-atalhos{flex-direction:column!important;gap:0!important}
html body .cris-atalhos a{background:transparent!important;border:0!important;
  border-top:1px solid var(--d-linha)!important;border-radius:0!important;
  box-shadow:none!important;padding:.9rem 1.1rem!important;font-weight:600;color:var(--d-txt)!important;
  min-height:48px;display:flex;align-items:center}
html body .cris-atalhos a:first-child{border-top:0!important}
html body .cris-atalhos a:hover{background:var(--d-sup2)!important}

/* --- agentes --- */
html body .cris-busca-agentes{background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;box-shadow:none!important}
@media (max-width:1022px){
  html body .cris-busca-agentes{width:calc(100% - 5.5rem)!important;margin-left:4.2rem!important}
}
html body .card.cris-agent-card{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .card.cris-agent-card .name{font-family:var(--d-serif);letter-spacing:.02em}
html body .card.cris-agent-card .class{color:var(--d-mut)!important;text-transform:uppercase;
  font-size:.72rem;letter-spacing:.12em;font-family:var(--d-rotulo)}
html body .cris-card-meta span{background:none!important;border:0!important;padding:0!important;
  color:var(--d-mut)!important;font-weight:600;border-radius:0!important}
html body .cris-card-meta span+span::before{content:"· ";color:var(--d-linha2)}
html body .cris-mini-barra{height:6px!important;border-radius:0!important;
  background:#26221c!important;border:0!important;box-shadow:none!important}
html body .cris-mini-barra i{border-radius:0!important;box-shadow:none!important}
html body .card.cris-agent-card .card-button{background:transparent!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase}
html body .card.cris-agent-card .card-button:hover{background:var(--d-sup2)!important}
html body #cris-pontos-atributos{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;box-shadow:none!important}
html body .stepper-container .title{font-family:var(--d-rotulo);letter-spacing:.12em;
  text-transform:uppercase;font-size:.8rem;color:var(--d-mut)}
html body .stepper-container .active .title{color:var(--d-txt);border-bottom:2px solid var(--d-acento)}

/* --- ficha: so chrome, sigilo/medalhao/pericias intocados --- */
html body .sheet-input{border-bottom:1px solid var(--d-linha)!important}
html body .sheet-input:focus{border-bottom-color:var(--d-acento)!important}
html body #cris-exportar-ficha{background:var(--d-sup)!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important;
  box-shadow:none!important;white-space:nowrap}
html body .apps-button,html body .campaign-log-button-mobile{
  background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important}

/* --- perfil --- */
html body .user-profile-card{background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .user-profile-card .tier-picture{max-height:128px;width:auto}
html body #cris-delete-account button{background:none!important;border:0!important;
  color:#c05a64!important;font-size:.85rem;text-decoration:underline;box-shadow:none!important}
html body .cris-notif-badge{background:var(--d-perigo)!important;border-radius:2px!important;box-shadow:none!important}
html body #cris-papel-selo{background:transparent!important;border:1px solid var(--d-linha2)!important;
  color:var(--d-mut)!important;border-radius:2px!important;box-shadow:none!important}

/* --- flutuantes: quadrados, planos, sem cobrir nav --- */
html body #cris-instalar,html body #cris-share,html body #cris-elemento-btn{
  background:var(--d-sup)!important;background-image:none!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  box-shadow:0 8px 24px rgba(0,0,0,.45)!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase;font-size:.78rem}
body[data-elemento]::before{display:none!important}

/* --- modal elemento --- */
html body #cris-elemento-ov{background:rgba(6,5,4,.92)!important;backdrop-filter:none!important}
html body .ce-card{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .ce-card h2{font-family:var(--d-serif);text-transform:uppercase;letter-spacing:.12em}
html body .ce-sub{color:var(--d-mut)}
html body .ce-el{background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important}
html body .ce-el small{color:var(--d-mut)}
html body .ce-el:hover,html body .ce-el:focus-visible{border-color:var(--d-acento)!important}
html body .ce-modos button,html body .ce-op{background:transparent!important;
  border:1px solid var(--d-linha)!important;color:var(--d-txt)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important}
html body .ce-prog{height:4px!important;border-radius:0!important;background:#26221c!important}
html body .ce-prog i{background:var(--d-acento)!important;background-image:none!important}

/* --- busca global --- */
html body .cb-caixa{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:0 24px 64px rgba(0,0,0,.55)!important}
html body .cb-item{border-radius:0!important;border-bottom:1px solid var(--d-linha)}
html body .cb-item.sel,html body .cb-item:hover{background:var(--d-sup2)!important}
html body .cb-tipo{background:none!important;color:var(--d-faint)!important;padding:0!important;
  text-transform:uppercase;letter-spacing:.1em;font-size:.68rem;border-radius:0!important}
html body .cb-fav.on{color:var(--d-acento)!important}

/* --- livros --- */
html body #cris-livros{--cl-bg:#0d0b09;--cl-card:#15120f;--cl-card2:#1b1813;
  --cl-borda:#2e2a23;--cl-borda-forte:#453d31;--cl-texto:#ece5d8;--cl-suave:#a99d88;
  --cl-energia:#7a5aa6;--cl-conhecimento:#c9a227;--cl-sangue:#b3232f;
  --cl-morte:#9aa0a8;--cl-medo:#ece5d8;background:var(--d-bg)!important;background-image:none!important}
html body #cris-livros::before,html body #cris-livros::after,
html body .cl-top::after,html body .cl-cabeca::before{display:none!important}
html body .cl-top{background:var(--d-bg)!important;background-image:none!important;
  backdrop-filter:none!important;box-shadow:none!important;border-bottom:1px solid var(--d-linha)}
html body .cl-titulo h1,html body .cl-cabeca h2,html body .cl-grupo h2,
html body .cl-livro-info b{font-family:var(--d-serif);letter-spacing:.02em}
html body .cl-titulo h1::before,html body .cl-grupo h2::before{content:none!important}
html body .cl-chip,html body .cl-btn,html body .cl-pdf,html body .cl-btn-mini{
  border-radius:var(--d-raio)!important;background:transparent!important;
  border:1px solid var(--d-linha)!important;box-shadow:none!important;color:var(--d-txt)!important}
html body .cl-chip.ativo,html body .cl-secoes .cl-chip.ativo{
  background:var(--d-txt)!important;color:#171310!important;border-color:var(--d-txt)!important;box-shadow:none!important}
html body .cl-busca{border-radius:var(--d-raio)!important;background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important}
html body .cl-busca:focus{box-shadow:none!important;border-color:var(--d-acento)!important}
html body .cl-livro{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cl-livro::before{width:2px!important;background:var(--d-linha2)!important;background-image:none!important}
html body .cl-livro:hover{box-shadow:none!important;transform:none!important}
html body .cl-livro:hover img{transform:none!important}
html body .cl-livro-info .cl-total{display:none!important}
html body .cl-item{background:transparent!important;background-image:none!important;border:0!important;
  border-bottom:1px solid var(--d-linha)!important;border-radius:0!important;box-shadow:none!important}
html body .cl-item:hover{transform:none!important;background:var(--d-sup)!important}
html body .cl-seta{color:var(--d-mut)!important}
html body .cl-cabeca{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cl-grupo h2::after{background:var(--d-linha)!important;background-image:none!important}
html body .cl-thumb{border-radius:var(--d-raio)!important}
html body .cl-pb-fab{border-radius:var(--d-raio)!important;background:var(--d-txt)!important;
  color:#171310!important;box-shadow:0 8px 24px rgba(0,0,0,.45)!important}
html body .cl-pb-painel{background:var(--d-sup)!important;background-image:none!important;
  border-radius:var(--d-raio-card) var(--d-raio-card) 0 0!important;box-shadow:0 -18px 44px rgba(0,0,0,.5)!important}
html body .cl-oculto{border-radius:2px!important;background:transparent!important;
  border:1px solid var(--d-perigo)!important;color:#c05a64!important}

/* --- mesa virtual: pele plana, geometria intocada --- */
html body .virtual-table-container{background:var(--d-bg)!important;background-image:none!important}
html body .virtual-table-container .navbar-container{
  background:var(--d-sup)!important;background-image:none!important;backdrop-filter:none!important;
  border-color:var(--d-linha)!important;box-shadow:none!important}
html body .virtual-table-container .navbar-container .button{border-radius:var(--d-raio)!important}
html body .virtual-table-container .initial-view-content .title{
  font-family:var(--d-serif);text-shadow:none!important;letter-spacing:.04em}
html body .virtual-table-container .map-img{border-radius:var(--d-raio-card)!important;
  box-shadow:0 0 0 1px var(--d-linha),0 18px 44px rgba(0,0,0,.5)!important}
html body .virtual-table-container .zoom-button-container{
  background:var(--d-sup)!important;background-image:none!important;backdrop-filter:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:0 8px 24px rgba(0,0,0,.45)!important}
html body .virtual-table-container .zoom-button{border-radius:var(--d-raio)!important;
  background:var(--d-sup2)!important;background-image:none!important;box-shadow:none!important;color:var(--d-txt)}
html body .virtual-table-container .token-component{filter:none!important}
html body .virtual-table-container .token-component .token-img{
  border:2px solid var(--d-linha2)!important;background:var(--d-sup2)!important;
  background-image:none!important;box-shadow:0 4px 12px rgba(0,0,0,.55)!important}
html body .virtual-table-container .token-component-active{
  border:0!important;box-shadow:none!important}
html body .virtual-table-container .token-component-active .token-img{
  border-color:var(--d-acento)!important;box-shadow:0 0 0 2px var(--d-acento),0 4px 12px rgba(0,0,0,.55)!important}
html body .scene-card,html body .token-card{
  background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .scene-card .card-button,html body .token-card .card-button{
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body #cf-tools{background:var(--d-sup)!important;background-image:none!important;
  backdrop-filter:none!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:0 8px 24px rgba(0,0,0,.45)!important}
html body #cf-tools button{border-radius:var(--d-raio)!important;color:var(--d-mut)}
html body #cf-tools button span{filter:none!important}
html body #cf-tools button.cf-ativa{background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;box-shadow:none!important}
html body #cf-painel{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:0 18px 44px rgba(0,0,0,.55)!important}
html body .cf-painel-topo{background:var(--d-sup)!important;background-image:none!important;backdrop-filter:none!important}
html body #cf-painel-fechar{border-radius:var(--d-raio-card)!important;border-color:var(--d-linha)!important}
html body .cf-botoes button,html body .cf-cond button{border-radius:var(--d-raio)!important;
  background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;color:var(--d-txt)!important;box-shadow:none!important}
html body .cf-botoes button.cf-ativa,html body .cf-cond button.cf-ativa{
  background:var(--d-txt)!important;color:#171310!important}
html body #cf-audio-btn{border-radius:var(--d-raio)!important;background:var(--d-sup)!important;
  background-image:none!important;border:1px solid var(--d-linha)!important;
  box-shadow:0 8px 24px rgba(0,0,0,.45)!important;color:var(--d-txt)!important}
html body .cf-nome-token{text-shadow:0 1px 2px #000!important}
html body .cf-sem-ficha-tag{border-radius:2px!important;border-color:var(--d-linha2)!important;color:var(--d-mut)!important}

/* --- chat / dados / modulos --- */
html body #cris-mesa-btn{border-radius:var(--d-raio)!important;background:var(--d-sup)!important;
  background-image:none!important;border:1px solid var(--d-linha2)!important;
  box-shadow:0 8px 24px rgba(0,0,0,.45)!important;color:var(--d-txt)!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body #cris-mesa-painel{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:0 18px 44px rgba(0,0,0,.55)!important}
html body .cm-abas button{border-radius:var(--d-raio)!important;background:transparent!important;
  border:1px solid var(--d-linha)!important;color:var(--d-mut)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase}
html body .cm-abas button.ativa,html body .cm-abas button[aria-selected="true"]{
  background:var(--d-txt)!important;color:#171310!important;border-color:var(--d-txt)!important}
html body .cm-dados button,html body .cm-grid2 button,html body .cm-wide,
html body .cm-item button,html body .cm-campo{border-radius:var(--d-raio)!important;box-shadow:none!important}
html body .cm-grid2 button.ativa{background:var(--d-txt)!important;background-image:none!important;color:#171310!important}
html body .cm-resultado{background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-acento)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cm-msg{border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cm-minha{background:var(--d-sup2)!important;background-image:none!important;
  border-left:2px solid var(--d-acento)!important}
html body .cm-rolagem{background:var(--d-sup2)!important}
html body .cm-avatar{box-shadow:none!important}
html body .cm-el-badge,html body .cm-tag{border-radius:2px!important;background:transparent!important;
  border:1px solid var(--d-linha2)!important;color:var(--d-mut)!important;box-shadow:none!important}
html body .cm-balao-caixa{background:var(--d-sup)!important;background-image:none!important;
  box-shadow:0 8px 24px rgba(0,0,0,.5)!important}
html body .cm-skin{border-radius:var(--d-raio-card)!important}
html body .cm-skin.ativa{box-shadow:0 0 0 2px var(--d-acento)!important}
html body #cris-dado-overlay{background:rgba(6,5,4,.35)!important;background-image:none!important}
html body .cm-dado-legenda{border-radius:var(--d-raio)!important}
html body #cris-mesa-toast{border-radius:var(--d-raio)!important;background:var(--d-sup2)!important;
  border:1px solid var(--d-linha2)!important;box-shadow:0 8px 24px rgba(0,0,0,.45)!important}
html body #cm-modulos-aba{background:var(--d-bg)!important;background-image:none!important}
html body .cm-mod-topo{background:var(--d-sup)!important;background-image:none!important;
  backdrop-filter:none!important;border-bottom:1px solid var(--d-linha)}
html body .cm-mod-topo::before{display:none!important}
html body .cm-mod-fechar{border-radius:var(--d-raio-card)!important}
html body .cm-mod-busca{border-radius:var(--d-raio)!important;background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important}
html body .cm-mod-busca:focus{box-shadow:none!important;border-color:var(--d-acento)!important}
html body .cm-mod-cat{border-radius:var(--d-raio)!important;background:transparent!important;
  border:1px solid var(--d-linha)!important;color:var(--d-mut)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body .cm-mod-cat.ativa{background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;border-color:var(--d-txt)!important;box-shadow:none!important}
html body .cm-sec-cat{border-radius:2px!important;background:transparent!important;
  border:1px solid var(--d-linha2)!important;color:var(--d-mut)!important}
html body .cm-sec{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cm-sec[open]{border-color:var(--d-linha2)!important;box-shadow:none!important}
html body .cm-item{border-radius:var(--d-raio-card)!important}
html body .cm-tray,html body .cm-ini,html body .cm-mundi{border-radius:var(--d-raio-card)!important;box-shadow:none!important}
html body .cm-hotbar button{background:var(--d-sup2)!important;background-image:none!important;
  border-radius:var(--d-raio)!important}

/* --- skeleton / loading --- */
html body .cris-skeleton{background:var(--d-sup)!important;border:1px solid var(--d-linha);
  border-radius:var(--d-raio-card)!important}
html body #cris-mesa-loading{background:var(--d-bg)!important;background-image:none!important}
html body #cris-offline{background:var(--d-sup2)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;box-shadow:none!important}

/* refinamentos pos-screenshot v102 */
@media (max-width:1022px){
  html body .cris-painel-card h2{padding-left:4.4rem}
}
html body .cris-atalhos a{font-size:1rem}
html body .footer-text{border-top:1px solid var(--d-linha);padding-top:1rem}
html body .card.cris-agent-card .card-button,html body .card.cris-agent-card button.card-button{
  background:transparent!important;color:var(--d-txt)!important}
html body .card.cris-agent-card .card-button:hover{background:var(--d-sup2)!important}
html body .cl-busca input{color:var(--d-txt)!important}
html body .cl-busca input::placeholder{color:var(--d-faint)}
html body #cf-tools button.cf-ativa,html body #cf-tools button.cf-ativa span{color:#171310!important}
html body .virtual-table-container .navbar-container{background:#100e0b!important}
html body .virtual-table-container .zoom-button-container,
html body .virtual-table-container .zoom-button{background:var(--d-sup)!important;color:var(--d-txt)!important}
html body #cris-mesa-btn{background:var(--d-sup)!important}
html body .cf-status{box-shadow:0 4px 12px rgba(0,0,0,.55)!important;backdrop-filter:none!important}
html body .virtual-table-container .logo,html body .virtual-table-container img[src*="cris-icon"]{
  filter:grayscale(1) brightness(1.65) sepia(.32)}

html body .cm-sec>summary{color:var(--d-txt)!important}
html body .cm-sec>summary::after{color:var(--d-mut)!important}
html body .cm-sec{border-left:1px solid var(--d-linha)!important}
html body .cm-item{background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;color:var(--d-txt)}
html body .cm-mod-fechar{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;color:var(--d-txt)!important}
html body .cm-mod-topo p,html body .cm-mod-sub{color:var(--d-mut)!important}
html body .cris-fav-mod{color:var(--d-acento)!important}
html body img.cris-img-quebrada{background:var(--d-sup2)!important;background-image:none!important;
  filter:grayscale(1) brightness(1.4) sepia(.3)}
html body .cm-sec svg{color:var(--d-mut)}

html body .cm-sec[data-cat]{border-left:1px solid var(--d-linha)!important}
html body .cm-mod-topo p,html body .cm-mod-topo small,html body #cm-modulos-aba .cm-mod-contagem{
  color:var(--d-mut)!important}
html body .cm-item button{background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;color:var(--d-txt)!important}
html body .cm-mod-cat.cm-ativa{background:var(--d-txt)!important;background-image:none!important;color:#171310!important;border-color:var(--d-txt)!important;box-shadow:none!important}
@media (prefers-reduced-motion:reduce){
  *{animation-duration:.01ms!important;transition-duration:.01ms!important}
}
`;
  (document.head || document.documentElement).appendChild(st);
})();

/* ===== v103: Arquivo da Ordo Realitas =====
 * Identidade Ordem Paranormal sobre a base v102: faixa dos 5 elementos,
 * carimbo de arquivo, vinheta quente, sigilo em estados vazios, fim dos
 * residuos roxos/arco-iris e correcoes mobile/acessibilidade.
 * So pele: nenhuma logica, geometria da mesa ou simbolo de atributos
 * (pentagrama AGI/FOR/INT/PRE/VIG) e removido/substituido aqui. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v103-css';
  st.textContent = `
:root{
  --d-faint:#9c8f7a; --d-borda-interativa:#6b5f4c;
  --d-sangue-txt:#d98a92; --d-energia-txt:#b79ad6;
  --d-sombra:0 8px 24px rgba(0,0,0,.45); --d-sombra-card:0 18px 44px rgba(0,0,0,.55);
  --d-filete-elementos:linear-gradient(90deg,var(--d-sangue) 0 20%,var(--d-morte) 20% 40%,var(--d-energia) 40% 60%,var(--d-conhecimento) 60% 80%,var(--d-medo) 80% 100%);
}
/* vinheta de arquivo: quente, sutil, sem imagem externa */
html body{background-image:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),radial-gradient(60% 42% at 108% 112%,rgba(179,35,47,.05),transparent 65%)!important;background-attachment:fixed}
/* faixa dos 5 elementos sob o header */
html body .header,html body header{position:relative}
html body .header::after,html body header::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--d-filete-elementos);opacity:.85;pointer-events:none}
/* logo sem gradiente que apaga o I.S. */
html body .cris-text{background:none!important;-webkit-text-fill-color:currentColor!important;color:var(--d-txt)!important}
/* links/placeholders/sublinhados fora do roxo */
html body a{color:var(--d-txt)}
html body .cris-painel-extra a,html body .no-content a{color:var(--d-acento)!important;text-decoration:underline;text-underline-offset:3px}
html body input::placeholder,html body textarea::placeholder{color:var(--d-faint)!important;opacity:1}
html body .underline,html body [class*=underline]{border-bottom-color:var(--d-acento)!important;text-decoration-color:var(--d-acento)!important}
/* bordas interativas visiveis (WCAG 3:1) */
html body input,html body select,html body textarea,html body .input-primary,html body .text-input{border-color:var(--d-borda-interativa)!important}
html body .button-secondary,html body .home-button,html body .customize-button,html body .new-button{border-color:var(--d-borda-interativa)!important}
/* home deslogada: fim do fundo roxo e da borda neon da ficha */
html body .home-container{background:transparent!important;background-image:none!important}
html body .home-container .img,html body .home-container img{border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;box-shadow:var(--d-sombra-card)!important;filter:saturate(.82) sepia(.12)}
html body .home-container .title{color:var(--d-txt)}
html body .home-container .img-container{border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;box-shadow:var(--d-sombra-card)!important;background:var(--d-sup)!important}
html body h1 .underline,html body .title .underline{background-image:none!important;border-bottom:2px solid var(--d-acento)!important}
/* painel do agente: respiro + carimbo */
html body .cris-painel-card{position:relative}
html body .cris-painel-extra{padding:.9rem 1.1rem 1rem!important;color:var(--d-mut);line-height:1.6}
html body .cris-carimbo{position:absolute;top:.7rem;right:.9rem;transform:rotate(-2deg);font-family:var(--d-rotulo);font-size:.66rem;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:rgba(192,90,100,.85);border:1px solid rgba(166,61,52,.65);outline:1px solid rgba(166,61,52,.35);outline-offset:2px;border-radius:2px;padding:.22rem .5rem;pointer-events:none;background:rgba(13,11,9,.35)}
/* estados vazios com sigilo */
html body .no-content{position:relative;text-align:center;padding:3.2rem 1.2rem!important;line-height:1.65}
html body .no-content::before{content:"";display:block;width:84px;height:84px;margin:0 auto 1rem;background:url(/icon-512.png) center/contain no-repeat;filter:grayscale(1) sepia(.35) brightness(1.5);opacity:.16}
/* header: patente/avatar sem neon */
html body .header img,html body header img{filter:grayscale(.55) sepia(.28) brightness(1.08)}
html body .header .cris-icon,html body header .cris-icon{filter:grayscale(1) brightness(1.65) sepia(.32)}
/* blog: hierarquia de arquivo */
html body [class*=blog] .card,html body .blog-card,html body .post-card{background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;border-left:2px solid var(--d-acento)!important;border-radius:var(--d-raio-card)!important}
html body [class*=blog] h1,html body [class*=blog] h2,html body .blog-title,html body .post-title{font-family:var(--d-serif)!important;color:var(--d-txt)!important;text-decoration:none!important;border-bottom:0!important}
html body [class*=blog] p{text-align:left!important;color:var(--d-mut);line-height:1.65}
/* ameacas: abas com ponto do elemento */
html body .tab,html body .sheet-tab{min-height:44px}
html body .cl-chip,html body .cl-btn{min-height:44px}
/* badge de versao discreto, sem cobrir conteudo/drawer */
html body #cris-versao{z-index:9000!important;opacity:.55!important}
/* botao elemento integrado: dossiê, acima da nav, sem orfandade */
html body #cris-elemento-btn{left:.7rem!important;bottom:calc(5.6rem + env(safe-area-inset-bottom))!important;border-radius:var(--d-raio)!important;background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;color:var(--d-txt)!important;font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase;font-size:.76rem!important;box-shadow:var(--d-sombra)!important;min-height:44px}
/* cantos de ficha em cards principais */
html body .cris-painel-card,html body .user-profile-card{box-shadow:inset 0 0 0 1px rgba(176,138,79,.08)!important}
/* login do drawer/header com alvo de toque */
html body .login-button{min-height:44px!important;display:inline-flex!important;align-items:center;justify-content:center;padding:.5rem 1rem!important}
/* simbolo de atributos original (pentagrama AGI/FOR/INT/PRE/VIG):
   permanece na ficha, criacao e mesa, sem filtro que descaracterize;
   valores dinamicos por cima, legiveis */
html body .attr-image,html body .att-image{filter:none!important;opacity:1!important}
html body .attr-container .attr{color:var(--d-txt)!important;font-family:var(--d-serif);text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.85)}
html body .attr-container .attr:hover{color:var(--d-acento)!important}
html body .image-container .input{background:rgba(10,9,8,.72)!important;border:1px solid var(--d-linha2)!important;color:var(--d-txt)!important;font-family:var(--d-serif);text-align:center}
/* reduzido: para loops tambem */
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-iteration-count:1!important;scroll-behavior:auto!important}
}
@media (max-width:1023px){
  /* CTA principal legivel no mobile */
  html body .home-container .home-button,html body .home-container .button-primary,html body .home-container button{font-size:.95rem!important;min-height:52px!important;width:min(22rem,100%)!important;padding:.8rem 1.2rem!important}
  html body .home-container .text{font-size:1.02rem!important;line-height:1.55!important}
  html body .home-container .title{font-size:clamp(1.7rem,7vw,2.4rem)!important;line-height:1.15!important}
  html body input,html body select,html body textarea{font-size:1rem!important;min-height:48px}
  html body .cris-carimbo{display:none}
  html body #cris-versao{bottom:calc(76px + env(safe-area-inset-bottom))!important}
  html body .footer-text{font-size:.8rem}
}
`;
  (document.head || document.documentElement).appendChild(st);

  /* carimbo de arquivo no painel da home logada */
  function carimbo() {
    document.querySelectorAll('.cris-painel-card').forEach(function (card) {
      if (card.querySelector('.cris-carimbo')) return;
      var s = document.createElement('span');
      s.className = 'cris-carimbo'; s.setAttribute('aria-hidden', 'true');
      s.textContent = 'Arquivo · Ordo Realitas';
      card.appendChild(s);
    });
  }
  setInterval(carimbo, 1500); carimbo();
})();

/* ===== v104: Mesa do Agente no menu =====
 * Painel sai da home (fim do glitch de troca de pagina) e mora no
 * drawer mobile abaixo da identidade; no desktop, no topo do menu
 * de perfil. Home logada volta a ser so pagina inicial. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v104-css';
  st.textContent = `
html body .cris-painel-menu{box-sizing:border-box;max-width:none;margin:.9rem .4rem .4rem;padding:0;
  background:var(--d-sup);border:1px solid var(--d-linha2);border-top:2px solid var(--d-acento);
  border-radius:var(--d-raio-card);box-shadow:var(--d-sombra);overflow:hidden;
  font-family:var(--d-sans);color:var(--d-txt)}
html body .cris-mesa-rotulo{display:flex;justify-content:space-between;align-items:center;gap:.6rem;
  padding:.65rem .9rem .55rem;border-bottom:1px solid var(--d-linha);
  font-family:var(--d-rotulo);font-size:.72rem;font-weight:700;letter-spacing:.18em;
  text-transform:uppercase;color:var(--d-mut)}
html body .cris-mesa-rotulo b{color:var(--d-acento);font-weight:700}
html body .cris-painel-menu .cris-painel-extra{padding:0!important}
html body .cris-mesa-linha{display:flex;align-items:center;gap:.7rem;min-height:52px;
  padding:.6rem .9rem;box-sizing:border-box;text-decoration:none!important;color:var(--d-txt)!important;
  border-top:1px solid var(--d-linha)}
html body .cris-mesa-linha:first-child{border-top:0}
html body .cris-mesa-linha:hover,html body .cris-mesa-linha:active{background:var(--d-sup2)}
html body .cris-mesa-icone{flex:0 0 auto;width:30px;height:30px;display:grid;place-items:center;
  border:1px solid var(--d-linha2);border-radius:var(--d-raio);color:var(--d-acento);
  font-size:.95rem;background:var(--d-sup2)}
html body .cris-mesa-txt{flex:1;min-width:0}
html body .cris-mesa-txt small{display:block;font-family:var(--d-rotulo);font-size:.66rem;
  font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--d-faint)}
html body .cris-mesa-txt strong{display:block;font-family:var(--d-serif);font-weight:600;color:var(--d-txt);
  font-size:1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html body .cris-mesa-pv{font-variant-numeric:tabular-nums;color:var(--d-mut);
  font-size:.85rem;white-space:nowrap}
html body .cris-mesa-seta{color:var(--d-acento);font-size:1.05rem}
html body .cris-mesa-vazio{padding:.9rem;color:var(--d-mut);font-size:.9rem}
html body .cris-mesa-favs{border-top:1px solid var(--d-linha);padding:.6rem .9rem .8rem}
html body .cris-mesa-favs small{font-family:var(--d-rotulo);font-size:.66rem;font-weight:700;
  letter-spacing:.16em;text-transform:uppercase;color:var(--d-faint)}
html body .cris-mesa-favs div{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.45rem}
html body .cris-mesa-favs a{border:1px solid var(--d-linha2);border-radius:2px;
  padding:.35rem .6rem;min-height:36px;display:inline-flex;align-items:center;
  color:var(--d-txt)!important;text-decoration:none!important;font-size:.82rem}
/* drawer rolavel: painel + links nao podem estourar a tela */
@media (max-width:1022px){
  html body .header-content{overflow-y:auto!important;max-height:100dvh;
    -webkit-overflow-scrolling:touch;overscroll-behavior:contain}
}
/* desktop: painel no menu de perfil, dropdown mais largo */
@media (min-width:1023px){
  html body .dropdown-container:has(#cris-painel-agente){width:min(330px,92vw)!important;height:auto!important;max-height:calc(100dvh - 90px);overflow-y:auto;z-index:99995!important}
  html body .dropdown-container .cris-painel-menu{margin:.5rem}
}
`;
  (document.head || document.documentElement).appendChild(st);
})();

/* ===== v104 residuos: mesa dossie, painel Chat-Dados, orfaos fixed,
 * modal de foto, rotulos Barlow e medios/baixos seguros =====
 * So pele + limpeza de orfaos ao sair da rota. Nenhuma geometria
 * funcional da mesa (navbar 68px, zoom/chat, trilho foundry) muda;
 * simbolo de atributos intocado. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v104-residuos-css';
  st.textContent = `
/* ---------- 1. Mesa Virtual: sem cena / tela inicial / modais VTT ---------- */
html body.cris-na-mesa{background:var(--d-bg)!important}
html body.cris-na-mesa .virtual-table-container{background:var(--d-bg)!important;background-image:none!important}
html body.cris-na-mesa .map-container{background-image:none!important}
html body.cris-na-mesa .map-img{border-radius:var(--d-raio-card)!important;
  box-shadow:0 0 0 1px var(--d-linha),0 18px 44px rgba(0,0,0,.5)!important}
html body.cris-na-mesa .no-scene-container,html body.cris-na-mesa .initial-view-container{
  background:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),var(--d-bg)!important}
html body.cris-na-mesa .initial-view-content,html body.cris-na-mesa .no-scene-container>*{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:var(--d-sombra-card)!important;
  backdrop-filter:none!important;color:var(--d-txt);scrollbar-color:#3a342a transparent}
html body.cris-na-mesa .initial-view-content h1,html body.cris-na-mesa .no-scene-container h1,
html body.cris-na-mesa .initial-view-content .title,html body.cris-na-mesa .initial-view-content .campaign-title{
  font-family:var(--d-serif);color:var(--d-txt);text-shadow:none!important}
html body.cris-na-mesa .initial-view-content .sub-title{color:var(--d-mut)}
html body.cris-na-mesa .initial-view-content img,html body.cris-na-mesa .no-scene-container img,
html body.cris-na-mesa .cris-mobile-button img{filter:none!important}
html body.cris-na-mesa .text-input{background:var(--d-inset)!important;
  border:1px solid var(--d-borda-interativa)!important;border-radius:var(--d-raio)!important;color:var(--d-txt)!important}
html body.cris-na-mesa .text-input:focus{outline:2px solid var(--d-acento);outline-offset:1px}
html body.cris-na-mesa .img-input-label{border:1.5px dashed var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;background:var(--d-inset)!important;color:var(--d-mut)}
html body.cris-na-mesa .img-input-label:hover{border-color:var(--d-acento)!important;background:var(--d-sup2)!important}
html body.cris-na-mesa .img-input{border:1px solid var(--d-linha2)!important;
  background:var(--d-inset)!important;border-radius:var(--d-raio)!important}
html body.cris-na-mesa .img-input-label{color:var(--d-mut)}
/* botoes da tela inicial e dos modais: primario marfim, secundario transparente */
html body.cris-na-mesa .confirm-button,html body.cris-na-mesa .initial-view-content button:last-of-type,
html body.cris-na-mesa .form-button-enabled,html body.cris-na-mesa .modal-mobile-button{
  background:var(--d-txt)!important;background-image:none!important;color:#171310!important;
  border:1px solid var(--d-txt)!important;border-radius:var(--d-raio)!important;box-shadow:none!important}
html body.cris-na-mesa .choose-button,html body.cris-na-mesa .initial-view-content button,
html body.cris-na-mesa .form-button,html body.cris-na-mesa .cris-button{
  background:transparent!important;background-image:none!important;color:var(--d-txt)!important;
  border:1px solid var(--d-borda-interativa)!important;border-radius:var(--d-raio)!important;box-shadow:none!important}
html body.cris-na-mesa .choose-button:hover,html body.cris-na-mesa .initial-view-content button:hover,
html body.cris-na-mesa .form-button:hover,html body.cris-na-mesa .cris-button:hover{background:var(--d-sup2)!important;filter:none!important}
html body.cris-na-mesa .form-button-disabled{background:transparent!important;color:var(--d-faint)!important;border-color:var(--d-linha)!important}
html body.cris-na-mesa .form-button-delete{background:transparent!important;color:#d98a92!important;
  border:1px solid var(--d-perigo)!important;border-radius:var(--d-raio)!important}
html body.cris-na-mesa .purple-label{color:var(--d-acento)!important}
html body.cris-na-mesa .vtt-modal-content,html body.cris-na-mesa .modal-container,
html body.cris-na-mesa .sheet-modal-container,html body.cris-na-mesa .master-screen-modal-container{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra-card)!important;backdrop-filter:none!important;color:var(--d-txt)}
html body.cris-na-mesa .vtt-modal-title,html body.cris-na-mesa .modal-title{
  font-family:var(--d-serif);color:var(--d-txt)!important;letter-spacing:.04em}
html body.cris-na-mesa .token-component-active{border-color:var(--d-acento)!important;box-shadow:none!important}
/* navbar/zoom da mesa sem lilas nem glow */
html body.cris-na-mesa .navbar-container{border-color:var(--d-linha)!important;box-shadow:none!important;backdrop-filter:none!important}
html body.cris-na-mesa .navbar-container .button{color:var(--d-mut)!important;border-radius:var(--d-raio)!important}
html body.cris-na-mesa .navbar-container .button:hover{background:var(--d-sup2)!important;box-shadow:none!important;transform:none!important}
html body.cris-na-mesa .navbar-container img{filter:grayscale(.55) sepia(.28) brightness(1.08)}
@media (max-width:1023px){
  html body.cris-na-mesa .navbar-container{border-top:1px solid var(--d-linha)!important;border-radius:0!important}
}
html body.cris-na-mesa .zoom-button-container{background:var(--d-sup)!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra)!important;backdrop-filter:none!important}
html body.cris-na-mesa .zoom-button{background:var(--d-sup2)!important;background-image:none!important;
  border:0!important;border-radius:var(--d-raio)!important;color:var(--d-txt)!important;
  width:40px!important;height:40px!important}
html body.cris-na-mesa .zoom-button:hover{filter:none!important;background:var(--d-sup)!important}
html body.cris-na-mesa .zoom-value{height:40px!important;line-height:40px!important;color:var(--d-txt)!important}
html body #cris-mesa-btn{border-color:var(--d-linha2)!important;box-shadow:var(--d-sombra)!important}

/* ---------- 2. Painel Chat-Dados: .cm-ativa e botoes sem roxo ---------- */
html body #cris-mesa-painel{color:var(--d-txt)}
html body #cris-mesa-painel h3,html body #cm-modulos-aba h3{
  font-family:var(--d-rotulo);font-size:.78rem;font-weight:700;letter-spacing:.12em;
  text-transform:uppercase;color:var(--d-mut)!important}
html body .cm-abas button{color:var(--d-mut)!important}
html body .cm-abas button.cm-ativa{background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;border-color:var(--d-txt)!important;box-shadow:none!important}
html body .cm-dados button,html body .cm-ferramentas button,html body .cm-grid2 button,
html body .cm-wide,html body .cm-skin,html body .cm-tray button,html body .cm-hotbar button,
html body .cm-item button{background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important;box-shadow:none!important}
html body .cm-dados button:hover,html body .cm-ferramentas button:hover,
html body .cm-grid2 button:hover,html body .cm-wide:hover,html body .cm-skin:hover,
html body .cm-tray button:hover,html body .cm-hotbar button:hover,html body .cm-item button:hover{
  background:var(--d-sup)!important;border-color:var(--d-linha2)!important}
html body .cm-grid2 button.cm-ativa,html body .cm-wide.cm-ativa,html body .cm-skin.cm-ativa,
html body .cm-mod-cat.cm-ativa{background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;border-color:var(--d-txt)!important;box-shadow:none!important}
html body .cm-skin{border-radius:var(--d-raio-card)!important;color:var(--d-mut)!important}
html body .cm-skin.cm-ativa{color:#171310!important}
html body .cm-linha button,html body .cm-tray-rolar{background:var(--d-txt)!important;
  background-image:none!important;color:#171310!important;border:1px solid var(--d-txt)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important}
html body .cm-campo,html body .cm-linha input,html body .cm-idioma{background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important;color:var(--d-txt)!important}
html body .cm-secreta{accent-color:var(--d-acento)!important}
html body #cris-mesa-painel label:has(.cm-secreta){color:var(--d-mut)!important}
html body .cm-tray .cm-tray-d{background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important}
html body .cm-resultado small{color:var(--d-mut)!important}
html body .cm-resultado b{color:var(--d-txt)!important}
html body .cm-erro{background:var(--d-sup2)!important;border:1px solid var(--d-perigo)!important;
  color:#d98a92!important;border-radius:var(--d-raio)!important}
html body #cm-voz-status{background:var(--d-sup2)!important;border:1px solid var(--d-linha2)!important;
  color:var(--d-txt)!important;border-radius:var(--d-raio)!important}
/* chat e iniciativa sem lilas/rosa; cor de elemento so no anel do avatar */
html body .cm-msg{background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important}
html body .cm-msg b,html body .cm-msg-topo b{color:var(--d-txt)!important}
html body .cm-msg-hora{color:var(--d-faint)!important}
html body .cm-msg-texto{color:var(--d-txt)!important}
html body .cm-msg.cm-minha{background:var(--d-sup2)!important;border-color:var(--d-linha)!important;
  border-left:2px solid var(--d-acento)!important}
html body .cm-msg.cm-rolagem{background:var(--d-sup2)!important;border-color:var(--d-acento)!important}
html body .cm-msg.cm-rolagem .cm-msg-texto{color:var(--d-txt)!important}
html body .cm-avatar{border-color:var(--cm-cor,var(--d-linha2))!important;box-shadow:none!important;background:var(--d-sup2)!important}
html body .cm-el-badge,html body .cm-tag{border:1px solid var(--d-linha2)!important;color:var(--d-mut)!important;
  background:transparent!important;border-radius:2px!important;box-shadow:none!important}
html body .cm-ini{background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important}
html body .cm-ini.cm-turno{background:var(--d-sup2)!important;border-color:var(--d-acento)!important;
  box-shadow:inset 3px 0 0 var(--d-acento)!important}
html body .cm-ini button{color:var(--d-acento)!important}
html body .cm-ini-nome small,html body .cm-item small{color:var(--d-mut)!important}
html body .cm-ini-foto{border-color:var(--d-linha2)!important}
html body #cris-mesa-painel small,html body #cm-modulos-aba small{color:var(--d-mut)!important}
html body .cm-sec>summary{font-family:var(--d-rotulo);font-size:.82rem;font-weight:700;
  letter-spacing:.08em;text-transform:uppercase;color:var(--d-txt)!important}
html body .cm-sec>summary::after{color:var(--d-mut)!important}
html body .cm-balao-caixa{border-color:var(--cm-cor,var(--d-linha2))!important;
  border-radius:calc(4px*var(--cm-k))!important;box-shadow:var(--d-sombra)!important;color:var(--d-txt)!important}
html body .cm-balao-caixa::after{border-right-color:var(--cm-cor,var(--d-linha2))!important;
  border-bottom-color:var(--cm-cor,var(--d-linha2))!important}
html body .cm-balao-nome{color:var(--cm-cor,var(--d-mut))!important}
/* cutscene/handout em tela cheia */
html body .cm-tela-cheia{background:var(--d-bg)!important;color:var(--d-txt)!important}
html body .cm-tela-cheia img{border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important;box-shadow:var(--d-sombra-card)!important}
html body .cm-tela-cheia p{color:var(--d-mut)!important}
html body .cm-tela-cheia button{background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;border:1px solid var(--d-txt)!important;border-radius:var(--d-raio)!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase;box-shadow:none!important}

/* ---------- 3. Orfaos fixed: quem nao pode ficar sobre a tela ---------- */
/* sem cena: ferramentas nao ficam sobre o cartao "criar cena" */
html body.cris-na-mesa:has(.initial-view-container) :is(#cf-tools,#cf-painel,#cf-audio-btn,#cris-mesa-painel,#cris-mesa-btn,#cm-clima,#cm-visao,.zoom-button-container),
html body.cris-na-mesa:has(.no-scene-container) :is(#cf-tools,#cf-painel,#cf-audio-btn,#cris-mesa-painel,#cris-mesa-btn,#cm-clima,#cm-visao,.zoom-button-container){
  display:none!important}
/* espectador / TV / foto (foto usa cm-espectador): some TODA a UI de ferramenta */
html body.cm-espectador :is(#cf-painel,#cf-audio-btn,#cris-mesa-painel,#cm-clima,#cm-visao),
html body.cm-tv :is(#cf-painel,#cf-audio-btn,#cris-mesa-painel,#cm-clima,#cm-visao,.zoom-button-container){
  display:none!important}
/* modais do bundle abertos: audio/clima/visao tambem somem (estende 6934-6951) */
html body.cris-na-mesa:has(.modal-container) :is(#cf-audio-btn,#cm-clima,#cm-visao),
html body.cris-na-mesa:has(.vtt-modal-container) :is(#cf-tools,#cf-painel,#cf-audio-btn,#cm-clima,#cm-visao),
html body.cris-na-mesa:has(.sheet-modal-container) :is(#cf-painel,#cf-audio-btn,#cm-clima,#cm-visao),
html body.cris-na-mesa:has(.master-screen-modal-container) :is(#cf-painel,#cf-audio-btn,#cm-clima,#cm-visao){
  display:none!important}
/* drawer acima do overlay Livros (z inline 9990 < 9996) + reserva pro hamburguer */
@media (max-width:1022px){
  html body .header-content{z-index:99993!important}
  html body:has(#cris-livros) .cl-top{padding-left:4.3rem!important}
  html body .open-header-button{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
    border-radius:var(--d-raio)!important;box-shadow:var(--d-sombra)!important}
}
/* flutuantes abaixo do drawer/Livros; fim do conteudo nao rola por baixo */
html body #cris-share,html body #cris-instalar,html body #cris-elemento-btn{z-index:9985!important}
@media (max-width:1023px){
  html body:has(#cris-share){padding-bottom:calc(150px + env(safe-area-inset-bottom))!important}
}
@media (min-width:1024px){
  html body:has(#cris-share) .main-content{padding-bottom:96px!important}
}
/* elemento x Instalar app: empilha em vez de cobrir */
html body:has(#cris-elemento-btn) #cris-instalar{bottom:calc(9.4rem + env(safe-area-inset-bottom))!important}
/* skeleton: shimmer dossie, abaixo dos Livros, nunca sobre o overlay */
html body .cris-skeleton i{background:linear-gradient(90deg,var(--d-sup2),#2a251e,var(--d-sup2))!important;
  background-size:200% 100%!important;border-radius:2px!important}
html body #cris-skeleton{z-index:9990!important}
html body:has(#cris-livros) #cris-skeleton{display:none!important}
/* banners do admin: wrap sem id/classe, so inline z-index:9998 (924-947) */
html body>div[style*="z-index: 9998"],html body>div[style*="z-index:9998"]{z-index:9980!important}
html body>div[style*="z-index: 9998"] button,html body>div[style*="z-index:9998"] button{
  min-width:44px!important;min-height:44px!important}
html body.cris-na-mesa>div[style*="z-index: 9998"],
html body.cris-na-mesa>div[style*="z-index:9998"]{display:none!important}
/* offline: safe-area + reserva de topo fora da mesa */
html body #cris-offline{padding-top:calc(.45rem + env(safe-area-inset-top))!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase;font-size:.78rem!important}
html body:not(.cris-na-mesa):has(#cris-offline){padding-top:2.1rem!important}
/* clima/visao nao vazam sobre a navbar mobile; audio nao colide no desktop */
@media (max-width:1023px){
  html body #cm-clima,html body #cm-visao{inset:0 0 calc(68px + env(safe-area-inset-bottom)) 0!important}
}
@media (min-width:1024px){
  html body #cf-audio-btn{top:calc(4.2rem + env(safe-area-inset-top))!important}
}

/* ---------- 4. Modal de foto legivel (com o Bloco B) ---------- */
html body #cris-foto-modal>div{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt)!important;box-shadow:var(--d-sombra-card)!important}
html body #cris-foto-modal h2{font-family:var(--d-serif);letter-spacing:.04em}
html body #cf-fechar{min-width:44px!important;min-height:44px!important;color:var(--d-mut)!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important}
html body #cf-zoom button,html body #cf-menos,html body #cf-mais{min-height:44px!important;
  background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;
  color:var(--d-txt)!important;border-radius:var(--d-raio)!important}
html body #cf-dica{color:var(--d-mut)!important}
html body #cf-img,html body #cf-canvas{background:var(--d-inset)!important;border:1px solid var(--d-linha)!important}

/* ---------- 5. Tipografia de rotulos: Barlow uppercase ---------- */
html body .cl-btn,html body .cl-chip,html body .cl-pdf,html body .cl-btn-mini,html body .cl-pb-fab,
html body .cm-abas button,html body .cm-dados button,html body .cm-ferramentas button,
html body .cm-grid2 button,html body .cm-wide,html body .cm-skin,html body .cm-linha button,
html body .cm-tray button,html body .cm-hotbar button,html body .cm-item button,
html body .cm-tag,html body .cm-el-badge,html body .cl-oculto,html body .cl-pb-pagina,
html body #cf-painel h3,html body .cf-botoes button,html body .cf-cond button,
html body #cf-audio-btn,html body #cf-tools button small,html body .cb-grupo{
  font-family:var(--d-rotulo)!important;letter-spacing:.05em;text-transform:uppercase;font-weight:600}
html body .cf-painel-topo strong{font-family:var(--d-serif);letter-spacing:.02em}

/* ---------- 6. Medios/baixos seguros ---------- */
/* homebrew: switch que a v102 escondia volta (bundle: display:flex) */
html body .switch-container{display:flex!important}
html body .switch-button{min-height:44px!important;background:transparent!important;
  border:1px solid var(--d-linha2)!important;color:var(--d-mut)!important;border-radius:var(--d-raio)!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body .switch-container .switch-button.active{background:var(--d-txt)!important;
  color:#171310!important;border-color:var(--d-txt)!important}
/* homebrew: editor Quill snow no dossie */
html body .ql-toolbar.ql-snow{background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio) var(--d-raio) 0 0!important}
html body .ql-container.ql-snow{background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;
  border-top:0!important;border-radius:0 0 var(--d-raio) var(--d-raio)!important;
  font-family:var(--d-sans)!important;color:var(--d-txt)!important}
html body .ql-editor{color:var(--d-txt)!important;line-height:1.6}
html body .ql-editor.ql-blank::before{color:var(--d-faint)!important;font-style:normal!important}
html body .ql-snow .ql-stroke{stroke:var(--d-mut)!important}
html body .ql-snow .ql-fill{fill:var(--d-mut)!important}
html body .ql-snow .ql-picker{color:var(--d-mut)!important}
html body .ql-snow .ql-picker-options{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;box-shadow:var(--d-sombra)!important}
html body .ql-snow .ql-picker-item{color:var(--d-txt)!important}
html body .ql-snow .ql-tooltip{background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  color:var(--d-txt)!important;box-shadow:var(--d-sombra)!important;border-radius:var(--d-raio)!important}
html body .ql-snow .ql-tooltip input{background:var(--d-inset)!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha)!important}
html body .ql-snow.ql-toolbar button{min-width:36px;min-height:36px}
html body .primary-card-button,html body .tab-secondary{min-height:44px!important}
html body .card-source-container{background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important}
/* alvos de toque ficha/escudo (sem mexer no desenho dos icones) */
html body .roll-button{min-width:36px!important;min-height:36px!important}
html body .dice-button{min-width:40px!important;min-height:40px!important}
html body .defense-input input{width:2.5rem!important;height:2.25rem!important}
html body .underline-input{min-height:2.25rem!important}
html body .header-button{min-height:2.25rem!important}
html body .close-button{min-width:36px!important;min-height:36px!important}
/* blog/sobre: leitura de arquivo, sem estourar em 360px */
html body .news-container{max-width:72ch;margin-inline:auto}
html body .news-container p,html body .about-container p{text-align:left!important;
  color:var(--d-mut)!important;line-height:1.65}
html body .news-container h2,html body .about-container h1{font-family:var(--d-serif);
  text-decoration:none!important;border-bottom:2px solid var(--d-acento);padding-bottom:.3rem}
html body .blog-card{width:min(20rem,calc(100vw - 2rem))!important;box-sizing:border-box}
@media (max-width:700px){
  html body .news-container{padding-left:1rem!important;padding-right:1rem!important;margin-top:5.5rem!important}
  html body .about-container{margin-left:1rem!important;margin-right:1rem!important}
}
/* perfil + cards de agente: textos sem lilas */
html body #cris-trocar-senha button{background:transparent!important;border:1px solid var(--d-linha2)!important;
  color:var(--d-txt)!important;border-radius:var(--d-raio)!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body .user-profile-card .profile-picture{border-radius:var(--d-raio)!important}
html body .cris-card-extra{color:var(--d-mut)!important}
html body .card.cris-agent-card .register-date{color:var(--d-faint)!important}
html body .card.cris-agent-card .class{color:var(--d-mut)!important}
html body .cris-escudo-vazio p{color:var(--d-mut)!important}
/* livros: restos alem do FAB */
html body .cl-vazio{background:var(--d-sup)!important;border:1px dashed var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-mut)!important}
html body .cl-cabeca img{border-radius:var(--d-raio)!important;border:1px solid var(--d-linha)!important;
  box-shadow:var(--d-sombra)!important}
html body .cl-pb-item a{background:var(--d-sup)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important}
html body .cl-pb-pagina{border-radius:2px!important;background:transparent!important;
  border:1px solid var(--d-linha2)!important;color:var(--d-acento)!important}
html body .cl-pb-skeleton{border-radius:var(--d-raio-card)!important;
  background:linear-gradient(100deg,var(--d-sup) 40%,var(--d-sup2) 50%,var(--d-sup) 60%)!important;
  background-size:200% 100%!important}
html body .cl-thumb{background:var(--d-sup2)!important}
html body .cl-thumb:hover{transform:none!important}
html body .cl-chip:active{transform:none!important}
/* busca global: textos sem lilas */
html body .cb-grupo{color:var(--d-mut)!important}
html body .cb-meta,html body .cb-vazio,html body .cb-rodape{color:var(--d-faint)!important}
html body .cb-rodape{border-top:1px solid var(--d-linha)!important}
html body .cb-item.sel,html body .cb-item:hover{background:var(--d-sup2)!important}
html body #cris-busca-input{border-bottom:1px solid var(--d-linha)!important;color:var(--d-txt)!important}
html body .cb-fav{color:var(--d-faint)!important;min-width:40px;min-height:40px}
html body .cb-fav.on{color:var(--d-acento)!important}
/* reduced-motion: efeitos transitorios da mesa param de verdade */
@media (prefers-reduced-motion:reduce){
  html body .cm-burst,html body .cm-dano-flash{display:none!important}
  html body .cm-balao,html body #cm-clima i,html body .cf-barra.cf-baixa i{animation:none!important}
}
`;
  (document.head || document.documentElement).appendChild(st);

  /* Limpeza de orfaos ao sair da mesa (SPA): idempotente, so remove o
   * que e da mesa e para midia local. Nao toca em estado salvo, nao
   * chama API, nao mexe em rotas da mesa. Roda por intervalo porque a
   * SPA troca de rota sem reload (mesmo padrao de montar(), 5908). */
  function pararMidia(el) {
    try {
      var s = el && el.srcObject;
      if (s && s.getTracks) s.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      if (el) el.srcObject = null;
    } catch (e) {}
  }
  function limparForaDaMesa() {
    if (/^\/mesa-virtual\//.test(location.pathname)) return;
    var eraTv = !!(document.body && document.body.classList.contains('cm-tv'));
    /* RA: para a camera antes de remover o overlay */
    var ra = document.getElementById('cm-ra-ov');
    if (ra) { pararMidia(ra.querySelector('video')); ra.remove(); }
    /* voz/camera da mesa: para tracks locais (mic/camera nao seguem
       ligados fora da mesa). O peer/sinalizacao vivem na closure da
       mesa e morrem no reload; parar a track ja corta o envio. */
    pararMidia(document.getElementById('cm-voz-video'));
    ['cm-tela-cheia', 'cris-mesa-sem-acesso', 'cm-espectador-sair',
     'cm-clima', 'cm-visao', 'cm-modulos-aba'].forEach(function (id) {
      var e = document.getElementById(id); if (e) e.remove();
    });
    document.querySelectorAll('.cm-burst,.cm-dano-flash').forEach(function (e) { e.remove(); });
    /* botao "sair" do modo TV nao tem id (4911): so filhos diretos do
       body com o texto exato dos botoes que o proprio shim cria */
    if (document.body) {
      Array.prototype.forEach.call(document.body.children, function (e) {
        if (e.tagName === 'BUTTON' &&
            /^(📺 Modo TV — sair|👁 Espectador — sair)$/.test((e.textContent || '').trim())) e.remove();
      });
      document.body.classList.remove('cm-espectador', 'cm-tv', 'cm-iluminacao');
    }
    if (eraTv && document.fullscreenElement && document.exitFullscreen) {
      try { var p = document.exitFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
    /* modo foto: desarma o clique-pra-voltar se o Bloco C foi aplicado */
    if (window.__crisFotoVoltar) {
      document.removeEventListener('click', window.__crisFotoVoltar, true);
      window.__crisFotoVoltar = null;
    }
    /* orfaos de outras rotas */
    if (!/^\/novo-agente/.test(location.pathname)) {
      var pontos = document.getElementById('cris-pontos-atributos');
      if (pontos) pontos.remove();
    }
    if (!/^\/(perfil|agentes|novo-agente)/.test(location.pathname)) {
      var elemento = document.getElementById('cris-elemento-ov');
      if (elemento) elemento.remove();
    }
  }
  setInterval(limparForaDaMesa, 800); limparForaDaMesa();
  window.addEventListener('popstate', limparForaDaMesa);
})();

/* ===== v104: Campanha + Ameacas (mobile/dossie) =====
 * Campanha: botoes em grade 2 colunas sem estourar, Mesa Virtual como
 * botao de texto dossie + selo "Novidade!" em latao (sem o SVG roxo),
 * titulo clamp menor e capa com moldura. Ameacas: badge de versao fora
 * do mobile (nao cobre FICHA), engrenagem homebrew no tema, card sem
 * foto com coluna reservada + placeholder de sigilo, abas de elemento
 * com fade nas pontas e sublinhado latao/cor do elemento. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v104-campanha-ameacas-css';
  st.textContent = `
/* --- Campanha: Mesa Virtual dossie (todos os tamanhos) --- */
html body .vtt-button{position:relative;margin-top:.7rem;cursor:pointer;
  background:linear-gradient(180deg,var(--d-sup2),var(--d-sup));
  border:1px solid var(--d-linha2);border-radius:var(--d-raio);
  box-shadow:var(--d-sombra);padding:.85rem 1.4rem;box-sizing:border-box}
html body .vtt-button:hover{filter:brightness(1.08)}
html body .vtt-button:focus-visible{outline:2px solid var(--d-acento);outline-offset:2px}
html body .vtt-button img{display:none!important}
html body .vtt-button::after{content:"Jogar na Mesa Virtual do CRIS";
  font-family:var(--d-sans);font-size:1rem;font-weight:500;color:var(--d-txt);
  white-space:nowrap}
html body .vtt-new{position:absolute;top:-.65rem;right:.9rem;width:auto;height:auto;
  padding:.18rem .55rem;line-height:1.3;background:var(--d-acento);color:#171310;
  border-radius:2px;font-family:var(--d-rotulo);font-size:.68rem;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;text-align:center;z-index:2}
html body .vtt-modal-content{background:var(--d-sup)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important}
html body .vtt-modal-content .modal-button{background:var(--d-txt)!important;
  color:#171310!important;border:1px solid var(--d-txt)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.06em;text-transform:uppercase}
/* --- Campanha: capa com moldura dossie --- */
html body .campaign-img-container{background:var(--d-sup);
  border:1px solid var(--d-linha);border-radius:var(--d-raio-card);
  padding:.5rem;box-sizing:border-box}
html body .campaign-img{border:none!important;background:var(--d-inset);
  border-radius:2px;filter:saturate(.85) sepia(.18) brightness(.94)}
/* --- Ameacas/homebrew: engrenagem + menu no tema --- */
html body .card button.settings-button{width:44px;height:44px;min-width:44px;
  min-height:44px;display:grid;place-items:center;padding:0;
  background:rgba(13,11,9,.82)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;cursor:pointer}
html body .card button.settings-button:active{background:var(--d-sup2)!important}
html body .card button.settings-button .settings-img{width:22px!important;
  height:22px!important;filter:grayscale(1) brightness(1.9) sepia(.25)}
html body .card .settings-container{background:var(--d-sup)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  box-shadow:var(--d-sombra)!important}
html body .card .settings-container button{color:var(--d-txt)}
/* --- Ameacas: card de criatura, coluna da foto sempre reservada --- */
html body .card:has(>.card-flex>.img-container){height:auto!important;
  min-height:7.25rem;overflow:hidden}
html body .card>.card-flex{height:auto!important;min-height:7.25rem}
html body .card>.card-flex>.img-container{flex:0 0 104px;width:104px;
  align-self:stretch;position:relative;overflow:hidden;
  background:rgba(10,9,8,.55);border-right:1px solid var(--d-linha)}
html body .card>.card-flex>.img-container:empty{
  background-image:url(/icon-512.png);background-position:center;
  background-size:56px;background-repeat:no-repeat}
html body .card>.card-flex>.img-container .card-img{width:100%!important;
  height:100%!important;min-height:7.25rem;display:block;
  object-fit:cover!important;object-position:top center;border-radius:0!important}
html body .cris-ameaca-sem-foto{position:absolute;inset:0;display:block;
  background:url(/icon-512.png) center/56px no-repeat;
  filter:grayscale(1) sepia(.45) brightness(1.35);opacity:.55;pointer-events:none}
html body .card:has(>.card-flex) .content-container{min-width:0;flex:1 1 auto}
html body .card:has(>.card-flex) .name{padding-right:3.2rem;box-sizing:border-box}
/* --- Abas: sublinhado latao / cor do elemento (sem roxo) --- */
html body .tab-nav-container .tab{color:var(--d-mut);
  border-bottom:2px solid transparent!important}
html body .tab-nav-container .tab.active{color:var(--d-txt);
  border-bottom:2px solid var(--d-acento)!important}
html body .tab-nav-container .tab[data-cris-elemento]{display:inline-flex;
  align-items:center;gap:.35rem}
html body .tab-nav-container .tab[data-cris-elemento]::before{content:"";
  width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--d-acento)}
html body .tab-nav-container .tab[data-cris-elemento="sangue"]::before{background:var(--d-sangue)}
html body .tab-nav-container .tab[data-cris-elemento="morte"]::before{background:var(--d-morte)}
html body .tab-nav-container .tab[data-cris-elemento="energia"]::before{background:var(--d-energia)}
html body .tab-nav-container .tab[data-cris-elemento="conhecimento"]::before{background:var(--d-conhecimento)}
html body .tab-nav-container .tab[data-cris-elemento="medo"]::before{background:var(--d-medo)}
html body .tab-nav-container .tab.active[data-cris-elemento="sangue"]{border-bottom-color:var(--d-sangue)!important}
html body .tab-nav-container .tab.active[data-cris-elemento="morte"]{border-bottom-color:var(--d-morte)!important}
html body .tab-nav-container .tab.active[data-cris-elemento="energia"]{border-bottom-color:var(--d-energia)!important}
html body .tab-nav-container .tab.active[data-cris-elemento="conhecimento"]{border-bottom-color:var(--d-conhecimento)!important}
html body .tab-nav-container .tab.active[data-cris-elemento="medo"]{border-bottom-color:var(--d-medo)!important}
@media (max-width:1023px){
  /* badge de versao fora do mobile: nunca cobre FICHA ao rolar */
  html body #cris-versao{display:none!important}
  /* Campanha: grade 2 colunas, Mesa Virtual em linha propria */
  html body .header-buttons{display:grid!important;grid-template-columns:1fr 1fr;
    gap:.7rem;height:auto!important;align-items:stretch}
  html body .header-buttons .vtt-button{grid-column:1/-1;justify-self:center;
    margin:.7rem 0 .2rem;max-width:100%}
  html body .header-buttons .vtt-button::after{white-space:normal;text-align:center}
  html body .header-buttons .campaign-buttons{width:100%!important;min-width:0;
    height:auto!important;min-height:52px;padding:.6rem .35rem;box-sizing:border-box;
    white-space:normal!important;text-wrap:balance;line-height:1.2;
    font-size:.8rem;letter-spacing:.05em}
  html body .header-buttons>.campaign-buttons:only-of-type{grid-column:1/-1}
  html body .campaign-name{font-size:clamp(1.35rem,6vw,1.75rem)!important;
    line-height:1.2;text-wrap:balance;overflow-wrap:anywhere}
  html body .campaign-img{width:100%!important;max-width:100%!important;
    height:11rem;object-fit:contain}
  /* Abas de elemento: rolagem clara, fade nas duas pontas */
  html body .tab-nav-container{gap:.9rem!important;scroll-snap-type:x proximity;
    scroll-padding-inline:4.1rem 2.6rem;
    mask-image:linear-gradient(90deg,transparent,#000 4.2rem,#000 calc(100% - 2.2rem),transparent)}
  html body .tab-nav-container .tab{flex:0 0 auto!important;scroll-snap-align:start;
    min-height:44px;padding:.35rem .1rem;font-size:.8rem;letter-spacing:.1em;
    white-space:nowrap}
}
@media (max-width:700px){
  html body .card>.card-flex>.img-container{flex-basis:84px;width:84px}
  html body .cris-ameaca-sem-foto{background-size:52px}
}
`;
  (document.head || document.documentElement).appendChild(st);

  var ELEMENTOS = { sangue: 1, morte: 1, energia: 1, conhecimento: 1, medo: 1 };

  function placeholderAmeacas() {
    document.querySelectorAll('.card>.card-flex>.img-container').forEach(function (box) {
      var img = box.querySelector('img.card-img');
      var ph = box.querySelector('.cris-ameaca-sem-foto');
      var quebrada = img && img.complete && img.naturalWidth === 0 && img.src;
      if (img && !img.dataset.crisPhErro) {
        img.dataset.crisPhErro = '1';
        img.addEventListener('error', function () { img.style.display = 'none'; tick104CA(); });
      }
      if ((!img || quebrada || img.style.display === 'none') && !ph) {
        var s = document.createElement('span');
        s.className = 'cris-ameaca-sem-foto';
        s.setAttribute('aria-hidden', 'true');
        box.appendChild(s);
      } else if (img && !quebrada && img.style.display !== 'none' && ph) {
        ph.remove();
      }
    });
  }

  function abasElemento() {
    document.querySelectorAll('.tab-nav-container').forEach(function (nav) {
      nav.querySelectorAll('.tab').forEach(function (tab) {
        var nome = (tab.textContent || '').trim().toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (ELEMENTOS[nome]) {
          if (tab.dataset.crisElemento !== nome) tab.dataset.crisElemento = nome;
        } else if (tab.dataset.crisElemento) {
          delete tab.dataset.crisElemento;
        }
      });
      /* centraliza a aba ativa uma vez por troca (sem brigar com a rolagem) */
      var ativa = nav.querySelector('.tab.active');
      var chave = ativa ? (ativa.textContent || '').trim() : '';
      if (ativa && nav.dataset.crisAbaAtiva !== chave) {
        nav.dataset.crisAbaAtiva = chave;
        var r = nav.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight && nav.scrollWidth > nav.clientWidth) {
          ativa.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
        }
      }
    });
  }

  function mesaVirtualAcessivel() {
    document.querySelectorAll('.vtt-button').forEach(function (btn) {
      if (btn.dataset.crisVtt) return;
      btn.dataset.crisVtt = '1';
      btn.setAttribute('role', 'button');
      btn.setAttribute('tabindex', '0');
      btn.setAttribute('aria-label', 'Jogar na Mesa Virtual do CRIS');
      btn.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); btn.click(); }
      });
    });
  }

  function tick104CA() {
    placeholderAmeacas();
    abasElemento();
    mesaVirtualAcessivel();
  }
  setInterval(tick104CA, 1400);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick104CA);
  else tick104CA();
})();

/* ===== v104: Livros + Homebrew =====
 * FAB so-icone no mobile sem borda roxa; Abrir/Baixar em todos os cards
 * de arquivo (galeria/ZIP inclusive); abas cabendo na largura; meta sem
 * quebrar numero+unidade; placeholder de sigilo dossie nos cards sem
 * capa/foto (Livros e Homebrew, URL quebrada inclusive); switch sim/nao
 * de volta; Quill snow no tema dossie; drawer acima do overlay de
 * Livros. Bloco autocontido: CSS + tick idempotente, sem editar as
 * funcoes existentes. */
(function () {
  'use strict';
  var st = document.createElement('style'); st.id = 'cris-v104-lh-css';
  st.textContent = `
/* --- Livros: FAB sem borda roxa; mobile so-icone 52x52 --- */
html body .cl-pb-fab{border:1px solid var(--d-txt)!important}
@media (max-width:700px){
  html body .cl-pb-fab{width:52px;height:52px;min-height:52px;padding:0;gap:0;
    justify-content:center;font-size:0;
    right:calc(.85rem + env(safe-area-inset-right,0px));
    bottom:calc(.85rem + env(safe-area-inset-bottom,0px))}
  html body .cl-pb-fab svg{width:22px;height:22px}
}
/* drawer acima do overlay de Livros (9996) e do hamburguer (99992);
   classe posta pelo tick no ancestral fixed do menu */
html body .cris-drawer-sobre-livros{z-index:99997!important}
/* hamburguer (fixed 46px, z-99992) nao cobre o topo dos Livros */
@media (max-width:900px){
  html body #cris-livros .cl-top{padding-left:4rem}
}
/* --- Livros: abas de secao cabendo na largura mobile --- */
@media (max-width:700px){
  html body .cl-chips{-webkit-mask-image:none!important;mask-image:none!important}
  html body .cl-secoes{overflow-x:auto;scroll-padding-inline:.1rem}
  html body .cl-secoes .cl-chip{flex:1 1 0;min-width:max-content;
    padding:.55rem .35rem;font-size:.78rem;letter-spacing:.02em;text-align:center}
}
/* --- Livros: meta/titulo/acoes alinhados, Abrir/Baixar sempre visiveis --- */
html body .cl-livro-info b{min-height:2.5em}
html body .cl-livro-info>span:not(.cl-total){overflow-wrap:normal}
html body .cl-pdf-card .cl-arq-acoes,html body .cl-extra-card .cl-arq-acoes{
  display:flex!important;gap:.5rem;margin-top:auto;padding:0 .9rem 1rem}
html body .cl-pdf-card .cl-arq-acoes .cl-btn-mini,
html body .cl-extra-card .cl-arq-acoes .cl-btn-mini,
html body .cl-extra-card .cl-arq-acoes .cl-total{flex:1}
/* "Abrir galeria" de volta so no card de galeria/ZIP (estante segue oculta) */
html body .cl-extra-card .cl-livro-info .cl-total,
html body .cl-extra-card .cl-arq-acoes .cl-total{
  display:inline-flex!important;align-items:center;justify-content:center;
  min-height:44px;padding:.6rem 1rem;margin-top:0;
  background:transparent;color:var(--d-txt);
  border:1px solid var(--d-linha);border-radius:var(--d-raio);
  font-size:.88rem;font-weight:700;letter-spacing:normal;text-transform:none}
html body .cl-extra-card.indisponivel .cl-total{opacity:.45}
/* --- Livros: placeholder de capa (sigilo dossie) --- */
html body .cl-livro.cl-sem-capa>img,html body .cl-cabeca.cl-sem-capa>img,
html body .cl-thumb.cl-sem-capa>img{display:none!important}
html body .cl-capa-vazia{position:relative;box-sizing:border-box;width:100%;
  aspect-ratio:444/596;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:.9rem;padding:1.1rem .9rem;text-align:center;white-space:normal;
  overflow:hidden;border-bottom:1px solid var(--d-linha);
  background:radial-gradient(80% 55% at 50% 38%,rgba(176,138,79,.10),transparent 65%),
    linear-gradient(180deg,var(--d-sup2),var(--d-sup))}
html body .cl-capa-vazia::before{content:"";flex:none;
  width:min(62%,150px);aspect-ratio:1;
  background:url(/icon-512.png) center/contain no-repeat;
  filter:grayscale(1) sepia(.6) saturate(2.2) hue-rotate(-8deg) brightness(1.1);
  opacity:.55}
html body .cl-capa-vazia-titulo{font-family:var(--d-serif);font-size:1.02rem;
  line-height:1.3;color:var(--d-txt);display:-webkit-box;
  -webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
html body .cl-capa-vazia::after{content:"";flex:none;width:44px;height:2px;
  background:var(--d-acento)}
html body .cl-capa-vazia--cabeca{width:118px;flex:none;align-self:flex-start;
  gap:.55rem;padding:.8rem .6rem;border:1px solid var(--d-linha);
  border-radius:var(--d-raio)}
html body .cl-capa-vazia--cabeca::before{width:54px}
html body .cl-capa-vazia--cabeca .cl-capa-vazia-titulo{font-size:.8rem;
  -webkit-line-clamp:2}
@media (max-width:480px){html body .cl-capa-vazia--cabeca{width:92px}}
html body .cl-capa-vazia--thumb{aspect-ratio:1/1;border-bottom:0}
html body .cl-capa-vazia--thumb::before{width:46%}
html body .cl-capa-vazia--thumb .cl-capa-vazia-titulo,
html body .cl-capa-vazia--thumb::after{display:none}
/* --- Homebrew: placeholder de foto (banner dessaturado + sigilo + inicial) --- */
html body .hb-foto-vazia{--hb-banner:url(/img/realidade-banner.webp);
  --hb-cor:var(--d-acento);position:relative;overflow:hidden;flex:none;
  box-sizing:border-box;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:.3rem;background:var(--d-sup);
  border:1px solid var(--d-linha);border-radius:var(--d-raio-card);
  box-shadow:inset 0 2px 0 var(--hb-cor)}
html body .hb-foto-vazia::before{content:"";position:absolute;inset:0;
  background-image:var(--hb-banner);background-size:cover;background-position:center;
  filter:saturate(.3) brightness(.5) sepia(.25);opacity:.85}
html body .hb-foto-vazia::after{content:"";order:1;position:relative;z-index:1;
  width:44%;aspect-ratio:1;background:url(/icon-512.png) center/contain no-repeat;
  filter:grayscale(1) sepia(.6) saturate(2.2) hue-rotate(-8deg) brightness(1.1);
  opacity:.6}
html body .hb-foto-inicial{order:2;position:relative;z-index:1;
  font-family:var(--d-serif);font-size:1.6rem;line-height:1;color:var(--d-txt);
  text-shadow:0 1px 6px rgba(0,0,0,.8)}
html body .hb-el-sangue{--hb-banner:url(/img/sangue-banner.webp);--hb-cor:var(--d-sangue)}
html body .hb-el-morte{--hb-banner:url(/img/morte-banner.webp);--hb-cor:var(--d-morte)}
html body .hb-el-energia{--hb-banner:url(/img/energia-banner.webp);--hb-cor:var(--d-energia)}
html body .hb-el-conhecimento{--hb-banner:url(/img/conhecimento-banner.webp);--hb-cor:var(--d-conhecimento)}
html body .hb-el-medo{--hb-banner:url(/img/medo-banner.webp);--hb-cor:var(--d-medo)}
html body .hb-el-realidade{--hb-banner:url(/img/realidade-banner.webp);--hb-cor:var(--d-acento)}
/* criatura: mesma coluna dos cards com foto (84px mobile / 104px) */
html body .card-flex>.img-container:has(>.hb-foto-vazia){flex:none}
html body .card-flex>.content-container{min-width:0}
html body .hb-foto-criatura{width:104px;height:7.25rem;border:0;
  border-right:1px solid var(--d-linha);border-radius:4px 0 0 4px}
@media (max-width:480px){html body .hb-foto-criatura{width:84px}}
/* poder/ritual/item: mesma caixa 8x8rem da .card-image, margens do bundle */
html body .hb-foto-card{width:8rem;height:8rem}
html body .hb-foto-poder{margin-top:.75rem}
html body .hb-foto-ritual{margin:.75rem 1rem 0 0}
html body .hb-foto-item{margin-top:.75rem}
html body .hb-foto-item-el{margin:.75rem 1rem 0 0}
@media (max-width:1023px){
  html body .hb-foto-ritual{margin:.5rem 0 0 1rem}
  html body .hb-foto-item{margin-top:.5rem}
  html body .hb-foto-item-el{margin:.5rem 0 0 1rem}
}
/* --- Homebrew/formularios: switch sim/nao de volta (v102 escondia) --- */
html body div.switch-container{display:flex!important;max-width:100%}
html body .switch-container .switch-button{flex:1 1 0;min-width:0;min-height:44px;
  padding:.55rem .8rem;background:transparent!important;
  border:1px solid var(--d-linha2)!important;border-radius:0!important;
  color:var(--d-mut)!important;font-family:var(--d-rotulo);font-size:.78rem;
  font-weight:700;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
html body .switch-container .switch-button:first-of-type{
  border-radius:var(--d-raio) 0 0 var(--d-raio)!important}
html body .switch-container .switch-button:last-of-type{
  border-radius:0 var(--d-raio) var(--d-raio) 0!important;border-left:0!important}
html body .switch-container .switch-button.active{background:var(--d-txt)!important;
  border-color:var(--d-txt)!important;color:#171310!important}
/* --- Homebrew: editor Quill snow no tema dossie escuro --- */
html body .ql-toolbar.ql-snow{background:var(--d-sup2)!important;
  border:1px solid var(--d-linha)!important;border-bottom:0!important;
  border-radius:var(--d-raio) var(--d-raio) 0 0;font-family:var(--d-rotulo)}
html body .ql-container.ql-snow{background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important;
  border-radius:0 0 var(--d-raio) var(--d-raio);
  font-family:var(--d-sans);color:var(--d-txt)}
html body .ql-editor{color:var(--d-txt);line-height:1.6}
html body .ql-editor.ql-blank::before{color:var(--d-faint)!important;font-style:normal}
html body .ql-editor a{color:var(--d-acento)}
html body .ql-editor blockquote{border-left:2px solid var(--d-acento);color:var(--d-mut)}
html body .ql-editor pre.ql-syntax{background:var(--d-sup2)!important;
  border:1px solid var(--d-linha);color:var(--d-txt)}
html body .ql-snow .ql-stroke{stroke:var(--d-mut)!important}
html body .ql-snow .ql-fill,html body .ql-snow .ql-stroke.ql-fill{fill:var(--d-mut)!important}
html body .ql-snow button:hover .ql-stroke,
html body .ql-snow button.ql-active .ql-stroke,
html body .ql-snow .ql-picker-label:hover .ql-stroke,
html body .ql-snow .ql-picker-label.ql-active .ql-stroke{stroke:var(--d-acento)!important}
html body .ql-snow button:hover .ql-fill,
html body .ql-snow button.ql-active .ql-fill{fill:var(--d-acento)!important}
html body .ql-snow .ql-picker{color:var(--d-mut)}
html body .ql-snow .ql-picker-label{color:var(--d-mut)!important;border-color:transparent!important}
html body .ql-snow .ql-picker-label:hover,
html body .ql-snow .ql-picker-label.ql-active{color:var(--d-acento)!important}
html body .ql-snow .ql-picker-options{background:var(--d-sup)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio);
  box-shadow:0 18px 44px rgba(0,0,0,.55)}
html body .ql-snow .ql-picker-item{color:var(--d-mut)}
html body .ql-snow .ql-picker-item:hover,
html body .ql-snow .ql-picker-item.ql-selected{color:var(--d-acento)!important}
html body .ql-snow .ql-color-picker .ql-picker-item{border-color:var(--d-linha)}
html body .ql-snow .ql-tooltip{background:var(--d-sup2)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio);
  color:var(--d-txt)!important;box-shadow:0 18px 44px rgba(0,0,0,.55)}
html body .ql-snow .ql-tooltip input[type="text"]{background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important;color:var(--d-txt)!important}
html body .ql-snow .ql-tooltip a{color:var(--d-acento)!important}
`;
  (document.head || document.documentElement).appendChild(st);

  var ELEMENTOS = ['sangue', 'morte', 'energia', 'conhecimento', 'medo', 'realidade'];
  function semAcento(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function elementoDeTexto(txt) {
    var t = semAcento(txt);
    for (var i = 0; i < ELEMENTOS.length; i++) {
      if (t.indexOf(ELEMENTOS[i]) >= 0) return ELEMENTOS[i];
    }
    return 'realidade';
  }
  function inicialDe(nome) {
    var n = String(nome || '').trim();
    return n ? n.charAt(0).toUpperCase() : '—';
  }
  function quebrada(img) {
    return !!(img && img.getAttribute('src') && img.complete && img.naturalWidth === 0);
  }

  /* ---------- Livros ---------- */
  function livrosFab(ov) {
    var fab = ov.querySelector('#cl-pb-fab');
    if (!fab || fab.dataset.v104fab) return;
    fab.dataset.v104fab = '1';
    fab.setAttribute('aria-label', 'Buscar nos PDFs');
    fab.setAttribute('title', 'Buscar nos PDFs');
  }
  function livrosAbaAtiva(ov) {
    var ativa = ov.querySelector('#cl-secoes .cl-chip.ativo');
    if (!ativa) return;
    var chave = ativa.getAttribute('data-secao') || ativa.textContent;
    if (ov.dataset.v104aba === chave) return;
    ov.dataset.v104aba = chave;
    if (ativa.scrollIntoView) ativa.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function livrosMeta(ov) {
    ov.querySelectorAll('.cl-livro-info>span:not(.cl-total),.cl-pdf-meta,' +
      '.cl-thumb small,.cl-cabeca p:not(.cl-desc)').forEach(function (el) {
      var antes = el.textContent;
      var depois = antes
        .replace(/^1 arquivo · (?=\d)/, '')
        .replace(/(\d(?:[.,]\d+)?) (B|KB|MB|GB)\b/g, '$1\u00A0$2');
      if (depois !== antes) el.textContent = depois;
    });
  }
  function acaoLink(texto, href, primario, baixar) {
    var a = document.createElement('a');
    a.className = 'cl-btn-mini' + (primario ? ' primario' : '');
    a.href = href; a.textContent = texto;
    if (baixar) a.setAttribute('download', '');
    else { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function livrosAcoes(ov) {
    /* card de galeria/ZIP: "Abrir galeria" + Baixar ZIP na mesma linha */
    ov.querySelectorAll('.cl-extra-card:not([data-v104acoes])').forEach(function (card) {
      card.dataset.v104acoes = '1';
      var total = card.querySelector('.cl-total');
      var acoes = document.createElement('span');
      acoes.className = 'cl-arq-acoes';
      if (total) acoes.appendChild(total); /* move o CTA para a linha de acoes */
      var id = card.getAttribute('data-extra');
      if (card.disabled || card.classList.contains('indisponivel')) {
        var off = document.createElement('span');
        off.className = 'cl-btn-mini desabilitado';
        off.setAttribute('aria-disabled', 'true');
        off.textContent = 'Baixar ZIP';
        acoes.appendChild(off);
      } else if (id) {
        var baixar = acaoLink('Baixar ZIP',
          '/__cris/livros/arquivo/' + encodeURIComponent(id), false, true);
        baixar.addEventListener('click', function (e) { e.stopPropagation(); });
        acoes.appendChild(baixar);
      }
      card.appendChild(acoes);
    });
    /* ZIP sem galeria e entradas da galeria: Abrir ao lado de Baixar */
    ov.querySelectorAll('.cl-pdf-card .cl-arq-acoes:not([data-v104abrir]),' +
      '.cl-item .cl-arq-acoes:not([data-v104abrir])').forEach(function (acoes) {
      acoes.dataset.v104abrir = '1';
      var baixar = acoes.querySelector('a[download]');
      if (!baixar || acoes.querySelector('a[target="_blank"]')) return;
      if (acoes.closest('.cl-item') && acoes.closest('.cl-item').querySelector('audio')) return;
      var href = (baixar.getAttribute('href') || '').replace(/([?&])download=1&?/, '$1')
        .replace(/[?&]$/, '');
      acoes.insertBefore(acaoLink('Abrir', href, true, false), acoes.firstChild);
      baixar.classList.remove('primario');
    });
  }
  function tituloDoCard(card) {
    var b = card.querySelector('.cl-livro-info b');
    if (b) {
      var clone = b.cloneNode(true);
      clone.querySelectorAll('.cl-oculto').forEach(function (s) { s.remove(); });
      return clone.textContent.trim();
    }
    var h2 = card.querySelector('h2');
    return h2 ? h2.textContent.trim() : '';
  }
  function capaVazia(img, tipo) {
    var pai = img.parentElement;
    if (!pai) return;
    pai.classList.add('cl-sem-capa');
    if (pai.querySelector(':scope > .cl-capa-vazia')) return;
    var ph = document.createElement('span');
    ph.className = 'cl-capa-vazia' + (tipo ? ' cl-capa-vazia--' + tipo : '');
    ph.setAttribute('aria-hidden', 'true');
    var t = document.createElement('span');
    t.className = 'cl-capa-vazia-titulo';
    t.textContent = tituloDoCard(pai);
    ph.appendChild(t);
    pai.insertBefore(ph, img);
  }
  function capaReal(img) {
    var pai = img.parentElement;
    if (!pai) return;
    pai.classList.remove('cl-sem-capa');
    var ph = pai.querySelector(':scope > .cl-capa-vazia');
    if (ph) ph.remove();
    img.style.visibility = '';
  }
  function livrosCapas(ov) {
    var alvos = [
      ['.cl-livro > img', ''],
      ['.cl-cabeca > img', 'cabeca'],
      ['.cl-thumb > img', 'thumb']
    ];
    alvos.forEach(function (par) {
      ov.querySelectorAll(par[0]).forEach(function (img) {
        var tipo = par[1];
        if (!img.dataset.v104capa) {
          img.dataset.v104capa = '1';
          img.addEventListener('load', function () { capaReal(img); });
          img.addEventListener('error', function () { capaVazia(img, tipo); });
        }
        if (img.complete && img.naturalWidth > 0) capaReal(img);
        else capaVazia(img, tipo); /* sem capa ou ainda carregando */
      });
    });
  }
  /* drawer acima do overlay de Livros (mesmo walk do fix existente) */
  function drawerSobreLivros() {
    var aberto = !!document.getElementById('cris-livros');
    document.querySelectorAll('.nav-link').forEach(function (a) {
      if (!/Agentes/.test(a.textContent)) return;
      var el = a;
      for (var i = 0; i < 8 && el.parentElement; i++) {
        el = el.parentElement;
        var pos = getComputedStyle(el).position;
        if (pos === 'fixed' || pos === 'absolute') {
          /* classe + !important: o fix antigo reseta o zIndex inline
             para 9990 a cada 1,5s, entao inline aqui perderia a corrida */
          el.classList.toggle('cris-drawer-sobre-livros', aberto);
          break;
        }
      }
    });
  }

  /* ---------- Homebrew ---------- */
  function fotoVazia(elemento, nome, classe) {
    var ph = document.createElement('div');
    ph.className = 'hb-foto-vazia hb-el-' + elemento + ' ' + classe;
    ph.setAttribute('aria-hidden', 'true');
    var ini = document.createElement('span');
    ini.className = 'hb-foto-inicial';
    ini.textContent = inicialDe(nome);
    ph.appendChild(ini);
    return ph;
  }
  function vigiarImg(img, mostrar, esconder) {
    if (!img.dataset.v104img) {
      img.dataset.v104img = '1';
      img.addEventListener('load', esconder);
      img.addEventListener('error', mostrar);
    }
    if (quebrada(img)) mostrar();
    else if (img.complete && img.naturalWidth > 0) esconder();
  }
  function homebrewCriaturas() {
    document.querySelectorAll('.card > .card-flex > .img-container')
      .forEach(function (box) {
        var card = box.closest('.card');
        var nomeEl = card.querySelector('.content-container .name');
        var nome = nomeEl ? nomeEl.textContent : '';
        var estilo = card.getAttribute('style') || '';
        var m = estilo.match(/(sangue|morte|energia|conhecimento|medo|realidade)-banner/);
        var elemento = m ? m[1] : 'realidade';
        var img = box.querySelector('img.card-img');
        function mostrar() {
          if (img) img.style.display = 'none';
          if (!box.querySelector('.hb-foto-vazia')) {
            box.appendChild(fotoVazia(elemento, nome, 'hb-foto-criatura'));
          }
        }
        function esconder() {
          if (img) img.style.display = '';
          var ph = box.querySelector('.hb-foto-vazia');
          if (ph) ph.remove();
        }
        if (!img) mostrar();
        else vigiarImg(img, mostrar, esconder);
      });
  }
  function homebrewCards() {
    /* poder/ritual/item expandidos: ancora onde a .card-image moraria */
    document.querySelectorAll('.card').forEach(function (card) {
      if (card.querySelector('.card-flex')) return; /* criatura: acima */
      var titulo = card.querySelector('.header .title');
      if (!titulo) return;
      var ancora = card.querySelector('.card-info-image-container');
      var poder = false;
      if (!ancora) {
        var conteudo = card.querySelector('.content');
        if (conteudo && conteudo.querySelector(':scope > .ritual-circle')) {
          ancora = conteudo; poder = true;
        }
      }
      if (!ancora) return; /* fechado: nao injeta */
      var selo = card.querySelector('.ritual-circle h3,.item-element h3');
      var elemento = elementoDeTexto(selo ? selo.textContent : '');
      var classe = 'hb-foto-card ' + (poder ? 'hb-foto-poder'
        : card.querySelector('.ritual-info') ? 'hb-foto-ritual'
        : card.querySelector('.item-element') ? 'hb-foto-item-el' : 'hb-foto-item');
      var img = card.querySelector('img.card-image');
      function mostrar() {
        if (img) img.style.display = 'none';
        if (ancora.querySelector(':scope > .hb-foto-vazia')) return;
        var ph = fotoVazia(elemento, titulo.textContent, classe);
        if (poder) {
          var circulo = ancora.querySelector(':scope > .ritual-circle');
          ancora.insertBefore(ph, circulo ? circulo.nextSibling : ancora.firstChild);
        } else ancora.appendChild(ph);
      }
      function esconder() {
        if (img) img.style.display = '';
        var ph = ancora.querySelector(':scope > .hb-foto-vazia');
        if (ph) ph.remove();
      }
      if (!img) mostrar();
      else vigiarImg(img, mostrar, esconder);
    });
  }

  function tick() {
    var ov = document.getElementById('cris-livros');
    if (ov) { livrosFab(ov); livrosAbaAtiva(ov); livrosMeta(ov); livrosAcoes(ov); livrosCapas(ov); }
    drawerSobreLivros();
    homebrewCriaturas();
    homebrewCards();
  }
  var timer = null;
  function agendar() {
    if (timer) return;
    timer = setTimeout(function () { timer = null; tick(); }, 120);
  }
  new MutationObserver(agendar).observe(document.documentElement,
    { childList: true, subtree: true });
  setInterval(tick, 1500);
  tick();
})();

/* ===== v104: atributos/criacao + barras medalhao/runas/veias =====
 * Simbolo de atributos original permanece (so brightness escopado);
 * cards de agente/campanha com VIDA/SANIDADE/ESFORCO no estilo da ficha
 * (TIPOS/icones/veias de #cris-barras-ficha); ficha/escudo alinhados. */
(function () {
  'use strict';
  var veias = (window.CrisBarrasFicha && window.CrisBarrasFicha.veias) || '';
  if (!document.getElementById('cris-runas-def')) {
    var d = document.createElement('div'); d.id = 'cris-runas-def';
    d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
      '<path id="cris-runas-circulo" d="M50,50 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs></svg>';
    (document.body || document.documentElement).appendChild(d);
  }
  if (!document.getElementById('cris-v104-atributos-barras-css')) {
    var st = document.createElement('style'); st.id = 'cris-v104-atributos-barras-css';
    st.textContent = `
/* --- atributos: simbolo branco forte, sem remover/substituir --- */
html body .att-image,html body .attr-image{filter:brightness(1.3) contrast(1.05)!important;opacity:1!important}
/* valores sem cobrir rotulos: excecao ao min-height/borda mobile (v102/v103),
   restaura a geometria original do bundle (so border-bottom) */
html body .image-container:has(> .att-image) > .input{
  min-height:0!important;height:auto!important;padding:0!important;
  border:0!important;border-bottom:1px solid rgba(236,229,216,.55)!important;
  border-radius:0!important;background:transparent!important;box-shadow:none!important;
  color:#fff!important;font-family:var(--d-serif,Georgia,serif);text-align:center;
  width:3rem!important;font-size:42px!important}
html body .image-container:has(> .att-image) > .input:focus{
  border-bottom-color:var(--d-acento,#b08a4f)!important}
@media (max-width:1023px){
  html body .image-container:has(> .att-image) > .input{width:2.4rem!important;font-size:26px!important}
  /* hamburguer nao sobrepoe stepper/texto da criacao; fundo opaco ao rolar */
  html body.cris-criacao .stepper-container{margin-top:4.8rem!important}
  html body .open-header-button{background:#14110d!important;box-shadow:0 10px 26px rgba(0,0,0,.55)!important}
}
/* criacao limpa: sem badge de versao nem botao de elemento orfao */
html body.cris-criacao #cris-versao,html body.cris-criacao #cris-elemento-btn{display:none!important}

/* --- runas ao redor do medalhao (cards + ficha/escudo) --- */
html body .cris-runas{position:absolute;inset:-.7rem;width:calc(100% + 1.4rem);
  height:calc(100% + 1.4rem);overflow:visible;pointer-events:none}
html body .cris-runas text{fill:rgba(236,229,216,.55);font-family:Georgia,serif;
  font-size:8.5px;letter-spacing:2.2px}
html body .cris-medalhao .cris-runas{inset:-.55rem;width:calc(100% + 1.1rem);height:calc(100% + 1.1rem)}
html body .master-info-bar-container .cris-medalhao .cris-runas{inset:-.35rem;width:calc(100% + .7rem);height:calc(100% + .7rem)}
html body .cris-medalhao:has(> .cris-runas)::after{display:none}

/* --- cards de agente/campanha: 3 barras estilo ficha (previa v2) --- */
html body .cris-barra-card{position:relative;padding-left:3.4rem;margin:.85rem 0 .35rem}
html body .cris-barra-topo{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:.15rem}
html body .cris-barra-topo b{font-family:Georgia,serif;font-size:1rem;font-weight:700;
  letter-spacing:.14em;color:#ece5d8;text-shadow:0 1px 3px #000}
html body .cris-medalhao-card{position:absolute;left:-.15rem;bottom:-.5rem;width:3.55rem;height:3.55rem;
  border-radius:50%;z-index:3;display:flex;align-items:center;justify-content:center;
  border:2.5px solid rgba(255,255,255,.92);pointer-events:none;
  box-shadow:0 6px 18px rgba(0,0,0,.7),inset 0 0 12px rgba(0,0,0,.45)}
html body .cris-medalhao-card > svg:not(.cris-runas){width:2.2rem;height:2.2rem;
  filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
/* neutraliza mini-barra neon antiga e o achatamento v102 (6px quadrado) */
html body .cris-barra-card .cris-mini-barra{position:relative;height:1.75rem!important;
  border-radius:4px!important;background:linear-gradient(180deg,#26262e,#141419)!important;
  border:1px solid rgba(255,255,255,.45)!important;overflow:hidden;margin:0!important;
  box-shadow:inset 0 3px 8px rgba(0,0,0,.8)!important}
html body .cris-barra-card .cris-mini-barra i{display:block;height:100%;border-radius:0!important;
  box-shadow:inset 0 3px 5px rgba(255,255,255,.30),inset 0 -5px 8px rgba(0,0,0,.45)!important;
  transition:width .35s}
html body .cris-barra-card .cris-mini-barra::after{content:"";position:absolute;inset:0;
  background-image:url("${veias}");background-size:160px 100%;pointer-events:none;z-index:1}
html body .cris-barra-valor{position:absolute;inset:0;z-index:2;display:flex;align-items:center;
  justify-content:space-between;padding:0 .55rem 0 1.1rem;color:#fff;line-height:1;
  text-shadow:0 1px 3px #000,0 0 6px rgba(0,0,0,.85)}
html body .cris-barra-valor b{font-size:1rem;font-weight:900;letter-spacing:.05em;
  font-variant-numeric:tabular-nums}
html body .cris-barra-valor .cris-seta{opacity:.8;font-size:1.05rem;font-weight:900}
html body .card.cris-agent-card .cris-card-extra{margin-top:.4rem}
html body .cris-barra-card + .cris-card-meta{margin-top:.8rem}

/* --- ficha/escudo: mesma paleta viva, gradiente + veias no trilho todo --- */
html body .info-bar{border:1px solid rgba(255,255,255,.45)!important;border-radius:4px!important;
  background:linear-gradient(180deg,#26262e,#141419)!important;overflow:hidden;
  box-shadow:inset 0 3px 8px rgba(0,0,0,.8)!important}
html body .info-bar::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;
  background-image:url("${veias}");background-size:160px 100%}
html body .info-bar-fill::after{display:none!important}
html body .info-bar-components{position:relative;z-index:2}
html body .info-bar-label{font-family:Georgia,serif;font-size:1rem;font-weight:700;
  letter-spacing:.14em;color:#ece5d8!important}
html body .master-info-bar-container .info-bar-label{font-size:.8rem}
html body .info-bar-container:has(.cris-medalhao[data-tipo="VIDA"]) .info-bar-fill{
  background:linear-gradient(180deg,#c1272d,#9e1420 55%,#9e1420)!important}
html body .info-bar-container:has(.cris-medalhao[data-tipo="MORRENDO"]) .info-bar-fill{
  background:linear-gradient(180deg,#b22222,#621a1a 55%,#621a1a)!important}
html body .info-bar-container:has(.cris-medalhao[data-tipo="SANIDADE"]) .info-bar-fill{
  background:linear-gradient(180deg,#8e24aa,#6d1b9e 55%,#6d1b9e)!important}
html body .info-bar-container:has(.cris-medalhao[data-tipo="ENLOUQUECENDO"]) .info-bar-fill{
  background:linear-gradient(180deg,#7b2dbe,#46295a 55%,#46295a)!important}
html body .info-bar-container:has(.cris-medalhao[data-tipo="ESFORÇO"]) .info-bar-fill{
  background:linear-gradient(180deg,#e0a106,#c07f02 55%,#c07f02)!important}
html body .info-bar-container:has(.cris-medalhao[data-tipo="DETERMINAÇÃO"]) .info-bar-fill{
  background:linear-gradient(180deg,#22b8d8,#0089a8 55%,#0089a8)!important}

/* --- exposicao (modulos): trilho/veias da ficha --- */
html body .cris-exposicao-barra{position:relative;height:12px;border-radius:3px;
  background:linear-gradient(180deg,#26262e,#141419);border:1px solid rgba(255,255,255,.28);
  overflow:hidden;margin-top:5px;box-shadow:inset 0 2px 5px rgba(0,0,0,.8)}
html body .cris-exposicao-barra i{display:block;height:100%;
  box-shadow:inset 0 2px 3px rgba(255,255,255,.25),inset 0 -3px 5px rgba(0,0,0,.45)}
html body .cris-exposicao-barra::after{content:"";position:absolute;inset:0;pointer-events:none;
  background-image:url("${veias}");background-size:160px 100%}
@media (prefers-reduced-motion:reduce){
  html body .cris-barra-card .cris-mini-barra i{transition:none}
}
`;
    (document.head || document.documentElement).appendChild(st);
  }
  var RUNAS = '<svg class="cris-runas" viewBox="0 0 100 100" aria-hidden="true"><text>' +
    '<textPath href="#cris-runas-circulo" textLength="274" lengthAdjust="spacingAndGlyphs">' +
    'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ</textPath></text></svg>';
  function vigiar() {
    if (!document.body) return;
    document.body.classList.toggle('cris-criacao', /^\/novo-agente/.test(location.pathname));
    document.querySelectorAll('.info-bar-container .cris-medalhao').forEach(function (m) {
      if (!m.querySelector(':scope > .cris-runas')) m.insertAdjacentHTML('afterbegin', RUNAS);
    });
  }
  setInterval(vigiar, 900); vigiar();
})();

/* ===== v104 QA: ajustes finos pos-foto ===== */
(function () {
  if (document.getElementById('cris-v104-qa-css')) return;
  var st = document.createElement('style'); st.id = 'cris-v104-qa-css';
  st.textContent = `
html body .cris-medalhao-card{border-radius:50%!important;width:3.3rem!important;height:3.3rem!important;bottom:-.85rem!important}
html body .cris-barra-topo{margin-left:.35rem}
html body .cris-barra-card + .cris-card-meta{margin-top:1.15rem!important}
html body .vtt-button .vtt-new{top:.35rem!important}
html body .vtt-button .vtt-new,html body .vtt-new{background:var(--d-acento)!important;color:#171310!important;border-radius:2px!important;box-shadow:none!important}
html body.cris-na-mesa .modal-button,html body.cris-na-mesa button[type=submit]{background:var(--d-txt)!important;color:#171310!important;border-radius:3px!important;box-shadow:none!important}
html body .loading-spinner,html body [class*=spinner]{border-top-color:var(--d-acento)!important;border-bottom-color:var(--d-acento)!important}
`;
  (document.head || document.documentElement).appendChild(st);
})();

/* ===== v105: drawer + Livros (screenshots reais do aparelho) =====
 * Drawer: a faixa dos 5 elementos (.header::after, bottom:-1px) rolava
 * junto com o conteudo do drawer e cruzava os links (AMEACAS); o
 * "scrim" era so box-shadow 100vmax e a pagina vazava a direita; o
 * conteudo (933px) passava da tela (844px) e o perfil saia da dobra.
 * Livros: titulo espremido entre Voltar/Fechar, placeholder cortado,
 * abas cortadas sem fade e FAB creme chamativo. So pele + scrim. */
(function () {
  'use strict';
  if (document.getElementById('cris-v105-css')) return;
  var st = document.createElement('style'); st.id = 'cris-v105-css';
  st.textContent = `
/* ---------- drawer mobile ---------- */
@media (max-width:1022px){
  /* faixa dos elementos e do header desktop; no drawer ela rolava
     com o conteudo e cruzava os links */
  html body .header::after{display:none!important}
  html body .header:has(> .nav-container){
    z-index:99997!important; /* acima do scrim (99996) e de Livros (9996) */
    border-right:1px solid var(--d-linha2);
    box-shadow:12px 0 40px rgba(0,0,0,.65)!important;
    padding-top:calc(.25rem + env(safe-area-inset-top))!important;
    padding-bottom:calc(.6rem + env(safe-area-inset-bottom))!important}
  /* compacto: perfil + painel + links cabem sem rolar (390x844) */
  html body .header .header-row{margin-bottom:.15rem!important}
  html body .header:has(.cris-drawer-id) .login-button{display:none!important}
  html body .header .logo img{height:36px!important;width:auto!important}
  html body .header .logo{justify-content:flex-start!important}
  html body .cris-drawer-id{padding:.55rem .4rem!important;margin:.15rem .2rem!important}
  html body .cris-drawer-id img{width:44px!important;height:44px!important}
  html body .cris-painel-menu{margin:.55rem .2rem .25rem!important}
  html body .cris-mesa-linha{min-height:48px!important;padding:.45rem .8rem!important}
  html body .header .nav-container{gap:.3rem!important}
  html body .header .nav-link{min-height:48px;display:flex;align-items:center;
    padding:.55rem .2rem!important}
  html body.cris-drawer-aberto{overflow:hidden!important}
}
/* scrim de verdade (o box-shadow 100vmax nao escurecia a pagina) */
html body #cris-drawer-scrim{position:fixed;inset:0;z-index:99996;
  background:rgba(5,4,3,.68);backdrop-filter:blur(2px);
  -webkit-backdrop-filter:blur(2px);opacity:0;transition:opacity .18s ease}
html body #cris-drawer-scrim.cris-scrim-on{opacity:1}
@media (prefers-reduced-motion:reduce){
  html body #cris-drawer-scrim{transition:none}
}

/* ---------- Livros ---------- */
/* FAB dossiê escuro (creme chamava mais que o conteudo) */
html body .cl-pb-fab{background:var(--d-sup2)!important;color:var(--d-acento)!important;
  border:1px solid var(--d-acento)!important;
  box-shadow:0 10px 28px rgba(0,0,0,.55)!important}
html body .cl-pb-fab:hover,html body .cl-pb-fab:active{
  background:var(--d-sup)!important;color:var(--d-txt)!important}
@media (max-width:700px){
  html body #cris-livros .cl-top{padding-left:.85rem!important;padding-right:.85rem!important;
    padding-top:calc(.65rem + env(safe-area-inset-top,0px))!important}
  /* respiro so na linha dos botoes (hamburguer fixed a esquerda);
     titulo, abas e busca usam a largura toda */
  html body .cl-top-row{flex-wrap:wrap;padding-left:3.3rem}
  html body #cris-livros.cl-detalhe .cl-titulo{order:3;flex:1 1 100%;margin-top:.4rem}
  html body #cris-livros.cl-detalhe #cl-voltar{margin-right:auto}
  html body .cl-titulo h1{font-size:1.45rem!important;line-height:1.15!important;
    overflow-wrap:normal!important;word-break:normal!important}
  html body .cl-titulo p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  /* abas de secao: grade 3x2, nada cortado nem rolagem escondida */
  html body .cl-secoes{display:grid!important;grid-template-columns:repeat(3,1fr);
    gap:.45rem;overflow:visible!important;margin-top:.6rem}
  html body .cl-secoes .cl-chip{flex:none!important;min-width:0!important;
    padding:.5rem .2rem!important;font-size:.74rem!important;letter-spacing:0!important;
    white-space:normal;line-height:1.2;text-align:center}
  /* chips de tipo quebram em linhas em vez de cortar */
  html body #cl-chips{flex-wrap:wrap;overflow:visible!important}
  html body #cl-chips .cl-chip{flex:1 1 30%;min-width:0;padding:.5rem .3rem;
    font-size:.8rem;text-align:center}
  html body .cl-busca{height:48px!important;font-size:.95rem!important;
    padding-left:2.5rem!important;
    background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b08a4f' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E")!important;
    background-repeat:no-repeat!important;background-position:.85rem center!important;
    background-size:18px!important}
  html body .cl-pb-fab{width:48px!important;height:48px!important;min-height:48px!important}
  html body .cl-pb-fab svg{width:20px;height:20px}
}
`;
  (document.head || document.documentElement).appendChild(st);

  function drawerAberto() {
    if (window.innerWidth > 1022) return null;
    var h = document.querySelector('.header > .nav-container');
    if (!h) return null;
    var header = h.parentElement;
    var r = header.getBoundingClientRect();
    return (r.width > 0 && r.left < window.innerWidth) ? header : null;
  }
  function tick105() {
    if (!document.body) return;
    /* scrim do drawer */
    var aberto = drawerAberto();
    var scrim = document.getElementById('cris-drawer-scrim');
    if (aberto && !scrim) {
      scrim = document.createElement('div');
      scrim.id = 'cris-drawer-scrim';
      scrim.setAttribute('aria-hidden', 'true');
      scrim.addEventListener('click', function (ev) {
        /* sem isto o clique borbulha e o app reabre o menu */
        ev.stopPropagation(); ev.preventDefault();
        setTimeout(function () {
          var fechar = document.querySelector('.close-header-button');
          if (fechar) fechar.click();
        }, 0);
      });
      document.body.appendChild(scrim);
      requestAnimationFrame(function () { scrim.classList.add('cris-scrim-on'); });
    } else if (!aberto && scrim) {
      scrim.remove();
    }
    document.body.classList.toggle('cris-drawer-aberto', !!aberto);
    /* Livros: estado detalhe (botao Voltar visivel) + placeholder curto */
    var ov = document.getElementById('cris-livros');
    if (ov) {
      var voltar = ov.querySelector('#cl-voltar');
      ov.classList.toggle('cl-detalhe', !!(voltar && voltar.style.display !== 'none'));
      var busca = ov.querySelector('#cl-busca');
      if (busca && window.innerWidth <= 700 &&
          /^Buscar criatura/.test(busca.placeholder)) {
        busca.placeholder = 'Buscar nos livros…';
      }
    }
  }
  setInterval(tick105, 600);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick105);
  else tick105();
})();

/* ===== v106: FICHA + ESCUDO (mobile 390x844, sem quebrar desktop) =====
 * Bloco pronto para colar no fim do shim.js, apos o bloco v105.
 * Mesmo padrao v104/v105: IIFE + <style id="cris-v106-css"> + tick.
 * (Arquivo .css por convencao da frente; o conteudo e o bloco JS completo.)
 *
 * Diagnostico (bundle + shim v105):
 * - Barras: .info-bar-container (padding-left 1.9rem mobile) + .cris-medalhao
 *   absoluto left:0 (3.3rem mobile) + .cris-runas inset:-.55rem (v104).
 *   Rotulo .info-bar-label comecava em 2.3rem, dentro do anel (ate 3.85rem),
 *   e as runas vazavam 8.8px a esquerda do container (margem 0 no mobile).
 * - NEX/PE/DESL: .info-row1 > .nex-container (dropdown NEX + .pe-container
 *   dentro) e .desl-container; inputs internos ganhavam caixa propria da
 *   regra global de input do tema e estouravam as caixas do bundle.
 * - Flutuantes do bundle: .campaign-log-button-mobile (bottom:4rem) e
 *   .apps-button (bottom via var, right:1rem), 52px pelo shim.
 * - Escudo: .char-status-card-container com height fixa 25.941rem (conteudo
 *   estoura e corta o .sheet-link "Ficha"); .stats-row com padding 1rem e
 *   rotulos 14px nao cabe em 16.75rem (ESQUIVA corta); abas deslocadas pelo
 *   padding-left:3.9rem da v94 (reserva pro hamburguer, mas as abas do
 *   escudo ficam abaixo do titulo, fora da faixa do hamburguer).
 * Simbolo de atributos intocado: nenhuma regra mexe em .att-image/.attr-image
 * nem nas posicoes % dos valores; so a area de toque cresce em volta. */
(function () {
  'use strict';
  if (document.getElementById('cris-v106-css')) return;
  var st = document.createElement('style'); st.id = 'cris-v106-css';
  st.textContent = `
/* ================================================================
   FICHA 2 + ESCUDO runas: rotulo fora do anel, runas dentro da tela
   (vale p/ desktop tambem: la o rotulo tambem cruzava o anel)
   ================================================================ */
/* ficha: rotulo comeca depois do medalhao+runas (2.1+.4+1.75=4.25rem) */
html body .info-bar-container:not(.master-info-bar-container) .info-bar-label{
  margin-left:1.75rem;margin-bottom:.3rem;line-height:1.15}
/* escudo: medalhao 2.2rem + runas .35 = 2.55; rotulo em 1.55+.4+.65=2.6rem */
html body .master-info-bar-container .info-bar-label{
  margin-left:.65rem;margin-bottom:.2rem;line-height:1.15}
/* respiro vertical: anel vaza ~.9rem acima/abaixo do trilho */
html body .info-bar-wrapper{gap:1.05rem!important}
html body .bars-container{gap:.7rem!important}
@media (max-width:1023px){
  /* runas nao cortam na borda esquerda: margem p/ o vazamento do anel.
     Pos-QA: .6/.15 -> .35/0 devolve .4rem de trilho p/ as setas caberem
     (runas comecam em ~14.8px de 390, ainda dentro da tela) */
  html body .info-bar-container:not(.master-info-bar-container){
    margin-left:.35rem!important;margin-right:0!important}
  /* rotulo mobile: medalhao 3.3 + runas .55 = 3.85; 1.9+.4+1.6=3.9rem
     (+.25rem compensa a margem menor: rotulo fica onde estava) */
  html body .info-bar-container:not(.master-info-bar-container) .info-bar-label{
    margin-left:1.85rem;font-size:.95rem}
  html body .info-bar-wrapper{gap:1.15rem!important}
  /* escudo: anel dentro do card (card tem padding 1rem; .45 de folga) */
  html body .bars-container{padding-left:.45rem;box-sizing:border-box}
  html body .master-info-bar-container{margin-right:.1rem!important}
}

/* ================================================================
   FICHA 1: flutuantes (chat/apps) nao cobrem > / >> da barra
   Menores e encostados na borda; quando o tick detecta sobreposicao
   com uma .info-bar, .cris-v106-fantasma deixa o toque passar.
   ================================================================ */
@media (max-width:1023px){
  html body .apps-button,html body .campaign-log-button-mobile{
    width:48px!important;height:48px!important;min-width:48px;min-height:48px;
    right:calc(.65rem + env(safe-area-inset-right))!important;
    transition:opacity .18s ease}
  html body .apps-button{
    bottom:calc(.65rem + env(safe-area-inset-bottom))!important}
  html body .campaign-log-button-mobile{
    bottom:calc(4.3rem + env(safe-area-inset-bottom))!important}
  html body .apps-button.cris-v106-fantasma,
  html body .campaign-log-button-mobile.cris-v106-fantasma{
    opacity:.16!important;pointer-events:none!important}
  /* fim da ficha rola alem dos flutuantes */
  html body .mobile-container{padding-bottom:7.5rem!important}
}
@media (prefers-reduced-motion:reduce){
  html body .apps-button,html body .campaign-log-button-mobile{transition:none}
}

/* ================================================================
   FICHA 3: bloco NEX / PE-TURNO / DESLOCAMENTO organizado
   Linha 1: NEX (flexivel) + PE/TURNO (caixa fixa, rotulo embaixo).
   Linha 2: DESLOCAMENTO (caixa unica, rotulo embaixo, alinhado).
   ================================================================ */
@media (max-width:1023px){
  html body .info-row1{align-items:stretch!important;gap:.95rem!important;
    width:100%;box-sizing:border-box}
  html body .nex-container{display:grid!important;width:100%;
    grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:.85rem}
  /* NEX: rotulo + botao do dropdown na mesma linha, alvo de 44px */
  html body .nex-container .dropdown-container,
  html body .nex-container .dropdown-container-mobile{
    flex-direction:row!important;align-items:center;gap:.6rem;min-width:0}
  html body .nex-container .sheet-subtitle{white-space:nowrap;margin:0}
  html body .nex-container .dropdown-button-container{flex:1 1 auto;min-width:0}
  html body .nex-container .dropdown-button,
  html body .mundano-nex-button{height:44px!important;min-height:44px;
    width:100%;box-sizing:border-box}
  html body .mundano-nex-container{gap:.6rem;min-width:0}
  /* PE/TURNO (e NEX alt): caixa 44px, rotulo centrado embaixo, sem espremer */
  html body .pe-container{display:flex;flex-direction:column;align-items:center}
  html body .pe-container .pe{margin:0!important;width:3.6rem!important;
    height:44px!important;box-sizing:border-box}
  html body .pe-container .pe-input{width:100%!important;height:100%!important;
    border:0!important;background:transparent!important;box-shadow:none!important;
    text-align:center;font-size:16px;padding:0!important;box-sizing:border-box}
  html body .pe-container h4{margin:.35rem 0 0!important;font-size:.65rem!important;
    letter-spacing:.1em;white-space:nowrap;text-align:center}
  html body .pe-container h4.alt-nex{padding-left:0!important}
  /* DESLOCAMENTO: uma caixa so; inputs internos sem caixa propria */
  html body .desl-container{align-items:flex-start!important;margin-right:0!important}
  html body .desl-input-container{width:9.25rem!important;height:44px!important;
    padding:0 .55rem!important;box-sizing:border-box;gap:.15rem}
  html body .desl-input-container input{width:2.3rem!important;height:100%!important;
    border:0!important;background:transparent!important;box-shadow:none!important;
    text-align:center;font-size:16px;padding:0!important;box-sizing:border-box}
  html body .desl-input-container h4{margin:0!important;white-space:nowrap}
  html body .desl-container h3{width:auto!important;margin:.35rem 0 0 .1rem!important;
    font-size:.65rem!important;letter-spacing:.14em;white-space:nowrap}
}

/* ================================================================
   FICHA 4: alvos de toque >= 44px (sem mover o desenho)
   ================================================================ */
/* valores de atributo (modo rolagem .attr 32x30; modo edicao .input):
   crescem em volta do centro original via margem negativa */
html body .image-container > .attr{min-width:44px;min-height:44px;
  margin-left:-6px;margin-top:-7px;line-height:1}
html body .image-container:has(> .att-image) > .input{
  min-width:44px;min-height:44px;margin-left:-3px;margin-top:-7px;
  padding-block:.3rem!important;box-sizing:border-box}
/* botao editar/concluir (.change-button era 2x15, invisivel):
   container do bundle tem .1rem; vira botao fixo no canto do simbolo,
   absoluto p/ nao empurrar o simbolo (que fica intocado) */
html body .attr-container{position:relative}
html body .change-button-container{position:absolute;top:.15rem;right:.15rem;
  width:44px!important;height:44px;z-index:4}
html body .change-button{width:44px;height:44px;display:grid!important;
  place-items:center;background:var(--d-sup,#15120f)!important;
  border:1px solid var(--d-linha2,#453d31)!important;
  border-radius:var(--d-raio,3px);box-sizing:border-box}
html body .change-button img{width:22px;height:22px;object-fit:contain}
/* PERSONALIZACAO + compartilhar/config */
html body .customize-button{min-height:44px;padding:.6rem 1rem!important;
  font-size:.8rem!important;box-sizing:border-box}
html body .share-button{min-width:44px;min-height:44px;box-sizing:border-box}
html body .share-button img{height:20px}
/* link da campanha + botao de log */
html body .campaign-nav-link{min-height:44px;padding-block:.5rem;
  box-sizing:border-box}
html body .campaign-title{width:auto!important;max-width:10rem}
html body .campaign-log-button{width:44px!important;height:44px!important;
  min-width:44px;min-height:44px}
/* setas das barras (« ‹ › »): geometria pos-QA. Antes o conteudo somava
   ~354px (4 setas de 36.8 + 2 inputs fixos de 96 + "/") num trilho de
   ~314px: o » nascia fora da tela (x 378-415 em 390) e o « atras do
   medalhao (61-98, medalhao ate 78). Agora: components ganha respiro a
   esquerda p/ o « comecar depois das runas (~85px), setas de 44x44,
   inputs flexiveis absorvendo a sobra (valores encostados no "/").
   Em telas <390 as setas encolhem ate 32px antes de espremer os inputs. */
@media (max-width:1023px){
  html body .info-bar{height:2.875rem!important}
  html body .info-bar-components{height:100%!important}
  html body .info-bar-container:not(.master-info-bar-container) .info-bar-components{
    padding-left:2rem!important;padding-right:.25rem!important;box-sizing:border-box}
  html body .info-bar-container:not(.master-info-bar-container) .buttons-container{
    flex:0 1 5.75rem;min-width:4.25rem;height:100%;padding:0!important;
    display:flex;align-items:stretch;gap:.25rem;box-sizing:border-box}
  html body .info-bar-container:not(.master-info-bar-container) .info-bar-button{
    flex:1 1 2.75rem;width:2.75rem;min-width:2rem;height:auto!important;
    min-height:44px;box-sizing:border-box}
  html body .info-bar-container:not(.master-info-bar-container) .inputs-container{
    flex:1 1 0;min-width:4.75rem;display:flex;align-items:center;
    justify-content:center}
  html body .info-bar-container:not(.master-info-bar-container) .info-bar-input{
    flex:1 1 0;min-width:0;width:auto!important}
  html body .info-bar-container:not(.master-info-bar-container) .left-input{
    text-align:right}
  html body .master-info-bar{height:1.9rem!important}
  html body .master-info-bar-components{height:100%!important}
}

/* ================================================================
   ESCUDO: card sem corte, ESQUIVA dentro, abas sem vao a esquerda
   ================================================================ */
/* card: altura fixa cortava o link "Ficha"; cresce com o conteudo */
html body .char-status-card-container{height:auto!important;
  min-height:25.941rem;width:min(16.75rem,100%)!important;
  box-sizing:border-box;display:flex;flex-direction:column}
html body .char-status-card-container .sheet-link{
  display:inline-flex;align-items:center;align-self:flex-end;
  min-height:44px;margin-top:auto;padding:.65rem .15rem .1rem 1.25rem;
  font-size:.85rem;box-sizing:border-box}
/* DEFESA/BLOQUEIO/ESQUIVA: grade de 3 colunas iguais, rotulo menor */
html body .char-status-card-container .stats-row{
  display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));
  padding-left:0!important;padding-right:0!important;gap:.25rem;
  box-sizing:border-box}
html body .char-status-card-container .stats-container{min-width:0}
html body .char-status-card-container .stats-label{
  font-size:.72rem!important;letter-spacing:.05em;white-space:nowrap}
/* DEFESA/BLOQUEIO/ESQUIVA no DOM real e .combat-info-container (a regra
   .stats-row acima nao casa com nada): a linha flex estourava o card e a
   ESQUIVA encostava na borda (259-320, card ate 321). Grade de 3 colunas
   iguais dentro do padding do card, rotulo centrado. */
html body .char-status-card-container .combat-info-container{
  display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));
  gap:.25rem;width:100%;box-sizing:border-box}
html body .char-status-card-container .combat-info{
  min-width:0;align-items:center;text-align:center}
html body .char-status-card-container .combat-info>div:first-child{
  font-size:.72rem;letter-spacing:.04em;white-space:nowrap}
@media (max-width:1023px){
  /* abas do escudo: sem a reserva do hamburguer (v94) — o titulo ja
     ocupa a faixa dele; LOG volta p/ a esquerda. Pos-QA: o fade esquerdo
     de 4.2rem da v105 (pensado p/ a reserva) apagava o LOG; aqui o fade
     segue a rolagem via classes do tick106: parado no inicio, fade so a
     direita; rolou, fade nas duas pontas; no fim, so a esquerda; se
     couber tudo, sem fade. Gap menor p/ INVESTIGACAO caber inteira. */
  html body:has(.screen-master-container) .tab-nav-container{
    padding-left:.25rem!important;padding-right:.5rem!important;
    justify-content:flex-start;gap:.9rem!important;
    scroll-padding-inline:.5rem 2rem;
    -webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 1.5rem),transparent);
            mask-image:linear-gradient(90deg,#000 calc(100% - 1.5rem),transparent)}
  html body:has(.screen-master-container) .tab-nav-container.cris-v106-rolou{
    -webkit-mask-image:linear-gradient(90deg,transparent,#000 1.5rem,#000 calc(100% - 1.5rem),transparent);
            mask-image:linear-gradient(90deg,transparent,#000 1.5rem,#000 calc(100% - 1.5rem),transparent)}
  html body:has(.screen-master-container) .tab-nav-container.cris-v106-fim{
    -webkit-mask-image:linear-gradient(90deg,transparent,#000 1.5rem);
            mask-image:linear-gradient(90deg,transparent,#000 1.5rem)}
  html body:has(.screen-master-container) .tab-nav-container.cris-v106-cabe{
    -webkit-mask-image:none;mask-image:none}
  html body:has(.screen-master-container) .tab-nav-container .tab{
    min-height:44px;padding:.6rem .15rem;box-sizing:border-box}
  /* cards centrados e sem estourar em 320-390px */
  html body .master-screen-chars-container{width:100%;box-sizing:border-box}
}
`;
  (document.head || document.documentElement).appendChild(st);

  /* FICHA 1 (JS minimo): flutuante sobre uma barra vira fantasma
     (opacity + pointer-events:none) p/ o toque alcancar > / >>.
     Pos-QA: vale p/ qualquer campo focavel visivel (RESISTENCIAS/
     PROFICIENCIAS ao rolar), nao so as barras.
     ESCUDO: classes de fade das abas conforme a rolagem do trilho. */
  function tick106() {
    document.querySelectorAll(
      '.screen-master-container .tab-nav-container').forEach(function (nav) {
      var cabe = nav.scrollWidth <= nav.clientWidth + 1;
      var fim = !cabe &&
        nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
      nav.classList.toggle('cris-v106-cabe', cabe);
      nav.classList.toggle('cris-v106-fim', fim);
      nav.classList.toggle('cris-v106-rolou', !cabe && !fim && nav.scrollLeft > 4);
    });
    var flutuantes = document.querySelectorAll(
      '.apps-button,.campaign-log-button-mobile');
    if (!flutuantes.length) return;
    var alvos = document.querySelectorAll(
      '.info-bar-wrapper .info-bar,input,textarea,select,[contenteditable="true"]');
    flutuantes.forEach(function (b) {
      var r = b.getBoundingClientRect(), cobre = false;
      if (r.width && window.innerWidth <= 1023) {
        alvos.forEach(function (alvo) {
          if (cobre || alvo.type === 'hidden') return;
          var q = alvo.getBoundingClientRect();
          if (q.width && q.height &&
              r.left < q.right && r.right > q.left &&
              r.top < q.bottom && r.bottom > q.top) cobre = true;
        });
      }
      b.classList.toggle('cris-v106-fantasma', cobre);
    });
  }
  var agendado = false;
  function agendar106() {
    if (agendado) return; agendado = true;
    requestAnimationFrame(function () { agendado = false; tick106(); });
  }
  /* capture: pega tambem a rolagem interna do trilho de abas do escudo */
  window.addEventListener('scroll', agendar106, { passive: true, capture: true });
  window.addEventListener('resize', agendar106);
  setInterval(tick106, 600);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tick106);
  } else tick106();
})();

/* ===== v106: MESA VIRTUAL (sem cena, navbar, zoom/chat, ferramentas) =====
 * Bloco pronto para colar no fim do shim.js, apos o bloco v105.
 * Mesmo padrao v104/v105: IIFE + <style id="cris-v106-mesa-css">.
 * (Arquivo .css por convencao da frente; o conteudo e o bloco JS completo.
 *  Se o integrador juntar as frentes num bloco v106 so, manter UM guard/id.)
 * SEM JS/tick: faixa = ::before do container, carimbo = ::after do cartao,
 * badge/logo = CSS puro. Nenhum no estrangeiro dentro do DOM do Vue.
 *
 * DIAGNOSTICO (por que a v102/v104 nao pintava a mesa nas fotos v105):
 * O roxo nao vem (so) do shim: vem do patch88 no FIM de
 * public/assets/mesa76.css (linhas 49-221, vars --m88-* violeta
 * dessaturado: painel rgba(22,19,29,.96), borda rgba(150,136,184,.22),
 * acento-claro #b3a6d6, ativo #463a63). Esse CSS e do chunk da mesa e
 * carrega DEPOIS do shim (link dinamico do Vite / aquecer() do shim),
 * entao empata e vence por ordem onde a especificidade e igual a da
 * v104 (html body.cris-na-mesa .X) e vence por especificidade onde a
 * v102/v104 usou so "html body .X" (ex.: #cris-mesa-btn, #cf-tools).
 * Caso-limite da foto sem-cena: o fundo do Confirmar e o --m88-ativo
 * do patch88 (!important, empate ganho por ordem) e o texto preto e
 * o color:#171310 da v104 (especificidade maior, via :last-of-type):
 * #171310 sobre #463a63 = contraste 1.8:1. Nenhum dos dois sozinho
 * era "o" bug; e a combinacao das duas camadas.
 *
 * ESTRATEGIA DE ESPECIFICIDADE (sem depender da ordem de carga):
 * - Dentro da mesa, prefixo com um nivel a mais que o patch88:
 *   "html body.cris-na-mesa .virtual-table-container .X" (3 classes)
 *   contra "html body.cris-na-mesa .X" (2 classes) do mesa76.css.
 *   Navbar, zoom, sem-cena e logo flutuante vivem dentro de
 *   .virtual-table-container (conferido no render do bundle76:
 *   VirtualTablePage > .virtual-table-container > navbar/zoom/
 *   cris-mobile-button e, sem cena, initial-view/no-scene).
 * - Fora do container (#cris-mesa-btn e #cf-tools sao filhos do body,
 *   criados pelo shim/foundry), o nivel a mais e a tag:
 *   "button#cris-mesa-btn" / "div#cf-tools" (+1 elemento sobre o
 *   patch88, que usa so o id). Tags conferidas na criacao dos nos.
 * - !important so onde a regra antiga ja usa !important (padrao
 *   v102/v104); onde o antigo e normal, a especificidade resolve.
 * - Camada extra barata: remapear as vars --m88-* e --color-primary
 *   para os tokens dossie (--d-*) no container e nos dois flutuantes.
 *   As regras do patch88 que leem var() passam a pintar dossie mesmo
 *   onde nao ha regra explicita aqui (modal VTT, foco, cards de cena).
 *   Nao depender so disso: valores fixos do patch88 (#262033 do zoom,
 *   rgba(179,166,214,.55) da ferramenta ativa) tem regra explicita.
 *
 * Tokens: --d-* da v102 + --d-filete-elementos/--d-borda-interativa/
 * --d-sombra* da v103. Simbolo de atributos intocado (nada de
 * .attr-image/.att-image aqui). Geometria funcional intocada, exceto
 * o item 5 (centralizar icone da sidebar, que e o proprio bug). */
(function () {
  'use strict';
  if (document.getElementById('cris-v106-mesa-css')) return;
  var st = document.createElement('style'); st.id = 'cris-v106-mesa-css';
  st.textContent = `
/* ================================================================
   0. Raiz: vars do patch88 (--m88-*) e acento nativo viram dossie.
   Declaradas no container/flutuantes (heranca mais perto que o
   body.cris-na-mesa do mesa76.css), nao no body: assim vencem sem
   precisar de especificidade maior que a definicao original.
   ================================================================ */
html body.cris-na-mesa .virtual-table-container,
html body.cris-na-mesa div#cf-tools,
html body.cris-na-mesa button#cris-mesa-btn{
  --m88-fundo:var(--d-bg);
  --m88-painel:var(--d-sup);
  --m88-painel2:var(--d-sup2);
  --m88-borda:var(--d-linha);
  --m88-acento:var(--d-acento);
  --m88-acento-claro:var(--d-mut);
  --m88-ativo:var(--d-sup2);
  --m88-texto:var(--d-txt);
  --m88-suave:var(--d-mut);
  --color-primary:var(--d-acento);
}

/* ================================================================
   1. TELA SEM CENA / CRIAR CENA (.initial-view-*, .no-scene-*)
   Fundo grafite quente, cartao dossie raio 4, faixa dos 5
   elementos no topo, carimbo de arquivo, Confirmar marfim.
   DOM (bundle): .initial-view-container > .initial-view-content
   > (.cris-mobile-button-container>img | .title | .sub-title |
      .inputs-column>.input-container>(.input-label+.text-input /
      .img-input>.img-input-label) | .buttons-row>button.form-button
      + button.form-button.form-button-enabled|disabled)
   e .no-scene-container > .content-container > (.icon-container
   >img | .title | .sub-title). Nao ha .confirm-button/.choose-
   button nesta tela: o primario e .form-button-enabled.
   ================================================================ */
/* fundo: vinheta quente sobre grafite (mesma da v104, agora vencendo) */
html body.cris-na-mesa .virtual-table-container .initial-view-container,
html body.cris-na-mesa .virtual-table-container .no-scene-container{
  background:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),var(--d-bg)!important}
/* faixa dos 5 elementos: fixa no topo da tela (container e fixed
   inset:0 z9000 pelo tema77); nao rola com o cartao, sem JS */
html body.cris-na-mesa .virtual-table-container .initial-view-container::before,
html body.cris-na-mesa .virtual-table-container .no-scene-container::before{
  content:"";position:fixed;left:0;right:0;top:0;height:3px;z-index:2;
  background:var(--d-filete-elementos);opacity:.85;pointer-events:none}
/* cartao: superficie dossie, filete latao no topo, raio curto.
   position:relative so ancora o carimbo; tamanho/padding sao os
   que tema77/v104 ja davam (min(560px,92vw), padding 20px 18px) */
html body.cris-na-mesa .virtual-table-container .initial-view-content,
html body.cris-na-mesa .virtual-table-container .no-scene-container>.content-container{
  position:relative;
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;
  border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra-card)!important;
  backdrop-filter:none!important;color:var(--d-txt)}
/* carimbo de arquivo (mesmo desenho do .cris-carimbo da v103, mas
   pseudo proprio: o .cris-carimbo some no mobile <=1023).
   Item flex com order:-1 = primeira linha do cartao, a direita,
   sem sobrepor logo/titulo. O sem-cena vira flex column so pra
   isso (filhos ja sao centrados/texto centrado, nada muda). */
html body.cris-na-mesa .virtual-table-container .no-scene-container>.content-container{
  display:flex;flex-direction:column}
html body.cris-na-mesa .virtual-table-container .initial-view-content::after,
html body.cris-na-mesa .virtual-table-container .no-scene-container>.content-container::after{
  content:"Arquivo \\00B7 Ordo Realitas";
  order:-1;align-self:flex-end;display:block;width:fit-content;
  margin:0 0 .35rem auto;
  transform:rotate(-2deg);pointer-events:none;
  font-family:var(--d-rotulo);font-size:.62rem;font-weight:700;
  letter-spacing:.16em;text-transform:uppercase;white-space:nowrap;
  color:rgba(192,90,100,.9);background:rgba(13,11,9,.35);
  border:1px solid rgba(166,61,52,.65);outline:1px solid rgba(166,61,52,.35);
  outline-offset:2px;border-radius:2px;padding:.2rem .45rem}
/* titulo Georgia marfim, subtitulo mut (sem glow roxo do tema77) */
html body.cris-na-mesa .virtual-table-container .initial-view-content .title,
html body.cris-na-mesa .virtual-table-container .no-scene-container .title{
  font-family:var(--d-serif);color:var(--d-txt);text-shadow:none!important;
  letter-spacing:.04em}
html body.cris-na-mesa .virtual-table-container .initial-view-content .sub-title,
html body.cris-na-mesa .virtual-table-container .no-scene-container .sub-title{
  color:var(--d-mut)}
/* rotulos de campo: Barlow uppercase mut (padrao dossie) */
html body.cris-na-mesa .virtual-table-container .initial-view-content .input-label{
  font-family:var(--d-rotulo);font-size:.82rem;font-weight:600;
  letter-spacing:.12em;text-transform:uppercase;color:var(--d-mut)}
/* campo de texto e area do mapa: inset grafite, borda interativa
   visivel, raio 3 (reforco do que a v104 ja tentava) */
html body.cris-na-mesa .virtual-table-container .initial-view-content .text-input{
  background:var(--d-inset)!important;
  border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;
  box-shadow:none!important}
html body.cris-na-mesa .virtual-table-container .initial-view-content .img-input,
html body.cris-na-mesa .virtual-table-container .initial-view-content .img-preview-container{
  background:var(--d-inset)!important;
  border:1px dashed var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important}
html body.cris-na-mesa .virtual-table-container .initial-view-content .img-input-label{
  color:var(--d-mut)}
/* botoes: secundario transparente / primario marfim / desabilitado
   legivel. Gancho e a classe de estado do bundle, nao a posicao
   (:last-of-type era o que cruzava com o patch88). Contrastes:
   marfim x #171310 = 14.7:1; desabilitado mut x sup2 = 6.6:1. */
html body.cris-na-mesa .virtual-table-container .initial-view-content .buttons-row .form-button{
  background:transparent!important;background-image:none!important;
  color:var(--d-txt)!important;
  border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.06em;
  text-transform:uppercase;min-height:48px}
html body.cris-na-mesa .virtual-table-container .initial-view-content .buttons-row .form-button:hover{
  background:var(--d-sup2)!important;filter:none!important}
html body.cris-na-mesa .virtual-table-container .initial-view-content .buttons-row .form-button.form-button-enabled{
  background:var(--d-txt)!important;color:#171310!important;
  border-color:var(--d-txt)!important}
html body.cris-na-mesa .virtual-table-container .initial-view-content .buttons-row .form-button.form-button-enabled:hover{
  background:#fff!important}
html body.cris-na-mesa .virtual-table-container .initial-view-content .buttons-row .form-button.form-button-disabled{
  background:var(--d-sup2)!important;color:var(--d-mut)!important;
  border-color:var(--d-linha)!important;cursor:not-allowed}
/* logo C.R.I.S. sem neon: mesmo filtro do logo do header (v102/v103)
   dessatura o roxo da arte para marfim/latao, sem remover o simbolo.
   Escopo fechado nos containers do logo: NUNCA ".initial-view-
   content img" generico, que pegaria o preview do mapa do usuario. */
html body.cris-na-mesa .virtual-table-container .initial-view-content .cris-mobile-button-container img,
html body.cris-na-mesa .virtual-table-container .initial-view-container .cris-desktop-button-container img,
html body.cris-na-mesa .virtual-table-container .no-scene-container .icon-container img{
  filter:grayscale(1) brightness(1.65) sepia(.32)!important}
/* logo desktop da sem-cena (fixed top-left): vira chip dossie */
html body.cris-na-mesa .virtual-table-container .initial-view-container .cris-desktop-button-container{
  background:var(--d-sup);border:1px solid var(--d-linha2);
  border-radius:var(--d-raio-card);padding:4px;line-height:0;
  box-shadow:var(--d-sombra)}
/* modais VTT da mesa (cenas/tokens): mesmo raio/superficie, e o
   par confirm/choose dos paineis no mesmo par primario/secundario
   (patch88 pintava os dois de --m88-ativo) */
html body.cris-na-mesa .virtual-table-container .vtt-modal-content{
  background:var(--d-sup)!important;
  border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra-card)!important;backdrop-filter:none!important}
html body.cris-na-mesa .virtual-table-container button.confirm-button{
  background:var(--d-txt)!important;background-image:none!important;
  color:#171310!important;border:1px solid var(--d-txt)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.06em;
  text-transform:uppercase}
html body.cris-na-mesa .virtual-table-container button.choose-button{
  background:transparent!important;background-image:none!important;
  color:var(--d-txt)!important;
  border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:600;letter-spacing:.06em;
  text-transform:uppercase}

/* ================================================================
   2. NAVBAR DA MESA (.navbar-container: lateral 74px desktop,
   inferior mobile; .button > img + .button-label)
   ================================================================ */
html body.cris-na-mesa .virtual-table-container .navbar-container{
  background:#100e0b!important;background-image:none!important;
  border-color:var(--d-linha)!important;box-shadow:none!important;
  backdrop-filter:none!important}
@media (max-width:1023px){
  html body.cris-na-mesa .virtual-table-container .navbar-container{
    border-top:1px solid var(--d-linha)!important;border-radius:0!important}
  /* uppercase nao pode estourar o item (5 itens em 390px) */
  html body.cris-na-mesa .virtual-table-container .navbar-container .button-label{
    font-size:.72rem}
}
/* rotulos: Barlow uppercase; selecionado em latao (era #a347ff do
   bundle / --m88-acento-claro lilas do patch88) */
html body.cris-na-mesa .virtual-table-container .navbar-container .button-label{
  font-family:var(--d-rotulo);font-weight:600;letter-spacing:.08em;
  text-transform:uppercase;color:var(--d-mut)}
html body.cris-na-mesa .virtual-table-container .navbar-container .button-label-selected{
  color:var(--d-acento)}
html body.cris-na-mesa .virtual-table-container .navbar-container .button-divider{
  background:var(--d-linha)}
html body.cris-na-mesa .virtual-table-container .navbar-container .button:hover{
  background:var(--d-sup2);box-shadow:inset 0 0 0 1px var(--d-linha2);
  transform:none}
/* logo da navbar (desktop) e do botao "Voltar ao CRIS" sem neon;
   a seta (.arrow-icon) e branca e fica como esta */
html body.cris-na-mesa .virtual-table-container .navbar-container .cris-icon-container img,
html body.cris-na-mesa .virtual-table-container .navbar-container .cris-button img{
  filter:grayscale(1) brightness(1.65) sepia(.32)!important}
/* "Voltar ao CRIS" (navbar aberta): secundario dossie, era #A347FF */
html body.cris-na-mesa .virtual-table-container .navbar-container .cris-button{
  background:transparent!important;background-image:none!important;
  color:var(--d-txt)!important;
  border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:600;letter-spacing:.06em;
  text-transform:uppercase}
html body.cris-na-mesa .virtual-table-container .navbar-container .cris-button:hover{
  background:var(--d-sup2)!important;filter:none!important}

/* ================================================================
   3. ZOOM -/+ E BOTAO CHAT-DADOS
   Zoom: .zoom-button-container > button.zoom-button(-left/-right)
   + .zoom-value. Chat: button#cris-mesa-btn (filho do body).
   ================================================================ */
html body.cris-na-mesa .virtual-table-container .zoom-button-container{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra)!important;backdrop-filter:none!important}
html body.cris-na-mesa .virtual-table-container .zoom-button-container .zoom-button{
  background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;
  box-shadow:none!important}
html body.cris-na-mesa .virtual-table-container .zoom-button-container .zoom-button:hover{
  background:var(--d-sup)!important;border-color:var(--d-linha2)!important;
  filter:none!important}
html body.cris-na-mesa .virtual-table-container .zoom-button-container .zoom-value{
  background:transparent!important;border-color:transparent!important;
  color:var(--d-txt)!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.04em}
html body.cris-na-mesa button#cris-mesa-btn{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;
  box-shadow:var(--d-sombra)!important;color:var(--d-txt)!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.06em;
  text-transform:uppercase}
html body.cris-na-mesa button#cris-mesa-btn:hover{
  background:var(--d-sup2)!important;border-color:var(--d-acento)!important}
/* residuo do mesmo patch88: token selecionado com anel lilas */
html body.cris-na-mesa .virtual-table-container .token-component-active{
  border-color:var(--d-acento)!important;
  box-shadow:0 0 0 1px rgba(176,138,79,.35)!important}

/* ================================================================
   4. FERRAMENTAS (#cf-tools > button > span>svg + small) E LOGO
   FLUTUANTE (.cris-mobile-button, mobile sobre a cena)
   Rotulos small so aparecem no mobile (foundry); ativa marfim
   com texto escuro, igual as abas DADOS/CHAT do painel.
   ================================================================ */
html body.cris-na-mesa div#cf-tools{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra)!important;backdrop-filter:none!important}
html body.cris-na-mesa div#cf-tools button{
  background:transparent;border:1px solid transparent;
  border-radius:var(--d-raio);color:var(--d-mut);box-shadow:none}
html body.cris-na-mesa div#cf-tools button:hover{
  background:var(--d-sup2);border-color:var(--d-linha);color:var(--d-txt)}
html body.cris-na-mesa div#cf-tools button small{
  color:var(--d-mut);font-family:var(--d-rotulo);font-weight:600;
  letter-spacing:.08em;text-transform:uppercase}
html body.cris-na-mesa div#cf-tools button.cf-ativa{
  background:var(--d-txt)!important;background-image:none!important;
  border:1px solid var(--d-txt)!important;color:#171310!important;
  box-shadow:none!important}
html body.cris-na-mesa div#cf-tools button.cf-ativa small,
html body.cris-na-mesa div#cf-tools button.cf-ativa span{
  color:#171310!important}
/* logo flutuante mobile: chip dossie + arte dessaturada (o clique
   de voltar pra campanha e do div, nao muda) */
html body.cris-na-mesa .virtual-table-container .cris-mobile-button{
  background:var(--d-sup);border:1px solid var(--d-linha2);
  border-radius:var(--d-raio-card);padding:4px;line-height:0;
  box-shadow:var(--d-sombra)}
html body.cris-na-mesa .virtual-table-container .cris-mobile-button img{
  filter:grayscale(1) brightness(1.65) sepia(.32)!important}

/* ================================================================
   5. DESKTOP: ICONES DA SIDEBAR CORTADOS (barra de 74px)
   Causa: bundle poe .button{width:100%;margin-left:48px} contando
   com o align-items:center da coluna pra centralizar o icone
   (74+48 centrado = icone em ~36px); o tema77 do shim trocou por
   margin:6px (especificidade maior) e o icone foi pra borda
   esquerda, com o rotulo invisivel (opacity:0) ocupando largura.
   Correcao sem margem magica: botao ocupa a barra, icone centra,
   rotulo fechado sai do layout; aberta (204px), icone+rotulo a
   esquerda alinhados ao botao "Voltar ao CRIS" (148px centrado
   = margem de 28px). Largura da barra nao muda: #cf-tools e o
   painel foundry, que medem a navbar, nao percebem diferenca.
   ================================================================ */
@media (min-width:1024px){
  html body.cris-na-mesa .virtual-table-container .navbar-container .buttons-container .button{
    width:100%;margin:0;padding:0;box-sizing:border-box;
    justify-content:center;gap:0;border-radius:var(--d-raio)}
  html body.cris-na-mesa .virtual-table-container .navbar-container .buttons-container .button img{
    flex:0 0 auto}
  /* fechada: rotulo fora do layout (senao desloca o icone do centro;
     o nome acessivel continua no alt do icone) */
  html body.cris-na-mesa .virtual-table-container .navbar-container:not(.navbar-container-open) .button-label{
    display:none}
  /* aberta: icone + rotulo visivel, alinhados a esquerda */
  html body.cris-na-mesa .virtual-table-container .navbar-container.navbar-container-open .buttons-container .button{
    justify-content:flex-start;gap:12px;padding-left:28px}
  html body.cris-na-mesa .virtual-table-container .navbar-container .button-label-open{
    font-size:.95rem}
  html body.cris-na-mesa .virtual-table-container .navbar-container .buttons-container .button-divider{
    align-self:center;margin:0}
}

/* ================================================================
   6. BADGE DE VERSAO NA MESA: esconder.
   Decisao: a cena e canvas imersivo e o badge (fixed, canto
   inferior direito) compete com zoom/painel de dados no desktop;
   no mobile ele ja some <=1023 (v104 campanha). A versao continua
   visivel fora da mesa, onde o QA confere o deploy. Se preferirem
   manter na mesa, trocar por opacity:.35 (sem display:none).
   ================================================================ */
html body.cris-na-mesa div#cris-versao{display:none!important}
`;
  (document.head || document.documentElement).appendChild(st);
})();
