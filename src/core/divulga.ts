import type { Vitrine } from '../types';

export const MENSAGEM_PADRAO = 'Oi! 😋 O cardápio da {loja} está aqui. Escolha e peça pelo link:\n{link}';
export const MENSAGEM_PADRAO_LOJA = 'Oi! O catálogo da {loja} está aqui. Escolha e peça pelo link:\n{link}';

/** Arte e mensagem de divulgação guardadas pela loja (nada disto vai para o catálogo). */
export function divulgaDe(raw: unknown): Vitrine['divulga'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const foto = typeof r.foto === 'string' && /^foto-[a-z0-9]{6,40}$/.test(r.foto) ? r.foto : undefined;
  const texto = typeof r.texto === 'string' ? r.texto.slice(0, 600) : '';
  return foto || texto.trim() ? { ...(foto ? { foto } : {}), ...(texto.trim() ? { texto } : {}) } : undefined;
}

/** Mensagem pronta: troca {loja} e {link}. Sem {link} no texto, o link entra no fim (sem ele o cliente não teria onde pedir). */
export function mensagemPronta(texto: string | undefined, loja: string, link: string, restaurante: boolean): string {
  const base = texto?.trim() || (restaurante ? MENSAGEM_PADRAO : MENSAGEM_PADRAO_LOJA);
  const comLink = base.includes('{link}') ? base : `${base}\n{link}`;
  return comLink.split('{loja}').join(loja || 'nossa loja').split('{link}').join(link);
}
