/**
 * API própria usada pelo shim cliente (substitui o Firestore do Firebase).
 *
 *   POST /api/auth/login        { uid }  |  { email, displayName }
 *   POST /api/auth/logout
 *   GET  /api/auth/session
 *   GET  /api/auth/accounts
 *   POST /api/fs/get            { path }
 *   POST /api/fs/query          { collection, filters }
 *   POST /api/fs/set            { path, data, merge }
 *   POST /api/fs/update         { path, data }
 *   POST /api/fs/add            { collection, data }
 *   POST /api/fs/delete         { path }
 *   GET  /api/homebrew/count    total visível (pessoal + livros)
 *   GET  /api/homebrew/count/stream  SSE: empurra o total a cada mudança
 *
 * Leitura (/api/fs/get|query) é pública, como no Firestore original; escrita
 * (set|update|add|delete) exige sessão — sem cookie válido responde 401.
 */
import {
  getDb, getDoc, setDoc, updateDoc, deleteDoc, addDoc, queryDocs, collectionGroupDocs,
  getAccount, upsertAccount, findAccountByEmail, createAccount,
  createSession, getSession, deleteSession, effectiveEmail, setAccountPassword, checkAccountPassword, deleteAccount, deleteSessionsOf, clearAccountPassword, saveNow,
} from './store.mjs';
import { config, dataPath } from './config.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createIdToken, createRefreshToken } from './tokens.mjs';
import { adminState, addNotification, deleteNotification, setRegistrationOpen, setGatePassword, setBanner, banners, addBanner, deleteBanner, toggleBan, isBanned, audit, hiddenBooks, hiddenHomebrew, hiddenTypes, setBookHidden, setHomebrewHidden, setTypesHidden, permissionsFor, setUserPermissions, setUserElementHidden, setUserTypesHidden, roleFor, setUserRole, isMasterUid } from './admin-store.mjs';
import { BOOKS, BOOK_KEYS, HOMEBREW_TYPES, HOMEBREW_TYPE_KEYS, typeScope, bookKeyForId, isHiddenFromPlayers } from './homebrew-visibility.mjs';
export function isAdmin(acc){return !!acc && config.adminEmails.includes((acc.email||'').toLowerCase());}
/* Papel na mesa: admin é mestre implícito; mestre definido no Admin
 * acessa conteúdo de mestre (pasta APENAS PARA O MESTRE, escondidos
 * globais, Escudo do Mestre) mas NÃO vira admin. */
export function isMaster(acc){return isAdmin(acc)||isMasterUid(acc&&acc.uid);}
export function roleOf(acc){return isMaster(acc)?'mestre':'jogador';}

/* Conteúdo compartilhado dos livros: docs homebrew com uid sentinela
 * "livros-ordem" + shared:true. Visível pra mesa toda logada (merge na
 * query), editável só pelo admin. Homebrew pessoal só o dono (ou admin)
 * cria/edita/deleta — guarda única homebrewWriteError, usada aqui e no
 * firestore-rest. A checagem é só no nível superior do doc: cópia
 * embutida em ficha/campanha (array com shared:true dentro) não é
 * bloqueada. */
export { SHARED_UID, isSharedData } from './homebrew-visibility.mjs';
import { SHARED_UID, isSharedData } from './homebrew-visibility.mjs';
const HOMEBREW_COLLECTIONS = new Set(['homebrewPowers', 'homebrewRituals', 'homebrewItems', 'homebrewCreatures']);

/* Contador Homebrew em tempo real: assinantes SSE recebem o total
 * recalculado pra conta deles a cada escrita homebrew ou mudança de
 * visibilidade do admin. Sem polling, sem baixar docs. */
const countSubscribers = new Set();
export function homebrewCountFor(acc) {
  const admin = isAdmin(acc);
  let personal = 0, shared = 0;
  for (const [path, doc] of Object.entries(getDb().docs)) {
    if (!HOMEBREW_COLLECTIONS.has(path.split('/')[0])) continue;
    const data = doc && doc.data;
    if (!data) continue;
    if (isSharedData(data)) {
      if (data.hidden !== true && (admin || !isHiddenFromPlayers(path, data, acc.uid))) shared++;
    } else if (data.uid === acc.uid) personal++;
  }
  return { total: personal + shared, personal, shared };
}
export function notifyHomebrewCountChanged(pathOrCollection) {
  if (pathOrCollection && !HOMEBREW_COLLECTIONS.has(String(pathOrCollection).split('/')[0])) return;
  for (const sub of [...countSubscribers]) {
    try { sub.send(); } catch { countSubscribers.delete(sub); }
  }
}
/** Contagem pro retorno do toggle em massa por tipo: affected = elementos
 * compartilhados das coleções do escopo, total = todos os compartilhados. */
