/**
 * Raio-X de uma loja para o painel da Ominis: só números somados (vendas, pedidos, visitas, uso).
 * Nenhum nome de cliente sai daqui. Lógica pura, para testar.
 */
import type { Venda } from '../types';

export interface PedidoResumo {
  criado: string;
  total: number;
  situacao: string;
}

export interface RaioX {
  dias: number;
  vendas: number;
  faturamento: number;
  ticket: number;
  /** dias com pelo menos uma venda */
  diasComVenda: number;
  ultimaVenda: string;
  /** vendas por dia, do mais antigo a hoje */
  serie: { dia: string; total: number; vendas: number }[];
  pedidos: number;
  pedidosValor: number;
  visitas: number;
  /** pedidos / visitas, em % (null sem visitas) */
  conversao: number | null;
  /** número de vendas dos `dias` anteriores, para comparar */
  vendasAntes: number;
  /** faturamento dos `dias` anteriores, para comparar */
  faturamentoAntes: number;
}

/** O dia no Brasil: depois das 21h o relógio UTC já virou o dia seguinte. */
const diaBR = (iso: string): string => {
  const t = iso.length > 10 ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? iso.slice(0, 10) : new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
};

export function diasAtras(hoje: string, n: number): string {
  const [a, m, d] = hoje.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10);
}

/**
 * `vendasDia`: dia → vendas daquele dia (busque 2× `dias` para comparar com o período anterior).
 * `visitasDia`: dia → visitas.
 */
export function raioX(vendasDia: Record<string, Record<string, Venda>>, pedidos: PedidoResumo[], visitasDia: Record<string, number>, hoje: string, dias = 30): RaioX {
  const ini = diasAtras(hoje, dias - 1);
  const iniAntes = diasAtras(hoje, dias * 2 - 1);
  const serie = Array.from({ length: dias }, (_, i) => ({ dia: diasAtras(hoje, dias - 1 - i), total: 0, vendas: 0 }));
  const porDia = new Map(serie.map((s) => [s.dia, s]));
  let vendas = 0, faturamento = 0, faturamentoAntes = 0, vendasAntes = 0, ultimaVenda = '';
  for (const [dia, mapa] of Object.entries(vendasDia)) {
    for (const v of Object.values(mapa ?? {})) {
      if (!v || v.cancelada) continue;
      const t = Number(v.total) || 0;
      if (dia >= ini && dia <= hoje) {
        vendas++;
        faturamento += t;
        const s = porDia.get(dia);
        if (s) {
          s.total += t;
          s.vendas++;
        }
        if ((v.quando ?? dia) > ultimaVenda) ultimaVenda = v.quando ?? dia;
      } else if (dia >= iniAntes && dia < ini) {
        faturamentoAntes += t;
        vendasAntes++;
      }
    }
  }
  const noPeriodo = pedidos.filter((p) => diaBR(p.criado) >= ini && p.situacao !== 'cancelado');
  const visitas = Object.entries(visitasDia).reduce((a, [d, n]) => a + (d >= ini && d <= hoje ? n : 0), 0);
  return {
    dias,
    vendas,
    faturamento,
    ticket: vendas ? Math.round(faturamento / vendas) : 0,
    diasComVenda: serie.filter((s) => s.vendas > 0).length,
    ultimaVenda,
    serie,
    pedidos: noPeriodo.length,
    pedidosValor: noPeriodo.reduce((a, p) => a + (Number(p.total) || 0), 0),
    visitas,
    conversao: visitas ? Math.round((noPeriodo.length / visitas) * 1000) / 10 : null,
    faturamentoAntes,
    vendasAntes,
  };
}

/** A última venda de um dia ('' = nenhuma). Cancelar também é usar o sistema. */
export const ultimaVendaDe = (d: { dia?: string; v?: Record<string, Venda> } | undefined): string =>
  Object.values(d?.v ?? {}).reduce((m, x) => { const q = x?.quando ?? d?.dia ?? ''; return q > m ? q : m; }, '');

export type Saude = 'ativa' | 'esfriando' | 'parada' | 'nova';
export const SAUDE: Record<Saude, { nome: string; tom: 'ok' | 'warn' | 'bad' | 'info' }> = {
  ativa: { nome: 'Usando', tom: 'ok' },
  esfriando: { nome: 'Esfriando', tom: 'warn' },
  parada: { nome: 'Parada', tom: 'bad' },
  nova: { nome: 'Sem uso ainda', tom: 'info' },
};

/** Saúde pelo último uso do sistema (venda, cadastro, mudança): até 3 dias usando, até 14 esfriando, depois parada. */
export function saude(ultimoUso: string, hoje: string): { tipo: Saude; dias: number | null } {
  if (!ultimoUso) return { tipo: 'nova', dias: null };
  const dias = Math.max(0, Math.round((Date.parse(hoje) - Date.parse(diaBR(ultimoUso))) / 86400000));
  return { tipo: dias <= 3 ? 'ativa' : dias <= 14 ? 'esfriando' : 'parada', dias };
}
