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
<link rel="preload" as="script" href="/__cris/shim.js?v=107">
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
/* v107 login */
/* ================================================================
   v107 FRENTE A — home + login + criacao + menu/drawer
   Mockups aprovados: proposta-home-simbolo-mobile, proposta-login,
   proposta-criacao, proposta-menu (com as restricoes: painel Mesa
   do Agente ATUAL mantido; barras medalhao/runas, icones atuais).
   Simbolo de atributos LITERAL: /assets/attributes-V37qZCrP.png
   (branco/transparente sobre preto; nunca recriado nem filtrado
   alem de brightness, igual ao bloco literal do fim do shim).

   INTEGRACAO (nao editar shim por esta frente):
   - App (home/criacao/menu): colar este CSS num <style
     id="cris-v107-a-css"> no fim do shim.js, DEPOIS do bloco do
     simbolo literal, e colar frente-a.js logo em seguida.
   - Login: a pagina /__cris/login (server/login.mjs) NAO carrega
     o shim (so preload). Colar a secao "LOGIN" deste arquivo no
     <style> de login.mjs (os seletores ja vem escopados em
     body:has(>.card>.filete-elementos), entao tambem podem ir
     inteiros pro shim sem vazar) e, se quiser as trocas de texto
     (Entrar na base etc.), incluir frente-a.js na pagina ou
     trocar os textos direto no login.mjs.
   Seletores conferidos no bundle/shim v106 (ver frente-a.js).
   ================================================================ */
:root{
  --a-ouro:#c19a5b; --a-ouro2:#a97f3f; --a-ouro-txt:#171310;
  --a-carimbo:#c65a5a;
}
/* botao dourado da proposta (CTA principal) */
html body .cris-v107-btn-ouro{
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  background-image:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  color:var(--a-ouro-txt)!important;border:1px solid var(--a-ouro)!important;
  border-radius:var(--d-raio,3px)!important;box-shadow:0 10px 28px rgba(0,0,0,.45)!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;text-decoration:none!important;
  display:inline-flex;align-items:center;justify-content:center;gap:.6rem;
  min-height:56px;padding:.9rem 1.4rem;box-sizing:border-box;cursor:pointer}
