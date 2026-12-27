/* Admin C.R.I.S. — página única (visual dossiê Ordo Realitas v103, mobile primeiro).
 * Organização: header fixo + abas em chips (uma seção por vez, hash na URL).
 * Escopo só visual/organização: mesmas APIs e funções de sempre. */
export function renderAdminPage(req,res){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>C.R.I.S. — Admin</title>
<meta name="theme-color" content="#0d0b09">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='10' fill='%2315120f' stroke='%23b08a4f' stroke-width='4'/%3E%3Ctext x='50' y='68' font-size='52' font-family='Georgia,serif' font-weight='700' fill='%23ece5d8' text-anchor='middle'%3EC%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="/fonts/google.css">
<style>
:root{color-scheme:dark;--d-bg:#0d0b09;--d-sup:#15120f;--d-sup2:#1b1813;--d-inset:#0a0908;
--d-linha:#2e2a23;--d-linha2:#453d31;--d-linha-forte:#6b5f4c;--d-txt:#ece5d8;--d-mut:#a99d88;--d-faint:#9c8f7a;
--d-acento:#b08a4f;--d-perigo:#a63d34;--d-perigo-bg:rgba(166,61,52,.14);--d-perigo-txt:#cf7a6e;
--d-ok:#6d7f57;--d-ok-txt:#8a9c6e;--d-invertido:#171310;
--d-sangue:#b3232f;--d-morte:#9aa0a8;--d-energia:#7a5aa6;--d-conhecimento:#c9a227;--d-medo:#4f8f86;
--d-raio:3px;--d-raio-card:4px;--d-tap:46px;
--d-serif:Georgia,'Times New Roman',serif;--d-rotulo:'Barlow',Roboto,system-ui,sans-serif;
--d-sans:'Inter',Roboto,system-ui,-apple-system,'Segoe UI',sans-serif}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{scroll-behavior:smooth}
body{margin:0;background:var(--d-bg);color:var(--d-txt);font-family:var(--d-sans);font-size:16px;line-height:1.45;
min-height:100vh;min-height:100dvh}
a{color:var(--d-conhecimento)}
button{font:inherit;cursor:pointer}
:focus-visible{outline:2px solid var(--d-conhecimento);outline-offset:2px;border-radius:var(--d-raio)}
label.f,.tab,.btn,.tag,.chip,.seg button,.stat span,.perm h4,.patente label{font-family:var(--d-rotulo)}
/* ---------- header + abas (fixos) ---------- */
.top{position:sticky;top:0;z-index:30;background:var(--d-bg);border-bottom:1px solid var(--d-linha)}
.filete-elementos{height:3px;background:linear-gradient(90deg,var(--d-sangue) 0 20%,var(--d-morte) 20% 40%,var(--d-energia) 40% 60%,var(--d-conhecimento) 60% 80%,var(--d-medo) 80% 100%)}
.carimbo{margin-left:auto;font-family:var(--d-rotulo);font-size:10.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--d-mut);border:1px solid var(--d-linha2);outline:1px solid var(--d-linha);outline-offset:2px;border-radius:var(--d-raio);padding:5px 9px;white-space:nowrap}
@media(max-width:560px){.carimbo{display:none}}
.top-in{max-width:980px;margin:auto;padding:12px 16px 0;display:flex;align-items:center;gap:12px}
.logo{font-size:26px;font-weight:700;letter-spacing:.14em;line-height:1;font-family:var(--d-serif);color:var(--d-txt);white-space:nowrap}
.logo small{display:block;font-size:10px;letter-spacing:.34em;color:var(--d-faint);-webkit-text-fill-color:var(--d-faint);margin-top:3px;font-weight:700}
.back{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:8px 14px;border:1px solid var(--d-linha2);border-radius:3px;color:var(--d-txt);text-decoration:none;font-weight:600;font-size:14px;background:transparent}
.back:active{transform:scale(.97)}
.tabs{max-width:980px;margin:auto;display:flex;gap:8px;overflow-x:auto;padding:12px 16px 12px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.tabs::-webkit-scrollbar{display:none}
.tab{flex:0 0 auto;min-height:44px;padding:9px 16px;border-radius:3px;border:1px solid var(--d-linha);background:transparent;color:var(--d-mut);font-weight:700;font-size:14.5px;transition:all .18s}
.tab:active{transform:scale(.96)}
.tab.on{background:var(--d-txt);border-color:var(--d-txt);color:#171310;box-shadow:none}
.tab .n{display:inline-block;min-width:20px;padding:0 5px;margin-left:6px;border-radius:2px;background:transparent;border:1px solid currentColor;font-size:12px;line-height:19px;text-align:center;vertical-align:1px}
.tab:not(.on) .n{color:var(--d-mut)}
main{max-width:980px;margin:auto;padding:18px 16px 64px}
.panel{display:none;animation:fade .22s ease}
.panel.on{display:block}
@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.panel{animation:none}html{scroll-behavior:auto}}
h2.sec{font-family:var(--d-serif);font-size:22px;margin:2px 0 4px;letter-spacing:.02em}
p.sub{color:var(--d-mut);margin:0 0 16px;font-size:14.5px}
.card{background:var(--d-sup);border:1px solid var(--d-linha);border-radius:var(--d-raio-card);padding:16px;margin:0 0 14px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.card h3{margin:0 0 10px;font-size:17px;font-family:var(--d-serif);letter-spacing:.01em}
small{color:var(--d-mut)}
.empty{color:var(--d-faint);text-align:center;padding:22px 10px;border:1px dashed var(--d-linha2);border-radius:var(--d-raio-card);margin:0 0 14px}
/* ---------- resumo ---------- */
.stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px}
.stat{background:var(--d-sup);border:1px solid var(--d-linha2);border-radius:var(--d-raio-card);padding:16px}
.stat b{display:block;font-size:32px;line-height:1.05;font-weight:900}
.stat span{color:var(--d-mut);font-size:13.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.switch-row{display:flex;align-items:center;gap:14px;justify-content:space-between}
.switch-row .t b{display:block;font-size:16px}
.switch-row .t small{display:block;margin-top:2px}
.atalhos{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.atalho{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:54px;padding:12px 14px;border-radius:var(--d-raio-card);border:1px solid var(--d-linha);background:var(--d-inset);color:var(--d-txt);font-weight:700;text-align:left}
.atalho span{color:var(--d-conhecimento);font-size:18px}
.atalho:active{transform:scale(.98)}
/* ---------- formulários e botões ---------- */
label.f{display:block;font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--d-mut);margin:0 0 6px}
input[type=text],input:not([type]),input[type=password],textarea,select{width:100%;min-height:var(--d-tap);padding:11px 14px;border-radius:var(--d-raio);border:1px solid var(--d-linha-forte);background:var(--d-inset);color:var(--d-txt);font:inherit;font-size:16px;margin:0 0 12px}
textarea{resize:vertical;min-height:96px}
input::placeholder,textarea::placeholder{color:var(--d-faint);opacity:1}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--d-acento);box-shadow:0 0 0 3px rgba(176,138,79,.32)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:var(--d-tap);padding:11px 18px;border-radius:var(--d-raio);border:1px solid var(--d-linha2);background:var(--d-sup2);color:var(--d-txt);font-weight:700;font-size:15px;transition:transform .12s,filter .15s}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--d-txt);border-color:transparent;color:var(--d-invertido);box-shadow:0 8px 24px rgba(0,0,0,.45);width:100%}
.btn.primary:hover{background:#d9cfba}
.btn.danger{background:var(--d-perigo-bg);border-color:rgba(166,61,52,.55);color:var(--d-perigo-txt)}
.btn.warn{border-color:rgba(176,138,79,.5);color:var(--d-acento)}
.btn.sm{min-height:44px;padding:8px 14px;font-size:14px;border-radius:var(--d-raio)}
.btn:disabled{opacity:.38;cursor:default;transform:none;box-shadow:none}
.row{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:14px 0;border-top:1px solid var(--d-linha)}
.row:first-of-type{border-top:0}
.row .grow{flex:1;min-width:0;overflow-wrap:anywhere}
.row .when{color:var(--d-faint);font-size:13px;display:block;margin-top:3px}
.tag{display:inline-block;padding:2px 9px;border-radius:var(--d-raio);font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;vertical-align:2px}
.tag.acento{background:rgba(176,138,79,.16);color:var(--d-conhecimento)}
.tag.red{background:var(--d-perigo-bg);color:var(--d-perigo-txt)}
.tag.amber{background:rgba(176,138,79,.14);color:var(--d-acento)}
.tag.grey{background:rgba(169,157,136,.14);color:var(--d-mut)}
.tag.green{background:rgba(109,127,87,.18);color:var(--d-ok-txt)}
/* ---------- switch (checkbox bonito) ---------- */
.sw{position:relative;flex:0 0 auto;width:56px;height:44px;display:inline-block}
.sw input{position:absolute;inset:0;opacity:0;margin:0;width:100%;height:100%;cursor:pointer;z-index:2}
.sw i{position:absolute;left:0;right:0;top:6px;bottom:6px;border-radius:var(--d-raio);background:var(--d-inset);border:1px solid var(--d-linha2);transition:all .2s}
.sw i:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:2px;background:var(--d-mut);transition:all .2s}
.sw input:checked+i{background:var(--d-txt);border-color:transparent;box-shadow:0 4px 16px rgba(0,0,0,.45)}
.sw input:checked+i:after{left:27px;background:var(--d-invertido)}
.sw input:focus-visible+i{outline:2px solid var(--d-conhecimento);outline-offset:2px}
.sw.sm{width:48px;height:44px}.sw.sm i{top:8px;bottom:8px}.sw.sm i:after{width:20px;height:20px}.sw.sm input:checked+i:after{left:23px}
/* ---------- usuários ---------- */
.user{padding:16px}
.user-head{display:flex;gap:13px;align-items:center;margin-bottom:13px}
.avatar{flex:0 0 auto;width:50px;height:50px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:900;color:var(--d-invertido);background:var(--d-txt);box-shadow:0 6px 18px rgba(0,0,0,.45)}
.avatar.banned{background:linear-gradient(135deg,#3a1a17,#241210);color:var(--d-perigo-txt);box-shadow:none}
.user-head .who{flex:1;min-width:0}
.user-head .who b{font-size:17px;overflow-wrap:anywhere}
.user-head .who small{display:block;overflow-wrap:anywhere}
.user-head .tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.patente{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.patente label{font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--d-mut);white-space:nowrap}
.patente select{margin:0;flex:1}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.acts .btn{width:100%}
.acts .wide{grid-column:1/-1}
/* ---------- permissões ---------- */
.perm{display:none;margin-top:14px;border-top:1px solid var(--d-linha);padding-top:6px}
.perm.open{display:block}
.perm h4{margin:16px 0 8px;font-size:13px;letter-spacing:.07em;text-transform:uppercase;color:var(--d-conhecimento)}
.perm h4:first-child{margin-top:8px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{position:relative;display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:8px 14px 8px 11px;border-radius:var(--d-raio);border:1px solid var(--d-linha2);background:var(--d-inset);color:var(--d-mut);font-weight:600;font-size:14.5px;cursor:pointer;transition:all .15s}
.chip input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.chip:before{content:"";width:19px;height:19px;border-radius:var(--d-raio);border:2px solid var(--d-faint);flex:0 0 auto;transition:all .15s}
.chip:has(input:checked){background:rgba(176,138,79,.16);border-color:var(--d-acento);color:var(--d-txt)}
.chip:has(input:checked):before{background:var(--d-acento) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2 6.5 4.8 9 10 3' fill='none' stroke='%23171310' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E") center/13px no-repeat;border-color:var(--d-acento)}
.chip:has(input:focus-visible){outline:2px solid var(--d-conhecimento);outline-offset:2px}
.saved{color:var(--d-ok-txt);font-weight:600;font-size:14px;min-height:20px;margin:10px 0 0}
/* ---------- listas de elementos / livros ---------- */
.elrow{display:flex;align-items:center;gap:12px;padding:11px 2px;border-top:1px solid var(--d-linha)}
.elrow:first-of-type{border-top:0}
.elrow .grow{flex:1;min-width:0}
.elrow b{overflow-wrap:anywhere}
.elrow small{display:block;overflow-wrap:anywhere}
.elrow.off b{color:var(--d-faint);text-decoration:line-through;text-decoration-color:rgba(166,61,52,.65)}
.searchrow{display:flex;gap:9px}
.searchrow input{flex:2}.searchrow select{flex:1;min-width:0}
.bulk{background:var(--d-inset);border:1px solid var(--d-linha);border-radius:var(--d-raio-card);padding:14px;margin:0 0 14px}
.bulk h4{margin:0 0 4px;font-size:15.5px}
.bulk p{margin:0 0 6px}
.bulk-row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:11px 0;border-top:1px solid var(--d-linha);flex-wrap:wrap}
.bulk-row .grow{flex:1 1 150px;min-width:0}
.bulk-row small{display:block}
.seg{display:flex;flex:1 1 190px;max-width:320px;border:1px solid var(--d-linha2);border-radius:var(--d-raio);overflow:hidden}
.seg button{flex:1;min-height:44px;border:0;background:var(--d-sup2);color:var(--d-txt);font-weight:700;font-size:14.5px;padding:9px 6px}
.seg button+button{border-left:1px solid var(--d-linha2)}
.seg button.hide:not(:disabled){color:var(--d-perigo-txt)}
.seg button.show:not(:disabled){color:var(--d-ok-txt)}
.seg button:disabled{opacity:.35;cursor:default}
.books{display:grid;gap:0}
/* ---------- registro ---------- */
.log{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--d-linha);align-items:flex-start}
.log:first-of-type{border-top:0}
.log .dot{flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:var(--d-acento);margin-top:7px}
.log .grow{flex:1;min-width:0;overflow-wrap:anywhere}
.log .when{color:var(--d-faint);font-size:13px;white-space:nowrap}
/* ---------- toast / estados ---------- */
#toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translate(-50%,80px);background:var(--d-sup2);border:1px solid var(--d-linha2);color:var(--d-txt);font-weight:700;padding:13px 20px;border-radius:3px;box-shadow:0 14px 40px rgba(0,0,0,.6);opacity:0;transition:all .3s;z-index:60;max-width:92vw;text-align:center;pointer-events:none}
#toast.show{transform:translate(-50%,0);opacity:1}
.loading{text-align:center;color:var(--d-mut);padding:70px 0;font-size:17px}
.spin{width:42px;height:42px;margin:0 auto 16px;border-radius:50%;border:4px solid var(--d-linha2);border-top-color:var(--d-acento);animation:sp .8s linear infinite}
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
/* v107 admin */
/* =====================================================================
   C.R.I.S. v107 — FRENTE D: mesa virtual + dados 3D + admin + módulos
   + P0 mapa/tokens invisíveis (colisão #cf-canvas)
   + P0 ficha desktop: painel "Mesa do Agente" sobre NEX/PE
   Base: v106 (working tree). Mockups aprovados: proposta-mesa,
   proposta-dados3d, proposta-admin, proposta-modulos ("Gostei"/"Bonito").
   Auditorias: v107/antes/relatorio-mesa-dados.md (P0–P3),
   relatorio-livros-admin-modulos.md (P4 módulos, P6 admin),
   relatorio-ficha.md (item 1). Sistema: v107/sistema-design.md.

   COMO INTEGRAR (não editar shim.js nesta frente):
   1) No fim do shim.js, um bloco só, padrão v104–v106:
        (function(){ 'use strict';
          if (document.getElementById('cris-v107-d-css')) return;
          var st=document.createElement('style'); st.id='cris-v107-d-css';
          st.textContent = /* template literal com este arquivo inteiro */;
          (document.head||document.documentElement).appendChild(st);
        })();
      Este CSS não contém crase nem interpolação: cola direto no template.
      Em seguida, colar frente-d.js (IIFE pronta, guard próprio).
   2) ADMIN é página separada (server/admin-page.mjs, /__cris/admin) e NÃO
      carrega o shim: a seção 8 abaixo também precisa ir para o <style>
      de renderAdminPage(). Lá o escopo body:has(>header.top>#tabs) pode
      ser mantido (casa igual) ou removido. Sem isso o admin não muda.
   3) Correções de raiz recomendadas (1 linha cada, fora desta frente):
      a) shim.js:7916  html body #cf-img,html body #cf-canvas{...}
         -> html body #cris-foto-modal #cf-img,
            html body #cris-foto-modal #cf-canvas{...}
         (a seção 1 abaixo já blinda por CSS, mas a colisão de id segue).
      b) painelMenu(): document.querySelector('.dropdown-container')
         -> document.querySelector('header .dropdown-container,' +
              '.header-content .dropdown-container,.nav-container .dropdown-container')
         Causa do P0 da ficha: o dropdown do perfil só existe no DOM com o
         menu aberto; fechado, o primeiro .dropdown-container da página é
         o do NEX (.nex-container .dropdown-container) e o painel era
         injetado nele, sobre NEX/PE/deslocamento. A seção 1 + o JS
         escondem o painel fora do header/drawer até essa linha entrar.

   Regras da casa respeitadas: símbolo de atributos intocado (nenhuma
   regra em .att-image/.attr-image), barras medalhão/runas intocadas,
   painel Mesa do Agente continua no drawer/menu de perfil (só some de
   onde nunca devia estar), geometria funcional da mesa intocada
   (navbar, zoom, trilho), sem asset/fonte nova, sem blur em área grande.
   Especificidade: prefixo um nível acima do patch88/legado
   (html body.cris-na-mesa .virtual-table-container .X); !important só
   contra !important antigo ou style inline (módulos).
   ===================================================================== */

