/**
 * Adicionais do lanche (bacon, cheddar…): uma lista só da loja, quais produtos aceitam e quanto custa cada um
 * (quando ligado a um ingrediente da Ficha técnica). Vale para o catálogo e para o PDV.
 */
import type { Product, AdicionalRestaurante, ExtrasRestaurante, OpcoesItemRestaurante, Settings } from '../types';
import { custoBase, type FichasTecnicas, type UnidadeFicha } from './ficha';
import { newId, norm } from './normalize';

export function restauranteVazio(): ExtrasRestaurante {
  return {
    origem: 'orbitei',
    importadoEm: new Date().toISOString(),
    adicionais: [],
    opcoes: [],
    combos: [],
    monteSeu: [],
    bairros: [],
    entrega: { modo: 'combinar', outroBairro: 'combinar', minimoSoEntrega: true, aviso: '' },
    combine: null,
    funcionamento: null,
    promocao: null,
    fotos: [],
    logo: null,
    destaques: [],
    mensagem: {},
  };
}

export function novoAdicional(nome = '', preco = 0): AdicionalRestaurante {
  return { id: newId(), nome, preco, max: 3, ativo: true, disponivel: true };
}

/** Muda os extras de restaurante, criando-os se a loja ainda não tem. */
export function comRestaurante(s: Settings, fn: (r: ExtrasRestaurante) => ExtrasRestaurante): Settings {
  return { ...s, restaurante: fn(s.restaurante ?? restauranteVazio()) };
}

const semIndef = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export function salvarAdicional(s: Settings, a: AdicionalRestaurante): Settings {
  const limpo = semIndef(a);
  return comRestaurante(s, (r) => ({ ...r, adicionais: r.adicionais.some((x) => x.id === a.id) ? r.adicionais.map((x) => (x.id === a.id ? limpo : x)) : [...r.adicionais, limpo] }));
}

/** Põe o adicional na posição `para` da lista. A ordem da lista é a do catálogo, do PDV e do "Monte o seu". */
export function moverAdicional(s: Settings, id: string, para: number): Settings {
  return comRestaurante(s, (r) => {
    const a = r.adicionais.find((x) => x.id === id);
    if (!a) return r;
    const resto = r.adicionais.filter((x) => x.id !== id);
    const i = Math.max(0, Math.min(resto.length, para));
    return { ...r, adicionais: [...resto.slice(0, i), a, ...resto.slice(i)] };
  });
}

export function apagarAdicional(s: Settings, id: string): Settings {
  return comRestaurante(s, (r) => ({
    ...r,
    adicionais: r.adicionais.filter((a) => a.id !== id),
    opcoes: r.opcoes.map((o) => (o.adicionais ? { ...o, adicionais: o.adicionais.filter((x) => x !== id) } : o)),
    monteSeu: r.monteSeu.map((m) => ({ ...m, adicionais: m.adicionais.filter((x) => x !== id) })),
  }));
}

/** Opções do produto (criadas vazias se ainda não há). */
function opcoesDe(r: ExtrasRestaurante, produtoId: string): OpcoesItemRestaurante {
  return r.opcoes.find((o) => o.produtoId === produtoId) ?? { produtoId, grupos: [], remover: [], usaAdicionais: false };
}

/** Liga/desliga os adicionais num produto. `ids` = só estes (undefined = todos da loja). */
export function definirAdicionaisDoProduto(s: Settings, produtoId: string, usa: boolean, ids?: string[]): Settings {
  return comRestaurante(s, (r) => {
    const o = opcoesDe(r, produtoId);
    const { adicionais: _velho, ...resto } = o;
    void _velho;
    const novo: OpcoesItemRestaurante = { ...resto, usaAdicionais: usa, ...(usa && ids ? { adicionais: ids } : {}) };
    return { ...r, opcoes: r.opcoes.some((x) => x.produtoId === produtoId) ? r.opcoes.map((x) => (x.produtoId === produtoId ? novo : x)) : [...r.opcoes, novo] };
  });
}

/** Os adicionais que este produto aceita hoje (ativos e disponíveis). */
export function adicionaisDoProduto(s: Pick<Settings, 'restaurante'>, produtoId: string, soVendaveis = true): AdicionalRestaurante[] {
  const r = s.restaurante;
  const o = r?.opcoes.find((x) => x.produtoId === produtoId);
  // base do "Monte o seu" (ex.: a batata): os adicionais escolhidos nele
  const monte = r?.monteSeu.find((m) => m.ativo && m.baseId === produtoId);
  // vale a lista do Monte, a mesma que o cliente vê (o produto marcado para "todos" não traz blend para a batata)
  if (r && monte) return r.adicionais.filter((a) => monte.adicionais.includes(a.id) && (!soVendaveis || (a.ativo && a.disponivel && a.nome.trim())));
  if (!r || !o?.usaAdicionais) return [];
  return r.adicionais.filter((a) => (!soVendaveis || (a.ativo && a.disponivel && a.nome.trim())) && (!o.adicionais || o.adicionais.includes(a.id)));
}

