/**
 * Como o sistema fica guardado na nuvem (Firestore) e como saber o que gravar.
 * Tudo aqui é puro (sem Firebase) para poder ser testado.
 *
 *   acessos/{loja}                 quem pode entrar na loja (dono, equipe, plano)
 *   lojas/{loja}                   nome da lista, categorias, ordem dos produtos e configurações
 *   lojas/{loja}/meta/loja         dados da loja (nome, logo, cores, página da loja)
 *   lojas/{loja}/produtos/{id}     um documento por produto (estoque gravado por incremento)
 *   lojas/{loja}/vendasDia/{dia}   as vendas de um dia, num mapa por id (duas pessoas vendendo não se atrapalham)
 *   lojas/{loja}/lotes/{id}        um documento por lote de compra
 *   lojas/{loja}/{coleção}/{id}    orçamentos, clientes… um documento por item (veja COLECOES)
 *   lojas/{loja}/publico/cardapio  o catálogo que o cliente vê (sem custos)
 *   lojas/{loja}/pedidos/{id}      pedidos feitos pelo catálogo
 *   lojas/{loja}/privado/custos    custo de cada produto (só dono e gerente leem)
 *   lojas/{loja}/privado/config    margem, custos fixos e variáveis, ficha técnica, imposto… (só dono e gerente)
 *   lojas/{loja}/custoVendas/{dia} custo de cada item vendido no dia (só dono e gerente)
 *
 * O caixa vende sem ver custo nem lucro: o que é de custo fica fora dos documentos que ele lê.
 * Lojas de antes guardavam custo no produto, na venda e na raiz ("legado"): o sistema lê dali enquanto
 * o dono ou o gerente não abrem a loja na versão nova, e aí passa tudo para `privado` e limpa o resto.
 *
 * {loja} é o link da loja (orbitei.com.br/{loja}). Cada loja só enxerga a sua parte.
 */
import type { ListState, Lote, Product, Settings, StoreInfo, Venda } from '../types';
import type { Investimento } from '../core/investimento';
import { diaLocal } from '../core/vendas';
import { defaultSettings, defaultStore } from '../core/defaults';
import { lojaEmBranco } from '../core/lojaVazia';

import { LOJA_ID } from '../core/lojaAtual';
export { LOJA_ID, definirLoja } from '../core/lojaAtual';
/** Caminho da loja aberta no banco. */
const raiz = () => ['lojas', LOJA_ID];

