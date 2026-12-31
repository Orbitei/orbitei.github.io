/** Ordem dos itens dentro de cada categoria: a mesma no cardápio do cliente, no PDF e no PDV. */
import type { Product, Venda, Vitrine } from '../types';
import type { GrupoVitrine } from './combosCardapio';

/** Quem está na ordem da loja vem primeiro, na posição dele; o resto segue por nome no fim. */
export function comparador(ordem: string[] | undefined): (a: { id: string; nome: string }, b: { id: string; nome: string }) => number {
  const pos = new Map((ordem ?? []).map((id, i) => [id, i]));
  return (a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity) || a.nome.localeCompare(b.nome, 'pt-BR');
}

/** Um cartão do cardápio: um produto, ou um combo por tamanho com todas as opções dele. */
export interface CartaoOrdem {
  id: string;
  nome: string;
  ids: string[];
  grupo?: string;
}

/** Os cartões de uma categoria como o cliente vê hoje. */
export function cartoesDaCategoria(produtos: Product[], categoria: string, v: Pick<Vitrine, 'ordem' | 'grupos' | 'ocultos'>): CartaoOrdem[] {
  const fora = new Set(v.ocultos);
  const cmp = comparador(v.ordem);
  const lista = produtos.filter((p) => p.categoria === categoria && p.venda != null && p.venda > 0 && !fora.has(p.id)).sort(cmp);
  const tem = new Set(lista.map((p) => p.id));
  const grupos = (v.grupos ?? []).filter((g) => !g.rascunho).map((g) => ({ g, ids: g.itens.map((i) => i.produtoId).filter((id) => tem.has(id)) })).filter((x) => x.ids.length >= (x.g.sabores ? 1 : 2));
  const doGrupo = new Map(grupos.flatMap((x) => x.ids.map((id) => [id, x] as const)));
  // os combos por tamanho saem na ordem em que a loja montou
  const vagas: number[] = [];
  const saida: CartaoOrdem[] = [];
  const vistos = new Set<string>();
  for (const p of lista) {
    const x = doGrupo.get(p.id);
    if (!x) saida.push({ id: p.id, nome: p.nome, ids: [p.id] });
    else if (!vistos.has(x.g.id)) {
      vistos.add(x.g.id);
      vagas.push(saida.length);
      saida.push({ id: `g:${x.g.id}`, nome: x.g.nome, ids: x.ids, grupo: x.g.id });
    }
  }
  const emOrdem = grupos.filter((x) => vistos.has(x.g.id));
  vagas.forEach((k, i) => (saida[k] = { id: `g:${emOrdem[i].g.id}`, nome: emOrdem[i].g.nome, ids: emOrdem[i].ids, grupo: emOrdem[i].g.id }));
  return saida;
}

/** Grava a ordem de uma categoria sem mexer nas outras. */
export function gravarOrdem(v: Pick<Vitrine, 'ordem' | 'grupos'>, cartoes: CartaoOrdem[]): { ordem: string[]; grupos?: GrupoVitrine[] } {
  const ids = cartoes.flatMap((c) => c.ids);
  const daqui = new Set(ids);
  const ordem = [...(v.ordem ?? []).filter((id) => !daqui.has(id)), ...ids];
  const seq = cartoes.flatMap((c) => (c.grupo ? [c.grupo] : []));
  if (seq.length < 2 || !v.grupos) return { ordem };
  const novos = seq.map((id) => v.grupos!.find((g) => g.id === id)!);
  let k = 0;
  return { ordem, grupos: v.grupos.map((g) => (seq.includes(g.id) ? novos[k++] : g)) };
}

/** Tira a ordem da categoria: volta a ser por nome. */
export const porNome = (v: Pick<Vitrine, 'ordem'>, cartoes: CartaoOrdem[]): string[] => {
  const daqui = new Set(cartoes.flatMap((c) => c.ids));
  return (v.ordem ?? []).filter((id) => !daqui.has(id));
};

/**
 * Sugestão: primeiro o que mais deixou lucro nos últimos 90 dias (sem custo cadastrado, conta o valor vendido).
 * O que ainda não vendeu vai depois, do mais caro para o mais barato.
 */
export function sugerirOrdem(cartoes: CartaoOrdem[], vendas: Venda[], produtos: Product[], agora = new Date()): { cartoes: CartaoOrdem[]; vendidos: number } {
  const desde = new Date(agora);
  desde.setDate(desde.getDate() - 90);
  const ganho = new Map<string, number>();
  for (const v of vendas) {
    if (v.cancelada || new Date(v.quando) < desde) continue;
    for (const i of v.itens) ganho.set(i.produtoId, (ganho.get(i.produtoId) ?? 0) + i.total - (i.custo ?? 0));
  }
  const preco = new Map(produtos.map((p) => [p.id, p.venda ?? 0]));
  const soma = (c: CartaoOrdem) => c.ids.reduce((a, id) => a + (ganho.get(id) ?? 0), 0);
  const vendeu = (c: CartaoOrdem) => c.ids.some((id) => ganho.has(id));
  const maior = (c: CartaoOrdem) => Math.max(...c.ids.map((id) => preco.get(id) ?? 0));
  return {
    cartoes: [...cartoes].sort((a, b) => Number(vendeu(b)) - Number(vendeu(a)) || (vendeu(a) ? soma(b) - soma(a) : maior(b) - maior(a))),
    vendidos: cartoes.filter(vendeu).length,
  };
}
