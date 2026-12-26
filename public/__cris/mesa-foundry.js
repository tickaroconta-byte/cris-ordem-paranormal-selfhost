/* ===== Mesa Virtual nível Foundry (80) =====
   Grid+snap, régua, ping, desenho, névoa de guerra, iluminação,
   barras Vida/Sanidade/Esforço ligadas à ficha, condições e áudio ambiente.
   Estado sincronizado em mesaExtras/<campanha>.foundry (polling).
   Overlay em coordenadas do mapa: canvas filho de .map-img herda o zoom. */
(function () {
  'use strict';
  var CONDICOES = [
    ['caido', '⬇', 'Caído'], ['sangrando', '🩸', 'Sangrando'], ['aterrorizado', '😱', 'Aterrorizado'],
    ['envenenado', '☠', 'Envenenado'], ['inconsciente', '💤', 'Inconsciente'], ['cego', '🙈', 'Cego'],
    ['agarrado', '✊', 'Agarrado'], ['queimando', '🔥', 'Queimando'], ['congelado', '❄', 'Congelado'],
    ['invisivel', '👻', 'Invisível'], ['protegido', '🛡', 'Protegido'], ['morrendo', '💀', 'Morrendo']
  ];

  /* ícones próprios traço rabiscado branco (inspirado ficha Ordem, sem copiar arte) */
  if (!document.getElementById('cf-rabisco-def')) {
    var defs = document.createElement('div'); defs.id = 'cf-rabisco-def';
    defs.innerHTML = '<svg width="0" height="0" style="position:absolute"><defs><filter id="cf-rabisco"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.7"/></filter></defs></svg>';
    (document.body || document.documentElement).appendChild(defs);
  }
  function icone(nome, tam) {
    var paths = {
      mover: '<path d="M12.3 3.1 20.8 8l-.4 9.2-8.1 4.6-8.6-5 .3-8.7z"/><path d="M12.3 3.1 11.7 12l9.1-4M11.7 12l8.7 5.2M11.7 12l.6 9.8M4 8.1l7.7 3.9"/>',
      regua: '<path d="M3.6 16.8 16.9 3.4l3.7 3.5L7.2 20.5l-3.6-3.7z"/><path d="M7.9 13.1l2.3 2.1M10.8 10.1l2.2 2.2M13.9 7l2.2 2.2M5.6 15.4l1.4 1.5"/>',
      ping: '<path d="M12.2 21.4c-3.9-3.6-6.7-6.9-6.4-10.8.3-3.9 3.1-6.6 6.6-6.3 3.4.3 5.9 3.2 5.6 6.8-.3 3.7-3.1 6.8-5.8 10.3z"/><circle cx="12.1" cy="10.6" r="2.5"/><circle cx="12.1" cy="10.6" r=".7" fill="currentColor"/>',
      desenho: '<path d="M4.6 19.6c1.2-4.3 6.4-10.2 11.8-14.8l3.1-2.4-2.2 3.4C12.8 11.3 8.3 16.4 4.6 19.6z"/><path d="M4.6 19.6c2.8.4 5.4-.7 7.6-3M14.2 7.7l2.3 2.1M3.8 20.8c3 .6 6.5.2 9.4-1.4" opacity=".65"/>',
      nevoa: '<path d="M6.8 10.2a4.2 4.2 0 1 1 1-8.2 5.6 5.6 0 0 1 10.6 2.6 3.9 3.9 0 0 1-1.6 7.2H8.2"/><path d="M4.7 15.8c3.5-.7 7.5.6 11.2-.2M7.6 19.7c3.2-.6 6.4.5 9.6-.1" opacity=".8"/>',
      luz: '<path d="M12.2 2.4c1.7 2.7 3.6 4.7 3.4 7.1-.2 2.1-1.7 3.5-3.6 3.4-1.8-.1-3.2-1.6-3.1-3.7.1-2.3 1.8-4.2 3.3-6.8z"/><path d="M12.1 8.6c.7 1 .9 1.7.3 2.5-.5.7-1.5.6-1.9-.2-.4-.8.6-1.5 1.6-2.3z"/><path d="M9.1 15.4h6.1l-.8 5.6H9.8l-.7-5.6zM5 21.2h14.2"/>',
      mesa: '<path d="M12.2 2.8 20.9 7.7l-.3 9.4-8.2 4.8-8.7-5.1.4-8.9z"/><path d="M12.2 2.8l-.6 9.3 9.3-4.4M11.6 12.1l9 5M11.6 12.1l.8 9.8M4.1 7.9l7.5 4.2"/>',
      caido: '<path d="M12.3 3.6v13.2M5.8 11.7l6.4 6.3 6.2-6.5M4.8 21.2h14.5"/><path d="M8.5 6.5l7.3-.4" opacity=".6"/>',
      sangrando: '<path d="M12.2 2.8c2.9 4.6 6.1 8.1 5.9 11.2-.2 3.6-2.8 6-6.1 5.9-3.2-.1-5.7-2.7-5.5-6.2.2-3.2 3-6.6 5.7-10.9z"/><path d="M9.4 14.6c.3 1.9 1.6 3.1 3.4 3.2" opacity=".75"/>',
      aterrorizado: '<path d="M2.2 12.1c2.4-3.9 5.8-6 9.9-5.9 4 .1 7.3 2.3 9.7 6-2.5 3.8-5.9 5.9-9.9 5.8-4-.1-7.2-2.3-9.7-5.9z"/><circle cx="12.1" cy="12.1" r="3.1"/><circle cx="12.1" cy="12.1" r=".8" fill="currentColor"/><path d="M5 5.6l1.8 1.6M19.2 5.4l-1.7 1.8" opacity=".7"/>',
      envenenado: '<path d="M12.1 3.8c3.5-.2 6.2 2.5 6.1 6-.1 3-1.9 5.1-4.2 5.9l.1 3.1h-3.9l.1-3.2C8 14.7 6.1 12.6 6 9.7c-.1-3.4 2.7-6.1 6.1-5.9z"/><circle cx="9.5" cy="10.1" r="1" fill="currentColor"/><circle cx="14.7" cy="10" r="1" fill="currentColor"/><path d="M10.4 19.2v2M13.8 19.2v2"/>',
      inconsciente: '<path d="M20.3 14.2A8.2 8.2 0 1 1 9.8 3.7a6.6 6.6 0 0 0 10.5 10.5z"/><path d="M17.5 4.2l2.8-.2-2.7 2.8 2.9.1" opacity=".8"/>',
      cego: '<path d="M2.3 12.2c2.4-3.9 5.8-6 9.9-5.9 2 .1 3.9.7 5.5 1.8M21.8 12.1c-2.5 3.8-5.9 5.9-9.9 5.8-2 0-3.9-.6-5.5-1.7"/><path d="M4.1 3.8 20.2 20.4M5.6 3.6l14.6 15" opacity=".85"/>',
      agarrado: '<path d="M7.2 11.2V6.1a2 2 0 1 1 4 .2v4.6V4.2a2 2 0 1 1 4 .1v6.6V6.2a2 2 0 1 1 4 .1v7.8c-.1 4-3.2 7-7.1 6.9h-.9c-2.6-.1-4.9-1.6-6.1-4.1L2.6 12a2 2 0 0 1 3.5-1.9l1.1 2.1z"/>',
      queimando: '<path d="M12.3 2.8c.9 4.1-4.2 6.1-4.1 10.2.1 2.7 2 4.7 4.6 4.6 2.5-.1 4.4-2.1 4.3-4.7-.1-2-1.1-3.6-2.1-5.1-.3 1.3-1 2.1-2.1 2.6.3-2.6-.1-5.3-.6-7.6z"/><path d="M12.4 21.2c-3.4.2-6.6-.1-9.5-.8M21.2 20.4c-2.9.7-5.9 1-8.8.8" opacity=".6"/>',
      congelado: '<path d="M12.2 2.2v19.7M4.2 6.2l15.7 11.7M20.1 6.1 4.3 18M12.2 2.2 10.1 5.1m2.1-2.9 2.1 3M12.2 21.9l-2.1-2.9m2.1 2.9 2.1-3"/>',
      invisivel: '<path d="M12.2 3.9c4.6-.2 8.2 3.4 8.1 8.1-.1 4.6-3.8 8.2-8.4 8.1-4.5-.1-8-3.7-7.9-8.3.1-4.5 3.7-8 8.2-7.9z" stroke-dasharray="3.2 2.6"/><circle cx="12.1" cy="12.1" r="1.5" fill="currentColor"/>',
      protegido: '<path d="M12.2 2.9l7.1 2.9-.2 6.1c-.2 4.5-3.2 7.6-7 9.2-3.9-1.6-6.8-4.8-6.9-9.3l.1-6z"/><path d="M8.9 12.1l2.2 2.1 4.1-4.3"/>',
      morrendo: '<path d="M12.2 2.8v14.4M6.8 8.1h10.5M7.9 21.2h8.4M9.1 17.4h6.1"/><path d="M5.4 5.2c2.2.8 4.5 1.2 6.8 1.1" opacity=".55"/>',
      modulos: '<path d="M9.2 3.8h5.7v4.1h4.2v5.8h-4.2v4.2H9.2v-4.2H5V7.9h4.2z"/><circle cx="12" cy="11" r="1.6"/>',
      mapa: '<path d="M8.8 4.2 3.4 6v13.8l5.4-1.9 6.4 2 5.4-1.9V4.2l-5.4 1.9z"/><path d="M8.8 4.2v13.7M15.2 6.1v13.8"/>',
      ok: '<path d="M4.4 12.8l5 5L19.8 6.6"/><path d="M4.9 15.2l4.4 4.4" opacity=".55"/>'
    };
    return '<svg viewBox="0 0 24 24" width="' + (tam || 22) + '" height="' + (tam || 22) + '" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" style="filter:url(#cf-rabisco)" aria-hidden="true">' + (paths[nome] || paths.ping) + '</svg>';
  }
  var COND_COR = { caido:'#a347ff', sangrando:'#e11d48', aterrorizado:'#2dd4bf', envenenado:'#22c55e', inconsciente:'#8b93a7', cego:'#e5e7eb', agarrado:'#f59e0b', queimando:'#f97316', congelado:'#38bdf8', invisivel:'#c4b5fd', protegido:'#e8b93c', morrendo:'#e11d48' };
  var CORES = [['#a347ff', 'Energia'], ['#e11d48', 'Sangue'], ['#f59e0b', 'Morte'], ['#38bdf8', 'Conhecimento'], ['#e5e7eb', 'Medo'], ['#22c55e', 'Verde']];

  var st = document.createElement('style'); st.id = 'cf-estilo81';
  st.textContent =
    /* trilho de ferramentas: vidro roxo Ordem, não cobre o centro do mapa */
    '#cf-tools{position:fixed;left:var(--cf-tools-left,.55rem);top:50%;transform:translateY(-50%);z-index:99996;display:flex;flex-direction:column;gap:.3rem;padding:.4rem;border-radius:20px;background:linear-gradient(180deg,rgba(30,18,54,.97),rgba(9,8,15,.97));border:1px solid rgba(163,71,255,.45);box-shadow:0 22px 55px rgba(0,0,0,.65),0 0 34px rgba(124,58,237,.25),inset 0 1px 0 rgba(216,180,254,.16);backdrop-filter:blur(14px)}' +
    '#cf-tools button{width:48px;height:48px;border-radius:15px;border:1px solid transparent;background:transparent;color:#e9d5ff;font-size:1.18rem;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;transition:background .16s,transform .16s,box-shadow .16s;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '#cf-tools button small{display:none;font-size:8.5px;font-weight:800;letter-spacing:.02em;line-height:1;color:#cbb8ff}' +
    '#cf-tools button:active{transform:scale(.94)}' +
    '#cf-tools button span{display:flex;filter:drop-shadow(0 2px 6px rgba(163,71,255,.65))}' +
    '#cf-tools button.cf-ativa span{filter:drop-shadow(0 2px 8px rgba(255,255,255,.55))}' +
    '#cf-tools button.cf-ativa{background:linear-gradient(145deg,#8b3dff,#5b21b6);color:#fff;border-color:rgba(216,180,254,.75);box-shadow:0 8px 24px rgba(124,58,237,.55),inset 0 1px 0 rgba(255,255,255,.25)}' +
    '#cf-tools button.cf-ativa small{color:#fff}' +
    /* painel desktop */
    '#cf-painel{position:fixed;left:var(--cf-painel-left,5.2rem);top:50%;transform:translateY(-50%);z-index:99996;width:min(330px,calc(100vw - 6rem));max-height:calc(100dvh - 4rem);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:linear-gradient(180deg,#1d1236,#0a0812);border:1px solid rgba(163,71,255,.5);border-radius:20px;color:#f3efff;padding:.4rem 1rem 1rem;box-sizing:border-box;box-shadow:0 28px 70px rgba(0,0,0,.7),0 0 44px rgba(124,58,237,.22);font-size:.94rem;scrollbar-width:thin;scrollbar-color:#7c3aed transparent}' +
    '.cf-painel-topo{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:.6rem;padding:.65rem 0 .45rem;background:linear-gradient(180deg,#1d1236,#1a1030);backdrop-filter:blur(10px)}' +
    '.cf-painel-topo strong{font-size:.98rem;letter-spacing:.03em;color:#fff;text-shadow:0 2px 16px rgba(163,71,255,.7)}' +
    '.cf-painel-topo::before{content:"";position:absolute;left:50%;top:.28rem;transform:translateX(-50%);width:44px;height:4px;border-radius:99px;background:rgba(216,180,254,.45)}' +
    '#cf-painel-fechar{width:44px;height:44px;flex:0 0 auto;border-radius:50%;border:1px solid rgba(163,71,255,.55);background:rgba(23,16,42,.92);color:#fff;font-size:1rem;cursor:pointer;touch-action:manipulation}' +
    '#cf-painel h3{margin:1rem 0 .5rem;font-size:.92rem;color:#d9c8ff;letter-spacing:.02em}#cf-painel h3:first-of-type{margin-top:.3rem}' +
    '#cf-painel label{display:flex;justify-content:space-between;align-items:center;gap:.7rem;margin:.3rem 0;color:#d9c8ff;min-height:44px}' +
    '#cf-painel input[type=number],#cf-painel input[type=text],#cf-painel input[type=url],#cf-painel select{background:rgba(7,7,12,.9);color:#fff;border:1px solid rgba(163,71,255,.42);border-radius:11px;padding:.55rem .65rem;font-size:16px;min-height:44px;box-sizing:border-box}' +
    '#cf-painel input[type=number]{width:5.4rem}#cf-painel input[type=text],#cf-painel input[type=url],#cf-painel select{width:100%}' +
    '#cf-painel input[type=range]{flex:1;accent-color:#a347ff;min-height:44px}' +
    '#cf-painel input[type=checkbox]{width:26px;height:26px;flex:0 0 auto;accent-color:#8b3dff}' +
    '.cf-botoes{display:flex;flex-wrap:wrap;gap:.45rem}.cf-botoes button{flex:1 1 42%;background:rgba(23,16,42,.92);color:#e9d5ff;border:1px solid rgba(163,71,255,.5);border-radius:12px;padding:.6rem .45rem;font-weight:800;cursor:pointer;min-height:46px;touch-action:manipulation}' +
    '.cf-botoes button.cf-ativa{background:linear-gradient(135deg,#8b3dff,#5b21b6);color:#fff}' +
    '.cf-cores{display:flex;gap:.45rem;flex-wrap:wrap}.cf-cores button{width:44px;height:44px;border-radius:50%;border:2px solid rgba(255,255,255,.3);cursor:pointer;touch-action:manipulation}' +
    '.cf-cores button.cf-ativa{border-color:#fff;box-shadow:0 0 0 2px #a347ff,0 8px 20px rgba(0,0,0,.5)}' +
    '.cf-cond{display:flex;flex-wrap:wrap;gap:.4rem}.cf-cond button{background:rgba(23,16,42,.92);color:#e9d5ff;border:1px solid rgba(163,71,255,.4);border-radius:999px;padding:.5rem .7rem;cursor:pointer;min-height:44px;font-weight:700;touch-action:manipulation}' +
    '.cf-cond button.cf-ativa{background:linear-gradient(135deg,#8b3dff,#5b21b6);color:#fff!important;border-color:#c4b5fd}' +
    '.cf-dica{color:#a992d6;font-size:.84rem;line-height:1.4}' +
    '#cf-canvas{position:absolute;left:0;top:0;z-index:60;pointer-events:none;border-radius:14px}' +
    /* grade/desenho/névoa vivem no canvas DENTRO do mapa; nada de grade no fundo da página */
    'body.cris-na-mesa .map-container{background-image:none!important}' +
    '#cf-canvas.cf-captura{pointer-events:auto;touch-action:none;cursor:crosshair}' +
    /* token (87): disco circular com fundo+anel — retrato transparente não vaza retangular/cortado */
    '.virtual-table-container .map-img{position:relative}' +
    '.virtual-table-container .token-component{position:absolute!important;left:0;top:0}' +
    '.virtual-table-container .token-component::after{content:"";position:absolute;left:7%;right:7%;bottom:-5%;height:15%;border-radius:50%;background:radial-gradient(ellipse at center,rgba(0,0,0,.62) 0%,rgba(0,0,0,.34) 55%,transparent 74%);filter:blur(3px);z-index:0;pointer-events:none}' +
    '.virtual-table-container .token-component .token-img{position:relative;z-index:1;display:block;width:100%!important;height:auto!important;aspect-ratio:1/1;box-sizing:border-box;object-fit:cover!important;object-position:50% 16%!important;border-radius:50%!important;border:5px solid rgba(216,180,254,.92);background:radial-gradient(circle at 50% 32%,#4c2a86 0%,#1d1236 58%,#0a0812 100%);box-shadow:0 10px 26px rgba(0,0,0,.72),0 0 0 2px rgba(10,8,18,.9),0 0 26px rgba(124,58,237,.5),inset 0 0 24px rgba(0,0,0,.55);-webkit-user-drag:none;user-select:none}' +
    '.virtual-table-container .token-component-active .token-img{border-color:#f0abfc;box-shadow:0 10px 26px rgba(0,0,0,.72),0 0 0 3px rgba(163,71,255,.85),0 0 38px rgba(163,71,255,.8),inset 0 0 24px rgba(0,0,0,.55)}' +
    '.cf-token-info{position:absolute;z-index:61;pointer-events:none;--cf-k:1}' +
    '.cf-token-info[data-expandido="1"]{z-index:63}' +
    '.cf-status{background:rgba(5,5,8,.94);border:1px solid rgba(255,255,255,.16);border-radius:calc(11px*var(--cf-k));padding:calc(4px*var(--cf-k)) calc(5px*var(--cf-k));box-shadow:0 calc(8px*var(--cf-k)) calc(22px*var(--cf-k)) rgba(0,0,0,.65),0 0 calc(16px*var(--cf-k)) rgba(124,58,237,.35);backdrop-filter:blur(6px)}' +
    '.cf-cond-badges{display:flex;gap:calc(3px*var(--cf-k));justify-content:center;flex-wrap:wrap;margin-bottom:calc(4px*var(--cf-k))}' +
    '.cf-cond-badges span{width:calc(24px*var(--cf-k));height:calc(24px*var(--cf-k));border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.16),rgba(8,7,14,.95) 70%);border:calc(1.5px*var(--cf-k)) solid;box-shadow:0 calc(4px*var(--cf-k)) calc(12px*var(--cf-k)) rgba(0,0,0,.65)}' +
    '.cf-cond-badges svg{width:calc(15px*var(--cf-k));height:calc(15px*var(--cf-k))}' +
    /* barras estilo referência: medalhão + VIDA/SANIDADE/ESFORÇO + Temp. + veias */
    '.cf-status{padding:calc(6px*var(--cf-k)) calc(7px*var(--cf-k)) calc(7px*var(--cf-k)) calc(16px*var(--cf-k))}' +
    '.cf-barra-linha{position:relative;margin-top:calc(9px*var(--cf-k))}' +
    '.cf-barra-linha:first-child{margin-top:calc(2px*var(--cf-k))}' +
    '.cf-barra-topo{display:flex;justify-content:space-between;align-items:baseline;padding-left:calc(31px*var(--cf-k));margin-bottom:calc(1px*var(--cf-k))}' +
    '.cf-barra-nome{font-family:Georgia,serif;font-size:calc(10.5px*var(--cf-k));font-weight:700;letter-spacing:.14em;color:#fff;text-shadow:0 1px 3px #000}' +
    '.cf-barra-temp{font-size:calc(8.5px*var(--cf-k));font-weight:700;color:#e9d5ff;text-shadow:0 1px 2px #000;white-space:nowrap}' +
    '.cf-barra-temp b{color:#fff}' +
    '.cf-medalhao{position:absolute;left:calc(-13px*var(--cf-k));top:50%;transform:translateY(-38%);width:calc(38px*var(--cf-k));height:calc(38px*var(--cf-k));border-radius:50%;z-index:2;display:flex;align-items:center;justify-content:center;border:calc(2px*var(--cf-k)) solid rgba(255,255,255,.92);box-shadow:0 calc(3px*var(--cf-k)) calc(10px*var(--cf-k)) rgba(0,0,0,.7),inset 0 0 calc(8px*var(--cf-k)) rgba(0,0,0,.45)}' +
    '.cf-medalhao::after{content:"";position:absolute;inset:calc(-5px*var(--cf-k));border-radius:50%;border:calc(1px*var(--cf-k)) dashed rgba(255,255,255,.4);pointer-events:none}' +
    '.cf-medalhao svg{width:calc(23px*var(--cf-k));height:calc(23px*var(--cf-k));filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}' +
    '.cf-barra{height:calc(20px*var(--cf-k));margin-left:calc(13px*var(--cf-k));border-radius:calc(3px*var(--cf-k));background:#232329;border:1px solid rgba(255,255,255,.28);overflow:hidden;position:relative;box-shadow:inset 0 calc(2px*var(--cf-k)) calc(5px*var(--cf-k)) rgba(0,0,0,.8)}' +
    '.cf-barra i{display:block;height:100%;transition:width .35s;box-shadow:inset 0 calc(2px*var(--cf-k)) calc(3px*var(--cf-k)) rgba(255,255,255,.35),inset 0 calc(-3px*var(--cf-k)) calc(5px*var(--cf-k)) rgba(0,0,0,.4)}' +
    '.cf-barra::after{content:"";position:absolute;inset:0;background-image:url("data:image/svg+xml;utf8,<svg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27120%27%20height=%2730%27%20viewBox=%270%200%20120%2030%27><g%20fill=%27none%27%20stroke=%27%23000%27%20stroke-opacity=%27.28%27%20stroke-width=%271.1%27><path%20d=%27M0%2018%20C20%208%2034%2024%2055%2014%20S95%206%20120%2016%27/><path%20d=%27M8%2030%20C26%2016%2044%2028%2066%2018%20S102%2012%20120%2022%27/><path%20d=%27M30%200%20C36%2010%2030%2018%2040%2030%27/><path%20d=%27M78%200%20C72%2012%2084%2018%2076%2030%27/><path%20d=%27M55%2014%20C62%208%2070%2010%2078%204%27/></g><g%20fill=%27none%27%20stroke=%27%23fff%27%20stroke-opacity=%27.14%27><path%20d=%27M0%2010%20C24%204%2042%2016%2064%208%20S100%202%20120%208%27/></g></svg>");background-size:calc(120px*var(--cf-k)) 100%;pointer-events:none}' +
    '.cf-barra b{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:0 calc(6px*var(--cf-k)) 0 calc(12px*var(--cf-k));font-size:calc(11px*var(--cf-k));font-weight:900;letter-spacing:.05em;color:#fff;text-shadow:0 1px 3px #000,0 0 6px rgba(0,0,0,.85);line-height:1}' +
    '.cf-barra b .cf-seta{opacity:.75;font-size:calc(12px*var(--cf-k))}' +
    '.cf-barra.cf-baixa i{animation:cf-pulsa 1s ease-in-out infinite}' +
    '@keyframes cf-pulsa{50%{filter:brightness(1.55)}}' +
    /* cartão PADRÃO já no estilo referência: nome + medalhão mini + veias + número + Temp. */
    '.cf-nome-token{display:flex;align-items:center;justify-content:center;gap:calc(5px*var(--cf-k));font-size:calc(11.5px*var(--cf-k));font-weight:900;letter-spacing:.02em;color:#fff;text-align:center;line-height:1.15;text-shadow:0 1px 3px #000,0 0 8px rgba(124,58,237,.65);white-space:nowrap;overflow:hidden}' +
    '.cf-nome-token .cf-nome-txt{overflow:hidden;text-overflow:ellipsis}' +
    '.cf-nome-token .cf-sem-ficha-tag{flex:0 0 auto;font-size:calc(7.5px*var(--cf-k));font-weight:800;letter-spacing:.08em;color:#d8b4fe;border:1px dashed rgba(216,180,254,.55);border-radius:99px;padding:calc(1px*var(--cf-k)) calc(5px*var(--cf-k))}' +
    '.cf-status.cf-compacto{padding:calc(5px*var(--cf-k)) calc(7px*var(--cf-k)) calc(6px*var(--cf-k)) calc(15px*var(--cf-k))}' +
    '.cf-status.cf-compacto .cf-cond-badges{margin:calc(3px*var(--cf-k)) 0 0}' +
    '.cf-status.cf-compacto .cf-cond-badges span{width:calc(18px*var(--cf-k));height:calc(18px*var(--cf-k))}' +
    '.cf-status.cf-compacto .cf-cond-badges svg{width:calc(11px*var(--cf-k));height:calc(11px*var(--cf-k))}' +
    '.cf-barra-linha.cf-mini-linha{margin-top:calc(5px*var(--cf-k))}' +
    '.cf-mini-linha .cf-medalhao{left:calc(-12px*var(--cf-k));top:50%;transform:translateY(-50%);width:calc(27px*var(--cf-k));height:calc(27px*var(--cf-k))}' +
    '.cf-mini-linha .cf-medalhao::after{inset:calc(-3.5px*var(--cf-k))}' +
    '.cf-mini-linha .cf-medalhao svg{width:calc(16px*var(--cf-k));height:calc(16px*var(--cf-k))}' +
    '.cf-mini-linha .cf-barra{height:calc(16px*var(--cf-k));margin-left:calc(9px*var(--cf-k))}' +
    '.cf-mini-linha .cf-barra b{padding:0 calc(5px*var(--cf-k)) 0 calc(10px*var(--cf-k));font-size:calc(10.5px*var(--cf-k))}' +
    '.cf-barra-rotulo{font-family:Georgia,serif;font-size:calc(7.5px*var(--cf-k));font-weight:700;letter-spacing:.07em;opacity:.95;white-space:nowrap}' +
    '.cf-mini-linha .cf-barra b{justify-content:flex-start;gap:calc(7px*var(--cf-k))}' +
    '.cf-barra-num{white-space:nowrap}' +
    '.cf-barra-temp-mini{margin-left:auto}' +
    '.cf-barra-temp-mini{font-size:calc(8px*var(--cf-k));font-weight:700;opacity:.92;white-space:nowrap}' +
    /* mobile padrão (não expandido): cartão estreito medalhão+barra+número,
       sem rótulo VIDA/SANIDADE/ESFORÇO nem Temp. — tap expande o completo.
       Desktop não usa .cf-movel e fica idêntico. */
    '.cf-status.cf-movel{padding:calc(3px*var(--cf-k)) calc(5px*var(--cf-k)) calc(4px*var(--cf-k)) calc(11px*var(--cf-k));border-radius:calc(8px*var(--cf-k));background:rgba(5,5,8,.9)}' +
    '.cf-movel .cf-nome-token{font-size:calc(10.5px*var(--cf-k));line-height:1.05}' +
    '.cf-movel .cf-cond-badges{gap:calc(2px*var(--cf-k));margin:calc(2px*var(--cf-k)) 0 0}' +
    '.cf-movel .cf-cond-badges span{width:calc(15px*var(--cf-k));height:calc(15px*var(--cf-k))}' +
    '.cf-movel .cf-cond-badges svg{width:calc(9.5px*var(--cf-k));height:calc(9.5px*var(--cf-k))}' +
    '.cf-movel .cf-barra-linha.cf-mini-linha{margin-top:calc(2px*var(--cf-k))}' +
    '.cf-movel .cf-mini-linha .cf-medalhao{left:calc(-10px*var(--cf-k));width:calc(20px*var(--cf-k));height:calc(20px*var(--cf-k));border-width:calc(1.5px*var(--cf-k))}' +
    '.cf-movel .cf-mini-linha .cf-medalhao::after{inset:calc(-3px*var(--cf-k))}' +
    '.cf-movel .cf-mini-linha .cf-medalhao svg{width:calc(12px*var(--cf-k));height:calc(12px*var(--cf-k))}' +
    '.cf-movel .cf-mini-linha .cf-barra{height:calc(13px*var(--cf-k));margin-left:calc(6px*var(--cf-k))}' +
    '.cf-movel .cf-mini-linha .cf-barra b{justify-content:center;gap:calc(3px*var(--cf-k));padding:0 calc(3px*var(--cf-k)) 0 calc(7px*var(--cf-k));font-size:calc(10px*var(--cf-k))}' +
    '.cf-movel .cf-barra-temp-mini{margin-left:0;font-size:calc(8px*var(--cf-k));color:#d8b4fe}' +
    '.cf-status.cf-sem-ficha{border-style:dashed;border-color:rgba(216,180,254,.4)}' +
    '.cf-status.cf-sem-ficha .cf-medalhao{filter:saturate(.45) brightness(.82)}' +
    '.cf-status.cf-sem-ficha .cf-barra i{width:0!important}' +
    /* ambiente compacto no topo, nunca uma faixa gigante sobre o mapa */
    '#cf-audio-btn{box-sizing:border-box;position:fixed;right:.6rem;top:calc(.6rem + env(safe-area-inset-top));z-index:99996;max-width:min(230px,52vw);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:linear-gradient(135deg,rgba(124,58,237,.96),rgba(76,29,149,.96));color:#fff;border:1px solid rgba(216,180,254,.6);border-radius:999px;padding:.55rem .85rem;font-weight:800;font-size:.86rem;cursor:pointer;min-height:44px;box-shadow:0 12px 30px rgba(124,58,237,.5);touch-action:manipulation}' +
    /* ===== mobile: trilho esquerdo + bottom-sheets ===== */
    '@media (max-width:1023px){' +
    '#cf-tools{left:.45rem;top:50%;bottom:auto;transform:translateY(-50%);flex-direction:column;max-width:none;overflow:visible;padding:.32rem;gap:.22rem;border-radius:18px}' +
    '#cf-tools button{width:46px;height:46px;border-radius:14px;font-size:1.08rem}' +
    '#cf-tools button small{display:block}' +
    /* painel vira bottom-sheet acima da navegação (68px), sem cobrir chat/zoom (somem enquanto aberto) */
    '#cf-painel{left:0;right:0;top:auto;bottom:calc(68px + env(safe-area-inset-bottom));transform:none;width:auto;max-height:min(62dvh,calc(100dvh - 150px));border-radius:22px 22px 0 0;border-left:0;border-right:0;border-bottom:0;padding:.35rem 1rem calc(1rem + env(safe-area-inset-bottom))}' +
    'body.cf-painel-aberto #cris-mesa-btn,body.cf-painel-aberto .zoom-button-container,body.cf-painel-aberto #cf-audio-btn{display:none!important}' +
    /* chat/dados também bottom-sheet no mesmo lugar, e o trilho some enquanto ele está aberto */
    'body.cris-na-mesa #cris-mesa-painel{left:0!important;right:0!important;top:auto!important;bottom:calc(68px + env(safe-area-inset-bottom))!important;width:auto!important;max-height:min(66dvh,calc(100dvh - 150px))!important;border-radius:22px 22px 0 0!important;border-left:0;border-right:0;border-bottom:0;padding:.8rem 1rem calc(1rem + env(safe-area-inset-bottom))!important}' +
    'body.cris-na-mesa:has(#cris-mesa-painel[style*="block"]) #cf-tools,body.cris-na-mesa:has(#cris-mesa-painel[style*="block"]) #cf-audio-btn,body.cris-na-mesa:has(#cris-mesa-painel[style*="block"]) .zoom-button-container{display:none!important}' +
    '#cf-audio-btn{max-width:46vw;font-size:.8rem;padding:.5rem .7rem}' +
    '}' +
    '@media (max-width:380px){#cf-tools button{width:44px;height:48px}#cf-tools{left:.3rem;padding:.26rem}}' +
    '.cf-dano-flutuante{position:absolute;z-index:63;pointer-events:none;transform:translate(-50%,-100%);font-weight:900;color:#ff8fa3;text-shadow:0 2px 8px #000,0 0 18px rgba(200,30,58,.8);animation:cf-dano-sobe 1.6s ease-out forwards}' +
    '.cf-dano-flutuante.cf-cura{color:#8fffb0;text-shadow:0 2px 8px #000,0 0 18px rgba(52,211,153,.8)}' +
    '@keyframes cf-dano-sobe{0%{opacity:0;transform:translate(-50%,-60%) scale(.7)}18%{opacity:1;transform:translate(-50%,-110%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-220%) scale(1)}}' +
    '@media (prefers-reduced-motion:reduce){#cf-tools button,.cf-barra i{transition:none}.cf-dano-flutuante{animation:none}}';
  document.head.appendChild(st);

  var campanhaId = null, meuUid = null, meuNome = 'Agente', souMestre = false;
  var ferramenta = 'mover', painelAberto = false, corDesenho = CORES[0][0], pincelNevoa = 180, modoNevoa = 'revelar';
  var F = null; /* estado foundry */
  var vtt = null, cenaId = null, agentes = [], poll = null, ultimoHash = '';
  var pingsVistos = {}, pingsAtivos = [], reguaLocal = null, desenhoAtual = null, nevoaAtual = [];
  var audioEl = null, audioEstadoAplicado = '', volumeLocal = 0.7;
  var tokenPosAnterior = {}, snapTimer = null, painelScroll = 0;
  var tokenSelNome = '', tokenHoverNome = '', tokenSelId = '', tokenHoverId = '', pvAnterior = {};
  /* token no DOM não tem nome (só <img>): casa pela ordem em tokensCena() */
  function tokenIdDoEl(el) {
    if (!el) return '';
    var els = document.querySelectorAll('.map-img .token-component');
    var idx = Array.prototype.indexOf.call(els, el);
    var lista = tokensCena();
    return (idx >= 0 && lista[idx]) ? lista[idx].id : '';
  }
  /* tap/toque E clique expandem já no pointerdown (mobile não tem hover);
     tocar fora do token recolhe. Hover só com mouse fino de verdade. */
  function selecionarTokenEl(t) {
    tokenSelId = tokenIdDoEl(t);
    tokenSelNome = (t.innerText || '').trim().split('\n')[0].trim().toLowerCase();
    atualizarTokensInfo();
  }
  document.addEventListener('pointerdown', function (ev) {
    if (!ev.target.closest) return;
    var t = ev.target.closest('.token-component');
    if (t) { selecionarTokenEl(t); return; }
    if (ev.target.closest('#cf-tools,#cf-painel,#cris-mesa-painel,#cris-mesa-btn,.navbar-container,.zoom-button-container')) return;
    if (tokenSelId || tokenSelNome) { tokenSelId = ''; tokenSelNome = ''; atualizarTokensInfo(); }
  }, true);
  var rafBarras = 0;
  document.addEventListener('pointermove', function (ev) {
    if (!ev.target.closest || !ev.target.closest('.token-component')) return;
    if (rafBarras) return;
    rafBarras = requestAnimationFrame(function () { rafBarras = 0; atualizarTokensInfo(); });
  }, true);
  document.addEventListener('mouseover', function (ev) {
    if (!window.matchMedia || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var t = ev.target.closest && ev.target.closest('.token-component');
    var id = t ? tokenIdDoEl(t) : '';
    var nome = t ? (t.innerText || '').trim().split('\n')[0].trim().toLowerCase() : '';
    if (id !== tokenHoverId || nome !== tokenHoverNome) {
      tokenHoverId = id; tokenHoverNome = nome; atualizarTokensInfo();
    }
  }, true);
  /* Tokens +/- do painel nativo = tamanho manual do mestre: o reparo
     automático não desfaz; só o botão Reparar (forçado) mexe de novo. */
  document.addEventListener('click', function (ev) {
    if (!souMestre || !F || !cenaId || !ev.target.closest) return;
    if (ev.target.closest('.cm-token-mais,.cm-token-menos')) {
      if (!F.tamanhoManualCena) F.tamanhoManualCena = {};
      F.tamanhoManualCena[cenaId] = Date.now();
      salvarDebounced();
    }
  }, true);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(rota, corpo) {
    return fetch(rota, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status)); return d; }); });
  }
  function padrao() {
    return { grid: { on: true, size: 150, metros: 1.5, snap: true, opacidade: 0.35 },
      cenas: {}, tokensMeta: {}, audio: { url: '', nome: '', tocando: false, volume: 0.7, ts: 0 },
      pings: [], regua: null };
  }
  function cenaF() {
    if (!F.cenas[cenaId]) F.cenas[cenaId] = { desenhos: [], nevoa: { on: false, revelado: [] }, luz: { on: false, escuro: 0.55, pontos: [] } };
    return F.cenas[cenaId];
  }
  function salvar() {
    if (!campanhaId || !F) return Promise.resolve();
    ultimoHash = JSON.stringify(F);
    return api('/api/fs/set', { path: 'mesaExtras/' + campanhaId, data: { foundry: F }, merge: true }).catch(function () {});
  }
  function salvarDebounced() { clearTimeout(salvarDebounced._t); salvarDebounced._t = setTimeout(salvar, 350); }

  /* ---------- geometria ---------- */
  function mapaEl() { return document.querySelector('.map-img'); }
  function natural() { var img = mapaEl(); return img ? { w: img.offsetWidth, h: img.offsetHeight } : null; }
  function paraMapa(clientX, clientY) {
    var img = mapaEl(); if (!img) return null;
    var r = img.getBoundingClientRect(), n = natural();
    if (!r.width || !n.w) return null;
    return { x: (clientX - r.left) / r.width * n.w, y: (clientY - r.top) / r.height * n.h };
  }
  function tokensCena() {
    if (!vtt || !vtt.cenas) return [];
    var cena = vtt.cenas.find(function (c) { return c.id === cenaId; }) || vtt.cenas[0];
    return (cena && cena.tokens) || [];
  }

  /* ---------- canvas ---------- */
  var canvas = null, ctx = null, escalaCanvas = 1;
  function garantirCanvas() {
    var img = mapaEl(); if (!img) return false;
    if (!canvas || canvas.parentElement !== img) {
      canvas = document.createElement('canvas'); canvas.id = 'cf-canvas';
      img.appendChild(canvas); ctx = canvas.getContext('2d');
    }
    var n = natural();
    escalaCanvas = Math.min(1, 2200 / Math.max(n.w, n.h));
    var w = Math.round(n.w * escalaCanvas), h = Math.round(n.h * escalaCanvas);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.width = n.w + 'px'; canvas.style.height = n.h + 'px';
    canvas.classList.toggle('cf-captura', ferramenta !== 'mover');
    return true;
  }
  function desenharTudo() {
    if (!F || !garantirCanvas()) return;
    var n = natural(), g = F.grid, cf = cenaF();
    ctx.setTransform(escalaCanvas, 0, 0, escalaCanvas, 0, 0);
    ctx.clearRect(0, 0, n.w, n.h);
    /* grid */
    if (g.on && g.size >= 20) {
      ctx.strokeStyle = 'rgba(196,181,253,' + g.opacidade + ')'; ctx.lineWidth = 1.4 / escalaCanvas * 0.7;
      ctx.beginPath();
      for (var x = 0; x <= n.w; x += g.size) { ctx.moveTo(x, 0); ctx.lineTo(x, n.h); }
      for (var y = 0; y <= n.h; y += g.size) { ctx.moveTo(0, y); ctx.lineTo(n.w, y); }
      ctx.stroke();
    }
    /* desenhos */
    (cf.desenhos || []).forEach(function (d) { traco(d.pontos, d.cor, d.largura); });
    if (desenhoAtual) traco(desenhoAtual.pontos, desenhoAtual.cor, desenhoAtual.largura);
    /* iluminação: escurece e abre luzes */
    if (cf.luz && cf.luz.on) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,2,12,' + cf.luz.escuro + ')';
      ctx.fillRect(0, 0, n.w, n.h);
      ctx.globalCompositeOperation = 'destination-out';
      (cf.luz.pontos || []).forEach(function (p) {
        var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grad.addColorStop(0, 'rgba(0,0,0,0.95)'); grad.addColorStop(0.7, 'rgba(0,0,0,0.55)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      });
      ctx.restore();
      (cf.luz.pontos || []).forEach(function (p) {
        var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grad.addColorStop(0, 'rgba(255,190,90,0.20)'); grad.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      });
    }
    /* névoa */
    if (cf.nevoa && cf.nevoa.on) {
      ctx.save();
      ctx.fillStyle = souMestre ? 'rgba(8,5,18,0.55)' : 'rgba(5,3,12,0.97)';
      ctx.fillRect(0, 0, n.w, n.h);
      ctx.globalCompositeOperation = 'destination-out';
      (cf.nevoa.revelado || []).concat(nevoaAtual).forEach(function (c) {
        var grad = ctx.createRadialGradient(c.x, c.y, c.r * 0.55, c.x, c.y, c.r);
        grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.fill();
      });
      ctx.restore();
      if (souMestre) { /* contorno das áreas reveladas pro mestre */
        ctx.strokeStyle = 'rgba(163,71,255,.5)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2;
        (cf.nevoa.revelado || []).forEach(function (c) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.stroke(); });
        ctx.setLineDash([]);
      }
    }
    /* régua */
    var reg = reguaLocal || (F.regua && Date.now() - F.regua.ts < 5000 ? F.regua : null);
    if (reg) {
      var dx = reg.x2 - reg.x1, dy = reg.y2 - reg.y1;
      var quadrados = Math.hypot(dx, dy) / g.size;
      var metros = quadrados * g.metros;
      ctx.strokeStyle = '#f0abfc'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(reg.x1, reg.y1); ctx.lineTo(reg.x2, reg.y2); ctx.stroke(); ctx.setLineDash([]);
      [ [reg.x1, reg.y1], [reg.x2, reg.y2] ].forEach(function (p) {
        ctx.fillStyle = '#a347ff'; ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, 7); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      });
      var rotulo = quadrados.toFixed(1).replace('.', ',') + ' quad · ' + metros.toFixed(1).replace('.', ',') + ' m';
      ctx.font = '800 30px system-ui,sans-serif';
      var tw = ctx.measureText(rotulo).width;
      var mx = (reg.x1 + reg.x2) / 2, my = (reg.y1 + reg.y2) / 2 - 26;
      ctx.fillStyle = 'rgba(12,7,26,.92)';
      ctx.beginPath(); ctx.roundRect(mx - tw / 2 - 16, my - 38, tw + 32, 50, 14); ctx.fill();
      ctx.strokeStyle = '#a347ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(rotulo, mx, my);
    }
    /* pings */
    var agora = Date.now();
    pingsAtivos = pingsAtivos.filter(function (p) { return agora - p.inicio < 2600; });
    pingsAtivos.forEach(function (p) {
      var t = (agora - p.inicio) / 2600;
      for (var i = 0; i < 3; i++) {
        var tt = Math.max(0, t * 1.6 - i * 0.22); if (tt <= 0 || tt > 1) continue;
        ctx.strokeStyle = 'rgba(240,171,252,' + (1 - tt) + ')'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 14 + tt * 90, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = '#f0abfc'; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, 7); ctx.fill();
      if (p.autor) { ctx.font = '700 24px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.fillText(p.autor, p.x, p.y - 26); ctx.shadowBlur = 0; }
    });
    if (pingsAtivos.length) requestAnimationFrame(desenharTudo);
  }
  function traco(pontos, cor, largura) {
    if (!pontos || pontos.length < 2) return;
    ctx.strokeStyle = cor; ctx.lineWidth = largura || 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = cor; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.moveTo(pontos[0][0], pontos[0][1]);
    for (var i = 1; i < pontos.length; i++) ctx.lineTo(pontos[i][0], pontos[i][1]);
    ctx.stroke(); ctx.shadowBlur = 0;
  }

  /* ---------- barras e condições sobre tokens ---------- */
  function normNome(v) {
    return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  /* vínculo automático: charId salvo > nome exato > player exato >
     parcial (primeiro nome, contém, token com sufixo "(2)"/número).
     Empate ambíguo sem exato não vincula (cai no fallback visual). */
  function agenteDoToken(token) {
    var meta = (F && F.tokensMeta[token.id]) || {};
    var idDireto = meta.charId || token.charId || token.characterId || token.fichaId || token.agentId || '';
    if (idDireto) { var a0 = agentes.find(function (x) { return x.id === idDireto; }); if (a0) return a0; }
    var dono = token.ownerUid || token.uid || '';
    if (dono) { var a1 = agentes.find(function (x) { return x.uid && x.uid === dono; }); if (a1) return a1; }
    var nomeTok = normNome(token.name);
    if (!nomeTok || !agentes.length) return null;
    var nomeSemSufixo = nomeTok.replace(/ \d+$/, '');
    var melhor = null, melhorNota = 0, empate = false;
    agentes.forEach(function (ag) {
      var nota = 0;
      [ag.name, ag.player].forEach(function (campo, idx) {
        var alvo = normNome(campo); if (!alvo) return;
        var base = idx === 0 ? 100 : 95;
        if (alvo === nomeTok || alvo === nomeSemSufixo) nota = Math.max(nota, base);
        else if (alvo.length >= 3 && (nomeTok.indexOf(alvo + ' ') === 0 || alvo.indexOf(nomeSemSufixo + ' ') === 0)) nota = Math.max(nota, base - 18);
        else if (alvo.split(' ')[0] === nomeSemSufixo.split(' ')[0] && nomeSemSufixo.split(' ')[0].length >= 3) nota = Math.max(nota, base - 28);
        else if (alvo.length >= 4 && nomeTok.indexOf(alvo) >= 0) nota = Math.max(nota, base - 34);
        else if (nomeSemSufixo.length >= 4 && alvo.indexOf(nomeSemSufixo) >= 0) nota = Math.max(nota, base - 38);
      });
      if (nota > melhorNota) { melhorNota = nota; melhor = ag; empate = false; }
      else if (nota === melhorNota && nota > 0) empate = true;
    });
    if (!melhor || (empate && melhorNota < 95)) return null;
    /* mestre persiste vínculo forte pra mesa toda (painel mostra a ficha) */
    if (souMestre && melhorNota >= 80 && F && !meta.charId) {
      if (!F.tokensMeta[token.id]) F.tokensMeta[token.id] = { condicoes: [], charId: '' };
      F.tokensMeta[token.id].charId = melhor.id;
      salvarDebounced();
    }
    return melhor;
  }
  /* cap visual (todos, incl. jogador): cena inflada encolhe na tela já,
     sem esperar o mestre abrir pra persistir o reparo. Boss preservado
     (meta.preservarTamanho) e cena com tamanho manual ficam de fora. */
  function fatorCapCena() {
    if (!F || (F.tamanhoManualCena && F.tamanhoManualCena[cenaId])) return 1;
    var grade = (F.grid && F.grid.size) || 150;
    var larguras = tokensCena().filter(function (t) {
      var m = F.tokensMeta[t.id] || {};
      return t.styles && t.styles.w > 0 && !m.preservarTamanho;
    }).map(function (t) { return t.styles.w; }).sort(function (a, b) { return a - b; });
    if (larguras.length < 2) return 1;
    var mediana = larguras[Math.floor(larguras.length / 2)];
    return mediana > grade * 1.6 ? grade / mediana : 1;
  }
  function atualizarTokensInfo() {
    var img = mapaEl(); if (!img || !F) return;
    var vistos = {};
    var elsToken = img.querySelectorAll('.token-component');
    var fatorCap = fatorCapCena();
    var placementsMovel = []; /* cartões mobile compactos p/ anti-colisão */
    var grade = (F.grid && F.grid.size) || 150;
    tokensCena().forEach(function (token, indice) {
      if (!token.styles) return;
      vistos[token.id] = true;
      var id = 'cf-info-' + token.id.replace(/[^a-zA-Z0-9_-]/g, '');
      var el = document.getElementById(id);
      if (!el || el.parentElement !== img) {
        if (el) el.remove();
        el = document.createElement('div'); el.id = id; el.className = 'cf-token-info';
        img.appendChild(el);
      }
      var meta = F.tokensMeta[token.id] || {};
      var elTok = elsToken[indice];
      /* cap visual idempotente a partir do tamanho salvo (não compõe) */
      if (elTok) {
        var wSalvo = token.styles.w || 150, hSalvo = token.styles.h || wSalvo;
        var cap = meta.preservarTamanho ? 1 : fatorCap;
        if (!meta.preservarTamanho && !(F.tamanhoManualCena && F.tamanhoManualCena[cenaId]) &&
            wSalvo > grade * 3.5 && fatorCap === 1) cap = (grade * 2.4) / wSalvo;
        if (cap < 1) {
          elTok.style.width = Math.round(wSalvo * cap) + 'px';
          elTok.style.height = Math.round(hSalvo * cap) + 'px';
          elTok.style.marginLeft = Math.round(wSalvo * (1 - cap) / 2) + 'px';
          elTok.style.marginTop = Math.round(hSalvo * (1 - cap) / 2) + 'px';
          elTok.dataset.cfCap = cap.toFixed(3);
        } else if (elTok.dataset.cfCap) {
          elTok.style.width = ''; elTok.style.height = '';
          elTok.style.marginLeft = ''; elTok.style.marginTop = '';
          delete elTok.dataset.cfCap;
        }
      }
      var w = token.styles.w || 150, hTok = token.styles.h || w;
      var rect = img.getBoundingClientRect();
      var zoom = rect.width && img.offsetWidth ? rect.width / img.offsetWidth : 1;
      /* âncora no retângulo VIVO do token (drag/zoom em andamento não
         descola o cartão esperando o polling de 1,8s) */
      var tx = token.styles.x, ty = token.styles.y;
      if (elTok && zoom > 0) {
        var tr = elTok.getBoundingClientRect();
        if (tr.width > 0) {
          tx = (tr.left - rect.left) / zoom;
          ty = (tr.top - rect.top) / zoom;
          w = tr.width / zoom; hTok = tr.height / zoom;
        }
      }
      var nomeTok = String(token.name || '').trim().toLowerCase();
      var expandido = (token.id && (token.id === tokenSelId || token.id === tokenHoverId)) ||
        (nomeTok && (nomeTok === tokenSelNome || nomeTok === tokenHoverNome));
      /* contra-zoom com piso de tela: fonte >= ~9px mesmo com o mapa bem
         afastado; teto evita cartão gigante com zoom alto. Mobile padrão
         é estreito (126 x 0,78 ≈ 98px de tela, sem rótulo/Temp.) pra não
         cobrir vizinhos/rosto em zoom baixo; tap expande o completo.
         Desktop mantém 176/216 e os mesmos alvos de sempre. */
      var movel = window.innerWidth <= 1023;
      var movelCompacto = movel && !expandido;
      /* v101: mobile padrao bem menor (96x0,70=67px de tela, era 98px
         cobrindo mapa/vizinhos no zoom 10% do video); expandido 156px */
      var alvoTela = expandido ? (movel ? 0.82 : 1.12) : (movel ? 0.7 : 1);
      /* piso menor no mobile compacto: com zoom alto o cartão continua
         ~67px de tela em vez de crescer junto com o mapa */
      var k = Math.max(movelCompacto ? 0.3 : 0.58, Math.min(5.2, alvoTela / Math.max(zoom, 0.17)));
      el.style.setProperty('--cf-k', k.toFixed(2));
      var largura = (expandido ? (movel ? 190 : 216) : (movelCompacto ? 96 : 176)) * k;
      var alturaEst = ((expandido ? 168 : (movelCompacto ? 64 : 104)) +
        (movelCompacto && meta.condicoes && meta.condicoes.length ? 18 : 0)) * k;
      var mapaW = img.offsetWidth || largura, mapaH = img.offsetHeight || 0;
      /* ABAIXO do token, sobrepondo só a borda inferior do disco: rosto
         livre e nome no topo do cartão. Só vira pra cima (gap acima do
         disco, sem cortar a cabeça) se embaixo estouraria a tela/nav ou
         o token está colado no rodapé do mapa. */
      /* mobile compacto encosta na borda inferior do disco (3k) em vez de
         subir 11k sobre o token: rosto livre, só a pontinha do cartão toca */
      var sobeDisco = movelCompacto ? 3 : 11;
      var gapAcima = movelCompacto ? 4 : 7;
      var topoAbaixoTela = rect.top + (ty + hTok - sobeDisco * k) * zoom;
      var fundoAbaixoTela = topoAbaixoTela + alturaEst * zoom;
      var topoAcimaTela = rect.top + (ty - gapAcima * k - alturaEst) * zoom;
      var virar = topoAcimaTela > 6 &&
        (fundoAbaixoTela > window.innerHeight - 76 ||
         (mapaH && ty + hTok > mapaH - alturaEst * 0.3 && ty - alturaEst > 0));
      var topoTela, fundoTela;
      if (virar) {
        el.style.top = (ty - gapAcima * k) + 'px';
        el.style.transform = 'translate(-50%,-100%)';
        el.dataset.posicao = 'acima';
        topoTela = topoAcimaTela; fundoTela = rect.top + (ty - gapAcima * k) * zoom;
      } else {
        el.style.top = (ty + hTok - sobeDisco * k) + 'px';
        el.style.transform = 'translate(-50%,0)';
        el.dataset.posicao = 'abaixo';
        topoTela = topoAbaixoTela; fundoTela = fundoAbaixoTela;
      }
      /* centro no token, mas cartão inteiro dentro da tela visível e
         fora do trilho de ferramentas quando as faixas se cruzam */
      var centroX = tx + w / 2;
      centroX = Math.max(largura / 2 + 4 * k, Math.min(mapaW - largura / 2 - 4 * k, centroX));
      if (zoom > 0) {
        var centroTela = rect.left + centroX * zoom;
        var meiaLarguraTela = largura * zoom / 2;
        var minCentroTela = meiaLarguraTela + 6;
        var toolsEl = document.getElementById('cf-tools');
        var toolsRect = toolsEl && toolsEl.getBoundingClientRect();
        if (toolsRect && toolsRect.left < 200 && topoTela < toolsRect.bottom && fundoTela > toolsRect.top)
          minCentroTela = Math.max(minCentroTela, toolsRect.right + 6 + meiaLarguraTela);
        var maxCentroTela = window.innerWidth - meiaLarguraTela - 6;
        if (maxCentroTela >= minCentroTela)
          centroTela = Math.max(minCentroTela, Math.min(maxCentroTela, centroTela));
        centroX = (centroTela - rect.left) / zoom;
      }
      el.style.width = largura + 'px';
      el.style.left = centroX + 'px';
      el.dataset.expandido = expandido ? '1' : '';
      el.dataset.compactoMovel = movelCompacto ? '1' : '';
      var conds = (meta.condicoes || []).map(function (c) {
        var info = CONDICOES.find(function (x) { return x[0] === c; });
        return info ? '<span title="' + info[2] + '" style="color:' + (COND_COR[c] || '#a347ff') + ';border-color:' + (COND_COR[c] || '#a347ff') + '">' + icone(c, 15) + '</span>' : '';
      }).join('');
      var ag = agenteDoToken(token);
      var tmp = meta.temp || {};
      var nomeCheio = String(token.name || (ag && ag.name) || 'Token');
      /* mobile padrão: nome curto (1º nome + número final, ex. "Agente 1"
         de "Agente Teste 1") e sem tag SEM FICHA; expandido mostra tudo */
      var nomeVisivel = nomeCheio;
      if (movelCompacto) {
        var partes = nomeCheio.trim().split(/\s+/).filter(Boolean);
        if (partes.length > 1) {
          nomeVisivel = partes[0];
          if (nomeVisivel.length < 4 && partes[1] && !/^\d+$/.test(partes[1])) nomeVisivel += ' ' + partes[1];
          var ultimo = partes[partes.length - 1];
          if (/^\d+$/.test(ultimo) && nomeVisivel.split(/\s+/).indexOf(ultimo) < 0) nomeVisivel += ' ' + ultimo;
        }
      }
      var cabecalho = '<div class="cf-nome-token" title="' + esc(nomeCheio) + '"><span class="cf-nome-txt">' + esc(nomeVisivel) + '</span>' +
        (ag || movelCompacto ? '' : '<span class="cf-sem-ficha-tag">SEM FICHA</span>') + '</div>' +
        (conds ? '<div class="cf-cond-badges">' + conds + '</div>' : '');
      var modoBarra = expandido ? 'expandido' : (movelCompacto ? 'movel' : 'compacto');
      var barras;
      if (ag) {
        barras = barra(ag.currentPv, ag.maxPv, 'vida', tmp.pv, modoBarra) +
                 barra(ag.currentSan, ag.maxSan, 'sanidade', tmp.san, modoBarra) +
                 barra(ag.currentPe, ag.maxPe, 'esforco', tmp.pe, modoBarra);
        /* dano/cura flutuante quando o PV muda */
        var pvAgora = Number(ag.currentPv) || 0;
        if (pvAnterior[token.id] != null && pvAnterior[token.id] !== pvAgora) {
          var delta = pvAgora - pvAnterior[token.id];
          var fl = document.createElement('div');
          fl.className = 'cf-dano-flutuante' + (delta > 0 ? ' cf-cura' : '');
          fl.textContent = (delta > 0 ? '+' : '') + delta;
          fl.style.left = (tx + w / 2) + 'px';
          fl.style.top = ty + 'px';
          fl.style.fontSize = Math.round(26 * k) + 'px';
          img.appendChild(fl);
          setTimeout(function () { fl.remove(); }, 1700);
        }
        pvAnterior[token.id] = pvAgora;
      } else {
        /* fallback visual: mesmo cartão referência, trilhas vazias —
           token sem ficha nunca fica sem barra/nome na mesa */
        barras = barra(0, 0, 'vida', tmp.pv, modoBarra) +
                 barra(0, 0, 'sanidade', tmp.san, modoBarra) +
                 barra(0, 0, 'esforco', tmp.pe, modoBarra);
      }
      el.dataset.vinculo = ag ? 'ficha' : 'sem-ficha';
      var html = '<div class="cf-status' + (expandido ? '' : ' cf-compacto') + (movelCompacto ? ' cf-movel' : '') + (ag ? '' : ' cf-sem-ficha') + '">' +
        cabecalho + barras + '</div>';
      if (el._html !== html) { el.innerHTML = html; el._html = html; }
      el.style.display = 'block';
      if (movelCompacto && zoom > 0) placementsMovel.push({
        el: el, zoom: zoom, centroX: centroX, ty: ty, hTok: hTok, k: k,
        sobeDisco: sobeDisco, gapAcima: gapAcima, posicao: el.dataset.posicao,
        left: rect.left + (centroX - largura / 2) * zoom, top: topoTela,
        w: largura * zoom, h: alturaEst * zoom, dx: 0, dy: 0,
        tokenTop: rect.top + ty * zoom, tokenBottom: rect.top + (ty + hTok) * zoom
      });
    });
    /* anti-colisão mobile compacto: vizinhos colados em zoom baixo não se
       cobrem — 1º vira pro outro lado do token (perto, rosto livre), 2º
       desloca lateral se a invasão é pequena, 3º empurra vertical com teto.
       Expandido e desktop fora disso. Recalcula do zero a cada chamada. */
    if (placementsMovel.length > 1) {
      var sobrepoe = function (l, t, w, h, q) {
        return Math.min(l + w, q.left + q.w) - Math.max(l, q.left) > 2 &&
               Math.min(t + h, q.top + q.h) - Math.max(t, q.top) > 2;
      };
      placementsMovel.sort(function (a, b) { return (a.top - b.top) || (a.left - b.left); });
      var colocados = [];
      placementsMovel.forEach(function (p) {
        for (var tent = 0; tent < 8; tent++) {
          var conflito = null;
          for (var i = 0; i < colocados.length; i++)
            if (sobrepoe(p.left, p.top, p.w, p.h, colocados[i])) { conflito = colocados[i]; break; }
          if (!conflito) break;
          var viradoTop = p.posicao === 'abaixo' ? p.tokenTop - 4 - p.h : p.tokenBottom + 2;
          var viraLivre = viradoTop >= 6 && viradoTop + p.h <= window.innerHeight - 76 &&
            !colocados.some(function (q) { return sobrepoe(p.left, viradoTop, p.w, p.h, q); });
          if (viraLivre) {
            p.posicao = p.posicao === 'abaixo' ? 'acima' : 'abaixo';
            p.top = viradoTop; p.dy = 0;
            p.el.style.top = (p.posicao === 'acima' ? p.ty - p.gapAcima * p.k : p.ty + p.hTok - p.sobeDisco * p.k) + 'px';
            p.el.style.transform = p.posicao === 'acima' ? 'translate(-50%,-100%)' : 'translate(-50%,0)';
            p.el.dataset.posicao = p.posicao;
            continue;
          }
          var ox = Math.min(p.left + p.w, conflito.left + conflito.w) - Math.max(p.left, conflito.left);
          if (ox <= 64) {
            var dx = ((p.left + p.w / 2) >= (conflito.left + conflito.w / 2) ? 1 : -1) * (ox + 3);
            if (p.left + dx >= 6 && p.left + dx + p.w <= window.innerWidth - 6) {
              p.left += dx; p.dx += dx; continue;
            }
          }
          var novoTop = p.posicao === 'acima' ? conflito.top - p.h - 4 : conflito.top + conflito.h + 4;
          if (novoTop < 6 || novoTop + p.h > window.innerHeight - 76 ||
              Math.abs(p.dy + novoTop - p.top) > p.h * 2.4) break;
          p.dy += novoTop - p.top; p.top = novoTop;
        }
        if (p.dx) p.el.style.left = (p.centroX + p.dx / p.zoom) + 'px';
        if (p.dy) p.el.style.top = (parseFloat(p.el.style.top) + p.dy / p.zoom) + 'px';
        colocados.push(p);
      });
    }
    img.querySelectorAll('.cf-token-info').forEach(function (el) {
      if (!vistos[el.id.replace('cf-info-', '')] && !tokensCena().some(function (t) { return 'cf-info-' + t.id.replace(/[^a-zA-Z0-9_-]/g, '') === el.id; })) el.remove();
    });
  }
  var BARRAS = {
    vida: { nome: 'VIDA', cor: '#9e1420', cor2: '#c1272d', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M10.2 6.2c.3-2 1.4-3.4 3.1-3.9M13.4 2.4c1.6.4 2.6 1.7 2.7 3.6M10.4 6.4C8 5.2 5.3 6.6 4.9 9.2c-.4 3 2 5.3 4.2 7.3 1 2.1 1.9 4.1 2.8 6.1.8-2.2 1.8-4.3 3-6.3 2.3-1.8 4.5-4.1 4.2-7.1-.3-2.7-3-4.2-5.5-3.1-1.1.5-2.1.6-3.2.3z"/><path d="M8.2 9.8c1.2 1.3 2.8 1.8 4.5 1.4M9.6 13.4c1.4.7 3 .6 4.4-.3" opacity=".8"/></svg>' },
    sanidade: { nome: 'SANIDADE', cor: '#6d1b9e', cor2: '#8e24aa', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" style="filter:url(#cf-rabisco)"><path d="M12.1 4.2v15.6M11.9 6.1C10.6 4.3 7.9 3.9 6.2 5.3 4.7 6.6 4.5 8.7 5.7 10.1c-1.6.7-2.2 2.6-1.3 4.1.8 1.4 2.6 1.9 4.1 1.3.9 1.5 2.1 2.2 3.6 2.1M12.2 6.1c1.3-1.8 4-2.2 5.7-.8 1.5 1.3 1.7 3.4.5 4.8 1.6.7 2.2 2.6 1.3 4.1-.8 1.4-2.6 1.9-4.1 1.3-.9 1.5-2.1 2.2-3.5 2.1M8.3 8.2c.9-.5 1.9-.2 2.4.7M15.8 8.2c-.9-.5-1.9-.2-2.4.7M7.6 12.6c.8.6 1.8.5 2.5-.2M16.5 12.6c-.8.6-1.8.5-2.5-.2"/></svg>' },
    esforco: { nome: 'ESFORÇO', cor: '#c07f02', cor2: '#e0a106', icone: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" style="filter:url(#cf-rabisco)"><path d="M12.2 2.4l2.4 5.8 6.1.4-4.7 4.1 1.5 6-5.4-3.2-5.3 3.2 1.5-6L3.7 8.6l6-.5z"/><circle cx="12.1" cy="11.2" r="2"/></svg>' }
  };
  /* modo: 'expandido' completo (rótulo+Temp.+setas) | 'compacto' desktop
     padrão (rótulo+número+Temp.) | 'movel' mobile padrão (medalhão+
     número, sem rótulo/Temp.; temp>0 vira só um "+N" discreto) */
  function barra(atual, max, tipo, temp, modo) {
    var b = BARRAS[tipo] || BARRAS.vida;
    atual = Number(atual) || 0; max = Number(max) || 0; temp = Number(temp) || 0;
    var pct = max > 0 ? Math.max(0, Math.min(100, atual / max * 100)) : 0;
    var numero = max > 0 ? atual + '/' + max : '—/—';
    var trilho = '<div class="cf-barra' + (pct <= 30 && max > 0 ? ' cf-baixa' : '') + '" role="meter" aria-label="' + b.nome + ' ' + atual + ' de ' + max + (temp ? ', temporário ' + temp : '') + '">' +
      '<i style="width:' + pct + '%;background:linear-gradient(180deg,' + b.cor2 + ',' + b.cor + ' 55%,' + b.cor + ')"></i>';
    if (modo === 'movel') {
      return '<div class="cf-barra-linha cf-mini-linha">' +
        '<span class="cf-medalhao" style="background:radial-gradient(circle at 38% 30%,' + b.cor2 + ',' + b.cor + ' 72%)">' + b.icone + '</span>' +
        trilho + '<b><span class="cf-barra-num">' + numero + '</span>' +
        (temp > 0 ? '<span class="cf-barra-temp-mini">+' + temp + '</span>' : '') + '</b></div></div>';
    }
    if (modo === 'compacto') {
      return '<div class="cf-barra-linha cf-mini-linha">' +
        '<span class="cf-medalhao" style="background:radial-gradient(circle at 38% 30%,' + b.cor2 + ',' + b.cor + ' 72%)">' + b.icone + '</span>' +
        trilho + '<b><span class="cf-barra-rotulo">' + b.nome + '</span>' +
        '<span class="cf-barra-num">' + numero + '</span>' +
        '<span class="cf-barra-temp-mini">Temp. ' + temp + '</span></b></div></div>';
    }
    return '<div class="cf-barra-linha"><div class="cf-barra-topo"><span class="cf-barra-nome">' + b.nome + '</span>' +
      '<span class="cf-barra-temp">Temp. &lsaquo; <b>' + temp + '</b> &rsaquo;</span></div>' +
      '<span class="cf-medalhao" style="background:radial-gradient(circle at 38% 30%,' + b.cor2 + ',' + b.cor + ' 72%)">' + b.icone + '</span>' +
      trilho +
      '<b><span class="cf-seta">&lsaquo;</span><span>' + numero + '</span><span class="cf-seta">&rsaquo;</span></b></div></div>';
  }
  /* ---------- snap ---------- */
  function verificarSnap() {
    if (!F || !F.grid.snap || !F.grid.on) return;
    var mudou = false;
    tokensCena().forEach(function (t) {
      if (!t.styles) return;
      var ant = tokenPosAnterior[t.id];
      var atual = t.styles.x + ',' + t.styles.y;
      if (ant && ant !== atual) mudou = true;
      tokenPosAnterior[t.id] = atual;
    });
    if (!mudou) return;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(function () {
      var size = F.grid.size, alterou = false;
      tokensCena().forEach(function (t) {
        if (!t.styles) return;
        var nx = Math.round(t.styles.x / size) * size, ny = Math.round(t.styles.y / size) * size;
        if (nx !== t.styles.x || ny !== t.styles.y) { t.styles.x = nx; t.styles.y = ny; alterou = true; }
        tokenPosAnterior[t.id] = t.styles.x + ',' + t.styles.y;
      });
      if (alterou && vtt) api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt }).catch(function () {});
    }, 900);
  }

  /* ---------- áudio ---------- */
  function aplicarAudio() {
    if (!F) return;
    var a = F.audio || {};
    var chave = [a.url, a.tocando, a.ts].join('|');
    var btn = document.getElementById('cf-audio-btn');
    if (!a.url || !a.tocando) {
      if (audioEl) { audioEl.pause(); }
      if (btn) btn.remove();
      audioEstadoAplicado = chave; return;
    }
    if (!audioEl) { audioEl = new Audio(); audioEl.loop = true; }
    if (audioEl.src !== a.url) audioEl.src = a.url;
    audioEl.volume = Math.max(0, Math.min(1, (a.volume == null ? 0.7 : a.volume) * volumeLocal / 0.7));
    if (audioEstadoAplicado !== chave) {
      audioEstadoAplicado = chave;
      audioEl.play().then(function () { var b = document.getElementById('cf-audio-btn'); if (b) b.remove(); })
        .catch(function () {
          if (!document.getElementById('cf-audio-btn') && document.body) {
            var b = document.createElement('button'); b.id = 'cf-audio-btn'; b.type = 'button';
            b.textContent = '♪ Ouvir ambiente'; b.title = a.nome || 'Áudio ambiente';
            b.addEventListener('click', function () { audioEl.play().catch(function () {}); b.remove(); });
            document.body.appendChild(b);
          }
        });
    }
  }

  /* ---------- reparo tokens inflados (87/88) ----------
     A auto-escala antiga do shim multiplicava o tamanho salvo a cada
     abertura com zoom baixo: tokens de 110 viraram 380+.
     88: REPETÍVEL (sem trava 1x — se inflar de novo, repara de novo),
     limiar de mediana 1,6x a grade + cap individual absurdo, e boss
     manual nunca é desfeito: token com meta.preservarTamanho fica fora
     da mediana e da escala; cena que o mestre ajustou com Tokens +/-
     (tamanhoManualCena) só muda pelo botão Reparar (forçado, limiar
     menor). Jogador vê o cap visual na hora (fatorCapCena); quem
     persiste é o mestre. Recarrega 1x por assinatura de tamanhos. */
  var normalizandoTokens = false;
  function normalizarTokensInflados(forcar) {
    if (!souMestre || !vtt || !vtt.cenas || normalizandoTokens) return false;
    var grade = (F && F.grid && F.grid.size) || 150;
    var alterou = false;
    vtt.cenas.forEach(function (cena) {
      if (!forcar && F.tamanhoManualCena && F.tamanhoManualCena[cena.id]) return;
      var toks = (cena.tokens || []).filter(function (t) {
        var m = (F.tokensMeta && F.tokensMeta[t.id]) || {};
        return t.styles && t.styles.w > 0 && !m.preservarTamanho;
      });
      if (toks.length < 2) return;
      var larguras = toks.map(function (t) { return t.styles.w; }).sort(function (a, b) { return a - b; });
      var mediana = larguras[Math.floor(larguras.length / 2)];
      var limiar = grade * (forcar ? 1.25 : 1.6);
      var fatorCena = mediana > limiar ? grade / mediana : 1;
      toks.forEach(function (t) {
        var w0 = t.styles.w, h0 = t.styles.h || w0;
        var fator = fatorCena;
        /* cap individual: token absurdo mesmo com mediana normal */
        if (w0 * fator > grade * 3.5) fator = Math.min(fator, (grade * 2.4) / w0);
        if (fator >= 1) return;
        var w1 = Math.max(64, Math.round(w0 * fator));
        var h1 = Math.max(64, Math.round(h0 * fator));
        if (w1 === w0 && h1 === h0) return;
        t.styles.x = Math.round(t.styles.x + (w0 - w1) / 2);
        t.styles.y = Math.round(t.styles.y + (h0 - h1) / 2);
        t.styles.w = w1; t.styles.h = h1;
        alterou = true;
      });
      if (forcar && F.tamanhoManualCena) delete F.tamanhoManualCena[cena.id];
    });
    if (!alterou) return false;
    normalizandoTokens = true;
    Promise.all([
      api('/api/fs/set', { path: 'vtt/' + campanhaId, data: vtt }),
      salvar()
    ]).then(function () {
      normalizandoTokens = false;
      atualizarTokensInfo();
      var assinatura = vtt.cenas.map(function (c) {
        return (c.tokens || []).map(function (t) { return t.styles && t.styles.w; }).join(',');
      }).join('|');
      var chave = 'cris-tokens-normalizados-' + campanhaId;
      var ja = false;
      try { ja = sessionStorage.getItem(chave) === assinatura; sessionStorage.setItem(chave, assinatura); } catch (e) {}
      if (!ja) location.reload();
    }).catch(function () { normalizandoTokens = false; });
    return true;
  }

  /* ---------- sincronização ---------- */
  function sincronizar() {
    if (!campanhaId || document.hidden) return;
    Promise.all([
      api('/api/fs/get', { path: 'mesaExtras/' + campanhaId }).catch(function () { return null; }),
      api('/api/fs/get', { path: 'vtt/' + campanhaId }).catch(function () { return null; }),
      api('/api/fs/query', { collection: 'characters', filters: [{ field: 'campaignDocId', op: '==', value: campanhaId }] }).catch(function () { return null; })
    ]).then(function (rs) {
      var doc = rs[0] && rs[0].doc && rs[0].doc.data;
      var novoF = (doc && doc.foundry) || padrao();
      var hash = JSON.stringify(novoF);
      var mudou = hash !== ultimoHash;
      if (mudou) {
        F = Object.assign(padrao(), novoF);
        F.grid = Object.assign(padrao().grid, novoF.grid || {});
        F.cenas = novoF.cenas || {}; F.tokensMeta = novoF.tokensMeta || {};
        F.audio = Object.assign(padrao().audio, novoF.audio || {});
        ultimoHash = hash;
        (F.pings || []).forEach(function (p) {
          if (!pingsVistos[p.id]) {
            pingsVistos[p.id] = true;
            if (Date.now() - p.ts < 8000) pingsAtivos.push({ x: p.x, y: p.y, autor: p.autor, inicio: Date.now() });
          }
        });
      }
      if (rs[1] && rs[1].doc) {
        vtt = rs[1].doc.data;
        cenaId = souMestre ? (vtt.currentCena || cenaId) : (vtt.currentPlayersCena || vtt.currentCena || cenaId);
        if (!cenaId && vtt.cenas && vtt.cenas[0]) cenaId = vtt.cenas[0].id;
      }
      if (rs[2] && rs[2].docs) agentes = rs[2].docs.map(function (d) { return Object.assign({ id: d.id }, d.data); });
      if (normalizarTokensInflados()) return;
      if (F && cenaId) { cenaF(); desenharTudo(); atualizarTokensInfo(); aplicarAudio(); verificarSnap(); if (painelAberto && mudou) montarPainel(); }
    }).catch(function () {});
  }

  /* ---------- interação no canvas ---------- */
  var arrastando = null, ponteiros = {};
  function cancelarGesto() {
    /* 2º dedo = pinch/pan do mapa: desfaz o traço/régua/névoa em andamento */
    arrastando = null; desenhoAtual = null; nevoaAtual = []; reguaLocal = null; desenharTudo();
  }
  function ligarCanvas() {
    if (!canvas || canvas._cfLigado) return;
    canvas._cfLigado = true;
    /* 1 dedo com ferramenta ativa não pode virar pan do shim; 2 dedos passam pro pinch */
    ['touchstart', 'touchmove'].forEach(function (t) {
      canvas.addEventListener(t, function (ev) {
        if (ferramenta === 'mover') return;
        if (ev.touches.length >= 2) { cancelarGesto(); return; }
        ev.stopPropagation();
      }, { passive: true });
    });
    canvas.addEventListener('pointerdown', function (ev) {
      ponteiros[ev.pointerId] = true;
      if (Object.keys(ponteiros).length >= 2) { cancelarGesto(); return; }
      var p = paraMapa(ev.clientX, ev.clientY); if (!p || !F) return;
      ev.preventDefault(); canvas.setPointerCapture(ev.pointerId);
      if (ferramenta === 'ping') { ping(p); return; }
      if (ferramenta === 'regua') { arrastando = { tipo: 'regua', x1: p.x, y1: p.y }; reguaLocal = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, ts: Date.now() }; }
      else if (ferramenta === 'desenho') { desenhoAtual = { cor: corDesenho, largura: 7, autor: meuUid, pontos: [[Math.round(p.x), Math.round(p.y)]] }; arrastando = { tipo: 'desenho' }; }
      else if (ferramenta === 'nevoa' && souMestre) { arrastando = { tipo: 'nevoa' }; pintarNevoa(p); }
      else if (ferramenta === 'luz' && souMestre) {
        cenaF().luz.pontos.push({ x: Math.round(p.x), y: Math.round(p.y), r: 320 });
        cenaF().luz.on = true; salvar(); desenharTudo(); montarPainel();
      }
      desenharTudo();
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (Object.keys(ponteiros).length >= 2) return;
      if (!arrastando) return;
      var p = paraMapa(ev.clientX, ev.clientY); if (!p) return;
      ev.preventDefault();
      if (arrastando.tipo === 'regua') { reguaLocal.x2 = p.x; reguaLocal.y2 = p.y; }
      else if (arrastando.tipo === 'desenho' && desenhoAtual) {
        var ult = desenhoAtual.pontos[desenhoAtual.pontos.length - 1];
        if (Math.hypot(p.x - ult[0], p.y - ult[1]) > 8) desenhoAtual.pontos.push([Math.round(p.x), Math.round(p.y)]);
      } else if (arrastando.tipo === 'nevoa') pintarNevoa(p);
      desenharTudo();
    });
    function fim(ev) {
      delete ponteiros[ev.pointerId];
      if (!arrastando) return;
      var tipo = arrastando.tipo; arrastando = null;
      if (tipo === 'regua' && reguaLocal) {
        F.regua = { x1: Math.round(reguaLocal.x1), y1: Math.round(reguaLocal.y1), x2: Math.round(reguaLocal.x2), y2: Math.round(reguaLocal.y2), autor: meuNome, ts: Date.now() };
        salvar();
        setTimeout(function () { reguaLocal = null; desenharTudo(); }, 4200);
      } else if (tipo === 'desenho' && desenhoAtual) {
        if (desenhoAtual.pontos.length > 1) { cenaF().desenhos.push(desenhoAtual); cenaF().desenhos = cenaF().desenhos.slice(-120); salvar(); }
        desenhoAtual = null;
      } else if (tipo === 'nevoa') {
        if (modoNevoa === 'revelar') cenaF().nevoa.revelado = (cenaF().nevoa.revelado || []).concat(nevoaAtual).slice(-400);
        else cenaF().nevoa.revelado = (cenaF().nevoa.revelado || []).filter(function (c) {
          return !nevoaAtual.some(function (n) { return Math.hypot(c.x - n.x, c.y - n.y) < n.r; });
        });
        nevoaAtual = []; salvar();
      }
      desenharTudo();
    }
    canvas.addEventListener('pointerup', fim);
    canvas.addEventListener('pointercancel', fim);
  }
  function pintarNevoa(p) {
    var ult = nevoaAtual[nevoaAtual.length - 1];
    if (!ult || Math.hypot(p.x - ult.x, p.y - ult.y) > pincelNevoa * 0.45)
      nevoaAtual.push({ x: Math.round(p.x), y: Math.round(p.y), r: pincelNevoa });
  }
  function ping(p) {
    var item = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), x: Math.round(p.x), y: Math.round(p.y), autor: meuNome, ts: Date.now() };
    pingsVistos[item.id] = true;
    pingsAtivos.push({ x: item.x, y: item.y, autor: meuNome, inicio: Date.now() });
    F.pings = (F.pings || []).concat([item]).slice(-20);
    salvar(); desenharTudo();
  }
  /* Alt+clique / toque longo = ping mesmo na ferramenta mover */
  document.addEventListener('click', function (ev) {
    if (!campanhaId || !ev.altKey) return;
    var p = paraMapa(ev.clientX, ev.clientY); if (p && mapaEl() && ev.target.closest('.map-container')) ping(p);
  }, true);

  /* ---------- toolbar + painel ---------- */
  var FERRAMENTAS = [
    ['mover', '✋', 'Mover tokens', 'Mover'], ['regua', '📏', 'Régua', 'Régua'], ['ping', '📍', 'Ping', 'Ping'],
    ['desenho', '✏️', 'Desenhar', 'Desenho'], ['nevoa', '🌫', 'Névoa (mestre)', 'Névoa'], ['luz', '🕯', 'Luz (mestre)', 'Luz']
  ];
  /* trilho ao LADO da navbar nativa (desktop: barra vertical esquerda;
     mobile: barra inferior) — nunca sobreposta, sem fragmentos atrás.
     Painel abre ao lado do trilho. Reposiciona a cada montar/resize. */
  function posicionarToolbar() {
    var tools = document.getElementById('cf-tools');
    if (!tools) return;
    var nav = document.querySelector('.virtual-table-container .navbar-container') ||
              document.querySelector('.navbar-container');
    var raiz = document.documentElement;
    var navRect = nav && nav.getBoundingClientRect();
    if (navRect && navRect.width > 0 && navRect.height > navRect.width && navRect.left < 48) {
      var esquerda = Math.round(navRect.right) + 10;
      raiz.style.setProperty('--cf-tools-left', esquerda + 'px');
      raiz.style.setProperty('--cf-painel-left', (esquerda + tools.offsetWidth + 10) + 'px');
    } else {
      raiz.style.setProperty('--cf-tools-left', '8px');
      raiz.style.setProperty('--cf-painel-left', (8 + tools.offsetWidth + 10) + 'px');
    }
    /* teto de altura + desvio do zoom (canto inferior esquerdo mobile) */
    var navH = navRect && navRect.width > navRect.height ? navRect.height : 0;
    tools.style.maxHeight = 'calc(100dvh - ' + Math.round(navH + 24) + 'px)';
    tools.style.overflowY = 'auto';
    tools.style.scrollbarWidth = 'none';
    var zoomEl = document.querySelector('.zoom-button-container');
    var zr = zoomEl && zoomEl.getBoundingClientRect();
    var tr = tools.getBoundingClientRect();
    if (zr && zr.width > 0 && tr.bottom > zr.top - 8 && tr.left < zr.right && tr.right > zr.left) {
      tools.style.top = Math.max(tr.height / 2 + 8, zr.top - 8 - tr.height / 2) + 'px';
    } else {
      tools.style.top = '';
    }
  }
  window.addEventListener('resize', function () { posicionarToolbar(); atualizarTokensInfo(); });
  function montarToolbar() {
    var el = document.getElementById('cf-tools');
    if (!el) {
      el = document.createElement('div'); el.id = 'cf-tools'; el.setAttribute('role', 'toolbar');
      el.setAttribute('aria-label', 'Ferramentas da mesa');
      document.body.appendChild(el);
    }
    var html = FERRAMENTAS.filter(function (f) { return souMestre || (f[0] !== 'nevoa' && f[0] !== 'luz'); })
      .map(function (f) { return '<button type="button" data-ferramenta="' + f[0] + '" title="' + f[2] + '" aria-label="' + f[2] + '" aria-pressed="' + (ferramenta === f[0]) + '" class="' + (ferramenta === f[0] ? 'cf-ativa' : '') + '"><span>' + icone(f[0], 23) + '</span><small>' + f[3] + '</small></button>'; }).join('') +
      '<button type="button" data-ferramenta="painel" title="Grade, áudio, condições" aria-label="Configurações da mesa" aria-pressed="' + painelAberto + '" class="' + (painelAberto ? 'cf-ativa' : '') + '"><span>' + icone('mesa', 23) + '</span><small>Mesa</small></button>';
    if (el._html !== html) {
      el.innerHTML = html; el._html = html;
      el.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          var f = b.getAttribute('data-ferramenta');
          if (f === 'painel') { painelAberto = !painelAberto; montarPainel(); }
          else { ferramenta = ferramenta === f ? 'mover' : f; if (ferramenta !== 'mover' && (f === 'desenho' || f === 'nevoa' || f === 'luz')) { painelAberto = true; montarPainel(); } }
          montarToolbar(); garantirCanvas(); desenharTudo();
        });
      });
    }
    posicionarToolbar();
  }
  function montarPainel() {
    var el = document.getElementById('cf-painel');
    if (document.body) document.body.classList.toggle('cf-painel-aberto', !!(painelAberto && F));
    if (!painelAberto || !F) { if (el) el.remove(); return; }
    painelScroll = el ? el.scrollTop : 0;
    if (!el) { el = document.createElement('div'); el.id = 'cf-painel';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ferramentas da mesa');
      document.body.appendChild(el);
      ['wheel', 'touchmove'].forEach(function (t) { el.addEventListener(t, function (ev) { ev.stopPropagation(); }, { passive: true }); }); }
    var g = F.grid, cf = cenaF(), a = F.audio;
    var tokens = tokensCena();
    el.innerHTML =
      '<div class="cf-painel-topo"><strong>Ferramentas da mesa</strong><button type="button" id="cf-painel-fechar" aria-label="Fechar ferramentas">✕</button></div>' +
      '<h3>Grade</h3>' +
      (souMestre
        ? '<label>Mostrar grade <input type="checkbox" id="cf-grid-on" ' + (g.on ? 'checked' : '') + '></label>' +
          '<label>Tamanho do quadrado (px) <input type="number" id="cf-grid-size" min="30" max="500" step="5" value="' + g.size + '"></label>' +
          '<label>Metros por quadrado <input type="number" id="cf-grid-metros" min="0.5" max="10" step="0.5" value="' + g.metros + '"></label>' +
          '<label>Opacidade <input type="range" id="cf-grid-op" min="0.05" max="0.9" step="0.05" value="' + g.opacidade + '"></label>' +
          '<label>Encaixar token na grade (snap) <input type="checkbox" id="cf-grid-snap" ' + (g.snap ? 'checked' : '') + '></label>'
        : '<p class="cf-dica">Grade ' + (g.on ? 'ligada' : 'desligada') + ' · quadrado = ' + g.metros + ' m. O mestre configura.</p>') +
      '<h3>Desenho</h3><div class="cf-cores">' +
        CORES.map(function (c) { return '<button type="button" data-cor="' + c[0] + '" title="' + c[1] + '" aria-label="Cor ' + c[1] + '" style="background:' + c[0] + '" class="' + (corDesenho === c[0] ? 'cf-ativa' : '') + '"></button>'; }).join('') + '</div>' +
      '<div class="cf-botoes" style="margin-top:.45rem"><button type="button" id="cf-desenho-undo">Desfazer meu traço</button>' +
      (souMestre ? '<button type="button" id="cf-desenho-limpar">Limpar desenhos</button>' : '') + '</div>' +
      (souMestre
        ? '<h3>Névoa de guerra</h3>' +
          '<label>Ligada <input type="checkbox" id="cf-nevoa-on" ' + (cf.nevoa.on ? 'checked' : '') + '></label>' +
          '<div class="cf-botoes"><button type="button" id="cf-nevoa-revelar" class="' + (modoNevoa === 'revelar' ? 'cf-ativa' : '') + '">Revelar</button>' +
          '<button type="button" id="cf-nevoa-esconder" class="' + (modoNevoa === 'esconder' ? 'cf-ativa' : '') + '">Esconder</button></div>' +
          '<label>Pincel <input type="range" id="cf-nevoa-pincel" min="60" max="500" step="20" value="' + pincelNevoa + '"></label>' +
          '<div class="cf-botoes"><button type="button" id="cf-nevoa-cobrir">Cobrir tudo</button><button type="button" id="cf-nevoa-tudo">Revelar tudo</button></div>' +
          '<p class="cf-dica">Com a ferramenta Névoa, arrasta no mapa pra revelar/esconder pros jogadores.</p>' +
          '<h3>Iluminação</h3>' +
          '<label>Ligada <input type="checkbox" id="cf-luz-on" ' + (cf.luz.on ? 'checked' : '') + '></label>' +
          '<label>Escuridão <input type="range" id="cf-luz-escuro" min="0.15" max="0.92" step="0.05" value="' + cf.luz.escuro + '"></label>' +
          '<div class="cf-botoes"><button type="button" id="cf-luz-limpar">Remover luzes (' + (cf.luz.pontos || []).length + ')</button></div>' +
          '<p class="cf-dica">Com a ferramenta Luz, clica no mapa pra colocar uma luz.</p>'
        : '') +
      '<h3>Barras e condições</h3>' +
      (tokens.length
        ? '<select id="cf-token-sel">' + tokens.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') + '</option>'; }).join('') + '</select>' +
          '<label style="margin-top:.4rem">Agente da ficha</label><select id="cf-token-agente"><option value="">— pelo nome do token —</option>' +
          agentes.map(function (ag) { return '<option value="' + esc(ag.id) + '">' + esc(ag.name || 'Agente') + ' (PV ' + (ag.currentPv || 0) + '/' + (ag.maxPv || 0) + ')</option>'; }).join('') + '</select>' +
          '<div class="cf-cond" style="margin-top:.5rem">' + CONDICOES.map(function (c) {
            return '<button type="button" data-cond="' + c[0] + '" style="color:' + (COND_COR[c[0]] || '#e9d5ff') + '">' + icone(c[0], 17) + ' ' + c[2] + '</button>'; }).join('') + '</div>' +
          '<div class="cf-botoes" style="margin-top:.5rem;align-items:end">' +
          '<label style="flex:1">Temp. Vida<input type="number" id="cf-temp-pv" min="0" max="99" style="width:100%"></label>' +
          '<label style="flex:1">Temp. Sanidade<input type="number" id="cf-temp-san" min="0" max="99" style="width:100%"></label>' +
          '<label style="flex:1">Temp. Esforço<input type="number" id="cf-temp-pe" min="0" max="99" style="width:100%"></label></div>' +
          '<label>Preservar tamanho deste token (boss manual) <input type="checkbox" id="cf-token-preservar"></label>' +
          (souMestre ? '<div class="cf-botoes"><button type="button" id="cf-reparar-tokens">Reparar tamanhos dos tokens</button></div>' : '') +
          '<p class="cf-dica">Vida, Sanidade e Esforço vêm da ficha e atualizam sozinhos (vínculo automático por nome/jogador); o Temp. fica salvo neste token. Token sem ficha mostra o cartão vazio. O reparo de tamanho é repetível e não desfaz boss preservado.</p>'
        : '<p class="cf-dica">Nenhum token nesta cena ainda.</p>') +
      '<h3>Áudio ambiente</h3>' +
      (souMestre
        ? '<input type="url" id="cf-audio-url" placeholder="Link direto do mp3/ogg…" value="' + esc(a.url || '') + '">' +
          '<div class="cf-botoes" style="margin-top:.45rem"><button type="button" id="cf-audio-tocar">' + (a.tocando ? '⏸ Pausar pra todos' : '▶ Tocar pra todos') + '</button>' +
          '<label style="flex:1">Enviar mp3 <input type="file" id="cf-audio-file" accept="audio/*" style="max-width:9rem"></label></div>' +
          '<label>Volume da mesa <input type="range" id="cf-audio-vol" min="0" max="1" step="0.05" value="' + (a.volume == null ? 0.7 : a.volume) + '"></label>'
        : '<p class="cf-dica">' + (a.tocando ? 'Tocando: ' + esc(a.nome || 'ambiente') : 'O mestre controla o áudio ambiente.') + '</p>') +
      '<label>Meu volume <input type="range" id="cf-audio-vol-local" min="0" max="1.4" step="0.05" value="' + volumeLocal + '"></label>' +
      (souMestre
        ? '<h3>' + icone('modulos', 18) + ' Módulos do Foundry (compat)</h3>' +
          '<input type="url" id="cf-mod-url" placeholder="URL do module.json…">' +
          '<div class="cf-botoes" style="margin-top:.45rem"><button type="button" id="cf-mod-instalar">Instalar módulo</button></div>' +
          '<div id="cf-mod-lista" class="cf-dica" style="margin-top:.4rem"></div>' +
          '<p class="cf-dica">Compat parcial: Hooks, game, settings e UI simples rodam; módulos que mexem no canvas PIXI do Foundry não. Código de módulo roda na página — só instale de fonte confiável.</p>' +
          '<h3>' + icone('mapa', 18) + ' Importar cena do Foundry</h3>' +
          '<label>Arquivo JSON da cena <input type="file" id="cf-cena-file" accept="application/json,.json" style="max-width:10rem"></label>' +
          '<p class="cf-dica">Importa mapa, grade, tokens, luzes e desenhos. Paredes/visão não vêm. Se o fundo for caminho local do Foundry, troque a imagem da cena depois.</p>'
        : '<h3>' + icone('modulos', 18) + ' Módulos do Foundry</h3><div id="cf-mod-lista" class="cf-dica"></div>') +
      '<p class="cf-dica">Atalhos: Alt+clique no mapa = ping · 📏 arrasta pra medir.</p>';
    ligarPainel(el);
  }
  function ligarPainel(el) {
    function on(id, ev, fn) { var n = el.querySelector('#' + id); if (n) n.addEventListener(ev, fn); }
    on('cf-grid-on', 'change', function (e) { F.grid.on = e.target.checked; salvar(); desenharTudo(); });
    on('cf-grid-size', 'change', function (e) { F.grid.size = Math.max(30, Math.min(500, Number(e.target.value) || 150)); salvar(); desenharTudo(); });
    on('cf-grid-metros', 'change', function (e) { F.grid.metros = Math.max(0.5, Math.min(10, Number(e.target.value) || 1.5)); salvar(); });
    on('cf-grid-op', 'input', function (e) { F.grid.opacidade = Number(e.target.value); desenharTudo(); salvarDebounced(); });
    on('cf-grid-snap', 'change', function (e) { F.grid.snap = e.target.checked; salvar(); });
    el.querySelectorAll('[data-cor]').forEach(function (b) {
      b.addEventListener('click', function () { corDesenho = b.getAttribute('data-cor'); ferramenta = 'desenho'; montarToolbar(); garantirCanvas(); montarPainel(); });
    });
    on('cf-desenho-undo', 'click', function () {
      var ds = cenaF().desenhos;
      for (var i = ds.length - 1; i >= 0; i--) if (ds[i].autor === meuUid) { ds.splice(i, 1); break; }
      salvar(); desenharTudo();
    });
    on('cf-desenho-limpar', 'click', function () { cenaF().desenhos = []; salvar(); desenharTudo(); });
    on('cf-nevoa-on', 'change', function (e) { cenaF().nevoa.on = e.target.checked; salvar(); desenharTudo(); });
    on('cf-nevoa-revelar', 'click', function () { modoNevoa = 'revelar'; ferramenta = 'nevoa'; montarToolbar(); garantirCanvas(); montarPainel(); });
    on('cf-nevoa-esconder', 'click', function () { modoNevoa = 'esconder'; ferramenta = 'nevoa'; montarToolbar(); garantirCanvas(); montarPainel(); });
    on('cf-nevoa-pincel', 'input', function (e) { pincelNevoa = Number(e.target.value); });
    on('cf-nevoa-cobrir', 'click', function () { cenaF().nevoa.revelado = []; cenaF().nevoa.on = true; salvar(); desenharTudo(); montarPainel(); });
    on('cf-nevoa-tudo', 'click', function () {
      var n = natural(); cenaF().nevoa.on = true;
      cenaF().nevoa.revelado = [{ x: n.w / 2, y: n.h / 2, r: Math.hypot(n.w, n.h) }];
      salvar(); desenharTudo(); montarPainel();
    });
    on('cf-luz-on', 'change', function (e) { cenaF().luz.on = e.target.checked; salvar(); desenharTudo(); });
    on('cf-luz-escuro', 'input', function (e) { cenaF().luz.escuro = Number(e.target.value); desenharTudo(); salvarDebounced(); });
    on('cf-luz-limpar', 'click', function () { cenaF().luz.pontos = []; salvar(); desenharTudo(); montarPainel(); });
    var sel = el.querySelector('#cf-token-sel');
    function metaSel() {
      if (!sel) return null;
      if (!F.tokensMeta[sel.value]) F.tokensMeta[sel.value] = { condicoes: [], charId: '' };
      return F.tokensMeta[sel.value];
    }
    function pintarCond() {
      var meta = metaSel(); if (!meta) return;
      el.querySelectorAll('[data-cond]').forEach(function (b) {
        b.classList.toggle('cf-ativa', (meta.condicoes || []).indexOf(b.getAttribute('data-cond')) >= 0);
      });
      var ag = el.querySelector('#cf-token-agente'); if (ag) ag.value = meta.charId || '';
      var pres = el.querySelector('#cf-token-preservar'); if (pres) pres.checked = !!meta.preservarTamanho;
      var tmp = meta.temp || {};
      [['cf-temp-pv', tmp.pv], ['cf-temp-san', tmp.san], ['cf-temp-pe', tmp.pe]].forEach(function (par) {
        var n = el.querySelector('#' + par[0]); if (n) n.value = Number(par[1]) || 0;
      });
    }
    if (sel) { sel.addEventListener('change', pintarCond); pintarCond(); }
    [['cf-temp-pv', 'pv'], ['cf-temp-san', 'san'], ['cf-temp-pe', 'pe']].forEach(function (par) {
      on(par[0], 'change', function (e) {
        var m = metaSel(); if (!m) return;
        if (!m.temp) m.temp = {};
        m.temp[par[1]] = Math.max(0, Math.min(99, Number(e.target.value) || 0));
        salvar(); atualizarTokensInfo();
      });
    });
    on('cf-token-agente', 'change', function (e) { var m = metaSel(); if (m) { m.charId = e.target.value; salvar(); atualizarTokensInfo(); } });
    on('cf-token-preservar', 'change', function (e) { var m = metaSel(); if (m) { m.preservarTamanho = e.target.checked; salvar(); atualizarTokensInfo(); } });
    on('cf-reparar-tokens', 'click', function (e) {
      e.target.textContent = 'Reparando…';
      var mexeu = normalizarTokensInflados(true);
      if (!mexeu) { e.target.textContent = 'Tamanhos já normais ✓'; atualizarTokensInfo(); }
    });
    el.querySelectorAll('[data-cond]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = metaSel(); if (!m) return;
        var c = b.getAttribute('data-cond'), i = (m.condicoes || []).indexOf(c);
        if (i >= 0) m.condicoes.splice(i, 1); else m.condicoes.push(c);
        salvar(); pintarCond(); atualizarTokensInfo();
      });
    });
    on('cf-audio-tocar', 'click', function () {
      var url = el.querySelector('#cf-audio-url').value.trim();
      if (!url && !F.audio.tocando) return;
      F.audio.url = url || F.audio.url;
      F.audio.nome = F.audio.url.split('/').pop().split('?')[0] || 'ambiente';
      F.audio.tocando = !F.audio.tocando; F.audio.ts = Date.now();
      salvar(); aplicarAudio(); montarPainel();
    });
    on('cf-audio-vol', 'input', function (e) { F.audio.volume = Number(e.target.value); aplicarAudio(); salvarDebounced(); });
    on('cf-audio-vol-local', 'input', function (e) { volumeLocal = Number(e.target.value); aplicarAudio(); });
    el.scrollTop = painelScroll || 0;
    on('cf-painel-fechar', 'click', function () { painelAberto = false; montarPainel(); montarToolbar(); });
    if (window.CrisFoundryCompat) CrisFoundryCompat.ligarPainel(el, { campanhaId: campanhaId, souMestre: souMestre, F: F, salvar: salvar, vtt: function () { return vtt; } });
    on('cf-audio-file', 'change', function (e) {
      var file = e.target.files && e.target.files[0]; if (!file) return;
      enviarAudio(file, el);
    });
  }
  function enviarAudio(file, el) {
    var btn = el.querySelector('#cf-audio-tocar');
    if (btn) btn.textContent = 'Enviando…';
    var nome = 'audios/' + Date.now() + '-' + file.name.replace(/[^\w.\-]+/g, '_');
    fetch('/v0/b/cris-ordem-paranormal.appspot.com/o?name=' + encodeURIComponent(nome),
      { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'audio/mpeg' }, body: file })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error && d.error.message || ('HTTP ' + r.status)); return d; }); })
      .then(function (d) {
        var token = d.downloadTokens || '';
        F.audio.url = '/v0/b/cris-ordem-paranormal.appspot.com/o/' + encodeURIComponent(nome) + '?alt=media' + (token ? '&token=' + token : '');
        F.audio.nome = file.name; F.audio.tocando = true; F.audio.ts = Date.now();
        salvar(); aplicarAudio(); montarPainel();
      })
      .catch(function () { if (btn) btn.textContent = 'Falhou o envio — tenta o link'; });
  }

  /* ---------- montagem ---------- */
  function montar() {
    var m = location.pathname.match(/^\/mesa-virtual\/([^/]+)/);
    if (!m) {
      if (campanhaId) {
        campanhaId = null; F = null; vtt = null; cenaId = null;
        ['cf-tools', 'cf-painel', 'cf-audio-btn'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
        if (document.body) document.body.classList.remove('cf-painel-aberto'); painelAberto = false; ferramenta = 'mover';
        if (audioEl) audioEl.pause();
        if (poll) { clearInterval(poll); poll = null; }
      }
      return;
    }
    if (campanhaId !== m[1]) {
      campanhaId = m[1]; F = padrao(); ultimoHash = ''; pingsVistos = {}; pingsAtivos = []; tokenPosAnterior = {};
      fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.user) { meuUid = d.user.uid; meuNome = d.user.displayName || meuNome; } verificarMestre(); }).catch(function () {});
      verificarMestre();
      sincronizar();
      if (poll) clearInterval(poll);
      poll = setInterval(sincronizar, 1800);
    }
    if (mapaEl()) { garantirCanvas(); ligarCanvas(); montarToolbar(); }
  }
  function verificarMestre() {
    if (!campanhaId) return;
    api('/api/fs/get', { path: 'campaigns/' + campanhaId }).then(function (d) {
      var c = d && d.doc && d.doc.data;
      var era = souMestre;
      souMestre = !!(c && meuUid && c.uid === meuUid);
      if (era !== souMestre) { montarToolbar(); if (painelAberto) montarPainel(); desenharTudo(); }
    }).catch(function () {});
  }
  setInterval(montar, 1100); montar();
})();

