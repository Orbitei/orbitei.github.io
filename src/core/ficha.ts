/**
 * Ficha técnica (restaurante, lanchonete, confeitaria…): os ingredientes comprados com o preço pago,
 * a receita de cada produto vendido e a conta de quanto sobra em cada venda.
 * Valores em centavos; quantidades na unidade escrita (g, kg, ml, L ou un).
 */
import { newId } from './normalize';
import { pendentesDaDescricao } from './descricaoFicha';
import type { Product } from '../types';

export type UnidadeFicha = 'g' | 'kg' | 'ml' | 'L' | 'un';
export const UNIDADES_FICHA: UnidadeFicha[] = ['g', 'kg', 'ml', 'L', 'un'];

/** Ingrediente comprado: "pão, pacote com 12 un por R$ 18,00" ou "carne, 1 kg por R$ 42,00". */
export interface Insumo {
  id: string;
  nome: string;
  /** quanto vem na compra, na `unidade` */
  qtd: number;
  unidade: UnidadeFicha;
  /** quanto pagou por essa quantidade, em centavos */
  preco: number;
  /** perda no preparo, em % (ex.: carne que encolhe, casca, sobra): encarece o que é usado */
  perda?: number;
  /** embalagem ou descartável (caixa, sacola, sachê, guardanapo): aparece à parte na lista */
  embalagem?: boolean;
}

/** Uma linha da receita: um ingrediente ou outro produto da loja (ex.: o hambúrguer dentro do combo). */
export interface ItemFicha {
  tipo: 'insumo' | 'produto';
  id: string;
  qtd: number;
  unidade: UnidadeFicha;
  /** "a compra inteira dá para N": em vez de pesar, divide a compra (ex.: 1 kg de maionese rende 40 lanches) */
  rende?: number;
}

export interface Ficha {
  produtoId: string;
  itens: ItemFicha[];
  /** embalagem, sachês, guardanapo… que não estão nos ingredientes (centavos) */
  outros?: number;
  /** partes da descrição que a pessoa marcou como "não entra na receita" (nomes sem acento, minúsculos) */
  ignorar?: string[];
}

export interface FichasTecnicas {
  insumos: Insumo[];
  fichas: Ficha[];
  /** % que sai de cada venda em taxas (maquininha, app de entrega) */
  taxa?: number;
  /** meta de custo dos ingredientes sobre o preço (CMV), em %; padrão 35 */
  meta?: number;
}

export const FICHAS_VAZIAS: FichasTecnicas = { insumos: [], fichas: [], taxa: 0, meta: 35 };

const BASE: Record<UnidadeFicha, { base: 'g' | 'ml' | 'un'; fator: number }> = {
  g: { base: 'g', fator: 1 },
  kg: { base: 'g', fator: 1000 },
  ml: { base: 'ml', fator: 1 },
  L: { base: 'ml', fator: 1000 },
  un: { base: 'un', fator: 1 },
};

/** Unidades que dá para usar na receita de um ingrediente comprado nesta unidade. */
export function unidadesCompativeis(u: UnidadeFicha): UnidadeFicha[] {
  return UNIDADES_FICHA.filter((x) => BASE[x].base === BASE[u].base);
}

/** Custo de 1 g, 1 ml ou 1 un do ingrediente (já com a perda). null = sem preço ou quantidade. */
export function custoBase(i: Insumo): number | null {
  const total = i.qtd * BASE[i.unidade].fator;
  // preço zero = ainda não preenchido (ingrediente recém-criado): conta como falta, não como grátis
  if (!(total > 0) || !(i.preco > 0)) return null;
  const perda = Math.min(Math.max(i.perda ?? 0, 0), 95);
  return i.preco / total / (1 - perda / 100);
}

/** Texto do preço por unidade: "R$ 42,00/kg", "R$ 1,50/un". */
export function precoPorUnidade(i: Insumo): { valor: number; unidade: string } | null {
  const b = custoBase(i);
  if (b == null) return null;
  const base = BASE[i.unidade].base;
  return base === 'un' ? { valor: b, unidade: 'un' } : { valor: b * 1000, unidade: base === 'g' ? 'kg' : 'L' };
}

export interface LinhaCusto {
  item: ItemFicha;
  nome: string;
  /** centavos (null = não deu para calcular) */
  custo: number | null;
  problema?: string;
}

export interface ResultadoFicha {
  linhas: LinhaCusto[];
  /** custo de uma unidade vendida, centavos */
  custo: number;
  /** algum item sem preço ou com unidade errada */
  incompleta: boolean;
  venda: number | null;
  taxa: number;
  lucro: number | null;
  /** lucro ÷ preço, em % */
  margem: number | null;
  /** custo ÷ preço, em % */
  cmv: number | null;
  /** preço para o custo ficar na meta de CMV */
  sugerido: number | null;
}