/* ---------- 0. Tokens que faltavam (sistema-design §2.2) ---------- */
:root{
  --d-sup3:#221d16; --d-sobre-acento:#171310; --d-acento-claro:#c39a5f;
  --d-perigo-txt:#e0a49d; --d-ok-txt:#a8b394;
  --d-sangue-txt:#d98a92; --d-morte-txt:#b9bec6; --d-energia-txt:#b79ad6;
  --d-conhecimento-txt:#e3c878; --d-medo-txt:#8fb8b0;
  --d-raio-selo:2px;
}

/* =====================================================================
   1. P0s
   ===================================================================== */
/* P0 MESA: o canvas de grade/névoa/luz da mesa (mesa-foundry.js, filho
   de .map-img, z-60 sobre mapa+tokens) herdava o fundo opaco do canvas
   de crop de foto pelo id repetido #cf-canvas (shim:7916). Transparente
   aqui, com especificidade acima da regra antiga; o crop de foto mantém
   o fundo inset, agora escopado ao modal dele. */
html body.cris-na-mesa .virtual-table-container .map-img canvas#cf-canvas{
  background:transparent!important;border:0!important;box-shadow:none!important}
html body #cris-foto-modal #cf-img,
html body #cris-foto-modal #cf-canvas{
  background:var(--d-inset)!important;border:1px solid var(--d-linha)!important}

/* P0 FICHA DESKTOP: painel fora do header/drawer = injetado no dropdown
   errado (NEX). Some sem sair do DOM (o tick do painelMenu o move pro
   menu de perfil quando ele abre; o JS da frente tira a classe lá).
   A regra .dropdown-container:has(#cris-painel-agente){width:330px} da
   v104 também não pode esticar o dropdown do NEX. */
html body #cris-painel-agente.cris-v107-painel-oculto{display:none!important}
html body .nex-container #cris-painel-agente{display:none!important}
@media (min-width:1023px){
  html body .nex-container .dropdown-container:has(#cris-painel-agente){
    width:auto!important;height:auto!important;max-height:none;overflow:visible}
}
/* ficha desktop: campanha trunca com respiro, engrenagem não corta */
@media (min-width:1023px){
  html body .campaign-nav-link{min-width:0;max-width:100%}
  html body .campaign-title{min-width:0;overflow:hidden;text-overflow:ellipsis;
    white-space:nowrap}
  /* ferramentas da ficha: quebra linha em vez de cortar na borda direita
     (engrenagem/Exportar); Exportar JSON sai da pílula roxa inline */
  html body .sheet-tools-container{
    flex-wrap:wrap;justify-content:flex-end;padding-right:.8rem;box-sizing:border-box}
  html body button#cris-exportar-ficha{
    background:var(--d-sup2)!important;color:var(--d-txt)!important;
    border:1px solid var(--d-borda-interativa)!important;
    border-radius:var(--d-raio)!important;min-height:44px!important;
    font-family:var(--d-rotulo);font-weight:700;letter-spacing:.07em;
    text-transform:uppercase}
}