/** Listas do sistema que ficam um documento por item na nuvem (o nome é o mesmo campo em Settings). */
export const COLECOES = ['lotes', 'orcamentos', 'clientes', 'caixas', 'contas', 'fontes', 'imagens'] as const;
export type Colecao = (typeof COLECOES)[number];
export interface ItemColecao {
  id: string;
}
// As compras do dia ficam na mesma coleção dos lotes, que só dono e gerente leem, marcadas com `tipo`.
// `itens` vazio: uma aba ainda na versão antiga lê o documento como um lote sem itens, sem quebrar.
const comoDoc = (i: Investimento) => ({ ...i, tipo: 'compra', data: i.dia, itens: [] }) as unknown as ItemColecao;
const ehCompra = (x: ItemColecao) => (x as { tipo?: string }).tipo === 'compra';
const semDoc = (x: ItemColecao): Investimento => {
  const { tipo: _t, data: _d, itens: _i, ...resto } = x as unknown as Investimento & { tipo: string; data: string; itens: unknown[] };
  void [_t, _d, _i];
  return resto;
};
const quandoLote = (l: Lote) => l.aplicadoEm ?? l.data ?? '';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ORDEM: Record<Colecao, (a: any, b: any) => number> = {
  lotes: (a: Lote, b: Lote) => quandoLote(b).localeCompare(quandoLote(a)),
  orcamentos: (a: { numero: number }, b: { numero: number }) => b.numero - a.numero,
  clientes: (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR'),
  caixas: (a: { dia: string }, b: { dia: string }) => b.dia.localeCompare(a.dia),
  contas: (a: { vencimento: string }, b: { vencimento: string }) => a.vencimento.localeCompare(b.vencimento),
  fontes: (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR'),
  imagens: (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id),
};
const colecoesVazias = () => Object.fromEntries(COLECOES.map((c) => [c, new Map()])) as Record<Colecao, Map<string, ItemColecao>>;

/** Partes da configuração que são de custo e margem: ficam em privado/config. */
export const CONFIG_PRIVADA = ['custosFixos', 'custosVariaveis', 'margem', 'rateio', 'perdaPct', 'proLabore', 'fichas', 'regime', 'meiAbertura', 'meiOutras', 'declaracao'] as const;
/** Custo de um produto: c = custo, a = custos adicionais. */
export interface CustoProduto {
  c: number | null;
  a?: number;
}
/** O que só dono e gerente leem. */
export interface Privado {
  custos: Record<string, CustoProduto>;
  config: Record<string, unknown>;
  /** dia → venda → custo de cada item (na ordem dos itens; null = sem custo) */
  vendas: Map<string, Record<string, (number | null)[]>>;
}
/** Custo que ainda está nos documentos antigos (produto, venda, raiz). */
export type Legado = Privado;
const legadoVazio = (): Legado => ({ custos: {}, config: {}, vendas: new Map() });
const temLegado = (l: Legado) => Object.keys(l.custos).length > 0 || Object.keys(l.config).length > 0 || l.vendas.size > 0;
export { temLegado };

export interface Raiz {
  nome: string;
  categorias: string[];
  /** ids dos produtos na ordem da lista */
  ordem: string[];
  /** configurações sem as vendas e os lotes (que ficam em documentos próprios) */
  config: Omit<Settings, 'vendas' | 'investimentos' | Colecao>;
}

/** O retrato da nuvem (ou do sistema, no mesmo formato). */
export interface Nuvem {
  raiz: Raiz | null;
  loja: StoreInfo | null;
  produtos: Map<string, Product>;
  /** dia (AAAA-MM-DD) → vendas daquele dia, por id */
  dias: Map<string, Record<string, Venda>>;
  /** lotes, orçamentos, clientes…: um documento por item */
  col: Record<Colecao, Map<string, ItemColecao>>;
  /** custos e margens (só dono e gerente); null = este papel não lê (caixa) */
  privado: Privado | null;
  /** custo ainda nos documentos antigos (lido da nuvem; o dono/gerente passa para `privado`) */
  legado: Legado;
}

export interface Estado {
  lista: ListState;
  loja: StoreInfo;
  config: Settings;
}

/** Marcadores trocados pelo Firebase na hora de gravar. */
export type Valor = unknown;
export const INC = '__inc';
export const DEL = '__del';
/** Acrescenta itens numa lista sem tocar nos que outro aparelho pôs lá (arrayUnion). */
export const UNI = '__uni';
export const inc = (n: number) => ({ [INC]: n });
export const del = () => ({ [DEL]: true });
export const uni = (itens: unknown[]) => ({ [UNI]: itens });

/** Uma gravação: documento inteiro (sem `campos`), só alguns campos (com `campos`) ou exclusão. */
export interface Op {
  caminho: string[];
  dados?: Record<string, Valor>;
  /** caminhos dos campos que são substituídos; o resto do documento fica como está */
  campos?: string[][];
  apagar?: true;
}

export const nuvemVazia = (gestor = true): Nuvem => ({ raiz: null, loja: null, produtos: new Map(), dias: new Map(), col: colecoesVazias(), privado: gestor ? { custos: {}, config: {}, vendas: new Map() } : null, legado: legadoVazio() });

// ---------- custo fora dos documentos que a equipe toda lê ----------

/** Produto sem custo (o que vai em produtos/{id}). */
export function produtoSemCusto(p: Product): Product {
  const { custo: _c, custosAdicionais: _a, ...resto } = p as Product & Record<string, unknown>;
  void _c;
  void _a;
  return resto as unknown as Product;
}
const custoDe = (p: Partial<Product>): CustoProduto | null => (p.custo === undefined && p.custosAdicionais === undefined ? null : { c: p.custo ?? null, ...(p.custosAdicionais ? { a: p.custosAdicionais } : {}) });
/** Venda sem o custo dos itens (o que vai em vendasDia). */
export function vendaSemCusto(v: Venda): Venda {
  return { ...v, itens: v.itens.map((i) => {
    const { custo: _c, ...r } = i as typeof i & Record<string, unknown>;
    void _c;
    return r as unknown as typeof i;
  }) };
}
const custosDaVenda = (v: Venda) => (v.itens.some((i) => (i as { custo?: unknown }).custo !== undefined) ? v.itens.map((i) => (i.custo ?? null) as number | null) : null);
function configSemPrivado(c: Record<string, unknown>): { config: Record<string, unknown>; privado: Record<string, unknown> } {
  const config = { ...c };
  const privado: Record<string, unknown> = {};
  for (const k of CONFIG_PRIVADA) {
    if (k in config) {
      if (config[k] !== undefined) privado[k] = config[k];
      delete config[k];
    }
  }
  return { config, privado };
}

/** Tira o custo dos documentos que vieram da nuvem e guarda em `legado` (lojas de antes). */
export function separarLegado(n: Nuvem): Nuvem {
  const legado: Legado = { custos: { ...n.legado.custos }, config: { ...n.legado.config }, vendas: new Map(n.legado.vendas) };
  let mudou = false;
  let produtos = n.produtos;
  for (const [id, p] of n.produtos) {
    const c = custoDe(p);
    if (!c) continue;
    if (produtos === n.produtos) produtos = new Map(n.produtos);
    produtos.set(id, produtoSemCusto(p));
    legado.custos[id] = c;
    mudou = true;
  }
  let raiz = n.raiz;
  if (raiz?.config) {
    const { config, privado } = configSemPrivado(raiz.config as unknown as Record<string, unknown>);
    if (Object.keys(privado).length) {
      raiz = { ...raiz, config: config as unknown as Raiz['config'] };
      Object.assign(legado.config, privado);
      mudou = true;
    }
  }
  let dias = n.dias;
  for (const [d, mapa] of n.dias) {
    for (const [id, v] of Object.entries(mapa)) {
      const cs = custosDaVenda(v);
      if (!cs) continue;
      if (dias === n.dias) dias = new Map(n.dias);
      const m = { ...(dias.get(d) ?? {}) };
      m[id] = vendaSemCusto(v);
      dias.set(d, m);
      legado.vendas.set(d, { ...(legado.vendas.get(d) ?? {}), [id]: cs });
      mudou = true;
    }
  }
  return mudou ? { ...n, produtos, raiz, dias, legado } : n;
}

/** Gravações que passam o legado para `privado` já confirmado e limpam os documentos antigos (só dono/gerente). */
export function limparLegado(n: Nuvem, confirmado: Privado | null = n.privado): Op[] {
  // `confirmado` é o que o SERVIDOR já disse que tem; o que só está na fila deste aparelho não conta
  const p = confirmado;
  if (!p || !temLegado(n.legado)) return [];
  const ops: Op[] = [];
  for (const [id, c] of Object.entries(n.legado.custos)) {
    // só limpa o produto quando o custo dele já está em privado (ou não havia custo para guardar)
    const passou = !!p.custos[id] || (c.c == null && !c.a);
    if (passou && n.produtos.has(id)) ops.push({ caminho: caminho('produtos', id), dados: { custo: del(), custosAdicionais: del() }, campos: [['custo'], ['custosAdicionais']] });
  }
  const cfgOk = Object.keys(n.legado.config).length && Object.keys(n.legado.config).every((k) => k in p.config);
  if (cfgOk && n.raiz) {
    const chaves = Object.keys(n.legado.config);
    ops.push({ caminho: raiz(), dados: { config: Object.fromEntries(chaves.map((k) => [k, del()])) }, campos: chaves.map((k) => ['config', k]) });
  }
  for (const [d, mapa] of n.legado.vendas) {
    const conf = p.vendas.get(d) ?? {};
    const ids = Object.keys(mapa).filter((id) => conf[id] && n.dias.get(d)?.[id]);
    if (ids.length) ops.push({ caminho: caminho('vendasDia', d), dados: { dia: d, v: Object.fromEntries(ids.map((id) => [id, n.dias.get(d)![id]])) }, campos: [['dia'], ...ids.map((id) => ['v', id])] });
  }
  return ops;
}

/** O legado que as gravações `ops` limparam (para a base não reescrever o que já saiu). */
export function semLegadoLimpo(n: Nuvem, ops: Op[]): Nuvem {
  if (!ops.length) return n;
  const legado: Legado = { custos: { ...n.legado.custos }, config: { ...n.legado.config }, vendas: new Map(n.legado.vendas) };
  for (const op of ops) {
    const [, , col, id] = op.caminho;
    if (op.caminho.length === 2 && op.campos?.some((c) => c[0] === 'config' && CONFIG_PRIVADA.includes(c[1] as (typeof CONFIG_PRIVADA)[number]))) legado.config = {};
    else if (col === 'produtos' && op.dados && DEL in ((op.dados.custo ?? {}) as object)) delete legado.custos[id];
    else if (col === 'vendasDia') {
      const m = { ...(legado.vendas.get(id) ?? {}) };
      for (const vid of Object.keys((op.dados?.v ?? {}) as object)) delete m[vid];
      if (Object.keys(m).length) legado.vendas.set(id, m);
      else legado.vendas.delete(id);
    }
  }
  return { ...n, legado };
}

/** Comparação profunda que não liga para a ordem das chaves nem para campos `undefined`. */
export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == b;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !igual(v, b.get(k))) return false;
    return true;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => igual(x, bb[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ka = Object.keys(ao).filter((k) => ao[k] !== undefined);
  const kb = Object.keys(bo).filter((k) => bo[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => igual(ao[k], bo[k]));
}

/** Tira `undefined` (o Firestore não guarda) para que o que sai seja igual ao que volta. */
export function limpo<T>(v: T): T {
  if (Array.isArray(v)) return v.map(limpo) as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) o[k] = limpo(x);
    return o as T;
  }
  return v;
}

const arred = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Divide o estado do sistema no formato da nuvem. `gestor` (dono/gerente) leva os custos para `privado`;
 * o caixa não tem `privado` (não lê nem grava custo).
 */
export function dividir(e: Estado, gestor = true): Nuvem {
  const { vendas, ...resto } = e.config;
  void resto;
  const { config, privado: cfgPriv } = configSemPrivado(stripConfig(e.config) as unknown as Record<string, unknown>);
  const dias = new Map<string, Record<string, Venda>>();
  const custosVendas = new Map<string, Record<string, (number | null)[]>>();
  for (const v of vendas ?? []) {
    const d = diaLocal(v.quando);
    if (!dias.has(d)) dias.set(d, {});
    dias.get(d)![v.id] = limpo(vendaSemCusto(v));
    if (gestor) {
      const cs = v.itens.map((i) => i.custo ?? null);
      if (cs.some((x) => x != null)) custosVendas.set(d, { ...(custosVendas.get(d) ?? {}), [v.id]: cs });
    }
  }
  const custos: Record<string, CustoProduto> = {};
  if (gestor) for (const p of e.lista.produtos) if (p.custo != null || p.custosAdicionais) custos[p.id] = limpo({ c: p.custo ?? null, ...(p.custosAdicionais ? { a: p.custosAdicionais } : {}) });
  return {
    raiz: limpo({ nome: e.lista.nome, categorias: e.lista.categorias, ordem: e.lista.produtos.map((p) => p.id), config: config as unknown as Raiz['config'] }),
    loja: limpo(e.loja),
    produtos: new Map(e.lista.produtos.map((p) => [p.id, limpo(produtoSemCusto(p))])),
    dias,
    col: Object.fromEntries(COLECOES.map((c) => [c, new Map([...((e.config[c] ?? []) as ItemColecao[]), ...(c === 'lotes' ? (e.config.investimentos ?? []).map(comoDoc) : [])].map((x) => [x.id, limpo(x)]))])) as Nuvem['col'],
    privado: gestor ? { custos, config: limpo(cfgPriv), vendas: custosVendas } : null,
    legado: legadoVazio(),
  };
}

/** Põe nas vendas o custo de cada item que veio de custoVendas (o que já está na venda antiga fica). */
export const juntarCustos = (vendas: Venda[], custos?: Record<string, (number | null)[]>): Venda[] => vendas.map((v) => ({ ...v, itens: v.itens.map((i, k) => ({ ...i, custo: custos?.[v.id]?.[k] ?? i.custo ?? null })) }));

/** Compara dois retratos sem olhar o legado (que só existe do lado da nuvem). */
export const mesmoRetrato = (a: Nuvem, b: Nuvem) => igual({ ...a, legado: null }, { ...b, legado: null });

/** Junta o retrato da nuvem de volta no estado do sistema. `base` dá o que falta (nuvem ainda vazia). */
export function juntar(n: Nuvem, base: Estado): Estado {
  const pos = new Map((n.raiz?.ordem ?? []).map((id, i) => [id, i]));
  const custoP = (id: string): CustoProduto | undefined => n.privado?.custos[id] ?? n.legado.custos[id];
  const custoV = (d: string, id: string) => n.privado?.vendas.get(d)?.[id] ?? n.legado.vendas.get(d)?.[id];
  const produtos = [...n.produtos.values()]
    .map((p) => {
      const c = custoP(p.id);
      return { ...p, custo: c ? c.c : (p.custo ?? null), custosAdicionais: c?.a ?? p.custosAdicionais ?? 0 };
    })
    .map((p) => (p.estoque != null ? { ...p, estoque: arred(p.estoque) } : p))
    .sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const vendas = [...n.dias.entries()]
    .flatMap(([d, m]) => Object.values(m).map((v) => {
      const cs = custoV(d, v.id);
      return { ...v, itens: v.itens.map((i, k) => ({ ...i, custo: cs ? (cs[k] ?? null) : (i.custo ?? null) })) };
    }))
    .sort((a, b) => b.quando.localeCompare(a.quando));
  const listas: Partial<Settings> = {};
  const compras = [...n.col.lotes.values()].filter(ehCompra).map(semDoc).sort((a, b) => b.dia.localeCompare(a.dia) || b.lancado.localeCompare(a.lancado));
  if (compras.length) listas.investimentos = compras;
  for (const c of COLECOES) {
    const arr = [...n.col[c].values()].filter((x) => c !== 'lotes' || !ehCompra(x)).sort(ORDEM[c]);
    if (arr.length) (listas as Record<string, unknown>)[c] = arr;
  }
  // custo e margem: o que está em privado; senão o legado; senão o padrão. Nunca o que está na tela:
  // ao trocar de loja a tela ainda é da loja anterior, e a ficha de uma iria parar na outra.
  const fonte = defaultSettings() as unknown as Record<string, unknown>;
  const padraoPriv = Object.fromEntries(CONFIG_PRIVADA.map((k) => [k, fonte[k]]).filter(([, v]) => v !== undefined));
  const priv = n.privado ? { ...n.legado.config, ...n.privado.config } : n.legado.config;
  // a nuvem já tem esta loja: o que falta nela é o padrão, nunca o que está na tela (pode ser de outra loja)
  const config = (n.raiz ? { ...padraoPriv, ...priv, ...(n.raiz.config ?? stripConfig(defaultSettings())) } : { ...stripConfig(base.config), ...priv }) as Settings;
  return {
    lista: { nome: n.raiz?.nome ?? base.lista.nome, categorias: n.raiz?.categorias ?? base.lista.categorias, produtos },
    loja: n.loja ?? (n.raiz ? defaultStore() : base.loja),
    config: { ...config, ...(vendas.length ? { vendas } : {}), ...listas },
  };
}

function stripConfig(c: Settings): Raiz['config'] {
  const resto: Record<string, unknown> = { ...c };
  delete resto.vendas;
  delete resto.investimentos;
  for (const k of COLECOES) delete resto[k];
  return resto as Raiz['config'];
}

const caminho = (...p: string[]) => [...raiz(), ...p];

/** Diferença de um produto: só os campos que mudaram; estoque como incremento. */
function opProduto(antes: Product | undefined, agora: Product): Op | null {
  if (!antes) return { caminho: caminho('produtos', agora.id), dados: agora as unknown as Record<string, Valor> };
  if (igual(antes, agora)) return null;
  const dados: Record<string, Valor> = {};
  const chaves = new Set([...Object.keys(antes), ...Object.keys(agora)]);
  for (const k of chaves) {
    const a = (antes as unknown as Record<string, unknown>)[k];
    const b = (agora as unknown as Record<string, unknown>)[k];
    if (igual(a, b)) continue;
    if (k === 'estoque' && typeof a === 'number' && typeof b === 'number') dados[k] = inc(arred(b - a));
    else dados[k] = b === undefined ? del() : b;
  }
  return { caminho: caminho('produtos', agora.id), dados, campos: Object.keys(dados).map((k) => [k]) };
}

/** Só as chaves que mudaram; a que sumiu vira "apagar campo". Com `listas`, itens novos no fim de uma lista vão como acréscimo. */
function camposMudados(a: Record<string, unknown>, b: Record<string, unknown>, listas = false): Record<string, Valor> {
  const r: Record<string, Valor> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k];
    const y = b[k];
    if (igual(x, y)) continue;
    if (y === undefined) r[k] = del();
    else if (listas && Array.isArray(x) && Array.isArray(y) && y.length > x.length && x.every((i, n) => igual(i, y[n])) && y.slice(x.length).every((i) => !!i && typeof i === 'object' && 'id' in i)) r[k] = uni(y.slice(x.length));
    else r[k] = y;
  }
  return r;
}

