/**
 * Arquivos dos livros (PDF/ZIP) atrás de login — aba Livros.
 *
 *   GET /__cris/livros/arquivos.json     manifesto (só logado)
 *   GET /__cris/livros/arquivo/<id>      stream com Range (só logado)
 *                                        ?download=1 força attachment no PDF
 *   GET /__cris/livros/capa/<id>         capa WebP do card de extra/PDF avulso (só logado)
 *   GET /__cris/livros/extra/<id>.json   galeria do ZIP (pastas internas)
 *   GET /__cris/livros/extra/<id>/entrada/<idx>  arquivo de dentro do ZIP
 *   GET /__cris/livros/extra/<id>/thumb/<idx>    thumb WebP (cache em disco)
 *
 * Extras (17 ZIPs): servidos DIRETO de dentro do ZIP em livros-arquivos/,
 * sem descompactar — o servidor lê o central directory e faz stream da
 * entrada (deflate on-the-fly). Entrada é endereçada por índice numérico
 * da listagem filtrada, nunca por path do ZIP (anti path-traversal/zip-slip;
 * nada é extraído pra disco). Capas/thumbs WebP pré-gerados ficam em
 * server/livros-capas/ e server/livros-thumbs/ (fora de public/, atrás da
 * mesma proteção). Pasta "APENAS PARA O MESTRE" (Aurora Escarlate) nasce
 * escondida dos jogadores: fora da galeria/contagens, 403 na entrada/thumb
 * e o ZIP completo do jogador é remontado sem essas entradas; quem tem
 * papel de mestre (Admin → Usuários → Papel) e o admin veem tudo.
 *
 * Os arquivos NÃO ficam em public/: são lidos de CRIS_LIVROS_DIR ou, sem a
 * variável, de ../livros-arquivos/ relativo à raiz do cris (irmã da pasta
 * do servidor — no PC: CRIS-ordem-paranormal\livros-arquivos\). O nome em
 * disco é o do manifesto abaixo (inventário do Drive, 37 arquivos); o id
 * slug é o que aparece na URL, nunca o nome do arquivo.
 *
 * Visibilidade (mesmo estado do Admin, ver homebrew-visibility.mjs):
 *  - anônimo: 401 em todas as rotas;
 *  - logado sem permissão "pdfs" (opt-in do admin; conta nova nasce sem):
 *    403 em arquivo/download, galeria, entrada, thumb e busca — ZIP de
 *    extras/fichas também, pois carrega PDF dentro; manifesto volta sem
 *    arquivos e com permissoes.pdfs:false. Admin sempre pode;
 *  - livro escondido (hiddenBooks contém o livroId): jogador 403 no arquivo
 *    e o item nem aparece no manifesto dele; admin vê/baixa normal
 *    (manifesto marca escondido:true). Vale pra todo arquivo com aquele
 *    livroId — livro, extras, HQ, ficha e errata do mesmo livro;
 *  - seção/arquivo avulso escondido: reusando hiddenHomebrew com os paths
 *    "livros-secao/<secao>" e "livros-arquivo/<id>" (toggle via
 *    POST /api/admin/homebrew-visibility kind:"secao"|"arquivo").
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Transform, Readable } from 'node:stream';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from './config.mjs';
import { sendJson } from './http-util.mjs';
import { currentAccount, isAdmin } from './api.mjs';
import { hiddenBooks, hiddenHomebrew, isBanned, permissionsFor, isMasterUid, roleFor } from './admin-store.mjs';

export const SECOES = [
  { key: 'livros', label: 'Livros' },
  { key: 'fichas', label: 'Fichas' },
  { key: 'extras', label: 'Extras' },
  { key: 'playtest', label: 'Playtest (Ordem 2)' },
  { key: 'hqs', label: 'HQs' },
  { key: 'guia-errata', label: 'Guia & Errata' },
];

/* livroId = chave do livro em homebrew-visibility.mjs (regras, sah,
 * as01..as07, as09, vendeta) quando o arquivo pertence a um dos 11 livros;
 * null nas seções avulsas. tamanho = bytes do inventário (o manifesto usa
 * o tamanho real em disco quando o arquivo existe). */
