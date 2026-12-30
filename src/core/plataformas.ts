import { diaLocal } from './vendas';
import type { Product, Settings, Venda, VendaItem } from '../types';
import { marginFraction, totals } from './pricing';
import { qtdNoProduto, unidadeDeVenda } from './vendas';
import { newId } from './normalize';

/**
 * Vendas por outras plataformas (iFood, 99Food…), lançadas à mão: o Orbitei não se conecta a elas.
 * Cada loja cadastra as plataformas que usa, com as taxas do seu contrato; cada produto pode ter
 * um preço em cada plataforma, e o sistema diz se esse preço paga a comissão.
 */
export interface Plataforma {
  id: string;
  nome: string;
  /** comissão, em % do pedido */
  comissao: number;
  /** taxa do pagamento pelo app, em % (só nos pedidos pagos no app) */
  taxaOnline: number;
  /** quantos % dos pedidos o cliente paga pelo app (o resto, na entrega) */
  pagoNoApp: number;
  /** mensalidade em centavos (0 = sem) */
  mensalidade: number;
  /** a mensalidade só vale no mês em que a plataforma passa deste valor (centavos; 0 = sempre) */
  limiteMensalidade: number;
  /** a comissão também incide sobre a taxa de entrega cobrada do cliente */
  comissaoNaEntrega: boolean;
}

/** Modelos para começar (valores públicos de dez/2026; cada loja confere o próprio contrato). */
export const MODELOS_PLATAFORMA: { chave: string; rotulo: string; texto: string; p: Omit<Plataforma, 'id'> }[] = [
  { chave: 'ifood-basico', rotulo: 'iFood · plano Básico', texto: 'Você entrega. 12% + 3,2% no pagamento pelo app.', p: { nome: 'iFood', comissao: 12, taxaOnline: 3.2, pagoNoApp: 100, mensalidade: 11000, limiteMensalidade: 180000, comissaoNaEntrega: true } },
  { chave: 'ifood-entrega', rotulo: 'iFood · plano Entrega', texto: 'A plataforma entrega. 23% + 3,2% no pagamento pelo app.', p: { nome: 'iFood', comissao: 23, taxaOnline: 3.2, pagoNoApp: 100, mensalidade: 15000, limiteMensalidade: 180000, comissaoNaEntrega: true } },
  { chave: '99food', rotulo: '99Food', texto: 'Preencha a comissão do seu contrato.', p: { nome: '99Food', comissao: 0, taxaOnline: 0, pagoNoApp: 100, mensalidade: 0, limiteMensalidade: 0, comissaoNaEntrega: true } },
  { chave: 'outra', rotulo: 'Outra plataforma', texto: 'Keeta, Rappi, Aiqfome, um site parceiro…', p: { nome: '', comissao: 0, taxaOnline: 0, pagoNoApp: 100, mensalidade: 0, limiteMensalidade: 0, comissaoNaEntrega: true } },
];

const n = (v: unknown, padrao: number, min = 0, max = 100) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao);
const idOk = (v: unknown) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/i.test(v);

export function plataformaDe(raw: unknown): Plataforma | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!idOk(r.id)) return null;
  return {
    id: r.id as string,
    nome: typeof r.nome === 'string' ? r.nome.slice(0, 30) : '',
    comissao: n(r.comissao, 0, 0, 60),
    taxaOnline: n(r.taxaOnline, 0, 0, 15),
    pagoNoApp: n(r.pagoNoApp, 100),
    mensalidade: Math.round(n(r.mensalidade, 0, 0, 1e7)),
    limiteMensalidade: Math.round(n(r.limiteMensalidade, 0, 0, 1e9)),
    comissaoNaEntrega: r.comissaoNaEntrega !== false,
  };
}

export function plataformasDe(raw: unknown): Plataforma[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const l = raw.flatMap((x) => {
    const p = plataformaDe(x);
    return p ? [p] : [];
  });
  return l.length ? l.slice(0, 12) : undefined;
}

/** As plataformas da loja; a configuração antiga só do iFood vira a plataforma "ifood". */
export function plataformasDaLoja(s: Pick<Settings, 'plataformas' | 'ifood'>): Plataforma[] {
  if (s.plataformas?.length) return s.plataformas;
  const velho = s.ifood;
  if (velho) {
    const modelo = MODELOS_PLATAFORMA[velho.plano === 'entrega' ? 1 : 0].p;
    return [{ ...modelo, ...(plataformaDe({ ...modelo, ...velho, id: 'ifood' }) ?? {}), id: 'ifood', nome: 'iFood' }];
  }
  return [];
}

