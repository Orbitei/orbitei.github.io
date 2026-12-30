import { describe, expect, it } from 'vitest';
import { CONFIG_PRIVADA } from '../src/nuvem/modelo';
import { aplicarRegime, impostoAtual, limiteMei, tetoMei } from '../src/core/regime';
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
    expect(limiteMei([v('2026-01-01T10:00:00', tetoMei(2026) + 1)], new Date(2026, 1, 1)).estado).toBe('passou');
    // teto de cada ano (LC 238/2026) e proporcional para quem abriu no ano
    expect([2026, 2027, 2028].map(tetoMei)).toEqual([8_100_000, 11_000_000, 14_000_000]);
    expect(limiteMei([v('2027-03-01T10:00:00', 9_000_000)], new Date(2027, 11, 20)).estado).toBe('perto');
    expect(limiteMei([v('2026-08-01T10:00:00', 4_140_000)], new Date(2026, 9, 1), '2026-07')).toMatchObject({ limite: 4_050_000, estado: 'passou' });
    // 31/12 às 22h30 ainda é deste ano, no relógio da loja
    expect(limiteMei([v(new Date(2026, 11, 31, 22, 30).toISOString(), 1000)], new Date(2026, 11, 31, 23)).total).toBe(1000);
  });
  it('a escolha das lojas do mesmo CNPJ fica na parte privada', () => {
    expect(CONFIG_PRIVADA).toContain('meiOutras');
  });
});
