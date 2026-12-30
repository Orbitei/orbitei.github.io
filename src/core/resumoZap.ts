/** Resumos curtos do dia, da semana e do mês para mandar no WhatsApp. O tamanho não cresce com o número de vendas. */
import type { Product, StoreInfo, Venda } from '../types';
import { contaDoDia } from './investimento';
import { formatBRL } from './money';
import { plural } from './plural';
import { noPeriodo, painel, periodoAnterior, ranking, type LinhaRanking, type Periodo } from './relatorios';
import { diaLocal } from './vendas';

export type TipoResumo = 'dia' | 'semana' | 'mes';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const data = (s: string) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
};
const maisDias = (s: string, n: number) => {
  const d = data(s);
  d.setDate(d.getDate() + n);
  return diaLocal(d);
};
const curta = (s: string) => s.split('-').reverse().slice(0, 2).join('/');
const longa = (s: string) => s.split('-').reverse().join('/');

/** Dia escolhido; semana de segunda até ele; mês do dia 1 até ele. E o período igual de antes, para comparar. */
export function periodosDoResumo(tipo: TipoResumo, dia: string): { atual: Periodo; antes: Periodo } {
  if (tipo === 'mes') {
    const atual = { de: `${dia.slice(0, 8)}01`, ate: dia };
    return { atual, antes: periodoAnterior(atual) };
  }
  const de = tipo === 'dia' ? dia : maisDias(dia, -((data(dia).getDay() + 6) % 7));
  return { atual: { de, ate: dia }, antes: { de: maisDias(de, -7), ate: maisDias(dia, -7) } };
}

const quanto = (l: LinhaRanking) => (l.unidade === 'kg' ? `${String(Number(l.qtd.toFixed(2))).replace('.', ',')} kg de ` : `${String(Number(l.qtd.toFixed(2))).replace('.', ',')}x `);
const juntar = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] ?? '');
const linhaProduto = (l: LinhaRanking, i: number) => `${i + 1}. ${quanto(l)}${l.nome}: *${formatBRL(l.total)}*`;

export function resumoZapTexto(tipo: TipoResumo, dia: string, vendas: Venda[], produtos: Product[], loja: Pick<StoreInfo, 'nomeFantasia'>, verLucro: boolean, hoje = diaLocal(new Date()), linhaCardapio = '', investiu = 0): string {
  const { atual, antes } = periodosDoResumo(tipo, dia);
  const { resumo: r, porDia } = painel(vendas, atual);
  const anterior = noPeriodo(vendas, antes).reduce((a, v) => a + (v.cancelada ? 0 : v.total), 0);
  const titulo = tipo === 'dia' ? (dia === hoje ? 'VENDAS DE HOJE' : 'VENDAS DO DIA') : tipo === 'semana' ? 'RESUMO DA SEMANA' : `RESUMO DE ${MESES[data(dia).getMonth()].toUpperCase()}`;
  const quando = atual.de === atual.ate ? longa(dia) : `${curta(atual.de)} a ${longa(atual.ate)}`;
  const linhas = [`*${titulo}*`, `_${loja.nomeFantasia ? `${loja.nomeFantasia} · ` : ''}${quando}_`, ''];
  if (!r.vendas) return [...linhas, 'Nenhuma venda registrada.', ...(verLucro && investiu > 0 ? [`Investido em compras: *${formatBRL(investiu)}*`] : [])].join('\n');

  linhas.push('*Resumo*', `- Faturado: *${formatBRL(r.total)}* em ${r.vendas} ${plural(r.vendas, 'venda', 'vendas')}`, `- Ticket médio: *${formatBRL(r.ticketMedio)}*`);
  if (r.descontos > 0) linhas.push(`- Descontos: ${formatBRL(r.descontos)}`);
  if (verLucro) linhas.push(r.semCusto > 0 ? `- Lucro parcial: *${formatBRL(r.lucroBruto)}* _(falta o custo de ${formatBRL(r.semCusto)} em vendas)_` : `- Lucro bruto estimado: *${formatBRL(r.lucroBruto)}*`);
  if (verLucro && investiu > 0) {
    const c = contaDoDia(noPeriodo(vendas, atual), investiu);
    linhas.push(`- Investido em compras: *${formatBRL(investiu)}*`, `- Ficou ${tipo === 'dia' ? 'do dia' : tipo === 'semana' ? 'da semana' : 'do mês'}: *${formatBRL(c.ficou)}*${c.fiado || c.taxas || c.entregas ? ` _(já sem ${juntar([c.taxas && 'as taxas', c.entregas && 'o entregador', c.fiado && 'o fiado'].filter(Boolean) as string[])})_` : ''}`);
  }
  if (tipo !== 'dia') {
    const melhor = [...porDia].sort((a, b) => b.total - a.total)[0];
    linhas.push(`- Melhor dia: ${DIAS[data(melhor.dia).getDay()]}, ${curta(melhor.dia)} (*${formatBRL(melhor.total)}*)`);
  }
  if (linhaCardapio && tipo !== 'dia') linhas.push(linhaCardapio);
  if (anterior > 0) {
    const pct = Math.round(((r.total - anterior) / anterior) * 100);
    const com = tipo === 'dia' ? 'o mesmo dia da semana passada' : tipo === 'semana' ? 'a semana passada até o mesmo dia' : 'o mês passado até o mesmo dia';
    linhas.push(`- _${pct >= 0 ? '+' : ''}${pct}% comparado com ${com} (${formatBRL(anterior)})_`);
  }

  linhas.push('', '*Por forma de pagamento*');
  for (const p of r.porPagamento) linhas.push(`- ${p.label}: *${formatBRL(p.total)}* (${p.vendas})`);
  if (r.entregas > 0) linhas.push(`- Entregador (taxas de entrega): -${formatBRL(r.entregas)}`);
  if (verLucro && r.taxas > 0) linhas.push(`- Taxas (maquininhas e apps): -${formatBRL(r.taxas)}`);

  const rk = ranking(noPeriodo(vendas, atual), produtos).produtos;
  const n = tipo === 'dia' ? 3 : 5;
  linhas.push('', rk.length > n ? `*Top ${n} de vendas*` : '*Produtos vendidos*', ...rk.slice(0, n).map(linhaProduto));
  const outros = rk.slice(n);
  if (tipo === 'dia') {
    if (outros.length) linhas.push(`_E mais ${outros.length} ${plural(outros.length, 'produto', 'produtos')}: ${formatBRL(outros.reduce((a, l) => a + l.total, 0))}_`);
    return linhas.join('\n');
  }
  // menos vendidos: do menor para o maior, sem repetir quem já está no top 5
  const menos = outros.slice(-5).reverse();
  if (menos.length) linhas.push('', '*Menos vendidos*', ...menos.map(linhaProduto));
  const vendidos = new Set(rk.map((l) => l.chave));
  const parados = produtos.filter((p) => p.venda != null && p.venda > 0 && !p.esgotado && !vendidos.has(p.id)).map((p) => p.nome.trim()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (parados.length) {
    linhas.push('', `*Sem nenhuma venda (${parados.length})*`, ...parados.slice(0, 5).map((x) => `- ${x}`));
    if (parados.length > 5) linhas.push(`_E mais ${parados.length - 5}_`);
  }
  return linhas.join('\n');
}
