// Gera bundles da Mesa Virtual: core leve (abre a mesa) + paineis pesados
// (ficha/escudo/toast, carregados depois) com esbuild.
// Uso: npm i esbuild (fora do repo) e node tools/build-mesa-bundle.mjs
// O index principal fica externo (mesma instancia Vue/router da pagina).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
let esbuild;
try { esbuild = await import('esbuild'); }
catch { esbuild = await import(process.env.ESBUILD_PATH || '/tmp/mesa76/node_modules/esbuild/lib/main.js'); }

const STUB = (nome) => `
import {d as defineComponent, r as ref, l as h} from "./index-FKYNTR2V.js?v=474567b0";
export default defineComponent({inheritAttrs:false,setup(props,ctx){
  const comp=ref(null);
  import("/assets/mesa-paineis76.js?v=mesa76").then(m=>{comp.value=m.${nome};}).catch(()=>{});
  return ()=>comp.value?h(comp.value,Object.assign({},ctx.attrs,props),ctx.slots)
    :h("div",{class:"cris-lazy-loading",style:"padding:1rem;color:#cbb8ff"},"Carregando…");
}});`;
const STUB_TOAST = `
import {d as defineComponent, r as ref, l as h} from "./index-FKYNTR2V.js?v=474567b0";
function lazy(nome){return defineComponent({inheritAttrs:false,setup(props,ctx){
  const comp=ref(null);
  import("/assets/mesa-paineis76.js?v=mesa76").then(m=>{comp.value=m[nome];}).catch(()=>{});
  return ()=>comp.value?h(comp.value,Object.assign({},ctx.attrs,props),ctx.slots):h("div",{style:"display:none"});
}});}
export const J=lazy("ToastJ"); export const K=lazy("ToastK");`;
// imports so de efeito colateral no VirtualTablePage (deps dos paineis pesados)
const VAZIOS = new Set(['ActionModal-5POtaNs3.js','CardSource-zTx43BCc.js','ClassCard-vB9SFlsm.js','CombatCard-cMaeoyzW.js','CreatureCard-2aPGWAkO.js','CreatureForm-CT_-BBSM.js','CursedItemCard-A-pk2QUp.js','DropdownSimple-JA2EmWPJ.js','HomebrewItems-AfpvYTR0.js','PictureModal-AdZnsQr9.js','PowerCard-fDs7I7YT.js','RitualCard-lWNyzwHE.js','SourcesNavigation-Kabz9uyQ.js','SwitchButtonBool-nYVN3UnI.js','ToastNotification-wiR-fpdi.js','add-icon-fJ4uQHUZ.js','attributes-I0efBVjK.js','blank-profile-picture-wMh28flS.js','characterAutomations-3K9JWEvl.js','creatureData-R8saWVyd.js','creatures-yvRsC-R-.js','cultoDaCriacaoContent-lXBbI8k2.js','d20-icon-vaz1En3o.js','default-s9aktn1T.js','dice-roll-GHkdSrke.js','edit-icon-u1vf_q3w.js','exit-icon-7lL51GVi.js','firebase-wXQRHnff.js','forms-elmqtkmr.js','marcasFragmentadas-KAZRxM-G.js','parceitosData-y-LBTtuP.js','share-icon-J6b_MEIl.js','show-more-icon-VvUXKiHG.js','trash-icon-Dl18GMfa.js']);

function plugin(core) {
  return { name: 'cris', setup(build) {
    build.onResolve({ filter: /^\.\// }, args => {
      const clean = args.path.split('?')[0];
      const base = path.basename(clean);
      if (clean.includes('index-FKYNTR2V')) return { path: './index-FKYNTR2V.js?v=474567b0', external: true };
      if (core && base === 'CharacterSheet-kkbWcUaA.js') return { path: 'stub-ficha', namespace: 'stub' };
      if (core && base === 'MasterScreen-melBecpo.js') return { path: 'stub-escudo', namespace: 'stub' };
      if (core && base === 'ToastAttack-EJus8BXe.js') return { path: 'stub-toast', namespace: 'stub' };
      if (core && VAZIOS.has(base) && args.importer.includes('VirtualTablePage')) return { path: 'stub-vazio', namespace: 'stub' };
      return { path: path.join(ASSETS, clean) };
    });
    build.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({
      contents: args.path === 'stub-ficha' ? STUB('CharacterSheet')
        : args.path === 'stub-escudo' ? STUB('MasterScreen')
        : args.path === 'stub-toast' ? STUB_TOAST : 'export default {};',
      loader: 'js', resolveDir: ASSETS,
    }));
  }};
}
const comum = { bundle: true, format: 'esm', minify: true,
  external: ['crypto','os','util','stream','buffer','events','path','fs'] };

const outJs = path.join(ASSETS, 'VirtualTablePage-bundle76.js');
await esbuild.build({ ...comum, entryPoints: [path.join(ASSETS, 'VirtualTablePage-uLGo9ZKF.js')],
  outfile: outJs, plugins: [plugin(true)] });

// bundle dos paineis pesados (ficha + escudo + toast e deps)
const entradaPaineis = path.join(ASSETS, '.mesa-paineis-entry.js');
fs.writeFileSync(entradaPaineis, `
export { default as CharacterSheet } from "./CharacterSheet-kkbWcUaA.js";
export { default as MasterScreen } from "./MasterScreen-melBecpo.js";
export { J as ToastJ, K as ToastK } from "./ToastAttack-EJus8BXe.js";
`);
const outPaineis = path.join(ASSETS, 'mesa-paineis76.js');
try {
  await esbuild.build({ ...comum, entryPoints: [entradaPaineis],
    outfile: outPaineis, plugins: [plugin(false)] });
} finally { fs.unlinkSync(entradaPaineis); }

// CSS na ordem do __vite__mapDeps da rota /mesa-virtual/:id
const CSS = ['LoadingView-qh-7N428.css','index-3xVl3Iu4.css','SearchInput-jPRLRlnv.css','TabNav-SEMpRPlS.css','ToastAttack-y8_Jg1kk.css','ToastNotification-6ONUaJjV.css','PowerCard-AtvhC0iw.css','RitualCard-iFNGvJoI.css','CardSource-AYATzklZ.css','CursedItemCard-9o2J_eqG.css','SwitchButtonBool-VT84EvRG.css','PictureModal-yAp0FYnC.css','DropdownSimple-ElMOUPOp.css','HomebrewItems-ZfmZOS3d.css','ClassCard-Ns6rpgJn.css','SourcesNavigation-08Ept6Mg.css','CharacterSheet-OO2TzGO5.css','CombatCard-2RYFPG_X.css','ActionModal-QdTpAnn5.css','CreatureCard-pnIVtSlp.css','CreatureForm-c_ldYfwU.css','MasterScreen-J-mRkeFe.css','VirtualTablePage-RCLPXgWr.css'];
const outCss = path.join(ASSETS, 'mesa76.css');
fs.writeFileSync(outCss, CSS.map(f => fs.readFileSync(path.join(ASSETS, f), 'utf8')).join('\n'));

// .br pre-comprimido qualidade 11 (servidor entrega direto, sem CPU na hora)
for (const f of [outJs, outPaineis, outCss]) {
  const raw = fs.readFileSync(f);
  fs.writeFileSync(f + '.br', zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }));
  console.log(path.basename(f), raw.length, 'br', fs.statSync(f + '.br').size);
}
