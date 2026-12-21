import type { Product } from '../types';

/** Marca-texto da lista de produtos: vermelho = acabou, laranja = corrigir, amarelo = atenção. */
export type Cor = 'acabou' | 'corrigir' | 'atencao';
export type Campo = 'nome' | 'categoria' | 'custo' | 'venda' | 'estoque';
export interface Marca {
  cor: Cor;
  motivo: string;
}
export type Marcas = Partial<Record<Campo, Marca>>;

export const CORES: { cor: Cor; rotulo: string }[] = [
  { cor: 'acabou', rotulo: 'Acabou' },
  { cor: 'corrigir', rotulo: 'Corrigir' },
  { cor: 'atencao', rotulo: 'Atenção' },
];

/**
 * O que está estranho em cada produto, campo a campo.
 * Quem não vê custos (caixa) não recebe as marcas de custo e de margem.
 */
export function marcasDe(p: Product, sugerido: number | null, verCusto = true): Marcas {
  const m: Marcas = {};
  if (p.esgotado || (p.estoque != null && p.estoque <= 0)) {
    const motivo = p.estoque != null && p.estoque < 0 ? 'Estoque negativo: vendeu mais do que estava lançado. Confira e ajuste' : p.esgotado ? 'Marcado como acabou' : 'Estoque zerado';
    m.nome = { cor: 'acabou', motivo };
    if (p.estoque != null) m.estoque = { cor: 'acabou', motivo };
  }
  // foto do jeito antigo (só a pequena, 120 px): fica borrada no catálogo; colocar de novo resolve
  if (p.foto && !p.fotoG && !m.nome) m.nome = { cor: 'atencao', motivo: 'Foto antiga em baixa qualidade: coloque a foto de novo para ficar nítida' };
  if (!p.categoria?.trim()) m.categoria = { cor: 'corrigir', motivo: 'Sem categoria' };
  if (p.venda == null || p.venda <= 0) m.venda = { cor: 'corrigir', motivo: 'Sem preço de venda' };
  if (verCusto) {
    if (p.custo == null || p.custo <= 0) m.custo = { cor: 'corrigir', motivo: 'Sem custo: o lucro aparece 100% nos relatórios' };
    else if (p.venda != null && p.venda > 0 && p.venda < p.custo) m.venda = { cor: 'corrigir', motivo: 'Vende por menos do que custa' };
    else if (p.venda != null && p.venda > 0 && sugerido != null && p.venda < sugerido) {
      const margem = Math.round(((p.venda - p.custo) / p.venda) * 100);
      m.venda = { cor: 'atencao', motivo: `Abaixo do preço sugerido (margem de ${margem}%)` };
    }
  }
  return m;
}

/** As cores que aparecem no produto (para filtrar e contar). */
export function coresDe(m: Marcas): Set<Cor> {
  return new Set(Object.values(m).map((x) => x!.cor));
}
