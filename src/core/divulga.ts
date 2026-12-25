import type { Vitrine } from '../types';
import previas from '../previas.json';

/** Página fixa da loja, com arte e frase na prévia do link (criada no build). */
export const previaDa = (loja: string) => (previas as Record<string, { titulo: string; cartao: string; catalogo: string; arte: string }>)[loja];

/** Link que a pessoa manda: o curto, com a arte da loja, quando ela tem página fixa; senão, o completo. */
export function linkDivulgar(baseDoSistema: string, loja: string, completo: string, cartao: boolean, origem?: string): string {
  if (!previaDa(loja)) return completo + (cartao ? '#/loja' : '');
  const base = baseDoSistema.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  return `${base}${loja}/${cartao ? 'loja/' : ''}${origem ? `?o=${origem}` : ''}`;
}

export const MENSAGEM_CARTAO = 'Oi! Este é o cartão da {loja}. Abra para ver tudo e fazer seu pedido:\n{link}';
export const MENSAGEM_PADRAO = 'Oi! 😋 O cardápio da {loja} está aqui. Escolha e peça pelo link:\n{link}';
export const MENSAGEM_PADRAO_LOJA = 'Oi! O catálogo da {loja} está aqui. Escolha e peça pelo link:\n{link}';

/** Arte e mensagem de divulgação guardadas pela loja (nada disto vai para o catálogo). */
export function divulgaDe(raw: unknown): Vitrine['divulga'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const foto = typeof r.foto === 'string' && /^foto-[a-z0-9]{6,40}$/.test(r.foto) ? r.foto : undefined;
  const texto = typeof r.texto === 'string' ? r.texto.slice(0, 600) : '';
  const para = r.para === 'catalogo' ? ('catalogo' as const) : undefined;
  return foto || texto.trim() || para ? { ...(foto ? { foto } : {}), ...(texto.trim() ? { texto } : {}), ...(para ? { para } : {}) } : undefined;
}

/** Mensagem pronta: troca {loja} e {link}. Sem {link} no texto, o link entra no fim (sem ele o cliente não teria onde pedir). */
export function mensagemPronta(texto: string | undefined, loja: string, link: string, padrao: string): string {
  const base = texto?.trim() || padrao;
  const comLink = base.includes('{link}') ? base : `${base}\n{link}`;
  return comLink.split('{loja}').join(loja || 'nossa loja').split('{link}').join(link);
}
