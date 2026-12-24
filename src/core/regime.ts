/**
 * Como a empresa paga imposto (MEI, Simples, Lucro Presumido…). Decide como o imposto entra no preço:
 * MEI = valor fixo por mês (DAS, custo fixo); os outros = % sobre as vendas (custo variável).
 * Valores de 2026, de fontes públicas; sempre "confirme com o contador".
 */
import type { FixedCost, Settings, VariableCost, Venda } from '../types';
import { newKey } from './normalize';
import { diaLocal } from './vendas';

export type RegimeLoja = 'mei' | 'simples' | 'presumido' | 'real' | 'sem-cnpj' | 'nao-sei';

export interface InfoRegime {
  id: RegimeLoja;
  rotulo: string;
  /** uma linha para quem não sabe o que é */
  texto: string;
  /** como o imposto entra: fixo por mês (centavos) ou % das vendas; null = sem sugestão */
  sugestao: { tipo: 'fixo'; valor: number } | { tipo: 'pct'; valor: number } | null;
  dica: string;
}

/** Limite de faturamento do MEI por ano: R$ 81 mil até 2026, R$ 110 mil em 2027 e R$ 140 mil a partir de 2028 (LC 238/2026). */
export const tetoMei = (ano: number) => (ano <= 2026 ? 8_100_000 : ano === 2027 ? 11_000_000 : 14_000_000);
/** DAS do MEI em 2026: comércio R$ 82,05 (R$ 81,05 de INSS + R$ 1 de ICMS); comércio e serviços R$ 87,05. */
export const DAS_MEI_COMERCIO = 8205;

export const REGIMES: InfoRegime[] = [
  { id: 'mei', rotulo: 'MEI', texto: 'Paga um valor fixo por mês (DAS), vendendo ou não.', sugestao: { tipo: 'fixo', valor: DAS_MEI_COMERCIO }, dica: 'DAS de 2026 no comércio: R$ 82,05 por mês (R$ 87,05 se também presta serviço). Pode faturar até R$ 81 mil em 2026 e R$ 110 mil em 2027.' },
  { id: 'simples', rotulo: 'Simples Nacional', texto: 'ME, EPP ou LTDA no Simples: um % sobre as vendas, pago no DAS.', sugestao: { tipo: 'pct', valor: 4 }, dica: 'No comércio, a 1ª faixa é 4% (até R$ 180 mil no ano) e sobe conforme a empresa fatura mais. O seu % está no DAS do mês.' },
  { id: 'presumido', rotulo: 'LTDA no Lucro Presumido', texto: 'Empresa fora do Simples: impostos federais + ICMS sobre as vendas.', sugestao: { tipo: 'pct', valor: 5.93 }, dica: 'No comércio, os federais dão cerca de 5,93% das vendas (PIS 0,65% + Cofins 3% + IR e CSLL presumidos). O ICMS do seu estado vem por fora: some o que o contador passar.' },
  { id: 'real', rotulo: 'Lucro Real', texto: 'Imposto calculado sobre o lucro de verdade, com créditos.', sugestao: null, dica: 'Muda muito de empresa para empresa. Peça ao contador o % médio sobre as vendas.' },
  { id: 'sem-cnpj', rotulo: 'Ainda sem CNPJ', texto: 'Vende como pessoa física, sem imposto da empresa.', sugestao: null, dica: 'Sem imposto no preço por enquanto. Quando abrir o MEI, troque aqui: o DAS entra sozinho.' },
  { id: 'nao-sei', rotulo: 'Não sei', texto: 'Tudo bem: dá para descobrir rápido.', sugestao: null, dica: 'LTDA é o tipo da empresa, não o imposto: uma LTDA pode estar no Simples ou no Lucro Presumido. Veja em “Consulta Optantes” no site do Simples Nacional, com o CNPJ, ou pergunte ao contador.' },
];

export const regimeInfo = (r?: string) => REGIMES.find((x) => x.id === r);
export const ehRegime = (v: unknown): v is RegimeLoja => typeof v === 'string' && REGIMES.some((x) => x.id === v);

