/**
 * Investimento do dia: as compras da loja, com ou sem foto da nota. A pessoa diz quanto foi para vender,
 * quanto foi para usar na loja e quanto era pessoal (fica fora). "Ficou do dia" é dinheiro, não é lucro:
 * o lucro continua contando só o custo do que foi vendido.
 */
import type { Caixa, Lote, Venda } from '../types';
import { calcularLote } from './lote';
import { newId } from './normalize';
import { diaLocal } from './vendas';

export type Destino = 'vender' | 'loja' | 'pessoal';
export type PagoCom = 'pix' | 'cartao' | 'caixa' | 'dinheiro';
export const DESTINOS: { id: Destino; nome: string; dica: string }[] = [
  { id: 'vender', nome: 'Vender', dica: 'Carne, pão, bebida' },
  { id: 'loja', nome: 'Usar na loja', dica: 'Embalagem, gás, limpeza' },
  { id: 'pessoal', nome: 'Pessoal', dica: 'Não é da loja: fica fora' },
];
export const PAGO_COM: { id: PagoCom; nome: string }[] = [
  { id: 'pix', nome: 'Pix' },
  { id: 'cartao', nome: 'Cartão' },
  { id: 'caixa', nome: 'Dinheiro do caixa' },
  { id: 'dinheiro', nome: 'Outro dinheiro' },
];
export interface LinhaCompra {
  nome: string;
  valor: number;
  destino: Destino;
}
export interface Investimento {
  id: string;
  /** AAAA-MM-DD */
  dia: string;
  /** ISO de quando foi lançado */
  lancado: string;
  por?: string;
  /** onde comprou */
  onde: string;
  total: number;
  /** partes do total, em centavos; o resto é para vender */
  loja: number;
  pessoal: number;
  /** escrito item por item */
  linhas?: LinhaCompra[];
  pago: PagoCom;
  /** tem foto da nota guardada */
  foto?: true;
}

export const paraVender = (i: Pick<Investimento, 'total' | 'loja' | 'pessoal'>) => i.total - i.loja - i.pessoal;
/** Os totais de uma compra escrita item por item. */
export function somaLinhas(l: LinhaCompra[]): { total: number; loja: number; pessoal: number } {
  const de = (d?: Destino) => l.reduce((a, x) => a + (!d || x.destino === d ? x.valor : 0), 0);
  return { total: de(), loja: de('loja'), pessoal: de('pessoal') };
}

export function lerInvestimentos(raw: unknown): Investimento[] {
  if (!Array.isArray(raw)) return [];
  const c = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  return raw.flatMap((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const total = c(o.total);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s(o.dia, 10)) || !total) return [];
    const loja = Math.min(total, c(o.loja));
    const linhas = (Array.isArray(o.linhas) ? o.linhas : []).flatMap((l) => {
      const q = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
      return c(q.valor) ? [{ nome: s(q.nome, 80), valor: c(q.valor), destino: q.destino === 'loja' || q.destino === 'pessoal' ? q.destino : 'vender' } as LinhaCompra] : [];
    });
    const i: Investimento = { id: s(o.id, 40) || newId(), dia: s(o.dia, 10), lancado: s(o.lancado, 40), onde: s(o.onde, 60), total, loja, pessoal: Math.min(total - loja, c(o.pessoal)), pago: PAGO_COM.find((p) => p.id === o.pago)?.id ?? 'pix' };
    if (linhas.length) i.linhas = linhas;
    if (s(o.por, 60)) i.por = s(o.por, 60);
    if (o.foto === true) i.foto = true;
    return [i];
  });
}

