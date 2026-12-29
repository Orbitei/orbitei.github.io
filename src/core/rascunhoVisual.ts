/**
 * Mudança de visual que ainda não foi publicada. Fica só neste aparelho, por loja: o cliente continua vendo a de antes
 * até tocar em "Publicar visual". Guarda apenas o visual; preço, foto, horário e promoção seguem na hora.
 */
import type { Vitrine } from '../types';

export interface Rascunho {
  visual: Vitrine['visual'] | null;
  artes: Vitrine['artes'] | null;
}
const ordem = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

export const doVivo = (v: Vitrine): Rascunho => ({ visual: v.visual ?? null, artes: v.artes ?? null });
/** A página como ficaria com o rascunho. */
export const comRascunho = (v: Vitrine, r: Rascunho | null): Vitrine => (r ? { ...v, visual: r.visual ?? undefined, artes: r.artes ?? undefined } : v);
/** Rascunho com mais uma mudança; igual ao que já está no ar = não há rascunho. */
export function mudarRascunho(vivo: Vitrine, r: Rascunho | null, patch: Partial<Rascunho>): Rascunho | null {
  const n = { ...(r ?? doVivo(vivo)), ...patch };
  return ordem(n) === ordem(doVivo(vivo)) ? null : n;
}

const chave = (loja: string) => `orbitei.visual-rascunho:${loja}`;
export function lerRascunho(loja: string): Rascunho | null {
  try {
    const o = JSON.parse(localStorage.getItem(chave(loja)) ?? 'null') as Rascunho | null;
    return o && typeof o === 'object' && 'visual' in o ? { visual: o.visual ?? null, artes: o.artes ?? null } : null;
  } catch {
    return null;
  }
}
export function guardarRascunho(loja: string, r: Rascunho | null): void {
  try {
    if (r) localStorage.setItem(chave(loja), JSON.stringify(r));
    else localStorage.removeItem(chave(loja));
  } catch {
    /* sem espaço: vale até fechar a tela */
  }
}