/** Onde cada adicional entra: uma coluna por categoria com lanches, mais o "Monte o seu". Bebidas ficam de fora. */
export interface ColunaAdicional {
  id: string;
  nome: string;
  /** vazio na coluna do Monte */
  produtos: string[];
  /** posição em monteSeu */
  monte?: number;
}
export function colunasDosAdicionais(s: Settings, produtos: Product[], categorias: string[]): ColunaAdicional[] {
  const montes = s.restaurante?.monteSeu ?? [];
  const bases = new Set(montes.filter((m) => m.ativo && m.baseId).map((m) => m.baseId!));
  const usa = (id: string) => !!s.restaurante?.opcoes.find((o) => o.produtoId === id)?.usaAdicionais;
  const vendaveis = produtos.filter((p) => p.venda && p.venda > 0 && !bases.has(p.id));
  const cats = [...categorias, ...new Set(vendaveis.map((p) => p.categoria))].filter((c, i, a) => a.indexOf(c) === i);
  const cols = cats.flatMap((c): ColunaAdicional[] => {
    const ps = vendaveis.filter((p) => p.categoria === c);
    if (!ps.length || (!ps.some((p) => usa(p.id)) && !/lanche|burg|hamb|pizza|a[cç]a[ií]|por[cç]|combo|prato|marmit/i.test(c))) return [];
    return [{ id: `c:${c}`, nome: c || 'Sem categoria', produtos: ps.map((p) => p.id) }];
  });
  return [...cols, ...montes.flatMap((m, i) => (m.ativo && m.baseId ? [{ id: `m:${i}`, nome: m.nome || 'Monte o seu', produtos: [], monte: i }] : []))];
}
/** 'sim' em todos os produtos da coluna, 'parte' em alguns, 'nao' em nenhum. */
export function entraNaColuna(s: Settings, ad: string, c: ColunaAdicional): 'sim' | 'parte' | 'nao' {
  if (c.monte != null) return s.restaurante?.monteSeu[c.monte]?.adicionais.includes(ad) ? 'sim' : 'nao';
  const n = c.produtos.filter((id) => { const x = aceitaAdicionais(s, id); return x.usa && (!x.ids || x.ids.includes(ad)); }).length;
  return n === 0 ? 'nao' : n === c.produtos.length ? 'sim' : 'parte';
}
export function porNaColuna(s: Settings, ad: string, c: ColunaAdicional, entra: boolean): Settings {
  const todos = (s.restaurante?.adicionais ?? []).map((a) => a.id);
  const com = (atual: string[]) => (entra ? todos.filter((x) => x === ad || atual.includes(x)) : atual.filter((x) => x !== ad));
  if (c.monte != null) {
    const m = s.restaurante?.monteSeu[c.monte];
    return m ? salvarMonte(s, c.monte, { ...m, adicionais: com(m.adicionais) }) : s;
  }
  return c.produtos.reduce((acc, id) => {
    const x = aceitaAdicionais(acc, id);
    const novo = com(x.usa ? (x.ids ?? todos) : []);
    return definirAdicionaisDoProduto(acc, id, novo.length > 0, novo.length === todos.length ? undefined : novo);
  }, s);
}

export function aceitaAdicionais(s: Pick<Settings, 'restaurante'>, produtoId: string): { usa: boolean; ids?: string[] } {
  const o = s.restaurante?.opcoes.find((x) => x.produtoId === produtoId);
  return { usa: !!o?.usaAdicionais, ...(o?.adicionais ? { ids: o.adicionais } : {}) };
}

/** Custo de uma porção do adicional, pelo ingrediente ligado (centavos). null = sem ligação ou sem preço. */
export function custoAdicional(a: AdicionalRestaurante, ft?: FichasTecnicas): number | null {
  if (!a.insumoId || !ft || !(a.qtd && a.qtd > 0)) return null;
  const ins = ft.insumos.find((i) => i.id === a.insumoId);
  if (!ins) return null;
  const b = custoBase(ins);
  if (b == null) return null;
  const f: Record<UnidadeFicha, number> = { g: 1, kg: 1000, ml: 1, L: 1000, un: 1 };
  return Math.round(b * a.qtd * f[a.unidade ?? 'g'] * 100) / 100;
}

/** Sobra do adicional e a cor: verde (>= 50% do preço), amarelo (sobra pouco) ou vermelho (prejuízo). */
export function lucroAdicional(a: AdicionalRestaurante, ft?: FichasTecnicas) {
  const custo = custoAdicional(a, ft);
  if (custo == null || !(a.preco > 0)) return { custo, sobra: null, pct: null, cor: 'sem' as const };
  const sobra = a.preco - custo;
  const pct = Math.round((sobra / a.preco) * 1000) / 10;
  return { custo, sobra, pct, cor: sobra <= 0 ? ('acabou' as const) : pct < 50 ? ('atencao' as const) : ('ok' as const) };
}

