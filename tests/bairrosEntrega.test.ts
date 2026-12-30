import { describe, expect, it } from 'vitest';
import { vitrineDe } from '../src/core/vitrine';
import { defaultStore } from '../src/core/defaults';

const entrega = (e: object) => vitrineDe({ ...defaultStore(), vitrine: { entrega: { ativa: true, taxa: 'combinar', valor: 0, retirada: true, ...e } } } as never).entrega!;

describe('taxa por bairro', () => {
  it('guarda nome e taxa; sem valor é grátis; repetido e vazio saem', () => {
    expect(entrega({ bairros: [{ nome: '  Caminho  da Alvorada ', taxa: 0 }, { nome: 'Centro', taxa: 500 }, { nome: 'CENTRO', taxa: 900 }, { nome: ' ' }, { nome: 'Piauí', taxa: -3 }, 'x'] }).bairros).toEqual([
      { nome: 'Caminho da Alvorada', taxa: 0 },
      { nome: 'Centro', taxa: 500 },
      { nome: 'Piauí', taxa: 0 },
    ]);
  });
  it('sem bairros, a loja continua como estava', () => {
    expect(entrega({})).not.toHaveProperty('bairros');
    expect(entrega({ bairros: 'a' })).not.toHaveProperty('bairros');
  });
});