/* ===== Compatibilidade parcial com módulos do Foundry VTT (80) =====
   NÃO é o Foundry: sem canvas PIXI, sem documentos/LevelDB, sem sistema.
   Roda módulos simples que usam Hooks/game/settings/ui/Roll/ChatMessage.
   Importa module.json (esmodules+styles+lang) e cenas exportadas em JSON. */
(function () {
  'use strict';
  if (window.CrisFoundryCompat) return;
  var hooks = {};
  var Hooks = {
    on: function (nome, fn) { (hooks[nome] = hooks[nome] || []).push(fn); return fn; },
    once: function (nome, fn) { var w = function () { Hooks.off(nome, w); return fn.apply(null, arguments); }; return Hooks.on(nome, w); },
    off: function (nome, fn) { if (hooks[nome]) hooks[nome] = hooks[nome].filter(function (f) { return f !== fn; }); },
    call: function (nome) {
      var args = Array.prototype.slice.call(arguments, 1), ok = true;
      (hooks[nome] || []).slice().forEach(function (fn) { try { if (fn.apply(null, args) === false) ok = false; } catch (e) { console.warn('[compat] hook', nome, e); } });
      return ok;
    },
    callAll: function (nome) { return Hooks.call.apply(null, arguments); }
  };
  window.Hooks = window.Hooks || Hooks;

  function api(rota, corpo) {
    return fetch(rota, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  function campanhaAtual() { var m = location.pathname.match(/^\/mesa-virtual\/([^/]+)/); return m && m[1]; }
  var estado = { user: null, atores: [], cenas: [], cenaAtual: null, settings: {}, lang: {} };
  try { estado.settings = JSON.parse(localStorage.getItem('cris-foundry-settings') || '{}'); } catch (e) {}

  function Colecao(itens) {
    var arr = itens.slice();
    arr.get = function (id) { return arr.find(function (x) { return x.id === id || x._id === id; }); };
    arr.getName = function (n) { return arr.find(function (x) { return x.name === n; }); };
    Object.defineProperty(arr, 'size', { get: function () { return arr.length; } });
    arr.contents = arr;
    return arr;
  }
  function atorCompat(a) {
    return { id: a.id, _id: a.id, name: a.name || 'Agente', img: a.sheetPictureURL || '', type: 'character',
      system: { attributes: { pv: { value: a.currentPv, max: a.maxPv }, san: { value: a.currentSan, max: a.maxSan },
        pe: { value: a.currentPe, max: a.maxPe } }, details: { player: a.player || '' } },
      flags: {}, getFlag: function () { return undefined; }, setFlag: function () { return Promise.resolve(); },
      update: function (dados) {
        var mapa = { 'system.attributes.pv.value': 'currentPv', 'system.attributes.san.value': 'currentSan', 'system.attributes.pe.value': 'currentPe' };
        var patch = {};
        Object.keys(dados || {}).forEach(function (k) { if (mapa[k]) patch[mapa[k]] = dados[k]; });
        if (!Object.keys(patch).length) return Promise.resolve(this);
        return api('/api/fs/update', { path: 'characters/' + a.id, data: patch }).then(function () { return this; }.bind(this));
      } };
  }
  function cenaCompat(c, vtt) {
    return { id: c.id, _id: c.id, name: c.name, img: c.imgURL, background: { src: c.imgURL },
      tokens: Colecao((c.tokens || []).map(function (t) {
        return { id: t.id, _id: t.id, name: t.name, x: t.styles && t.styles.x, y: t.styles && t.styles.y,
          width: t.styles && t.styles.w, height: t.styles && t.styles.h, texture: { src: t.imgURL } };
      })),
      active: vtt && c.id === vtt.currentPlayersCena, viewed: vtt && c.id === vtt.currentCena };
  }
  function atualizarEstado() {
    var camp = campanhaAtual(); if (!camp) return Promise.resolve();
    return Promise.all([
      fetch('/api/auth/session', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).catch(function () { return {}; }),
      api('/api/fs/get', { path: 'campaigns/' + camp }),
      api('/api/fs/get', { path: 'vtt/' + camp }),
      api('/api/fs/query', { collection: 'characters', filters: [{ field: 'campaignDocId', op: '==', value: camp }] })
    ]).then(function (rs) {
      var u = rs[0] && rs[0].user, campDoc = rs[1].doc && rs[1].doc.data, vtt = rs[2].doc && rs[2].doc.data;
      estado.user = u ? { id: u.uid, _id: u.uid, name: u.displayName || 'Agente', isGM: !!(campDoc && campDoc.uid === u.uid), role: campDoc && campDoc.uid === u.uid ? 4 : 1 } : null;
      estado.atores = ((rs[3] && rs[3].docs) || []).map(function (d) { return atorCompat(Object.assign({ id: d.id }, d.data)); });
      estado.cenas = ((vtt && vtt.cenas) || []).map(function (c) { return cenaCompat(c, vtt); });
      estado.cenaAtual = estado.cenas.find(function (c) { return c.viewed; }) || estado.cenas[0] || null;
      if (window.game) {
        game.user = estado.user; game.actors = Colecao(estado.atores); game.scenes = Colecao(estado.cenas);
        game.scenes.current = estado.cenaAtual; game.scenes.active = estado.cenas.find(function (c) { return c.active; }) || null;
      }
    }).catch(function () {});
  }

  var settings = {
    register: function (mod, chave, cfg) {
      var k = mod + '.' + chave;
      if (!(k in estado.settings) && cfg && 'default' in cfg) estado.settings[k] = cfg.default;
      settings._defs = settings._defs || {}; settings._defs[k] = cfg || {};
    },
    registerMenu: function () {},
    get: function (mod, chave) { return estado.settings[mod + '.' + chave]; },
    set: function (mod, chave, valor) {
      estado.settings[mod + '.' + chave] = valor;
      try { localStorage.setItem('cris-foundry-settings', JSON.stringify(estado.settings)); } catch (e) {}
      var def = settings._defs && settings._defs[mod + '.' + chave];
      if (def && def.onChange) try { def.onChange(valor); } catch (e) {}
      return Promise.resolve(valor);
    }
  };
  function notificar(msg, tipo) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:1rem;z-index:999999;background:rgba(18,12,34,.97);border:1px solid ' +
      (tipo === 'error' ? '#c81e3a' : tipo === 'warn' ? '#f59e0b' : '#7c3aed') +
      ';color:#fff;border-radius:14px;padding:.7rem 1rem;font-weight:700;box-shadow:0 18px 44px rgba(0,0,0,.6);max-width:92vw;text-align:center';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 5000);
  }
  function Roll(formula) {
    this.formula = String(formula || '1d20'); this._total = null; this.dice = [];
  }
  Roll.prototype.evaluate = function () {
    var m = this.formula.trim().toLowerCase().replace(/\s+/g, '').match(/^(\d*)d(\d+)(kh|kl)?(\d*)([+-]\d+)?$/);
    if (!m) { this._total = 0; return Promise.resolve(this); }
    var n = Math.min(20, Math.max(1, parseInt(m[1] || '1', 10))), lados = parseInt(m[2], 10), dados = [];
    for (var i = 0; i < n; i++) dados.push(1 + Math.floor(Math.random() * lados));
    var usados = dados.slice();
    if (m[3]) usados = dados.slice().sort(function (a, b) { return m[3] === 'kh' ? b - a : a - b; }).slice(0, Math.min(n, parseInt(m[4] || '1', 10)));
    this.dice = [{ faces: lados, results: dados.map(function (v) { return { result: v, active: true }; }) }];
    this._total = usados.reduce(function (a, b) { return a + b; }, 0) + (m[5] ? parseInt(m[5], 10) : 0);
    return Promise.resolve(this);
  };
  Object.defineProperty(Roll.prototype, 'total', { get: function () { return this._total; } });
  Roll.prototype.toMessage = function (dados) {
    var self = this;
    return this.evaluate().then(function () {
      return ChatMessage.create(Object.assign({ content: self.formula + ' = ' + self._total, rolls: [self] }, dados || {}));
    });
  };
  var ChatMessage = {
    create: function (dados) {
      var camp = campanhaAtual();
      var texto = String((dados && (dados.content || dados.flavor)) || '').replace(/<[^>]*>/g, '');
      if (!camp || !texto) return Promise.resolve(null);
      var msg = { autor: (estado.user && estado.user.name) || 'Módulo', texto: texto, ts: Date.now() + Math.random() };
      return api('/api/fs/update', { path: 'mesaExtras/' + camp, data: { mensagens: { __op: 'arrayUnion', values: [msg] } } })
        .then(function () { Hooks.callAll('createChatMessage', msg); return msg; });
    }
  };
  function Application(opcoes) { this.options = opcoes || {}; }
  Application.prototype.render = function () {
    var self = this;
    var html = typeof this.getData === 'function' ? '' : '';
    var el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:999998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)';
    el.innerHTML = '<div style="background:linear-gradient(180deg,#1c1132,#0a0a10);border:1px solid #a347ff;border-radius:18px;color:#eee;padding:1.1rem;width:min(520px,94vw);max-height:88dvh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b>' + (this.options.title || this.title || 'Módulo') + '</b>' +
      '<button type="button" data-fechar style="background:transparent;border:0;color:#fff;font-size:1.2rem;cursor:pointer">✕</button></div><div data-corpo></div></div>';
    document.body.appendChild(el); this.element = el;
    el.querySelector('[data-fechar]').addEventListener('click', function () { self.close(); });
    var corpo = el.querySelector('[data-corpo]');
    if (this.options.content) corpo.innerHTML = this.options.content;
    if (typeof this.activateListeners === 'function') try { this.activateListeners($(el)); } catch (e) {}
    return this;
  };
  Application.prototype.close = function () { if (this.element) this.element.remove(); return Promise.resolve(); };
  function FormApplication() { Application.apply(this, arguments); }
  FormApplication.prototype = Object.create(Application.prototype);
  function Dialog(opcoes) { this.options = opcoes || {}; }
  Dialog.prototype.render = function () {
    var app = new Application({ title: this.options.title, content: this.options.content });
    app.render(); this.element = app.element;
    var corpo = app.element.querySelector('[data-corpo]');
    var botoes = this.options.buttons || {};
    Object.keys(botoes).forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = botoes[k].label || k;
      b.style.cssText = 'background:#7c3aed;color:#fff;border:0;border-radius:10px;padding:.6rem 1rem;font-weight:800;cursor:pointer;margin:.6rem .4rem 0 0;min-height:44px';
      b.addEventListener('click', function () { if (botoes[k].callback) botoes[k].callback(app.element); app.close(); });
      corpo.appendChild(b);
    });
    return this;
  };
  Dialog.confirm = function (opcoes) {
    return new Promise(function (resolve) {
      new Dialog({ title: opcoes.title, content: opcoes.content, buttons: {
        yes: { label: 'Sim', callback: function () { resolve(true); } },
        no: { label: 'Não', callback: function () { resolve(false); } } } }).render();
    });
  };
  /* $ mínimo estilo jQuery pros módulos que usam activateListeners(html) */
  function $(alvo) {
    var els = typeof alvo === 'string' ? Array.prototype.slice.call(document.querySelectorAll(alvo)) : [alvo && alvo.nodeType ? alvo : alvo && alvo[0]].filter(Boolean);
    var api$ = {
      length: els.length,
      find: function (s) { var out = []; els.forEach(function (e) { out = out.concat(Array.prototype.slice.call(e.querySelectorAll(s))); }); return $(out); },
      on: function (ev, fn) { els.forEach(function (e) { e.addEventListener(ev, fn); }); return api$; },
      click: function (fn) { return fn ? api$.on('click', fn) : (els.forEach(function (e) { e.click(); }), api$); },
      val: function (v) { if (v === undefined) return els[0] && els[0].value; els.forEach(function (e) { e.value = v; }); return api$; },
      text: function (v) { if (v === undefined) return els[0] && els[0].textContent; els.forEach(function (e) { e.textContent = v; }); return api$; },
      html: function (v) { if (v === undefined) return els[0] && els[0].innerHTML; els.forEach(function (e) { e.innerHTML = v; }); return api$; },
      append: function (h) { els.forEach(function (e) { e.insertAdjacentHTML('beforeend', h); }); return api$; },
      each: function (fn) { els.forEach(function (e, i) { fn.call(e, i, e); }); return api$; }
    };
    els.forEach(function (e, i) { api$[i] = e; });
    return api$;
  }
  window.$ = window.$ || $; window.jQuery = window.jQuery || $;

  window.CONFIG = window.CONFIG || { debug: { hooks: false }, statusEffects: [], Dice: { rolls: [Roll] } };
  window.Roll = window.Roll || Roll;
  window.ChatMessage = window.ChatMessage || ChatMessage;
  window.Application = window.Application || Application;
  window.FormApplication = window.FormApplication || FormApplication;
  window.Dialog = window.Dialog || Dialog;
  window.ui = window.ui || { notifications: { info: function (m) { notificar(m, 'info'); }, warn: function (m) { notificar(m, 'warn'); }, error: function (m) { notificar(m, 'error'); } },
    windows: {}, sidebar: { activateTab: function () {} } };
  window.canvas = window.canvas || { ready: false, scene: null, tokens: { placeables: [], controlled: [] },
    stage: null, app: null, dimensions: null, grid: { size: 150 }, sight: null, lighting: null };
  window.game = window.game || {
    user: null, users: Colecao([]), actors: Colecao([]), scenes: Colecao([]), items: Colecao([]),
    journal: Colecao([]), playlists: Colecao([]), tables: Colecao([]), cards: Colecao([]), macros: Colecao([]),
    settings: settings, i18n: { lang: 'pt-BR', localize: function (k) { return estado.lang[k] || k; },
      format: function (k, dados) { var s = estado.lang[k] || k; Object.keys(dados || {}).forEach(function (d) { s = s.replace('{' + d + '}', dados[d]); }); return s; } },
    modules: new Map(), system: { id: 'ordem-paranormal', title: 'Ordem Paranormal (C.R.I.S. compat)', version: '0.1.0' },
    version: '12.331', release: { generation: 12 }, ready: false, paused: false,
    socket: { on: function () {}, emit: function () {} },
    keybindings: { register: function () {} }, packs: new Map()
  };
  game.settings = settings;

  /* ---------- instalar módulo por module.json ---------- */
  function listaLocal() { try { return JSON.parse(localStorage.getItem('cris-foundry-modulos') || '[]'); } catch (e) { return []; } }
  function gravarLocal(lista) { try { localStorage.setItem('cris-foundry-modulos', JSON.stringify(lista)); } catch (e) {} }
  var carregados = {};
  function carregarModulo(urlManifest) {
    if (carregados[urlManifest]) return carregados[urlManifest];
    carregados[urlManifest] = fetch(urlManifest).then(function (r) {
      if (!r.ok) throw new Error('module.json HTTP ' + r.status);
      return r.json();
    }).then(function (man) {
      var base = urlManifest.replace(/[^/]*$/, '');
      var id = man.id || man.name || urlManifest;
      (man.styles || []).forEach(function (s) {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL(s, base).href;
        document.head.appendChild(l);
      });
      var langs = (man.languages || []).filter(function (l) { return l.lang === 'pt-BR' || l.lang === 'en'; });
      var promLang = langs.length ? fetch(new URL(langs[0].path, base).href).then(function (r) { return r.json(); })
        .then(function (d) { Object.assign(estado.lang, d); }).catch(function () {}) : Promise.resolve();
      return promLang.then(function () {
        var scripts = (man.esmodules || []).map(function (s) { return { src: new URL(s, base).href, type: 'module' }; })
          .concat((man.scripts || []).map(function (s) { return { src: new URL(s, base).href, type: '' }; }));
        return scripts.reduce(function (p, s) {
          return p.then(function () {
            return new Promise(function (resolve, reject) {
              var el = document.createElement('script');
              if (s.type) el.type = s.type;
              el.src = s.src;
              el.onload = resolve;
              el.onerror = function () { reject(new Error('falhou ' + s.src)); };
              document.head.appendChild(el);
            });
          });
        }, Promise.resolve()).then(function () {
          game.modules.set(id, { id: id, title: man.title || id, version: man.version || '', active: true, manifest: man, api: null });
          return { id: id, titulo: man.title || id, versao: man.version || '' };
        });
      });
    });
    return carregados[urlManifest];
  }
  function instalar(url, ctx) {
    return carregarModulo(url).then(function (info) {
      var lista = listaLocal();
      if (!lista.some(function (m) { return m.url === url; })) { lista.push({ url: url, id: info.id, titulo: info.titulo }); gravarLocal(lista); }
      if (ctx && ctx.souMestre && ctx.F) {
        ctx.F.modulos = ctx.F.modulos || [];
        if (!ctx.F.modulos.some(function (m) { return m.url === url; })) ctx.F.modulos.push({ url: url, id: info.id, titulo: info.titulo });
        ctx.salvar();
      }
      Hooks.callAll('init'); Hooks.callAll('setup');
      return atualizarEstado().then(function () { game.ready = true; canvas.ready = true; canvas.scene = estado.cenaAtual; Hooks.callAll('ready'); Hooks.callAll('canvasReady', canvas); return info; });
    });
  }

  /* ---------- importar cena do Foundry ---------- */
  function importarCena(cena, ctx) {
    var camp = ctx.campanhaId;
    var fundo = (cena.background && cena.background.src) ||
      (cena.levels && cena.levels[0] && cena.levels[0].background && cena.levels[0].background.src) || cena.img || '';
    var grid = typeof cena.grid === 'object' && cena.grid ? cena.grid
      : { size: cena.grid || 150, distance: cena.gridDistance || 1.5 };
    var nova = { id: (crypto.randomUUID ? crypto.randomUUID() : 'cena-' + Date.now()),
      name: cena.name || 'Cena importada', imgURL: fundo, tokens: [] };
    (cena.tokens || []).forEach(function (t) {
      var w = (t.width || 1) * (grid.size || 150), h = (t.height || 1) * (grid.size || 150);
      nova.tokens.push({ id: t._id || t.id || ('tok-' + Math.random().toString(36).slice(2, 9)),
        name: t.name || 'Token', imgURL: (t.texture && t.texture.src) || t.img || '',
        styles: { x: Math.round(t.x || 0), y: Math.round(t.y || 0), w: Math.round(w), h: Math.round(h), r: t.rotation || 0 } });
    });
    return api('/api/fs/get', { path: 'vtt/' + camp }).then(function (d) {
      var vtt = d.doc && d.doc.data;
      if (!vtt) throw new Error('mesa sem documento vtt — cria uma cena primeiro');
      vtt.cenas = (vtt.cenas || []).concat([nova]);
      vtt.currentCena = nova.id;
      return api('/api/fs/set', { path: 'vtt/' + camp, data: vtt });
    }).then(function () {
      if (ctx.F) {
        if (grid.size) { ctx.F.grid.size = grid.size; ctx.F.grid.on = true; }
        if (grid.distance) ctx.F.grid.metros = grid.distance;
        ctx.F.cenas[nova.id] = { desenhos: [], nevoa: { on: false, revelado: [] },
          luz: { on: (cena.lights || []).length > 0, escuro: 0.55,
            pontos: (cena.lights || []).map(function (l) {
              return { x: Math.round(l.x || 0), y: Math.round(l.y || 0),
                r: Math.round(((l.config && (l.config.bright || l.config.dim)) || 6) / (grid.distance || 1.5) * (grid.size || 150)) };
            }) } };
        (cena.drawings || []).forEach(function (dr) {
          var pts = (dr.shape && dr.shape.points) || [];
          if (pts.length >= 4) {
            var pontos = [];
            for (var i = 0; i + 1 < pts.length; i += 2) pontos.push([Math.round((dr.x || 0) + pts[i]), Math.round((dr.y || 0) + pts[i + 1])]);
            ctx.F.cenas[nova.id].desenhos.push({ cor: dr.strokeColor || '#a347ff', largura: dr.strokeWidth || 6, autor: 'foundry', pontos: pontos });
          }
        });
        ctx.salvar();
      }
      return { nome: nova.name, tokens: nova.tokens.length, luzes: (cena.lights || []).length,
        desenhos: (cena.drawings || []).length, paredes: (cena.walls || []).length, fundo: fundo };
    });
  }

  function ligarPainel(el, ctx) {
    var lista = el.querySelector('#cf-mod-lista');
    function pintar() {
      if (!lista) return;
      var locais = listaLocal();
      var sugeridos = ((ctx.F && ctx.F.modulos) || []).filter(function (m) { return !locais.some(function (l) { return l.url === m.url; }); });
      lista.innerHTML =
        locais.map(function (m) { return '<div>' + icone('ok', 15) + ' ' + m.titulo + ' <button type="button" data-mod-remover="' + m.url + '" style="background:transparent;border:0;color:#f0abfc;cursor:pointer">remover</button></div>'; }).join('') +
        sugeridos.map(function (m) { return '<div>' + icone('modulos', 15) + ' Mestre sugeriu: ' + m.titulo + ' <button type="button" data-mod-ativar="' + m.url + '" style="background:#7c3aed;color:#fff;border:0;border-radius:8px;padding:.3rem .6rem;cursor:pointer;font-weight:800">Ativar</button></div>'; }).join('') ||
        'Nenhum módulo instalado.';
      lista.querySelectorAll('[data-mod-remover]').forEach(function (b) {
        b.addEventListener('click', function () {
          gravarLocal(listaLocal().filter(function (m) { return m.url !== b.getAttribute('data-mod-remover'); }));
          pintar(); notificar('Módulo removido — recarrega a página pra descarregar.', 'warn');
        });
      });
      lista.querySelectorAll('[data-mod-ativar]').forEach(function (b) {
        b.addEventListener('click', function () {
          b.textContent = 'Carregando…';
          instalar(b.getAttribute('data-mod-ativar'), ctx).then(function (info) { notificar('Módulo ativo: ' + info.titulo); pintar(); })
            .catch(function (e) { notificar('Falhou: ' + e.message, 'error'); pintar(); });
        });
      });
    }
    pintar();
    var btn = el.querySelector('#cf-mod-instalar');
    if (btn) btn.addEventListener('click', function () {
      var url = el.querySelector('#cf-mod-url').value.trim();
      if (!url) return;
      btn.textContent = 'Instalando…';
      instalar(url, ctx).then(function (info) { notificar('Módulo ativo: ' + info.titulo + ' ' + info.versao); btn.textContent = 'Instalar módulo'; pintar(); })
        .catch(function (e) { notificar('Não instalou: ' + e.message + ' (CORS/URL?)', 'error'); btn.textContent = 'Instalar módulo'; });
    });
    var file = el.querySelector('#cf-cena-file');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      f.text().then(function (txt) { return importarCena(JSON.parse(txt), ctx); })
        .then(function (r) {
          notificar('Cena "' + r.nome + '" importada: ' + r.tokens + ' tokens, ' + r.luzes + ' luzes, ' + r.desenhos + ' desenhos' +
            (r.paredes ? ' · ' + r.paredes + ' paredes ignoradas' : '') + '. Recarregando…');
          setTimeout(function () { location.reload(); }, 1600);
        })
        .catch(function (e) { notificar('Importação falhou: ' + e.message, 'error'); });
    });
  }

  /* módulos já instalados carregam sozinhos ao entrar na mesa */
  var iniciou = false;
  setInterval(function () {
    if (!campanhaAtual()) { iniciou = false; return; }
    if (iniciou) return;
    iniciou = true;
    atualizarEstado().then(function () {
      var lista = listaLocal();
      return lista.reduce(function (p, m) { return p.then(function () { return carregarModulo(m.url).catch(function (e) { console.warn('[compat]', m.titulo, e); }); }); }, Promise.resolve());
    }).then(function () {
      Hooks.callAll('init'); Hooks.callAll('setup');
      return atualizarEstado();
    }).then(function () {
      game.ready = true; canvas.ready = true; canvas.scene = estado.cenaAtual;
      Hooks.callAll('ready'); Hooks.callAll('canvasReady', canvas);
    });
  }, 1300);
  setInterval(function () { if (campanhaAtual() && !document.hidden) atualizarEstado(); }, 6000);

  window.CrisFoundryCompat = { ligarPainel: ligarPainel, instalar: instalar, importarCena: importarCena, Hooks: Hooks };
})();
