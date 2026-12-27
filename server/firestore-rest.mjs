
import { getDoc, setDoc, updateDoc, deleteDoc, queryDocs } from './store.mjs';
import { readJson, sendJson } from './http-util.mjs';
import { config } from './config.mjs';
import { currentAccount, homebrewWriteError, isAdmin, notifyHomebrewCountChanged, filterDocForReader } from './api.mjs';
import { isHiddenFromPlayers } from './homebrew-visibility.mjs';

function enc(v){
  if(v===null||v===undefined) return {nullValue:null};
  if(typeof v==='boolean') return {booleanValue:v};
  if(typeof v==='number') return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
  if(typeof v==='string') return {stringValue:v};
  if(Array.isArray(v)) return {arrayValue:{values:v.map(enc)}};
  if(typeof v==='object'){
    if(v.__ts) return {timestampValue:new Date(v.__ts).toISOString()};
    const fields={}; for(const [k,val] of Object.entries(v)) fields[k]=enc(val);
    return {mapValue:{fields}};
  }
  return {stringValue:String(v)};
}
function dec(v){
  if(!v||typeof v!=='object') return null;
  if('nullValue' in v) return null;
  if('booleanValue' in v) return v.booleanValue;
  if('integerValue' in v) return Number(v.integerValue);
  if('doubleValue' in v) return v.doubleValue;
  if('stringValue' in v) return v.stringValue;
  if('timestampValue' in v) return {__ts:Date.parse(v.timestampValue)};
  if('arrayValue' in v) return (v.arrayValue.values||[]).map(dec);
  if('mapValue' in v){ const o={}; for(const [k,val] of Object.entries(v.mapValue.fields||{})) o[k]=dec(val); return o; }
  if('referenceValue' in v) return v.referenceValue;
  return null;
}
function docName(path){ return `projects/${config.projectId}/databases/(default)/documents/${path}`; }
function toDoc(path,data){
  const fields={}; for(const [k,v] of Object.entries(data||{})) fields[k]=enc(v);
  const now=new Date().toISOString();
  return {name:docName(path),fields,createTime:now,updateTime:now};
}
function pathFromName(name){
  const m=String(name||'').match(/\/documents\/(.+)$/); return m?decodeURIComponent(m[1]):'';
}

