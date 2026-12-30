import Decimal from 'decimal.js';
import type { BaixaVenda, PagamentoVenda, Product, Settings, Venda, VendaItem } from '../types';
import { parseNumberBR, roundCents } from './money';
import { contentOf, convertQty } from './units';
import { norm } from './normalize';
import { paymentById, paymentOptions } from './pricing';
import { comPromo } from './promo';

const D = (n: number | Decimal) => new Decimal(n);

/** Unidade em que o balcão digita a quantidade: g para produtos por quilo, ml por litro, a própria nos demais. */
export function unidadeDeVenda(p: Pick<Product, 'unidade'>): string {
  if (p.unidade === 'kg') return 'g';
  if (p.unidade === 'L') return 'ml';
  return p.unidade;
}

/** Quantidade na unidade do produto. Aceita gramas para pacote com conteúdo (250 g de um pacote de 500 g = 0,5). */
export function qtdNoProduto(p: Product, qtd: number, unidade: string): Decimal | null {
  const q = convertQty(qtd, unidade, p.unidade);
  if (q) return q;
  const c = contentOf(p);
  if (!c) return null;
  const emConteudo = convertQty(qtd, unidade, c.unidade);
  return emConteudo ? emConteudo.div(c.qtd) : null;
}

/** Monta o item com o preço cadastrado e o custo do que sai do estoque. null = sem preço ou quantidade inválida. */
export function itemVenda(produto: Product, qtd: number, unidade = unidadeDeVenda(produto)): VendaItem | null {
  const p = comPromo(produto); // promoção ativa vale no balcão também
  if (!(qtd > 0) || p.venda == null) return null;
  const q = qtdNoProduto(p, qtd, unidade);
  if (q == null) return null;
  const total = roundCents(D(p.venda).times(q));
  // custo de verdade: o do produto mais os custos adicionais dele (o mesmo que a Precificação usa)
  const custo = p.custo != null ? roundCents(D(p.custo + (p.custosAdicionais || 0)).times(q)) : null;
  return { produtoId: p.id, nome: p.nome, qtd, unidade, total, custo };
}

/**
 * Venda pelo valor ("R$ 4 de páprica"): quantas gramas (ou unidades) esse valor compra, já com promoção.
 * Gramas e ml saem inteiros; unidade com até 3 casas. Sem preço ou valor zero = null.
 */
export function qtdPorValor(produto: Product, centavos: number): { qtd: number; unidade: string } | null {
  const unidade = unidadeDeVenda(produto);
  const base = unidade === 'g' || unidade === 'ml' ? 1000 : 1;
  const preco = itemVenda(produto, base, unidade)?.total;
  if (!preco || !(centavos > 0)) return null;
  const bruto = (centavos / preco) * base;
  const qtd = base === 1000 ? Math.max(1, Math.round(bruto)) : Math.max(0.001, Math.round(bruto * 1000) / 1000);
  return { qtd, unidade };
}

/**
 * Desconto de um item digitado no balcão: "10%" (percentual) ou "2,50" (reais).
 * Devolve o desconto em centavos, limitado ao valor do item. Texto vazio ou inválido = 0.
 */
export function descontoDoTexto(texto: string | undefined, totalItem: number): number {
  const t = String(texto ?? '').trim().replace(/^-/, '');
  if (!t) return 0;
  const pct = t.endsWith('%');
  // aceita ponto e vírgula: "2.50" e "2,50" são o mesmo desconto; "1.234,50" continua mil duzentos e trinta e quatro
  const n = parseNumberBR(t.replace('%', ''));
  if (n == null || n <= 0) return 0;
  const d = pct ? roundCents(D(totalItem).times(Math.min(n, 100)).div(100)) : Math.round(n * 100);
  return Math.min(d, totalItem);
}

/** Aplica o desconto do item: o total passa a ser o valor cobrado e o desconto fica registrado. */
export function comDesconto(item: VendaItem, desconto: number): VendaItem {
  if (!(desconto > 0)) return item;
  const d = Math.min(desconto, item.total);
  return { ...item, total: item.total - d, desconto: d };
}

