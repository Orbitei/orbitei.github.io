/**
 * Nota de compra de restaurante, hamburgueria, açaí…: parte dos itens é ingrediente (pão, carne, polpa),
 * que não se vende como produto. Esses itens atualizam o preço dos ingredientes da ficha técnica,
 * já com a parte do frete e das despesas da nota. Puro, para testar.
 */
import type { Lote, LoteItem } from '../types';
import { calcularLote } from './lote';
import { newId, norm } from './normalize';
import type { Insumo, UnidadeFicha } from './ficha';

const PARA_FICHA: Record<string, UnidadeFicha> = { kg: 'kg', g: 'g', l: 'L', lt: 'L', litro: 'L', ml: 'ml', un: 'un', und: 'un', unid: 'un', pc: 'un', pç: 'un' };

/** Quanto entrou, na unidade da ficha. Pacote/caixa com conteúdo informado vira o total em g/ml. */
export function quantidadeNaFicha(it: Pick<LoteItem, 'qtd' | 'unidade' | 'conteudoQtd' | 'conteudoUnidade'>): { qtd: number; unidade: UnidadeFicha } {
  const u = PARA_FICHA[it.unidade.trim().toLowerCase()];
  if (u) return { qtd: it.qtd, unidade: u };
  const cu = it.conteudoUnidade ? PARA_FICHA[it.conteudoUnidade.trim().toLowerCase()] : undefined;
  if (cu && it.conteudoQtd && it.conteudoQtd > 0) return { qtd: Math.round(it.qtd * it.conteudoQtd * 1000) / 1000, unidade: cu };
  return { qtd: it.qtd, unidade: 'un' };
}

/** Ingrediente já cadastrado com nome parecido (todas as palavras de um estão no outro). */
export function sugerirInsumo(nome: string, insumos: Insumo[]): Insumo | null {
  const pal = (t: string) => norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const a = pal(nome);
  if (!a.length) return null;
  let melhor: { i: Insumo; n: number } | null = null;
  for (const i of insumos) {
    const b = pal(i.nome);
    if (!b.length) continue;
    const comuns = b.filter((w) => a.includes(w)).length;
    if (comuns === b.length || comuns === a.length) if (!melhor || comuns > melhor.n) melhor = { i, n: comuns };
  }
  return melhor?.i ?? null;
}

/** NCM de bebida pronta (22xx) e de embalagem costumam ser revenda/insumo diferente; o resto, para quem faz comida, é ingrediente. */
export function pareceIngrediente(ncm: string): boolean {
  const c = ncm.replace(/\D/g, '');
  return !c.startsWith('22');
}

export interface ResultadoInsumos {
  insumos: Insumo[];
  novos: number;
  atualizados: number;
  linhas: { nome: string; antes: number | null; depois: number; qtd: number; unidade: UnidadeFicha }[];
}

/** Aplica os itens marcados como ingrediente: preço e quantidade da última compra, com frete e despesas. */
export function aplicarInsumos(l: Lote, insumos: Insumo[]): ResultadoInsumos {
  const calc = calcularLote(l);
  const lista = insumos.map((i) => ({ ...i }));
  const out: ResultadoInsumos = { insumos: lista, novos: 0, atualizados: 0, linhas: [] };
  l.itens.forEach((it, k) => {
    if (it.destino !== 'insumo' || !(it.qtd > 0)) return;
    const total = calc.itens[k].total;
    if (!(total > 0)) return;
    const q = quantidadeNaFicha(it);
    const atual = it.insumoId ? lista.find((i) => i.id === it.insumoId) : undefined;
    if (atual) {
      out.linhas.push({ nome: atual.nome, antes: atual.preco, depois: total, ...q });
      Object.assign(atual, { qtd: q.qtd, unidade: q.unidade, preco: total });
      out.atualizados++;
    } else {
      const novo: Insumo = { id: newId(), nome: it.nome.trim() || 'Ingrediente', qtd: q.qtd, unidade: q.unidade, preco: total };
      lista.push(novo);
      out.linhas.push({ nome: novo.nome, antes: null, depois: total, ...q });
      out.novos++;
    }
  });
  return out;
}