/** O que gravar para a nuvem passar de `antes` para `agora`. */
export function planejarEscritas(antes: Nuvem, agora: Nuvem): Op[] {
  const ops: Op[] = [];

  if (agora.raiz && !igual(antes.raiz, agora.raiz)) {
    if (!antes.raiz) ops.push({ caminho: raiz(), dados: agora.raiz as unknown as Record<string, Valor> });
    else {
      const dados: Record<string, Valor> = {};
      const campos: string[][] = [];
      for (const k of ['nome', 'categorias', 'ordem'] as const)
        if (!igual(antes.raiz[k], agora.raiz[k])) {
          dados[k] = agora.raiz[k];
          campos.push([k]);
        }
      // configurações: só as que mudaram, para dois aparelhos não apagarem a mudança um do outro
      // (e a margem que ainda mora na raiz de lojas de antes fica como está)
      const mud = camposMudados((antes.raiz.config ?? {}) as unknown as Record<string, unknown>, (agora.raiz.config ?? {}) as unknown as Record<string, unknown>);
      if (Object.keys(mud).length) {
        dados.config = mud;
        for (const k of Object.keys(mud)) campos.push(['config', k]);
      }
      if (campos.length) ops.push({ caminho: raiz(), dados, campos });
    }
  }
  // cadastro em branco nunca sobe para uma loja que já existe (apagaria nome, logo e WhatsApp do catálogo)
  if (agora.loja && !igual(antes.loja, agora.loja) && !(antes.raiz && lojaEmBranco(agora.loja))) ops.push({ caminho: caminho('meta', 'loja'), dados: agora.loja as unknown as Record<string, Valor> });

  for (const p of agora.produtos.values()) {
    const op = opProduto(antes.produtos.get(p.id), p);
    if (op) ops.push(op);
  }
  for (const id of antes.produtos.keys()) if (!agora.produtos.has(id)) ops.push({ caminho: caminho('produtos', id), apagar: true });

  const dias = new Set([...antes.dias.keys(), ...agora.dias.keys()]);
  for (const d of [...dias].sort()) {
    const a = antes.dias.get(d) ?? {};
    const b = agora.dias.get(d) ?? {};
    const mapa: Record<string, Valor> = {};
    const leg = antes.legado.vendas.get(d) ?? {};
    for (const [id, v] of Object.entries(b)) {
      if (igual(a[id], v)) continue;
      // venda de antes (com custo no item): regravar não apaga o custo (a limpeza é à parte)
      const cs = leg[id];
      mapa[id] = cs ? { ...v, itens: v.itens.map((i, k) => ({ ...i, custo: cs[k] ?? null })) } : v;
    }
    for (const id of Object.keys(a)) if (!(id in b)) mapa[id] = del();
    const ids = Object.keys(mapa);
    if (ids.length) ops.push({ caminho: caminho('vendasDia', d), dados: { dia: d, v: mapa }, campos: [['dia'], ...ids.map((id) => ['v', id])] });
  }

  for (const c of COLECOES) {
    const a = antes.col[c];
    const b = agora.col[c];
    for (const x of b.values()) {
      const velho = a.get(x.id);
      if (igual(velho, x)) continue;
      if (!velho) {
        ops.push({ caminho: caminho(c, x.id), dados: x as unknown as Record<string, Valor> });
        continue;
      }
      // documento que já existe: só os campos que mudaram; sangria e pagamento novos são acrescentados à lista
      const mud = camposMudados(velho as unknown as Record<string, unknown>, x as unknown as Record<string, unknown>, true);
      // contas levam sempre o tipo: as regras conferem por ele se o caixa pode gravar
      if (c === 'contas') mud.tipo = (x as unknown as Record<string, unknown>).tipo;
      ops.push({ caminho: caminho(c, x.id), dados: mud, campos: Object.keys(mud).map((k) => [k]) });
    }
    for (const id of a.keys()) if (!b.has(id)) ops.push({ caminho: caminho(c, id), apagar: true });
  }

  // custos e margens (só dono e gerente)
  if (antes.privado && agora.privado) {
    const pa = antes.privado;
    const pb = agora.privado;
    const mud: Record<string, Valor> = {};
    for (const [id, c] of Object.entries(pb.custos)) if (!igual(pa.custos[id], c)) mud[id] = c;
    for (const id of Object.keys(pa.custos)) if (!(id in pb.custos)) mud[id] = del();
    if (Object.keys(mud).length) ops.push({ caminho: caminho('privado', 'custos'), dados: { p: mud }, campos: Object.keys(mud).map((id) => ['p', id]) });
    if (!igual(pa.config, pb.config)) ops.push({ caminho: caminho('privado', 'config'), dados: { config: pb.config } });
    const diasP = new Set([...pa.vendas.keys(), ...pb.vendas.keys()]);
    for (const d of [...diasP].sort()) {
      const a = pa.vendas.get(d) ?? {};
      const b = pb.vendas.get(d) ?? {};
      const m: Record<string, Valor> = {};
      for (const [id, cs] of Object.entries(b)) if (!igual(a[id], cs)) m[id] = cs;
      for (const id of Object.keys(a)) if (!(id in b)) m[id] = del();
      const ids = Object.keys(m);
      if (ids.length) ops.push({ caminho: caminho('custoVendas', d), dados: { dia: d, v: m }, campos: [['dia'], ...ids.map((id) => ['v', id])] });
    }
  }

  return ops;
}