export const LIVROS_ARQUIVOS = [
  { id: "livro-de-regras", titulo: "Livro de Regras v1.3", secao: "livros", livroId: "regras", arquivo: "livro-de-regras.pdf", tamanho: 188810165, tipo: "pdf" },
  { id: "sobrevivendo-ao-horror", titulo: "Sobrevivendo ao Horror v1.3", secao: "livros", livroId: "sah", arquivo: "Sobrevivendo ao Horror v1.3 .pdf", tamanho: 121620596, tipo: "pdf" },
  { id: "arquivos-secretos-01", titulo: "Arquivos Secretos 01", secao: "livros", livroId: "as01", arquivo: "Arquivos Secretos 01 v1-2 .pdf", tamanho: 33409418, tipo: "pdf" },
  { id: "arquivos-secretos-02", titulo: "Arquivos Secretos 02", secao: "livros", livroId: "as02", arquivo: "Arquivos Secretos 02 .pdf", tamanho: 84507471, tipo: "pdf" },
  { id: "arquivos-secretos-03", titulo: "Arquivos Secretos 03", secao: "livros", livroId: "as03", arquivo: "Arquivos Secretos 03 v1.0 .pdf", tamanho: 66217333, tipo: "pdf" },
  { id: "arquivos-secretos-04", titulo: "Arquivos Secretos 04", secao: "livros", livroId: "as04", arquivo: "Arquivos Secretos 04 v1.0 .pdf", tamanho: 30819849, tipo: "pdf" },
  { id: "arquivos-secretos-05", titulo: "Arquivos Secretos 05", secao: "livros", livroId: "as05", arquivo: "Arquivos Secretos 05 v1.0 .pdf", tamanho: 27350812, tipo: "pdf" },
  { id: "arquivos-secretos-06", titulo: "Arquivos Secretos 06", secao: "livros", livroId: "as06", arquivo: "Arquivos Secretos 06 v1.1 .pdf", tamanho: 24500651, tipo: "pdf" },
  { id: "arquivos-secretos-07", titulo: "Arquivos Secretos 07", secao: "livros", livroId: "as07", arquivo: "Arquivos Secretos 07 v1.1 .pdf", tamanho: 28768666, tipo: "pdf" },
  { id: "arquivos-secretos-09", titulo: "Arquivos Secretos 09", secao: "livros", livroId: "as09", arquivo: "Arquivos Secretos 09 v1.1 .pdf", tamanho: 44775784, tipo: "pdf" },
  { id: "vendeta-oculta", titulo: "Vendeta Oculta", secao: "livros", livroId: "vendeta", arquivo: "OP Vendeta Oculta .pdf", tamanho: 95424472, tipo: "pdf" },
  { id: "ficha-de-personagem", titulo: "Ficha de Personagem", secao: "fichas", livroId: null, arquivo: "Ordem Paranormal Ficha de Personagem .zip", tamanho: 4247454, tipo: "zip" },
  { id: "ficha-de-investigacao", titulo: "Ficha de Investigação", secao: "fichas", livroId: null, arquivo: "Ordem Paranormal Ficha de investigação .zip", tamanho: 847724, tipo: "zip" },
  { id: "ficha-de-rituais", titulo: "Ficha de Rituais", secao: "fichas", livroId: null, arquivo: "Ordem Paranormal Ficha de Rituais .zip", tamanho: 2266917, tipo: "zip" },
  { id: "ficha-de-serie", titulo: "Ficha de Série", secao: "fichas", livroId: null, arquivo: "Ficha de Serie .pdf", tamanho: 562092, tipo: "pdf" },
  { id: "ficha-sobrevivendo-ao-horror", titulo: "Ficha — Sobrevivendo ao Horror", secao: "fichas", livroId: "sah", arquivo: "ficha de sobrevivendo ao horror .pdf", tamanho: 1298010, tipo: "pdf" },
  { id: "as01-extras", titulo: "Arquivos Secretos 01 — Extras (Nível Elite)", secao: "extras", livroId: "as01", arquivo: "Arquivos Secretos 01 Nivel Elite Extras Corrigido.zip", tamanho: 85575510, tipo: "zip" },
  { id: "as02-extras", titulo: "Arquivos Secretos 02 — Extras (Agente de Elite)", secao: "extras", livroId: "as02", arquivo: "Arquivos secretos 02 Agente de Elite Extras .zip", tamanho: 89171544, tipo: "zip" },
  { id: "as03-extras", titulo: "Arquivos Secretos 03 — Extras", secao: "extras", livroId: "as03", arquivo: "ArquivosSecretos 03 Extras .zip", tamanho: 464131063, tipo: "zip" },
  { id: "as04-extras", titulo: "Arquivos Secretos 04 — Extras", secao: "extras", livroId: "as04", arquivo: "Arquivos Secretos 04 Extras .zip", tamanho: 360600313, tipo: "zip" },
  { id: "as05-extras", titulo: "Arquivos Secretos 05 — Extras (Elite)", secao: "extras", livroId: "as05", arquivo: "Arquivos Secretos 05 Extras v1.0 Elite .zip", tamanho: 472333054, tipo: "zip" },
  { id: "as06-extras", titulo: "Arquivos Secretos 06 — Extras (Elite)", secao: "extras", livroId: "as06", arquivo: "Arquivos Secretos  06 Extras v1.0 Elite .zip", tamanho: 418759385, tipo: "zip" },
  { id: "as07-extras", titulo: "Arquivos Secretos 07 — Extras (Elite)", secao: "extras", livroId: "as07", arquivo: "Arquivos Secretos 07 Extras v1.0 Elite .zip", tamanho: 670990880, tipo: "zip" },
  { id: "as09-extras", titulo: "Arquivos Secretos 09 — Extras (Elite)", secao: "extras", livroId: "as09", arquivo: "Arquivos Secretos 09 Extras v1.0 Elite .zip", tamanho: 744344744, tipo: "zip" },
  { id: "vendeta-extras", titulo: "Vendeta Oculta — Extras", secao: "extras", livroId: "vendeta", arquivo: "Vendeta Oculta Extras .zip", tamanho: 561154911, tipo: "zip" },
  { id: "aurora-escarlate", titulo: "Aurora Escarlate", secao: "extras", livroId: null, arquivo: "aurora escarlate .zip", tamanho: 155703988, tipo: "zip" },
  { id: "playtest-alpha-agentes", titulo: "Playtest Alpha — Agentes", secao: "playtest", livroId: null, arquivo: "Ordem Paranormal RPG 2 Playtest Alpha agentes .pdf", tamanho: 38114890, tipo: "pdf" },
  { id: "playtest-alpha-sobreviventes", titulo: "Playtest Alpha — Sobreviventes", secao: "playtest", livroId: null, arquivo: "Ordem Paranormal II Playtest Alpha sobreviventes .pdf", tamanho: 8384397, tipo: "pdf" },
  { id: "playtest-alpha-ato1-extras", titulo: "Playtest Alpha Ato I — Extras", secao: "playtest", livroId: null, arquivo: "Ordem 2 Playtest Alpha Ato I Extras .zip", tamanho: 93392199, tipo: "zip" },
  { id: "playtest-alpha-ato2-extras", titulo: "Playtest Alpha Ato II — Extras", secao: "playtest", livroId: null, arquivo: "Ordem 2 Playtest Alpha Ato II Extras .zip", tamanho: 122788645, tipo: "zip" },
  { id: "playtest-beta-missoes-1-2", titulo: "Playtest Beta — Missões 1 e 2", secao: "playtest", livroId: null, arquivo: "Ordem 2 Playtest Beta MISSAO 1 E 2 .pdf", tamanho: 41282185, tipo: "pdf" },
  { id: "playtest-beta-missao1-extras", titulo: "Playtest Beta Missão 1 — Extras", secao: "playtest", livroId: null, arquivo: "Ordem 2 Playtest Beta Missao 1 Extras .zip", tamanho: 255439094, tipo: "zip" },
  { id: "playtest-beta-missao2-extras", titulo: "Playtest Beta Missão 2 — Extras (Elite)", secao: "playtest", livroId: null, arquivo: "Ordem 2 Playtest Beta Missao 2 Extras Elite .zip", tamanho: 352230477, tipo: "zip" },
  { id: "hq-kemi", titulo: "HQ Kemi (Arquivos Secretos 02)", secao: "hqs", livroId: "as02", arquivo: "Arquivos Secretos 02 HQ Kemi .pdf", tamanho: 5344258, tipo: "pdf" },
  { id: "hq-vampyre", titulo: "HQ Vampyre (Arquivos Secretos 07)", secao: "hqs", livroId: "as07", arquivo: "Arquivos Secretos 07 hq vampyre .pdf", tamanho: 241698325, tipo: "pdf" },
  { id: "guia-do-morato", titulo: "Guia do Morato", secao: "guia-errata", livroId: null, arquivo: "Guia do Morato.pdf", tamanho: 30175110, tipo: "pdf" },
  { id: "errata-v1-2", titulo: "Errata v1.2", secao: "guia-errata", livroId: "regras", arquivo: "ordem paranormal rpg errata v1.2 .pdf", tamanho: 308600, tipo: "pdf" },
];
const POR_ID = new Map(LIVROS_ARQUIVOS.map(a => [a.id, a]));

