/**
 * Como a loja paga o Orbitei: Pix com o valor certo e cartão pelo link do meio de pagamento.
 * O número do cartão nunca passa por aqui: a pessoa digita na página de quem processa.
 */
import type { ConfigOrcamento } from '../types';
import { cfgOrcamento, chavePix, dadosPix, pixCopiaECola } from './orcamentos';
import type { PacotePago, PlanosNaTela } from './plano';

export interface PixOrbitei {
  tipo: ConfigOrcamento['pixTipo'];
  chave: string;
  nome: string;
  cidade: string;
}
/** Cada preço tem o seu link; "primeiros" é o preço dos primeiros clientes no Completo. */
export type CartaoId = PacotePago | 'primeiros';
export const CARTOES: CartaoId[] = ['entrada', 'plus', 'completo', 'primeiros'];
/** O link guarda o preço de quando foi colado: se o preço mudar, ele sai do ar até ser trocado. */
export interface LinkCartao {
  link: string;
  valor: number;
}
export interface Recebe {
  pix: PixOrbitei;
  cartao: Partial<Record<CartaoId, LinkCartao>>;
}
export const PIX_VAZIO: PixOrbitei = { tipo: 'cnpj', chave: '', nome: '', cidade: '' };
export const RECEBE_PADRAO: Recebe = { pix: PIX_VAZIO, cartao: {} };

const TIPOS: PixOrbitei['tipo'][] = ['cpf', 'cnpj', 'celular', 'email', 'aleatoria'];
const txt = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Link de pagamento: só https e com domínio de verdade. '' = não serve. */
export function linkCartao(s: string): string {
  try {
    const u = new URL(s.trim());
    return u.protocol === 'https:' && /\.[a-z]{2,}$/i.test(u.hostname) && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}

export function recebeDe(raw: unknown): Recebe {
  if (!obj(raw)) return RECEBE_PADRAO;
  const p = obj(raw.pix) ? raw.pix : {};
  const c = obj(raw.cartao) ? raw.cartao : {};
  const cartao: Recebe['cartao'] = {};
  for (const id of CARTOES) {
    const x = c[id];
    if (obj(x) && txt(x.link, 300)) cartao[id] = { link: txt(x.link, 300), valor: typeof x.valor === 'number' && x.valor > 0 ? Math.round(x.valor) : 0 };
  }
  return { pix: { tipo: TIPOS.find((t) => t === p.tipo) ?? 'cnpj', chave: txt(p.chave, 80), nome: txt(p.nome, 60), cidade: txt(p.cidade, 40) }, cartao };
}

const cfg = (p: PixOrbitei) => cfgOrcamento({ pixTipo: p.tipo, pixChave: p.chave, pixNome: p.nome, pixCidade: p.cidade });
export const pixServe = (p?: PixOrbitei) => !!p && !!dadosPix(cfg(p));
/** O que falta no Pix, em uma frase. '' = pronto (ou ainda vazio). */
export function faltaNoPix(p: PixOrbitei): string {
  if (!p.chave.trim()) return '';
  if (!chavePix(p.tipo, p.chave)) return 'A chave não combina com o tipo escolhido. Confira os dois.';
  return pixServe(p) ? '' : 'Falta o nome de quem recebe e a cidade.';
}

/** O link vale para este preço? */
export const cartaoServe = (l: LinkCartao | undefined, preco: number | undefined) => !!l && !!preco && l.valor === preco && !!linkCartao(l.link);

/** O que vai para a tela das lojas: só o que está pronto para receber. */
export function recebePublico(r: Recebe, precos: Partial<Record<CartaoId, number>>): Pick<PlanosNaTela, 'pix' | 'cartao'> {
  const cartao: NonNullable<PlanosNaTela['cartao']> = {};
  for (const id of CARTOES) if (cartaoServe(r.cartao[id], precos[id])) cartao[id] = linkCartao(r.cartao[id]!.link);
  return { ...(pixServe(r.pix) ? { pix: r.pix } : {}), ...(Object.keys(cartao).length ? { cartao } : {}) };
}

/**
 * O código da loja no Pix (até 25 letras e números). As 4 últimas saem do link inteiro:
 * "ze-burguer" e "zeburguer", ou dois nomes compridos parecidos, nunca têm o mesmo código.
 */
export function codigoPix(loja: string): string {
  let h = 2166136261;
  for (const c of loja) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `ORB${loja.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 18)}${h.toString(36).toUpperCase().padStart(7, '0').slice(-4)}`;
}
/** Pix copia e cola da assinatura. O código da loja vai junto, para achar o pagamento no extrato. */
export const pixDaAssinatura = (p: PixOrbitei | undefined, valor: number, loja: string) => (p ? pixCopiaECola(cfg(p), valor, codigoPix(loja)) : null);