function sharedTypeCounts(scope) {
  const inScope = new Set(scope);
  let affected = 0, total = 0;
  for (const [path, doc] of Object.entries(getDb().docs)) {
    const collection = path.split('/')[0];
    if (!HOMEBREW_COLLECTIONS.has(collection) || !isSharedData(doc && doc.data) || doc.data.hidden === true) continue;
    total++;
    if (inScope.has(collection)) affected++;
  }
  return { affected, total };
}
/** true se a escrita mexe em doc compartilhado (existente ou payload) e quem pede não é admin. */
const SECTION_KEYS = ['fichas','extras','playtest','hqs','guia-errata'];
/** true se o player foi proibido de criar homebrew próprio (admin sempre pode). */
export function createHomebrewBlocked(acc, collection, existingData) {
  return !isAdmin(acc) && HOMEBREW_COLLECTIONS.has(String(collection||'').split('/')[0])
    && !existingData && !permissionsFor(acc && acc.uid).criarHomebrew;
}
export function sharedWriteBlocked(acc, existingData, payloadData) {
  return (isSharedData(existingData) || isSharedData(payloadData)) && !isAdmin(acc);
}
/** Dono de um doc homebrew: uid (campo canônico) ou ownerId (docs do shim). */
export function homebrewOwnerOf(data) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.uid === 'string' && data.uid) return data.uid;
  if (typeof data.ownerId === 'string' && data.ownerId) return data.ownerId;
  return null;
}
/**
 * Guarda de escrita homebrew (vale pra /api/fs/* e firestore-rest):
 * retorna o código de erro 403 ou null se pode escrever.
 * Só dono ou admin cria/edita/deleta nas 4 coleções homebrew:
 * - admin: tudo (inclusive compartilhado dos livros);
 * - doc existente compartilhado (shared:true ou uid "livros-ordem"):
 *   somente leitura pra não-admin -> 'forbidden-shared';
 * - doc existente de outro dono (ou sem dono): -> 'forbidden-not-owner';
 * - payload tentando virar compartilhado -> 'forbidden-shared';
 *   payload com uid/ownerId de outra pessoa (spoof/transferência)
 *   -> 'forbidden-not-owner';
 * - criação (op 'set'/'create' sem doc existente): payload precisa
 *   reivindicar a posse (uid ou ownerId == conta logada) e a permissão
 *   criarHomebrew precisa estar liberada -> 'forbidden-create-homebrew';
 * - op 'update' em doc inexistente: sem bloqueio aqui (a rota responde
 *   404); op 'delete' em doc inexistente: no-op permitido (idempotente).
 * Leitura não passa por aqui e continua como está. Mestre não-admin
 * NÃO ganha escrita em homebrew alheio/compartilhado.
 */
export function homebrewWriteError(acc, path, existingData, payloadData, op) {
  const collection = String(path || '').replace(/^\/+/, '').split('/')[0];
  if (!HOMEBREW_COLLECTIONS.has(collection)) return null;
  if (isAdmin(acc)) return null;
  if (!acc) return 'forbidden-not-owner'; // rotas já respondem 401 antes
  if (isSharedData(existingData)) return 'forbidden-shared';
  if (payloadData != null) {
    if (typeof payloadData !== 'object' || Array.isArray(payloadData)) return 'forbidden-not-owner';
    if (payloadData.shared === true || payloadData.uid === SHARED_UID) return 'forbidden-shared';
    for (const field of ['uid', 'ownerId']) {
      const v = payloadData[field];
      if (v !== undefined && v !== null && v !== '' && v !== acc.uid) return 'forbidden-not-owner';
    }
  }
  if (existingData) {
    return homebrewOwnerOf(existingData) === acc.uid ? null : 'forbidden-not-owner';
  }
  if (op === 'delete' || op === 'update') return null;
  const claimed = !!payloadData && (payloadData.uid === acc.uid || payloadData.ownerId === acc.uid);
  if (!claimed) return 'forbidden-not-owner';
  if (!permissionsFor(acc.uid).criarHomebrew) return 'forbidden-create-homebrew';
  return null;
}
/* Id opaco pra lista de contas do login: nao expoe uid/e-mail, mas
 * clicar na conta continua funcionando (resolve no servidor). */
const PATENTES = ['Sem patente','Mundano','Recruta','Operador','Agente Especial','Agente de Elite','Parceiro','Equipe'];
function opaqueAccountId(uid){ return crypto.createHmac('sha256', config.apiKey).update('conta:'+uid).digest('base64url').slice(0,22); }
function accountByOpaqueId(id){ if(!id) return null; return Object.values(getDb().accounts).find(a=>opaqueAccountId(a.uid)===id) || null; }
/* Segredos da mesa: notas/armadilhas/handouts ocultos sao do mestre.
 * Sem login, mesaExtras nao sai; jogadora/membro recebe o doc sem os
 * campos secretos; dono da campanha (e admin) recebe inteiro.
 * Idem campaigns/*.anotations. Nao muta o doc gravado. */