export function novaPlataforma(chave: string, existentes: Plataforma[]): Plataforma {
  const m = MODELOS_PLATAFORMA.find((x) => x.chave === chave) ?? MODELOS_PLATAFORMA[MODELOS_PLATAFORMA.length - 1];
  const base = m.chave.startsWith('ifood') ? 'ifood' : m.chave === 'outra' ? 'app' : m.chave;
  let id = base;
  for (let i = 2; existentes.some((p) => p.id === id); i++) id = `${base}-${i}`;
  let nome = m.p.nome;
  if (nome) for (let i = 2; existentes.some((p) => p.nome === nome); i++) nome = `${m.p.nome} ${i}`;
  return { id, ...m.p, nome };
}

/** Quanto a plataforma fica de cada pedido, em % (comissão + taxa do app na parte paga pelo app). */
export function descontoPct(c: Plataforma): number {
  return Math.round((c.comissao + (c.taxaOnline * c.pagoNoApp) / 100) * 100) / 100;
}

/** Preço do produto na plataforma (o próprio, ou o do balcão quando não tem). */
export function precoNa(p: Pick<Product, 'precosApps' | 'precoIfood' | 'venda'>, plataforma: string): number | null {
  const proprio = p.precosApps?.[plataforma] ?? (plataforma === 'ifood' ? p.precoIfood : undefined);
  return proprio && proprio > 0 ? proprio : p.venda;
}
export const temPrecoProprio = (p: Pick<Product, 'precosApps' | 'precoIfood'>, plataforma: string) => !!(p.precosApps?.[plataforma] ?? (plataforma === 'ifood' ? p.precoIfood : undefined));

/** Produto com o preço da plataforma trocado (vazio ou igual ao balcão = sem preço próprio). */
export function comPrecoNa(p: Product, plataforma: string, preco: number | null): Product {
  const outros: Record<string, number> = { ...(p.precosApps ?? {}) };
  if (p.precoIfood && outros.ifood == null) outros.ifood = p.precoIfood;
  delete outros[plataforma];
  if (preco && preco > 0 && preco !== p.venda) outros[plataforma] = preco;
  const resto: Product = { ...p };
  delete resto.precoIfood;
  delete resto.precosApps;
  return { ...resto, ...(Object.keys(outros).length ? { precosApps: outros } : {}) };
}

export type EstadoPreco = 'bom' | 'baixo' | 'prejuizo' | 'semCusto' | 'semPreco';

export interface Avaliacao {
  preco: number | null;
  /** o que a plataforma fica (comissão + taxa do app) */
  taxa: number;
  /** impostos e outros custos variáveis da Precificação */
  outros: number;
  custo: number | null;
  /** o que sobra para a loja depois de tudo (antes das despesas fixas) */
  sobra: number | null;
  sobraPct: number | null;
  sobraBalcaoPct: number | null;
  /** preço que mantém na plataforma a mesma margem desejada da loja */
  sugerido: number | null;
  estado: EstadoPreco;
}

/** Arredonda para cima em ,90 (R$ 23,37 → R$ 23,90): jeito comum de preço em cardápio. */
export function precoRedondo(cents: number): number {
  const reais = Math.ceil(cents / 100 - 0.9) + 0.9;
  return Math.round(Math.max(reais, 0.9) * 100);
}

/**
 * Avalia o preço do produto na plataforma: depois da comissão, da taxa do app e dos impostos,
 * quanto sobra — e qual preço manteria a margem desejada da loja (a de Precificação, sem as despesas fixas).
 */