/** Custo por unidade dos adicionais escritos na venda ("Bacon, 2x Cheddar"). O que não tem custo conta zero. */
export const custoDoTexto = (texto: string, s: Pick<Settings, 'restaurante' | 'fichas'>): number => somaDoTexto(texto, s, (a) => custoAdicional(a, s.fichas) ?? 0);
/** Preço por unidade dos adicionais escritos na venda. O que não está na lista conta zero. */
export const precoDoTexto = (texto: string, s: Pick<Settings, 'restaurante'>): number => somaDoTexto(texto, s, (a) => a.preco);
/** O que vem depois do nome do produto: "Smash + Bacon, 2x Ovo" → "Bacon, 2x Ovo". */
export const extraDoNome = (nome: string, produto: string): string => (norm(nome).startsWith(`${norm(produto)} + `) ? nome.slice(nome.indexOf(' + ', Math.max(0, produto.trim().length - 1)) + 3).trim() : '');

function somaDoTexto(texto: string, s: Pick<Settings, 'restaurante'>, valor: (a: AdicionalRestaurante) => number): number {
  const lista = s.restaurante?.adicionais ?? [];
  return texto.split(',').reduce((t, parte) => {
    const m = /^\s*(?:(\d+)\s*x\s+)?(.+?)\s*$/i.exec(parte);
    const a = m && lista.find((x) => norm(x.nome) === norm(m[2]));
    return a ? t + valor(a) * Number(m[1] ?? 1) : t;
  }, 0);
}

/** Ingrediente da Ficha com o mesmo nome do adicional ("Bacon" ↔ "Bacon fatiado"). */
export function insumoParecido(nome: string, ft?: FichasTecnicas) {
  const n = norm(nome).replace(/^(extra|adicional|mais|\+)\s+/, '').trim();
  if (!n || !ft) return undefined;
  return ft.insumos.find((i) => norm(i.nome) === n) ?? ft.insumos.find((i) => norm(i.nome).startsWith(n) || n.startsWith(norm(i.nome)));
}

/** Escolha de adicionais no PDV → texto da venda ("Bacon, 2x Cheddar"), preço e custo a mais por unidade. */
export function escolhaAdicionais(sel: Record<string, number>, lista: AdicionalRestaurante[], ft?: FichasTecnicas) {
  const nomes: string[] = [];
  let preco = 0;
  let custo = 0;
  let semCusto = false;
  for (const a of lista) {
    const q = Math.min(a.max || 1, Math.max(0, Math.round(sel[a.id] ?? 0)));
    if (!q) continue;
    nomes.push(`${q > 1 ? `${q}x ` : ''}${a.nome.trim()}`);
    preco += a.preco * q;
    const c = custoAdicional(a, ft);
    if (c == null) semCusto = true;
    else custo += c * q;
  }
  return { texto: nomes.join(', '), preco, custo: Math.round(custo), semCusto };
}

/** Salva o "Monte o seu" de posição `i` (cria a lista se não há). */
export function salvarMonte(s: Settings, i: number, m: import('../types').MonteSeuRestaurante): Settings {
  const limpo = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as typeof m;
  return comRestaurante(s, (r) => {
    const lista = [...r.monteSeu];
    lista[i] = limpo;
    return { ...r, monteSeu: lista };
  });
}

/** Sugestão de "Monte sua fritas": a batata simples como base e as outras batatas como versões prontas. */
export function sugerirMonteBatata(produtos: import('../types').Product[], ads: AdicionalRestaurante[]): import('../types').MonteSeuRestaurante | null {
  const batatas = produtos.filter((p) => p.venda && p.venda > 0 && /batata|fritas/i.test(norm(p.nome)) && !/combo/i.test(norm(`${p.categoria} ${p.nome}`)));
  if (!batatas.length) return null;
  const base = batatas.find((p) => /^batata(s)? frita(s)?$/.test(norm(p.nome).trim())) ?? [...batatas].sort((a, b) => (a.venda ?? 0) - (b.venda ?? 0))[0];
  return { nome: 'Monte sua fritas', ativo: true, baseId: base.id, adicionais: ads.filter((a) => !/blend|hamb[uú]rguer|carne/i.test(a.nome)).map((a) => a.id), texto: 'Turbine do seu jeito', prontos: batatas.filter((p) => p.id !== base.id).map((p) => p.id) };
}

/**
 * A foto da batata costuma ser posta só no "Monte o seu". O produto sem foto usa a do Monte dele,
 * para ela aparecer em todas as telas (PDV, destaques, Posta Aí), e não só no cartão do Monte.
 */
export function produtosComFoto(produtos: Product[], r: ExtrasRestaurante | undefined): Product[] {
  const m = new Map((r?.monteSeu ?? []).flatMap((x) => (x.baseId && x.foto ? [[x.baseId, x.foto] as const] : [])));
  if (!m.size || !produtos.some((p) => !p.foto && m.has(p.id))) return produtos;
  return produtos.map((p) => (!p.foto && m.has(p.id) ? { ...p, foto: m.get(p.id) } : p));
}
