import { describe, expect, it } from 'vitest';
import type { CupomCardapio } from '../src/types';
import { cupomNaVenda, cuponsDoPdv } from '../src/core/cupons';

const c = (x: Partial<CupomCardapio>): CupomCardapio => ({ id: 'x', codigo: 'BRUTAO10', tipo: 'pct', valor: 10, minimo: 0, ativo: true, ...x });
const dia = '2026-12-29';
const lista = [c({}), c({ id: 'y', codigo: 'CINCO', tipo: 'valor', valor: 500, minimo: 3000 }), c({ id: 'z', codigo: 'VELHO', ate: '2026-12-28' }), c({ id: 'w', codigo: 'OFF', ativo: false }), c({ id: 'l', codigo: 'VIZ', lote: { codigos: ['VIZ7K3P', 'VIZ2222'], usados: ['VIZ2222'] } })];

describe('cupom no PDV', () => {
  it('só oferece os ativos e no prazo; panfleto fica para digitar', () => {
    expect(cuponsDoPdv(lista, dia).map((x) => x.codigo)).toEqual(['BRUTAO10', 'CINCO']);
  });
  it('mesma conta do catálogo, com compra mínima e validade', () => {
    expect(cupomNaVenda(lista, 'brutao10', 3799, dia)).toEqual({ ok: true, codigo: 'BRUTAO10', desconto: 380 });
    expect(cupomNaVenda(lista, 'CINCO', 2999, dia).ok).toBe(false);
    expect(cupomNaVenda(lista, 'CINCO', 3000, dia)).toMatchObject({ desconto: 500 });
    expect([cupomNaVenda(lista, 'VELHO', 5000, dia).ok, cupomNaVenda(lista, 'OFF', 5000, dia).ok]).toEqual([false, false]);
  });
  it('código de panfleto vale uma vez, também quando foi usado em outra venda do PDV', () => {
    expect(cupomNaVenda(lista, 'viz7k3p', 2000, dia)).toMatchObject({ ok: true, desconto: 200 });
    expect(cupomNaVenda(lista, 'VIZ7K3P', 2000, dia, ['VIZ7K3P']).ok).toBe(false);
    expect(cupomNaVenda(lista, 'VIZ2222', 2000, dia).ok).toBe(false);
    // cupom comum pode repetir
    expect(cupomNaVenda(lista, 'BRUTAO10', 2000, dia, ['BRUTAO10']).ok).toBe(true);
  });
});