export function filterDocForReader(acc, doc) {
  if (!doc || !doc.data) return doc;
  const [col, id] = String(doc.path || '').split('/');
  if (col !== 'mesaExtras' && col !== 'campaigns') return doc;
  if (isAdmin(acc)) return doc;
  const camp = col === 'campaigns' ? doc.data : (getDoc('campaigns/' + id)?.data || {});
  const dono = camp.uid || camp.ownerId;
  if (acc && dono && acc.uid === dono) return doc;
  if (col === 'mesaExtras' && !acc) return null;
  const data = { ...doc.data };
  if (col === 'mesaExtras') {
    delete data.notasSecretas;
    delete data.rolagensSecretas;
    delete data.armadilhas;
    if (Array.isArray(data.handouts)) data.handouts = data.handouts.filter(h => h && h.visivel !== false);
  } else {
    delete data.anotations;
  }
  return { ...doc, data };
}
function registrationOpen(){const v=adminState().registrationOpen;return v===null?config.allowOpenRegistration:v;}
import {
  readJson, sendJson, parseCookies, setCookie, baseUrl,
} from './http-util.mjs';

export function currentAccount(req) {
  const cookies = parseCookies(req);
  const session = getSession(cookies[config.cookieName]);
  if (!session) return null;
  return getAccount(session.uid);
}

export function currentUid(req) {
  const acc = currentAccount(req);
  return acc ? acc.uid : null;
}

/** Conta como o app espera (com e-mail efetivo — nunca vazio). */
export function sessionAccount(account) {
  if (!account) return account;
  // allowlist: nunca vazar passwordHash/sessões pro cliente
  return { uid: account.uid, email: effectiveEmail(account), displayName: account.displayName,
    photoURL: account.photoURL, provider: account.provider, createdAt: account.createdAt,
    hasPassword: !!account.passwordHash, role: roleOf(account), admin: isAdmin(account) };
}

function tokensFor(account) {
  const idToken = createIdToken(account);
  return {
    idToken,
    accessToken: idToken,
    refreshToken: createRefreshToken(),
    expiresIn: config.tokenTtlSeconds,
    expirationTime: Date.now() + config.tokenTtlSeconds * 1000,
  };
}

/** Garante que existe o documento users/<uid> que o app espera. */
function ensureUserDoc(account) {
  const existing = getDoc(`users/${account.uid}`);
  if (!existing) {
    setDoc(`users/${account.uid}`, {
      uid: account.uid,
      name: account.displayName || account.email || 'Agente',
      email: account.email || '',
      pictureURL: account.photoURL || '',
      pictureFullPath: '',
      tier: config.adminEmails.includes((account.email || '').toLowerCase()) ? 7 : 0,
      campaignsId: [],
      notifications: [],
      createdAt: Date.now(),
    });
  } else if (account.email && config.adminEmails.includes(account.email.toLowerCase())) {
    if ((existing.data.tier || 0) < 7) updateDoc(`users/${account.uid}`, { tier: 7 });
  }
  return getDoc(`users/${account.uid}`);
}