/* =====================================================================
   2. MESA VIRTUAL — palco, mapa, tokens, navbar, ferramentas
   Mockup: planta de evidência, fio vermelho, trilho com rótulo,
   ativo marfim/latão, navbar dossiê. Sem inventar HUD novo: a cena
   continua sendo o mapa do mestre, só emoldurada como evidência.
   ===================================================================== */
/* palco: vinheta quente + grade de arquivo discreta (não preto chapado
   em volta do mapa 4:3 no mobile) */
html body.cris-na-mesa .virtual-table-container{
  background:
    radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),
    repeating-linear-gradient(0deg,transparent 0 43px,rgba(176,138,79,.035) 43px 44px),
    repeating-linear-gradient(90deg,transparent 0 43px,rgba(176,138,79,.035) 43px 44px),
    var(--d-bg)!important}
/* mapa = planta de evidência: moldura latão fina + carimbo discreto.
   O carimbo some em espectador/TV/foto (captura limpa). */
html body.cris-na-mesa .virtual-table-container .map-img{
  box-shadow:0 0 0 1px var(--d-linha2),0 18px 44px rgba(0,0,0,.5)!important;
  border-radius:var(--d-raio-card)!important}
html body.cris-na-mesa .virtual-table-container .map-img:has(>.token-component)::before{
  content:"EVIDÊNCIA · PLANTA";position:absolute;left:10px;top:10px;z-index:62;
  pointer-events:none;transform-origin:top left;
  /* .map-img escala com o zoom: o JS põe --d-mapa-k=1/zoom p/ o carimbo
     manter o tamanho de tela (sem isso ele vira outdoor a 170%) */
  transform:rotate(-2deg) scale(var(--d-mapa-k,1));
  font-family:var(--d-rotulo);font-size:10px;font-weight:700;letter-spacing:.18em;
  color:var(--d-txt);background:rgba(13,11,9,.72);
  border:1px solid rgba(236,229,216,.55);outline:1px solid rgba(236,229,216,.25);
  outline-offset:2px;border-radius:var(--d-raio-selo);padding:3px 8px}
html body.cm-espectador .map-img::before,
html body.cm-tv .map-img::before{display:none!important}
@media (max-width:700px){
  /* no mobile o trilho de ferramentas cobre o canto do mapa:
     empurra o carimbo p/ a direita em px de tela (via --d-mapa-k) */
  html body.cris-na-mesa .virtual-table-container .map-img:has(>.token-component)::before{
    left:calc(10px + 88px*var(--d-mapa-k,1))}}
/* token ativo: anel marfim + latão (era lilás do patch88) */
html body.cris-na-mesa .virtual-table-container .token-component-active{
  border-color:var(--d-txt)!important;
  box-shadow:0 0 0 2px var(--d-acento)!important}
/* navbar: arte "selected" roxa dessaturada igual ao logo; o sinal de
   ativo é rótulo latão + fundo sup2 + filete, não dois sistemas */
html body.cris-na-mesa .virtual-table-container .navbar-container .button img{
  filter:grayscale(.55) sepia(.28) brightness(1.08)}
html body.cris-na-mesa .virtual-table-container .navbar-container
  .button:has(.button-label-selected){
  background:var(--d-sup2)!important;box-shadow:inset 0 2px 0 var(--d-acento)!important}
html body.cris-na-mesa .virtual-table-container .navbar-container
  .button:has(.button-label-selected) img{
  filter:grayscale(1) brightness(1.65) sepia(.32)}
/* trilho de ferramentas: rótulo Barlow visível também no desktop
   (mockup MOVER/RÉGUA/PING/NÉVOA/LUZ), ativo marfim como no mockup */
html body.cris-na-mesa div#cf-tools{
  background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:var(--d-sombra)!important}
html body.cris-na-mesa div#cf-tools button{
  color:var(--d-mut)!important;border-radius:var(--d-raio)!important}
html body.cris-na-mesa div#cf-tools button small{
  display:block;font-family:var(--d-rotulo);font-size:8px;font-weight:700;
  letter-spacing:.1em;text-transform:uppercase;color:var(--d-faint)}
html body.cris-na-mesa div#cf-tools button:hover{
  background:var(--d-sup2)!important;color:var(--d-txt)!important}
html body.cris-na-mesa div#cf-tools button.cf-ativa{
  background:var(--d-txt)!important;color:var(--d-sobre-acento)!important;
  border-color:var(--d-txt)!important;box-shadow:none!important}
html body.cris-na-mesa div#cf-tools button.cf-ativa small{color:var(--d-sobre-acento)}
/* painel de ferramentas (#cf-painel): mesma casca do Chat·Dados */
html body.cris-na-mesa div#cf-painel{
  background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-top:2px solid var(--d-acento)!important;color:var(--d-txt)}
html body.cris-na-mesa div#cf-painel h3{
  font-family:var(--d-rotulo);font-size:.78rem;font-weight:700;
  letter-spacing:.12em;text-transform:uppercase;color:var(--d-acento)!important}
html body.cris-na-mesa div#cf-painel .cf-painel-topo{background:var(--d-sup)!important}
html body.cris-na-mesa div#cf-painel .cf-painel-topo strong{
  font-family:var(--d-serif);color:var(--d-txt)}
/* cores de desenho já são os 5 elementos sóbrios (foundry CORES);
   só o anel do ativo sai do branco puro pro latão */
html body.cris-na-mesa div#cf-painel .cf-cores button.cf-ativa{
  border-color:var(--d-txt)!important;box-shadow:0 0 0 2px var(--d-acento)!important}
/* clima: tons crus dessaturados (chuva #7dd3fc -> marfim-azulado);
   o JS confina a caixa à área do mapa */
html body #cm-clima i{filter:saturate(.4) brightness(.92);opacity:.5!important}
html body #cm-clima.cm-nevoa{opacity:.8}
/* espectador/TV: módulos fecham (JS) e o botão de sair vira dossiê
   discreto no canto inferior, sem pílula neon (inline vencido por
   !important; o JS troca o texto e tira o emoji) */
html body.cm-espectador #cm-modulos-aba,
html body.cm-tv #cm-modulos-aba{display:none!important}
html body button#cm-espectador-sair,html body button#cris-tv-sair{
  position:fixed!important;right:.7rem!important;top:auto!important;
  bottom:calc(.7rem + env(safe-area-inset-bottom))!important;z-index:100000;
  background:rgba(21,18,15,.94)!important;color:var(--d-txt)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  font-family:var(--d-rotulo);font-size:.78rem;font-weight:700;
  letter-spacing:.1em;text-transform:uppercase;
  padding:.6rem 1rem!important;min-height:44px;cursor:pointer;
  box-shadow:var(--d-sombra);transition:opacity .3s ease}
html body button#cm-espectador-sair.cris-v107-sair-quieto,
html body button#cris-tv-sair.cris-v107-sair-quieto{opacity:.22}
@media (prefers-reduced-motion:reduce){
  html body button#cm-espectador-sair,html body button#cris-tv-sair{transition:none}
}

/* modais da navbar (Cenas/Tokens/Rolagens/Agentes): busca única inset,
   vazio Inter mut (não itálico branco), título com filete */
html body.cris-na-mesa .virtual-table-container .vtt-modal-content,
html body.cris-na-mesa .virtual-table-container .modal-container,
html body.cris-na-mesa .virtual-table-container .sheet-modal-container{
  background:var(--d-sup)!important;border:1px solid var(--d-linha2)!important;
  border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt)}
html body.cris-na-mesa .virtual-table-container .vtt-modal-content input[type="search"],
html body.cris-na-mesa .virtual-table-container .vtt-modal-content input[type="text"],
html body.cris-na-mesa .virtual-table-container .modal-container input[type="search"],
html body.cris-na-mesa .virtual-table-container .modal-container input[type="text"]{
  background:var(--d-inset)!important;border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;min-height:44px}
html body.cris-na-mesa .virtual-table-container .scene-card,
html body.cris-na-mesa .virtual-table-container .token-card{
  background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt)}

/* =====================================================================
   3. PAINEL CHAT·DADOS — hierarquia (auditoria P2)
   Um primário só (Rolar, marfim); aba ativa = filete latão; skin ativa
   = borda latão sobre sup2. Bandeja alinhada, resultado compacto.
   ===================================================================== */
html body div#cris-mesa-painel{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt);
  box-shadow:var(--d-sombra-card)!important}
html body div#cris-mesa-painel h3{
  font-family:var(--d-rotulo);font-size:.72rem;font-weight:700;
  letter-spacing:.16em;text-transform:uppercase;color:var(--d-mut)!important;
  border-bottom:1px solid var(--d-linha);padding-bottom:.35rem}
html body div#cris-mesa-painel .cm-abas{
  border-bottom:1px solid var(--d-linha);gap:.15rem}
html body div#cris-mesa-painel .cm-abas button{
  background:transparent!important;background-image:none!important;
  border:0!important;border-bottom:2px solid transparent!important;
  border-radius:0!important;color:var(--d-mut)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);letter-spacing:.08em;text-transform:uppercase}
html body div#cris-mesa-painel .cm-abas button.cm-ativa{
  background:var(--d-sup2)!important;color:var(--d-txt)!important;
  border-bottom:2px solid var(--d-acento)!important}
html body div#cris-mesa-painel .cm-abas button.cm-fechar{flex:0 0 44px;color:var(--d-mut)!important}
/* dados rápidos: grade alinhada à largura do painel (mockup D4..D100) */
html body div#cris-mesa-painel .cm-dados{
  display:grid;grid-template-columns:repeat(4,1fr);gap:.45rem}
html body div#cris-mesa-painel .cm-dados button{
  min-width:0;min-height:48px;background:var(--d-inset)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important;font-family:var(--d-rotulo);font-weight:700;
  letter-spacing:.06em;text-transform:uppercase;box-shadow:none!important}
