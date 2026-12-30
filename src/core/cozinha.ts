/**
 * Tela da cozinha: os pedidos do cardápio que ainda faltam preparar, na ordem de chegada, sem preço nem telefone.
 * "Pronto" não fecha o pedido: a venda continua entrando só quando a loja toca em "Entregue".
 */
import type { HorarioDia, Pedido } from '../types';
import { pedidoNoLugar } from './pedidoVenda';

export const ATENCAO_MIN = 15;
export const ATRASO_MIN = 25;
/** pedido mais velho que isto ficou esquecido em Novos: não é mais trabalho da cozinha */
const VALE_POR_H = 12;

export interface ItemCozinha {
  /** "2" ou "300 g" */
  qtd: string;
  /** quantidade para somar; 0 quando é por peso */
  n: number;
  nome: string;
  /** adicionais, como o cliente escolheu */
  mais: string;
}
export interface PedidoCozinha {
  id: string;
  nome: string;
  tipo: 'Entrega' | 'Retirada';
  /** minutos esperando */
  min: number;
  tempo: 'ok' | 'atencao' | 'atraso';
  itens: ItemCozinha[];
  recado: string;
}

const gramas = (g: number) => (g >= 1000 ? `${String(g / 1000).replace('.', ',')} kg` : `${g} g`);

/** "Duplo Brutão + Bacon, Cheddar" vira o lanche e os adicionais. */
export function itemCozinha(i: Pedido['itens'][number]): ItemCozinha {
  const k = i.n.indexOf(' + ');
  return { qtd: i.u ? String(i.g) : gramas(i.g), n: i.u ? i.g : 0, nome: (k > 0 ? i.n.slice(0, k) : i.n).trim(), mais: k > 0 ? i.n.slice(k + 3).trim() : '' };
}

/** Só o recado do cliente: o resumo de entrega e pagamento é da loja. */
export function recadoCozinha(obs: string): string {
  const [a = '', ...resto] = obs.split('\n');
  const linhas = /^(Retirada na loja|Entrega \(|Pagamento: |Cupom )/.test(a) ? resto : [a, ...resto];
  return linhas.join('\n').trim();
}

/** Pedido feito com a loja fechada só começa a contar quando ela abre. */
export function comecouEm(criado: string, horarios: HorarioDia[] | undefined): number {
  const c = new Date(criado);
  const h = horarios?.[c.getDay()];
  if (!h?.aberto) return c.getTime();
  const [hh, mm] = h.abre.split(':').map(Number);
  const abre = new Date(c);
  abre.setHours(hh, mm, 0, 0);
  // fecha depois da meia-noite: de madrugada ainda está aberta desde a véspera
  const [fh, fm] = h.fecha.split(':').map(Number);
  if (fh * 60 + fm < hh * 60 + mm && c.getHours() * 60 + c.getMinutes() < fh * 60 + fm) return c.getTime();
  return Math.max(c.getTime(), abre.getTime());
}

export function filaDaCozinha(pedidos: Pedido[], agora: number, horarios?: HorarioDia[]): { fila: PedidoCozinha[]; prontos: PedidoCozinha[]; esquecidos: number } {
  const abertos = pedidos.filter((p) => p.situacao === 'novo' && !Number.isNaN(Date.parse(p.criado)));
  const recentes = abertos.filter((p) => agora - comecouEm(p.criado, horarios) < VALE_POR_H * 36e5);
  const ver = (p: Pedido): PedidoCozinha => {
    const min = Math.max(0, Math.floor((agora - comecouEm(p.criado, horarios)) / 6e4));
    return {
      id: p.id,
      nome: p.nome || 'Sem nome',
      tipo: p.endereco === 'Retirada na loja' || /^Retirada na loja/.test(p.obs) ? 'Retirada' : 'Entrega',
      min,
      tempo: min >= ATRASO_MIN ? 'atraso' : min >= ATENCAO_MIN ? 'atencao' : 'ok',
      itens: p.itens.map(itemCozinha),
      recado: recadoCozinha(p.obs),
    };
  };
  // o cliente mudou de ideia: vale só o último
  const valem = recentes.filter((p) => !pedidoNoLugar(p, pedidos)).sort((a, b) => a.criado.localeCompare(b.criado));
  return { fila: valem.filter((p) => !p.pronto).map(ver), prontos: valem.filter((p) => p.pronto).map(ver).reverse(), esquecidos: abertos.length - recentes.length };
}

/** Quanto falta fazer de cada coisa, somando os pedidos. `feitos` = itens já riscados, "pedido:posição". */
export function fazerAgora(fila: PedidoCozinha[], feitos: ReadonlySet<string>): { nome: string; n: number }[] {
  const t = new Map<string, number>();
  for (const p of fila) p.itens.forEach((i, k) => i.n && !feitos.has(`${p.id}:${k}`) && t.set(i.nome, (t.get(i.nome) ?? 0) + i.n));
  return [...t].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
}
