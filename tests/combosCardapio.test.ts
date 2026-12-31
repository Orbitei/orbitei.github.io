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

import { lerSabores, produtosDosSabores } from '../src/core/combosCardapio';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';
import { cartoesDaCategoria } from '../src/core/ordemCardapio';
import { cardapioNoPlano, itensDeFora } from '../src/core/plano';
describe('modelo com sabores', () => {
  const FOTO = 'data:image/jpeg;base64,AAAA';
  const sabores = lerSabores('Brigadeiro, Ninho\n- Limão\nbrigadeiro;');
  const prods = produtosDosSabores('Pote de doce', sabores, 1500, 'Doces');
  const g = { id: 'g1', nome: 'Pote de doce', desc: '', pergunta: 'Escolha os sabores', sabores: true as const, foto: FOTO, fotoG: 'foto-abc123', itens: prods.map((x, i) => ({ produtoId: x.id, rotulo: sabores[i] })) };
  const loja = (grupos: unknown[], ocultos: string[] = []) => ({ nomeFantasia: 'L', informacoes: '', telefone: '', logo: null, vitrine: { ocultos, grupos, visual: { estilo: 'restaurante' } } }) as never;
  const lista = { nome: '', produtos: prods, categorias: ['Doces'] } as never;
  it('separa por linha ou vírgula, sem repetir', () => {
    expect(sabores).toEqual(['Brigadeiro', 'Ninho', 'Limão']);
    expect(lerSabores('ninho, Coco', sabores)).toEqual(['Coco']);
    expect(prods[2]).toMatchObject({ nome: 'Pote de doce Limão', venda: 1500, categoria: 'Doces', custo: null });
  });
  it('publica a foto do modelo e aceita um sabor só', () => {
    const a = montarCardapio(lista, loja([g]), null).arquivo as { gr?: { sb?: number; f?: string; fg?: string; o: unknown[] }[] };
    expect(a.gr?.[0]).toMatchObject({ sb: 1, f: FOTO, fg: 'foto-abc123' });
    expect(a.gr?.[0].o).toHaveLength(3);
    const um = montarCardapio(lista, loja([g], [prods[0].id, prods[1].id]), null).arquivo as typeof a;
    expect(um.gr?.[0].o).toHaveLength(1);
    expect(cartoesDaCategoria(prods, 'Doces', vitrineDe(loja([g])))).toHaveLength(1);
  });
  it('rascunho não vai para o cardápio', () => {
    const r = { ...g, rascunho: true as const };
    expect(lerGrupos([r])[0].rascunho).toBe(true);
    const a = montarCardapio(lista, loja([r], prods.map((x) => x.id)), null).arquivo as unknown as { gr?: unknown[]; categorias: unknown[] };
    expect(a.gr).toBeUndefined();
    expect(a.categorias).toHaveLength(0);
    // produto que já vendia sozinho segue no ar enquanto o modelo é montado
    const b = montarCardapio(lista, loja([r], prods.slice(1).map((x) => x.id)), null).arquivo as unknown as { gr?: unknown[]; categorias: { itens: { gi?: string }[] }[] };
    expect(b.categorias[0].itens).toHaveLength(1);
    expect(b.categorias[0].itens[0].gi).toBeUndefined();
  });
  it('foto que não é imagem não passa', () => {
    expect(lerGrupos([{ ...g, foto: 'javascript:1', fotoG: '../x' }])[0]).not.toHaveProperty('foto');
    expect(lerGrupos([{ ...g, foto: 'javascript:1', fotoG: '../x' }])[0]).not.toHaveProperty('fotoG');
  });
  it('no plano Cardápio, o modelo inteiro conta como 1 item', () => {
    const muitos = produtosDosSabores('Item', Array.from({ length: 39 }, (_, i) => `n${i}`), 1000, 'Lanches');
    const r = montarCardapio({ nome: '', produtos: [...prods, ...muitos], categorias: ['Doces', 'Lanches'] } as never, loja([g]), null).arquivo;
    expect(itensDeFora(r, 'entrada')).toBe(0);
    const dentro = cardapioNoPlano(r, 'entrada', null as never) as { categorias: { itens: unknown[] }[] };
    expect(dentro.categorias.reduce((n, c) => n + c.itens.length, 0)).toBe(42);
  });
});
