/* Admin C.R.I.S. — página única (visual roxo/preto do site, mobile primeiro).
 * Organização: header fixo + abas em chips (uma seção por vez, hash na URL).
 * Escopo só visual/organização: mesmas APIs e funções de sempre. */
export function renderAdminPage(req,res){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>C.R.I.S. — Admin</title>
<meta name="theme-color" content="#0a0a10">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='24' fill='%237000ac'/%3E%3Ctext x='50' y='68' font-size='52' font-family='sans-serif' font-weight='900' fill='white' text-anchor='middle'%3EC%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="/fonts/google.css">
<style>
:root{--bg:#07070c;--panel:#12121c;--panel2:#171724;--panel3:#0d0d16;--line:#2a2438;--line2:#3b2d57;
--txt:#f2eefc;--mut:#a79fc0;--dim:#7d76a0;--roxo:#a136e3;--roxo2:#7000ac;--roxo3:#c77dff;
--grad:linear-gradient(135deg,#c77dff,#a136e3 45%,#7000ac);--red:#e5484d;--red-bg:rgba(229,72,77,.12);
--green:#3dd68c;--amber:#ffb224;--r:16px;--tap:46px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--txt);font-family:Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:16px;line-height:1.45;
background-image:radial-gradient(720px 380px at 85% -120px,rgba(161,54,227,.28),transparent 65%),radial-gradient(560px 340px at -10% 240px,rgba(112,0,172,.18),transparent 65%);background-attachment:fixed;min-height:100vh}
a{color:var(--roxo3)}
button{font:inherit;cursor:pointer}
:focus-visible{outline:2px solid var(--roxo3);outline-offset:2px;border-radius:8px}
/* ---------- header + abas (fixos) ---------- */
.top{position:sticky;top:0;z-index:30;background:rgba(9,9,15,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.top-in{max-width:980px;margin:auto;padding:12px 16px 0;display:flex;align-items:center;gap:12px}
.logo{font-size:26px;font-weight:900;letter-spacing:.14em;line-height:1;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap}
.logo small{display:block;font-size:10px;letter-spacing:.34em;color:var(--dim);-webkit-text-fill-color:var(--dim);margin-top:3px;font-weight:700}
.badge-admin{margin-left:auto;background:var(--grad);color:#fff;font-size:11px;font-weight:800;letter-spacing:.18em;padding:6px 11px;border-radius:999px;box-shadow:0 4px 18px rgba(161,54,227,.45)}
.back{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:1px solid var(--line2);border-radius:999px;color:var(--txt);text-decoration:none;font-weight:600;font-size:14px;background:rgba(23,23,36,.7)}
.back:active{transform:scale(.97)}
.tabs{max-width:980px;margin:auto;display:flex;gap:8px;overflow-x:auto;padding:12px 16px 12px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.tabs::-webkit-scrollbar{display:none}
.tab{flex:0 0 auto;min-height:42px;padding:9px 16px;border-radius:999px;border:1px solid var(--line2);background:rgba(23,23,36,.75);color:var(--mut);font-weight:700;font-size:14.5px;transition:all .18s}
.tab:active{transform:scale(.96)}
.tab.on{background:var(--grad);border-color:transparent;color:#fff;box-shadow:0 6px 20px rgba(161,54,227,.45)}
.tab .n{display:inline-block;min-width:20px;padding:0 5px;margin-left:6px;border-radius:999px;background:rgba(255,255,255,.18);font-size:12px;line-height:19px;text-align:center;vertical-align:1px}
.tab:not(.on) .n{background:rgba(161,54,227,.22);color:var(--roxo3)}
main{max-width:980px;margin:auto;padding:18px 16px 64px}
.panel{display:none;animation:fade .22s ease}
.panel.on{display:block}
@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.panel{animation:none}html{scroll-behavior:auto}}
h2.sec{font-size:21px;margin:2px 0 4px;letter-spacing:.01em}
p.sub{color:var(--mut);margin:0 0 16px;font-size:14.5px}
.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:var(--r);padding:16px;margin:0 0 14px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.card h3{margin:0 0 10px;font-size:16px}
small{color:var(--mut)}
.empty{color:var(--dim);text-align:center;padding:22px 10px;border:1px dashed var(--line2);border-radius:var(--r);margin:0 0 14px}
/* ---------- resumo ---------- */
.stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px}
.stat{background:linear-gradient(160deg,rgba(161,54,227,.22),var(--panel) 62%);border:1px solid var(--line2);border-radius:var(--r);padding:16px}
.stat b{display:block;font-size:32px;line-height:1.05;font-weight:900}
.stat span{color:var(--mut);font-size:13.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.switch-row{display:flex;align-items:center;gap:14px;justify-content:space-between}
.switch-row .t b{display:block;font-size:16px}
.switch-row .t small{display:block;margin-top:2px}
.atalhos{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.atalho{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:54px;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:var(--panel3);color:var(--txt);font-weight:700;text-align:left}
.atalho span{color:var(--roxo3);font-size:18px}
.atalho:active{transform:scale(.98)}
/* ---------- formulários e botões ---------- */
label.f{display:block;font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mut);margin:0 0 6px}
input[type=text],input:not([type]),input[type=password],textarea,select{width:100%;min-height:var(--tap);padding:11px 14px;border-radius:12px;border:1px solid var(--line2);background:var(--panel3);color:var(--txt);font:inherit;font-size:16px;margin:0 0 12px}
textarea{resize:vertical;min-height:96px}
input::placeholder,textarea::placeholder{color:var(--dim)}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--roxo);box-shadow:0 0 0 3px rgba(161,54,227,.28)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:var(--tap);padding:11px 18px;border-radius:12px;border:1px solid var(--line2);background:var(--panel2);color:var(--txt);font-weight:700;font-size:15px;transition:transform .12s,filter .15s}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--grad);border-color:transparent;color:#fff;box-shadow:0 8px 24px rgba(161,54,227,.4);width:100%}
.btn.danger{background:var(--red-bg);border-color:rgba(229,72,77,.45);color:#ff8589}
.btn.warn{border-color:rgba(255,178,36,.4);color:var(--amber)}
.btn.sm{min-height:42px;padding:8px 14px;font-size:14px;border-radius:10px}
.btn:disabled{opacity:.38;cursor:default;transform:none;box-shadow:none}
.row{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:14px 0;border-top:1px solid var(--line)}
.row:first-of-type{border-top:0}
.row .grow{flex:1;min-width:0;overflow-wrap:anywhere}
.row .when{color:var(--dim);font-size:13px;display:block;margin-top:3px}
.tag{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;vertical-align:2px}
.tag.roxo{background:rgba(161,54,227,.2);color:var(--roxo3)}
.tag.red{background:var(--red-bg);color:#ff8589}
.tag.amber{background:rgba(255,178,36,.14);color:var(--amber)}
.tag.grey{background:rgba(167,159,192,.14);color:var(--mut)}
.tag.green{background:rgba(61,214,140,.14);color:var(--green)}
/* ---------- switch (checkbox bonito) ---------- */
.sw{position:relative;flex:0 0 auto;width:56px;height:32px;display:inline-block}
.sw input{position:absolute;inset:0;opacity:0;margin:0;width:100%;height:100%;cursor:pointer;z-index:2}
.sw i{position:absolute;inset:0;border-radius:999px;background:#2b2b3d;border:1px solid var(--line2);transition:all .2s}
.sw i:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#8f89ad;transition:all .2s}
.sw input:checked+i{background:var(--grad);border-color:transparent;box-shadow:0 4px 16px rgba(161,54,227,.5)}
.sw input:checked+i:after{left:27px;background:#fff}
.sw input:focus-visible+i{outline:2px solid var(--roxo3);outline-offset:2px}
.sw.sm{width:48px;height:28px}.sw.sm i:after{width:20px;height:20px}.sw.sm input:checked+i:after{left:23px}
/* ---------- usuários ---------- */
.user{padding:16px}
.user-head{display:flex;gap:13px;align-items:center;margin-bottom:13px}
.avatar{flex:0 0 auto;width:50px;height:50px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:900;color:#fff;background:var(--grad);box-shadow:0 6px 18px rgba(161,54,227,.4)}
.avatar.banned{background:linear-gradient(135deg,#5b2333,#3a1622);color:#ff8589;box-shadow:none}
.user-head .who{flex:1;min-width:0}
.user-head .who b{font-size:17px;overflow-wrap:anywhere}
.user-head .who small{display:block;overflow-wrap:anywhere}
.user-head .tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.patente{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.patente label{font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mut);white-space:nowrap}
.patente select{margin:0;flex:1}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.acts .btn{width:100%}
.acts .wide{grid-column:1/-1}
/* ---------- permissões ---------- */
.perm{display:none;margin-top:14px;border-top:1px solid var(--line);padding-top:6px}
.perm.open{display:block}
.perm h4{margin:16px 0 8px;font-size:13px;letter-spacing:.07em;text-transform:uppercase;color:var(--roxo3)}
.perm h4:first-child{margin-top:8px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{position:relative;display:inline-flex;align-items:center;gap:7px;min-height:42px;padding:8px 14px 8px 11px;border-radius:999px;border:1px solid var(--line2);background:var(--panel3);color:var(--mut);font-weight:600;font-size:14.5px;cursor:pointer;transition:all .15s}
.chip input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.chip:before{content:"";width:19px;height:19px;border-radius:6px;border:2px solid var(--dim);flex:0 0 auto;transition:all .15s}
.chip:has(input:checked){background:rgba(161,54,227,.18);border-color:var(--roxo);color:var(--txt)}
.chip:has(input:checked):before{background:var(--roxo) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2 6.5 4.8 9 10 3' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E") center/13px no-repeat;border-color:var(--roxo)}
.chip:has(input:focus-visible){outline:2px solid var(--roxo3);outline-offset:2px}
.saved{color:var(--green);font-weight:600;font-size:14px;min-height:20px;margin:10px 0 0}
/* ---------- listas de elementos / livros ---------- */
.elrow{display:flex;align-items:center;gap:12px;padding:11px 2px;border-top:1px solid var(--line)}
.elrow:first-of-type{border-top:0}
.elrow .grow{flex:1;min-width:0}
.elrow b{overflow-wrap:anywhere}
.elrow small{display:block;overflow-wrap:anywhere}
.elrow.off b{color:var(--dim);text-decoration:line-through;text-decoration-color:rgba(229,72,77,.6)}
.searchrow{display:flex;gap:9px}
.searchrow input{flex:2}.searchrow select{flex:1;min-width:0}
.bulk{background:var(--panel3);border:1px solid var(--line);border-radius:14px;padding:14px;margin:0 0 14px}
.bulk h4{margin:0 0 4px;font-size:15.5px}
.bulk p{margin:0 0 6px}
.bulk-row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:11px 0;border-top:1px solid var(--line);flex-wrap:wrap}
.bulk-row .grow{flex:1 1 150px;min-width:0}
.bulk-row small{display:block}
.seg{display:flex;flex:1 1 190px;max-width:320px;border:1px solid var(--line2);border-radius:11px;overflow:hidden}
.seg button{flex:1;min-height:44px;border:0;background:var(--panel2);color:var(--txt);font-weight:700;font-size:14.5px;padding:9px 6px}
.seg button+button{border-left:1px solid var(--line2)}
.seg button.hide:not(:disabled){color:#ff8589}
.seg button.show:not(:disabled){color:var(--green)}
.seg button:disabled{opacity:.35;cursor:default}
.books{display:grid;gap:0}
/* ---------- registro ---------- */
.log{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line);align-items:flex-start}
.log:first-of-type{border-top:0}
.log .dot{flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:var(--roxo);margin-top:7px;box-shadow:0 0 10px rgba(161,54,227,.8)}
.log .grow{flex:1;min-width:0;overflow-wrap:anywhere}
.log .when{color:var(--dim);font-size:13px;white-space:nowrap}
/* ---------- toast / estados ---------- */
#toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translate(-50%,80px);background:linear-gradient(135deg,#2a1545,#1a1030);border:1px solid var(--roxo);color:#fff;font-weight:700;padding:13px 20px;border-radius:999px;box-shadow:0 14px 40px rgba(0,0,0,.6);opacity:0;transition:all .3s;z-index:60;max-width:92vw;text-align:center;pointer-events:none}
#toast.show{transform:translate(-50%,0);opacity:1}
.loading{text-align:center;color:var(--mut);padding:70px 0;font-size:17px}
.spin{width:42px;height:42px;margin:0 auto 16px;border-radius:50%;border:4px solid var(--line2);border-top-color:var(--roxo);animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.denied{text-align:center;padding:44px 22px}
.denied .big{font-size:44px;margin-bottom:10px}
@media(min-width:720px){
 .stats{grid-template-columns:repeat(4,1fr)}
 .atalhos{grid-template-columns:repeat(4,1fr)}
 .acts{grid-template-columns:repeat(3,1fr)}
 .books{grid-template-columns:1fr 1fr;column-gap:26px}
 main{padding-top:24px}
 .logo{font-size:30px}
}
</style></head>
<body>
<header class="top">
 <div class="top-in">
  <div class="logo">C.R.I.S.<small>PAINEL ADMIN</small></div>
  <span class="badge-admin">ADMIN</span>
  <a class="back" href="/">← Site</a>
 </div>
 <nav class="tabs" id="tabs" aria-label="Seções do admin"></nav>
</header>
<main id="app"><div class="loading"><div class="spin"></div>Carregando o painel…</div></main>
<div id="toast" role="status"></div>
<script>
const app=document.getElementById('app');let S=null,V=null;
const TABS=[['resumo','Resumo'],['notificacoes','Notificações'],['usuarios','Usuários'],['livros','Livros'],['avisos','Avisos'],['config','Config'],['backup','Backup'],['conteudo','Conteúdo'],['registro','Registro']];
let TAB=(location.hash||'').replace('#','');
if(!TABS.some(t=>t[0]===TAB))TAB='resumo';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(p,b){const r=await fetch(p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||r.status);return j}
let toastT=null;
function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),3200)}
function counts(){return{notificacoes:S?S.notifications.length:0,usuarios:S?S.users.length:0,avisos:S?S.banners.length:0,conteudo:S?S.content.length:0}}
function renderTabs(){
 const c=counts();
 document.getElementById('tabs').innerHTML=TABS.map(([k,label])=>'<button type="button" class="tab'+(TAB===k?' on':'')+'" data-tab="'+k+'" onclick="setTab(\\''+k+'\\')">'+label+(c[k]?'<span class="n">'+c[k]+'</span>':'')+'</button>').join('');
}
function setTab(k,scroll=true){
 TAB=k;renderTabs();
 document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('on',p.dataset.panel===k));
 history.replaceState(null,'','#'+k);
 const chip=document.querySelector('.tab[data-tab="'+k+'"]');
 if(chip)chip.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
 if(scroll)window.scrollTo({top:0,behavior:'smooth'});
}
window.addEventListener('hashchange',()=>{const k=(location.hash||'').replace('#','');if(TABS.some(t=>t[0]===k)&&k!==TAB)setTab(k)});
async function load(){
 const y=window.scrollY;
 try{S=await api('/api/admin/state');V=await api('/api/admin/homebrew-visibility').catch(()=>null);render();window.scrollTo(0,y)}
 catch(e){renderTabs();app.innerHTML='<div class="card denied"><div class="big">🔒</div><h2 class="sec">Acesso negado</h2><p class="sub">Entre com a conta admin no site primeiro, depois volte aqui.</p><a class="back" href="/">← Voltar pro site</a></div>'}
}
const CT_LABEL={characters:'Agente',campaigns:'Campanha',creatures:'Criatura',homebrewCreatures:'Criatura',homebrewPowers:'Poder',homebrewRituals:'Ritual',homebrewItems:'Item'};
const ACT_LABEL={'ban':'Banir','unban':'Desbanir','kick':'Derrubar sessão','rename':'Renomear','reset-password':'Resetar senha','delete-user':'Excluir conta','tier':'Mudar patente','registration':'Cadastro','notification':'Notificação','delete-notification':'Apagar notificação','banner':'Publicar aviso','delete-banner':'Apagar aviso','gate-password':'Senha do grupo','delete-content':'Apagar conteúdo','hide-book':'Esconder livro','show-book':'Mostrar livro','hide-homebrew':'Esconder elemento','show-homebrew':'Mostrar elemento','hide-type':'Esconder tipo (massa)','show-type':'Mostrar tipo (massa)','permissions':'Permissões','hide-element-user':'Esconder elemento (player)','show-element-user':'Mostrar elemento (player)','user-role':'Papel na mesa'};
function panel(k,inner){return '<section class="panel'+(TAB===k?' on':'')+'" data-panel="'+k+'">'+inner+'</section>'}
function head(t,sub){return '<h2 class="sec">'+t+'</h2><p class="sub">'+sub+'</p>'}
function render(){
 renderTabs();
 app.innerHTML=
 panel('resumo',head('Resumo','Visão geral da mesa e atalhos pras seções.')
  +'<div class="stats">'
  +'<div class="stat"><b>'+S.users.length+'</b><span>Usuários</span></div>'
  +'<div class="stat"><b>'+S.stats.characters+'</b><span>Agentes</span></div>'
  +'<div class="stat"><b>'+S.stats.campaigns+'</b><span>Campanhas</span></div>'
  +'<div class="stat"><b>'+S.stats.homebrews+'</b><span>Homebrews</span></div></div>'
  +'<div class="card switch-row"><div class="t"><b>Cadastro aberto</b><small>Contas novas podem se cadastrar no site.</small></div>'
  +'<label class="sw"><input type="checkbox" id="reg" '+(S.registrationOpen?'checked':'')+'><i></i></label></div>'
  +'<div class="card"><h3>Atalhos</h3><div class="atalhos">'
  +[['notificacoes','Mandar notificação'],['usuarios','Gerenciar usuários'],['livros','Visibilidade dos livros'],['avisos','Avisos da tela inicial'],['config','Senha do grupo'],['backup','Baixar backup'],['conteudo','Conteúdo'],['registro','Registro de ações']]
    .map(([k,l])=>'<button type="button" class="atalho" onclick="setTab(\\''+k+'\\')">'+l+'<span>›</span></button>').join('')
  +'</div></div>')
 +panel('notificacoes',head('Notificações','Aviso que aparece pra mesa toda dentro do site.')
  +'<div class="card"><h3>Nova notificação</h3>'
  +'<label class="f" for="nt">Título</label><input id="nt" placeholder="Ex.: Sessão sábado às 19h">'
  +'<label class="f" for="nb">Texto</label><textarea id="nb" rows="4" placeholder="Texto da notificação"></textarea>'
  +'<button type="button" class="btn primary" onclick="sendN()">Enviar pra todos</button></div>'
  +'<div class="card"><h3>Enviadas</h3>'
  +(S.notifications.map(n=>'<div class="row"><div class="grow"><b>'+esc(n.title)+'</b>'+(n.body?'<br>'+esc(n.body):'')+'<span class="when">'+new Date(n.createdAt).toLocaleString('pt-BR')+'</span></div><button type="button" class="btn danger sm" onclick="delN(\\''+n.id+'\\')">Apagar</button></div>').join('')||'<p class="empty">Nenhuma notificação enviada ainda.</p>')
  +'</div>')
 +panel('usuarios',head('Usuários','Patente, senha, banimento e permissões de cada conta.')
  +S.users.map(userCard).join(''))
 +(V?visSection():panel('livros',head('Livros','Visibilidade do homebrew dos livros.')+'<p class="empty">Visibilidade indisponível no momento.</p>'))
 +panel('avisos',head('Avisos na tela inicial','Texto que aparece na home do site pra todo mundo.')
  +'<div class="card"><h3>Novo aviso</h3><label class="f" for="banner">Texto do aviso</label><input id="banner" placeholder="Ex.: Manutenção domingo de madrugada">'
  +'<button type="button" class="btn primary" onclick="saveBanner()">Publicar aviso</button></div>'
  +'<div class="card"><h3>Ativos</h3>'
  +(S.banners.map(b=>'<div class="row"><div class="grow"><b>'+esc(b.text)+'</b><span class="when">'+new Date(b.at).toLocaleString('pt-BR')+'</span></div><button type="button" class="btn danger sm" onclick="delBanner(\\''+b.id+'\\')">Apagar</button></div>').join('')||'<p class="empty">Nenhum aviso ativo.</p>')
  +'</div>')
 +panel('config',head('Config','Ajustes gerais do site.')
  +'<div class="card"><h3>Senha do grupo</h3>'
  +'<p class="sub" style="margin-bottom:12px">Quem já entrou continua dentro; a nova vale pros próximos acessos.</p>'
  +'<label class="f" for="gate">Nova senha do grupo</label><input id="gate" type="text" autocomplete="off" placeholder="Mínimo 4 caracteres">'
  +'<button type="button" class="btn primary" onclick="saveGate()">Trocar senha do grupo</button></div>'
  +'<div class="card switch-row"><div class="t"><b>Cadastro aberto</b><small>Contas novas podem se cadastrar no site.</small></div>'
  +'<label class="sw"><input type="checkbox" id="reg2" '+(S.registrationOpen?'checked':'')+'><i></i></label></div>')
 +panel('backup',head('Backup','Cópia completa dos dados do site.')
  +'<div class="card"><h3>Backup completo (JSON)</h3>'
  +'<p class="sub" style="margin-bottom:14px">Baixa contas, fichas, campanhas, homebrews e ajustes do admin num arquivo só. Guarde num lugar seguro.</p>'
  +'<button type="button" class="btn primary" onclick="location.href=\\'/api/admin/backup\\'">⬇ Baixar backup completo (JSON)</button>'
  +'<h3 style="margin-top:18px">Restaurar backup (1 clique)</h3>'
  +'<p class="sub" style="margin-bottom:14px">Escolha o JSON de um backup anterior. Substitui os dados atuais (sessões logadas são mantidas).</p>'
  +'<input type="file" id="restore-file" accept="application/json,.json" style="margin-bottom:12px">'
  +'<button type="button" class="btn danger" onclick="restoreBackup()">↩ Restaurar este backup</button></div>')
 +panel('conteudo',head('Conteúdo','Agentes, campanhas e homebrews salvos no site. Apagar é definitivo.')
  +'<div class="card"><label class="f" for="cq">Buscar</label><input id="cq" placeholder="Buscar agente, campanha ou homebrew" oninput="filterC(this.value)">'
  +'<div id="clist">'
  +(S.content.map(c=>'<div class="row crow" data-s="'+esc((c.name+' '+c.path).toLowerCase())+'"><div class="grow"><span class="tag roxo">'+esc(CT_LABEL[c.path.split('/')[0]]||c.path.split('/')[0])+'</span> <b>'+esc(c.name)+'</b><span class="when">'+esc(c.path)+'</span></div><button type="button" class="btn danger sm" onclick="delC(\\''+esc(c.path)+'\\')">Apagar</button></div>').join('')||'<p class="empty">Nada aqui.</p>')
  +'</div></div>')
 +panel('registro',head('Registro de ações','Últimas ações feitas neste painel.')
  +'<div class="card">'
  +(S.audit.map(a=>'<div class="log"><span class="dot"></span><div class="grow"><b>'+esc(ACT_LABEL[a.action]||a.action)+'</b>'+(a.detail?' <small>'+esc(a.detail)+'</small>':'')+'</div><span class="when">'+new Date(a.at).toLocaleString('pt-BR')+'</span></div>').join('')||'<p class="empty">Nenhuma ação ainda.</p>')
  +'</div>');
 const regChange=async e=>{try{await api('/api/admin/registration',{open:e.target.checked});toast(e.target.checked?'Cadastro aberto ✓':'Cadastro fechado ✓');load()}catch(err){toast('Erro: '+err.message);load()}};
 document.getElementById('reg').onchange=regChange;
 document.getElementById('reg2').onchange=regChange;
 setTab(TAB,false);
}
function userCard(u){
 const name=u.name||u.displayName||u.email||'?';
 const tags=(u.isAdmin?'<span class="tag roxo">Admin</span>':'')
  +(u.role==='mestre'?'<span class="tag amber">★ Mestre</span>':'<span class="tag grey">Jogador</span>')
  +(u.banned?'<span class="tag red">Banido</span>':'')
  +'<span class="tag grey">Patente '+u.tier+'</span>'
  +(u.hasPassword?'<span class="tag green">Com senha</span>':'<span class="tag amber">Sem senha</span>');
 return '<div class="card user">'
  +'<div class="user-head"><div class="avatar'+(u.banned?' banned':'')+'">'+esc(name.trim().charAt(0).toUpperCase()||'?')+'</div>'
  +'<div class="who"><b>'+esc(name)+'</b><small>'+esc(u.email)+'</small><div class="tags">'+tags+'</div></div></div>'
  +'<div class="patente"><label for="tier-'+u.uid+'">Patente</label><select id="tier-'+u.uid+'" onchange="tier(\\''+u.uid+'\\',this.value)">'
  +[0,1,2,3,4,5,6,7].map(t=>'<option value="'+t+'" '+(u.tier===t?'selected':'')+'>Patente '+t+'</option>').join('')+'</select></div>'
  +'<div class="patente"><label for="role-'+u.uid+'">Papel</label><select id="role-'+u.uid+'" '+(u.isAdmin?'disabled title="Admin já é mestre"':'')+' onchange="roleU(\\''+u.uid+'\\',this.value)">'
  +'<option value="jogador" '+(u.role!=='mestre'?'selected':'')+'>Jogador</option>'
  +'<option value="mestre" '+(u.role==='mestre'?'selected':'')+'>★ Mestre'+(u.isAdmin?' (admin)':'')+'</option></select></div>'
  +(u.role==='mestre'&&!u.isAdmin?'<p class="empty" style="margin:.2rem 0 0">Mestre vê conteúdo de mestre (pasta “APENAS PARA O MESTRE”, escondidos globais e Escudo do Mestre). Não é admin.</p>':'')
  +'<div class="acts">'
  +'<button type="button" class="btn" onclick="renameU(\\''+u.uid+'\\')">Renomear</button>'
  +'<button type="button" class="btn" onclick="resetP(\\''+u.uid+'\\')">Resetar senha</button>'
  +'<button type="button" class="btn warn" onclick="kickU(\\''+u.uid+'\\')">Derrubar sessão</button>'
  +'<button type="button" class="btn '+(u.banned?'':'warn')+'" onclick="banU(\\''+u.uid+'\\')">'+(u.banned?'Desbanir':'Banir')+'</button>'
  +'<button type="button" class="btn danger" onclick="delU(\\''+u.uid+'\\',\\''+esc(u.email)+'\\')">Excluir conta</button>'
  +'<button type="button" class="btn" onclick="togglePerm(\\''+u.uid+'\\',this)">Permissões ▾</button>'
  +'</div>'
  +'<div class="perm" id="perm-'+u.uid+'">'+permHtml(u)+'</div></div>';
}
async function sendN(){const title=document.getElementById('nt').value.trim(),body=document.getElementById('nb').value.trim();if(!title)return alert('Põe um título');await api('/api/admin/notifications',{title,body});toast('Notificação enviada ✓');load()}
async function delN(id){if(confirm('Apagar essa notificação?')){await api('/api/admin/notifications/delete',{id});toast('Notificação apagada');load()}}
async function tier(uid,t){await api('/api/admin/users/tier',{uid,tier:Number(t)});toast('Patente atualizada ✓');load()}
async function roleU(uid,r){await api('/api/admin/users/role',{uid,role:r});toast(r==='mestre'?'Agora é mestre ★':'Agora é jogador ✓');load()}
async function delU(uid,email){if(confirm('Excluir a conta '+email+'?')){await api('/api/admin/users/delete',{uid});toast('Conta excluída');load()}}
async function resetP(uid){if(confirm('Resetar a senha dessa conta? A pessoa define uma nova na próxima entrada.')){await api('/api/admin/users/reset-password',{uid});toast('Senha resetada ✓');load()}}
async function banU(uid){const r=await api('/api/admin/users/ban',{uid});toast(r&&r.banned?'Conta banida':'Conta desbanida ✓');load()}
async function kickU(uid){await api('/api/admin/users/kick',{uid});toast('Sessões derrubadas ✓')}
async function renameU(uid){const name=prompt('Novo nome:');if(name){await api('/api/admin/users/rename',{uid,name});toast('Nome atualizado ✓');load()}}
async function delC(path){if(confirm('Apagar '+path+'?')){await api('/api/admin/content/delete',{path});toast('Conteúdo apagado');load()}}
async function saveBanner(){const text=document.getElementById('banner').value.trim();if(!text)return alert('Escreva o aviso');await api('/api/admin/banner',{text});toast('Aviso publicado ✓');load()}
async function delBanner(id){if(confirm('Apagar esse aviso?')){await api('/api/admin/banner/delete',{id});toast('Aviso apagado');load()}}
async function restoreBackup(){var f=document.getElementById('restore-file').files[0];if(!f){alert('Escolha o arquivo de backup primeiro.');return;}if(!confirm('Restaurar este backup? Os dados atuais serão substituídos.'))return;try{var payload=JSON.parse(await f.text());var r=await fetch('/api/admin/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});var d=await r.json();if(!r.ok)throw new Error(d.error||r.status);alert('Backup restaurado: '+d.docs+' documentos. Recarregando…');location.reload();}catch(e){alert('Não consegui restaurar: '+e.message);}}
async function saveGate(){const password=document.getElementById('gate').value;if(password.length<4)return alert('Mínimo 4 caracteres');await api('/api/admin/gate-password',{password});document.getElementById('gate').value='';toast('Senha do grupo trocada ✓')}
function filterC(q){document.querySelectorAll('.crow').forEach(r=>r.style.display=r.dataset.s.includes(q.toLowerCase())?'':'none')}
/* Visibilidade do homebrew dos livros: switch ligado = jogador comum vê.
 * Desligar esconde (livro inteiro ou elemento); religar mostra de novo.
 * Admin sempre vê tudo; homebrew pessoal não entra nesta lista. */
function visSection(){
 if(!V) return '';
 var books=V.books.filter(function(b){return b.key!=='outros'||b.count>0||b.hidden}).map(function(b){
  return '<div class="elrow'+(b.hidden?' off':'')+'"><div class="grow"><b>'+esc(b.label)+'</b> '
   +(b.hidden?'<span class="tag red">Escondido</span>':'')
   +'<small>'+esc(b.prefix)+' · '+b.count+' elementos'+(b.hiddenCount?' · '+b.hiddenCount+' escondidos individualmente':'')+'</small></div>'
   +'<label class="sw"><input type="checkbox" '+(b.hidden?'':'checked')+' onchange="toggleBook(\\''+b.key+'\\',this.checked)" aria-label="Mostrar '+esc(b.label)+' pros jogadores"><i></i></label></div>';
 }).join('');
 return '<section class="panel'+(TAB==='livros'?' on':'')+'" data-panel="livros" id="vis-section">'
  +head('Livros — visibilidade','Desligue pra esconder dos jogadores (admin e quem é mestre continuam vendo). Vale na hora e é reversível.')
  +bulkHtml('global','',V.hiddenTypes||[],true)
  +'<div class="card"><h3>Por livro</h3><div class="books">'+books+'</div></div>'
  +'<div class="card"><h3>Por elemento</h3>'
  +'<label class="f" for="visq">Buscar elemento</label><input id="visq" placeholder="Nome, id ou coleção" oninput="filterVis(this.value)">'
  +'<div id="vislist">'+visList('')+'</div></div></section>';
}
function visList(q){
 q=String(q||'').toLowerCase();
 var all=V.elements.filter(function(e){return !q||(e.name+' '+e.id+' '+e.collection+' '+e.source).toLowerCase().includes(q)});
 var shown=all.slice(0,100);
 var rows=shown.map(function(e){
  var reasons=[];
  if(e.bookHidden)reasons.push('livro');
  if(e.typeHidden)reasons.push('tipo');
  var off=e.hidden||reasons.length;
  return '<div class="elrow'+(off?' off':'')+'"><div class="grow"><b>'+esc(e.name)+'</b> '
   +(off?'<span class="tag red">Escondido'+(!e.hidden&&reasons.length?' ('+reasons.join('+')+')':'')+'</span>':'')
   +'<small>'+esc(EL_LABEL[e.collection]||e.collection)+' · '+esc(e.id)+(e.source?' · '+esc(e.source):'')+'</small></div>'
   +'<label class="sw sm"><input type="checkbox" '+(e.hidden?'':'checked')+' data-path="'+esc(e.path)+'" onchange="toggleEl(this.dataset.path,this.checked)" aria-label="Mostrar '+esc(e.name)+' pros jogadores"><i></i></label></div>';
 }).join('');
 return rows+(all.length>shown.length?'<p><small>Mostrando '+shown.length+' de '+all.length+' — refine a busca.</small></p>':'')+(all.length?'':'<p class="empty">Nenhum elemento encontrado.</p>');
}
function filterVis(q){document.getElementById('vislist').innerHTML=visList(q)}
function renderVisSection(msg){
 var q=(document.getElementById('visq')||{}).value||'';
 var sec=document.getElementById('vis-section');
 if(!sec)return;
 sec.outerHTML=visSection();
 var inp=document.getElementById('visq');
 if(inp){inp.value=q;filterVis(q)}
 if(msg){var m=document.getElementById('vis-bulk-msg');if(m)m.textContent=msg}
}
async function refreshVis(){
 V=await api('/api/admin/homebrew-visibility');
 renderVisSection();
}
async function toggleBook(key,visible){await api('/api/admin/homebrew-visibility',{kind:'book',key:key,hidden:!visible});toast(visible?'Livro visível pros jogadores ✓':'Livro escondido dos jogadores');refreshVis()}
async function toggleEl(path,visible){await api('/api/admin/homebrew-visibility',{kind:'element',path:path,hidden:!visible});toast(visible?'Elemento visível ✓':'Elemento escondido');refreshVis()}
/* Em massa por tipo (global ou só um player): esconde/mostra o tipo inteiro.
 * Marcações individuais (elemento/livro) não são apagadas. */
var TYPE_LABEL={'homebrewCreatures':'Criaturas','homebrewPowers':'Poderes','homebrewRituals':'Rituais','homebrewItems':'Itens'};
function visTypes(){
 if(V&&Array.isArray(V.types)&&V.types.length)return V.types;
 var hidden=(V&&V.hiddenTypes)||[],els=(V&&V.elements)||[];
 return Object.keys(TYPE_LABEL).map(function(key){
  return {key:key,label:TYPE_LABEL[key],count:els.filter(function(e){return e.collection===key}).length,hidden:hidden.indexOf(key)>=0};
 });
}
function typeCount(type){
 var types=visTypes();
 if(type==='all')return types.reduce(function(s,t){return s+(Number(t.count)||0)},0);
 var t=types.filter(function(x){return x.key===type})[0];
 return t?Number(t.count)||0:0;
}
function bulkHtml(scope,uid,hiddenTypes,useTypeFlag){
 var types=visTypes();
 hiddenTypes=hiddenTypes||[];
 function isHidden(t){return hiddenTypes.indexOf(t.key)>=0||(useTypeFlag&&!!t.hidden)}
 var hiddenCount=types.filter(isHidden).length;
 var total=typeCount('all');
 function btn(type,hidden,label,disabled){
  var call=scope==='global'
   ?'bulkGlobal(\\''+type+'\\','+hidden+')'
   :'bulkPlayer(\\''+uid+'\\',\\''+type+'\\','+hidden+')';
  return '<button type="button" class="'+(hidden?'hide':'show')+'" '+(disabled?'disabled ':'')+'onclick="'+call+'">'+label+'</button>';
 }
 function row(type,label,count,hiddenState){
  return '<div class="bulk-row"><div class="grow"><b>'+esc(label)+'</b> '
   +(hiddenState?'<span class="tag red">Escondido '+(scope==='global'?'dos jogadores':'dele')+'</span>':'')
   +'<small>'+count+' elementos</small></div><span class="seg">'
   +btn(type,true,'Esconder',hiddenState||!count)
   +btn(type,false,'Mostrar',!hiddenState||!count)
   +'</span></div>';
 }
 var allRow='<div class="bulk-row"><div class="grow"><b>Todos os tipos</b> '
  +(hiddenCount?'<span class="tag amber">'+hiddenCount+' de '+types.length+' tipos escondidos</span>':'')
  +'<small>'+total+' elementos</small></div><span class="seg">'
  +btn('all',true,'Esconder tudo',!total||hiddenCount>=types.length)
  +btn('all',false,'Mostrar tudo',!total||!hiddenCount)
  +'</span></div>';
 var title=scope==='global'?'Em massa — todos os jogadores':'Em massa — só pra este player';
 var msgId=scope==='global'?'vis-bulk-msg':'perm-bulk-msg-'+uid;
 var inner='<h4>'+title+'</h4>'
  +'<p><small>'+(scope==='global'?'Esconde/mostra um tipo inteiro pra todos os jogadores de uma vez.':'Esconde/mostra um tipo inteiro só pra este player.')+' Exceções individuais são preservadas.</small></p>'
  +allRow
  +types.map(function(t){return row(t.key,t.label||TYPE_LABEL[t.key]||t.key,Number(t.count)||0,isHidden(t))}).join('')
  +'<p class="saved" id="'+msgId+'"></p>';
 return scope==='global'?'<div class="card"><h3>'+title+'</h3>'+inner.slice(inner.indexOf('<p>'))+'</div>':'<div class="bulk">'+inner+'</div>';
}
function confirmBulk(type,hidden,count,who){
 var types=visTypes();
 var t=types.filter(function(x){return x.key===type})[0];
 var scopeLabel=type==='all'
  ?'todos os tipos ('+types.map(function(x){return x.label||TYPE_LABEL[x.key]||x.key}).join(', ')+')'
  :'só '+(t?(t.label||TYPE_LABEL[t.key]||t.key):type);
 return confirm((hidden?'Esconder':'Mostrar')+' em massa?\\n\\n'
  +'Escopo: '+scopeLabel+' — '+count+' elementos.\\n'
  +'Quem afeta: '+who+'\\n'
  +'Exceções individuais preservadas: marcações por elemento e por livro não são apagadas'
  +(hidden?'; elas voltam a valer como estavam quando o tipo for mostrado de novo.':'; elementos/livros escondidos individualmente continuam escondidos.'));
}
async function bulkGlobal(type,hidden){
 var count=typeCount(type);
 if(!confirmBulk(type,hidden,count,'todos os jogadores comuns (você, admin, continua vendo tudo).'))return;
 var msg=document.getElementById('vis-bulk-msg');
 try{
  var r=await api('/api/admin/homebrew-visibility',{kind:type==='all'?'all':'type',type:type,hidden:hidden});
  if(r&&Array.isArray(r.elements)&&Array.isArray(r.books))V=r;
  if(!Array.isArray(V.hiddenTypes))V.hiddenTypes=[];
  if(type==='all')V.hiddenTypes=hidden?visTypes().map(function(t){return t.key}):[];
  else if(hidden&&V.hiddenTypes.indexOf(type)<0)V.hiddenTypes.push(type);
  else if(!hidden)V.hiddenTypes=V.hiddenTypes.filter(function(k){return k!==type});
  if(Array.isArray(V.types))V.types.forEach(function(t){if(type==='all'||t.key===type)t.hidden=hidden});
  if(r&&Array.isArray(r.types))V.types=r.types;
  if(r&&Array.isArray(r.hiddenTypes))V.hiddenTypes=r.hiddenTypes;
  if(Array.isArray(V.elements))V.elements.forEach(function(e){if(type==='all'||e.collection===type)e.typeHidden=hidden});
  renderVisSection('Salvo ✓ '+count+' elementos');
  toast('Salvo ✓ '+count+' elementos');
 }catch(e){if(msg)msg.textContent='Erro ao salvar: '+e.message}
}
async function bulkPlayer(uid,type,hidden){
 var u=S.users.filter(function(x){return x.uid===uid})[0];if(!u)return;
 var count=typeCount(type);
 var who='só '+(u.name||u.displayName||u.email||'este player')+' — os outros jogadores não são afetados.';
 if(!confirmBulk(type,hidden,count,who))return;
 var box=document.getElementById('perm-'+uid);
 var msg=document.getElementById('perm-bulk-msg-'+uid);
 var wasOpen=!!box&&box.classList.contains('open');
 var q=box?(box.querySelector('input[data-perm-el-q]')||{}).value||'':'';
 var typeFilter=(document.getElementById('perm-el-type-'+uid)||{}).value||'';
 try{
  var r=await api('/api/admin/users/type-visibility',{uid:uid,type:type,hidden:hidden});
  if(r&&r.permissions)u.permissions=r.permissions;
  else{
   if(!u.permissions)u.permissions={};
   var ht=u.permissions.hiddenTypes||[];
   if(type==='all')ht=hidden?visTypes().map(function(t){return t.key}):[];
   else if(hidden&&ht.indexOf(type)<0)ht=ht.concat([type]);
   else if(!hidden)ht=ht.filter(function(k){return k!==type});
   u.permissions.hiddenTypes=ht;
  }
  if(r&&r.counts&&typeof r.counts.affected==='number')count=r.counts.affected;
  if(r&&Array.isArray(r.counts)&&V&&Array.isArray(V.types)){
   r.counts.forEach(function(c){
    var t=V.types.filter(function(x){return x.key===c.key})[0];
    if(t&&typeof c.count==='number')t.count=c.count;
   });
  }
  if(box){
   box.innerHTML=permHtml(u);
   box.classList.toggle('open',wasOpen);
   var inp=box.querySelector('input[data-perm-el-q]');if(inp)inp.value=q;
   var sel=document.getElementById('perm-el-type-'+uid);if(sel)sel.value=typeFilter;
   filterPermEl(uid);
   var m=document.getElementById('perm-bulk-msg-'+uid);
   if(m)m.textContent='Salvo ✓ '+count+' elementos';
  }
  toast('Salvo ✓ '+count+' elementos');
 }catch(e){if(msg)msg.textContent='Erro ao salvar: '+e.message}
}
/* Permissões por player: chip marcado = acesso liberado.
 * Padrão tudo liberado; desmarcar nega só pra este player.
 * Esconder global (aba Livros) continua valendo por cima. */
var SEC_LABEL={'fichas':'Fichas','extras':'Extras','playtest':'Playtest','hqs':'HQs','guia-errata':'Guia & Errata'};
function permHtml(u){
 if(u.isAdmin) return '<p><small>Conta admin — sempre tem acesso a tudo.</small></p>';
 var p=u.permissions||{deniedBooks:[],deniedSections:[],pdfs:true,galerias:true,criarHomebrew:true};
 var cat=S.permissionCatalog||{books:[],sections:Object.keys(SEC_LABEL)};
 function chk(kind,key,label,checked){
  return '<label class="chip"><input type="checkbox" data-perm="'+kind+'" data-key="'+esc(key)+'" '+(checked?'checked':'')+' onchange="savePerm(\\''+u.uid+'\\')">'+esc(label)+'</label>';
 }
 return '<h4>Livros (homebrew + PDF + extras do livro)</h4><div class="chips">'
  +cat.books.map(function(b){return chk('book',b.key,b.label,p.deniedBooks.indexOf(b.key)<0)}).join('')
  +'</div><h4>Seções</h4><div class="chips">'
  +cat.sections.map(function(s){return chk('section',s,SEC_LABEL[s]||s,p.deniedSections.indexOf(s)<0)}).join('')
  +'</div><h4>Acesso</h4><div class="chips">'
  +chk('flag','pdfs','Abrir/baixar PDFs',p.pdfs)
  +chk('flag','galerias','Galerias dos extras',p.galerias)
  +chk('flag','criarHomebrew','Criar homebrew próprio',p.criarHomebrew)
  +'</div><p class="saved" id="perm-msg-'+u.uid+'">Vale na hora, só pra este player.</p>'
  +'<h4>Elementos dos livros (só pra este player)</h4>'
  +'<p><small>Desligue pra esconder um monstro, poder, ritual ou item só dele. Global e livro negado continuam valendo por cima.</small></p>'
  +bulkHtml('player',u.uid,p.hiddenTypes||[],false)
  +'<div class="searchrow"><input data-perm-el-q placeholder="Buscar elemento (nome, id, livro)" oninput="filterPermEl(\\''+u.uid+'\\')">'
  +'<select id="perm-el-type-'+u.uid+'" onchange="filterPermEl(\\''+u.uid+'\\')"><option value="">Todos os tipos</option><option value="homebrewCreatures">Criaturas</option><option value="homebrewPowers">Poderes</option><option value="homebrewRituals">Rituais</option><option value="homebrewItems">Itens</option></select></div>'
  +'<div id="perm-el-list-'+u.uid+'"></div>';
}
function togglePerm(uid,btn){
 var el=document.getElementById('perm-'+uid);if(!el)return;
 var open=!el.classList.contains('open');
 el.classList.toggle('open',open);
 if(btn)btn.textContent=open?'Permissões ▴':'Permissões ▾';
 if(open)filterPermEl(uid);
}
var EL_LABEL={'homebrewCreatures':'Criatura','homebrewPowers':'Poder','homebrewRituals':'Ritual','homebrewItems':'Item'};
function permElList(uid,q,type){
 if(!V||!V.elements) return '<p><small>Elementos indisponíveis.</small></p>';
 var u=S.users.filter(function(x){return x.uid===uid})[0];
 var p=(u&&u.permissions)||{deniedBooks:[],hiddenElements:[]};
 var hidden=p.hiddenElements||[],denied=p.deniedBooks||[],hiddenTypes=p.hiddenTypes||[];
 q=String(q||'').toLowerCase();
 var all=V.elements.filter(function(e){return (!type||e.collection===type)&&(!q||(e.name+' '+e.id+' '+(e.source||'')).toLowerCase().includes(q))});
 var shown=all.slice(0,100);
 var rows=shown.map(function(e){
  var mine=hidden.indexOf(e.path)>=0;
  var badge=mine?'<span class="tag red">Escondido dele</span>'
   :(hiddenTypes.indexOf(e.collection)>=0?'<span class="tag red">Escondido dele (tipo)</span>'
   :((e.hidden||e.bookHidden||e.typeHidden)?'<span class="tag amber">Escondido global'+(e.typeHidden&&!e.hidden&&!e.bookHidden?' (tipo)':'')+'</span>'
   :(denied.indexOf(e.book)>=0?'<span class="tag amber">Livro negado</span>':'')));
  var off=mine||hiddenTypes.indexOf(e.collection)>=0||e.hidden||e.bookHidden||e.typeHidden||denied.indexOf(e.book)>=0;
  return '<div class="elrow'+(off?' off':'')+'"><div class="grow"><b>'+esc(e.name)+'</b> '+badge
   +'<small>'+esc(EL_LABEL[e.collection]||e.collection)+(e.source?' · '+esc(e.source):'')+'</small></div>'
   +'<label class="sw sm"><input type="checkbox" '+(mine?'':'checked')+' data-path="'+esc(e.path)+'" onchange="togglePermEl(\\''+uid+'\\',this.dataset.path,this.checked)" aria-label="Mostrar '+esc(e.name)+' pra este player"><i></i></label></div>';
 }).join('');
 return '<p><small>'+hidden.length+' escondido(s) só dele'+(hiddenTypes.length?' · '+hiddenTypes.length+' tipo(s) escondido(s) só dele':'')+' · mostrando '+shown.length+' de '+all.length+(all.length>shown.length?' — refine a busca':'')+'</small></p>'
  +rows+(all.length?'':'<p class="empty">Nenhum elemento encontrado.</p>');
}
function filterPermEl(uid){
 var box=document.getElementById('perm-'+uid),list=document.getElementById('perm-el-list-'+uid);
 if(!box||!list)return;
 var q=(box.querySelector('input[data-perm-el-q]')||{}).value||'';
 var type=(document.getElementById('perm-el-type-'+uid)||{}).value||'';
 list.innerHTML=permElList(uid,q,type);
}
async function togglePermEl(uid,path,visible){
 var msg=document.getElementById('perm-msg-'+uid);
 try{
  var r=await api('/api/admin/users/element-visibility',{uid:uid,path:path,hidden:!visible});
  var u=S.users.filter(function(x){return x.uid===uid})[0];if(u)u.permissions=r.permissions;
  if(msg)msg.textContent='Salvo ✓ '+new Date().toLocaleTimeString('pt-BR');
 }catch(e){if(msg)msg.textContent='Erro ao salvar: '+e.message}
 filterPermEl(uid);
}
async function savePerm(uid){
 var box=document.getElementById('perm-'+uid);if(!box)return;
 var deniedBooks=[],deniedSections=[],flags={pdfs:true,galerias:true,criarHomebrew:true};
 box.querySelectorAll('input[data-perm]').forEach(function(i){
  if(i.dataset.perm==='book'&&!i.checked)deniedBooks.push(i.dataset.key);
  if(i.dataset.perm==='section'&&!i.checked)deniedSections.push(i.dataset.key);
  if(i.dataset.perm==='flag')flags[i.dataset.key]=i.checked;
 });
 var msg=document.getElementById('perm-msg-'+uid);
 try{
  var r=await api('/api/admin/users/permissions',Object.assign({uid:uid,deniedBooks:deniedBooks,deniedSections:deniedSections},flags));
  var u=S.users.filter(function(x){return x.uid===uid})[0];if(u)u.permissions=r.permissions;
  if(msg)msg.textContent='Salvo ✓ '+new Date().toLocaleTimeString('pt-BR');
 }catch(e){if(msg)msg.textContent='Erro ao salvar: '+e.message}
 filterPermEl(uid);
}
renderTabs();
load();
</script></body></html>`);
}