export function livrosDir() {
  return process.env.CRIS_LIVROS_DIR
    ? path.resolve(process.env.CRIS_LIVROS_DIR)
    : path.resolve(ROOT, '..', 'livros-arquivos');
}

/** true se o item está escondido dos jogadores (livro, seção ou arquivo). */
export function arquivoEscondido(item, uid) {
  /* escondido global é dos jogadores: mestre continua vendo/baixando;
   * negado pra este uid (abaixo) vale mesmo pra mestre */
  if (!isMasterUid(uid)) {
    if (item.livroId && hiddenBooks().includes(item.livroId)) return true;
    const avulsos = hiddenHomebrew();
    if (avulsos.includes('livros-secao/' + item.secao)
        || avulsos.includes('livros-arquivo/' + item.id)) return true;
  }
  /* permissão por player (global acima vale por cima): livro/seção negados
   * escondem o item pra este uid; sem a permissão opt-in "pdfs" NENHUM
   * arquivo sai (PDF direto e ZIP de extras/fichas, que carrega PDF
   * dentro) — conta nova nasce sem ela, admin concede no painel */
  if (uid) {
    const perm = permissionsFor(uid);
    if (item.livroId && perm.deniedBooks.includes(item.livroId)) return true;
    if (perm.deniedSections.includes(item.secao)) return true;
    if (!perm.pdfs) return true;
  }
  return false;
}
function galeriaNegada(uid) { return !!uid && !permissionsFor(uid).galerias; }

function statDoArquivo(item) {
  const dir = livrosDir();
  const abs = path.resolve(dir, item.arquivo);
  if (abs !== dir && !abs.startsWith(dir + path.sep)) return null; // manifesto é fixo; defesa extra
  try {
    const st = fs.statSync(abs);
    return st.isFile() ? { abs, stat: st } : null;
  } catch { return null; }
}

function manifesto(admin, uid, veMestre) {
  const arquivos = [];
  for (const item of LIVROS_ARQUIVOS) {
    const escondido = arquivoEscondido(item, admin ? null : uid);
    if (escondido && !admin) continue; // jogador nem fica sabendo que existe
    const found = statDoArquivo(item);
    const entrada = {
      ...item,
      tamanho: found ? found.stat.size : item.tamanho,
      disponivel: !!found,
      escondido,
      url: '/__cris/livros/arquivo/' + item.id,
    };
    /* card com capa: todos os 37 arquivos (livro inclusive: a capa
     * atrás de login é a reserva quando public/img/livros/ falta) */
    entrada.capa = '/__cris/livros/capa/' + item.id;
    if (item.tipo === 'zip' && !admin && galeriaNegada(uid)) {
      entrada.extra = null; entrada.semGaleria = true;
    } else if (item.tipo === 'zip') {
      /* contagens do conteúdo (jogador não conta a pasta do mestre;
       * ZIP ausente/corrompido -> extra:null, card segue) */
      entrada.extra = null;
      if (found) {
        try {
          const idx = indiceDoZip(item, found);
          entrada.extra = contagensDoExtra(idx, veMestre);
        } catch (e) { console.error('[livros] índice', item.id, e.message); }
      }
    }
    arquivos.push(entrada);
  }
  const permissoes = admin
    ? { deniedBooks: [], deniedSections: [], pdfs: true, galerias: true, criarHomebrew: true }
    : permissionsFor(uid);
  permissoes.role = admin ? 'mestre' : roleFor(uid);
  permissoes.admin = admin;
  return { secoes: SECOES, arquivos, permissoes };
}