html body .cris-v107-btn-ouro:hover{filter:brightness(1.07)}
html body .cris-v107-btn-sec{
  background:var(--d-sup,#15120f)!important;color:var(--d-txt,#ece5d8)!important;
  border:1px solid var(--d-borda-interativa,#6b5f4c)!important;
  border-radius:var(--d-raio,3px)!important;box-shadow:none!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;text-decoration:none!important;
  display:inline-flex;align-items:center;justify-content:center;
  min-height:56px;padding:.9rem 1.4rem;box-sizing:border-box;cursor:pointer}
html body .cris-v107-btn-sec:hover{background:var(--d-sup2,#1b1813)!important}
/* carimbo de arquivo (vermelho, inclinado) */
html body .cris-v107-carimbo{
  display:inline-block;transform:rotate(-2deg);
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.66rem;font-weight:700;
  letter-spacing:.2em;text-transform:uppercase;color:var(--a-carimbo);
  border:1px solid rgba(166,61,52,.8);outline:1px solid rgba(166,61,52,.4);
  outline-offset:2px;border-radius:2px;padding:.28rem .6rem;
  background:rgba(13,11,9,.45);pointer-events:none;white-space:nowrap}

/* ================================================================
   TOPBAR MOBILE (home + criacao): hamburguer fixo ja existe
   (.open-header-button); a barra so da o fundo/marca/Entrar.
   ================================================================ */
html body #cris-v107-topbar{display:none}
@media (max-width:1022px){
  html body.cris-v107-com-topbar #cris-v107-topbar{
    display:flex;align-items:center;gap:.8rem;position:fixed;top:0;left:0;right:0;
    height:calc(64px + env(safe-area-inset-top));z-index:99990;
    padding:env(safe-area-inset-top) .9rem 0 4.4rem;box-sizing:border-box;
    background:rgba(16,14,11,.97);border-bottom:1px solid var(--d-linha,#2e2a23)}
  html body.cris-v107-com-topbar #cris-v107-topbar::after{
    content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;
    background:var(--d-filete-elementos,linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%));
    opacity:.85;pointer-events:none}
  html body #cris-v107-topbar .a-marca{flex:1;min-width:0;line-height:1.15}
  html body #cris-v107-topbar .a-marca b{
    font-family:var(--d-serif,Georgia,serif);font-weight:600;font-size:1.45rem;
    letter-spacing:.14em;color:var(--d-txt,#ece5d8)}
  html body #cris-v107-topbar .a-marca b i{font-style:normal;color:var(--a-ouro)}
  html body #cris-v107-topbar .a-marca small{
    display:block;font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.58rem;
    font-weight:600;letter-spacing:.3em;text-transform:uppercase;color:var(--d-mut,#a99d88);
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  html body #cris-v107-topbar .a-entrar{
    flex:0 0 auto;min-height:44px;display:inline-flex;align-items:center;
    padding:.55rem 1rem;border:1px solid var(--d-borda-interativa,#6b5f4c);
    border-radius:var(--d-raio,3px);color:var(--d-txt,#ece5d8)!important;
    background:var(--d-sup,#15120f);text-decoration:none!important;
    font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;
    letter-spacing:.14em;text-transform:uppercase;font-size:.82rem;line-height:1}
  /* hamburguer dentro da barra, sem caixa roxa antiga */
  html body.cris-v107-com-topbar .open-header-button{
    top:calc(9px + env(safe-area-inset-top))!important;left:.8rem!important;
    background:var(--d-sup,#15120f)!important;
    border:1px solid var(--d-linha2,#453d31)!important;border-radius:var(--d-raio,3px)!important}
  html body.cris-v107-com-topbar .open-header-img{
    filter:invert(.92) sepia(.18);width:22px;height:22px}
}

/* ================================================================
   HOME (.home-container>.home-margin>.content-side-container>
   .text-container>.title/.text/.button-container>.home-button)
   Marketing antigo fora (colunas ja escondidas na v102; some
   tambem o bloco Homebrew e o carrossel vazio): a home vira a
   proposta — hero + dossie com simbolo + atalhos.
   ================================================================ */
html body .home-container .carousel-container,
html body .home-container .home-margin > *:not(:first-child):not(.cris-v107-tiles){
  display:none!important}
html body .home-container .home-margin{
  width:min(1180px,100%)!important;margin:0 auto!important;
  padding:2.2rem 1.1rem 2.6rem!important;box-sizing:border-box}
html body .home-container .content-side-container{
  display:grid!important;grid-template-columns:1.02fr .98fr;gap:2.4rem;
  align-items:center;margin:0!important}
html body .home-container .img-container{display:none!important}
html body .home-container .text-container{margin:0!important}
html body .home-container .text-container::before{
  content:"Registro de agentes · Self-hosted";display:block;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.72rem;font-weight:700;
  letter-spacing:.26em;text-transform:uppercase;color:var(--a-ouro);margin-bottom:1rem}
html body .home-container .title{
  font-family:var(--d-serif,Georgia,serif)!important;font-weight:600;
  font-size:clamp(2.5rem,5.2vw,3.9rem)!important;line-height:1.08!important;
  letter-spacing:.01em;color:var(--d-txt,#ece5d8);margin:0 0 1.1rem!important}
html body .home-container .title em{color:var(--a-ouro);font-style:italic}
html body .home-container .title .underline{border-bottom:0!important}
html body .home-container .text{
  font-size:1.12rem!important;line-height:1.6!important;color:var(--d-mut,#a99d88);
  max-width:34ch;margin:0!important}
html body .home-container .button-container{
  display:flex!important;flex-wrap:wrap;gap:.8rem;margin:1.8rem 0 0!important;
  width:100%;box-sizing:border-box}
html body .home-container .home-button{
  width:auto!important;height:auto!important;min-height:56px;
  padding:.9rem 1.6rem!important;
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  background-image:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  color:var(--a-ouro-txt)!important;border:1px solid var(--a-ouro)!important;
  border-radius:var(--d-raio,3px)!important;box-shadow:0 10px 28px rgba(0,0,0,.45)!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif)!important;font-weight:700!important;
  letter-spacing:.14em;text-transform:uppercase;font-size:.95rem!important}
html body .home-container .home-button:hover{filter:brightness(1.07)}
/* dossie do agente (injetado pelo frente-a.js no lugar da foto) */
html body .cris-v107-dossie{
  background:var(--d-sup,#15120f);border:1px solid var(--d-linha2,#453d31);
  border-top:2px solid var(--a-ouro);border-radius:var(--d-raio-card,4px);
  box-shadow:var(--d-sombra-card,0 18px 44px rgba(0,0,0,.55));
  padding:1rem 1.1rem .9rem;box-sizing:border-box;min-width:0}
html body .cris-v107-dossie-topo{
  display:flex;justify-content:space-between;align-items:center;gap:.8rem;margin-bottom:.9rem}
html body .cris-v107-dossie-topo span{
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.72rem;font-weight:700;
  letter-spacing:.24em;text-transform:uppercase;color:var(--d-mut,#a99d88)}
html body .cris-v107-dossie-corpo{
  display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:1rem;
  background:#000;border:1px solid var(--d-linha,#2e2a23);
  border-radius:var(--d-raio,3px);padding:1rem 1rem 1.35rem;box-sizing:border-box}
html body .cris-v107-simbolo{position:relative;aspect-ratio:1/1;align-self:center}
html body .cris-v107-simbolo img{
  display:block;width:100%;height:100%;object-fit:contain;
  border:0!important;border-radius:0!important;box-shadow:none!important;
  background:transparent!important;
  filter:brightness(1.3) contrast(1.05)!important}
html body .cris-v107-simbolo b{
  position:absolute;transform:translate(-50%,-50%);color:#fff;
  font-family:var(--d-serif,Georgia,serif);font-weight:600;
  font-size:clamp(1.1rem,4.6vw,1.7rem);line-height:1;pointer-events:none}
html body .cris-v107-dossie-info{min-width:0;align-self:center}
html body .cris-v107-dossie-info h3{
  font-family:var(--d-serif,Georgia,serif);font-size:1.35rem;font-weight:600;
  color:var(--d-txt,#ece5d8);margin:0 0 .15rem;line-height:1.15}
html body .cris-v107-dossie-info p{margin:0 0 .4rem;color:var(--d-mut,#a99d88);font-size:.92rem}
/* barras do dossie: mesmo medalhao/runas/veias dos cards (v104),
   so compactas; icones vem de CrisBarrasFicha.TIPOS (os bons) */
html body .cris-v107-dossie .cris-barra-card{padding-left:2.9rem;margin:.95rem 0 .2rem}
html body .cris-v107-dossie .cris-medalhao-card{
  width:2.9rem!important;height:2.9rem!important;bottom:-.55rem!important}
html body .cris-v107-dossie .cris-medalhao-card > svg:not(.cris-runas){
  width:1.8rem;height:1.8rem}
html body .cris-v107-dossie .cris-barra-topo b{font-size:.82rem}
html body .cris-v107-dossie .cris-mini-barra{height:1.45rem!important}
html body .cris-v107-dossie-rodape{
  display:flex;justify-content:space-between;gap:1rem;margin-top:.8rem;
  color:var(--d-mut,#a99d88);font-size:.9rem}
html body .cris-v107-dossie-rodape span:last-child{
  font-family:var(--d-rotulo,'Barlow',sans-serif);letter-spacing:.14em;font-size:.78rem}
/* atalhos Agentes/Campanhas/Livros */
html body .cris-v107-tiles{
  display:grid;grid-template-columns:repeat(3,1fr);gap:.9rem;margin-top:1.4rem}
html body .cris-v107-tiles a{
  display:flex;flex-direction:column;align-items:center;gap:.55rem;
  padding:1.15rem .5rem 1rem;background:var(--d-sup,#15120f);
  border:1px solid var(--d-linha,#2e2a23);border-radius:var(--d-raio-card,4px);
  color:var(--d-mut,#a99d88)!important;text-decoration:none!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;font-size:.82rem;
  letter-spacing:.18em;text-transform:uppercase;box-sizing:border-box}
html body .cris-v107-tiles a:hover{border-color:var(--a-ouro);color:var(--d-txt,#ece5d8)!important}
html body .cris-v107-tiles svg{width:26px;height:26px;color:var(--a-ouro)}
@media (max-width:1022px){
  html body .home-container .home-margin{
    padding:calc(84px + env(safe-area-inset-top)) 1rem 2.2rem!important}
  html body .home-container .content-side-container{
    grid-template-columns:1fr;gap:1.6rem}
  html body .home-container .title{font-size:clamp(2.15rem,10.5vw,2.9rem)!important}
  html body .home-container .text{font-size:1.05rem!important;max-width:none}
  html body .home-container .button-container{flex-direction:column;flex-wrap:nowrap}
  html body .home-container .home-button,
  html body .home-container .cris-v107-btn-sec{width:100%!important}
  html body .cris-v107-dossie-corpo{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);
    gap:.7rem;padding:.8rem}
  html body .cris-v107-dossie-info h3{font-size:1.12rem}
  html body .cris-v107-tiles{gap:.6rem}
  html body .cris-v107-tiles a{font-size:.72rem;letter-spacing:.12em;padding:.95rem .25rem .85rem}
}

/* ================================================================
   LOGIN (server/login.mjs: body>.card>.filete-elementos+.logo+h1
   +p.sub+.carimbo+#accounts-box>.divider+.accounts>.account
   +form>label/input/.senha-row>.toggle-senha+button.primary)
   Escopado p/ poder morar no shim sem vazar pro app.
   ================================================================ */
html body:has(> .card > .filete-elementos){
  background:
    radial-gradient(90% 55% at 50% -8%,rgba(176,138,79,.1),transparent 62%),
    linear-gradient(rgba(13,11,9,.86),rgba(13,11,9,.86)),
    url("/assets/attributes-V37qZCrP.png") right -170px top -150px/460px no-repeat,
    var(--d-bg,#0d0b09)!important;
  background-blend-mode:normal,normal,soft-light,normal;
  padding-top:clamp(10px,3dvh,40px)}
html body:has(> .card > .filete-elementos)::after{
  content:"Ordo Realitas · Arquivo da Ordo";position:fixed;left:0;right:0;
  bottom:calc(10px + env(safe-area-inset-bottom));text-align:center;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.66rem;font-weight:600;
  letter-spacing:.3em;text-transform:uppercase;color:var(--d-faint,#9c8f7a);
  pointer-events:none}
html body:has(> .card > .filete-elementos) > .card{
  width:min(480px,94vw);overflow:visible;margin-top:1.4rem;
  border:1px solid var(--d-linha2,#453d31);border-top:2px solid var(--a-ouro);
  background:linear-gradient(180deg,#191510,var(--d-sup,#15120f))}
/* aba "Ficha de acesso" sobre a borda superior do card */
html body:has(> .card > .filete-elementos) > .card::after{
  content:"Ficha de acesso";position:absolute;top:-15px;left:18px;z-index:2;
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2));color:var(--a-ouro-txt);
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.68rem;font-weight:700;
  letter-spacing:.22em;text-transform:uppercase;padding:.34rem .7rem;
  border-radius:2px;pointer-events:none}
html body:has(> .card > .filete-elementos) .filete-elementos{
  position:fixed;top:0;left:0;right:0;height:4px;margin:0;z-index:3}
html body:has(> .card > .filete-elementos) .logo{
  width:84px;height:84px;margin:2px auto 4px}
html body:has(> .card > .filete-elementos) h1{
  font-size:2.5rem;letter-spacing:.22em;margin:0 0 2px;font-weight:600}
html body:has(> .card > .filete-elementos) h1::after{
  content:"Arquivo da Ordo Realitas";display:block;margin-top:.55rem;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.68rem;font-weight:700;
  letter-spacing:.34em;color:var(--a-ouro)}
html body:has(> .card > .filete-elementos) p.sub{font-size:.98rem;margin:.7rem 0 1rem}
html body:has(> .card > .filete-elementos) .carimbo{
  color:var(--a-carimbo);border-color:rgba(166,61,52,.85);
  outline-color:rgba(166,61,52,.45);transform:rotate(-2deg);
  background:rgba(13,11,9,.45);margin-bottom:1.5rem}
html body:has(> .card > .filete-elementos) .divider{
  display:flex;justify-content:space-between;align-items:baseline;gap:1rem;
  color:var(--d-mut,#a99d88);letter-spacing:.2em;margin-bottom:.6rem}
html body:has(> .card > .filete-elementos) #accounts-box .divider::after{
  content:"Reg. nº 001 · Base";color:var(--d-faint,#9c8f7a);
  letter-spacing:.18em;font-size:.66rem;white-space:nowrap}
html body:has(> .card > .filete-elementos) .account{
  min-height:64px;background:#100e0b;border-color:var(--d-linha2,#453d31);
  padding:.7rem .9rem;position:relative}
html body:has(> .card > .filete-elementos) .account .avatar{
  width:46px;height:46px;border-color:var(--a-ouro);color:var(--a-ouro);
  font-family:var(--d-serif,Georgia,serif);font-size:1.15rem;background:#000}
html body:has(> .card > .filete-elementos) .account[aria-pressed="true"]{
  border-color:var(--d-linha2,#453d31);background:#1a160f;
  box-shadow:inset 4px 0 0 var(--a-ouro)}
html body:has(> .card > .filete-elementos) .account[aria-pressed="true"]::after{
  content:"Selecionada";margin-left:auto;flex:0 0 auto;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.66rem;font-weight:700;
  letter-spacing:.2em;text-transform:uppercase;color:var(--a-ouro)}
html body:has(> .card > .filete-elementos) label{letter-spacing:.2em;margin-top:1.15rem}
html body:has(> .card > .filete-elementos) input{
  min-height:54px;background:#000;border-color:var(--d-linha2,#453d31);
  padding:.8rem 1rem}
html body:has(> .card > .filete-elementos) input:focus{
  outline:2px solid var(--a-ouro);outline-offset:1px}
html body:has(> .card > .filete-elementos) .toggle-senha{
  min-height:54px;background:var(--d-sup,#15120f);
  border:1px solid var(--d-borda-interativa,#6b5f4c);color:var(--d-txt,#ece5d8);
  letter-spacing:.14em;text-transform:uppercase;font-weight:700}
html body:has(> .card > .filete-elementos) .account-count{
  font-size:.88rem;line-height:1.55;color:var(--d-mut,#a99d88);margin-top:.8rem}
html body:has(> .card > .filete-elementos) button.primary{
  min-height:60px;margin-top:1.3rem;
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2));
  color:var(--a-ouro-txt);border:1px solid var(--a-ouro);
  letter-spacing:.18em;font-weight:700;box-shadow:0 12px 30px rgba(0,0,0,.5)}
html body:has(> .card > .filete-elementos) button.primary:hover{filter:brightness(1.07)}
html body:has(> .card > .filete-elementos) button.ghost:not(.toggle-senha){
  min-height:52px;letter-spacing:.12em;text-transform:uppercase}
@media (max-width:560px){
  html body:has(> .card > .filete-elementos) > .card{padding:22px 18px 24px}
  html body:has(> .card > .filete-elementos) h1{font-size:2.05rem}
}

/* ================================================================
   CRIACAO (/novo-agente: .stepper-container>div>.step-wrapper>
   .step-container>h2.title(.active)+.line; etapa atributos:
   .container>.text-container>p + .image-container>.att-image
   +input.input.str/.dex/.int/.con/.pre — simbolo literal ja
   vem grande do bloco no fim do shim; aqui so moldura/legenda)
   ================================================================ */
html body.cris-v107-criacao .stepper-container{
  display:grid!important;grid-template-columns:repeat(4,1fr);gap:.55rem;
  counter-reset:a-etapa;max-width:920px;margin:1.6rem auto 0!important;
  padding:0 1rem;box-sizing:border-box}
html body.cris-v107-criacao .stepper-container > div{
  counter-increment:a-etapa;cursor:pointer;min-width:0;
  background:var(--d-sup,#15120f);border:1px solid var(--d-linha,#2e2a23);
  border-radius:var(--d-raio,3px);padding:.65rem .4rem .6rem;text-align:center;
  box-sizing:border-box}
html body.cris-v107-criacao .stepper-container > div::before{
  content:"Etapa 0" counter(a-etapa);display:block;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.62rem;font-weight:700;
  letter-spacing:.22em;text-transform:uppercase;color:var(--d-faint,#9c8f7a);
  margin-bottom:.2rem}
html body.cris-v107-criacao .stepper-container .line{display:none!important}
html body.cris-v107-criacao .stepper-container .step-container{
  width:auto!important;height:auto!important;background:none!important;
  border:0!important;box-shadow:none!important}
html body.cris-v107-criacao .stepper-container .title{
  font-family:var(--d-rotulo,'Barlow',sans-serif)!important;font-size:.8rem!important;
  font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  color:var(--d-mut,#a99d88)!important;margin:0!important;line-height:1.25;
  border:0!important}
html body.cris-v107-criacao .stepper-container > div:has(.title.active){
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2));
  border-color:var(--a-ouro)}
html body.cris-v107-criacao .stepper-container > div:has(.title.active)::before{
  color:rgba(23,19,16,.72)}
html body.cris-v107-criacao .stepper-container .title.active{
  color:var(--a-ouro-txt)!important;border:0!important}
/* cabecalho da etapa (injetado) + moldura do conteudo */
html body .cris-v107-etapa-cabeca{
  max-width:920px;margin:0 auto;padding:0 1rem;box-sizing:border-box}
html body .cris-v107-etapa-caixa{
  border:1px solid var(--d-linha2,#453d31);border-top:2px solid var(--a-ouro);
  border-radius:var(--d-raio-card,4px);background:var(--d-sup,#15120f);
  padding:1.3rem 1.3rem 1.1rem;margin-top:.9rem}
html body .cris-v107-etapa-caixa .a-eyebrow{
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.7rem;font-weight:700;
  letter-spacing:.26em;text-transform:uppercase;color:var(--a-ouro);margin:0 0 .7rem}
html body .cris-v107-etapa-caixa h2{
  font-family:var(--d-serif,Georgia,serif);font-size:clamp(1.7rem,6vw,2.4rem);
  font-weight:600;line-height:1.12;color:var(--d-txt,#ece5d8);margin:0}
html body .cris-v107-etapa-caixa h2 em{color:var(--a-ouro);font-style:italic}
html body.cris-v107-criacao .container{
  max-width:920px;margin:0 auto;padding:0 1rem 1rem;box-sizing:border-box}
html body.cris-v107-criacao .container > .text-container p{
  color:var(--d-mut,#a99d88);font-size:1.02rem;line-height:1.6;max-width:62ch}
/* moldura do simbolo (sem mexer nas posicoes % dos valores) */
html body.cris-v107-criacao .image-container:has(> .att-image){
  border:1px solid var(--d-linha2,#453d31);border-radius:var(--d-raio,3px);
  margin-bottom:2.6rem!important}
html body.cris-v107-criacao .image-container:has(> .att-image)::after{
  content:"Símbolo clássico de atributos · Fig. 01";
  position:absolute;left:0;right:0;top:calc(100% + .55rem);
  display:flex;justify-content:space-between;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.68rem;font-weight:600;
  letter-spacing:.24em;text-transform:uppercase;color:var(--d-faint,#9c8f7a)}
/* contador antigo sai; entra a barra de pontos da proposta */
html body.cris-v107-criacao #cris-pontos-atributos{display:none!important}
html body .cris-v107-pontos{
  display:flex;align-items:center;gap:1rem;max-width:920px;
  margin:.4rem auto 1rem;padding:.85rem 1.1rem;box-sizing:border-box;
  border:1px dashed var(--d-linha2,#453d31);border-radius:var(--d-raio,3px);
  background:var(--d-sup,#15120f)}
html body .cris-v107-pontos span{
  flex:1;font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.74rem;
  font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--d-mut,#a99d88)}
html body .cris-v107-pontos .a-dots{display:flex;gap:.45rem}
html body .cris-v107-pontos .a-dots i{
  width:17px;height:17px;border-radius:50%;border:1px solid var(--d-linha2,#453d31);
  background:transparent}
html body .cris-v107-pontos .a-dots i.on{background:var(--a-ouro);border-color:var(--a-ouro)}
html body .cris-v107-pontos b{
  font-family:var(--d-serif,Georgia,serif);font-size:1.25rem;color:var(--a-ouro);
  font-variant-numeric:tabular-nums}
html body .cris-v107-pontos.a-erro{border-color:var(--d-perigo,#a63d34)}
html body .cris-v107-pontos.a-erro b{color:var(--a-carimbo)}
/* linhas AGI/FOR/INT/PRE/VIG com -/+ (injetadas, sincronizam
   com os inputs do simbolo) */
html body .cris-v107-attrs{
  max-width:920px;margin:0 auto 1rem;border:1px solid var(--d-linha,#2e2a23);
  border-radius:var(--d-raio-card,4px);background:var(--d-sup,#15120f);
  overflow:hidden;box-sizing:border-box}
html body .cris-v107-attr{
  display:flex;align-items:center;gap:.9rem;padding:.7rem 1.1rem;
  border-top:1px solid var(--d-linha,#2e2a23)}
html body .cris-v107-attr:first-child{border-top:0}
html body .cris-v107-attr > b{
  font-family:var(--d-rotulo,'Barlow',sans-serif);letter-spacing:.18em;
  color:var(--a-ouro);font-size:.85rem;width:2.6rem;flex:0 0 auto}
html body .cris-v107-attr .a-nome{flex:1;min-width:0;color:var(--d-txt,#ece5d8);font-size:1.02rem}
html body .cris-v107-attr .a-nome small{color:var(--d-faint,#9c8f7a);margin-left:.5rem;font-size:.85rem}
html body .cris-v107-attr button{
  width:44px;height:44px;flex:0 0 auto;border-radius:50%;
  background:transparent;border:1px solid var(--d-borda-interativa,#6b5f4c);
  color:var(--d-txt,#ece5d8);font-size:1.25rem;line-height:1;cursor:pointer}
html body .cris-v107-attr button:hover{border-color:var(--a-ouro);color:var(--a-ouro)}
html body .cris-v107-attr button:disabled{opacity:.32;cursor:default}
html body .cris-v107-attr output{
  width:1.6rem;text-align:center;font-family:var(--d-serif,Georgia,serif);
  font-size:1.35rem;color:var(--d-txt,#ece5d8);font-variant-numeric:tabular-nums}
html body .cris-v107-continuar{
  display:flex;width:min(920px,calc(100% - 2rem));margin:0 auto 2.4rem}
html body .cris-v107-continuar[hidden]{display:none!important}
/* origem/classe/toques finais no mesmo dossie */
html body.cris-v107-criacao .card-gray{
  background:var(--d-sup,#15120f)!important;border:1px solid var(--d-linha,#2e2a23)!important;
  border-radius:var(--d-raio-card,4px)!important;box-shadow:none!important}
html body.cris-v107-criacao .card-gray:hover{border-color:var(--a-ouro)!important}
html body.cris-v107-criacao .card-gray .title,
html body.cris-v107-criacao .classes-container .title,
html body.cris-v107-criacao .background-container .title{
  font-family:var(--d-serif,Georgia,serif)!important;color:var(--d-txt,#ece5d8)!important}
html body.cris-v107-criacao .button-primary,
html body.cris-v107-criacao .finish-button,
html body.cris-v107-criacao .mundano-button{
  background:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  background-image:linear-gradient(180deg,var(--a-ouro),var(--a-ouro2))!important;
  color:var(--a-ouro-txt)!important;border:1px solid var(--a-ouro)!important;
  border-radius:var(--d-raio,3px)!important;box-shadow:none!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;
  letter-spacing:.12em;text-transform:uppercase;min-height:50px}
html body.cris-v107-criacao .input-primary,
html body.cris-v107-criacao .textarea{
  background:#000!important;border:1px solid var(--d-linha2,#453d31)!important;
  border-radius:var(--d-raio,3px)!important;color:var(--d-txt,#ece5d8)!important}
@media (max-width:1022px){
  html body.cris-v107-criacao .stepper-container{
    margin-top:calc(78px + env(safe-area-inset-top))!important;gap:.4rem;padding:0 .8rem}
  html body.cris-v107-criacao .stepper-container .title{font-size:.68rem!important;letter-spacing:.08em}
  html body .cris-v107-etapa-cabeca{padding:0 .8rem}
  html body.cris-v107-criacao .container{padding:0 .8rem 1rem}
  html body .cris-v107-attr{gap:.55rem;padding:.65rem .8rem}
  html body .cris-v107-attr .a-nome small{display:none}
}

/* ================================================================
   MENU / DRAWER
   Mobile: .header(fixo)>.header-row(.close-header-button+
   .user-button/.login-button)+.logo+.nav-container
   (.cris-drawer-id+#cris-painel-agente+.nav-link...)+
   .icon-links-container+.header-line
   Desktop: .header>.header-content>.logo+.nav-container+
   .nav-end-container(.login-button / avatar+.dropdown-container)
   Painel Mesa do Agente ATUAL mantido (linhas Continuar PV /
   Ultima campanha / Mesa Virtual); so pele + barra PV medalhao.
   ================================================================ */
/* desktop: marca com subtitulo + Entrar emoldurado */
html body .header-content .logo{width:auto!important;flex:0 0 auto}
html body .header-content .nav-container{gap:1.15rem!important}
html body .header-content .nav-link{font-size:.84rem!important}
html body .header-content .logo .cris-v107-logo-sub{
  display:block;font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.56rem;
  font-weight:600;letter-spacing:.3em;text-transform:uppercase;
  color:var(--d-mut,#a99d88);margin-left:.7rem;white-space:nowrap}
html body .header-content .login-button{
  background:transparent!important;background-image:none!important;
  color:var(--d-txt,#ece5d8)!important;
  border:1px solid var(--d-borda-interativa,#6b5f4c)!important;
  border-radius:var(--d-raio,3px)!important;box-shadow:none!important;
  font-family:var(--d-rotulo,'Barlow',sans-serif);font-weight:700;
  letter-spacing:.16em;text-transform:uppercase;min-height:46px;padding:.6rem 1.2rem!important}
html body .header-content .login-button:hover{border-color:var(--a-ouro)!important}
html body .header-content .nav-link{position:relative}
html body .header-content .nav-link.link-border{border-bottom:2px solid var(--a-ouro)}
/* icones/numeros injetados so aparecem no drawer */
html body .nav-link .cris-v107-nav-icone,
html body .nav-link .cris-v107-nav-num{display:none}
@media (max-width:1022px){
  html body .header:has(> .nav-container){
    width:min(21.5rem,88vw)!important;box-sizing:border-box;
    overflow-y:auto;overscroll-behavior:contain;
    background:
      linear-gradient(rgba(16,14,11,.972),rgba(16,14,11,.972)),
      url("/assets/attributes-V37qZCrP.png") 9.5rem 46%/340px no-repeat,
      #100e0b!important;
    border-right:1px solid var(--d-linha2,#453d31);
    padding:calc(.9rem + env(safe-area-inset-top)) 1rem calc(1rem + env(safe-area-inset-bottom))!important}
  html body .header:has(> .nav-container)::before{
    content:"";position:absolute;top:0;left:0;right:0;height:4px;
    background:var(--d-filete-elementos,linear-gradient(90deg,#b3232f 0 20%,#9aa0a8 20% 40%,#7a5aa6 40% 60%,#c9a227 60% 80%,#4f8f86 80% 100%));
    opacity:.9;pointer-events:none}
  html body .header:has(> .nav-container) .logo,
  html body .header:has(> .nav-container) .header-line{display:none!important}
  /* fechar (X) em caixa, no canto; avatar duplicado some */
  html body .header:has(> .nav-container) .header-row{
    position:absolute;top:calc(.9rem + env(safe-area-inset-top));right:1rem;
    margin:0!important;z-index:3}
  html body .header:has(> .nav-container) .header-row .user-button,
  html body .header:has(> .nav-container) .header-row .login-button,
  html body .header:has(> .nav-container) .header-row .dropdown-container{display:none!important}
  html body .header:has(> .nav-container) .close-header-button{
    width:46px;height:46px;display:grid;place-items:center;
    background:var(--d-sup,#15120f)!important;
    border:1px solid var(--d-linha2,#453d31)!important;
    border-radius:var(--d-raio,3px)!important;box-shadow:none!important;padding:0!important}
  html body .header:has(> .nav-container) .close-header-button img{
    width:20px!important;height:20px!important;filter:invert(.92) sepia(.18)}
  /* identidade: avatar com anel dourado, nome serifado, patente ouro */
  html body .header .cris-drawer-id{
    padding:.2rem 3.6rem .9rem .1rem!important;margin:0!important;
    border:0!important;border-bottom:1px solid var(--d-linha,#2e2a23)!important;
    background:transparent!important;gap:.85rem}
  html body .header .cris-drawer-id img{
    width:58px!important;height:58px!important;border-radius:50%!important;
    border:2px solid var(--a-ouro)!important;background:#000;object-fit:cover}
  html body .header .cris-drawer-id b{
    font-family:var(--d-serif,Georgia,serif);font-size:1.32rem;font-weight:600;
    color:var(--d-txt,#ece5d8);line-height:1.15}
  html body .header .cris-drawer-id small{
    color:var(--a-ouro)!important;font-family:var(--d-rotulo,'Barlow',sans-serif);
    font-size:.68rem!important;font-weight:700;letter-spacing:.22em;
    text-transform:uppercase;margin-top:.25rem}
  /* links numerados com icone, ativo com barra dourada */
  html body .header .nav-container{gap:.1rem!important;margin-top:.55rem}
  /* patente continua oculta (v102) mesmo com o flex dos links */
  html body .header .nav-container .nav-link[href="/__cris/patente"]{display:none!important}
  html body .header .nav-container .nav-link{
    display:flex!important;align-items:center;gap:.95rem;min-height:48px;
    padding:.6rem .7rem!important;box-sizing:border-box;
    border:0!important;border-left:3px solid transparent!important;
    border-radius:var(--d-raio,3px);
    font-family:var(--d-rotulo,'Barlow',sans-serif)!important;font-size:1rem!important;
    font-weight:700;letter-spacing:.16em;text-transform:uppercase;
    color:var(--d-txt,#ece5d8)!important}
  html body .header .nav-container .nav-link:hover,
  html body .header .nav-container .nav-link:active{background:var(--d-sup2,#1b1813)}
  html body .header .nav-container .nav-link.link-border{
    background:linear-gradient(90deg,rgba(193,154,91,.18),rgba(193,154,91,.03));
    border-left-color:var(--a-ouro)!important}
  html body .nav-link .cris-v107-nav-icone{
    display:inline-flex;flex:0 0 auto;color:var(--a-ouro)}
  html body .nav-link .cris-v107-nav-icone svg{width:23px;height:23px}
  html body .nav-link .cris-v107-nav-txt{flex:1;min-width:0;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  html body .nav-link .cris-v107-nav-num{
    display:inline-block;flex:0 0 auto;color:var(--d-faint,#9c8f7a);
    font-size:.72rem;font-weight:600;letter-spacing:.14em;
    font-variant-numeric:tabular-nums}
  /* rodape do drawer: filete + assinatura (sociais saem da vista) */
  html body .header .icon-links-container{
    position:static!important;margin-top:1.1rem;padding-top:.9rem;
    border-top:1px solid var(--d-linha,#2e2a23);justify-content:flex-start}
  html body .header .icon-links-container .link{display:none!important}
  html body .header .icon-links-container::before{
    content:"C.R.I.S. · Arquivo da Ordo Realitas";
    font-family:var(--d-rotulo,'Barlow',sans-serif);font-size:.62rem;font-weight:600;
    letter-spacing:.26em;text-transform:uppercase;color:var(--d-faint,#9c8f7a)}
}
/* painel Mesa do Agente (atual) — pele da proposta */
html body .cris-painel-menu{
  border-color:var(--d-linha2,#453d31)!important;border-top:2px solid var(--a-ouro)!important;
  background:linear-gradient(180deg,#191510,var(--d-sup,#15120f))!important}
html body .cris-mesa-rotulo{letter-spacing:.22em;color:var(--a-ouro)!important}
html body .cris-mesa-rotulo b{color:var(--d-mut,#a99d88)!important}
html body .cris-mesa-linha{min-height:52px}
html body .cris-mesa-icone{
  border-radius:50%!important;border-color:var(--a-ouro)!important;
  background:#000!important;color:var(--a-ouro)!important;
  font-family:var(--d-serif,Georgia,serif)}
html body .cris-mesa-txt strong{font-size:1.05rem}
html body .cris-mesa-seta{color:var(--a-ouro)}
/* PV do Continuar vira barra medalhao/runas (icone VIDA atual,
   de CrisBarrasFicha.TIPOS) — o dado e a linha nao mudam */
html body .cris-mesa-pv.cris-v107-pv-barra{
  position:relative;display:inline-flex;align-items:center;flex:0 0 auto;
  width:7.2rem;height:1.5rem;margin-left:.2rem}
html body .cris-v107-pv-medalhao{
  position:absolute;left:0;z-index:3;width:2.15rem;height:2.15rem;border-radius:50%;
  display:flex;align-items:center;justify-content:center;pointer-events:none;
  border:2px solid rgba(255,255,255,.92);
  box-shadow:0 5px 14px rgba(0,0,0,.65),inset 0 0 10px rgba(0,0,0,.45)}
html body .cris-v107-pv-medalhao > svg:not(.cris-runas){width:1.35rem;height:1.35rem}
html body .cris-v107-pv-medalhao .cris-runas{
  inset:-.42rem;width:calc(100% + .84rem);height:calc(100% + .84rem)}
html body .cris-v107-pv-trilho{
  position:relative;flex:1;height:1.5rem;margin-left:1.35rem;overflow:hidden;
  border:1px solid rgba(255,255,255,.45);border-radius:4px;
  background:linear-gradient(180deg,#26262e,#141419);
  box-shadow:inset 0 3px 8px rgba(0,0,0,.8)}
html body .cris-v107-pv-trilho i{
  display:block;height:100%;
  box-shadow:inset 0 3px 5px rgba(255,255,255,.3),inset 0 -5px 8px rgba(0,0,0,.45)}
html body .cris-v107-pv-trilho b{
  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  color:#fff;font-size:.8rem;font-weight:800;letter-spacing:.05em;padding-left:1.15rem;
  font-variant-numeric:tabular-nums;text-shadow:0 1px 3px #000,0 0 6px rgba(0,0,0,.85)}
/* se alguma frente por barras de card dentro do painel, elas ja
   nascem medalhao/runas; aqui so o tamanho de drawer */
html body .cris-painel-menu .cris-barra-card{padding-left:2.9rem;margin:.9rem .9rem .3rem}
html body .cris-painel-menu .cris-medalhao-card{
  width:2.9rem!important;height:2.9rem!important;bottom:-.55rem!important}
@media (max-width:420px){
  html body .cris-mesa-pv.cris-v107-pv-barra{width:6.2rem}
}
@media (min-width:1023px){
  html body .home-container .button-container{flex-wrap:nowrap}
  html body .home-container .home-button,
  html body .home-container .cris-v107-btn-sec{flex:1 1 0;white-space:nowrap}
}
@media (max-width:560px){
  html body .cris-v107-pontos{gap:.7rem;padding:.8rem .9rem}
  html body .cris-v107-pontos span{font-size:.66rem;letter-spacing:.16em}
  html body .cris-v107-pontos .a-dots i{width:15px;height:15px}
}
@media (prefers-reduced-motion:reduce){
  html body .cris-v107-btn-ouro,html body .home-container .home-button{transition:none}
}

/* v107 correcao A2 — login LITERAL a proposta-login aprovada:
   hero 262px sobre medo-banner + sigilo, pasta com aba, campos
   48px, conta selecionada, rodape com glifos. */
html body:has(> .card > .filete-elementos){
  padding:0 0 64px;background:#0d0b09!important;background-image:none!important;
  align-items:flex-start}
html body:has(> .card > .filete-elementos)::before{
  content:"";position:absolute;top:4px;left:0;right:0;height:262px;
  pointer-events:none;
  background:
    radial-gradient(340px 190px at 50% 30%,rgba(176,138,79,.16),transparent 68%),
    linear-gradient(180deg,rgba(13,11,9,.25),rgba(13,11,9,.72) 62%,#0d0b09),
    url("/img/medo-banner.webp") center 38%/cover}
html body:has(> .card > .filete-elementos)::after{
  content:"";position:fixed;inset:0;left:0;right:0;bottom:0;top:0;
  text-align:left;pointer-events:none;opacity:.5;mix-blend-mode:overlay;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .06 0'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E")}
html body:has(> .card > .filete-elementos) > .card{
  width:min(480px,calc(100vw - 36px));margin:268px 18px 0;
  padding:20px 18px 18px;overflow:visible;
  background:linear-gradient(180deg,#1b1813,#15120f);
  border:1px solid #453d31;border-top:2px solid #b08a4f;border-radius:4px;
  box-shadow:0 18px 40px rgba(0,0,0,.55)}
html body:has(> .card > .filete-elementos) > .card::before{display:none}
html body:has(> .card > .filete-elementos) > .card::after{
  content:"Ficha de acesso";top:-13px;left:16px;background:#b08a4f;
  color:#171310;font-size:9.5px;letter-spacing:.2em;
  padding:4px 10px 3px;border-radius:2px 2px 0 0}
html body:has(> .card > .filete-elementos) .filete-elementos{
  position:fixed;top:0;left:0;right:0;height:4px;margin:0;z-index:3;
  background:linear-gradient(90deg,#c1272f 0 20%,#8a8f94 20% 40%,#8b4dff 40% 60%,#c9a227 60% 80%,#f4f1e8 80% 100%)}
/* hero: marca/titulo/sub/carimbo fora da pasta, sobre o banner */
html body:has(> .card > .filete-elementos) .logo{
  position:absolute;top:-234px;left:50%;transform:translateX(-50%);
  width:76px;height:76px;margin:0;z-index:2;
  filter:brightness(0) invert(.93) sepia(.18)}
html body:has(> .card > .filete-elementos) h1{
  position:absolute;top:-152px;left:0;right:0;z-index:2;
  font-size:41px;font-weight:600;letter-spacing:.22em;margin:0 0 0 8px;
  color:#ece5d8;text-shadow:0 2px 18px rgba(0,0,0,.8);text-transform:none}
html body:has(> .card > .filete-elementos) h1 b{color:#b08a4f;font-weight:600}
html body:has(> .card > .filete-elementos) h1::after{
  content:"Arquivo da Ordo Realitas";display:block;margin-top:7px;
  font-family:Barlow,sans-serif;font-size:10.5px;font-weight:700;
  letter-spacing:.3em;text-transform:uppercase;color:#a99d88}
html body:has(> .card > .filete-elementos) p.sub{
  position:absolute;top:-72px;left:0;right:0;z-index:2;margin:0;
  font-size:13.5px;color:#cfc4ae;text-align:center}
html body:has(> .card > .filete-elementos) .carimbo{
  position:absolute;top:-42px;left:50%;z-index:2;margin:0;
  transform:translateX(-50%) rotate(-2.5deg);
  font-size:10px;letter-spacing:.24em;color:#e8a49b;
  border:1.5px solid rgba(193,39,47,.75);
  outline:1px solid rgba(193,39,47,.35);outline-offset:3px;
  padding:5px 11px 4px;background:rgba(90,10,14,.22)}
/* sigilo da proposta atras do titulo, a direita */
html body:has(> .card > .filete-elementos) .sigilo-hero{
  position:absolute;top:-364px;right:-118px;width:340px;height:340px;
  color:#b08a4f;opacity:.26;pointer-events:none;z-index:1}
/* pasta: conta / campos / CTA literais */
html body:has(> .card > .filete-elementos) .divider{
  font-size:10.5px;letter-spacing:.2em;color:#a99d88;margin:2px 0 7px}
html body:has(> .card > .filete-elementos) #accounts-box .divider::after{
  content:"Reg. nº 001 · Base";font-family:'Courier New',monospace;
  font-size:10px;letter-spacing:.14em;color:#9c8f7a;text-transform:uppercase}
html body:has(> .card > .filete-elementos) #acc-search{display:none}
html body:has(> .card > .filete-elementos) .accounts{margin-bottom:0}
html body:has(> .card > .filete-elementos) .account{
  height:56px;min-height:56px;padding:0 12px;gap:12px;
  background:rgba(176,138,79,.07);border:1px solid #453d31;
  border-left:3px solid #b08a4f;border-radius:3px}
html body:has(> .card > .filete-elementos) .account .avatar{
  width:38px;height:38px;border:1px solid #6b5f4c;color:#b08a4f;
  font-family:Georgia,serif;font-size:17px;background:#0a0908}
html body:has(> .card > .filete-elementos) .account b{font-size:15px;font-weight:600}
html body:has(> .card > .filete-elementos) .account small{font-size:12px;color:#a99d88}
html body:has(> .card > .filete-elementos) .account small::after{content:" · registrado"}
html body:has(> .card > .filete-elementos) .ok{
  margin-top:10px;text-align:center;font-size:12.5px;color:#a99d88}
html body:has(> .card > .filete-elementos) .account[aria-pressed="true"]{
  background:rgba(176,138,79,.07);box-shadow:none}
html body:has(> .card > .filete-elementos) .account[aria-pressed="true"]::after{
  content:"Selecionada";font-size:9.5px;letter-spacing:.18em;color:#b08a4f}
html body:has(> .card > .filete-elementos) label{
  font-size:10.5px;letter-spacing:.2em;color:#a99d88;margin:15px 0 7px}
html body:has(> .card > .filete-elementos) input{
  height:48px;min-height:48px;padding:0 14px;font-size:15px;
  background:#0a0908;border:1px solid #453d31;border-radius:3px}
html body:has(> .card > .filete-elementos) input::placeholder{color:#7d7260}
html body:has(> .card > .filete-elementos) .senha-row{gap:10px}
html body:has(> .card > .filete-elementos) .toggle-senha{
  width:86px;height:48px;min-height:48px;padding:0;
  background:#1b1813;border:1px solid #6b5f4c;color:#ece5d8;
  font-size:12px;letter-spacing:.1em}
html body:has(> .card > .filete-elementos) .account-count{
  margin-top:12px;font-size:12.5px;line-height:1.5;color:#a99d88}
html body:has(> .card > .filete-elementos) .account-count b{color:#cfc4ae;font-weight:600}
html body:has(> .card > .filete-elementos) button.primary{
  height:54px;min-height:54px;margin-top:16px;
  background:linear-gradient(180deg,#c09a5c,#b08a4f);color:#171310;
  border:none;border-radius:3px;font-size:14.5px;letter-spacing:.16em;
  box-shadow:0 8px 22px rgba(176,138,79,.22)}
html body:has(> .card > .filete-elementos) .rodape-login{
  position:absolute;left:0;right:0;bottom:-42px;
  display:flex;align-items:center;justify-content:space-between;
  white-space:nowrap;font-family:'Courier New',monospace;font-size:9.5px;
  letter-spacing:.1em;color:#9c8f7a;text-transform:uppercase}
html body:has(> .card > .filete-elementos) .rodape-login .glifos{
  display:flex;gap:13px;align-items:center}
html body:has(> .card > .filete-elementos) .rodape-login .glifos svg{
  width:15px;height:15px}
@media (max-width:560px){
  html body:has(> .card > .filete-elementos) > .card{padding:20px 18px 18px}
  html body:has(> .card > .filete-elementos) h1{font-size:41px}
}
/* v107 correcao grupo A — fidelidade proposta-login: o sigilo
   vazando a direita expandia o layout viewport mobile (489px)
   e encolhia a tela inteira; clip no body + sigilo na posicao
   exata da proposta (right:-118px do viewport, nao do card). */
html:has(body > .card > .filete-elementos){overflow-x:clip}
html body:has(> .card > .filete-elementos){overflow-x:clip}
html body:has(> .card > .filete-elementos) .sigilo-hero{right:-137px}
html body:has(> .card > .filete-elementos) .logo{top:-236px}
html body:has(> .card > .filete-elementos) .divider,
html body:has(> .card > .filete-elementos) label,
html body:has(> .card > .filete-elementos) .account b,
html body:has(> .card > .filete-elementos) .account small{line-height:1.2}
html body:has(> .card > .filete-elementos) #acc-count:empty{display:none}
</style>
</head>
<body>
<div class="card"><div class="filete-elementos" aria-hidden="true"></div>${body}</div>
<script>window.CRIS_API_KEY = ${JSON.stringify(config.apiKey)};</script>
<script src="/__cris/login-client.js"></script>
<script>${script}</script>
<script>/* ================================================================
   v107 FRENTE A — home + login + criacao + menu/drawer (JS)
   Par do frente-a.css. Colar no fim do shim.js DEPOIS do bloco
   do simbolo literal e do <style id="cris-v107-a-css"> com o
   frente-a.css. Na pagina de login (server/login.mjs, que nao
   carrega o shim) este arquivo e opcional: so troca textos.

   Seletores reais conferidos (bundle + shim v106):
   - Home: .home-container>.home-margin>.content-side-container>
     .text-container>.title/.text/.button-container>button.home-button
     (texto estatico do Vue; clique continua do bundle)
   - Header desktop: .header>.header-content>.logo(.cris-icon+
     .cris-text)+.nav-container>.nav-link+.nav-end-container>
     button.button-primary.login-button ("LOGIN")
   - Drawer mobile: .header>.header-row(.close-header-button+
     .user-button/.login-button)+.logo+.nav-container
     (.cris-drawer-id, #cris-painel-agente.cris-painel-menu,
     .nav-link Agentes/Campanhas/Ameacas/Homebrew/Livros[shim]/
     Buscar[shim]/Patente[oculto v102])+.icon-links-container
   - Painel Mesa do Agente (v104, MANTIDO): .cris-mesa-rotulo +
     a.cris-mesa-linha>.cris-mesa-icone+.cris-mesa-txt(small+
     strong)+.cris-mesa-pv("PV 11/17")+.cris-mesa-seta
   - Criacao: .stepper-container>div(onClick do Vue)>.step-wrapper>
     .step-container>h2.title(.active); etapa 1: .container>
     .text-container>p + .image-container>img.att-image+
     input.input.str/.dex/.int/.con/.pre (onBlur do Vue)
   - Login: body>.card>.filete-elementos+img.logo+h1+p.sub+
     .carimbo+#accounts-box(.divider+.accounts>button.account)+
     form#form>label+input#email/#name/#password+.senha-row>
     button#toggle-password+button.primary
   - Barras: window.CrisBarrasFicha.TIPOS (icones bons atuais) +
     .cris-runas/#cris-runas-circulo (v104) + classes
     .cris-barra-card/.cris-medalhao-card/.cris-mini-barra (v104)
   - Simbolo literal: /assets/attributes-V37qZCrP.png
   ================================================================ */
(function () {
  'use strict';
  if (window.__crisV107A) return;
  window.__crisV107A = true;

  var SIMBOLO = window.CRIS_V107_SIMBOLO || '/assets/attributes-V37qZCrP.png';
  var RUNAS = '<svg class="cris-runas" viewBox="0 0 100 100" aria-hidden="true"><text>' +
    '<textPath href="#cris-runas-circulo" textLength="274" lengthAdjust="spacingAndGlyphs">' +
    'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ</textPath></text></svg>';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function garantirRunasDef() {
    if (document.getElementById('cris-runas-circulo')) return;
    var d = document.createElement('div');
    d.id = 'cris-runas-def';
    d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
      '<path id="cris-runas-circulo" d="M50,50 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs></svg>';
    (document.body || document.documentElement).appendChild(d);
  }
  /* barra medalhao/runas igual a dos cards (v104), reusando TIPOS */
  function barraHtml(atual, max, tipo, rotulo) {
    var F = (window.CrisBarrasFicha && window.CrisBarrasFicha.TIPOS[tipo]) ||
      { cor: '#9e1420', cor2: '#c1272d', icone: '' };
    var pct = max > 0 ? Math.max(0, Math.min(100, atual / max * 100)) : 0;
    return '<div class="cris-barra-card" data-tipo="' + esc(tipo) + '">' +
      '<div class="cris-barra-topo"><b>' + esc(rotulo || tipo) + '</b></div>' +
      '<span class="cris-medalhao-card" style="background:radial-gradient(circle at 38% 30%,' +
        F.cor2 + ',' + F.cor + ' 72%)">' + RUNAS + F.icone + '</span>' +
      '<div class="cris-mini-barra" role="meter" aria-label="' + esc(tipo) + ' ' +
        atual + ' de ' + max + '">' +
      '<i style="width:' + pct + '%;background:linear-gradient(180deg,' + F.cor2 + ',' +
        F.cor + ' 55%,' + F.cor + ')"></i>' +
      '<span class="cris-barra-valor"><span class="cris-seta" aria-hidden="true">&lsaquo;</span>' +
      '<b>' + atual + '/' + max + '</b>' +
      '<span class="cris-seta" aria-hidden="true">&rsaquo;</span></span></div></div>';
  }

  /* sessao (so p/ rotulo Entrar/Minha ficha; falha = deslogado) */
  var sessao = undefined;
  function buscarSessao() {
    if (sessao !== undefined) return;
    sessao = null;
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { sessao = d && d.user ? d.user : null; tick(); })
      .catch(function () { sessao = null; });
  }

  /* ---------- topbar mobile (home + criacao) ---------- */
  function topbar() {
    var rota = location.pathname === '/' || /^\\\/novo-agente/.test(location.pathname);
    document.body.classList.toggle('cris-v107-com-topbar', rota);
    var bar = document.getElementById('cris-v107-topbar');
    if (!rota) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'cris-v107-topbar';
      bar.innerHTML = '<div class="a-marca"><b>C.R.I.S<i>.</i></b>' +
        '<small>Arquivo da Ordo Realitas</small></div>' +
        '<a class="a-entrar" href="/__cris/login">Entrar</a>';
      document.body.appendChild(bar);
    }
    var a = bar.querySelector('.a-entrar');
    if (sessao) { a.textContent = 'Minha ficha'; a.setAttribute('href', '/agentes'); }
    else { a.textContent = 'Entrar'; a.setAttribute('href', '/__cris/login'); }
  }

  /* ---------- home ---------- */
  function home() {
    if (location.pathname !== '/') return;
    var hero = document.querySelector('.home-container .home-margin > .content-side-container');
    if (!hero) return;
    var titulo = hero.querySelector('.text-container .title');
    if (titulo && !titulo.dataset.v107) {
      titulo.dataset.v107 = '1';
      titulo.innerHTML = 'Sua ficha, no <em>arquivo</em> da Ordo.';
    }
    var texto = hero.querySelector('.text-container .text');
    if (texto && !texto.dataset.v107) {
      texto.dataset.v107 = '1';
      texto.textContent = 'Crie o agente, acompanhe vida, sanidade e esforço — ' +
        'e entre na mesa com a campanha.';
    }
    var botoes = hero.querySelector('.button-container');
    var criar = botoes && botoes.querySelector('.home-button');
    if (criar && !criar.dataset.v107) {
      criar.dataset.v107 = '1';
      criar.textContent = 'Criar ficha →';
    }
    if (botoes && !botoes.querySelector('.cris-v107-btn-sec')) {
      var sec = document.createElement('a');
      sec.className = 'cris-v107-btn-sec';
      sec.textContent = 'Acessar minha ficha';
      sec.href = sessao ? '/agentes' : '/__cris/login';
      botoes.appendChild(sec);
    } else if (botoes && sessao) {
      botoes.querySelector('.cris-v107-btn-sec').href = '/agentes';
    }
    /* dossie com o simbolo literal (exemplo da proposta aprovada) */
    if (!hero.querySelector('.cris-v107-dossie')) {
      garantirRunasDef();
      var dossie = document.createElement('section');
      dossie.className = 'cris-v107-dossie';
      dossie.setAttribute('aria-label', 'Exemplo de dossiê do agente');
      dossie.innerHTML =
        '<div class="cris-v107-dossie-topo"><span>Dossiê do agente</span>' +
        '<span class="cris-v107-carimbo">Arquivo · Ordo</span></div>' +
        '<div class="cris-v107-dossie-corpo">' +
          '<div class="cris-v107-simbolo">' +
            '<img src="' + esc(SIMBOLO) + '" alt="Símbolo clássico de atributos">' +
            '<b style="left:50%;top:18.5%">3</b>' +   /* AGI (dex) */
            '<b style="left:22.5%;top:39%">2</b>' +   /* FOR (str) */
            '<b style="left:77.5%;top:39%">2</b>' +   /* INT */
            '<b style="left:32%;top:73.5%">1</b>' +   /* PRE */
            '<b style="left:68%;top:73.5%">3</b>' +   /* VIG (con) */
          '</div>' +
          '<div class="cris-v107-dossie-info"><h3>Helena Vasques</h3>' +
            '<p>Ocultista · NEX 50%</p>' +
            barraHtml(11, 17, 'VIDA') +
            barraHtml(14, 16, 'SANIDADE', 'SAN') +
            barraHtml(3, 5, 'ESFORÇO', 'PE') +
          '</div>' +
        '</div>' +
        '<div class="cris-v107-dossie-rodape"><span>Símbolo clássico de atributos</span>' +
        '<span>Fig. 01</span></div>';
      hero.appendChild(dossie);
    }
    /* atalhos */
    var margem = document.querySelector('.home-container .home-margin');
    if (margem && !margem.querySelector('.cris-v107-tiles')) {
      var ico = function (d) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
          'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
          'aria-hidden="true">' + d + '</svg>';
      };
      var tiles = document.createElement('nav');
      tiles.className = 'cris-v107-tiles';
      tiles.setAttribute('aria-label', 'Atalhos do arquivo');
      tiles.innerHTML =
        '<a href="/agentes">' + ico('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.4-3.4 4-5 7-5s5.6 1.6 7 5"/>') + 'Agentes</a>' +
        '<a href="/campanhas">' + ico('<path d="M5 21V4"/><path d="M5 5h12l-2.5 3.5L17 12H5"/>') + 'Campanhas</a>' +
        '<a href="/livros">' + ico('<path d="M6 3h13v18H6z"/><path d="M6 3v18M10 7h5M10 11h5"/>') + 'Livros</a>';
      margem.appendChild(tiles);
    }
  }

  /* ---------- menu/drawer: icones + numeros, Entrar, subtitulo ---------- */
  var ICONES_NAV = [
    [/^agentes/i, '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.4-3.4 4-5 7-5s5.6 1.6 7 5"/>'],
    [/^campanhas/i, '<path d="M5 21V4"/><path d="M5 5h12l-2.5 3.5L17 12H5"/>'],
    [/^amea/i, '<path d="M12 3a7 7 0 0 1 7 7c0 2.8-1.6 4.6-3.4 5.6V19H8.4v-3.4C6.6 14.6 5 12.8 5 10a7 7 0 0 1 7-7z"/><circle cx="9.2" cy="10.5" r="1.1"/><circle cx="14.8" cy="10.5" r="1.1"/><path d="M10.5 19v-2M13.5 19v-2"/>'],
    [/^homebrew/i, '<path d="M4 5c2.6 1.2 5.3 1.8 8 1.8S17.4 6.2 20 5c.3 5.4-1.2 10.6-4.4 13.2-1 .8-2.2 1.3-3.6 1.3s-2.6-.5-3.6-1.3C5.2 15.6 3.7 10.4 4 5z"/><path d="M8 11.5c.8-.7 1.9-.7 2.7 0M13.3 11.5c.8-.7 1.9-.7 2.7 0M9.5 16c1.6.9 3.4.9 5 0"/>'],
    [/^livros/i, '<path d="M6 3h13v18H6z"/><path d="M6 3v18M10 7h5M10 11h5"/>'],
    [/^blog/i, '<path d="M4 5h13v14H4z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 13h7M7 17h4"/>'],
    [/^patente/i, '<circle cx="12" cy="14.5" r="5"/><path d="M8.8 10.5 5.5 3h4.4L12 7l2.1-4h4.4l-3.3 7.5"/><path d="m12 11.8 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/>'],
    [/^buscar/i, '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.8-3.8"/>']
  ];
  function menu() {
    document.querySelectorAll('.login-button').forEach(function (b) {
      if (/login/i.test(b.textContent)) b.textContent = 'Entrar';
    });
    var logo = document.querySelector('.header-content .logo');
    if (logo && !logo.querySelector('.cris-v107-logo-sub')) {
      var sub = document.createElement('span');
      sub.className = 'cris-v107-logo-sub';
      sub.textContent = 'Arquivo da Ordo Realitas';
      logo.appendChild(sub);
    }
    document.querySelectorAll('.header .nav-container').forEach(function (nav) {
      var n = 0;
      nav.querySelectorAll(':scope > .nav-link').forEach(function (link) {
        var visivel = link.offsetParent !== null ||
          getComputedStyle(link).display !== 'none';
        if (!link.dataset.v107) {
          var rotulo = (link.textContent || '').trim();
          var icone = '';
          for (var i = 0; i < ICONES_NAV.length; i++) {
            if (ICONES_NAV[i][0].test(rotulo)) { icone = ICONES_NAV[i][1]; break; }
          }
          link.dataset.v107 = '1';
          link.innerHTML =
            '<span class="cris-v107-nav-icone" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
              'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
              icone + '</svg></span>' +
            '<span class="cris-v107-nav-txt">' + esc(rotulo) + '</span>' +
            '<span class="cris-v107-nav-num" aria-hidden="true"></span>';
        }
        if (visivel) {
          n++;
          var num = link.querySelector('.cris-v107-nav-num');
          var txt = (n < 10 ? '0' : '') + n;
          if (num && num.textContent !== txt) num.textContent = txt;
        }
      });
    });
    /* PV do painel atual vira barra medalhao/runas (icone VIDA) */
    document.querySelectorAll('#cris-painel-agente .cris-mesa-pv:not(.cris-v107-pv-barra)')
      .forEach(function (pv) {
        var m = (pv.textContent || '').match(/PV\\s*(\\d+)\\s*\\/\\s*(\\d+)/i);
        if (!m) return;
        garantirRunasDef();
        var atual = Number(m[1]), max = Number(m[2]);
        var F = (window.CrisBarrasFicha && window.CrisBarrasFicha.TIPOS['VIDA']) ||
          { cor: '#9e1420', cor2: '#c1272d', icone: '' };
        var pct = max > 0 ? Math.max(0, Math.min(100, atual / max * 100)) : 0;
        pv.classList.add('cris-v107-pv-barra');
        pv.setAttribute('role', 'meter');
        pv.setAttribute('aria-label', 'PV ' + atual + ' de ' + max);
        pv.innerHTML =
          '<span class="cris-v107-pv-medalhao" style="background:radial-gradient(' +
            'circle at 38% 30%,' + F.cor2 + ',' + F.cor + ' 72%)">' +
            RUNAS + F.icone + '</span>' +
          '<span class="cris-v107-pv-trilho"><i style="width:' + pct +
            '%;background:linear-gradient(180deg,' + F.cor2 + ',' + F.cor +
            ' 55%,' + F.cor + ')"></i><b>' + atual + ' / ' + max + '</b></span>';
      });
  }

  /* ---------- criacao ---------- */
  var ETAPAS = {
    'atributos': ['Recrutamento · Novo agente', 'Assine com os seus <em>atributos</em>'],
    'origem': ['Recrutamento · Novo agente', 'De onde você <em>veio</em>'],
    'classe': ['Recrutamento · Novo agente', 'Escolha seu <em>treinamento</em>'],
    'toques finais': ['Recrutamento · Novo agente', 'Os <em>toques finais</em> da ficha']
  };
  var ATRIBUTOS = [
    ['dex', 'AGI', 'Agilidade', 'defesa · reflexo'],
    ['str', 'FOR', 'Força', 'dano · carga'],
    ['int', 'INT', 'Intelecto', 'perícias · rituais'],
    ['pre', 'PRE', 'Presença', 'esforço'],
    ['con', 'VIG', 'Vigor', 'vida · fôlego']
  ];
  function inputAttr(chave) {
    return document.querySelector('.image-container > input.input.' + chave);
  }
  function ajustarAttr(chave, delta) {
    var input = inputAttr(chave);
    if (!input) return;
    var valor = Math.max(0, Math.min(3, (Number(input.value) || 0) + delta));
    input.value = valor;
    /* o Vue escuta onBlur (valueAsNumber); disparar p/ sincronizar */
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    criacao();
  }
  function criacao() {
    var ativa = /^\\\/novo-agente/.test(location.pathname);
    document.body.classList.toggle('cris-v107-criacao', ativa);
    if (!ativa) return;
    var stepper = document.querySelector('.stepper-container');
    if (!stepper) return;
    var titulos = Array.prototype.map.call(
      stepper.querySelectorAll('.title'),
      function (t) { return (t.textContent || '').trim(); });
    var idxAtiva = 0;
    stepper.querySelectorAll('.title').forEach(function (t, i) {
      if (t.classList.contains('active')) idxAtiva = i;
    });
    var chaveEtapa = (titulos[idxAtiva] || 'atributos').toLowerCase();
    /* cabecalho da etapa logo abaixo do stepper */
    var cabeca = document.querySelector('.cris-v107-etapa-cabeca');
    if (!cabeca) {
      cabeca = document.createElement('div');
      cabeca.className = 'cris-v107-etapa-cabeca';
      cabeca.innerHTML = '<div class="cris-v107-etapa-caixa">' +
        '<p class="a-eyebrow"></p><h2></h2></div>';
      stepper.parentElement.insertBefore(cabeca, stepper.nextSibling);
    }
    var info = ETAPAS[chaveEtapa] || ETAPAS.atributos;
    var eyebrow = cabeca.querySelector('.a-eyebrow');
    var h2 = cabeca.querySelector('h2');
    if (eyebrow.textContent !== info[0]) eyebrow.textContent = info[0];
    if (h2.dataset.v107 !== chaveEtapa) { h2.dataset.v107 = chaveEtapa; h2.innerHTML = info[1]; }
    /* continuar -> clica na proxima etapa do stepper (handler do Vue) */
    var continuar = document.querySelector('.cris-v107-continuar');
    if (!continuar) {
      continuar = document.createElement('button');
      continuar.type = 'button';
      continuar.className = 'cris-v107-btn-ouro cris-v107-continuar';
      continuar.addEventListener('click', function () {
        var passos = document.querySelectorAll('.stepper-container > div');
        var atual = 0;
        document.querySelectorAll('.stepper-container .title').forEach(function (t, i) {
          if (t.classList.contains('active')) atual = i;
        });
        if (passos[atual + 1]) {
          passos[atual + 1].click();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
      stepper.parentElement.appendChild(continuar);
    }
    if (idxAtiva < titulos.length - 1) {
      continuar.hidden = false;
      continuar.textContent = 'Continuar · ' + titulos[idxAtiva + 1] + ' →';
    } else {
      continuar.hidden = true;
    }
    /* etapa atributos: pontos + linhas -/+ */
    var temSimbolo = !!document.querySelector('.image-container > .att-image');
    var pontos = document.querySelector('.cris-v107-pontos');
    var attrs = document.querySelector('.cris-v107-attrs');
    if (!temSimbolo) {
      if (pontos) pontos.remove();
      if (attrs) attrs.remove();
      return;
    }
    var soma = 0;
    ATRIBUTOS.forEach(function (a) {
      var input = inputAttr(a[0]);
      soma += input ? (Number(input.value) || 0) : 0;
    });
    var distribuidos = Math.max(0, Math.min(4, soma - 5));
    if (!pontos) {
      pontos = document.createElement('div');
      pontos.className = 'cris-v107-pontos';
      pontos.innerHTML = '<span>Pontos distribuídos</span>' +
        '<span class="a-dots"><i></i><i></i><i></i><i></i></span><b></b>';
      var container = document.querySelector('.container');
      if (container && container.parentElement) {
        container.parentElement.insertBefore(pontos, container.nextSibling);
      }
    }
    pontos.querySelectorAll('.a-dots i').forEach(function (dot, i) {
      dot.classList.toggle('on', i < distribuidos);
    });
    pontos.querySelector('b').textContent = distribuidos + '/4';
    pontos.classList.toggle('a-erro', soma > 9);
    pontos.setAttribute('aria-label',
      'Pontos de atributo distribuídos: ' + distribuidos + ' de 4' +
      (soma > 9 ? ' (acima do limite)' : ''));
    if (!attrs) {
      attrs = document.createElement('div');
      attrs.className = 'cris-v107-attrs';
      attrs.innerHTML = ATRIBUTOS.map(function (a) {
        return '<div class="cris-v107-attr" data-attr="' + a[0] + '">' +
          '<b>' + a[1] + '</b>' +
          '<span class="a-nome">' + a[2] + '<small>' + a[3] + '</small></span>' +
          '<button type="button" data-delta="-1" aria-label="Diminuir ' + a[2] + '">−</button>' +
          '<output aria-label="' + a[2] + '">1</output>' +
          '<button type="button" data-delta="1" aria-label="Aumentar ' + a[2] + '">+</button>' +
          '</div>';
      }).join('');
      attrs.addEventListener('click', function (ev) {
        var btn = ev.target.closest && ev.target.closest('button[data-delta]');
        if (!btn || btn.disabled) return;
        var linha = btn.closest('.cris-v107-attr');
        ajustarAttr(linha.dataset.attr, Number(btn.dataset.delta));
      });
      pontos.parentElement.insertBefore(attrs, pontos.nextSibling);
    }
    attrs.querySelectorAll('.cris-v107-attr').forEach(function (linha) {
      var input = inputAttr(linha.dataset.attr);
      var valor = input ? (Number(input.value) || 0) : 0;
      linha.querySelector('output').textContent = valor;
      linha.querySelector('[data-delta="-1"]').disabled = valor <= 0;
      linha.querySelector('[data-delta="1"]').disabled = valor >= 3;
    });
  }

  /* ---------- login (textos; pele fica no frente-a.css) ---------- */
  function login() {
    var card = document.querySelector('body > .card > .filete-elementos');
    if (!card) return;
    var primaria = document.querySelector('button.primary');
    if (primaria && /entrar/i.test(primaria.textContent) &&
        !/base/i.test(primaria.textContent)) {
      primaria.textContent = 'Entrar na base →';
    }
    var divider = document.querySelector('#accounts-box .divider');
    if (divider && /contas neste servidor/i.test(divider.textContent)) {
      divider.textContent = 'Conta neste servidor';
    }
    var sub = document.querySelector('p.sub');
    if (sub && /central de registro/i.test(sub.textContent)) {
      sub.textContent = 'Entre com sua conta de agente da Ordem.';
    }
    var carimbo = document.querySelector('.carimbo');
    if (carimbo && /acesso restrito/i.test(carimbo.textContent)) {
      carimbo.textContent = 'Acesso restrito';
    }
    var rotuloNome = document.querySelector('label[for="name"]');
    if (rotuloNome && !/opcional/i.test(rotuloNome.textContent)) {
      rotuloNome.textContent = 'Nome do agente (opcional)';
    }
    var nome = document.getElementById('name');
    if (nome && nome.placeholder === 'Opcional') {
      nome.placeholder = 'Como consta no arquivo';
    }
  }

  function tick() {
    if (!document.body) return;
    buscarSessao();
    topbar();
    home();
    menu();
    criacao();
    login();
  }
  setInterval(tick, 800);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tick);
  } else {
    tick();
  }
})();
</script></body>
</html>`;
}

export function renderLoginPage(req, res, url) {
  const google = !!config.googleClientId;
  const body = `
  <svg class="sigilo-hero" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true"><circle cx="100" cy="100" r="62"/><circle cx="100" cy="100" r="54"/><polygon points="100,38 159,81 136,150 64,150 41,81"/><polygon points="100,38 136,150 41,81 159,81 64,150"/><circle cx="100" cy="38" r="17"/><circle cx="159" cy="81" r="17"/><circle cx="136" cy="150" r="17"/><circle cx="64" cy="150" r="17"/><circle cx="41" cy="81" r="17"/></svg>
  <img class="logo" src="/icon-192.png" alt="">
  <h1>C.R.I.S<b>.</b></h1>
  <p class="sub">Entre com sua conta de agente da Ordem.</p>
  <div class="carimbo" aria-hidden="true">Acesso restrito</div>
  <div id="accounts-box" style="display:none">
    <div class="divider" style="margin-top:0">Conta neste servidor</div>
    <label class="sr-only" for="acc-search">Buscar conta pelo nome do agente</label>
    <input id="acc-search" type="search" placeholder="Buscar conta pelo nome do agente" autocomplete="off">
    <div class="accounts" id="accounts"></div>
    <div class="account-count" id="acc-count"></div>
  </div>
  ${google ? `<button class="ghost" id="google">Entrar com Google</button><div class="divider">ou</div>` : ''}
  <form id="form">
    <label for="email">E-mail</label>
    <input id="email" type="email" autocomplete="email" placeholder="agente@ordem.com">
    <label for="name">Nome do agente (opcional)</label>
    <input id="name" type="text" maxlength="60" placeholder="Como consta no arquivo">
    <label for="password">Senha da conta</label>
    <div class="senha-row">
      <input id="password" type="password" autocomplete="current-password" placeholder="Sua senha">
      <button type="button" id="toggle-password" class="ghost toggle-senha" aria-pressed="false">Mostrar</button>
    </div>
    <p class="account-count"><b>Primeira vez nesta conta?</b> A senha digitada vira a senha dela. Depois, só entra com ela.</p>
    <button class="primary" type="submit">Entrar na base →</button>
  </form>
  <div class="error" id="error" role="status" aria-live="polite"></div>
  <div class="rodape-login"><span>Ordo Realitas</span><span class="glifos"><span style="color:#d7263d"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v13M12 8l-4.5-3.5M12 8l4.5-3.5M12 13l-5-3M12 13l5-3M7 21h10"/></svg></span><span style="color:#9aa0a8"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21V11M12 11a4.5 4.5 0 1 1 4.5-4.5A3.2 3.2 0 1 0 13.3 9.7a2 2 0 1 1 2-2"/></svg></span><span style="color:#a78bfa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l5 9 3-5M20 4l-5 9-3-5M7 20l5-7 5 7"/></svg></span><span style="color:#c9a227"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 2.5v2M12 19.5v2"/></svg></span><span style="color:#7fc4b8"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19a8 8 0 1 1 11.5-6.5"/><circle cx="19" cy="6" r="2.4"/><circle cx="12" cy="12" r="1.6"/></svg></span></span><span>v107</span></div>`;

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
        /* v107 grupo A: sem hint abaixo do CTA (proposta-login nao
           tem; o selo "Selecionada" ja indica a conta) */
        errorEl.className = 'error';
        errorEl.textContent = '';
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
