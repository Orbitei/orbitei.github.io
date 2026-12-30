/**
 * Resumo do ano para a declaração (DASN-SIMEI do MEI, ou para mandar ao contador).
 * Receita bruta = tudo o que foi vendido e não cancelado, no dia da venda, sem descontar custo nem taxa.
 */
import type { Venda } from '../types';
import { formatBRL } from './money';
import { tetoMei } from './regime';
import { diaLocal } from './vendas';

export interface DeclaracaoCfg {
  /** vendas que ficaram fora do sistema: AAAA-MM -> centavos */
  fora?: Record<string, number>;
  /** quanto do ano foi prestação de serviço: AAAA -> centavos */
  servicos?: Record<string, number>;
  /** teve empregado registrado no ano */
  empregado?: Record<string, boolean>;
}

export function lerDeclaracao(raw: unknown): DeclaracaoCfg | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const valores = (v: unknown, chave: RegExp) =>
    Object.fromEntries(Object.entries((v && typeof v === 'object' ? v : {}) as Record<string, unknown>).filter(([k, x]) => chave.test(k) && typeof x === 'number' && Number.isFinite(x) && x > 0).map(([k, x]) => [k, Math.round(x as number)]));
  const fora = valores(r.fora, /^\d{4}-(0[1-9]|1[0-2])$/);
  const servicos = valores(r.servicos, /^\d{4}$/);
  const empregado = Object.fromEntries(Object.entries((r.empregado && typeof r.empregado === 'object' ? r.empregado : {}) as Record<string, unknown>).filter(([k, x]) => /^\d{4}$/.test(k) && typeof x === 'boolean')) as Record<string, boolean>;
  const d: DeclaracaoCfg = { ...(Object.keys(fora).length ? { fora } : {}), ...(Object.keys(servicos).length ? { servicos } : {}), ...(Object.keys(empregado).length ? { empregado } : {}) };
  return Object.keys(d).length ? d : undefined;
}

/** De janeiro a maio a declaração é a do ano passado; depois, já se acompanha o ano atual. */
export const anoDaDeclaracao = (hoje = new Date()) => (hoje.getMonth() < 5 ? hoje.getFullYear() - 1 : hoje.getFullYear());

export interface ResumoAno {
  ano: number;
  meses: { mes: string; porLoja: number[]; sistema: number; fora: number; total: number }[];
  porLoja: number[];
  fora: number;
  total: number;
  servicos: number;
  comercio: number;
  limite: number;
  passou: boolean;
  /** meses que já acabaram e não têm nenhuma venda: pode faltar lançar */
  vazios: string[];
}

export function resumoDoAno(lojas: { vendas: Venda[] }[], ano: number, cfg: DeclaracaoCfg = {}, abertura?: string, hoje = new Date()): ResumoAno {
  const abriuNoAno = !!abertura && /^\d{4}-\d{2}$/.test(abertura) && Number(abertura.slice(0, 4)) === ano;
  const primeiro = abriuNoAno ? Number(abertura!.slice(5, 7)) : 1;
  const chaves = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const soma = lojas.map((l) => {
    const m = new Map<string, number>();
    for (const v of l.vendas) {
      if (v.cancelada || !v.quando) continue;
      const k = diaLocal(v.quando).slice(0, 7);
      if (k.startsWith(`${ano}-`)) m.set(k, (m.get(k) ?? 0) + v.total);
    }
    return m;
  });
  const meses = chaves.map((mes) => {
    const porLoja = soma.map((m) => m.get(mes) ?? 0);
    const sistema = porLoja.reduce((a, b) => a + b, 0);
    const fora = cfg.fora?.[mes] ?? 0;
    return { mes, porLoja, sistema, fora, total: sistema + fora };
  });
  const total = meses.reduce((a, m) => a + m.total, 0);
  const servicos = Math.min(total, cfg.servicos?.[ano] ?? 0);
  const limite = Math.round((tetoMei(ano) / 12) * (13 - primeiro));
  const atual = diaLocal(hoje).slice(0, 7);
  return {
    ano,
    meses,
    porLoja: lojas.map((_, i) => meses.reduce((a, m) => a + m.porLoja[i], 0)),
    fora: meses.reduce((a, m) => a + m.fora, 0),
    total,
    servicos,
    comercio: total - servicos,
    limite,
    passou: total > limite,
    vazios: meses.filter((m, i) => !m.total && m.mes < atual && i + 1 >= primeiro).map((m) => m.mes),
  };
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const nomeMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1] ?? mes;

/** Texto pronto para guardar ou mandar ao contador. */
export function textoDeclaracao(r: ResumoAno, nomes: string[], empregado?: boolean): string {
  return [
    `Receita bruta de ${r.ano}`,
    ...(nomes.length > 1 ? nomes.map((n, i) => `${n}: ${formatBRL(r.porLoja[i])}`) : []),
    ...(r.fora ? [`Vendas fora do sistema: ${formatBRL(r.fora)}`] : []),
    '',
    ...r.meses.filter((m) => m.total).map((m) => `${nomeMes(m.mes)}: ${formatBRL(m.total)}`),
    '',
    `Comércio e indústria: ${formatBRL(r.comercio)}`,
    `Serviços: ${formatBRL(r.servicos)}`,
    `Total do ano: ${formatBRL(r.total)}`,
    ...(empregado == null ? [] : [`Teve empregado: ${empregado ? 'sim' : 'não'}`]),
  ].join('\n').replace(/\u00a0/g, ' ');
}
