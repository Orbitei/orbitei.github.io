import { describe, expect, it } from 'vitest';
import { lerGrupos, sugerirChamada, sugerirGruposCombos } from '../src/core/combosCardapio';
import type { Product } from '../src/types';

const p = (id: string, nome: string, venda: number, ingredientes: string) => ({ id, nome, categoria: 'Combos', unidade: 'un', custo: null, custosAdicionais: 0, venda, propQtd: null, propUnidade: null, observacoes: '', ingredientes }) as Product;

describe('combos com escolha', () => {
  it('junta por tamanho e tira o lanche da descrição', () => {
    const g = sugerirGruposCombos([
      p('a', 'Combo do Chef Casal', 6399, '2 Jotta Classic + batata frita + refrigerante 1L.'),
      p('b', 'Combo Econômico Casal', 4999, '2 Smash Original + batata frita + refrigerante 1L.'),
      p('c', 'Combo Premium Individual', 5399, '1 Duplo Brutão + batata + lata.'),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ nome: 'Combo Casal', desc: '2 lanches + batata frita + refrigerante 1L', selo: 'Mais pedido' });
    expect(g[0].itens.map((i) => i.rotulo)).toEqual(['Smash Original', 'Jotta Classic']);
    expect(lerGrupos([...g, { id: 'x', nome: 'só um', itens: [{ produtoId: 'a' }] }])).toHaveLength(1);
  });
  it('frase curta pelo tipo do produto', () => {
    expect(sugerirChamada({ nome: 'Batata + Molho + Bacon', categoria: 'Acompanhamentos' })).toMatch(/Crocante|acompanhar/);
    expect(sugerirChamada({ nome: 'Coca-Cola Lata', categoria: 'Bebidas' })).toMatch(/Gelad|sede/);
  });
});

import { pedidoParaPdv } from '../src/core/clientes';
describe('pedido com adicionais no PDV', () => {
  it('o que veio depois do nome vai escrito na linha', () => {
    const prod = { id: 'x', nome: 'Duplo Cheddar', categoria: 'Burgers', unidade: 'un', custo: null, custosAdicionais: 0, venda: 3290, propQtd: null, propUnidade: null, observacoes: '' } as Product;
    const ped = { id: 'p', criado: '', nome: 'Ana', telefone: '', endereco: '', obs: '', itens: [{ i: 'x', n: 'Duplo Cheddar + Bacon, 2x Cheddar', g: 1, t: 4590, u: 'unidade' }], total: 4590, origem: 'catalogo', situacao: 'novo' } as never;
    const { venda } = pedidoParaPdv(ped, [prod], null);
    expect(venda.linhas[0]).toMatchObject({ produtoId: 'x', total: 4590, extra: 'Bacon, 2x Cheddar' });
  });
});
