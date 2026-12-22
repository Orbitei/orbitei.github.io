import { describe, expect, it } from 'vitest';
import { aplicarRegime, impostoAtual, limiteMei, LIMITE_MEI } from '../src/core/regime';
import { defaultSettings } from '../src/core/defaults';
import type { Venda } from '../src/types';

const base = { ...defaultSettings(), custosFixos: [{ id: 'a', descricao: 'Aluguel', valor: 100000 }], custosVariaveis: [] };

describe('regime de imposto', () => {
  it('MEI põe o DAS fixo; trocar para Simples tira o DAS e põe 4%', () => {
    const mei = aplicarRegime(base, 'mei');
    expect(mei.regime).toBe('mei');
    expect(impostoAtual(mei)).toEqual({ tipo: 'fixo', valor: 8205 });
    expect(mei.custosFixos).toHaveLength(2);
    const simples = aplicarRegime(mei, 'simples');
    expect(simples.custosFixos.map((c) => c.descricao)).toEqual(['Aluguel']);
    expect(impostoAtual(simples)).toEqual({ tipo: 'pct', valor: 4 });
  });
  it('valor informado vence a sugestão e não duplica', () => {
    const s = aplicarRegime(aplicarRegime(base, 'simples'), 'simples', 6.5);
    expect(s.custosVariaveis.filter((c) => c.descricao.startsWith('Imposto'))).toHaveLength(1);
    expect(impostoAtual(s)?.valor).toBe(6.5);
  });
  it('sem CNPJ tira o imposto', () => {
    expect(impostoAtual(aplicarRegime(aplicarRegime(base, 'presumido'), 'sem-cnpj'))).toBeNull();
  });
  it('limite do MEI no ano', () => {
    const v = (quando: string, total: number, cancelada?: string) => ({ id: quando + total, quando, total, cancelada, itens: [] }) as unknown as Venda;
    const r = limiteMei([v('2026-03-01T10:00:00', 4_000_000), v('2026-06-01T10:00:00', 1_000_000, '2026-06-02T00:00:00'), v('2025-12-01T10:00:00', 9_000_000)], new Date(2026, 5, 30));
    expect(r.total).toBe(4_000_000);
    expect(r.estado).toBe('passa');
    expect(limiteMei([v('2026-01-01T10:00:00', LIMITE_MEI + 1)], new Date(2026, 1, 1)).estado).toBe('passou');
  });
});
