import fs from 'node:fs';
import { dataPath } from './config.mjs';
let cache=null;
function load(){ if(cache) return cache; try{cache=JSON.parse(fs.readFileSync(dataPath('admin.json'),'utf8'))}catch{cache={notifications:[],registrationOpen:null,gatePassword:'',banner:'',banned:[],audit:[]}} if(!Array.isArray(cache.notifications))cache.notifications=[]; if(!Array.isArray(cache.hiddenBooks))cache.hiddenBooks=[]; if(!Array.isArray(cache.hiddenHomebrew))cache.hiddenHomebrew=[]; if(!Array.isArray(cache.hiddenTypes))cache.hiddenTypes=[]; return cache; }
function save(){ fs.mkdirSync(dataPath(),{recursive:true}); fs.writeFileSync(dataPath('admin.json'),JSON.stringify(cache,null,2)); }
export function adminState(){ return load(); }
export function addNotification(title,body){ const n={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title,body,createdAt:Date.now()}; load().notifications.unshift(n); save(); return n; }
export function deleteNotification(id){ const s=load(); s.notifications=s.notifications.filter(n=>n.id!==id); save(); }
export function setRegistrationOpen(v){ load().registrationOpen=!!v; save(); }
export function setGatePassword(v){load().gatePassword=String(v||'');save();}
export function setBanner(v){load().banner=String(v||'').slice(0,300);save();}
export function toggleBan(uid){const s=load();s.banned=s.banned||[];const i=s.banned.indexOf(uid);if(i>=0)s.banned.splice(i,1);else s.banned.push(uid);save();return s.banned.includes(uid);}
export function isBanned(uid){return (load().banned||[]).includes(uid);}
export function audit(action,detail){const s=load();s.audit=s.audit||[];s.audit.unshift({action,detail:String(detail||''),at:Date.now()});s.audit=s.audit.slice(0,100);save();}
export function banners(){const s=load(); if(!s.banners){s.banners=s.banner?[{id:'old',text:s.banner,at:Date.now()}]:[]; s.banner=''; save();} return s.banners;}
export function addBanner(text){const b={id:Date.now().toString(36),text:String(text||'').slice(0,300),at:Date.now()}; banners().unshift(b); save(); return b;}
export function deleteBanner(id){const s=load(); s.banners=banners().filter(b=>b.id!==id); save();}
/* Visibilidade do homebrew compartilhado (livros) pros jogadores comuns:
 * hiddenBooks = chaves de livro escondidas (ver homebrew-visibility.mjs);
 * hiddenHomebrew = paths "colecao/id" escondidos individualmente;
 * hiddenTypes = coleções homebrew escondidas em massa (flag por tipo,
 * sem expandir pros paths — mostrar de novo remove só a flag e as
 * exceções individuais em hiddenHomebrew ficam intactas). */
export function hiddenBooks(){ return load().hiddenBooks; }
export function hiddenHomebrew(){ return load().hiddenHomebrew; }
export function hiddenTypes(){ return load().hiddenTypes; }
export function setBookHidden(key,hidden){ const s=load(); s.hiddenBooks=hidden?[...new Set([...s.hiddenBooks,key])]:s.hiddenBooks.filter(k=>k!==key); save(); return s.hiddenBooks; }
export function setHomebrewHidden(path,hidden){ const s=load(); s.hiddenHomebrew=hidden?[...new Set([...s.hiddenHomebrew,path])]:s.hiddenHomebrew.filter(p=>p!==path); save(); return s.hiddenHomebrew; }
/* types já validado pelo chamador (1 coleção ou as 4, no "all"). */
export function setTypesHidden(types,hidden){ const s=load(); const scope=new Set(types); s.hiddenTypes=hidden?[...new Set([...s.hiddenTypes,...scope])]:s.hiddenTypes.filter(t=>!scope.has(t)); save(); return s.hiddenTypes; }

/* Permissões por player (Admin → Usuários → Permissões): galerias e
 * criarHomebrew nascem liberados (guarda só o false), mas PDFs são
 * OPT-IN: conta nova/existente sem concessão explícita do admin NÃO
 * abre/baixa arquivo dos livros (pdfs só vale com pdfs:true gravado).
 * Guarda em data/admin.json userPermissions[uid] =
 * {deniedBooks:[],deniedSections:[],hiddenElements:[],hiddenTypes:[],
 * pdfs:true,galerias:false,criarHomebrew:false}. hiddenTypes = coleções
 * homebrew escondidas em massa só pra este player (flag por tipo, sem
 * expandir pros paths). Admin ignora (sempre tudo). */
