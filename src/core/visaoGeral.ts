/** Visão geral da loja: os números do período e o que pode melhorar. Tudo puro, para testar. */
import type { Cliente, HorarioDia, Product, Venda } from '../types';
import { ehDele } from './clientes';
import { whatsDoCliente } from './campanhas';
import { formatBRL } from './money';
import { norm } from './normalize';
import { plural } from './plural';
import { estoque, noPeriodo, periodoAnterior, periodoDe, ranking, variacao, type Periodo } from './relatorios';
import { andarDia } from './pdvTela';
import { diaLocal, resumoVendas } from './vendas';

export type Janela = 'hoje' | '7d' | '30d';
export const JANELAS: { id: Janela; nome: string; titulo: string; antes: string }[] = [
  { id: 'hoje', nome: 'Hoje', titulo: 'Vendido hoje', antes: 'que no mesmo dia da semana passada' },
  { id: '7d', nome: '7 dias', titulo: 'Vendido em 7 dias', antes: 'que nos 7 dias antes' },
  { id: '30d', nome: '30 dias', titulo: 'Vendido em 30 dias', antes: 'que nos 30 dias antes' },
];
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const diaDaSemana = (d: string) => new Date(`${d}T12:00:00`).getDay();
const primeiroDia = (vendas: Venda[]) => vendas.reduce((a, v) => (!v.cancelada && (!a || diaLocal(v.quando) < a) ? diaLocal(v.quando) : a), '');

export interface Indicadores {
  periodo: Periodo;
  total: number;
  vendas: number;
  ticket: number;
  lucro: number;
  /** % do vendido; null sem venda */
  margem: number | null;
  /** valor vendido sem custo cadastrado: o lucro sai incompleto */
  semCusto: number;
  /** vendido em apps sem informar o que eles ficaram */
  semTaxa: number;
  /** null: a loja ainda não vendia no período anterior inteiro */
  variacao: number | null;
  /** clientes identificados que compraram, e quantos já tinham comprado antes */
  clientes: number;
  voltaram: number;
  barras: { id: string; rotulo: string; total: number }[];
  maisVendidos: { nome: string; qtd: number; total: number }[];
}

export function indicadores(vendas: Venda[], produtos: Product[], j: Janela, agora = new Date()): Indicadores {
  const periodo = periodoDe(j, agora);
  // hoje compara com o mesmo dia da semana: segunda com sábado não diz nada
  const semanaAntes = andarDia(periodo.ate, -7);
  const antes = j === 'hoje' ? { de: semanaAntes, ate: semanaAntes } : periodoAnterior(periodo);
  const doPeriodo = noPeriodo(vendas, periodo).filter((v) => !v.cancelada);
  const r = resumoVendas(doPeriodo);
  const comecou = primeiroDia(vendas);
  // hoje ainda não acabou: compara só até a mesma hora
  const minutos = agora.getHours() * 60 + agora.getMinutes();
  const base = noPeriodo(vendas, antes).filter((v) => j !== 'hoje' || new Date(v.quando).getHours() * 60 + new Date(v.quando).getMinutes() <= minutos);
  const vendidoAntes = resumoVendas(base).total;

  const quem = (v: Venda) => v.clienteId || norm(v.cliente);
  const compras = new Map<string, number>();
  for (const v of vendas) if (!v.cancelada && quem(v) && diaLocal(v.quando) <= periodo.ate) compras.set(quem(v), (compras.get(quem(v)) ?? 0) + 1);
  const noPer = new Set(doPeriodo.map(quem).filter(Boolean));

  let barras: Indicadores['barras'];
  if (j === 'hoje') {
    const h = new Map<number, number>();
    for (const v of doPeriodo) h.set(new Date(v.quando).getHours(), (h.get(new Date(v.quando).getHours()) ?? 0) + v.total);
    const hs = [...h.keys()];
    const de = Math.min(...hs);
    barras = hs.length ? Array.from({ length: Math.max(...hs) - de + 1 }, (_, i) => ({ id: String(de + i), rotulo: `${de + i}h`, total: h.get(de + i) ?? 0 })) : [];
  } else {
    const d = new Map<string, number>();
    for (const v of doPeriodo) d.set(diaLocal(v.quando), (d.get(diaLocal(v.quando)) ?? 0) + v.total);
    barras = [];
    for (let x = periodo.de; x <= periodo.ate; x = andarDia(x, 1))
      barras.push({ id: x, rotulo: j === '7d' ? (x === periodo.ate ? 'hoje' : SEMANA[diaDaSemana(x)].slice(0, 3).toLowerCase()) : `${x.slice(8)}/${x.slice(5, 7)}`, total: d.get(x) ?? 0 });
  }
  return {
    periodo,
    total: r.total,
    vendas: r.vendas,
    ticket: r.ticketMedio,
    lucro: r.lucroBruto,
    margem: r.total > r.entregas ? Math.round((r.lucroBruto / (r.total - r.entregas)) * 100) : null,
    semCusto: r.semCusto,
    semTaxa: r.semTaxa,
    variacao: comecou && comecou <= antes.de && vendidoAntes > 0 ? Math.round(variacao(r.total, vendidoAntes)!) : null,
    clientes: noPer.size,
    voltaram: [...noPer].filter((k) => (compras.get(k) ?? 0) >= 2).length,
    barras,
    maisVendidos: ranking(doPeriodo, produtos)
      .produtos.sort((a, b) => b.vendas - a.vendas || b.total - a.total)
      .slice(0, 3)
      .map((x) => ({ nome: x.nome, qtd: x.unidade === 'kg' ? x.vendas : x.qtd, total: x.total })),
  };
}