/** Conta a ficha de um produto. Produtos dentro de produtos usam a ficha deles (ou o custo cadastrado). */
export function calcularFicha(produtoId: string, ft: FichasTecnicas, produtos: Product[], visitados: Set<string> = new Set()): ResultadoFicha {
  const prod = produtos.find((p) => p.id === produtoId);
  const ficha = ft.fichas.find((f) => f.produtoId === produtoId);
  const insumos = new Map(ft.insumos.map((i) => [i.id, i]));
  const linhas: LinhaCusto[] = [];
  const ja = new Set(visitados).add(produtoId);
  for (const item of ficha?.itens ?? []) {
    if (item.tipo === 'insumo') {
      const ins = insumos.get(item.id);
      if (!ins) {
        linhas.push({ item, nome: 'Ingrediente apagado', custo: null, problema: 'Este ingrediente foi apagado.' });
        continue;
      }
      const b = custoBase(ins);
      if (item.rende && item.rende > 0) {
        // a compra dividida pelo que rende; a perda já está no "rende"
        const ok = ins.preco > 0 && ins.qtd > 0;
        linhas.push({ item, nome: ins.nome, custo: ok ? Math.round((ins.preco / item.rende) * 100) / 100 : null, ...(ok ? {} : { problema: 'Falta o preço ou a quantidade da compra.' }) });
        continue;
      }
      const compat = BASE[ins.unidade].base === BASE[item.unidade].base;
      linhas.push({
        item,
        nome: ins.nome,
        custo: b != null && compat ? Math.round(b * item.qtd * BASE[item.unidade].fator * 100) / 100 : null,
        ...(b == null ? { problema: 'Falta o preço ou a quantidade da compra.' } : !compat ? { problema: `Use ${unidadesCompativeis(ins.unidade).join(', ')}.` } : {}),
      });
    } else {
      const outro = produtos.find((p) => p.id === item.id);
      if (!outro) {
        linhas.push({ item, nome: 'Produto apagado', custo: null, problema: 'Este produto foi apagado.' });
        continue;
      }
      if (ja.has(item.id)) {
        linhas.push({ item, nome: outro.nome, custo: null, problema: 'Um produto não pode estar dentro dele mesmo.' });
        continue;
      }
      const temFicha = ft.fichas.some((f) => f.produtoId === item.id && f.itens.length);
      const unit = temFicha ? calcularFicha(item.id, ft, produtos, ja) : null;
      const c = unit && !unit.incompleta ? unit.custo : outro.custo;
      linhas.push({
        item,
        nome: outro.nome,
        custo: c != null ? Math.round(c * item.qtd * 100) / 100 : null,
        ...(c == null ? { problema: 'Este produto ainda não tem custo nem ficha.' } : {}),
      });
    }
  }
  const outros = Math.max(0, ficha?.outros ?? 0);
  const custo = Math.round(linhas.reduce((a, l) => a + (l.custo ?? 0), 0) + outros);
  const venda = prod?.venda ?? null;
  const taxaPct = Math.max(0, ft.taxa ?? 0);
  const taxa = venda ? Math.round((venda * taxaPct) / 100) : 0;
  const lucro = venda ? venda - custo - taxa : null;
  const meta = ft.meta && ft.meta > 0 && ft.meta < 100 ? ft.meta : 35;
  return {
    linhas,
    custo,
    incompleta: linhas.some((l) => l.custo == null),
    venda,
    taxa,
    lucro,
    margem: venda && lucro != null ? (lucro / venda) * 100 : null,
    cmv: venda ? (custo / venda) * 100 : null,
    sugerido: custo > 0 ? Math.ceil(custo / (meta / 100) / 10) * 10 - 1 : null,
  };
}

/** Por que o produto está sem custo: os itens da receita dele (ou dos lanches dentro dele) que ainda faltam. */
export function faltaParaOCusto(produtoId: string, ft: FichasTecnicas | undefined, produtos: Product[]): string[] {
  if (!ft?.fichas.some((f) => f.produtoId === produtoId && f.itens.length)) return [];
  return [...new Set(calcularFicha(produtoId, ft, produtos).linhas.filter((l) => l.custo == null).map((l) => l.nome))];
}

