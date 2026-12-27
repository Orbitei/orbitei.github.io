import type { Vitrine } from '../types';
import previas from '../previas.json';
import { formatBRL } from './money';

/** Página fixa da loja, com arte e frase na prévia do link (criada no build). */
export const previaDa = (loja: string) => (previas as Record<string, PaginaLoja | undefined>)[loja];
export interface PaginaLoja {
  titulo: string;
  cartao: string;
  catalogo: string;
  arte: string;
  /** link curto: orbitei.github.io/{curto} */
  curto?: string;
  /** promoções com a própria arte na prévia do link */
  promos?: { caminho: string; destaque: string; ate: string; titulo: string; frase: string; arte: string }[];
}
const raizDoSite = (base: string) => base.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
/** Página da promoção deste destaque, com a arte dela no link. Só vale para o mesmo título e a mesma data. */
export function promoDoDestaque(loja: string, d: { linha1: string; linha2: string; ate?: string }): NonNullable<PaginaLoja['promos']>[number] | undefined {
  const t = [d.linha1, d.linha2].map((x) => x.trim()).filter(Boolean).join(' ');
  return previaDa(loja)?.promos?.find((p) => p.destaque === t && p.ate === d.ate);
}
export const linkPromo = (base: string, loja: string, caminho: string) => `${raizDoSite(base)}${previaDa(loja)?.curto}/${caminho}`;
/** Mensagem guardada com um link antigo da loja escrito à mão: ele vira o link de agora. */
export function trocarLinkAntigo(texto: string, base: string, loja: string): string {
  const p = previaDa(loja);
  if (!p) return texto;
  const raiz = raizDoSite(base).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return texto.replace(new RegExp(`${raiz}(?:${[loja, p.curto].filter(Boolean).join('|')})(?:[/?][^\\s*_]*)?(?=[\\s*_]|$)`, 'g'), '{link}');
}

/** Link que a pessoa manda: o curto, com a arte da loja, quando ela tem página fixa; senão, o completo. */
export function linkDivulgar(baseDoSistema: string, loja: string, completo: string, cartao: boolean, origem?: string): string {
  if (!previaDa(loja)) return completo + (cartao ? '#/loja' : '');
  const base = raizDoSite(baseDoSistema);
  const curto = previaDa(loja)!.curto;
  if (curto) return `${base}${curto}${cartao ? '' : '/cardapio'}`;
  return `${base}${loja}/${cartao ? 'loja/' : ''}${origem ? `?o=${origem}` : ''}`;
}

export const MENSAGEM_CARTAO = 'Oi! Este é o cartão da {loja}. Abra para ver tudo e fazer seu pedido:\n{link}';
export const MENSAGEM_PADRAO = 'Oi! O cardápio da {loja} está aqui. Escolha e peça pelo link:\n{link}';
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

const dm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** "Só hoje, 27/12" ou "Até 30/12". Vai escrito na imagem: ela continua circulando depois que a promoção acaba. */
export const validadeDe = (ate: string | undefined, hoje: string): string => (!ate || ate < hoje ? '' : ate === hoje ? `Só hoje, ${dm(ate)}` : `Até ${dm(ate)}`);

/** Mensagem do destaque, com os nomes e preços de verdade. */
export function mensagemDestaque(d: { tipo: string; linha1: string; linha2: string; texto: string; chamada?: string }, o: { produto?: string; preco?: number; antes?: number; brinde?: string; validade: string }): string {
  const titulo = [d.chamada, d.linha1, d.linha2].map((x) => x?.trim()).filter(Boolean).join(' ');
  const por = o.preco ? (o.antes && o.antes > o.preco ? `De ${formatBRL(o.antes)} por *${formatBRL(o.preco)}*` : `*${formatBRL(o.preco)}*`) : '';
  const corpo =
    d.tipo === 'recado' ? [d.texto.trim()]
    : d.tipo === 'brinde' && o.produto && o.brinde ? [`Peça o *${o.produto}* por ${por || 'aqui'} e leve *${o.brinde} grátis*.`, '_O brinde é só este item, sem troca._']
    : [[o.produto ? `*${o.produto}*` : '', por].filter(Boolean).join(' · '), d.texto.trim()];
  return [`*${titulo}*`, ...corpo, o.validade ? `_${o.validade}._` : '', '', 'Peça aqui:', '{link}'].filter((x, i, l) => x || l[i + 1] === 'Peça aqui:').join('\n');
}

/** Mensagem pronta: troca {loja} e {link}. Sem {link} no texto, o link entra no fim (sem ele o cliente não teria onde pedir). */
export function mensagemPronta(texto: string | undefined, loja: string, link: string, padrao: string): string {
  const base = texto?.trim() || padrao;
  // quem escreveu o próprio link à mão não recebe o link duas vezes
  const comLink = base.includes('{link}') || base.includes(link) ? base : `${base}\n{link}`;
  return comLink.split('{loja}').join(loja || 'nossa loja').split('{link}').join(link);
}