/** Range único "bytes=a-b" | "bytes=a-" | "bytes=-n". null = sem range
 *  utilizável (serve 200 inteiro); 'invalido' = 416. */
function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m || (m[1] === '' && m[2] === '')) return null; // multi-range etc.: ignora
  let start, end;
  if (m[1] === '') { // sufixo: últimos n bytes
    const n = Number(m[2]);
    if (n <= 0) return 'invalido';
    start = Math.max(0, size - n); end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return 'invalido';
  return { start, end };
}

function serveArquivo(req, res, url, item, admin, uid, veMestre) {
  if (arquivoEscondido(item, uid) && !admin)
    return sendJson(res, 403, { error: 'forbidden' });
  const found = statDoArquivo(item);
  if (!found) return sendJson(res, 404, { error: 'arquivo-indisponivel' });
  /* ZIP com pasta do mestre (Aurora): jogador baixa remontado sem ela;
   * mestre/admin baixam o ZIP completo original */
  if (item.tipo === 'zip' && !veMestre) {
    try {
      const idx = indiceDoZip(item, found);
      if (idx.entradas.some(e => e.mestre))
        return serveZipFiltrado(req, res, item, found, idx);
    } catch (e) { console.error('[livros] índice', item.id, e.message); }
  }
  const { abs, stat } = found;
  const size = stat.size;
  const etag = `W/"${size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const download = url.searchParams.get('download') === '1';
  const disposition = (item.tipo === 'pdf' && !download) ? 'inline' : 'attachment';
  const headers = {
    'Content-Type': item.tipo === 'pdf' ? 'application/pdf' : 'application/zip',
    'Content-Disposition': `${disposition}; filename="${item.id}.${item.tipo}"; filename*=UTF-8''${encodeURIComponent(item.arquivo)}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-cache',
    ETag: etag,
  };
  const range = parseRange(req.headers.range, size);
  if (range === 'invalido') {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}`, 'Content-Length': 0 });
    return res.end();
  }
  if (!range && req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  if (range) {
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['Content-Length'] = range.end - range.start + 1;
    res.writeHead(206, headers);
  } else {
    headers['Content-Length'] = size;
    res.writeHead(200, headers);
  }
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(abs, range || undefined);
  stream.on('error', err => {
    console.error('[livros] stream', item.id, err.message);
    res.destroy();
  });
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

/* ================= extras: servir de dentro do ZIP ================= */

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const CAPAS_DIR = path.join(SERVER_DIR, 'livros-capas');
const THUMBS_DIR = path.join(SERVER_DIR, 'livros-thumbs');

/* cp850 p/ nomes sem flag UTF-8 (fichas/Aurora): bytes 0x80-0xFF */
const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
function nomeDaEntrada(bytes, flags) {
  let nome;
  if (flags & 0x800) nome = bytes.toString('utf8');
  else nome = [...bytes].map(b => (b < 0x80 ? String.fromCharCode(b) : CP850[b - 0x80])).join('');
  return nome.replace(/\\/g, '/');
}
function semAcento(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function ehDoMestre(nome) {
  return nome.split('/').some(seg => semAcento(seg).includes('apenas para o mestre'));
}

const EXT_TIPO = {
  png: 'imagem', jpg: 'imagem', jpeg: 'imagem', gif: 'imagem', webp: 'imagem',
  tif: 'imagem', tiff: 'imagem', pdf: 'pdf',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio',
};
const EXT_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff',
  pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav',
  ogg: 'audio/ogg', m4a: 'audio/mp4', psd: 'image/vnd.adobe.photoshop',
  txt: 'text/plain; charset=utf-8',
};
/* abre inline no navegador; o resto (PSD/TIF/WAV/…) baixa */
const EXT_INLINE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'mp3', 'ogg', 'm4a']);
const EXT_THUMB = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'tif', 'tiff']);

const indiceCache = new Map(); /* id -> {mtimeMs,size,entradas} */

/** Lê o central directory do ZIP (sem descompactar). Lança em ZIP inválido. */
function indiceDoZip(item, found) {
  const { abs, stat } = found;
  const cached = indiceCache.get(item.id);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached;
  const fd = fs.openSync(abs, 'r');
  try {
    const tailLen = Math.min(stat.size, 65557 + 22);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, stat.size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50
          && i + 22 + tail.readUInt16LE(i + 20) === tailLen) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('EOCD não encontrado');
    let total = tail.readUInt16LE(eocd + 10);
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOffset = tail.readUInt32LE(eocd + 16);
    if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      /* ZIP64: locator (20B) logo antes do EOCD -> registro zip64 */
      const loc = eocd - 20;
      if (loc < 0 || tail.readUInt32LE(loc) !== 0x07064b50) throw new Error('zip64 sem locator');
      const z64off = Number(tail.readBigUInt64LE(loc + 8));
      const z64 = Buffer.alloc(56);
      fs.readSync(fd, z64, 0, 56, z64off);
      if (z64.readUInt32LE(0) !== 0x06064b50) throw new Error('zip64 inválido');
      total = Number(z64.readBigUInt64LE(32));
      cdSize = Number(z64.readBigUInt64LE(40));
      cdOffset = Number(z64.readBigUInt64LE(48));
    }
    if (cdSize > 64 * 1024 * 1024 || cdOffset + cdSize > stat.size) throw new Error('central directory fora do arquivo');
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOffset);
    const entradas = [];
    let p = 0;
    for (let n = 0; n < total; n++) {
      if (p + 46 > cdSize || cd.readUInt32LE(p) !== 0x02014b50) throw new Error('central directory corrompido');
      const flags = cd.readUInt16LE(p + 8);
      const metodo = cd.readUInt16LE(p + 10);
      const dosHora = cd.readUInt16LE(p + 12);
      const dosData = cd.readUInt16LE(p + 14);
      const crc = cd.readUInt32LE(p + 16);
      let comp = cd.readUInt32LE(p + 20);
      let tamanho = cd.readUInt32LE(p + 24);
      const nomeLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const comentarioLen = cd.readUInt16LE(p + 32);
      let offsetLocal = cd.readUInt32LE(p + 42);
      const nomeBytes = cd.subarray(p + 46, p + 46 + nomeLen);
      const extra = cd.subarray(p + 46 + nomeLen, p + 46 + nomeLen + extraLen);
      /* extra ZIP64 (0x0001): valores na ordem tamanho, comp, offset, disco,
       * só pros campos que vieram 0xFFFFFFFF */
      for (let q = 0; q + 4 <= extra.length;) {
        const tag = extra.readUInt16LE(q), len = extra.readUInt16LE(q + 2);
        if (tag === 0x0001) {
          let r = q + 4;
          if (tamanho === 0xffffffff) { tamanho = Number(extra.readBigUInt64LE(r)); r += 8; }
          if (comp === 0xffffffff) { comp = Number(extra.readBigUInt64LE(r)); r += 8; }
          if (offsetLocal === 0xffffffff) { offsetLocal = Number(extra.readBigUInt64LE(r)); r += 8; }
        }
        q += 4 + len;
      }
      p += 46 + nomeLen + extraLen + comentarioLen;
      const nome = nomeDaEntrada(nomeBytes, flags);
      const base = nome.split('/').pop();
      if (!nome || nome.endsWith('/') || base === '.DS_Store' || base === 'Thumbs.db'
          || nome.split('/').includes('__MACOSX')) continue; /* pasta/lixo não é entrada */
      const ext = (base.includes('.') ? base.split('.').pop() : '').toLowerCase();
      entradas.push({
        idx: entradas.length, nome, base, ext,
        tipo: EXT_TIPO[ext] || 'outro', tamanho, comp, crc, metodo, flags,
        dosHora, dosData, offsetLocal, mestre: ehDoMestre(nome),
      });
    }
    const indice = { mtimeMs: stat.mtimeMs, size: stat.size, entradas };
    indiceCache.set(item.id, indice);
    return indice;
  } finally { fs.closeSync(fd); }
}

function visiveis(indice, veMestre) {
  return veMestre ? indice.entradas : indice.entradas.filter(e => !e.mestre);
}
function contagensDoExtra(indice, veMestre) {
  const lista = visiveis(indice, veMestre);
  const c = { total: lista.length, imagens: 0, pdfs: 0, audios: 0, outros: 0 };
  for (const e of lista) {
    if (e.tipo === 'imagem') c.imagens++;
    else if (e.tipo === 'pdf') c.pdfs++;
    else if (e.tipo === 'audio') c.audios++;
    else c.outros++;
  }
  if (veMestre && indice.entradas.some(e => e.mestre)) c.mestre = indice.entradas.filter(e => e.mestre).length;
  return c;
}

/** Galeria agrupada pelas pastas internas (raiz comum removida do rótulo). */
function galeriaDoExtra(item, indice, veMestre) {
  const lista = visiveis(indice, veMestre);
  const pastas = lista.map(e => e.nome.split('/').slice(0, -1));
  let comum = [];
  if (pastas.length && pastas.every(p => p.length > 0)) {
    comum = [...pastas[0]];
    for (const p of pastas.slice(1)) {
      let i = 0;
      while (i < comum.length && i < p.length && comum[i] === p[i]) i++;
      comum = comum.slice(0, i);
    }
  }
  const grupos = new Map();
  lista.forEach((e, i) => {
    const pasta = pastas[i].slice(comum.length).join('/');
    if (!grupos.has(pasta)) grupos.set(pasta, []);
    grupos.get(pasta).push({
      idx: e.idx, nome: e.base, ext: e.ext, tipo: e.tipo, tamanho: e.tamanho,
      ...(e.mestre ? { mestre: true } : {}),
      url: `/__cris/livros/extra/${item.id}/entrada/${e.idx}`,
      thumb: EXT_THUMB.has(e.ext) ? `/__cris/livros/extra/${item.id}/thumb/${e.idx}` : null,
    });
  });
  return [...grupos.entries()]
    .sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[0].localeCompare(b[0], 'pt-BR')))
    .map(([pasta, entradas]) => ({
      pasta,
      entradas: entradas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })),
    }));
}

/** Offset onde começam os dados comprimidos da entrada (header local). */
function inicioDosDados(abs, entrada) {
  const fd = fs.openSync(abs, 'r');
  try {
    const h = Buffer.alloc(30);
    if (fs.readSync(fd, h, 0, 30, entrada.offsetLocal) < 30
        || h.readUInt32LE(0) !== 0x04034b50) throw new Error('header local inválido');
    return entrada.offsetLocal + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
  } finally { fs.closeSync(fd); }
}

/** Stream descomprimido da entrada (stored/deflate), sem tocar o disco. */
function streamDaEntrada(abs, entrada) {
  if (entrada.comp === 0) return Readable.from([]);
  const inicio = inicioDosDados(abs, entrada);
  const bruto = fs.createReadStream(abs, { start: inicio, end: inicio + entrada.comp - 1 });
  if (entrada.metodo === 0) return bruto;
  if (entrada.metodo === 8) return bruto.pipe(zlib.createInflateRaw());
  bruto.destroy();
  throw new Error('método de compressão não suportado: ' + entrada.metodo);
}

/** Recorta [start,end] de um stream (Range sobre o conteúdo descomprimido). */
function recorte(start, end) {
  let pos = 0;
  return new Transform({
    transform(chunk, _enc, cb) {
      const fimChunk = pos + chunk.length;
      if (fimChunk > start && pos <= end) {
        this.push(chunk.subarray(Math.max(0, start - pos), Math.min(chunk.length, end - pos + 1)));
      }
      pos = fimChunk;
      cb();
    },
  });
}

function serveEntrada(req, res, url, item, admin, idxNum, uid, veMestre) {
  if (!admin && galeriaNegada(uid)) return sendJson(res, 403, { error: 'forbidden' });
  if (arquivoEscondido(item, uid) && !admin) return sendJson(res, 403, { error: 'forbidden' });
  const found = statDoArquivo(item);
  if (!found) return sendJson(res, 404, { error: 'arquivo-indisponivel' });
  let entrada;
  try { entrada = indiceDoZip(item, found).entradas[idxNum]; }
  catch (e) { console.error('[livros] índice', item.id, e.message); return sendJson(res, 500, { error: 'zip-invalido' }); }
  if (!entrada) return sendJson(res, 404, { error: 'not-found' });
  if (entrada.mestre && !veMestre) return sendJson(res, 403, { error: 'forbidden' });
  const download = url.searchParams.get('download') === '1' || !EXT_INLINE.has(entrada.ext);
  const nomeAscii = entrada.base.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w. -]+/g, '_') || ('arquivo.' + entrada.ext);
  const headers = {
    'Content-Type': EXT_MIME[entrada.ext] || 'application/octet-stream',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(entrada.base)}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=86400',
    ETag: `W/"${item.id}-${entrada.idx}-${entrada.crc.toString(16)}"`,
  };
  const range = parseRange(req.headers.range, entrada.tamanho);
  if (range === 'invalido') {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${entrada.tamanho}`, 'Content-Length': 0 });
    return res.end();
  }
  if (!range && req.headers['if-none-match'] === headers.ETag) {
    res.writeHead(304, headers);
    return res.end();
  }
  if (range) {
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${entrada.tamanho}`;
    headers['Content-Length'] = range.end - range.start + 1;
    res.writeHead(206, headers);
  } else {
    headers['Content-Length'] = entrada.tamanho;
    res.writeHead(200, headers);
  }
  if (req.method === 'HEAD') return res.end();
  let stream;
  try { stream = streamDaEntrada(found.abs, entrada); }
  catch (e) { console.error('[livros] entrada', item.id, idxNum, e.message); return res.destroy(); }
  if (range) stream = stream.pipe(recorte(range.start, range.end));
  stream.on('error', err => { console.error('[livros] entrada', item.id, idxNum, err.message); res.destroy(); });
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

/** Capa/thumb WebP pré-gerados (cache em disco fora de public/). */
function serveWebpCache(req, res, abs) {
  let stat;
  try { stat = fs.statSync(abs); if (!stat.isFile()) throw new Error('não é arquivo'); }
  catch { return sendJson(res, 404, { error: 'not-found' }); }
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': 'image/webp',
    'Cache-Control': 'private, max-age=2592000, stale-while-revalidate=86400',
    ETag: etag, 'Content-Length': stat.size,
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(abs);
  stream.on('error', () => res.destroy());
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

function serveCapa(req, res, item, admin, uid) {
  if (arquivoEscondido(item, uid) && !admin) return sendJson(res, 403, { error: 'forbidden' });
  serveWebpCache(req, res, path.join(CAPAS_DIR, item.id + '.webp')); /* id é slug do manifesto */
}

function serveThumb(req, res, item, admin, idxNum, uid, veMestre) {
  if (!admin && galeriaNegada(uid)) return sendJson(res, 403, { error: 'forbidden' });
  if (arquivoEscondido(item, uid) && !admin) return sendJson(res, 403, { error: 'forbidden' });
  const found = statDoArquivo(item);
  if (!found) return sendJson(res, 404, { error: 'arquivo-indisponivel' });
  let entrada;
  try { entrada = indiceDoZip(item, found).entradas[idxNum]; }
  catch (e) { console.error('[livros] índice', item.id, e.message); return sendJson(res, 500, { error: 'zip-invalido' }); }
  if (!entrada || !EXT_THUMB.has(entrada.ext)) return sendJson(res, 404, { error: 'not-found' });
  if (entrada.mestre && !veMestre) return sendJson(res, 403, { error: 'forbidden' });
  serveWebpCache(req, res, path.join(THUMBS_DIR, item.id, idxNum + '.webp'));
}

function serveGaleria(req, res, item, admin, uid, veMestre) {
  if (item.tipo !== 'zip') return sendJson(res, 404, { error: 'not-found' });
  if (!admin && galeriaNegada(uid)) return sendJson(res, 403, { error: 'forbidden' });
  if (arquivoEscondido(item, uid) && !admin) return sendJson(res, 403, { error: 'forbidden' });
  const found = statDoArquivo(item);
  if (!found) return sendJson(res, 404, { error: 'arquivo-indisponivel' });
  let indice;
  try { indice = indiceDoZip(item, found); }
  catch (e) { console.error('[livros] índice', item.id, e.message); return sendJson(res, 500, { error: 'zip-invalido' }); }
  if (req.method === 'HEAD') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end();
  }
  sendJson(res, 200, {
    id: item.id, titulo: item.titulo, secao: item.secao, livroId: item.livroId,
    escondido: arquivoEscondido(item, uid), tamanho: found.stat.size,
    /* tamanho real do download: jogador na Aurora recebe ZIP filtrado */
    tamanhoZip: (!veMestre && indice.entradas.some(e => e.mestre))
      ? tamanhoZipFiltrado(indice) : found.stat.size,
    capa: '/__cris/livros/capa/' + item.id,
    urlZip: '/__cris/livros/arquivo/' + item.id,
    contagens: contagensDoExtra(indice, veMestre),
    grupos: galeriaDoExtra(item, indice, veMestre),
  });
}

/** ZIP completo remontado sem as entradas do mestre (jogador na Aurora):
 *  copia os dados já comprimidos, sem recomprimir nem descompactar. */
function tamanhoZipFiltrado(indice) {
  return indice.entradas.filter(e => !e.mestre)
    .reduce((s, e) => s + 30 + 46 + 2 * Buffer.byteLength(e.nome, 'utf8') + e.comp, 22);
}
async function serveZipFiltrado(req, res, item, found, indice) {
  const lista = indice.entradas.filter(e => !e.mestre);
  const nomes = lista.map(e => Buffer.from(e.nome, 'utf8'));
  const totalBytes = tamanhoZipFiltrado(indice);
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${item.id}.zip"; filename*=UTF-8''${encodeURIComponent(item.arquivo)}`,
    'Cache-Control': 'private, no-cache',
    'Content-Length': totalBytes,
  });
  if (req.method === 'HEAD') return res.end();
  const escrever = buf => new Promise((resolve, reject) => {
    if (res.destroyed) return reject(new Error('cliente saiu'));
    if (res.write(buf)) return resolve();
    const ok = () => { res.removeListener('close', saiu); resolve(); };
    const saiu = () => { res.removeListener('drain', ok); reject(new Error('cliente saiu')); };
    res.once('drain', ok); res.once('close', saiu);
  });
  try {
    const centrais = [];
    let offset = 0;
    for (let i = 0; i < lista.length; i++) {
      const e = lista[i], nome = nomes[i];
      const flags = /[^\x00-\x7f]/.test(e.nome) ? 0x800 : 0;
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(flags, 6);
      h.writeUInt16LE(e.metodo, 8); h.writeUInt16LE(e.dosHora, 10); h.writeUInt16LE(e.dosData, 12);
      h.writeUInt32LE(e.crc, 14); h.writeUInt32LE(e.comp, 18); h.writeUInt32LE(e.tamanho, 22);
      h.writeUInt16LE(nome.length, 26); h.writeUInt16LE(0, 28);
      await escrever(Buffer.concat([h, nome]));
      centrais.push({ e, nome, flags, offset });
      offset += 30 + nome.length + e.comp;
      const inicio = inicioDosDados(found.abs, e);
      const dados = fs.createReadStream(found.abs, { start: inicio, end: inicio + e.comp - 1 });
      for await (const chunk of dados) await escrever(chunk);
    }
    const inicioCentral = offset;
    for (const { e, nome, flags, offset: off } of centrais) {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
      c.writeUInt16LE(flags, 8); c.writeUInt16LE(e.metodo, 10);
      c.writeUInt16LE(e.dosHora, 12); c.writeUInt16LE(e.dosData, 14);
      c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.comp, 20); c.writeUInt32LE(e.tamanho, 24);
      c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(off, 42);
      await escrever(Buffer.concat([c, nome]));
      offset += 46 + nome.length;
    }
    const fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0);
    fim.writeUInt16LE(lista.length, 8); fim.writeUInt16LE(lista.length, 10);
    fim.writeUInt32LE(offset - inicioCentral, 12); fim.writeUInt32LE(inicioCentral, 16);
    await escrever(fim);
    res.end();
  } catch (e) {
    if (!res.destroyed) { console.error('[livros] zip filtrado', item.id, e.message); res.destroy(); }
  }
}