export function avaliar(p: Product, s: Settings, plat: Plataforma): Avaliacao {
  const pct = descontoPct(plat) / 100;
  const varPct = totals(s).variaveisPct / 100;
  const preco = precoNa(p, plat.id);
  const custo = p.custo != null ? p.custo + (p.custosAdicionais || 0) : null;
  const margem = marginFraction(s.margem)?.toNumber() ?? 0.3;
  const denom = 1 - pct - varPct - margem;
  const sugerido = custo != null && custo > 0 && denom > 0.05 ? precoRedondo(custo / denom) : null;
  if (preco == null || preco <= 0) return { preco: null, taxa: 0, outros: 0, custo, sobra: null, sobraPct: null, sobraBalcaoPct: null, sugerido, estado: 'semPreco' };
  const taxa = Math.round(preco * pct);
  const outros = Math.round(preco * varPct);
  const balcao = p.venda && p.venda > 0 && custo != null ? Math.round(((p.venda - Math.round(p.venda * varPct) - custo) / p.venda) * 1000) / 10 : null;
  if (custo == null || custo <= 0) return { preco, taxa, outros, custo: null, sobra: null, sobraPct: null, sobraBalcaoPct: null, sugerido: null, estado: 'semCusto' };
  const sobra = preco - taxa - outros - custo;
  const sobraPct = Math.round((sobra / preco) * 1000) / 10;
  // bom: guarda pelo menos 80% da margem desejada; baixo: sobra algo; prejuízo: não paga o custo
  const estado: EstadoPreco = sobra <= 0 ? 'prejuizo' : sobraPct >= margem * 100 * 0.8 ? 'bom' : 'baixo';
  return { preco, taxa, outros, custo, sobra, sobraPct, sobraBalcaoPct: balcao, sugerido, estado };
}

/** Os apps para escolher: os da loja, mais iFood e 99Food já prontos (sem taxa: ela é opcional). */
export function appsParaLancar(plats: Plataforma[]): Plataforma[] {
  const prontos = [
    { id: 'ifood', nome: 'iFood' },
    { id: '99food', nome: '99Food' },
  ].filter((x) => !plats.some((p) => p.id === x.id || p.nome.trim().toLowerCase() === x.nome.toLowerCase()));
  return [...plats, ...prontos.map((x) => ({ ...x, comissao: 0, taxaOnline: 0, pagoNoApp: 100, mensalidade: 0, limiteMensalidade: 0, comissaoNaEntrega: true }))];
}

/** A parte que o cliente pagou no app (o resto foi pago na entrega). */
export const parteNoApp = (v: Venda): number => (v.pagamentos?.length ? v.pagamentos.filter((p) => p.forma.startsWith('app:')).reduce((a, p) => a + p.valor, 0) : v.total);
/** O que o app ficou, sem a taxa da maquininha do que foi pago na entrega. */
export const ficouComApp = (v: Venda): number => v.taxa - (v.pagamentos ?? []).filter((p) => !p.forma.startsWith('app:')).reduce((a, p) => a + p.taxa, 0);

/** A venda com o que o app ficou: pelo valor que caiu na conta ou, se nada foi pago no app, pelo que ele cobrou. */
export function comQuantoCaiu(v: Venda, valor: number): Venda {
  const { taxaAInformar: _falta, ...resto } = v;
  void _falta;
  const parte = parteNoApp(v);
  const lim = (max: number) => Math.min(max, Math.max(0, Math.round(valor)));
  return { ...resto, taxa: v.taxa - ficouComApp(v) + (parte > 0 ? parte - lim(parte) : lim(v.total)) };
}

/** O dia da loja: as vendas de fora dos apps, cada app e a soma. */
export function faturouNoDia(vendas: Venda[], dia: string): { loja: number; apps: { id: string; nome: string; total: number }[]; total: number } {
  const apps = new Map<string, { id: string; nome: string; total: number }>();
  let loja = 0;
  for (const v of vendas) {
    if (v.cancelada || diaLocal(v.quando) !== dia) continue;
    if (!v.canal) loja += v.total;
    else {
      const a = apps.get(v.canal) ?? { id: v.canal, nome: v.pagamentoLabel, total: 0 };
      a.total += v.total;
      apps.set(v.canal, a);
    }
  }
  const l = [...apps.values()];
  return { loja, apps: l, total: loja + l.reduce((a, x) => a + x.total, 0) };
}

/**
 * Venda lançada à mão: itens com o preço da plataforma (ou o escrito na hora); a "taxa" é o que a plataforma fica,
 * pelo que caiu na conta ou, sem isso, pelo contrato. Sem nenhum dos dois, fica marcado que falta informar.
 */
