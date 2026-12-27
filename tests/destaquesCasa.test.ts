import { describe, expect, it } from 'vitest';
import { casaDe, casaParaCardapio, dividirTitulo, novoDestaque, situacoes } from '../src/core/destaquesCasa';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';
import { defaultStore } from '../src/core/defaults';

const cat = new Set(['a', 'b', 'c', 'd']);
const d = (tipo: 'novidade' | 'promocao' | 'combo' | 'recado', o = {}) => ({ ...novoDestaque(tipo, { id: 'a', nome: 'Duplo Brutão' }), ...o });
describe('destaques da casa', () => {
  it('divide o nome em duas linhas parecidas', () => {
    expect(dividirTitulo('Duplo Brutão')).toEqual(['Duplo', 'Brutão']);
    expect(dividirTitulo('Combo do Chef Individual')).toEqual(['Combo do Chef', 'Individual']);
    expect(dividirTitulo('Xerife')).toEqual(['Xerife', '']);
    expect(dividirTitulo('  ')).toEqual(['', '']);
  });
  it('só 3 no ar, na ordem, dentro do prazo e com produto no catálogo; recado dispensa produto', () => {
    const l = [d('novidade', { ate: '2026-12-01' }), d('combo', { produto: 'zz' }), d('novidade'), d('recado', { produto: undefined, linha1: 'Dia 31', linha2: 'até 23h' }), d('promocao', { ativo: false }), d('promocao'), d('combo'), d('recado', { linha1: '', linha2: '' })];
    expect(situacoes(l, cat, '2026-12-27')).toEqual(['venceu', 'sem-produto', 'no-ar', 'no-ar', 'desligado', 'no-ar', 'fila', 'sem-titulo']);
    expect(casaParaCardapio(l, cat, '2026-12-27')).toEqual([{ t: 'n', i: 'a', a: 'Duplo', b: 'Brutão' }, { t: 'r', a: 'Dia 31', b: 'até 23h' }, { t: 'p', i: 'a', a: 'Duplo', b: 'Brutão' }]);
  });
  it('lê com segurança e converte a novidade antiga', () => {
    expect(casaDe([null, { id: 'x', tipo: 'hack' }, { id: 'y', tipo: 'recado', linha1: 'a'.repeat(99), ate: 'x', ativo: 1 }])).toEqual([{ id: 'y', tipo: 'recado', ativo: false, linha1: 'a'.repeat(16), linha2: '', texto: '', botao: '' }]);
    const v = vitrineDe({ ...defaultStore(), vitrine: { novidade: { ativo: true, titulo: 'Chegou o Brutão', texto: 'Oi', produtos: ['a'], ate: '2027-01-10' } } } as never);
    expect(v.casa).toMatchObject([{ tipo: 'novidade', ativo: true, produto: 'a', linha1: 'Chegou', linha2: 'o Brutão', ate: '2027-01-10' }]);
    expect(vitrineDe({ ...defaultStore(), vitrine: { casa: [], novidade: { ativo: true, titulo: 'x', texto: '', produtos: ['a'] } } } as never).casa).toEqual([]);
  });
  it('sai no arquivo do catálogo', () => {
    const p = { id: 'a', nome: 'Duplo Brutão', categoria: 'L', unidade: 'un', custo: 1, custosAdicionais: 0, venda: 3799, propQtd: null, propUnidade: null, observacoes: '' };
    const r = montarCardapio({ nome: 'L', categorias: ['L'], produtos: [p] } as never, { ...defaultStore(), vitrine: { ...vitrineDe(undefined), casa: [d('novidade')] } }, null);
    expect(r.arquivo.dc).toEqual([{ t: 'n', i: 'a', a: 'Duplo', b: 'Brutão' }]);
  });
});
