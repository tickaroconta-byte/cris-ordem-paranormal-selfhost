import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const PUBLIC = config.publicDir;
// arquivo -> {mtime,size,raw,br,gz,hash} (raw/br/gz só p/ arquivos pequenos)
const cacheMem = new Map();
const CACHE_MAX = 256;

function resolveSafe(urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  rel = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  const abs = path.normalize(path.join(PUBLIC, rel));
  if (abs !== PUBLIC && !abs.startsWith(PUBLIC + path.sep)) return null;
  return { abs, rel };
}

function statOrNull(file) {
  try { return fs.statSync(file); } catch { return null; }
}

// ETag forte por hash do conteúdo (size+mtime é frágil: deploy que preserva
// tamanho/mtime, relógio do PC, cópia com timestamp antigo). O hash fica em
// cache e só recalcula quando mtime ou tamanho mudam. Arquivo grande hasheia
// começo+fim+tamanho p/ não ler mídia inteira de forma síncrona.
function contentHash(file, stat, raw) {
  const ent = cacheMem.get(file);
  if (ent && ent.mtime === stat.mtimeMs && ent.size === stat.size && ent.hash) return ent.hash;
  const h = crypto.createHash('sha256');
  if (raw) {
    h.update(raw);
  } else if (stat.size <= 16 * 1024 * 1024) {
    h.update(fs.readFileSync(file));
  } else {
    const fd = fs.openSync(file, 'r');
    try {
      const chunk = Buffer.alloc(256 * 1024);
      let n = fs.readSync(fd, chunk, 0, chunk.length, 0);
      h.update(chunk.subarray(0, n));
      n = fs.readSync(fd, chunk, 0, chunk.length, stat.size - chunk.length);
      h.update(chunk.subarray(0, n));
      h.update(String(stat.size));
    } finally { fs.closeSync(fd); }
  }
  const hash = h.digest('base64url').slice(0, 27);
  if (ent && ent.mtime === stat.mtimeMs && ent.size === stat.size) ent.hash = hash;
  else {
    if (cacheMem.size >= CACHE_MAX) cacheMem.delete(cacheMem.keys().next().value);
    cacheMem.set(file, { mtime: stat.mtimeMs, size: stat.size, hash });
  }
  return hash;
}