/** Como o arrayUnion do Firestore: acrescenta só o que ainda não está na lista. */
export function juntarLista(atual: unknown, novos: unknown[]): unknown[] {
  const l = Array.isArray(atual) ? [...atual] : [];
  for (const x of novos) if (!l.some((y) => igual(x, y))) l.push(x);
  return l;
}

/** Aplica as gravações num retrato (o que a nuvem terá depois delas). Usado para seguir em frente sem esperar a resposta. */
export function aplicarOps(n: Nuvem, ops: Op[]): Nuvem {
  const r: Nuvem = {
    raiz: n.raiz,
    loja: n.loja,
    produtos: new Map(n.produtos),
    dias: new Map(n.dias),
    col: Object.fromEntries(COLECOES.map((c) => [c, new Map(n.col[c])])) as Nuvem['col'],
    privado: n.privado ? { custos: { ...n.privado.custos }, config: n.privado.config, vendas: new Map(n.privado.vendas) } : null,
    legado: n.legado,
  };
  const val = (atual: unknown, novo: unknown) => {
    if (novo && typeof novo === 'object' && INC in novo) return arred(((typeof atual === 'number' ? atual : 0) as number) + (novo as Record<string, number>)[INC]);
    if (novo && typeof novo === 'object' && DEL in novo) return undefined;
    if (novo && typeof novo === 'object' && UNI in novo) return juntarLista(atual, (novo as Record<string, unknown[]>)[UNI]);
    return novo;
  };
  for (const op of ops) {
    const [, , col, id] = op.caminho;
    if (op.caminho.length === 2) {
      if (!op.campos) r.raiz = op.dados as unknown as Raiz;
      else {
        const { config, ...resto } = op.dados as Record<string, unknown>;
        const x = { ...r.raiz, ...resto } as Record<string, unknown>;
        if (config !== undefined) {
          // inteira (['config']) ou só as chaves que mudaram (['config', k])
          const c = (op.campos.some((f) => f.length === 1 && f[0] === 'config') ? {} : { ...((r.raiz?.config ?? {}) as object) }) as Record<string, unknown>;
          for (const [k, v] of Object.entries(config as Record<string, unknown>)) {
            const y = val(c[k], v);
            if (y === undefined) delete c[k];
            else c[k] = y;
          }
          x.config = c;
        }
        r.raiz = x as unknown as Raiz;
      }
    } else if (col === 'meta') {
      r.loja = op.dados as unknown as StoreInfo;
    } else if (col === 'produtos') {
      if (op.apagar) r.produtos.delete(id);
      else {
        const atual = (op.campos ? { ...r.produtos.get(id) } : {}) as Record<string, unknown>;
        for (const [k, v] of Object.entries(op.dados!)) atual[k] = val(atual[k], v);
        r.produtos.set(id, limpo(atual) as unknown as Product);
      }
    } else if (col === 'vendasDia') {
      const dia = { ...(r.dias.get(id) ?? {}) };
      for (const [vid, v] of Object.entries((op.dados!.v ?? {}) as Record<string, unknown>)) {
        const x = val(undefined, v);
        if (x === undefined) delete dia[vid];
        else dia[vid] = x as Venda;
      }
      if (Object.keys(dia).length) r.dias.set(id, dia);
      else r.dias.delete(id);
    } else if ((COLECOES as readonly string[]).includes(col)) {
      const m = r.col[col as Colecao];
      if (op.apagar) m.delete(id);
      else if (!op.campos) m.set(id, op.dados as unknown as ItemColecao);
      else {
        const x = { ...(m.get(id) as unknown as Record<string, unknown>) };
        for (const [k, v] of Object.entries(op.dados!)) x[k] = val(x[k], v);
        m.set(id, limpo({ ...x, id }) as unknown as ItemColecao);
      }
    } else if (col === 'privado' && r.privado) {
      if (id === 'custos') {
        for (const [pid, c] of Object.entries((op.dados?.p ?? {}) as Record<string, unknown>)) {
          const x = val(undefined, c);
          if (x === undefined) delete r.privado.custos[pid];
          else r.privado.custos[pid] = x as CustoProduto;
        }
      } else if (id === 'config') r.privado.config = ((op.dados?.config ?? {}) as Record<string, unknown>);
    } else if (col === 'custoVendas' && r.privado) {
      const dia = { ...(r.privado.vendas.get(id) ?? {}) };
      for (const [vid, cs] of Object.entries((op.dados?.v ?? {}) as Record<string, unknown>)) {
        const x = val(undefined, cs);
        if (x === undefined) delete dia[vid];
        else dia[vid] = x as (number | null)[];
      }
      if (Object.keys(dia).length) r.privado.vendas.set(id, dia);
      else r.privado.vendas.delete(id);
    }
  }
  // o que foi regravado com custo (legado) volta a ficar separado
  return separarLegado(r);
}