/* Papel na mesa: 'mestre' | 'jogador' (padrão). Guarda só mestres em
 * data/admin.json userRoles[uid]='mestre'. Admin é mestre implícito
 * (quem chama combina com isAdmin); mestre NÃO vira admin. */
export function roleFor(uid){ return (load().userRoles||{})[uid]==='mestre'?'mestre':'jogador'; }
export function isMasterUid(uid){ return !!uid && roleFor(uid)==='mestre'; }
export function setUserRole(uid,role){
  const s=load(); s.userRoles=s.userRoles||{};
  if(role==='mestre') s.userRoles[uid]='mestre'; else delete s.userRoles[uid];
  save(); return roleFor(uid);
}
export function permissionsFor(uid){
  const raw=(load().userPermissions||{})[uid]||{};
  return { deniedBooks:Array.isArray(raw.deniedBooks)?raw.deniedBooks:[],
    deniedSections:Array.isArray(raw.deniedSections)?raw.deniedSections:[],
    hiddenElements:Array.isArray(raw.hiddenElements)?raw.hiddenElements:[],
    hiddenTypes:Array.isArray(raw.hiddenTypes)?raw.hiddenTypes:[],
    pdfs:raw.pdfs===true, galerias:raw.galerias!==false,
    criarHomebrew:raw.criarHomebrew!==false };
}
export function setUserPermissions(uid,perms){
  const s=load(); s.userPermissions=s.userPermissions||{};
  const clean={ deniedBooks:[...new Set(perms.deniedBooks||[])],
    deniedSections:[...new Set(perms.deniedSections||[])] };
  /* elementos escondidos só deste player: undefined = preserva os atuais
   * (o painel salva livros/seções/flags sem tocar nesta lista) */
  const hiddenElements=perms.hiddenElements===undefined
    ? permissionsFor(uid).hiddenElements
    : [...new Set(perms.hiddenElements||[])];
  if(hiddenElements.length)clean.hiddenElements=hiddenElements;
  /* idem pros tipos escondidos em massa só deste player */
  const hiddenTypes=perms.hiddenTypes===undefined
    ? permissionsFor(uid).hiddenTypes
    : [...new Set(perms.hiddenTypes||[])];
  if(hiddenTypes.length)clean.hiddenTypes=hiddenTypes;
  /* pdfs é opt-in: grava o true concedido (e o false revogado) */
  if(perms.pdfs===true)clean.pdfs=true;
  else if(perms.pdfs===false)clean.pdfs=false;
  if(perms.galerias===false)clean.galerias=false;
  if(perms.criarHomebrew===false)clean.criarHomebrew=false;
  if(!clean.deniedBooks.length&&!clean.deniedSections.length&&!clean.hiddenElements&&!clean.hiddenTypes&&clean.pdfs===undefined&&clean.galerias===undefined&&clean.criarHomebrew===undefined)
    delete s.userPermissions[uid];
  else s.userPermissions[uid]=clean;
  save(); return permissionsFor(uid);
}
/* Toggle de UM elemento compartilhado só pra este player (path
 * "colecao/id"), sem mexer nas outras permissões dele. */
export function setUserElementHidden(uid,path,hidden){
  const cur=permissionsFor(uid);
  const hiddenElements=hidden?[...new Set([...cur.hiddenElements,path])]
    :cur.hiddenElements.filter(p=>p!==path);
  return setUserPermissions(uid,{...cur,hiddenElements});
}
/* Toggle em massa por tipo só pra este player (types já validado pelo
 * chamador: 1 coleção ou as 4, no "all"), sem mexer nas outras
 * permissões nem nas exceções individuais (hiddenElements). */
export function setUserTypesHidden(uid,types,hidden){
  const cur=permissionsFor(uid);
  const scope=new Set(types);
  const hiddenTypes=hidden?[...new Set([...cur.hiddenTypes,...scope])]
    :cur.hiddenTypes.filter(t=>!scope.has(t));
  return setUserPermissions(uid,{...cur,hiddenTypes});
}