const NOME_DAS = 'DAS do MEI';
const NOME_IMPOSTO = /^imposto/i;

/** O imposto do regime nos custos: tira o que outro regime tinha posto e coloca o deste. */
export function aplicarRegime(s: Settings, r: RegimeLoja, valor?: number): Settings {
  // "não sei" não mexe no que já está nos custos
  if (r === 'nao-sei' && valor == null) return { ...s, regime: r };
  const info = regimeInfo(r);
  const fixos: FixedCost[] = s.custosFixos.filter((c) => c.descricao !== NOME_DAS);
  const variaveis: VariableCost[] = s.custosVariaveis.filter((c) => !(NOME_IMPOSTO.test(c.descricao) && c.tipo === 'percentual'));
  const sug = info?.sugestao;
  if (sug?.tipo === 'fixo') {
    const atual = s.custosFixos.find((c) => c.descricao === NOME_DAS);
    fixos.unshift({ id: atual?.id ?? newKey(), descricao: NOME_DAS, valor: valor ?? atual?.valor ?? sug.valor });
  } else if (sug?.tipo === 'pct' || (valor != null && valor > 0)) {
    const atual = s.custosVariaveis.find((c) => NOME_IMPOSTO.test(c.descricao) && c.tipo === 'percentual');
    const v = valor ?? (atual && s.regime === r ? atual.valor : sug?.valor ?? 0);
    if (v > 0) variaveis.unshift({ id: atual?.id ?? newKey(), descricao: r === 'simples' ? 'Imposto (Simples Nacional)' : r === 'presumido' ? 'Imposto (Lucro Presumido)' : 'Imposto', tipo: 'percentual', valor: v });
  }
  return { ...s, regime: r, custosFixos: fixos, custosVariaveis: variaveis };
}

/** O que já está nos custos como imposto (para mostrar ao lado da escolha). */
export function impostoAtual(s: Settings): { tipo: 'fixo' | 'pct'; valor: number } | null {
  const das = s.custosFixos.find((c) => c.descricao === NOME_DAS);
  if (das) return { tipo: 'fixo', valor: das.valor };
  const imp = s.custosVariaveis.find((c) => NOME_IMPOSTO.test(c.descricao) && c.tipo === 'percentual');
  return imp ? { tipo: 'pct', valor: imp.valor } : null;
}

/**
 * Quanto o MEI já faturou no ano (vendas não canceladas, no dia da loja) e para onde vai, no ritmo de hoje.
 * Quem abriu o MEI neste ano tem o limite proporcional aos meses, contando o da abertura.
 */
export function limiteMei(vendas: Venda[], hoje = new Date(), abertura?: string) {
  const ano = hoje.getFullYear();
  const abriuEsteAno = !!abertura && /^\d{4}-\d{2}/.test(abertura) && Number(abertura.slice(0, 4)) === ano;
  const mesAbertura = abriuEsteAno ? Math.min(12, Math.max(1, Number(abertura!.slice(5, 7)))) : 1;
  const limite = Math.round((tetoMei(ano) / 12) * (13 - mesAbertura));
  const desde = abriuEsteAno ? `${ano}-${String(mesAbertura).padStart(2, '0')}-01` : `${ano}-01-01`;
  let total = 0;
  for (const v of vendas) {
    if (v.cancelada || !v.quando) continue;
    const d = diaLocal(v.quando);
    if (d >= desde && d <= `${ano}-12-31`) total += v.total;
  }
  const inicio = new Date(ano, mesAbertura - 1, 1).getTime();
  const fim = new Date(ano + 1, 0, 1).getTime();
  const dias = Math.max(1, Math.ceil((hoje.getTime() - inicio) / 86_400_000));
  const fimAno = Math.round((total / dias) * Math.round((fim - inicio) / 86_400_000));
  const pct = Math.round((total / limite) * 1000) / 10;
  const estado: 'ok' | 'perto' | 'passa' | 'passou' = total > limite ? 'passou' : fimAno > limite ? 'passa' : pct >= 80 ? 'perto' : 'ok';
  return { total, fimAno, pct, estado, limite, ano, proporcional: abriuEsteAno && mesAbertura > 1 };
}