/** Dia mais antigo de vendas que o sistema acompanha ao vivo (um ano: ~365 leituras ao abrir, bem dentro do grátis). */
export function inicioJanela(hoje = new Date(), dias = 366): string {
  const d = new Date(hoje);
  d.setDate(d.getDate() - dias);
  return diaLocal(d);
}

/** Separa as gravações em lotes de até 450 (o limite do Firestore é 500). */
export function emLotes<T>(ops: T[], tam = 450): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < ops.length; i += tam) r.push(ops.slice(i, i + tam));
  return r;
}

/** Partes de custo que só dono e gerente ouvem. */
export const PARTES_PRIVADAS = ['privCustos', 'privConfig', 'privVendas'] as const;
/** Coleções que só dono e gerente leem (compras e orçamentos têm custo). */
export const COLECOES_GESTOR: readonly Colecao[] = ['lotes', 'orcamentos'];

/** Junta no retrato uma parte que chegou da nuvem, separando o custo que ainda estiver nos documentos antigos. */
export function receberParte(n: Nuvem, parte: string, valor: unknown): Nuvem {
  if (parte === 'privCustos' || parte === 'privConfig' || parte === 'privVendas') {
    const p = n.privado ?? { custos: {}, config: {}, vendas: new Map() };
    const v = valor as Record<string, unknown> | Map<string, Record<string, (number | null)[]>> | null;
    const novo: Privado =
      parte === 'privCustos'
        ? { ...p, custos: ((v as Record<string, unknown> | null)?.p ?? {}) as Record<string, CustoProduto> }
        : parte === 'privConfig'
          ? { ...p, config: ((v as Record<string, unknown> | null)?.config ?? {}) as Record<string, unknown> }
          : { ...p, vendas: (v as Map<string, Record<string, (number | null)[]>>) ?? new Map() };
    return { ...n, privado: novo };
  }
  if ((COLECOES as readonly string[]).includes(parte)) return { ...n, col: { ...n.col, [parte]: valor as Map<string, ItemColecao> } };
  // a parte nova substitui a antiga: o legado dela é recalculado do zero
  const legado: Legado = { ...n.legado };
  if (parte === 'produtos') legado.custos = {};
  if (parte === 'raiz') legado.config = {};
  if (parte === 'dias') legado.vendas = new Map();
  return separarLegado({ ...n, [parte]: valor, legado } as Nuvem);
}