// ---------------------------------------------------------------- o que pode melhorar

export interface Recomendacao {
  id: string;
  titulo: string;
  /** o número que levou a isto */
  motivo: string;
  acao: string;
  to: string;
}
export interface DadosRec {
  /** com o custo de hoje onde faltava */
  vendas: Venda[];
  produtos: Product[];
  clientes: Cliente[];
  horarios?: HorarioDia[];
  /** 30 dias; null quando não deu para ler */
  visitas30: number | null;
  pedidos30: number;
  /** produtos que já são combo ou estão dentro de um */
  emCombo: Set<string>;
  agora?: Date;
}
/** Dias de venda para a tela dar conselho sobre dia da semana e item parado. */
export const DIAS_MINIMOS = 28;
const MIN_VENDAS = 30;

/** Quantos dias faltam para as dicas que dependem de histórico (0 = já dá). */
export function faltaHistorico(vendas: Venda[], hoje = diaLocal(new Date())): number {
  const d = primeiroDia(vendas);
  if (!d) return DIAS_MINIMOS;
  return Math.max(0, DIAS_MINIMOS - Math.round((Date.parse(hoje) - Date.parse(d)) / 864e5));
}

/** Todas as recomendações que os dados sustentam, da mais urgente à menos. A tela mostra 3. */
export function recomendacoes(d: DadosRec): Recomendacao[] {
  const agora = d.agora ?? new Date();
  const hoje = diaLocal(agora);
  const vendas = d.vendas.filter((v) => !v.cancelada);
  const out: Recomendacao[] = [];
  const reais = (c: number) => formatBRL(Math.round(c / 100) * 100).replace(/,00$/, '');
  const p30 = noPeriodo(vendas, { de: andarDia(hoje, -29), ate: hoje });
  const rk = ranking(p30, d.produtos).produtos;
  const porId = new Map(d.produtos.map((p) => [p.id, p]));

  // vai faltar
  const acabando = estoque(d.produtos, vendas, agora)
    .linhas.filter((l) => (l.produto.estoque ?? 0) > 0 && l.vendido30 >= 5 && l.diasRestantes != null && l.diasRestantes <= 3)
    .sort((a, b) => a.diasRestantes! - b.diasRestantes!);
  if (acabando.length) {
    const a = acabando[0];
    const n = a.diasRestantes!;
    out.push({
      id: 'faltar',
      titulo: acabando.length === 1 ? `${a.produto.nome} está para acabar` : `${acabando.length} itens estão para acabar`,
      motivo: `${a.produto.nome}: no ritmo de agora, ${n < 1 ? 'acaba hoje' : `dura mais ${n} ${plural(n, 'dia', 'dias')}`}.`,
      acao: 'Ver lista de compras',
      to: '/compras',
    });
  }

  // vende bem e deixa pouco
  const apertado = rk.filter((x) => porId.has(x.chave) && !x.semCusto && x.vendas >= 10 && x.margem != null && x.margem < 20).sort((a, b) => b.vendas - a.vendas)[0];
  if (apertado)
    out.push({
      id: `margem:${apertado.chave}`,
      titulo: `${apertado.nome} vende bem e deixa pouco`,
      motivo: apertado.lucro <= 0 ? `Em 30 dias foram ${apertado.vendas} vendas e o custo passou do que entrou.` : `De cada R$ 100 vendidos, sobram ${reais((apertado.margem ?? 0) * 100)} depois do custo.`,
      acao: 'Rever o preço',
      to: '/precificacao',
    });

  // cliente que sumiu: quem já voltou uma vez e parou (o mesmo público de Campanhas)
  const sumidos = d.clientes.filter((c) => {
    if (c.semCampanha || !whatsDoCliente(c.telefone)) return false;
    const m = vendas.filter((v) => ehDele(c, v));
    if (m.length < 2) return false;
    const ult = m.reduce((a, v) => (diaLocal(v.quando) > a ? diaLocal(v.quando) : a), '');
    return ult <= andarDia(hoje, -45);
  }).length;
  if (sumidos)
    out.push({
      id: 'sumidos',
      titulo: sumidos === 1 ? '1 cliente parou de comprar' : `${sumidos} clientes pararam de comprar`,
      motivo: `${sumidos === 1 ? 'Já comprou' : 'Já compraram'} 2 vezes ou mais e não ${sumidos === 1 ? 'aparece' : 'aparecem'} há 45 dias.`,
      acao: 'Ver mensagem pronta',
      to: '/campanhas?publico=sumidos',
    });

  const temHistorico = faltaHistorico(vendas, hoje) === 0;

  // dia fraco: 4 semanas inteiras, até ontem, só nos dias em que a loja abre
  if (temHistorico) {
    const p = { de: andarDia(hoje, -28), ate: andarDia(hoje, -1) };
    const quatro = noPeriodo(vendas, p);
    const soma = Array<number>(7).fill(0);
    for (const v of quatro) soma[diaDaSemana(diaLocal(v.quando))] += v.total;
    const abre = soma.map((t, i) => (d.horarios?.length ? !!d.horarios[i]?.aberto : t > 0));
    const dias = soma.map((t, i) => ({ i, media: t / 4 })).filter((x) => abre[x.i]);
    if (quatro.length >= MIN_VENDAS && dias.length >= 3) {
      const media = dias.reduce((a, x) => a + x.media, 0) / dias.length;
      const pior = dias.reduce((a, x) => (x.media < a.media ? x : a));
      const melhor = dias.reduce((a, x) => (x.media > a.media ? x : a));
      if (pior.media < media * 0.6)
        out.push({
          id: `dia:${pior.i}`,
          titulo: `${SEMANA[pior.i]} é o seu dia mais fraco`,
          motivo: `Média de ${reais(pior.media)} nas últimas 4 semanas. ${melhor.i === 0 || melhor.i === 6 ? 'No' : 'Na'} ${SEMANA[melhor.i].toLowerCase()}, ${reais(melhor.media)}.`,
          acao: 'Criar promoção',
          to: '/pagina?ir=destaques',
        });
    }
  }

  // saem juntos e ainda não são combo
  // batata com refrigerante não é combo: um dos dois tem de ser o prato
  const lado = (id: string) => /bebida|refri|suco|cerveja|[áa]gua|acompanh|por[çc]|batata|frita|sobremesa/i.test(porId.get(id)!.categoria);
  const pares = new Map<string, number>();
  const sozinho = new Map<string, number>();
  for (const v of noPeriodo(vendas, { de: andarDia(hoje, -59), ate: hoje })) {
    const ids = [...new Set(v.itens.filter((i) => i.total > 0).map((i) => i.produtoId))].filter((id) => porId.has(id) && !d.emCombo.has(id) && !/combo|kit/i.test(`${porId.get(id)!.categoria} ${porId.get(id)!.nome}`)).sort();
    ids.forEach((a, k) => {
      sozinho.set(a, (sozinho.get(a) ?? 0) + 1);
      for (const b of ids.slice(k + 1)) pares.set(`${a}\n${b}`, (pares.get(`${a}\n${b}`) ?? 0) + 1);
    });
  }
  const par = [...pares].filter(([k, n]) => n >= 5 && k.split('\n').some((id) => !lado(id)) && k.split('\n').some((id) => n / sozinho.get(id)! >= 0.3)).sort((a, b) => b[1] - a[1])[0];
  if (par) {
    // a loja pode ter o combo como produto (ex.: "Combo Individual"): não dizer que não existe
    const temCombo = d.emCombo.size > 0 || d.produtos.some((p) => (p.venda ?? 0) > 0 && /combo|kit/i.test(`${p.nome} ${p.categoria}`));
    const [a, b] = par[0].split('\n').map((id) => porId.get(id)!.nome);
    out.push({ id: `par:${par[0]}`, titulo: `${a} e ${b} saem juntos`, motivo: `Foram ${par[1]} vendas com os dois separados em 60 dias. ${temCombo ? 'Ofereça o combo na hora do pedido.' : 'Um combo pode aumentar o valor da venda.'}`, acao: temCombo ? 'Ver combos' : 'Montar um combo', to: '/kits' });
  }

  // bom lucro, pouca saída
  if (temHistorico && p30.length >= MIN_VENDAS) {
    const saidas = new Map(rk.map((x) => [x.chave, x.vendas]));
    const cand = d.produtos.filter((p) => p.venda && p.custo != null && !p.esgotado && !d.emCombo.has(p.id) && !/combo|kit|bebida|refri/i.test(p.categoria)).map((p) => ({ p, lucro: p.venda! - p.custo! - (p.custosAdicionais || 0), n: saidas.get(p.id) ?? 0 }));
    if (cand.length >= 4) {
      const lucros = cand.map((x) => x.lucro).sort((a, b) => a - b);
      const meio = lucros[Math.floor(lucros.length / 2)];
      const media = cand.reduce((a, x) => a + x.n, 0) / cand.length;
      const bom = cand.filter((x) => x.lucro >= meio && x.lucro >= x.p.venda! * 0.4 && x.n <= media * 0.4).sort((a, b) => b.lucro - a.lucro)[0];
      if (bom) out.push({ id: `destaque:${bom.p.id}`, titulo: `${bom.p.nome} dá bom lucro e vende pouco`, motivo: `Deixa ${reais(bom.lucro)} por unidade e ${bom.n ? `saiu em só ${bom.n} ${plural(bom.n, 'venda', 'vendas')}` : 'não saiu nenhuma vez'} em 30 dias.`, acao: 'Colocar em destaque', to: '/pagina?ir=destaques' });
    }
  }

  // muita visita, pouco pedido
  if (d.visitas30 != null && d.visitas30 >= 50 && d.pedidos30 / d.visitas30 < 0.03)
    out.push({ id: 'conversao', titulo: 'Muita gente olha e pouca pede', motivo: `${d.visitas30} visitas no cardápio e ${d.pedidos30} ${plural(d.pedidos30, 'pedido', 'pedidos')} em 30 dias. Confira fotos, taxa de entrega e horário.`, acao: 'Conferir o cardápio', to: '/pagina?aba=pedido' });

  // arrumação que melhora os números daqui
  const semCusto = rk.filter((x) => porId.has(x.chave) && x.semCusto).length;
  if (semCusto) out.push({ id: 'custo', titulo: `Falta o custo de ${semCusto} ${plural(semCusto, 'item vendido', 'itens vendidos')}`, motivo: 'Sem ele, o lucro desta tela fica incompleto.', acao: 'Completar custos', to: '/ficha' });
  return out;
}