export async function handleApi(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();

  if (pathname === '/api/debug-log' && method === 'POST') {
    const body = await readJson(req).catch(() => ({}));
    try { fs.appendFileSync(dataPath('client.log'), new Date().toISOString() + ' ' + JSON.stringify(body).slice(0,2000) + '\n'); } catch {}
    return sendJson(res, 200, { ok: true });
  }
  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
  }

  if (pathname === '/api/banner' && method === 'GET') { return sendJson(res,200,{banner:(banners()[0]?.text)||'', banners:banners()}); }
  if (pathname === '/api/notifications' && method === 'GET') {
    return sendJson(res, 200, { notifications: adminState().notifications });
  }
  if (pathname === '/api/admin/me' && method === 'GET') {
    const acc = currentAccount(req);
    return sendJson(res, 200, { admin: isAdmin(acc), role: acc ? roleOf(acc) : null, mestre: isMaster(acc) });
  }
  if (pathname === '/api/me/permissions' && method === 'GET') {
    const acc = currentAccount(req);
    if (!acc) return sendJson(res, 401, { error: 'unauthorized' });
    return sendJson(res, 200, isAdmin(acc)
      ? { admin:true, role:'mestre', deniedBooks:[], deniedSections:[], hiddenElements:[], hiddenTypes:[], pdfs:true, galerias:true, criarHomebrew:true }
      : { admin:false, role:roleFor(acc.uid), ...permissionsFor(acc.uid) });
  }
  /* Contador do Homebrew: total que o usuário realmente vê na lista
   * (pessoal dele + compartilhado dos livros), sem baixar os docs.
   * Escondido pelo admin não conta pro jogador; admin conta tudo.
   * O limite de criação segue sendo só o pessoal (bundle, intacto). */
  /* Busca global (Ctrl+K): homebrew visível + fichas/campanhas próprias.
   * Reusa isHiddenFromPlayers — escondido não vaza por aqui. */
  if (pathname === '/api/search' && method === 'GET') {
    const acc = currentAccount(req);
    if (!acc) return sendJson(res, 401, { error: 'unauthorized' });
    const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(url.searchParams.get('q') || '').trim();
    if (q.length < 2) return sendJson(res, 200, { results: [] });
    const ROTAS = { homebrewCreatures: ['Criatura', '/homebrews/ameacas/'], homebrewPowers: ['Poder', '/homebrews/habilidade/'],
      homebrewRituals: ['Ritual', '/homebrews/ritual/'], homebrewItems: ['Item', '/homebrews/item/'] };
    const out = [];
    for (const [path, rec] of Object.entries(getDb().docs)) {
      const [col, id] = path.split('/'); const d = rec && rec.data; if (!d) continue;
      let tipo = null, rota = null;
      if (ROTAS[col]) {
        if (d.hidden === true) continue;
        const meu = d.uid === acc.uid;
        if (!meu && !isAdmin(acc) && isHiddenFromPlayers(path, d, acc.uid)) continue;
        if (!meu && d.uid && d.uid !== 'livros-ordem' && d.shared !== true) continue; // pessoal de outro
        [tipo, rota] = ROTAS[col]; rota += id;
      } else if (col === 'characters' && d.uid === acc.uid) { tipo = 'Agente'; rota = '/agente/' + id; }
      else if (col === 'campaigns' && (d.uid === acc.uid || d.ownerId === acc.uid || (Array.isArray(d.members) && d.members.includes(acc.uid)))) { tipo = 'Campanha'; rota = '/campanha/' + id; }
      else continue;
      const nome = d.name || d.title || '';
      if (!nome || !norm(nome).includes(q)) continue;
      const meta = [d.element, d.vd != null ? 'VD ' + d.vd : null, d.source && (d.source.label || d.source)].filter(Boolean).join(' · ');
      out.push({ nome, tipo, rota, meta, score: norm(nome).startsWith(q) ? 0 : 1 });
      if (out.length >= 200) break;
    }
    out.sort((a, b) => a.score - b.score || a.nome.localeCompare(b.nome, 'pt-BR'));
    return sendJson(res, 200, { results: out.slice(0, 40).map(({ score, ...r }) => r) });
  }
  if (pathname === '/api/homebrew/count' && method === 'GET') {
    const acc = currentAccount(req);
    if (!acc) return sendJson(res, 401, { error: 'unauthorized' });
    return sendJson(res, 200, homebrewCountFor(acc));
  }
  if (pathname === '/api/homebrew/count/stream' && method === 'GET') {
    const acc = currentAccount(req);
    if (!acc) return sendJson(res, 401, { error: 'unauthorized' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive',
      'X-Accel-Buffering': 'no' });
    let last = '';
    const sub = { send() {
      const payload = JSON.stringify(homebrewCountFor(acc));
      if (payload === last) return;
      last = payload;
      res.write('event: count\ndata: ' + payload + '\n\n');
    } };
    countSubscribers.add(sub);
    sub.send();
    const heartbeat = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
    req.on('close', () => { clearInterval(heartbeat); countSubscribers.delete(sub); });
    return true;
  }
  if (pathname.startsWith('/api/admin/')) {
    const acc = currentAccount(req);
    if (!isAdmin(acc)) return sendJson(res, 403, { error: 'forbidden' });
    const dbMod = await import('./store.mjs');
    if (pathname === '/api/admin/state' && method === 'GET') {
      const db = dbMod.getDb();
      const users = Object.values(db.accounts).map(a => {
        const doc = getDoc('users/' + a.uid);
        return { uid:a.uid, email:a.email, displayName:a.displayName, name:doc?.data?.name||a.displayName, tier:doc?.data?.tier||0, hasPassword:!!a.passwordHash, banned:isBanned(a.uid), lastLoginAt:a.lastLoginAt||0, isAdmin:isAdmin(a), role:roleOf(a), permissions:permissionsFor(a.uid) };
      });
      const count = pre => Object.keys(db.docs).filter(k=>k.startsWith(pre)).length;
      const content = Object.entries(db.docs)
        .filter(([k])=>/^(characters|campaigns|creatures|homebrew[A-Za-z]+)\//.test(k))
        .map(([path,d])=>({path, name:d.data?.name||d.data?.title||path.split('/')[1], owner:d.data?.uid||d.data?.ownerId||''}));
      return sendJson(res, 200, { users, notifications: adminState().notifications, registrationOpen: registrationOpen(),
        banners: banners(), audit: adminState().audit||[], content,
        stats:{ characters:count('characters/'), campaigns:count('campaigns/'), homebrews:count('homebrew') },
        permissionCatalog:{ books:BOOKS.filter(b=>b.key!=='outros').map(b=>({key:b.key,label:b.label})), sections:SECTION_KEYS } });
    }
    if (pathname === '/api/admin/backup' && method === 'GET') {
      saveNow();
      const { sessions: _s, ...dbSemSessoes } = dbMod.getDb(); const payload = JSON.stringify({ exportedAt:new Date().toISOString(), db: dbSemSessoes, admin: adminState() }, null, 2);
      res.writeHead(200, {'Content-Type':'application/json','Content-Disposition':'attachment; filename="cris-backup.json"'});
      res.end(payload); return true;
    }
    if (pathname === '/api/admin/restore' && method === 'POST') {
      const payload = await readJson(req).catch(() => null);
      if (!payload || typeof payload.db !== 'object' || !payload.db.docs || !payload.db.accounts)
        return sendJson(res, 400, { error: 'backup-invalido' });
      const db = dbMod.getDb();
      const sessions = db.sessions || {};
      for (const k of Object.keys(db)) delete db[k];
      Object.assign(db, payload.db, { sessions });
      saveNow();
      audit('restore', 'backup restaurado (' + Object.keys(db.docs).length + ' docs)');
      return sendJson(res, 200, { ok: true, docs: Object.keys(db.docs).length });
    }
    if (pathname === '/api/admin/homebrew-visibility' && method === 'GET') {
      const db = dbMod.getDb();
      const hb = new Set(hiddenBooks()), he = new Set(hiddenHomebrew()), ht = new Set(hiddenTypes());
      const elements = Object.entries(db.docs)
        .filter(([k,d]) => HOMEBREW_COLLECTIONS.has(k.split('/')[0]) && isSharedData(d.data) && d.data?.hidden !== true)
        .map(([path,d]) => { const [collection,id] = path.split('/'); const book = bookKeyForId(id);
          return { path, collection, id, book, name: d.data?.name || d.data?.title || id,
            source: d.data?.source?.label || '', hidden: he.has(path), bookHidden: hb.has(book),
            typeHidden: ht.has(collection) }; })
        .sort((a,b) => a.name.localeCompare(b.name,'pt-BR'));
      const books = BOOKS.map(b => ({ ...b, hidden: hb.has(b.key),
        count: elements.filter(e => e.book === b.key).length,
        hiddenCount: elements.filter(e => e.book === b.key && e.hidden).length }));
      const types = HOMEBREW_TYPES.map(t => ({ key: t.key, label: t.label,
        count: elements.filter(e => e.collection === t.key).length, hidden: ht.has(t.key) }));
      return sendJson(res, 200, { books, types, elements, hiddenBooks: [...hb], hiddenHomebrew: [...he], hiddenTypes: [...ht] });
    }
    const body = await readJson(req).catch(()=>({}));
    if (pathname === '/api/admin/homebrew-visibility' && method === 'POST') {
      const hidden = !!body.hidden;
      let counts = null;
      if (body.kind === 'type' || body.kind === 'all') {
        // esconder/mostrar em massa por tipo: só a flag da(s) coleção(ões)
        // em hiddenTypes; exceções individuais (hiddenHomebrew) intactas
        const scope = body.kind === 'all' ? typeScope('all')
          : (HOMEBREW_TYPE_KEYS.has(body.type) ? [body.type] : null);
        if (!scope) return sendJson(res,400,{error:'bad-type'});
        setTypesHidden(scope, hidden);
        audit(hidden?'hide-type':'show-type', body.kind === 'all' ? 'all' : body.type);
        counts = sharedTypeCounts(scope);
      } else if (body.kind === 'book') {
        if (!BOOK_KEYS.has(body.key)) return sendJson(res,400,{error:'bad-book'});
        setBookHidden(body.key, hidden); audit(hidden?'hide-book':'show-book', body.key);
      } else if (body.kind === 'element') {
        const path = String(body.path||'');
        // só elemento compartilhado dos livros: homebrew pessoal é intocável aqui
        if (!HOMEBREW_COLLECTIONS.has(path.split('/')[0]) || !isSharedData(getDoc(path)?.data))
          return sendJson(res,400,{error:'not-shared-homebrew'});
        setHomebrewHidden(path, hidden); audit(hidden?'hide-homebrew':'show-homebrew', path);
      } else if (body.kind === 'secao' || body.kind === 'arquivo') {
        // seção/arquivo avulso dos livros (ver livros-files.mjs): mesmo
        // hiddenHomebrew, paths "livros-secao/<secao>" / "livros-arquivo/<id>"
        const secoes = ['livros','fichas','extras','playtest','hqs','guia-errata'];
        const key = String(body.key || '');
        if (body.kind === 'secao' ? !secoes.includes(key) : !/^[a-z0-9-]+$/.test(key))
          return sendJson(res,400,{error:'bad-key'});
        const path = 'livros-' + body.kind + '/' + key;
        setHomebrewHidden(path, hidden); audit(hidden?'hide-'+body.kind:'show-'+body.kind, key);
      } else return sendJson(res,400,{error:'bad-kind'});
      notifyHomebrewCountChanged();
      return sendJson(res,200,{ok:true,hiddenBooks:hiddenBooks(),hiddenHomebrew:hiddenHomebrew(),hiddenTypes:hiddenTypes(),...(counts?{counts}:{})});
    }
    if (pathname === '/api/admin/users/permissions' && method === 'POST') {
      const uid = String(body.uid||'');
      if (!uid || !dbMod.getDb().accounts[uid]) return sendJson(res,404,{error:'user-not-found'});
      const deniedBooks = (Array.isArray(body.deniedBooks)?body.deniedBooks:[]).filter(k=>BOOK_KEYS.has(k)&&k!=='outros');
      const deniedSections = (Array.isArray(body.deniedSections)?body.deniedSections:[]).filter(k=>SECTION_KEYS.includes(k));
      const hiddenElements = Array.isArray(body.hiddenElements)
        ? body.hiddenElements.filter(p=>HOMEBREW_COLLECTIONS.has(String(p).split('/')[0])&&isSharedData(getDoc(p)?.data))
        : undefined;
      const hiddenTypes = Array.isArray(body.hiddenTypes)
        ? body.hiddenTypes.filter(t=>HOMEBREW_TYPE_KEYS.has(t))
        : undefined;
      const permissions = setUserPermissions(uid,{ deniedBooks, deniedSections, hiddenElements, hiddenTypes,
        /* pdfs liberado por padrão: só revoga com false explícito */
        pdfs:body.pdfs!==false, galerias:body.galerias!==false, criarHomebrew:body.criarHomebrew!==false });
      audit('user-permissions', uid+' '+JSON.stringify(permissions));
      notifyHomebrewCountChanged();
      return sendJson(res,200,{ok:true,permissions});
    }
    if (pathname === '/api/admin/users/element-visibility' && method === 'POST') {
      const uid = String(body.uid||'');
      if (!uid || !dbMod.getDb().accounts[uid]) return sendJson(res,404,{error:'user-not-found'});
      const path = String(body.path||'');
      if (!HOMEBREW_COLLECTIONS.has(path.split('/')[0]) || !isSharedData(getDoc(path)?.data))
        return sendJson(res,400,{error:'not-shared-homebrew'});
      const hidden = !!body.hidden;
      const permissions = setUserElementHidden(uid, path, hidden);
      audit(hidden?'hide-element-user':'show-element-user', uid+' '+path);
      notifyHomebrewCountChanged();
      return sendJson(res,200,{ok:true,permissions});
    }
    if (pathname === '/api/admin/users/type-visibility' && method === 'POST') {
      const uid = String(body.uid||'');
      if (!uid || !dbMod.getDb().accounts[uid]) return sendJson(res,404,{error:'user-not-found'});
      // esconder/mostrar em massa por tipo só pra este player: só a flag
      // em userPermissions[uid].hiddenTypes; hiddenElements intacto
      const scope = typeScope(body.type);
      if (!scope) return sendJson(res,400,{error:'bad-type'});
      const hidden = !!body.hidden;
      const permissions = setUserTypesHidden(uid, scope, hidden);
      audit(hidden?'hide-type-user':'show-type-user', uid+' '+body.type);
      notifyHomebrewCountChanged();
      return sendJson(res,200,{ok:true,hiddenTypes:permissions.hiddenTypes,permissions,counts:sharedTypeCounts(scope)});
    }
    if (pathname === '/api/admin/notifications' && method === 'POST') {
      const title=String(body.title||'').trim().slice(0,120); if(!title) return sendJson(res,400,{error:'missing-title'});
      audit('notification',title); return sendJson(res,200,{notification:addNotification(title,String(body.body||'').trim().slice(0,2000))});
    }
    if (pathname === '/api/admin/notifications/delete' && method === 'POST') { deleteNotification(String(body.id||'')); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/registration' && method === 'POST') { setRegistrationOpen(!!body.open); return sendJson(res,200,{ok:true,registrationOpen:registrationOpen()}); }
    if (pathname === '/api/admin/users/role' && method === 'POST') {
      const uid = String(body.uid||'');
      if (!uid || !dbMod.getDb().accounts[uid]) return sendJson(res,404,{error:'user-not-found'});
      if (body.role!=='mestre' && body.role!=='jogador') return sendJson(res,400,{error:'bad-role'});
      const role = setUserRole(uid, body.role);
      audit('user-role', uid+' -> '+role);
      notifyHomebrewCountChanged(); /* visibilidade do contador muda na hora */
      return sendJson(res,200,{ok:true,role});
    }
    if (pathname === '/api/admin/users/tier' && method === 'POST') {
      const tier=Math.max(0,Math.min(7,Number(body.tier)||0));
      try{ updateDoc('users/'+body.uid,{tier}); }catch{ setDoc('users/'+body.uid,{uid:body.uid,tier}); }
      return sendJson(res,200,{ok:true});
    }
    if (pathname === '/api/admin/users/delete' && method === 'POST') {
      if (body.uid===acc.uid) return sendJson(res,400,{error:'cannot-delete-self'});
      deleteSessionsOf(body.uid); deleteDoc('users/'+body.uid); deleteAccount(body.uid);
      return sendJson(res,200,{ok:true});
    }
    if (pathname === '/api/admin/users/reset-password' && method === 'POST') { clearAccountPassword(body.uid); audit('reset-password',body.uid); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/users/ban' && method === 'POST') { if(body.uid===acc.uid) return sendJson(res,400,{error:'cannot-ban-self'}); const banned=toggleBan(body.uid); if(banned) deleteSessionsOf(body.uid); audit(banned?'ban':'unban',body.uid); return sendJson(res,200,{ok:true,banned}); }
    if (pathname === '/api/admin/users/kick' && method === 'POST') { deleteSessionsOf(body.uid); audit('kick',body.uid); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/users/rename' && method === 'POST') { const name=String(body.name||'').trim().slice(0,60); if(!name) return sendJson(res,400,{error:'missing-name'}); upsertAccount({uid:body.uid,displayName:name}); try{updateDoc('users/'+body.uid,{name});}catch{} audit('rename',body.uid+' -> '+name); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/content/delete' && method === 'POST') { if(!/^(characters|campaigns|creatures|homebrew[A-Za-z]+)\//.test(String(body.path||''))) return sendJson(res,400,{error:'bad-path'}); deleteDoc(body.path); audit('delete-content',body.path); notifyHomebrewCountChanged(body.path); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/gate-password' && method === 'POST') { const pw=String(body.password||''); if(pw.length<4) return sendJson(res,400,{error:'too-short'}); setGatePassword(pw); audit('gate-password',''); return sendJson(res,200,{ok:true}); }
    if (pathname === '/api/admin/banner' && method === 'POST') { const text=String(body.text||'').trim(); if(!text) return sendJson(res,400,{error:'missing-text'}); audit('banner',text); return sendJson(res,200,{banner:addBanner(text)}); }
    if (pathname === '/api/admin/banner/delete' && method === 'POST') { deleteBanner(body.id); audit('delete-banner',body.id); return sendJson(res,200,{ok:true}); }
    return sendJson(res,404,{error:'not-found'});
  }

  /* ------------------------------- auth ------------------------------- */
  if (pathname === '/api/auth/session' && method === 'GET') {
    const account = currentAccount(req);
    if (!account) return sendJson(res, 200, { user: null });
    const tokens = tokensFor(account);
    return sendJson(res, 200, { user: sessionAccount(account), tokens });
  }

  if (pathname === '/api/auth/accounts' && method === 'GET') {
    const dbMod = await import('./store.mjs');
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const limitParam = Number(url.searchParams.get('limit') || 0);
    const limit = Math.min(limitParam > 0 ? Math.floor(limitParam) : 10, 10);
    let all = Object.values(dbMod.getDb().accounts);
    if (q) {
      all = all.filter(a => (a.displayName || '').toLowerCase().includes(q));
    }
    // usadas por último aparecem primeiro; entre as nunca usadas, ordem alfabética
    all.sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0) ||
      String(a.displayName || a.email || '').localeCompare(String(b.displayName || b.email || ''), 'pt-BR'));
    const total = all.length;
    const accounts = all.slice(0, limit).map(a => {
      const doc = getDoc('users/' + a.uid);
      const tier = Math.max(0, Math.min(7, Number(doc?.data?.tier) || 0));
      return { id: opaqueAccountId(a.uid), displayName: doc?.data?.name || a.displayName || 'Agente',
        photoURL: a.photoURL || doc?.data?.pictureURL || '', patente: PATENTES[tier] };
    });
    return sendJson(res, 200, { accounts, total, openRegistration: registrationOpen(), google: !!config.googleClientId });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJson(req);
    let account = null; let justCreated = false;
    if (body.accountId) {
      account = accountByOpaqueId(String(body.accountId));
    } else if (body.email) {
      const email = String(body.email).trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return sendJson(res, 400, { error: 'invalid-email' });
      account = findAccountByEmail(email);
      if (!account) {
        if (!registrationOpen() && !config.adminEmails.includes(email.toLowerCase())) {
          return sendJson(res, 403, { error: 'registration-closed' });
        }
        account = createAccount({ email, displayName: String(body.displayName || email.split('@')[0]).slice(0, 60) }); justCreated = true;
      }
    } else {
      return sendJson(res, 400, { error: 'missing-identifier' });
    }
    if (!account) return sendJson(res, 404, { error: 'account-not-found' });
    if (isBanned(account.uid)) return sendJson(res, 403, { error: 'banned' });
    if (account.passwordHash) {
      if (!body.password) return sendJson(res, 401, { error: 'password-required' });
      if (!checkAccountPassword(account, body.password)) return sendJson(res, 401, { error: 'wrong-password' });
    } else if (justCreated && body.password) {
      if (String(body.password).length < 4) return sendJson(res, 400, { error: 'password-too-short' });
      setAccountPassword(account.uid, body.password);
    } else if (!justCreated) {
      /* conta existente sem senha: nunca definir senha no login (tomada de conta);
         admin define temporaria ou link de claim */
      return sendJson(res, 403, { error: 'password-not-set' });
    }
    if (body.displayName && !justCreated)
      account = upsertAccount({ uid: account.uid, displayName: String(body.displayName).slice(0, 60) });
    account = upsertAccount({ uid: account.uid });
    const token = createSession(account.uid);
    setCookie(res, config.cookieName, token, { req });
    ensureUserDoc(account);
    return sendJson(res, 200, { user: sessionAccount(account), tokens: tokensFor(account) });
  }

  if (pathname === '/api/auth/change-password' && method === 'POST') {
    const account = currentAccount(req);
    if (!account) return sendJson(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    if (account.passwordHash && !checkAccountPassword(account, body.currentPassword))
      return sendJson(res, 401, { error: 'wrong-password' });
    if (!body.newPassword || String(body.newPassword).length < 4)
      return sendJson(res, 400, { error: 'password-too-short' });
    setAccountPassword(account.uid, String(body.newPassword));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/delete-account' && method === 'POST') {
    const account = currentAccount(req);
    if (!account) return sendJson(res, 401, { error: 'unauthorized' });
    const body = await readJson(req);
    if (account.passwordHash && !checkAccountPassword(account, body.password)) {
      return sendJson(res, 401, { error: 'wrong-password' });
    }
    deleteSessionsOf(account.uid);
    deleteDoc('users/' + account.uid);
    deleteAccount(account.uid);
    setCookie(res, config.cookieName, '', { maxAge: 0, req });
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(req);
    deleteSession(cookies[config.cookieName]);
    setCookie(res, config.cookieName, '', { maxAge: 0, req });
    return sendJson(res, 200, { ok: true });
  }

  /* ------------------------------ firestore --------------------------- */
  // Leitura é pública (como no Firestore original: ficha/homebrew públicos);
  // escrita exige sessão — sem isso qualquer um com a URL poderia alterar o banco.
  const acc = currentAccount(req);
  const uid = acc ? acc.uid : null;
  const needsLogin = () => {
    if (uid) return false;
    sendJson(res, 401, { error: 'unauthorized' });
    return true;
  };

  if (pathname === '/api/fs/get' && method === 'POST') {
    const body = await readJson(req);
    const doc = getDoc(body.path);
    // livro/elemento escondido pelo admin: pra não-admin é como se não existisse
    if (doc && !isAdmin(acc) && isHiddenFromPlayers(doc.path, doc.data, uid))
      return sendJson(res, 200, { doc: null });
    return sendJson(res, 200, { doc: filterDocForReader(acc, doc) });
  }

  if (pathname === '/api/fs/query' && method === 'POST') {
    const body = await readJson(req);
    const filters = Array.isArray(body.filters) ? body.filters : [];
    const docs = body.group
      ? collectionGroupDocs(body.group, filters)
      : queryDocs(body.collection, filters);
    // Merge do conteúdo dos livros: coleção homebrew + filtro uid == X +
    // sessão => inclui também os docs do uid sentinela (demais filtros
    // valem igual pros compartilhados). Sem sessão, sem merge.
    if (uid && !body.group && HOMEBREW_COLLECTIONS.has(body.collection)
        && filters.some(f => f && f.field === 'uid' && f.op === '==' && typeof f.value === 'string')) {
      const sharedFilters = filters.map(f => (f.field === 'uid' && f.op === '==') ? { ...f, value: SHARED_UID } : f);
      const seen = new Set(docs.map(d => d.path));
      for (const d of queryDocs(body.collection, sharedFilters)) {
        if (!seen.has(d.path)) docs.push(d);
      }
    }
    // escondidos pelo admin fora pra não-admin (vale pra merge, query direta
    // ao uid sentinela e collectionGroup); antes do limit pra não encurtar
    const visible = (isAdmin(acc) ? docs : docs.filter(d => !isHiddenFromPlayers(d.path, d.data, uid)))
      .map(d => filterDocForReader(acc, d)).filter(Boolean);
    if (body.limit) visible.splice(Number(body.limit));
    return sendJson(res, 200, { docs: visible });
  }

  if (pathname === '/api/fs/set' && method === 'POST') {
    if (needsLogin()) return true;
    const body = await readJson(req);
    if (!body.path) return sendJson(res, 400, { error: 'missing-path' });
    const hbErr = homebrewWriteError(acc, body.path, getDoc(body.path)?.data, body.data || {}, 'set');
    if (hbErr) return sendJson(res, 403, { error: hbErr });
    const doc = setDoc(body.path, body.data || {}, { merge: !!body.merge });
    notifyHomebrewCountChanged(body.path);
    return sendJson(res, 200, { doc });
  }

  if (pathname === '/api/fs/update' && method === 'POST') {
    if (needsLogin()) return true;
    const body = await readJson(req);
    const hbErr = homebrewWriteError(acc, body.path, getDoc(body.path)?.data, body.data || {}, 'update');
    if (hbErr) return sendJson(res, 403, { error: hbErr });
    try {
      const doc = updateDoc(body.path, body.data || {});
      notifyHomebrewCountChanged(body.path);
      return sendJson(res, 200, { doc });
    } catch (e) {
      if (e.code === 'not-found') return sendJson(res, 404, { error: 'not-found' });
      throw e;
    }
  }

  if (pathname === '/api/fs/add' && method === 'POST') {
    if (needsLogin()) return true;
    const body = await readJson(req);
    const hbErr = homebrewWriteError(acc, body.collection, null, body.data || {}, 'create');
    if (hbErr) return sendJson(res, 403, { error: hbErr });
    const doc = addDoc(body.collection, body.data || {});
    notifyHomebrewCountChanged(body.collection);
    return sendJson(res, 200, { doc });
  }

  if (pathname === '/api/fs/delete' && method === 'POST') {
    if (needsLogin()) return true;
    const body = await readJson(req);
    const hbErr = homebrewWriteError(acc, body.path, getDoc(body.path)?.data, null, 'delete');
    if (hbErr) return sendJson(res, 403, { error: hbErr });
    deleteDoc(body.path);
    notifyHomebrewCountChanged(body.path);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, uid, time: Date.now() });
  }

  return false;
}
