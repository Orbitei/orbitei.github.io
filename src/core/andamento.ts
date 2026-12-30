/** Etapa do pedido que o cliente acompanha no cardápio (lojas/{loja}/andamento/{pedido}). Só etapa e hora. */
import type { Pedido, SituacaoPedido } from '../types';

export type Etapa = '' | 'pronto' | 'saiu' | 'entregue' | 'cancelado';
export interface Andamento {
  /** quando a loja abriu o pedido na tela */
  v?: string;
  s?: Etapa;
  em?: string;
  /** compras que já contam no cartão fidelidade, com esta (a loja conta pelo WhatsApp: ninguém precisa entrar) */
  c?: number;
}
/** Pedido velho não precisa de "a loja viu": o cliente já não está esperando. */
const VISTO_H = 6;

export const etapaDa = (s: SituacaoPedido): Etapa => (s === 'entregue' || s === 'cancelado' ? s : '');

/** Os pedidos na tela que o cliente ainda não sabe que a loja viu. */
export const paraMarcarVisto = (pedidos: Pedido[], feitos: ReadonlySet<string>, agora: number): string[] =>
  pedidos.filter((p) => p.situacao === 'novo' && !feitos.has(p.id) && agora - Date.parse(p.criado) < VISTO_H * 36e5).map((p) => p.id);