/** Formas de pagamento do PDV: dinheiro separado do Pix (só o dinheiro dá troco). */
export function formasPdv(s: Settings): { id: string; label: string; taxa: number }[] {
  const outras = paymentOptions(s).filter((o) => o.id !== 'pix');
  return [{ id: 'dinheiro', label: 'Dinheiro', taxa: 0 }, { id: 'pix', label: 'Pix', taxa: 0 }, ...outras, { id: 'fiado', label: 'Fiado', taxa: 0 }];
}

export function formaPdv(s: Settings, id: string): { id: string; label: string; taxa: number } {
  return formasPdv(s).find((f) => f.id === id) ?? { id, label: id, taxa: 0 };
}

export interface FechamentoPdv {
  /** soma dos itens pelo preço de tabela, antes de qualquer desconto */
  bruto: number;
  /** descontos dados nos itens */
  descontoItens: number;
  /** soma dos itens já com o desconto de cada um */
  subtotal: number;
  /** desconto na venda inteira */
  desconto: number;
  total: number;
  /** soma do que o cliente entregou */
  pago: number;
  /** quanto ainda falta pagar */
  falta: number;
  /** troco a devolver (só existe quando entra dinheiro a mais) */
  troco: number;
  /** pago a mais sem dinheiro para dar troco (ex.: Pix maior que a conta) */
  excesso: number;
  pagamentos: PagamentoVenda[];
  taxa: number;
  liquido: number;
}

/** Fecha a venda com uma ou mais formas de pagamento, calculando falta, troco e a taxa de cada forma. */
export function fecharPdv(itens: VendaItem[], desconto: { tipo: 'valor' | 'pct'; valor: number | null }, pagos: { forma: string; valor: number }[], s: Settings, entrega = 0): FechamentoPdv {
  const subtotal = itens.reduce((a, i) => a + i.total, 0);
  const descontoItens = itens.reduce((a, i) => a + (i.desconto ?? 0), 0);
  let desc = 0;
  if (desconto.valor && desconto.valor > 0) desc = desconto.tipo === 'pct' ? roundCents(D(subtotal).times(Math.min(desconto.valor, 100)).div(100)) : desconto.valor;
  desc = Math.min(desc, subtotal);
  // a entrega entra no total (e nas formas de pagamento), mas não no desconto nem nos produtos
  const total = subtotal - desc + Math.max(0, Math.round(entrega));
  const validos = pagos.filter((p) => p.valor > 0);
  const pago = validos.reduce((a, p) => a + p.valor, 0);
  const sobra = Math.max(0, pago - total);
  const dinheiro = validos.filter((p) => p.forma === 'dinheiro').reduce((a, p) => a + p.valor, 0);
  const troco = Math.min(sobra, dinheiro);
  // o troco sai do dinheiro: a loja fica só com o que cobre a conta
  let tirar = troco;
  const pagamentos: PagamentoVenda[] = validos.map((p) => {
    let valor = p.valor;
    if (p.forma === 'dinheiro' && tirar > 0) {
      const t = Math.min(tirar, valor);
      valor -= t;
      tirar -= t;
    }
    const f = formaPdv(s, p.forma);
    return { forma: p.forma, label: f.label, valor, taxa: roundCents(D(valor).times(f.taxa).div(100)) };
  }).filter((p) => p.valor > 0);
  const taxa = pagamentos.reduce((a, p) => a + p.taxa, 0);
  return {
    bruto: subtotal + descontoItens,
    descontoItens,
    subtotal,
    desconto: desc,
    total,
    pago,
    falta: Math.max(0, total - pago),
    troco,
    excesso: sobra - troco,
    pagamentos,
    taxa,
    liquido: total - taxa,
  };
}

export interface FechamentoVenda {
  subtotal: number;
  desconto: number;
  total: number;
  taxa: number;
  liquido: number;
}

