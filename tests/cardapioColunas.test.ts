import { describe, expect, it } from 'vitest';
import { textoDaPagina, type Pedaco } from '../src/import/cardapioPdf';
import { lerCardapioTexto } from '../src/core/cardapioTexto';

const p = (t: string, x: number, y: number, h = 10, fonte = 'n'): Pedaco => ({ t, x, y, w: t.length * h * 0.5, h, fonte });
/** nome e preço na mesma linha, descrição em duas linhas com letra menor */
const produto = (x: number, y: number, nome: string, preco: string, d1 = '', d2 = '') => [p(nome, x, y), p(preco, x + 170, y), ...(d1 ? [p(d1, x, y - 12, 9, 'd')] : []), ...(d2 ? [p(d2, x, y - 23, 9, 'd')] : [])];
const ler = (ps: Pedaco[]) => lerCardapioTexto(textoDaPagina(ps)).map((i) => [i.categoria, i.nome, i.preco, i.descricao]);

describe('cardápio em PDF', () => {
  it('duas colunas lado a lado: lê uma inteira e depois a outra, sem misturar', () => {
    const r = ler([
      p('Massas', 30, 700, 14), p('Sucos', 320, 700, 14),
      ...produto(30, 680, 'Bolonhesa', 'R$ 35,00', 'Espaguete, molho bolonhesa e cheiro-', 'verde'),
      ...produto(320, 680, 'Suco de Caju', 'R$ 12,50'),
      ...produto(30, 640, 'Nordestina', 'a partir de R$ 59,90', 'Carne de sol, queijo coalho', 'e parmesão'),
      ...produto(320, 640, 'Detox', 'R$ 17,99', 'Abacaxi, couve e gengibre'),
    ]);
    expect(r).toEqual([
      ['Massas', 'Bolonhesa', 3500, 'Espaguete, molho bolonhesa e cheiro-verde'],
      ['Massas', 'Nordestina', 5990, 'Preço a partir deste valor. Carne de sol, queijo coalho e parmesão'],
      ['Sucos', 'Suco De Caju'.replace('De', 'de'), 1250, ''],
      ['Sucos', 'Detox', 1799, 'Abacaxi, couve e gengibre'],
    ]);
  });
  it('nome à esquerda e preço à direita é uma coluna só', () => {
    expect(ler([p('LANCHES', 30, 700), ...[0, 1, 2, 3, 4].flatMap((i) => [p(`Lanche ${'ABCDE'[i]}bc`, 30, 680 - i * 30), p(`R$ 1${i},00`, 480, 680 - i * 30)])]).map((x) => [x[1], x[2]])).toEqual([['Lanche Abc', 1000], ['Lanche Bbc', 1100], ['Lanche Cbc', 1200], ['Lanche Dbc', 1300], ['Lanche Ebc', 1400]]);
  });
  it('nome do produto em letra grande e preço na linha da descrição', () => {
    expect(ler([p('Burgers', 30, 740, 20), p('Bacon Supremo', 30, 700, 14), p('Pão, carne, cheddar,', 30, 685, 9, 'd'), p('R$ 31,90', 300, 685), p('bacon e barbecue.', 30, 674, 9, 'd'), p('Verde Leve', 30, 640, 14), p('Pão integral e alface.', 30, 625, 9, 'd'), p('R$ 26,90', 300, 625)])).toEqual([
      ['Burgers', 'Bacon Supremo', 3190, 'Pão, carne, cheddar, bacon e barbecue.'],
      ['Burgers', 'Verde Leve', 2690, 'Pão integral e alface.'],
    ]);
  });
  it('nome grande com o preço sozinho embaixo; categoria com um produto só continua categoria', () => {
    expect(ler([p('Burgers', 30, 740, 20), p('Mais pedido', 30, 718, 8), p('Egg Brasa', 30, 700, 12.5), p('Pão, carne, ovo', 30, 687, 9, 'd'), p('e molho da casa.', 30, 675, 9, 'd'), p('R$ 28,90', 30, 657, 13, 'v'), p('orbitei.github.io/cardapio', 30, 22, 7), p('1 de 7', 260, 22, 7)])).toEqual([['Burgers', 'Egg Brasa', 2890, 'Pão, carne, ovo e molho da casa.']]);
    expect(ler([p('Outros', 30, 700, 14), p('Lasanha', 30, 684), p('Presunto, mussarela', 30, 672, 9, 'd'), p('R$ 59,90', 30, 658)])).toEqual([['Outros', 'Lasanha', 5990, 'Presunto, mussarela']]);
  });
  it('preço embaixo do nome, antes ou depois da descrição', () => {
    const t = (d: number, r: number) => ler([p('Wraps', 30, 700, 14), ...[0, 1].flatMap((i) => [p(['Wrap de Filé', 'Wrap de Frango'][i], 30, 680 - i * 60), p('Folhas, tomate e molho', 30, 680 - i * 60 - d, 9, 'd'), p('R$ 39,90', 30, 680 - i * 60 - r)])]);
    const certo = [['Wraps', 'Wrap de Filé', 3990, 'Folhas, tomate e molho'], ['Wraps', 'Wrap de Frango', 3990, 'Folhas, tomate e molho']];
    expect(t(12, 25)).toEqual(certo);
    expect(t(25, 13)).toEqual(certo);
  });
});