/** Situação para a cor: bom (dentro da meta), atenção (até 10 pontos acima), custo alto ou prejuízo. */
export function situacao(r: ResultadoFicha, meta = 35): 'sem' | 'falta' | 'bom' | 'atencao' | 'ruim' | 'prejuizo' {
  if (!r.linhas.length || r.venda == null || r.cmv == null) return 'sem';
  if (r.incompleta) return 'falta';
  if (r.lucro != null && r.lucro <= 0) return 'prejuizo';
  if (r.cmv <= meta) return 'bom';
  return r.cmv <= meta + 10 ? 'atencao' : 'ruim';
}

export function novoInsumo(nome = '', embalagem = false): Insumo {
  return embalagem ? { id: newId(), nome, qtd: 100, unidade: 'un', preco: 0, embalagem: true } : { id: newId(), nome, qtd: 1, unidade: 'kg', preco: 0 };
}

/** "1 kg", "100 un", "500 ml": a compra escrita do jeito que se fala. */
export function textoCompra(i: Pick<Insumo, 'qtd' | 'unidade'>): string {
  return `${String(i.qtd).replace('.', ',')} ${i.unidade}`;
}

/** Lê o que veio da nuvem ou do backup, descartando o que não serve. */
export function lerFichas(raw: unknown): FichasTecnicas | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const un = (u: unknown): UnidadeFicha => (UNIDADES_FICHA.includes(u as UnidadeFicha) ? (u as UnidadeFicha) : 'un');
  const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const insumos: Insumo[] = Array.isArray(r.insumos)
    ? r.insumos.flatMap((x) => {
        if (!x || typeof x !== 'object') return [];
        const i = x as Record<string, unknown>;
        if (typeof i.id !== 'string' || typeof i.nome !== 'string') return [];
        return [{ id: i.id, nome: i.nome.slice(0, 80), qtd: Math.max(0, n(i.qtd, 1)), unidade: un(i.unidade), preco: Math.max(0, Math.round(n(i.preco))), ...(n(i.perda) > 0 ? { perda: Math.min(95, n(i.perda)) } : {}), ...(i.embalagem === true ? { embalagem: true } : {}) }];
      })
    : [];
  const fichas: Ficha[] = Array.isArray(r.fichas)
    ? r.fichas.flatMap((x) => {
        if (!x || typeof x !== 'object') return [];
        const f = x as Record<string, unknown>;
        if (typeof f.produtoId !== 'string') return [];
        const itens: ItemFicha[] = Array.isArray(f.itens)
          ? f.itens.flatMap((y) => {
              const it = y as Record<string, unknown>;
              if (!it || typeof it.id !== 'string' || (it.tipo !== 'insumo' && it.tipo !== 'produto')) return [];
              return [{ tipo: it.tipo, id: it.id, qtd: Math.max(0, n(it.qtd)), unidade: un(it.unidade), ...(n(it.rende) > 0 ? { rende: Math.min(100000, n(it.rende)) } : {}) }];
            })
          : [];
        const ign = Array.isArray(f.ignorar) ? f.ignorar.filter((x): x is string => typeof x === 'string').slice(0, 30) : [];
        return [{ produtoId: f.produtoId, itens, ...(n(f.outros) > 0 ? { outros: Math.round(n(f.outros)) } : {}), ...(ign.length ? { ignorar: ign } : {}) }];
      })
    : [];
  return { insumos, fichas, taxa: Math.max(0, Math.min(50, n(r.taxa))), meta: n(r.meta, 35) > 0 && n(r.meta, 35) < 100 ? n(r.meta, 35) : 35 };
}

/**
 * Custo do produto que deve vir da ficha: receita completa = o custo dela (o mesmo número em Produtos, PDV e relatórios).
 * Devolve só os que mudaram. Combo usa a ficha dos lanches dentro dele, então roda até estabilizar.
 */
export function custosDasFichas(ft: FichasTecnicas | undefined, produtos: Product[]): { id: string; custo: number }[] {
  if (!ft?.fichas.length) return [];
  let lista = produtos;
  const mudou = new Map<string, number>();
  for (let volta = 0; volta < 3; volta++) {
    let algum = false;
    for (const f of ft.fichas) {
      if (!f.itens.length) continue;
      const p = lista.find((x) => x.id === f.produtoId);
      if (!p) continue;
      const r = calcularFicha(p.id, ft, lista);
      // receita pela metade (a descrição ainda tem itens sem resposta) não vira o custo do produto
      if (r.incompleta || !(r.custo > 0) || pendentesDaDescricao(p, ft, lista) > 0) continue;
      if (p.custo !== r.custo) {
        mudou.set(p.id, r.custo);
        lista = lista.map((x) => (x.id === p.id ? { ...x, custo: r.custo } : x));
        algum = true;
      }
    }
    if (!algum) break;
  }
  return [...mudou.entries()].map(([id, custo]) => ({ id, custo }));
}