// If-None-Match: lista separada por vírgula, "*" e comparação fraca (W/)
function etagMatches(header, etag) {
  if (!header) return false;
  const alvo = etag.replace(/^W\//, '');
  return header.split(',').some((parte) => {
    const p = parte.trim();
    return p === '*' || p.replace(/^W\//, '') === alvo;
  });
}

export function serveStatic(req, res, url) {
  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;

  const r = resolveSafe(url.pathname);
  if (!r) return false;

  let file = r.abs;
  let stat = statOrNull(file);
  if (stat && stat.isDirectory()) {
    file = path.join(file, 'index.html');
    stat = statOrNull(file);
  }

  // SPA fallback
  if (!stat) {
    // página local sem extensão: /__cris/patente -> /__cris/patente.html
    const htmlPath = file + '.html';
    if (!/\.[a-z0-9]{1,8}$/i.test(url.pathname) && fs.existsSync(htmlPath)) {
      file = htmlPath;
      stat = fs.statSync(file);
    } else {
      const looksLikeAsset = /\.[a-z0-9]{1,8}$/i.test(url.pathname);
      if (looksLikeAsset) return false; // deixa 404 (ex.: chunk inexistente)
      file = path.join(PUBLIC, 'index.html');
      stat = statOrNull(file);
      if (!stat) return false;
    }
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const compressible = ['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.map'].includes(ext);
  const ae = req.headers['accept-encoding'] || '';
  let enc = compressible && /\bbr\b/.test(ae) ? 'br' : (compressible && /\bgzip\b/.test(ae) ? 'gzip' : null);

  // Cache: nada de "immutable" p/ arquivo mutável no lugar. Os bundles da
  // mesa (bundle76/mesa-paineis76/mesa76.css) e o index do Vite mudam sem
  // trocar de nome, e mesa76.css nem leva ?v= — immutable de 1 ano prendia
  // o navegador na versão velha. Eles revalidam pelo ETag de conteúdo
  // (304 barato). Immutable só p/ URL versionada por hash de conteúdo
  // (?v=<hex 8+>), que é o caminho p/ versionar de verdade depois;
  // ?v=tour94 (rótulo reutilizado entre patches) NÃO conta.
  const versaoHash = /^[0-9a-f]{8,}$/i.test(url.searchParams.get('v') || '');
  const revalida = ext === '.html' || url.pathname.startsWith('/__cris/') ||
    url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest' ||
    /\/assets\/(index-[^/]+|[^/]*bundle76|mesa-paineis76|mesa76\.css)/.test(url.pathname);
  const imutavelOk = versaoHash && ext !== '.html' && url.pathname !== '/sw.js' &&
    !url.pathname.startsWith('/__cris/');
  const cache = imutavelOk ? 'public, max-age=31536000, immutable'
    : revalida ? 'no-cache' : 'public, max-age=2592000, stale-while-revalidate=86400';

  // corpo pequeno fica em memória (raw + br + gz) e o hash sai dele
  let ent = null;
  if (stat.size <= 3 * 1024 * 1024) {
    ent = cacheMem.get(file);
    if (!ent || ent.mtime !== stat.mtimeMs || ent.size !== stat.size || !ent.raw) {
      const raw = fs.readFileSync(file);
      ent = {
        mtime: stat.mtimeMs, size: stat.size, raw, hash: ent && ent.mtime === stat.mtimeMs && ent.size === stat.size ? ent.hash : null,
        br: compressible ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }) : null,
        gz: compressible ? zlib.gzipSync(raw, { level: 9 }) : null,
      };
      if (cacheMem.size >= CACHE_MAX && !cacheMem.has(file)) cacheMem.delete(cacheMem.keys().next().value);
      cacheMem.set(file, ent);
    }
  }
  // arquivo grande sem .br ao lado vai cru (stream): sem sufixo de encoding
  const brStat = enc === 'br' ? statOrNull(file + '.br') : null;
  const brPre = brStat && brStat.mtimeMs >= stat.mtimeMs ? brStat : null;
  if (!ent && enc && !brPre) enc = null;
  // ETag por representação: br/gzip/raw têm ETags distintos (sufixo)
  const hash = contentHash(file, stat, ent ? ent.raw : null);
  const etag = `"${hash}${enc ? '-' + enc : ''}"`;
  const lastModified = new Date(stat.mtimeMs).toUTCString();

  const inm = req.headers['if-none-match'];
  const ims = req.headers['if-modified-since'];
  if (etagMatches(inm, etag) ||
      (!inm && ims && Math.floor(stat.mtimeMs / 1000) <= Math.floor(Date.parse(ims) / 1000))) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cache, 'Last-Modified': lastModified, Vary: 'Accept-Encoding' });
    res.end();
    return true;
  }

  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    ETag: etag,
    'Last-Modified': lastModified,
    Vary: 'Accept-Encoding',
  };
  // .br pre-comprimido (qualidade 11) ao lado do arquivo: entrega direto
  if (enc === 'br' && brPre) {
    const br = fs.readFileSync(file + '.br');
    headers['Content-Encoding'] = 'br';
    headers['Content-Length'] = br.length;
    res.writeHead(200, headers);
    res.end(method === 'HEAD' ? undefined : br);
    return true;
  }
  if (ent) {
    const body = enc === 'br' ? ent.br : enc === 'gzip' ? ent.gz : ent.raw;
    if (enc) headers['Content-Encoding'] = enc;
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(method === 'HEAD' ? undefined : body);
    return true;
  }
  headers['Content-Length'] = stat.size;
  res.writeHead(200, headers);
  if (method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(file).pipe(res);
  return true;
}