export interface ResumoInvestido {
  /** da loja: vender + usar na loja */
  total: number;
  vender: number;
  loja: number;
  pessoal: number;
  compras: Investimento[];
  /** notas lançadas item por item em Compras e notas, que não vieram de uma compra do dia */
  notas: { id: string; onde: string; total: number }[];
}
/** O que a loja investiu no período. A nota que atualizou o estoque entra também, sem contar duas vezes. */
export function investido(inv: Investimento[] | undefined, lotes: Lote[] | undefined, de: string, ate: string): ResumoInvestido {
  const compras = (inv ?? []).filter((i) => i.dia >= de && i.dia <= ate);
  const ids = new Set((inv ?? []).map((i) => i.id));
  const notas = (lotes ?? []).filter((l) => l.aplicadoEm && l.data >= de && l.data <= ate && !(l.compra && ids.has(l.compra))).map((l) => ({ id: l.id, onde: l.fornecedor, total: calcularLote(l).totais.total })).filter((n) => n.total > 0);
  const vender = compras.reduce((a, i) => a + paraVender(i), 0) + notas.reduce((a, n) => a + n.total, 0);
  const loja = compras.reduce((a, i) => a + i.loja, 0);
  return { total: vender + loja, vender, loja, pessoal: compras.reduce((a, i) => a + i.pessoal, 0), compras, notas };
}

export interface ContaDoDia {
  faturou: number;
  /** maquininhas e apps */
  taxas: number;
  /** vendido no fiado: ainda não entrou */
  fiado: number;
  investiu: number;
  ficou: number;
}
/** O dinheiro do dia: o que entrou menos o que saiu. Não é o lucro. */
export function contaDoDia(vendas: Venda[], investiu: number): ContaDoDia {
  const ok = vendas.filter((v) => !v.cancelada);
  const faturou = ok.reduce((a, v) => a + v.total, 0);
  const taxas = ok.reduce((a, v) => a + v.taxa, 0);
  const fiado = ok.reduce((a, v) => a + (v.pagamentos?.length ? v.pagamentos.filter((p) => p.forma === 'fiado').reduce((b, p) => b + p.valor, 0) : v.pagamento === 'fiado' ? v.total : 0), 0);
  return { faturou, taxas, fiado, investiu, ficou: faturou - taxas - fiado - investiu };
}

/** A compra paga com o dinheiro do caixa vira uma retirada no caixa aberto. Caixa já fechado não muda. */
export function noCaixa(caixas: Caixa[] | undefined, id: string, depois: Investimento | null, por: string): Caixa[] {
  const mov = `inv-${id}`;
  const l = caixas ?? [];
  const jaFechado = l.some((c) => c.fechadoEm && c.movimentos.some((m) => m.id === mov));
  let posto = jaFechado || depois?.pago !== 'caixa';
  return l.map((c) => {
    if (c.fechadoEm) return c;
    const antes = c.movimentos.find((m) => m.id === mov);
    const outros = c.movimentos.filter((m) => m.id !== mov);
    if (!posto && depois) {
      posto = true;
      return { ...c, movimentos: [...outros, { id: mov, quando: antes?.quando ?? new Date().toISOString(), tipo: 'sangria' as const, valor: depois.total, motivo: `Compra${depois.onde ? `: ${depois.onde}` : ''}`, por }] };
    }
    return antes ? { ...c, movimentos: outros } : c;
  });
}

/** O total escrito num cupom ou nota lidos por foto. null = não achei com segurança. */
export function lerTotalNota(texto: string): number | null {
  const valor = /(\d{1,3}(?:\.\d{3})+|\d+)\s?[,.]\s?(\d{2})(?!\d)/g;
  const candidatos: { peso: number; v: number }[] = [];
  const ls = texto.split('\n').map((l) => l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());
  ls.forEach((l, i) => {
    if (/SUB ?-?TOTAL/.test(l)) return;
    const peso = /VALOR (A PAGAR|TOTAL)|TOTAL (R\$|A PAGAR|DA NOTA|GERAL)|VL\.? ?TOTAL/.test(l) ? 3 : /\bTOTAL\b/.test(l) && !/ITENS|TRIBUT|IMPOST|DESCON|SUB ?TOTAL|QTD/.test(l) ? 2 : 0;
    if (!peso) return;
    const m = [...l.matchAll(valor)].at(-1) ?? [...(ls[i + 1] ?? '').matchAll(valor)].at(-1);
    if (m) candidatos.push({ peso, v: Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]) });
  });
  const melhor = candidatos.filter((c) => c.v > 0).sort((a, b) => b.peso - a.peso || b.v - a.v)[0];
  return melhor?.v ?? null;
}

export const diaDaCompra = (hoje = new Date()) => diaLocal(hoje);
