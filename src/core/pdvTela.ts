import type { Product, Venda } from '../types';
import type { GrupoVitrine } from './combosCardapio';
import { diaLocal } from './vendas';

/**
 * Uma forma de pagamento só: o valor acompanha o total da venda (pôr mais um item não deixa "faltando").
 * No dinheiro, o que a pessoa digitou ("recebi 100") fica: só acompanha enquanto era igual ao total de antes.
 * Dividindo o pagamento, cada valor é de quem digitou.
 */
export function acertarPagos<T extends { forma: string; valor: number | null }>(pagos: T[], totalAntes: number, total: number, dividir: boolean): T[] {
  if (dividir || pagos.length !== 1) return pagos;
  const p = pagos[0];
  if (p.valor === total || (p.forma === 'dinheiro' && p.valor != null && p.valor !== totalAntes)) return pagos;
  return [{ ...p, valor: total }];
}

/** Notas que costumam vir: a primeira acima do total e as redondas seguintes. */
export function notasProvaveis(total: number): number[] {
  if (total <= 0) return [];
  const r = new Set<number>();
  for (const n of [1000, 2000, 5000, 10000, 20000]) {
    const v = n >= total ? n : n === 5000 || n === 10000 ? Math.ceil(total / n) * n : 0;
    if (v > total) r.add(v);
  }
  return [...r].sort((a, b) => a - b).slice(0, 3);
}

/** Vendido em cada hora, da primeira à última hora com venda (as vazias no meio aparecem zeradas). */
export function porHora(vendas: Venda[]): { hora: number; total: number }[] {
  const m = new Map<number, number>();
  // a venda de app é lançada depois, muitas de uma vez: a hora dela não diz nada
  for (const v of vendas) if (!v.cancelada && !v.canal) { const h = new Date(v.quando).getHours(); m.set(h, (m.get(h) ?? 0) + v.total); }
  if (!m.size) return [];
  const hs = [...m.keys()];
  const de = Math.min(...hs);
  return Array.from({ length: Math.max(...hs) - de + 1 }, (_, i) => ({ hora: de + i, total: m.get(de + i) ?? 0 }));
}

/** Categorias com algo para vender, na ordem da loja; as que não estão na lista vão no fim. */
export function categoriasPdv(categorias: string[], produtos: Product[]): string[] {
  const tem = new Set(produtos.map((p) => p.categoria.trim()).filter(Boolean));
  return [...categorias.filter((c) => tem.has(c)), ...[...tem].filter((c) => !categorias.includes(c)).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
}

/** AAAA-MM-DD andando n dias. */
export function andarDia(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00`);
  d.setDate(d.getDate() + n);
  return diaLocal(d);
}

export type CartaoPdv = { grupo?: undefined; produto: Product } | { grupo: GrupoVitrine; opcoes: { produto: Product; rotulo: string }[] };

/**
 * Os cartões como o cliente vê: os combos do mesmo tamanho viram um cartão só, na ordem em que a loja montou
 * (em "Mais vendidos", na ordem de venda).
 */
export function cartoesPdv(produtos: Product[], grupos: GrupoVitrine[], todos: Product[] = produtos, comoVieram = false): CartaoPdv[] {
  const porId = new Map(todos.map((p) => [p.id, p]));
  const uteis = grupos
    .map((g) => ({ grupo: g, opcoes: g.itens.flatMap((o) => { const p = porId.get(o.produtoId); return p ? [{ produto: p, rotulo: o.rotulo.trim() || p.nome }] : []; }) }))
    .filter((g) => g.opcoes.length >= 2);
  const doGrupo = new Map(uteis.flatMap((g) => g.opcoes.map((o) => [o.produto.id, g] as const)));
  const fila = uteis.filter((g) => produtos.some((p) => doGrupo.get(p.id) === g));
  const vistos = new Set<string>();
  return produtos.flatMap((p): CartaoPdv[] => {
    const g = doGrupo.get(p.id);
    if (!g) return [{ produto: p }];
    if (vistos.has(g.grupo.id)) return [];
    vistos.add(g.grupo.id);
    return [comoVieram ? g : fila[vistos.size - 1]];
  });
}
