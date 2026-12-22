import type { Product, Settings, Venda, VendaItem } from '../types';
import { marginFraction, totals } from './pricing';
import { qtdNoProduto, unidadeDeVenda } from './vendas';
import { newId } from './normalize';

/**
 * iFood lançado à mão: a loja digita o que vendeu no iFood (o Orbitei não se conecta ao iFood).
 * Cada produto pode ter o seu preço no iFood, e o sistema diz se esse preço paga a comissão.
 */
export type PlanoIfood = 'basico' | 'entrega';

export interface ConfigIfood {
  plano: PlanoIfood;
  /** comissão do iFood, em % do pedido */
  comissao: number;
  /** taxa do pagamento pelo app, em % (só nos pedidos pagos no app) */
  taxaOnline: number;
  /** quantos % dos pedidos o cliente paga pelo app (o resto, na entrega) */
  pagoNoApp: number;
  /** mensalidade em centavos, cobrada quando o iFood passa do limite no mês */
  mensalidade: number;
  /** limite do mês, em centavos, a partir do qual cobra a mensalidade */
  limiteMensalidade: number;
  /** a comissão também incide sobre a taxa de entrega cobrada do cliente (mesmo com entrega própria) */
  comissaoNaEntrega?: boolean;
}

/** Valores públicos dos planos (dez/2026); a loja ajusta se o contrato dela for diferente. */
export const PLANOS_IFOOD: Record<PlanoIfood, { nome: string; texto: string; cfg: ConfigIfood }> = {
  basico: { nome: 'Básico', texto: 'Você entrega', cfg: { plano: 'basico', comissao: 12, taxaOnline: 3.2, pagoNoApp: 100, mensalidade: 11000, limiteMensalidade: 180000, comissaoNaEntrega: true } },
  entrega: { nome: 'Entrega', texto: 'O iFood entrega', cfg: { plano: 'entrega', comissao: 23, taxaOnline: 3.2, pagoNoApp: 100, mensalidade: 15000, limiteMensalidade: 180000, comissaoNaEntrega: true } },
};

const n = (v: unknown, padrao: number, min = 0, max = 100) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao);

export function ifoodDe(raw: unknown): ConfigIfood | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const plano: PlanoIfood = r.plano === 'entrega' ? 'entrega' : 'basico';
  const p = PLANOS_IFOOD[plano].cfg;
  return {
    plano,
    comissao: n(r.comissao, p.comissao, 0, 60),
    taxaOnline: n(r.taxaOnline, p.taxaOnline, 0, 15),
    pagoNoApp: n(r.pagoNoApp, p.pagoNoApp),
    mensalidade: Math.round(n(r.mensalidade, p.mensalidade, 0, 1e7)),
    limiteMensalidade: Math.round(n(r.limiteMensalidade, p.limiteMensalidade, 0, 1e9)),
    comissaoNaEntrega: r.comissaoNaEntrega !== false,
  };
}

export const ifoodDaLoja = (s: Pick<Settings, 'ifood'>): ConfigIfood => s.ifood ?? PLANOS_IFOOD.basico.cfg;

/** Quanto o iFood fica de cada pedido, em % (comissão + taxa do app na parte paga pelo app). */
export function descontoIfoodPct(c: ConfigIfood): number {
  return Math.round((c.comissao + (c.taxaOnline * c.pagoNoApp) / 100) * 100) / 100;
}

/** Preço do produto no iFood (o próprio, ou o do balcão quando não tem). */
export const precoNoIfood = (p: Pick<Product, 'precoIfood' | 'venda'>): number | null => (p.precoIfood && p.precoIfood > 0 ? p.precoIfood : p.venda);

export type EstadoIfood = 'bom' | 'baixo' | 'prejuizo' | 'semCusto' | 'semPreco';

export interface AvaliacaoIfood {
  preco: number | null;
  /** o que o iFood fica (comissão + taxa do app) */
  ifood: number;
  /** impostos e outros custos variáveis da Precificação */
  outros: number;
  custo: number | null;
  /** o que sobra para a loja depois de tudo (antes das despesas fixas) */
  sobra: number | null;
  sobraPct: number | null;
  /** sobra do mesmo produto no balcão, em % */
  sobraBalcaoPct: number | null;
  /** preço que mantém no iFood a mesma margem desejada da loja */
  sugerido: number | null;
  estado: EstadoIfood;
}

/** Arredonda para cima em ,90 (R$ 23,37 → R$ 23,90): jeito comum de preço em cardápio. */
export function precoRedondo(cents: number): number {
  const reais = Math.ceil(cents / 100 - 0.9) + 0.9;
  return Math.round(Math.max(reais, 0.9) * 100);
}