export async function handleFirestoreRest(req,res,url){
  const p=url.pathname.replace(/^\/__fb\/firestore/,'');
  const method=req.method.toUpperCase();
  // Escrita exige sessão (leitura segue pública, como no /api/fs) e
  // homebrew só dono ou admin cria/edita/deleta (compartilhado dos
  // livros só admin) — mesma guarda do /api/fs (homebrewWriteError),
  // senão esta rota furava a trava. PUT tratado como PATCH (antes era
  // no-op com 200, o que mascarava escrita recusada).
  const acc=currentAccount(req);
  const isWrite=/(:commit$)/.test(p)?method==='POST'
    : /\/documents\/.+$/.test(p) && ['PATCH','PUT','DELETE','POST'].includes(method);
  if(isWrite && !acc) return sendJson(res,401,{error:{code:401,message:'unauthorized',status:'UNAUTHENTICATED'}});
  const blocked=(path,data,op)=>homebrewWriteError(acc,path,getDoc(path)?.data,data,op);
  // livro/elemento escondido pelo admin não vaza pra não-admin nesta rota também
  const hiddenFromMe=(path,data)=>!isAdmin(acc)&&isHiddenFromPlayers(path,data,acc&&acc.uid);
  const forbidden=(code)=>sendJson(res,403,{error:{code:403,message:code||'forbidden-not-owner',status:'PERMISSION_DENIED'}});
  // batchGet
  if(/:batchGet$/.test(p)&&method==='POST'){
    const body=await readJson(req).catch(()=>({}));
    const out=(body.documents||[]).map(name=>{
      const path=pathFromName(name); const d=getDoc(path);
      const fd=(d&&!hiddenFromMe(path,d.data))?filterDocForReader(acc,d):null;
      return fd?{found:toDoc(path,fd.data),readTime:new Date().toISOString()}:{missing:name,readTime:new Date().toISOString()};
    });
    return sendJson(res,200,out);
  }
  // runQuery
  if(/:runQuery$/.test(p)&&method==='POST'){
    const body=await readJson(req).catch(()=>({}));
    const q=body.structuredQuery||{};
    const from=(q.from||[])[0]||{};
    const coll=from.collectionId||'';
    let docs=coll?queryDocs(coll,[]):[];
    // where fieldFilter simples
    const ff=q.where&&q.where.fieldFilter;
    if(ff&&ff.field&&ff.value){
      const field=ff.field.fieldPath, val=dec(ff.value);
      docs=docs.filter(d=>JSON.stringify(d.data[field])===JSON.stringify(val));
    }
    docs=docs.filter(d=>!hiddenFromMe(d.path,d.data)).map(d=>filterDocForReader(acc,d)).filter(Boolean);
    if(q.limit) docs=docs.slice(0,q.limit);
    return sendJson(res,200,docs.length?docs.map(d=>({document:toDoc(d.path,d.data),readTime:new Date().toISOString()})):[{readTime:new Date().toISOString()}]);
  }
  // commit (writes)
  if(/:commit$/.test(p)&&method==='POST'){
    const body=await readJson(req).catch(()=>({}));
    // pré-valida todas as escritas antes de aplicar qualquer uma
    const planned=[];
    for(const w of body.writes||[]){
      if(w.delete){
        const path=pathFromName(w.delete);
        const err=blocked(path,null,'delete'); if(err) return forbidden(err);
        planned.push(()=>deleteDoc(path));
      } else if(w.update){
        const path=pathFromName(w.update.name);
        const data={}; for(const [k,v] of Object.entries(w.update.fields||{})) data[k]=dec(v);
        const mask=w.updateMask&&w.updateMask.fieldPaths;
        const effective=mask?Object.fromEntries(Object.entries(data).filter(([k])=>mask.includes(k))):data;
        const err=blocked(path,effective,'set'); if(err) return forbidden(err);
        planned.push(()=>{
          if(mask&&getDoc(path)){ const part={}; for(const k of mask) if(k in data) part[k]=data[k]; updateDoc(path,part); }
          else setDoc(path,data,{merge:!!mask});
        });
      } else {
        planned.push(()=>{});
      }
    }
    const results=[];
    for(const apply of planned){ apply(); results.push({updateTime:new Date().toISOString()}); } notifyHomebrewCountChanged();
    return sendJson(res,200,{writeResults:results,commitTime:new Date().toISOString()});
  }
  // documento individual
  const m=p.match(/\/documents\/(.+)$/);
  if(m){
    const path=decodeURIComponent(m[1].replace(/:(batchGet|runQuery|commit)$/,''));
    if(method==='GET'){
      const d0=getDoc(path);
      const d=(d0&&!hiddenFromMe(path,d0.data))?filterDocForReader(acc,d0):null;
      if(!d) return sendJson(res,404,{error:{code:404,message:'Document not found',status:'NOT_FOUND'}});
      return sendJson(res,200,toDoc(path,d.data));
    }
    if(method==='PATCH'||method==='PUT'){
      const body=await readJson(req).catch(()=>({}));
      const data={}; for(const [k,v] of Object.entries(body.fields||{})) data[k]=dec(v);
      const mask=url.searchParams.getAll('updateMask.fieldPaths');
      const effective=mask.length?Object.fromEntries(Object.entries(data).filter(([k])=>mask.includes(k))):data;
      const err=blocked(path,effective,'set'); if(err) return forbidden(err);
      if(mask.length&&getDoc(path)){ const part={}; for(const k of mask) if(k in data) part[k]=data[k]; updateDoc(path,part); }
      else setDoc(path,data,{merge:mask.length>0});
      notifyHomebrewCountChanged(path); const d=getDoc(path); return sendJson(res,200,toDoc(path,d?d.data:data));
    }
    if(method==='DELETE'){ const err=blocked(path,null,'delete'); if(err) return forbidden(err); deleteDoc(path); notifyHomebrewCountChanged(path); return sendJson(res,200,{}); }
    if(method==='POST'){
      // add em coleção: /documents/<colecao>?documentId=
      const body=await readJson(req).catch(()=>({}));
      const data={}; for(const [k,v] of Object.entries(body.fields||{})) data[k]=dec(v);
      const id=url.searchParams.get('documentId')||Math.random().toString(36).slice(2,22);
      const full=path+'/'+id;
      const err=blocked(full,data,'set'); if(err) return forbidden(err);
      setDoc(full,data); notifyHomebrewCountChanged(full);
      return sendJson(res,200,toDoc(full,data));
    }
  }
  return sendJson(res,200,{});
}