html body div#cris-mesa-painel .cm-dados button:hover,
html body div#cris-mesa-painel .cm-dados button:active{
  background:var(--d-sup2)!important;border-color:var(--d-acento)!important}
/* resultado: evidência compacta — número Georgia, carimbo, sem caixa vazia */
html body div#cris-mesa-painel .cm-resultado{
  position:relative;background:var(--d-inset)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:2px solid var(--d-sangue)!important;
  border-radius:var(--d-raio-card)!important;padding:.8rem .7rem .7rem}
html body div#cris-mesa-painel .cm-resultado::before{
  content:"EVIDÊNCIA";position:absolute;left:.6rem;top:.45rem;transform:rotate(-2deg);
  font-family:var(--d-rotulo);font-size:9px;font-weight:700;letter-spacing:.2em;
  color:var(--d-sangue-txt);border:1px solid var(--d-sangue);
  border-radius:var(--d-raio-selo);padding:2px 6px}
html body div#cris-mesa-painel .cm-resultado b{
  font-family:var(--d-serif);font-size:2rem;font-weight:600;color:var(--d-txt)!important;
  font-variant-numeric:tabular-nums}
html body div#cris-mesa-painel .cm-resultado small{color:var(--d-mut)!important}
/* bandeja: grade 2 colunas alinhada; Rolar bandeja secundário largura
   total; o primário marfim é só o Rolar da notação */
html body div#cris-mesa-painel .cm-tray{
  display:grid;grid-template-columns:1fr 1fr;gap:.45rem;align-items:stretch}
html body div#cris-mesa-painel .cm-tray .cm-tray-d{
  display:flex;align-items:center;justify-content:space-between;gap:.2rem;
  background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;padding:.25rem}
html body div#cris-mesa-painel .cm-tray button{
  background:var(--d-sup2)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;
  min-width:40px;min-height:44px;box-shadow:none!important}
html body div#cris-mesa-painel .cm-tray b{font-variant-numeric:tabular-nums}
html body div#cris-mesa-painel .cm-tray .cm-tray-rolar{
  grid-column:1/-1;width:100%;min-height:48px;
  background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-borda-interativa)!important;color:var(--d-txt)!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase}
html body div#cris-mesa-painel .cm-linha input,
html body div#cris-mesa-painel .cm-linha select,
html body div#cris-mesa-painel .cm-campo{
  background:var(--d-inset)!important;border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;min-height:48px}
html body div#cris-mesa-painel .cm-linha button{
  background:var(--d-txt)!important;background-image:none!important;
  border:1px solid var(--d-txt)!important;border-radius:var(--d-raio)!important;
  color:var(--d-sobre-acento)!important;min-height:48px;box-shadow:none!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase}
/* "Conheço" não compete com Enviar: secundário */
html body div#cris-mesa-painel .cm-idioma-conhece{
  background:var(--d-sup2)!important;border:1px solid var(--d-borda-interativa)!important;
  color:var(--d-txt)!important}
/* rolagem secreta: opção, não título */
html body div#cris-mesa-painel label:has(.cm-secreta){
  font-family:var(--d-sans);font-weight:400;letter-spacing:0;text-transform:none;
  color:var(--d-mut)!important}
html body div#cris-mesa-painel .cm-secreta{accent-color:var(--d-acento)!important}
/* mapa e tokens: alturas iguais, texto cabe */
html body div#cris-mesa-painel .cm-ferramentas{
  display:grid;grid-template-columns:1fr 1fr;gap:.45rem}
html body div#cris-mesa-painel .cm-ferramentas button{
  min-height:48px;background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important;box-shadow:none!important;
  font-family:var(--d-rotulo);font-size:.76rem;font-weight:700;
  letter-spacing:.05em;text-transform:uppercase;line-height:1.25}
html body div#cris-mesa-painel .cm-ferramentas button:hover{
  border-color:var(--d-acento)!important}
/* chat: respiro inferior (campo não cola na navbar), anel sem glow,
   badge de elemento sóbrio, balão grafite */
html body div#cris-mesa-painel .cm-chat{padding-bottom:.6rem;scroll-padding-bottom:.6rem}
html body .cm-avatar{box-shadow:none!important;border-color:var(--cm-cor,var(--d-linha2))!important}
html body .cm-el-badge,html body .cm-tag{
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-selo)!important;
  background:transparent!important;color:var(--d-mut)!important;box-shadow:none!important}
html body .cm-balao-caixa{
  background:rgba(21,18,15,.97)!important;background-image:none!important;
  border-color:var(--d-acento)!important;box-shadow:var(--d-sombra)!important;
  color:var(--d-txt)!important}
html body .cm-balao-caixa::after{
  border-right-color:var(--d-acento)!important;border-bottom-color:var(--d-acento)!important}
html body .cm-balao-nome{color:var(--d-acento)!important}
/* iniciativa: gap avatar/nome, remover com alvo de 44, mestre sem roxo */
html body div#cris-mesa-painel .cm-ini{
  gap:.6rem;background:var(--d-inset)!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio-card)!important}
html body div#cris-mesa-painel .cm-ini.cm-turno{
  background:var(--d-sup2)!important;border-color:var(--d-acento)!important;
  box-shadow:inset 3px 0 0 var(--d-acento)!important}
html body div#cris-mesa-painel .cm-ini button{
  min-width:44px;min-height:44px;color:var(--d-mut)!important}
html body div#cris-mesa-painel .cm-ini-foto{border-color:var(--d-linha2)!important}
html body div#cris-mesa-painel .cm-avatar-inicial{
  background:var(--d-sup2)!important;color:var(--d-acento)!important}

/* =====================================================================
   4. DADOS 3D — pele do dado por elemento (mockup proposta-dados3d)
   O dado WebGL já está certo (dados3d.js); aqui: grade de skins com
   filete do elemento, C.R.I.S. distinto de Energia (mesmo ícone-fonte:
   filtro sépia/latão), legenda/toast dossiê, fallback sem neon.
   data-cris-skin é posto pelo JS a partir do rótulo; nth-child é a
   rede de segurança na ordem de SKINS (cris,sangue,morte,energia,
   conhecimento,medo).
   ===================================================================== */
html body div#cris-mesa-painel .cm-skins{
  display:grid;grid-template-columns:repeat(3,1fr);gap:.45rem}
html body div#cris-mesa-painel .cm-skin{
  position:relative;background:var(--d-inset)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:3px solid var(--d-linha2)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-mut)!important;
  min-height:72px;box-shadow:none!important;
  font-family:var(--d-rotulo);font-size:.72rem;font-weight:700;
  letter-spacing:.1em;text-transform:uppercase}
html body div#cris-mesa-painel .cm-skin img{
  width:34px;height:34px;object-fit:contain}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="cris"],
html body div#cris-mesa-painel .cm-skin:nth-child(1){border-top-color:var(--d-acento)!important}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="sangue"],
html body div#cris-mesa-painel .cm-skin:nth-child(2){border-top-color:var(--d-sangue)!important}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="morte"],
html body div#cris-mesa-painel .cm-skin:nth-child(3){border-top-color:var(--d-morte)!important}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="energia"],
html body div#cris-mesa-painel .cm-skin:nth-child(4){border-top-color:var(--d-energia)!important}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="conhecimento"],
html body div#cris-mesa-painel .cm-skin:nth-child(5){border-top-color:var(--d-conhecimento)!important}
html body div#cris-mesa-painel .cm-skin[data-cris-skin="medo"],
html body div#cris-mesa-painel .cm-skin:nth-child(6){border-top-color:var(--d-medo)!important}
/* Símbolos originais (diretriz do usuário): as skins já usam os ícones
   originais /img/skins/<elemento>-skin-dice-icon.webp — sem filtro que
   descaracterize. A skin C.R.I.S. reusava o ícone de Energia na fonte;
   o JS troca pelo logo original /icon-192.png. */
html body div#cris-mesa-painel .cm-skin img{filter:none}
html body .cris-el-original{
  width:16px;height:16px;object-fit:contain;vertical-align:-3px;
  border-radius:2px;flex:0 0 auto}
html body .cm-balao-nome .cris-el-original{width:14px;height:14px}
html body div#cm-modulos-aba [data-tema-elemento] .cris-el-original{
  width:20px;height:20px;vertical-align:-5px;margin-right:.45rem}
html body div#cris-mesa-painel .cm-skin.cm-ativa{
  background:var(--d-sup2)!important;color:var(--d-txt)!important;
  border-color:var(--d-acento)!important;box-shadow:inset 0 0 0 1px var(--d-acento)!important}
/* legenda do dado fallback + toast da mesa: carimbo de transmissão */
html body .cm-dado-legenda,html body div#cris-mesa-toast{
  background:rgba(21,18,15,.96)!important;border:1px solid var(--d-linha2)!important;
  border-left:2px solid var(--d-acento)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important;box-shadow:var(--d-sombra)!important;
  font-family:var(--d-rotulo);letter-spacing:.06em;text-transform:uppercase}
html body div#cris-dado-overlay{
  background:radial-gradient(60% 50% at 50% 55%,rgba(176,138,79,.14),transparent 70%)!important}
html body .cm-face{
  background:linear-gradient(145deg,#2e251a,#120e0a)!important;
  border:2px solid var(--d-acento)!important;border-radius:var(--d-raio-card)!important;
  color:var(--d-txt)!important;font-family:var(--d-serif);font-weight:600;
  box-shadow:inset 0 0 34px rgba(0,0,0,.65),0 24px 50px rgba(0,0,0,.6)!important}

/* =====================================================================
   5. MÓDULOS — setores da base (mockup proposta-modulos)
   Eyebrow + título Georgia, busca com lupa, categorias com fade,
   card com filete esquerdo da categoria + ícone em caixa + selo de
   categoria no canto. Ícone lilás: stroke CSS vence o atributo de
   apresentação stroke="#c4b5fd" do ico().
   ===================================================================== */
html body div#cm-modulos-aba{
  background:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),
    var(--d-bg)!important;color:var(--d-txt)}
html body div#cm-modulos-aba .cm-mod-topo{
  background:var(--d-sup)!important;background-image:none!important;
  border-bottom:1px solid var(--d-linha)!important;backdrop-filter:none!important}