/**
 * Avalia o preço do produto no iFood: depois da comissão, da taxa do app e dos impostos,
 * quanto sobra — e qual preço manteria a margem desejada da loja (a de Precificação, sem as despesas fixas).
 */
export function avaliarIfood(p: Product, s: Settings): AvaliacaoIfood {
  const c = ifoodDaLoja(s);
  const pct = descontoIfoodPct(c) / 100;
  const t = totals(s);
  const varPct = t.variaveisPct / 100;
  const preco = precoNoIfood(p);
  const custo = p.custo != null ? p.custo + (p.custosAdicionais || 0) : null;
  const margem = marginFraction(s.margem)?.toNumber() ?? 0.3;
  const denom = 1 - pct - varPct - margem;
  const sugerido = custo != null && custo > 0 && denom > 0.05 ? precoRedondo(custo / denom) : null;
  if (preco == null || preco <= 0) return { preco: null, ifood: 0, outros: 0, custo, sobra: null, sobraPct: null, sobraBalcaoPct: null, sugerido, estado: 'semPreco' };
  const ifood = Math.round(preco * pct);
  const outros = Math.round(preco * varPct);
  const balcao = p.venda && p.venda > 0 && custo != null ? Math.round(((p.venda - Math.round(p.venda * varPct) - custo) / p.venda) * 1000) / 10 : null;
  if (custo == null || custo <= 0) return { preco, ifood, outros, custo: null, sobra: null, sobraPct: null, sobraBalcaoPct: null, sugerido: null, estado: 'semCusto' };
  const sobra = preco - ifood - outros - custo;
  const sobraPct = Math.round((sobra / preco) * 1000) / 10;
  // bom: guarda pelo menos 80% da margem desejada; baixo: sobra algo; prejuízo: não paga o custo
  const estado: EstadoIfood = sobra <= 0 ? 'prejuizo' : sobraPct >= margem * 100 * 0.8 ? 'bom' : 'baixo';
  return { preco, ifood, outros, custo, sobra, sobraPct, sobraBalcaoPct: balcao, sugerido, estado };
}

/** Venda do iFood lançada à mão: itens com o preço do iFood; a "taxa" é o que o iFood fica. */
export function vendaIfood(linhas: { produto: Product; qtd: number }[], s: Settings, quando: string, por?: string, entrega = 0): Venda | null {
  const itens: VendaItem[] = [];
  for (const { produto: p, qtd } of linhas) {
    const preco = precoNoIfood(p);
    if (!(qtd > 0) || preco == null) continue;
    const un = unidadeDeVenda(p);
    const q = qtdNoProduto(p, qtd, un);
    if (q == null) continue;
    itens.push({ produtoId: p.id, nome: p.nome, qtd, unidade: un, total: Math.round(preco * q.toNumber()), custo: p.custo != null ? Math.round(p.custo * q.toNumber()) : null });
  }
  if (!itens.length) return null;
  const c = ifoodDaLoja(s);
  const frete = Math.max(0, Math.round(entrega));
  const produtos = itens.reduce((a, i) => a + i.total, 0);
  const total = produtos + frete;
  // a comissão pega também a taxa de entrega (contrato padrão do iFood), mesmo quando a loja entrega
  const base = c.comissaoNaEntrega === false ? produtos : total;
  const taxa = Math.round((base * c.comissao) / 100 + (total * c.taxaOnline * c.pagoNoApp) / 10000);
  return {
    id: newId(),
    quando,
    itens,
    desconto: 0,
    total,
    pagamento: 'ifood',
    pagamentoLabel: 'iFood',
    taxa,
    cliente: '',
    canal: 'ifood',
    ...(frete ? { entrega: frete } : {}),
    ...(por ? { por } : {}),
    ...(quando.slice(0, 10) !== new Date().toISOString().slice(0, 10) ? { lancadaEm: new Date().toISOString() } : {}),
  };
}

/** iFood no mês: vendido, o que o iFood ficou e se passou do limite da mensalidade. */
export function resumoIfoodMes(vendas: Venda[], s: Settings, mes: string) {
  const c = ifoodDaLoja(s);
  const doMes = vendas.filter((v) => !v.cancelada && v.canal === 'ifood' && v.quando.slice(0, 7) === mes);
  const vendido = doMes.reduce((a, v) => a + v.total, 0);
  const taxas = doMes.reduce((a, v) => a + v.taxa, 0);
  const mensalidade = vendido > c.limiteMensalidade ? c.mensalidade : 0;
  return { pedidos: doMes.length, vendido, taxas, mensalidade, repasse: vendido - taxas - mensalidade };
}
