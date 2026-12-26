/**
 * Visibilidade do homebrew compartilhado dos livros pros jogadores comuns.
 *
 * Docs compartilhados têm uid sentinela "livros-ordem" + shared:true e id
 * com prefixo do livro de origem. O admin pode esconder um livro inteiro,
 * elementos individuais ou um tipo inteiro em massa (flag por coleção em
 * hiddenTypes, global ou por player — sem expandir pros paths, então
 * mostrar de novo remove só a flag e exceções individuais ficam intactas)
 * (Admin → /__cris/admin); o estado persiste em
 * data/admin.json (hiddenBooks/hiddenHomebrew/hiddenTypes, ver
 * admin-store.mjs) e é
 * reversível. Quem não é admin não recebe os docs escondidos em nenhuma
 * rota de leitura (/api/fs/* e firestore-rest filtram com
 * isHiddenFromPlayers); o admin continua vendo tudo. Homebrew pessoal
 * (uid de jogador, sem shared) nunca é afetado, mesmo com id parecido.
 */
import { hiddenBooks, hiddenHomebrew, hiddenTypes, permissionsFor, isMasterUid } from './admin-store.mjs';

export const SHARED_UID = 'livros-ordem';

/** Tipos homebrew compartilhados = as 4 coleções ("all" = todas). */
export const HOMEBREW_TYPES = [
  { key: 'homebrewCreatures', label: 'Criaturas' },
  { key: 'homebrewPowers', label: 'Poderes' },
  { key: 'homebrewRituals', label: 'Rituais' },
  { key: 'homebrewItems', label: 'Itens' },
];
export const HOMEBREW_TYPE_KEYS = new Set(HOMEBREW_TYPES.map(t => t.key));
/** Escopo de um toggle por tipo: 'all' → as 4 coleções; tipo válido → [tipo]; senão null. */
export function typeScope(type) {
  if (type === 'all') return HOMEBREW_TYPES.map(t => t.key);
  return HOMEBREW_TYPE_KEYS.has(type) ? [type] : null;
}

/** Catálogo fixo de livros (toggle aparece mesmo antes de importar o livro). */
export const BOOKS = [
  { key: 'regras', label: 'Livro de Regras', prefix: 'livro-*' },
  { key: 'sah', label: 'Sobrevivendo ao Horror', prefix: 'livro-sah-*' },
  ...[1, 2, 3, 4, 5, 6, 7, 9].map(n => {
    const vol = String(n).padStart(2, '0');
    return { key: 'as' + vol, label: 'Arquivos Secretos ' + vol, prefix: `livro-as${vol}-*` };
  }),
  { key: 'vendeta', label: 'Vendeta Oculta', prefix: 'livro-vendeta-*' },
  { key: 'outros', label: 'Outros compartilhados', prefix: '(sem prefixo de livro)' },
];
export const BOOK_KEYS = new Set(BOOKS.map(b => b.key));

/** Livro de um id compartilhado, pelo prefixo. Regras é o livro-* restante. */
export function bookKeyForId(id) {
  const s = String(id || '');
  if (s.startsWith('livro-sah-')) return 'sah';
  if (s.startsWith('livro-vendeta-')) return 'vendeta';
  const m = /^livro-as(\d+)-/.exec(s);
  if (m) return 'as' + m[1].padStart(2, '0');
  if (s.startsWith('livro-')) return 'regras';
  return 'outros';
}

export function isSharedData(data) {
  return !!data && typeof data === 'object' && (data.shared === true || data.uid === SHARED_UID);
}

/**
 * true se o doc compartilhado está escondido (livro, tipo ou elemento) e
 * portanto não pode ir pra jogador comum/anônimo. O chamador libera o
 * admin antes.
 */
export function isHiddenFromPlayers(path, data, uid) {
  if (!isSharedData(data)) return false;
  const collection = String(path || '').split('/')[0];
  const id = String(path || '').split('/').pop();
  const book = bookKeyForId(id);
  /* escondido GLOBAL (livro/tipo/elemento) é pra esconder dos JOGADORES:
   * quem é mestre continua vendo (precisa do monstro escondido pra mestrar).
   * Negado especificamente pra este uid (abaixo) vale mesmo pra mestre. */
  if (!isMasterUid(uid)) {
    if (hiddenHomebrew().includes(path)) return true;
    if (hiddenTypes().includes(collection)) return true;
    if (hiddenBooks().includes(book)) return true;
  }
  /* permissão por player: livro negado, tipo ou elemento escondido só pra
   * este uid (global/livro continuam valendo por cima) */
  if (uid) {
    const perm = permissionsFor(uid);
    if (perm.deniedBooks.includes(book)) return true;
    if (perm.hiddenTypes.includes(collection)) return true;
    if (perm.hiddenElements.includes(path)) return true;
  }
  return false;
}
