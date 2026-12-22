import { describe, expect, it } from 'vitest';
import { importarItens, lerCardapioTexto } from '../src/core/cardapioTexto';

const CARDAPIO = `
LANCHES
X-Burguer ............ R$ 18,90
pão brioche, carne 150 g, queijo e molho da casa
X-Bacon - Pão, carne, bacon crocante e cheddar   R$ 24,90
Smash Duplo
R$ 29,90
BEBIDAS
Coca-Cola lata 6,00
Suco natural 300 ml 8,00 / 500 ml 11,00
@jottavburguer
`;

describe('ler cardápio em texto', () => {
  const r = lerCardapioTexto(CARDAPIO);
  it('acha categorias, nomes e preços', () => {
    expect(r.map((x) => [x.categoria, x.nome, x.preco])).toEqual([
      ['Lanches', 'X-Burguer', 1890],
      ['Lanches', 'X-Bacon', 2490],
      ['Lanches', 'Smash Duplo', 2990],
      ['Bebidas', 'Coca-Cola lata', 600],
      ['Bebidas', 'Suco natural 300 ml', 800],
    ]);
  });
  it('descrição da linha de baixo, depois do traço e outros tamanhos', () => {
    expect(r[0].descricao).toBe('pão brioche, carne 150 g, queijo e molho da casa');
    expect(r[1].descricao).toBe('Pão, carne, bacon crocante e cheddar');
    expect(r[4].descricao).toContain('Outros tamanhos: R$ 11,00');
  });
  it('importa como produtos novos, com categoria e desfazer', () => {
    const imp = importarItens(r, [], ['Lanches']);
    expect(imp.produtos).toHaveLength(5);
    expect(imp.produtos[0]).toMatchObject({ nome: 'X-Burguer', venda: 1890, unidade: 'un', ingredientes: 'pão brioche, carne 150 g, queijo e molho da casa' });
    expect(imp.registro.categoriasAdicionadas).toEqual(['Bebidas']);
    expect(imp.registro.adicionados).toHaveLength(5);
  });
});

describe('descrição curta logo abaixo do produto', () => {
  it('não vira categoria', async () => {
    const { lerCardapioTexto } = await import('../src/core/cardapioTexto');
    const r = lerCardapioTexto('LANCHES\nX-Burguer R$ 25,90\nPão, carne 150g e queijo\nX-Salada R$ 28,50\nBatata frita R$ 14,90\nporção 300 g com sal\nBEBIDAS\nCoca R$ 7,00');
    expect(r.map((x) => [x.nome, x.categoria])).toEqual([['X-Burguer', 'Lanches'], ['X-Salada', 'Lanches'], ['Batata frita', 'Lanches'], ['Coca', 'Bebidas']]);
    expect(r[0].descricao).toBe('Pão, carne 150g e queijo');
    expect(r[2].descricao).toBe('porção 300 g com sal');
  });
});