html body div#cm-modulos-aba .cm-mod-titulo::before{
  content:"SALÃO OPERACIONAL · SETORES DA BASE";display:block;
  font-family:var(--d-rotulo);font-size:.66rem;font-weight:700;
  letter-spacing:.18em;color:var(--d-acento);margin-bottom:.15rem}
html body div#cm-modulos-aba .cm-mod-titulo h2{
  font-family:var(--d-serif);font-size:1.45rem;font-weight:600;
  letter-spacing:.02em;text-transform:uppercase;color:var(--d-txt)}
html body div#cm-modulos-aba .cm-mod-contagem{color:var(--d-mut)!important}
html body div#cm-modulos-aba .cm-mod-fechar{
  width:46px;height:46px;background:var(--d-sup2)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important}
html body div#cm-modulos-aba .cm-mod-busca{
  background:var(--d-inset) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b08a4f' stroke-width='1.8' stroke-linecap='round'%3E%3Ccircle cx='10.8' cy='10.8' r='6.4'/%3E%3Cpath d='M15.6 15.4 21 20.8'/%3E%3C/svg%3E") no-repeat .8rem center/18px!important;
  border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;
  padding-left:2.6rem!important;min-height:48px}
html body div#cm-modulos-aba .cm-mod-busca:focus{
  border-color:var(--d-acento)!important;box-shadow:none!important;
  outline:2px solid var(--d-acento);outline-offset:1px}
html body div#cm-modulos-aba .cm-mod-cats{
  -webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 2rem),transparent);
          mask-image:linear-gradient(90deg,#000 calc(100% - 2rem),transparent)}
html body div#cm-modulos-aba .cm-mod-cat{
  background:transparent!important;border:1px solid var(--d-linha2)!important;
  border-radius:var(--d-raio)!important;color:var(--d-mut)!important;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;
  text-transform:uppercase;min-height:44px;box-shadow:none!important}
html body div#cm-modulos-aba .cm-mod-cat.cm-ativa{
  background:var(--d-txt)!important;color:#171310!important;
  -webkit-text-fill-color:#171310;
  border-color:var(--d-txt)!important}
/* cards de módulo */
html body div#cm-modulos-aba details.cm-sec,
html body div#cris-mesa-painel details.cm-sec{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-left:3px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:none!important;overflow:hidden}
html body div#cm-modulos-aba details.cm-sec[data-cat="investigacao"]{border-left-color:var(--d-sangue)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="mundo"]{border-left-color:var(--d-medo)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="combate"]{border-left-color:var(--d-conhecimento)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="mestre"]{border-left-color:var(--d-energia)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="ferramentas"]{border-left-color:var(--d-acento)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="cena"]{border-left-color:var(--d-energia)!important}
html body div#cm-modulos-aba details.cm-sec[data-cat="campanha"]{border-left-color:var(--d-morte)!important}
html body div#cm-modulos-aba details.cm-sec[open]{
  border-color:var(--d-linha2)!important;box-shadow:none!important}
html body div#cm-modulos-aba .cm-sec>summary,
html body div#cris-mesa-painel .cm-sec>summary{
  position:relative;align-items:center;gap:.65rem;min-height:56px;
  padding:.6rem .8rem;box-sizing:border-box;
  font-family:var(--d-rotulo);font-size:.86rem;font-weight:700;
  letter-spacing:.07em;text-transform:uppercase;color:var(--d-txt)!important}
/* ícone em caixa dossiê, traço latão (não lilás) */
html body div#cm-modulos-aba .cm-sec>summary>svg,
html body div#cris-mesa-painel .cm-sec>summary>svg{
  flex:0 0 auto;width:38px;height:38px;padding:8px;box-sizing:border-box;
  background:var(--d-inset);border:1px solid var(--d-linha2);
  border-radius:var(--d-raio);stroke:var(--d-acento)}
html body div#cm-modulos-aba .cm-sec>summary>span{
  flex:1 1 auto;min-width:0;line-height:1.3;overflow-wrap:anywhere}
/* selo de categoria: canto superior direito, cor da categoria dessaturada */
html body div#cm-modulos-aba .cm-sec-cat{
  display:inline-block;margin-left:.5rem;vertical-align:2px;
  font-family:var(--d-rotulo);font-size:.6rem;font-weight:700;letter-spacing:.14em;
  text-transform:uppercase;color:var(--d-mut)!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-selo)!important;
  background:var(--d-sup2)!important;padding:.12rem .45rem;white-space:nowrap}
html body div#cm-modulos-aba details[data-cat="investigacao"] .cm-sec-cat{color:var(--d-sangue-txt)!important;border-color:var(--d-sangue)!important}
html body div#cm-modulos-aba details[data-cat="mundo"] .cm-sec-cat{color:var(--d-medo-txt)!important;border-color:var(--d-medo)!important}
html body div#cm-modulos-aba details[data-cat="combate"] .cm-sec-cat{color:var(--d-conhecimento-txt)!important;border-color:var(--d-conhecimento)!important}
html body div#cm-modulos-aba details[data-cat="mestre"] .cm-sec-cat,
html body div#cm-modulos-aba details[data-cat="cena"] .cm-sec-cat{color:var(--d-energia-txt)!important;border-color:var(--d-energia)!important}
html body div#cm-modulos-aba .cris-fav-mod{
  flex:0 0 44px;min-width:44px;min-height:44px;margin-left:auto;
  background:transparent;border:0;color:var(--d-acento);font-size:1.05rem;cursor:pointer}
html body div#cm-modulos-aba .cm-sec>summary::after{color:var(--d-mut)!important}
html body div#cm-modulos-aba .cm-mod-vazio{
  color:var(--d-mut)!important;border:1px dashed var(--d-linha2);
  border-radius:var(--d-raio-card);padding:1.4rem 1rem}
/* miolo dos módulos: itens/campos/botões dossiê */
html body div#cm-modulos-aba .cm-item,
html body div#cris-mesa-painel .cm-item{
  background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt)}
html body div#cm-modulos-aba .cm-item small,
html body div#cris-mesa-painel .cm-item small{color:var(--d-mut)!important}
html body div#cm-modulos-aba .cm-campo,
html body div#cm-modulos-aba .cm-linha input,
html body div#cm-modulos-aba .cm-linha select{
  background:var(--d-inset)!important;border:1px solid var(--d-borda-interativa)!important;
  border-radius:var(--d-raio)!important;color:var(--d-txt)!important;min-height:48px}
html body div#cm-modulos-aba .cm-wide,
html body div#cm-modulos-aba .cm-grid2 button,
html body div#cm-modulos-aba .cm-item button{
  background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important;box-shadow:none!important;min-height:44px;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.05em;text-transform:uppercase}
html body div#cm-modulos-aba .cm-wide.cm-ativa,
html body div#cm-modulos-aba .cm-grid2 button.cm-ativa{
  background:var(--d-sup3,#221d16)!important;border-color:var(--d-acento)!important;
  color:var(--d-txt)!important;box-shadow:inset 0 0 0 1px var(--d-acento)!important}
html body div#cm-modulos-aba .cm-linha button{
  background:var(--d-txt)!important;border:1px solid var(--d-txt)!important;
  border-radius:var(--d-raio)!important;color:var(--d-sobre-acento)!important;
  min-height:48px;font-family:var(--d-rotulo);font-weight:700;
  letter-spacing:.08em;text-transform:uppercase}

/* ---------- 6. Inline roxo dos módulos (style= vencido por !important) --
   Quadro de pistas, tarô, mural, avatar 3D, editor, voz, tensão:
   cartão de arquivo (sup2, linha2, raio 4, filete latão), sem neon.
   Seletores pelo valor inline porque esses nós não têm classe. */
html body div#cm-modulos-aba [style*="124,58,237"],
html body div#cris-mesa-painel [style*="124,58,237"]{
  background:radial-gradient(80% 80% at 50% 20%,rgba(176,138,79,.10),var(--d-inset))!important;
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important}
html body div#cm-modulos-aba [style*="#17102a"],
html body div#cm-modulos-aba [style*="#241a3d"],
html body div#cm-modulos-aba [style*="#2a1450"]{
  background:var(--d-sup2)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;color:var(--d-txt)!important;
  box-shadow:var(--d-sombra)!important}
/* quadro de pistas: grade de cartões de evidência em vez de absoluto
   que sobrepõe e corta título (auditoria P1); fio fica como fundo */
html body div#cm-modulos-aba [style*="124,58,237"]{
  display:flex!important;flex-wrap:wrap;gap:.5rem;padding:.6rem;
  min-height:0!important;align-content:flex-start}
html body div#cm-modulos-aba [style*="124,58,237"]>svg{opacity:.35}
html body div#cm-modulos-aba [style*="124,58,237"]>div{
  position:static!important;transform:none!important;
  flex:1 1 42%;max-width:none!important;text-align:left!important;
  padding:.55rem .65rem!important}
html body div#cm-modulos-aba [style*="#a992d6"],
html body div#cm-modulos-aba [style*="#e9d5ff"],
html body div#cm-modulos-aba [style*="#c4b5fd"]{color:var(--d-mut)!important}
html body div#cm-avatar3d-card{
  background:var(--d-sup)!important;background-image:none!important;
  border:1px solid var(--d-linha2)!important;border-top:2px solid var(--d-acento)!important;
  border-radius:var(--d-raio-card)!important;box-shadow:var(--d-sombra-card)!important}
html body div#cm-avatar3d-card img{border-color:var(--d-acento)!important}
html body canvas#cm-editor{
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important;
  background:var(--d-inset)!important}
html body div#cm-voz-status{
  background:var(--d-sup2)!important;border:1px solid var(--d-linha2)!important;
  border-left:2px solid var(--d-acento)!important;border-radius:var(--d-raio)!important;
  color:var(--d-txt)!important}
html body div#cm-modulos-aba [data-tensao]{
  border-radius:var(--d-raio)!important;border:1px solid var(--d-linha2)!important;
  background:var(--d-inset)!important;color:var(--d-mut)!important;min-height:46px}