export function fecharVenda(itens: VendaItem[], desconto: { tipo: 'valor' | 'pct'; valor: number | null }, s: Settings, pagamento: string): FechamentoVenda {
  const subtotal = itens.reduce((a, i) => a + i.total, 0);
  let desc = 0;
  if (desconto.valor && desconto.valor > 0) desc = desconto.tipo === 'pct' ? roundCents(D(subtotal).times(Math.min(desconto.valor, 100)).div(100)) : desconto.valor;
  desc = Math.min(desc, subtotal);
  const total = subtotal - desc;
  const taxa = roundCents(D(total).times(paymentById(s, pagamento).taxa).div(100));
  return { subtotal, desconto: desc, total, taxa, liquido: total - taxa };
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** O que vem dentro de cada combo, tirado das receitas: sem custo nenhum, porque o caixa também precisa ler. */
export function dentroDosCombos(ft: Settings['fichas'], produtos: Product[]): NonNullable<Settings['noCombo']> {
  const existe = new Set(produtos.map((p) => p.id));
  return Object.fromEntries((ft?.fichas ?? []).flatMap((f) => {
    const l = f.itens.filter((i) => i.tipo === 'produto' && i.qtd > 0 && existe.has(i.id)).map((i) => ({ id: i.id, qtd: i.qtd }));
    return l.length && existe.has(f.produtoId) ? [[f.produtoId, l] as const] : [];
  }).sort((a, b) => a[0].localeCompare(b[0])));
}

/**
 * O que a venda de combos tira da prateleira além do próprio combo (o refrigerante do combo).
 * Só para combo sem estoque próprio e item com estoque controlado; combo dentro de combo desce até 3 níveis.
 */
export function baixaDosCombos(itens: Pick<VendaItem, 'produtoId' | 'qtd' | 'unidade'>[], produtos: Product[], noCombo: Settings['noCombo']): BaixaVenda[] {
  if (!noCombo) return [];
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const soma = new Map<string, number>();
  const abrir = (id: string, q: number, nivel: number) => {
    if (nivel > 2 || porId.get(id)?.estoque != null) return;
    for (const i of Object.hasOwn(noCombo, id) ? noCombo[id] : []) {
      if (porId.get(i.id)?.estoque != null) soma.set(i.id, (soma.get(i.id) ?? 0) + i.qtd * q);
      else abrir(i.id, i.qtd * q, nivel + 1);
    }
  };
  for (const i of itens) {
    const p = porId.get(i.produtoId);
    const q = p && qtdNoProduto(p, i.qtd, i.unidade)?.toNumber();
    if (p && q) abrir(p.id, q, 0);
  }
  return [...soma].map(([produtoId, qtd]) => ({ produtoId, qtd: r3(qtd), unidade: porId.get(produtoId)!.unidade }));
}

/** Baixa (sinal −1) ou devolve (sinal +1) o estoque. Produto sem estoque controlado (null) não muda. */
export function moverEstoque(produtos: Product[], itens: Pick<VendaItem, 'produtoId' | 'qtd' | 'unidade'>[], sinal: 1 | -1): Product[] {
  const delta = new Map<string, number>();
  const porId = new Map(produtos.map((p) => [p.id, p]));
  for (const i of itens) {
    const p = porId.get(i.produtoId);
    if (!p || p.estoque == null) continue;
    const q = qtdNoProduto(p, i.qtd, i.unidade);
    if (q == null) continue;
    delta.set(p.id, (delta.get(p.id) ?? 0) + q.toNumber() * sinal);
  }
  return produtos.map((p) => (delta.has(p.id) ? { ...p, estoque: r3((p.estoque ?? 0) + delta.get(p.id)!) } : p));
}

/** Data local AAAA-MM-DD de um ISO. */
export function diaLocal(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export interface ResumoVendas {
  vendas: number;
  canceladas: number;
  bruto: number;
  descontos: number;
  total: number;
  taxas: number;
  liquido: number;
  custo: number;
  /** quanto foi vendido em itens sem custo cadastrado: se > 0, o lucro é parcial (maior que o real) */
  semCusto: number;
  /** quanto foi vendido em apps sem informar o que eles ficaram: se > 0, o lucro também é parcial */
  semTaxa: number;
  /** taxas de entrega cobradas: são o pagamento do entregador, não lucro da loja */
  entregas: number;
  /** total − entregas − custo − taxas (sem custos fixos) */
  lucroBruto: number;
  ticketMedio: number;
  porPagamento: { label: string; vendas: number; total: number }[];
  maisVendidos: { nome: string; total: number }[];
  /** quanto foi vendido abaixo do preço de tabela (descontos) em % do bruto */
  descontoPct: number;
}

export function resumoVendas(vendas: Venda[]): ResumoVendas {
  const ok = vendas.filter((v) => !v.cancelada);
  const soma = (f: (v: Venda) => number) => ok.reduce((a, v) => a + f(v), 0);
  const bruto = soma((v) => v.itens.reduce((a, i) => a + i.total + (i.desconto ?? 0), 0));
  const descontos = soma((v) => v.desconto + v.itens.reduce((a, i) => a + (i.desconto ?? 0), 0));
  const total = soma((v) => v.total);
  const taxas = soma((v) => v.taxa);
  const entregas = soma((v) => v.entrega ?? 0);
  const custo = soma((v) => v.itens.reduce((a, i) => a + (i.custo ?? 0), 0));
  const pag = new Map<string, { label: string; vendas: number; total: number }>();
  const prod = new Map<string, { nome: string; total: number }>();
  for (const v of ok) {
    const partes = v.pagamentos?.length ? v.pagamentos.map((p) => ({ forma: p.forma, label: p.label, valor: p.valor })) : [{ forma: v.pagamento, label: v.pagamentoLabel, valor: v.total }];
    for (const pt of partes) {
      const k = pt.forma.startsWith('parcelado:') ? pt.label : pt.forma;
      const x = pag.get(k) ?? { label: pt.label, vendas: 0, total: 0 };
      x.vendas++;
      x.total += pt.valor;
      pag.set(k, x);
    }
    for (const i of v.itens) {
      // "X-Burguer + Bacon" soma no X-Burguer: o nome fica sem os adicionais
      const y = prod.get(i.produtoId) ?? { nome: i.nome.split(' + ')[0], total: 0 };
      y.total += i.total;
      prod.set(i.produtoId, y);
    }
  }
  return {
    vendas: ok.length,
    canceladas: vendas.length - ok.length,
    bruto,
    descontos,
    total,
    taxas,
    liquido: total - taxas,
    custo,
    semCusto: soma((v) => v.itens.reduce((a, i) => a + (i.custo == null ? i.total : 0), 0)),
    semTaxa: soma((v) => (v.taxaAInformar ? v.total : 0)),
    entregas,
    lucroBruto: total - entregas - custo - taxas,
    ticketMedio: ok.length ? Math.round(total / ok.length) : 0,
    porPagamento: [...pag.values()].sort((a, b) => b.total - a.total),
    maisVendidos: [...prod.values()].sort((a, b) => b.total - a.total).slice(0, 5),
    descontoPct: bruto > 0 ? D(descontos).div(bruto).times(100).toDecimalPlaces(1).toNumber() : 0,
  };
}

// ---------- pedido que chegou pelo WhatsApp (mensagem do catálogo) ----------

export interface PedidoLido {
  itens: { produtoId: string; qtd: number; unidade: string; total?: number; extra?: string }[];
  naoAchados: string[];
  cliente: string;
}

function gramas(t: string): number | null {
  const m = t.trim().toLowerCase().match(/^([\d.,]+)\s*(kg|g)$/);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(m[2] === 'kg' ? n * 1000 : n);
}

/** Lê a mensagem que o catálogo monta (nome numa linha, "  250 g   R$ 7,48" na seguinte) e acha os produtos. */
export function lerPedidoWhatsapp(texto: string, produtos: Product[]): PedidoLido {
  const linhas = texto.replace(/\r/g, '').split('\n');
  const itens: PedidoLido['itens'] = [];
  const naoAchados: string[] = [];
  for (let i = 1; i < linhas.length; i++) {
    const m = linhas[i].match(/^\s+([\d.,]+\s*(?:kg|g))\s+R\$\s*[\d.,]+\s*$/i);
    if (!m) continue;
    const g = gramas(m[1]);
    const nomeBruto = linhas[i - 1].trim();
    if (!g || !nomeBruto) continue;
    const truncado = nomeBruto.endsWith('…');
    const alvo = norm(nomeBruto.replace(/…$/, ''));
    const p =
      produtos.find((x) => norm(x.nome) === alvo) ??
      (truncado ? produtos.find((x) => norm(x.nome).startsWith(alvo)) : undefined);
    if (!p || qtdNoProduto(p, g, 'g') == null) {
      naoAchados.push(nomeBruto);
      continue;
    }
    itens.push({ produtoId: p.id, qtd: g, unidade: 'g' });
  }
  // formato atual do catálogo: "1. *Smash + Bacon* · 2 unidades · R$ 45,80" e "250 g" para quem é por peso
  for (const linha of linhas) {
    // o negrito e o itálico do WhatsApp não fazem parte do nome
    const m = linha.replace(/[*_]/g, '').match(/^\s*(?:▪️?|\uFFFD+|\d+\.\s|-\s)?\s*(.+?)\s+·\s+(.+?)\s+·\s+\*?R\$\s*([\d.,]+)\*?\s*$/);
    if (!m) continue;
    const nomeBruto = m[1].trim();
    const total = Math.round(Number(m[3].replace(/\./g, '').replace(',', '.')) * 100);
    // brinde do dia: "Batata Frita (grátis)" entra a R$ 0,00; adicional grátis fica escrito no lanche de cima
    const gratis = /^(.+?) \(grátis(?: no .+)?\)$/i.exec(nomeBruto);
    if (gratis && total === 0) {
      const b = produtos.find((x) => norm(x.nome) === norm(gratis[1]));
      const q = Number((m[2].match(/^(\d+)/) ?? [])[1]) || 1;
      const ant = itens[itens.length - 1];
      if (b) itens.push({ produtoId: b.id, qtd: q, unidade: unidadeDeVenda(b), total: 0, extra: 'grátis' });
      else if (ant) {
        const pa = produtos.find((x) => x.id === ant.produtoId);
        ant.total ??= Math.round((pa?.venda ?? 0) * ant.qtd);
        ant.extra = [ant.extra, `${gratis[1]} grátis`].filter(Boolean).join(', ').slice(0, 80);
      }
      continue;
    }
    const alvo = norm(nomeBruto);
    // lanche com adicionais: "Smash + Bacon, 2x Cheddar" → produto Smash, o resto vai escrito
    let p = produtos.find((x) => norm(x.nome) === alvo);
    let extra = '';
    if (!p) {
      const base = [...produtos].sort((a, b) => b.nome.length - a.nome.length).find((x) => alvo.startsWith(`${norm(x.nome)} + `));
      if (base) {
        p = base;
        extra = nomeBruto.slice(base.nome.length).replace(/^\s*\+\s*/, '').trim().slice(0, 80);
      }
    }
    if (!p) {
      naoAchados.push(nomeBruto);
      continue;
    }
    const g = m[2].match(/^([\d.,]+\s*(?:kg|g))$/i);
    if (g) {
      const gr = gramas(g[1]);
      if (gr && qtdNoProduto(p, gr, 'g') != null) itens.push({ produtoId: p.id, qtd: gr, unidade: 'g', ...(total > 0 ? { total } : {}) });
      else naoAchados.push(nomeBruto);
      continue;
    }
    const q = Number((m[2].match(/^(\d+)/) ?? [])[1]);
    if (!(q > 0)) {
      naoAchados.push(nomeBruto);
      continue;
    }
    itens.push({ produtoId: p.id, qtd: q, unidade: unidadeDeVenda(p), ...(total > 0 && (extra || total !== Math.round((p.venda ?? 0) * q)) ? { total } : {}), ...(extra ? { extra } : {}) });
  }
  const cli = texto.match(/\*Nome:\*\s*(.+)/) ?? texto.match(/^\s*-\s*Nome:\s*(.+)/m) ?? texto.match(/^\s*👤\s*\*?([^*\n]+)\*?\s*$/m) ?? texto.match(/^\s*\uFFFD+\s*\*(?!Pedido|Total)([^*\n]+)\*\s*$/m);
  return { itens, naoAchados, cliente: cli ? cli[1].replace(/\*/g, '').trim() : '' };
}