/** true se a rota era dos livros (resposta já enviada). */
const textoCache = new Map();
let indiceTexto = null;
function carregarIndiceTexto() {
  if (indiceTexto) return indiceTexto;
  try {
    const bruto = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'livros-texto.json.gz'));
    indiceTexto = JSON.parse(zlib.gunzipSync(bruto).toString('utf8'));
  } catch { indiceTexto = {}; }
  return indiceTexto;
}
function semAcentoBusca(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function textoDoPdf(item) {
  const indice = carregarIndiceTexto();
  if (indice[item.id]) return Promise.resolve(indice[item.id]);
  const info = statDoArquivo(item);
  if (!info) return Promise.resolve('');
  const chave = item.id + ':' + info.stat.mtimeMs + ':' + info.stat.size;
  if (textoCache.has(chave)) return textoCache.get(chave);
  const promessa = new Promise(resolve => {
    execFile('pdftotext', ['-layout', '-enc', 'UTF-8', info.abs, '-'],
      { maxBuffer: 64 * 1024 * 1024, timeout: 120000 },
      (err, stdout) => resolve(err ? '' : stdout.toString('utf8')));
  });
  if (textoCache.size > 40) textoCache.clear();
  textoCache.set(chave, promessa);
  return promessa;
}
async function buscaNosPdfs(q, admin, uid) {
  const termoBruto = q.trim();
  const termo = semAcentoBusca(termoBruto);
  if (termo.length < 3) return { q, resultados: [] };
  const itens = LIVROS_ARQUIVOS.filter(item =>
    item.tipo === 'pdf' && (admin || !arquivoEscondido(item, uid)));
  const textos = await Promise.all(itens.map(item => textoDoPdf(item).catch(() => '')));
  const resultados = [];
  itens.forEach((item, i) => {
    const texto = textos[i];
    if (!texto || resultados.length >= 60) return;
    const baixo = semAcentoBusca(texto);
    let idx = baixo.indexOf(termo), achados = 0;
    while (idx >= 0 && achados < 5 && resultados.length < 60) {
      const pagina = texto.slice(0, idx).split('\f').length;
      const trecho = texto.slice(Math.max(0, idx - 90), idx + termo.length + 110).replace(/\s+/g, ' ').trim();
      resultados.push({ id: item.id, titulo: item.titulo, pagina, trecho });
      achados++;
      idx = baixo.indexOf(termo, idx + termo.length);
    }
  });
  return { q, resultados };
}

export function handleLivrosFiles(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '');
  const isManifesto = pathname === '/__cris/livros/arquivos.json';
  const isBusca = pathname === '/__cris/livros/busca';
  const m = /^\/__cris\/livros\/arquivo\/([a-z0-9-]+)$/.exec(pathname);
  const mCapa = /^\/__cris\/livros\/capa\/([a-z0-9-]+)$/.exec(pathname);
  const mGaleria = /^\/__cris\/livros\/extra\/([a-z0-9-]+)\.json$/.exec(pathname);
  const mEntrada = /^\/__cris\/livros\/extra\/([a-z0-9-]+)\/entrada\/(\d{1,6})$/.exec(pathname);
  const mThumb = /^\/__cris\/livros\/extra\/([a-z0-9-]+)\/thumb\/(\d{1,6})$/.exec(pathname);
  if (!isManifesto && !isBusca && !m && !mCapa && !mGaleria && !mEntrada && !mThumb) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'method-not-allowed' });
    return true;
  }
  let acc = null;
  try { acc = currentAccount(req); } catch { acc = null; }
  if (!acc) { sendJson(res, 401, { error: 'unauthorized' }); return true; }
  if (isBanned(acc.uid)) { sendJson(res, 403, { error: 'banned' }); return true; }
  const admin = isAdmin(acc);
  const veMestre = admin || isMasterUid(acc.uid); /* pasta APENAS PARA O MESTRE */
  /* Abrir/baixar exige login AUTORIZADO: admin ou permissão opt-in
   * "pdfs" concedida no painel (conta nova nasce sem). Vale pro PDF,
   * pro ZIP de extras/fichas, pra entrada/thumb da galeria e pra busca
   * no texto; manifesto/capa seguem e já filtram por arquivoEscondido. */
  if (!admin && !permissionsFor(acc.uid).pdfs && (m || mGaleria || mEntrada || mThumb || isBusca)) {
    sendJson(res, 403, { error: 'forbidden-pdfs' });
    return true;
  }
  if (isBusca) {
    buscaNosPdfs(url.searchParams.get('q') || '', admin, acc.uid)
      .then(r => sendJson(res, 200, r))
      .catch(() => sendJson(res, 500, { error: 'busca-indisponivel' }));
    return true;
  }
  if (isManifesto) {
    if (req.method === 'HEAD') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(); }
    else sendJson(res, 200, manifesto(admin, acc.uid, veMestre));
    return true;
  }
  const rota = m || mCapa || mGaleria || mEntrada || mThumb;
  const item = POR_ID.get(rota[1]);
  if (!item) { sendJson(res, 404, { error: 'not-found' }); return true; }
  if (m) serveArquivo(req, res, url, item, admin, acc.uid, veMestre);
  else if (mCapa) serveCapa(req, res, item, admin, acc.uid);
  else if (mGaleria) serveGaleria(req, res, item, admin, acc.uid, veMestre);
  else if (mEntrada) serveEntrada(req, res, url, item, admin, Number(mEntrada[2]), acc.uid, veMestre);
  else serveThumb(req, res, item, admin, Number(mThumb[2]), acc.uid, veMestre);
  return true;
}