export function vendaNaPlataforma(linhas: { produto: Product; qtd: number; preco?: number }[], plat: Plataforma, quando: string, por?: string, entrega = 0, caiu?: number | null, naEntrega: { forma: string; label: string; valor: number; taxaPct: number }[] = []): Venda | null {
  const itens: VendaItem[] = [];
  for (const { produto: p, qtd, preco: escrito } of linhas) {
    const preco = escrito ?? precoNa(p, plat.id);
    if (!(qtd > 0) || preco == null) continue;
    const un = unidadeDeVenda(p);
    const q = qtdNoProduto(p, qtd, un);
    if (q == null) continue;
    itens.push({ produtoId: p.id, nome: p.nome, qtd, unidade: un, total: Math.round(preco * q.toNumber()), custo: p.custo != null ? Math.round((p.custo + (p.custosAdicionais || 0)) * q.toNumber()) : null });
  }
  if (!itens.length) return null;
  const frete = Math.max(0, Math.round(entrega));
  const produtos = itens.reduce((a, i) => a + i.total, 0);
  const total = produtos + frete;
  const base = plat.comissaoNaEntrega ? total : produtos;
  const fora = naEntrega.filter((p) => p.valor > 0).map((p) => ({ forma: p.forma, label: p.label, valor: Math.round(p.valor), taxa: Math.round((p.valor * p.taxaPct) / 100) }));
  const noApp = total - fora.reduce((a, p) => a + p.valor, 0);
  if (noApp < 0) return null;
  // sabendo o que foi pago na entrega, a taxa do pagamento online vale só para o que passou pelo app
  const online = fora.length ? (noApp * plat.taxaOnline) / 100 : (total * plat.taxaOnline * plat.pagoNoApp) / 10000;
  const taxa = Math.round((base * plat.comissao) / 100 + online) + fora.reduce((a, p) => a + p.taxa, 0);
  const pagamentos = fora.length ? [...(noApp > 0 ? [{ forma: `app:${plat.id}`, label: plat.nome || 'Outra plataforma', valor: noApp, taxa: 0 }] : []), ...fora] : undefined;
  const semTaxa = caiu == null && descontoPct(plat) === 0;
  const venda: Venda = {
    id: newId(),
    quando: new Date(quando).toISOString(),
    itens,
    desconto: 0,
    total,
    // total ainda em zero (preço por digitar): nenhuma parte paga, vale a própria plataforma
    pagamento: noApp > 0 || !fora.length ? `app:${plat.id}` : fora[0].forma,
    ...(pagamentos ? { pagamentos } : {}),
    pagamentoLabel: plat.nome || 'Outra plataforma',
    taxa,
    cliente: '',
    canal: plat.id,
    ...(frete ? { entrega: frete } : {}),
    ...(por ? { por } : {}),
    // outro dia (no relógio da loja): guarda quando foi lançada, como a venda de outro dia do PDV
    ...(diaLocal(new Date(quando)) !== diaLocal(new Date()) ? { lancadaEm: new Date().toISOString() } : {}),
    ...(semTaxa ? { taxaAInformar: true as const } : {}),
  };
  return caiu == null ? venda : comQuantoCaiu(venda, caiu);
}

/** Uma plataforma no mês: vendido, o que ela ficou e a mensalidade, se passou do limite. */
export function resumoMes(vendas: Venda[], plat: Plataforma, mes: string) {
  const doMes = vendas.filter((v) => !v.cancelada && v.canal === plat.id && diaLocal(new Date(v.quando)).slice(0, 7) === mes);
  const vendido = doMes.reduce((a, v) => a + v.total, 0);
  const taxas = doMes.reduce((a, v) => a + v.taxa, 0);
  const mensalidade = plat.mensalidade > 0 && vendido > 0 && vendido > plat.limiteMensalidade ? plat.mensalidade : 0;
  return { pedidos: doMes.length, vendido, taxas, mensalidade, repasse: vendido - taxas - mensalidade };
}

/** Últimas vendas lançadas em apps (para conferir e completar), as que faltam informar primeiro. */
export function lancadas(vendas: Venda[], limite = 20): Venda[] {
  const l = vendas.filter((v) => v.canal);
  const falta = (v: Venda) => (v.taxaAInformar && !v.cancelada ? 0 : 1);
  return [...l].sort((a, b) => falta(a) - falta(b) || b.quando.localeCompare(a.quando)).slice(0, limite);
}
