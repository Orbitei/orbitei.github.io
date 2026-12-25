import { describe, expect, it } from 'vitest';
import { blocosDoCardapio, marcaDoCardapio, tabelaDeTamanhos, type ItemPdf } from '../src/export/modelos/conteudo';
import type { CardapioArquivo } from '../src/core/vitrine';

const i = (nome: string, preco: string, desc: string): ItemPdf => ({ id: nome, nome, preco, desc, un: '', antes: '', selo: '' });
const combos = [
  ...(['Jotta Classic|do Chef|41,99|63,99|115,99', 'Smash Original|Econômico|31,99|49,99|87,99'] as const).flatMap((l) => {
    const [base, n, p1, p2, p3] = l.split('|');
    return [i(`Combo ${n} Casal`, p2, `2 ${base} + batata frita + refrigerante 1L.`), i(`Combo ${n} Família`, p3, `4 ${base} + batata frita + refrigerante 1L.`), i(`Combo ${n} Individual`, p1, `1 ${base} + batata frita + refrigerante lata.`)];
  }),
];
describe('conteúdo dos modelos', () => {
  it('combos por tamanho viram tabela, sem perder quantidade nem bebida', () => {
    const t = tabelaDeTamanhos('Combos', combos)!;
    expect(t.colunas).toEqual([
      { nome: 'Individual', sub: '1 lanche + refrigerante lata' },
      { nome: 'Casal', sub: '2 lanches + refrigerante 1L' },
      { nome: 'Família', sub: '4 lanches + refrigerante 1L' },
    ]);
    expect(t.nota).toBe('Todos com batata frita');
    expect(t.linhas.map((l) => [l.nome, l.sub, ...l.precos])).toEqual([
      ['Econômico', 'Smash Original', '31,99', '49,99', '87,99'],
      ['do Chef', 'Jotta Classic', '41,99', '63,99', '115,99'],
    ]);
  });
  it('se um combo foge do padrão, volta a ser lista com o texto inteiro', () => {
    expect(tabelaDeTamanhos('Combos', combos.map((c, k) => (k === 0 ? { ...c, desc: '2 Jotta Classic + anel de cebola + suco + refrigerante 1L.' } : c)))).toBeNull();
    expect(tabelaDeTamanhos('Combos', combos.slice(1))).toBeNull();
    expect(tabelaDeTamanhos('Combos', combos.map((c, k) => (k === 0 ? { ...c, antes: '70,00' } : c)))).toBeNull();
  });
  it('nomes e descrições compridos saem inteiros; item em falta sai', () => {
    const longo = 'Batata Frita + Queijo Muçarela Gratinado + Bacon + Calabresa';
    const desc = 'x'.repeat(30) + ' ' + 'palavra '.repeat(40).trim();
    const a = { loja: { estilo: 'restaurante' }, categorias: [{ nome: 'Batatas', itens: [{ i: '1', n: longo, pu: 2499, ud: 'unidade', ig: desc }, { i: '2', n: 'Fora', pu: 1, eg: 1 }] }], ad: [{ i: 'a', n: 'Bacon', p: 400, m: 5 }], ms: [{ n: 'Monte', x: '', b: '1', a: ['a'], p: [] }] } as unknown as CardapioArquivo;
    const [b, ad] = blocosDoCardapio(a);
    expect(b.tipo === 'lista' && b.itens).toMatchObject([{ nome: longo, desc, preco: '24,99' }]);
    expect(ad).toMatchObject({ tipo: 'adicionais', itens: [{ nome: 'Bacon', preco: '+4,00' }] });
    const antes = marcaDoCardapio(a);
    a.categorias[0].itens[0].pu = 2599;
    expect(marcaDoCardapio(a)).not.toBe(antes);
  });
});