html body div#cm-modulos-aba [data-tensao][style*="#e11d48"]{
  background:linear-gradient(180deg,var(--d-sangue),#7e1a22)!important;
  border-color:var(--d-sangue)!important;color:var(--d-txt)!important}
html body .cris-exposicao-barra{
  background:var(--d-inset)!important;border:1px solid var(--d-linha)!important;
  border-radius:var(--d-raio)!important;overflow:hidden}
html body .cris-exposicao-barra i{
  background:linear-gradient(180deg,var(--d-energia),#4c3a66)!important}
html body .cm-tela-cheia{
  background:var(--d-bg)!important;color:var(--d-txt)!important}
html body .cm-tela-cheia img{
  border:1px solid var(--d-linha2)!important;border-radius:var(--d-raio-card)!important;
  box-shadow:var(--d-sombra-card)!important}
html body .cm-tela-cheia p{color:var(--d-mut)!important}
html body .cm-tela-cheia button{
  background:var(--d-txt)!important;background-image:none!important;
  border:1px solid var(--d-txt)!important;border-radius:var(--d-raio)!important;
  color:var(--d-sobre-acento)!important;min-height:48px;
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase}

/* primário marfim: o bundle fixa -webkit-text-fill-color branco e o
   rótulo some (visto em TODOS/ROLAR nas fotos) — trava nos dois */
html body.cris-na-mesa div#cf-tools button.cf-ativa,
html body div#cris-mesa-painel .cm-linha button,
html body div#cm-modulos-aba .cm-linha button,
html body .cm-tela-cheia button,
body:has(>header.top>#tabs) .tab.on,
body:has(>header.top>#tabs) .btn.primary{
  color:#171310!important;-webkit-text-fill-color:#171310}

/* =====================================================================
   7. Foco visível nas superfícies da frente (sistema §2.7)
   ===================================================================== */
html body div#cris-mesa-painel :focus-visible,
html body div#cm-modulos-aba :focus-visible,
html body div#cf-tools button:focus-visible,
html body div#cf-painel :focus-visible{
  outline:2px solid var(--d-acento);outline-offset:2px}

/* =====================================================================
   8. ADMIN — sala de operações (mockup proposta-admin)
   Página separada: colar também no <style> de admin-page.mjs.
   Escopo body:has(>header.top>#tabs) só existe lá; no shim é inerte.
   Eyebrow, números Georgia com filete de elemento, abas/botões Barlow
   uppercase, atalhos como ordens de serviço, avatar quadrado, arquivo
   customizado, switch latão, tag só latão (fim dos dois dourados).
   ===================================================================== */
body:has(>header.top>#tabs){
  background:radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.07),transparent 62%),
    var(--d-bg)}
body:has(>header.top>#tabs) .logo small{letter-spacing:.18em}
body:has(>header.top>#tabs) .carimbo{letter-spacing:.18em;transform:rotate(-2deg)}
body:has(>header.top>#tabs) .back{
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase}
body:has(>header.top>#tabs) .tab{
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase;
  border-color:var(--d-linha2)}
body:has(>header.top>#tabs) .tab.on{
  background:var(--d-txt);border-color:var(--d-txt);color:var(--d-sobre-acento,#171310)}
body:has(>header.top>#tabs) main{padding-top:22px}
body:has(>header.top>#tabs) h2.sec{
  font-size:1.75rem;font-weight:600;letter-spacing:.02em;text-transform:uppercase}
body:has(>header.top>#tabs) h2.sec::before{
  content:"BASE DA ORDO · ACESSO RESTRITO";display:block;
  font-family:var(--d-rotulo);font-size:.66rem;font-weight:700;
  letter-spacing:.18em;color:var(--d-acento);margin-bottom:.35rem}
body:has(>header.top>#tabs) p.sub{color:var(--d-mut)}
body:has(>header.top>#tabs) .card{
  background:var(--d-sup);border:1px solid var(--d-linha);
  border-radius:var(--d-raio-card);box-shadow:none}
body:has(>header.top>#tabs) .card h3{
  font-family:var(--d-rotulo);font-size:.78rem;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;color:var(--d-acento)}
/* resumo: evidências numeradas, número Georgia, filete por elemento */
body:has(>header.top>#tabs) .stat{
  position:relative;background:var(--d-sup);border:1px solid var(--d-linha2);
  border-top:3px solid var(--d-acento);border-radius:var(--d-raio-card)}
body:has(>header.top>#tabs) .stat:nth-child(2){border-top-color:var(--d-sangue)}
body:has(>header.top>#tabs) .stat:nth-child(3){border-top-color:var(--d-energia)}
body:has(>header.top>#tabs) .stat:nth-child(4){border-top-color:var(--d-medo)}
body:has(>header.top>#tabs) .stat b{
  font-family:var(--d-serif);font-size:2.4rem;font-weight:600;
  font-variant-numeric:tabular-nums}
body:has(>header.top>#tabs) .stat span{
  font-family:var(--d-rotulo);letter-spacing:.14em;color:var(--d-mut)}
/* switch latão (mockup), trilho pill só aqui */
body:has(>header.top>#tabs) .sw i{border-radius:999px;background:var(--d-inset);
  border:1px solid var(--d-linha2)}
body:has(>header.top>#tabs) .sw i:after{border-radius:50%;background:var(--d-mut)}
body:has(>header.top>#tabs) .sw input:checked+i{
  background:var(--d-acento);border-color:var(--d-acento);box-shadow:none}
body:has(>header.top>#tabs) .sw input:checked+i:after{background:var(--d-sobre-acento,#171310)}
/* atalhos = ordens de serviço: linhas com divisória e seta latão */
body:has(>header.top>#tabs) .atalhos{grid-template-columns:1fr;gap:0}
body:has(>header.top>#tabs) .atalho{
  min-height:56px;padding:12px 4px;background:transparent;border:0;
  border-top:1px solid var(--d-linha);border-radius:0;
  font-family:var(--d-sans);font-weight:600}
body:has(>header.top>#tabs) .atalho:first-child{border-top:0}
body:has(>header.top>#tabs) .atalho span{color:var(--d-acento)}
body:has(>header.top>#tabs) .atalho:hover{background:var(--d-sup2)}
@media (min-width:720px){
  body:has(>header.top>#tabs) .atalhos{grid-template-columns:1fr 1fr;column-gap:28px}
}
/* botões e segmentado na voz Barlow uppercase do resto do site */
body:has(>header.top>#tabs) .btn,
body:has(>header.top>#tabs) .seg button{
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.07em;text-transform:uppercase}
body:has(>header.top>#tabs) .btn.primary{
  background:var(--d-txt);color:var(--d-sobre-acento,#171310);box-shadow:none}
body:has(>header.top>#tabs) .btn.primary:hover{background:#d9cfba}
body:has(>header.top>#tabs) .seg button:disabled{opacity:1;color:var(--d-faint)}
/* avatar quadrado raio 4 com inicial Georgia (fim do único círculo) */
body:has(>header.top>#tabs) .avatar{
  border-radius:var(--d-raio-card);font-family:var(--d-serif);font-weight:600;
  background:var(--d-sup2);color:var(--d-acento);
  border:1px solid var(--d-linha2);box-shadow:none}
body:has(>header.top>#tabs) .avatar.banned{
  background:var(--d-inset);color:var(--d-perigo-txt);border-color:var(--d-perigo)}
/* tags: um dourado só (latão); selo raio 2 */
body:has(>header.top>#tabs) .tag{border-radius:var(--d-raio-selo,2px)}
body:has(>header.top>#tabs) .tag.acento{
  background:rgba(176,138,79,.16);color:var(--d-acento)}
body:has(>header.top>#tabs) a{color:var(--d-acento)}
body:has(>header.top>#tabs) :focus-visible{outline-color:var(--d-acento)}
/* arquivo de backup: botão dossiê, sem "Choose File" nativo cinza */
body:has(>header.top>#tabs) input[type="file"]{
  width:100%;min-height:48px;padding:8px;border:1px dashed var(--d-linha2);
  border-radius:var(--d-raio);background:var(--d-inset);color:var(--d-mut);
  font-family:var(--d-sans);font-size:.9rem;margin:0 0 12px}
/* nota: o texto nativo "Choose File/No file chosen" é do navegador e
   CSS não traduz; p/ PT-BR o integrador troca o input por label+input
   oculto no admin-page.mjs (snippet no relatório da frente) */
body:has(>header.top>#tabs) input[type="file"]::file-selector-button{
  min-height:40px;margin-right:12px;padding:8px 14px;cursor:pointer;
  background:var(--d-sup2);border:1px solid var(--d-borda-interativa);
  border-radius:var(--d-raio);color:var(--d-txt);
  font-family:var(--d-rotulo);font-weight:700;letter-spacing:.08em;text-transform:uppercase}
body:has(>header.top>#tabs) .empty{color:var(--d-mut);font-style:normal}
body:has(>header.top>#tabs) .denied .big{
  font-family:var(--d-serif);color:var(--d-acento)}
body:has(>header.top>#tabs) #toast{
  border-left:2px solid var(--d-acento);font-family:var(--d-rotulo);
  letter-spacing:.06em;text-transform:uppercase}
@media (prefers-reduced-motion:reduce){
  body:has(>header.top>#tabs) .panel{animation:none}
  body:has(>header.top>#tabs) .tab,
  body:has(>header.top>#tabs) .btn{transition:none}
}


/* v107 correcao grupo D — admin literal a proposta-admin */
.head-meta{margin-left:auto;text-align:right;font-family:var(--d-rotulo);font-size:9.5px;
 font-weight:700;letter-spacing:.17em;text-transform:uppercase;color:var(--d-mut);line-height:1.55}
.head-meta b{color:#dcbd82}
.top-in .back{width:40px;height:40px;min-height:40px;padding:0;justify-content:center;
 border:1px solid #574a36;border-radius:3px;background:#171310;color:#ece5d8;font-size:17px}
.logo{font-size:19px;letter-spacing:.16em}.logo b{color:#dcbd82;font-weight:600}
.logo small{font-size:8px;letter-spacing:.24em;color:var(--d-faint);margin-top:2px}
.tabs{gap:7px;padding:14px 16px 2px}
.tab{flex:0 0 auto;height:42px;min-height:42px;padding:0 12px;display:flex;align-items:center;
 justify-content:center;gap:7px;font-size:11px;letter-spacing:.1em;background:#171310;
 border-color:#574a36}
.tab.on{background:#f0e5cb;border-color:#f0e5cb;color:#241c12}
.tab .n{margin-left:0;padding:0 5px;font-size:10px;line-height:16px}
main{padding-top:14px}
h2.sec{font-size:38px;font-weight:600;line-height:1.04;letter-spacing:.015em;margin:4px 0 0}
.sinal{display:flex;align-items:center;gap:8px;margin:10px 0 14px;
 font-family:'Courier New',monospace;font-size:10.5px;letter-spacing:.14em;color:#7ee2a0}
.sinal i{width:8px;height:8px;border-radius:50%;background:#3ddc74;box-shadow:0 0 10px #3ddc74}
.stats{gap:10px;margin-bottom:12px}
.stat{position:relative;padding:12px 14px 11px;overflow:hidden;
 background:linear-gradient(165deg,#1e1913,#171310);border-color:#332b20;border-top:3px solid #b08a4f}
body:has(>header.top>#tabs) .stat:nth-child(2){border-top-color:#e5323e}
body:has(>header.top>#tabs) .stat:nth-child(3){border-top-color:#8b4dff}
body:has(>header.top>#tabs) .stat:nth-child(4){border-top-color:#3ddc74}
.stat .cod{position:absolute;top:9px;right:11px;font-family:'Courier New',monospace;
 font-size:9px;color:#8d7f68;letter-spacing:.08em}
.stat b{font-size:36px;font-weight:600;line-height:1}
.stat span{font-size:10px;letter-spacing:.2em;margin-top:5px;display:block}
.switch-row{padding:13px 15px;background:#171310}
.switch-row .t b{font-size:15.5px}.switch-row .t small{font-size:12.5px;line-height:1.45}
.sw{width:56px;height:44px}.sw i{top:6px;bottom:6px;border-radius:16px;
 background:linear-gradient(180deg,#cda25f,#a37c40);border:1px solid #e3c58c}
.sw i:after{top:3px;left:auto;right:3px;width:23px;height:23px;border-radius:50%;background:#171310}
.sw input:checked+i{background:linear-gradient(180deg,#cda25f,#a37c40);border-color:#e3c58c}
.sw input:checked+i:after{background:#171310;left:auto;right:3px}
.sw input:not(:checked)+i{background:#090807;border-color:#574a36}
.sw input:not(:checked)+i:after{right:auto;left:3px;background:#a99d88}
.atalhos-card{margin-top:16px;border:1px solid #332b20;border-radius:4px;overflow:hidden;
 background:rgba(22,19,16,.9)}
.atalhos-card .cab{display:flex;justify-content:space-between;padding:9px 14px;background:#0a0908;
 border-bottom:1px solid #574a36;font-family:var(--d-rotulo);font-size:10px;font-weight:700;
 letter-spacing:.2em;text-transform:uppercase;color:#dcbd82}
.atalhos-card .atalhos{display:block}
.atalhos-card .atalho{display:flex;width:100%;align-items:center;gap:12px;min-height:0;
 padding:11px 14px;background:transparent;border:0;border-top:1px solid #332b20;
 border-radius:0;font-weight:400;text-align:left;color:#ece5d8}
.atalhos-card .atalho:first-child{border-top:0}
.atalhos-card .atalho .ic{color:#ece5d8;flex:none}
.atalhos-card .atalho .nm{flex:1;min-width:0;font-size:14.5px;color:#ece5d8}
.atalhos-card .atalho .st{margin-left:auto;font-family:var(--d-rotulo);font-size:8.5px;
 font-weight:700;letter-spacing:.16em;text-transform:uppercase;border:1px solid #574a36;
 color:#a99d88;border-radius:2px;padding:3px 6px;transform:rotate(-1.5deg);white-space:nowrap}
.atalhos-card .atalho .st.ok{border-color:#2e7d4f;color:#7ee2a0}
.atalhos-card .atalho .seta{color:#dcbd82;display:flex}
.registro-nota{margin:14px 2px 0;font-family:'Courier New',monospace;font-size:9.5px;
 letter-spacing:.14em;text-transform:uppercase;color:#8d7f68;text-align:center}
@media(min-width:720px){.atalhos-card .atalhos{display:grid;grid-template-columns:1fr 1fr}}

/* v107 correcao grupo D3 — admin literal a proposta-admin (valores do
   proposta-admin.html): header 56/burger 38, kicker c/ filete, abas
   abaixo do sinal (3 primeiras = proposta, resto com scroll), stats,
   cadastro 1 linha, ordens brancas 42px, rodape MENU, marca d'agua. */
body:has(>header.top>#tabs),body:has(>header.top){
 background:radial-gradient(120% 60% at 50% -10%,#241c13 0%,transparent 55%),
  radial-gradient(90% 50% at 110% 110%,#1c1410 0%,transparent 60%),#0d0b09;
 overflow-x:hidden}
.filete-elementos{height:4px;background:linear-gradient(90deg,#b3121f 0 20%,#9aa0a8 20% 40%,#7b2ff7 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%)}
header.top{background:rgba(16,14,11,.92);border-bottom:1px solid #2e2a23}
.top-in{height:56px;padding:0 14px;gap:11px;max-width:980px}
.top-in .back{width:38px;height:38px;min-height:38px;border:1px solid #4a4133;
 border-radius:3px;background:#161310;color:#ece5d8;display:flex;
 align-items:center;justify-content:center;flex:none}
.logo{font-size:20px;font-weight:400;letter-spacing:.16em;line-height:1}
.logo b{color:#d9b877;font-weight:600}
.logo small{font-size:8px;letter-spacing:.34em;color:#a99d88;margin-top:4px}
.head-meta{font-size:9.5px;letter-spacing:.18em;color:#a99d88;line-height:1.6;white-space:nowrap}
.head-meta b{color:#d9b877}
.marca{position:fixed;right:-180px;top:90px;pointer-events:none;z-index:0}
main{position:relative;z-index:1;padding:16px 18px 84px}
body:has(>header.top) main{padding-top:16px}
.kicker{font-family:var(--d-rotulo);font-size:10.5px;font-weight:700;
 letter-spacing:.26em;text-transform:uppercase;color:#b08a4f;
 display:flex;align-items:center;gap:10px}
.kicker::after{content:"";flex:1;height:1px;
 background:linear-gradient(90deg,#4a4133,transparent)}
h2.sec.operacoes{font-size:38px;letter-spacing:.06em;line-height:1.02;
 text-transform:uppercase;margin-top:8px}
body:has(>header.top) h2.sec.operacoes::before{content:none}
.sinal{margin:10px 0 0}
.tabs{display:flex;gap:7px;margin-top:14px;padding:0;overflow-x:auto;
 scrollbar-width:none;max-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{flex:1 0 calc((100% - 14px)/3);height:42px;min-height:42px;padding:0 6px;
 display:flex;align-items:center;justify-content:center;gap:7px;
 border:1px solid #4a4133;border-radius:3px;background:#161310;color:#a99d88;
 font-family:var(--d-rotulo);font-size:11px;font-weight:700;
 letter-spacing:.1em;text-transform:uppercase;white-space:nowrap}
.tab.on{background:#f4efe4;border-color:#f4efe4;color:#1a1712}
.tab .n{border:1px solid currentColor;border-radius:2px;padding:0 5px;
 font-size:10px;line-height:15px;margin:0;min-width:0}
.stats{margin-top:14px;gap:10px;margin-bottom:0}
.stat{border:1px solid #2e2a23;border-top:3px solid #b08a4f;border-radius:4px;
 background:linear-gradient(165deg,#1d1914,#161310);padding:12px 14px 11px}
body:has(>header.top) .stat:nth-child(2){border-top-color:#d7263d}
body:has(>header.top) .stat:nth-child(3){border-top-color:#8b5cf6}
body:has(>header.top) .stat:nth-child(4){border-top-color:#3ddc74}
.stat .cod{color:#8d8172;letter-spacing:0}
.stat b{font-size:36px;line-height:1;display:block}
.stat span{font-size:10px;letter-spacing:.2em;color:#a99d88;margin-top:5px;line-height:1.2}
.card.switch-row{margin-top:12px;margin-bottom:0;border:1px solid #2e2a23;
 border-radius:4px;background:#161310;padding:13px 15px;gap:12px;box-shadow:none}
.switch-row .t{flex:1;min-width:0}
.switch-row .t b{font-size:15.5px;font-weight:600;line-height:1.25}
.switch-row .t small{font-size:12.5px;color:#a99d88;margin-top:2px;line-height:1.45;white-space:nowrap;letter-spacing:-.015em}
.sw{width:56px;height:31px}
.sw i{top:0;bottom:0;border-radius:16px}
.atalhos-card{margin-top:16px;border-color:#2e2a23}
.atalhos-card .cab{border-bottom-color:#4a4133;color:#d9b877}
body:has(>header.top) .atalhos-card .atalho{min-height:0;padding:11px 14px;
 gap:12px;font-weight:400;line-height:1.25}
body:has(>header.top) .atalhos-card .atalho .nm{color:#ece5d8;font-size:14.5px}
body:has(>header.top) .atalhos-card .atalho .st{color:#a99d88;border-color:#4a4133}
body:has(>header.top) .atalhos-card .atalho .st.ok{color:#7ee2a0;border-color:#2e7d4f}
.atalhos-card .atalho .seta{color:#d9b877}
.registro-nota{margin-top:11px;font-size:10.5px;letter-spacing:.08em;color:#8d8172}
.rodape{position:fixed;left:0;right:0;bottom:0;height:62px;z-index:40;
 background:rgba(16,14,11,.96);border-top:1px solid #2e2a23;display:flex}
.rodape a{flex:1;display:flex;flex-direction:column;align-items:center;
 justify-content:center;gap:3px;font-family:var(--d-rotulo);font-size:9px;
 font-weight:700;letter-spacing:.16em;text-transform:uppercase;
 color:#a99d88;text-decoration:none}
.rodape a.on{color:#d9b877}
.rodape svg{fill:none;stroke:currentColor;stroke-width:1.5;
 stroke-linecap:round;stroke-linejoin:round}
@media(min-width:720px){.rodape{display:none}main{padding-bottom:64px}}
</style></head>
<body>
<header class="top">
 <div class="filete-elementos" aria-hidden="true"></div>
 <div class="top-in">
  <a class="back" href="/" aria-label="Voltar pro site"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></a>
  <div class="logo">C.R.I.S<b>.</b><small>ARQUIVO DA ORDO REALITAS</small></div>
  <div class="head-meta">Painel admin<br><b>Sala de operações</b></div>
 </div>
 <nav class="tabs" id="tabs" aria-label="Seções do admin"></nav>
</header>
<div class="marca" aria-hidden="true"><svg width="380" height="380" viewBox="0 0 400 400" fill="none" stroke="#ece5d8" stroke-width="2" opacity="0.05"><polygon points="200,72 322,160 275,304 125,304 78,160"/><polygon points="200,72 275,304 78,160 322,160 125,304 200,72"/><circle cx="200" cy="200" r="46"/><circle cx="200" cy="200" r="150" stroke-dasharray="3 7"/><circle cx="200" cy="72" r="34"/><circle cx="322" cy="160" r="34"/><circle cx="275" cy="304" r="34"/><circle cx="125" cy="304" r="34"/><circle cx="78" cy="160" r="34"/></svg></div>
<main id="app"><div class="loading"><div class="spin"></div>Carregando o painel…</div></main>
<nav class="rodape" aria-label="Navegação"><a href="/"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 11l8-7 8 7M6 9.5V20h12V9.5"/></svg>Início</a><a href="/agentes"><svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c1-3.6 3.8-5.4 7-5.4s6 1.8 7 5.4"/></svg>Agentes</a><a href="/campanhas"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/></svg>Mesa</a><a href="/livros"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M5 4h13a1 1 0 0 1 1 1v15H6a1 1 0 0 1-1-1z"/><path d="M5 17a1 1 0 0 1 1-1h13"/></svg>Livros</a><a href="/" class="on"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu</a></nav>
<div id="toast" role="status"></div>
<script>
const app=document.getElementById('app');let S=null,V=null;
const TABS=[['resumo','Resumo'],['notificacoes','Avisos'],['usuarios','Usuários'],['livros','Livros'],['avisos','Tela inicial'],['config','Config'],['backup','Backup'],['conteudo','Conteúdo'],['registro','Registro']];
let TAB=(location.hash||'').replace('#','');
if(!TABS.some(t=>t[0]===TAB))TAB='resumo';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(p,b){const r=await fetch(p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||r.status);return j}
let toastT=null;
function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),3200)}
function counts(){return{notificacoes:S?S.notifications.length:0,usuarios:S?S.users.length:0,avisos:S?S.banners.length:0,conteudo:S?S.content.length:0}}
function renderTabs(){
 const c=counts();
 /* placeTabs move #tabs pra dentro de #app e render() troca o innerHTML
    do app: sem recriar, as abas somiam apos qualquer acao (QA v107) */
 let tabs=document.getElementById('tabs');
 if(!tabs){tabs=document.createElement('nav');tabs.className='tabs';tabs.id='tabs';
  tabs.setAttribute('aria-label','Seções do admin');app.parentNode.insertBefore(tabs,app)}
 tabs.innerHTML=TABS.map(([k,label])=>'<button type="button" class="tab'+(TAB===k?' on':'')+'" data-tab="'+k+'" onclick="setTab(\\''+k+'\\')">'+label+(c[k]?'<span class="n">'+c[k]+'</span>':'')+'</button>').join('');
}
function placeTabs(){
 const tabs=document.getElementById('tabs');
 const sinal=document.querySelector('[data-panel="resumo"] .sinal');
 if(TAB==='resumo'&&sinal)sinal.after(tabs);
 else if(app.firstChild)app.insertBefore(tabs,app.firstChild);
}
function setTab(k,scroll=true){
 TAB=k;renderTabs();placeTabs();
 document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('on',p.dataset.panel===k));
 history.replaceState(null,'','#'+k);
 const chip=document.querySelector('.tab[data-tab="'+k+'"]');
 if(chip)chip.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
 if(scroll)window.scrollTo({top:0,behavior:'smooth'});
}
window.addEventListener('hashchange',()=>{const k=(location.hash||'').replace('#','');if(TABS.some(t=>t[0]===k)&&k!==TAB)setTab(k)});
async function load(){
 const y=window.scrollY;
 try{S=await api('/api/admin/state');V=await api('/api/admin/homebrew-visibility').catch(()=>null);render();placeTabs();window.scrollTo(0,y)}
 catch(e){renderTabs();app.innerHTML='<div class="card denied"><div class="big">🔒</div><h2 class="sec">Acesso negado</h2><p class="sub">Entre com a conta admin no site primeiro, depois volte aqui.</p><a class="back" href="/">← Voltar pro site</a></div>'}
}
const CT_LABEL={characters:'Agente',campaigns:'Campanha',creatures:'Criatura',homebrewCreatures:'Criatura',homebrewPowers:'Poder',homebrewRituals:'Ritual',homebrewItems:'Item'};
const ACT_LABEL={'ban':'Banir','unban':'Desbanir','kick':'Derrubar sessão','rename':'Renomear','reset-password':'Resetar senha','delete-user':'Excluir conta','tier':'Mudar patente','registration':'Cadastro','notification':'Notificação','delete-notification':'Apagar notificação','banner':'Publicar aviso','delete-banner':'Apagar aviso','gate-password':'Senha do grupo','delete-content':'Apagar conteúdo','hide-book':'Esconder livro','show-book':'Mostrar livro','hide-homebrew':'Esconder elemento','show-homebrew':'Mostrar elemento','hide-type':'Esconder tipo (massa)','show-type':'Mostrar tipo (massa)','permissions':'Permissões','hide-element-user':'Esconder elemento (player)','show-element-user':'Mostrar elemento (player)','user-role':'Papel na mesa'};
function panel(k,inner){return '<section class="panel'+(TAB===k?' on':'')+'" data-panel="'+k+'">'+inner+'</section>'}
function head(t,sub){return '<h2 class="sec">'+t+'</h2><p class="sub">'+sub+'</p>'}
function render(){
 renderTabs();
 app.innerHTML=
 panel('resumo','<div class="kicker">Base da Ordo · Acesso restrito</div><h2 class="sec operacoes">Operações</h2><div class="sinal"><i></i>TRANSMISSÃO ESTÁVEL · CANAL 07 · '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'</div>'
  +'<div class="stats">'
  +'<div class="stat"><span class="cod">EV.01</span><b>'+S.users.length+'</b><span>Usuários</span></div>'
  +'<div class="stat"><span class="cod">EV.02</span><b>'+S.stats.characters+'</b><span>Agentes</span></div>'
  +'<div class="stat"><span class="cod">EV.03</span><b>'+S.stats.campaigns+'</b><span>Campanhas</span></div>'
  +'<div class="stat"><span class="cod">EV.04</span><b>'+S.stats.homebrews+'</b><span>Homebrews</span></div></div>'
  +'<div class="card switch-row"><div class="t"><b>Cadastro aberto</b><small>Contas novas podem se alistar no arquivo.</small></div>'
  +'<label class="sw"><input type="checkbox" id="reg" '+(S.registrationOpen?'checked':'')+'><i></i></label></div>'
  +'<div class="atalhos-card"><div class="cab"><span>Ordens de serviço</span><span>Estado</span></div><div class="atalhos">'
  +[['notificacoes','Mandar notificação','Pronto','ok','<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15zM10 21a2.2 2.2 0 0 0 4 0"/>'],['usuarios','Gerenciar usuários',S.users.length+' contas','','<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1-3.6 3.8-5.4 7-5.4s6 1.8 7 5.4"/>'],['livros','Visibilidade dos livros',(V&&V.books?V.books.length:0)+' títulos','','<path d="M5 4h13a1 1 0 0 1 1 1v15H6a1 1 0 0 1-1-1z"/><path d="M5 17a1 1 0 0 1 1-1h13"/>'],['config','Senha do grupo','Selada','','<path d="M12 3l7 2.5V11c0 5-3 8.5-7 10-4-1.5-7-5-7-10V5.5z"/>'],['backup','Baixar backup','Arquivo','','<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>']]
    .map(([k,l,st,ok,ic])=>'<button type="button" class="atalho" onclick="setTab(\\''+k+'\\')"><svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ic+'</svg><span class="nm">'+l+'</span><span class="st '+ok+'">'+st+'</span><span class="seta"><svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></span></button>').join('')
  +'</div></div><p class="registro-nota">Registro de operações · toda ação fica arquivada</p>')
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
  +'<div class="card switch-row"><div class="t"><b>Cadastro aberto</b><small>Contas novas podem se alistar no arquivo.</small></div>'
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
  +(S.content.map(c=>'<div class="row crow" data-s="'+esc((c.name+' '+c.path).toLowerCase())+'"><div class="grow"><span class="tag acento">'+esc(CT_LABEL[c.path.split('/')[0]]||c.path.split('/')[0])+'</span> <b>'+esc(c.name)+'</b><span class="when">'+esc(c.path)+'</span></div><button type="button" class="btn danger sm" onclick="delC(\\''+esc(c.path)+'\\')">Apagar</button></div>').join('')||'<p class="empty">Nada aqui.</p>')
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
 const tags=(u.isAdmin?'<span class="tag acento">Admin</span>':'')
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
 * PDFs são opt-in (conta nova nasce sem; marcar concede); o resto
 * nasce liberado e desmarcar nega só pra este player.
 * Esconder global (aba Livros) continua valendo por cima. */
var SEC_LABEL={'fichas':'Fichas','extras':'Extras','playtest':'Playtest','hqs':'HQs','guia-errata':'Guia & Errata'};
function permHtml(u){
 if(u.isAdmin) return '<p><small>Conta admin — sempre tem acesso a tudo.</small></p>';
 var p=u.permissions||{deniedBooks:[],deniedSections:[],pdfs:false,galerias:true,criarHomebrew:true};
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
 var deniedBooks=[],deniedSections=[],flags={pdfs:false,galerias:true,criarHomebrew:true};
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
