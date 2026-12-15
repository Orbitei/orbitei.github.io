import { describe, expect, it } from 'vitest';
import { diasAtras, raioX, saude } from '../src/core/raioX';
import type { Venda } from '../src/types';

const v = (id: string, quando: string, total: number, extra: Partial<Venda> = {}) => ({ id, quando, total, ...extra }) as Venda;

describe('raio-x da loja', () => {
  it('soma vendas, frequência, pedidos e conversão nos 30 dias', () => {
    const r = raioX(
      {
        '2026-12-15': { a: v('a', '2026-12-15T10:00:00Z', 3000), b: v('b', '2026-12-15T11:00:00Z', 1000, { cancelada: 'x' }) },
        '2026-12-01': { c: v('c', '2026-12-01T10:00:00Z', 2000) },
        '2026-11-01': { d: v('d', '2026-11-01T10:00:00Z', 2500) },
        '2026-10-01': { e: v('e', '2026-10-01T10:00:00Z', 9999) },
      },
      [{ criado: '2026-12-10T10:00:00Z', total: 4000, situacao: 'novo' }, { criado: '2026-12-11T10:00:00Z', total: 100, situacao: 'cancelado' }],
      { '2026-12-10': 40, '2026-12-14': 10, '2026-10-01': 99 },
      '2026-12-15',
    );
    expect(r).toMatchObject({ vendas: 2, faturamento: 5000, ticket: 2500, diasComVenda: 2, pedidos: 1, pedidosValor: 4000, visitas: 50, conversao: 2, faturamentoAntes: 2500 });
    expect(r.serie).toHaveLength(30);
    expect(r.serie.at(-1)).toEqual({ dia: '2026-12-15', total: 3000, vendas: 1 });
    expect(r.ultimaVenda).toBe('2026-12-15T10:00:00Z');
    expect(diasAtras('2026-03-01', 1)).toBe('2026-02-28');
  });
  it('saúde pelo último uso', () => {
    expect(saude('', '2026-12-15').tipo).toBe('nova');
    expect(saude('2026-12-14T20:00:00Z', '2026-12-15')).toEqual({ tipo: 'ativa', dias: 1 });
    expect(saude('2026-12-05T20:00:00Z', '2026-12-15').tipo).toBe('esfriando');
    expect(saude('2026-11-01T20:00:00Z', '2026-12-15').tipo).toBe('parada');
  });
});
