import { describe, expect, it } from 'vitest';
import { casar, itemPara, lerDescricao, lerProduto, ligarCertinhos } from '../src/core/descricaoFicha';
import type { FichasTecnicas, Insumo } from '../src/core/ficha';

const ins = (id: string, nome: string, unidade: Insumo['unidade'] = 'kg'): Insumo => ({ id, nome, qtd: 1, unidade, preco: 3000 });
const ft: FichasTecnicas = { insumos: [ins('pao', 'Pão brioche', 'un'), ins('blend', 'Blend bovino 90g'), ins('ched', 'Cheddar'), ins('cx', 'Caixa kraft', 'un')], fichas: [] };
ft.insumos[3].embalagem = true;

describe('descrição → ficha', () => {
  it('divide e lê a quantidade', () => {
    const p = lerDescricao('Smash: pão brioche, blend 90 g, 2 fatias de cheddar e maionese da casa.');
    expect(p.map((x) => x.nome)).toEqual(['Pão brioche', 'Blend', 'Cheddar', 'Maionese da casa']);
    expect(p[1]).toMatchObject({ qtd: 90, unidade: 'g' });
    expect(p[2]).toMatchObject({ qtd: 2, unidade: 'un' });
  });
  it('casa: igual liga, parecido pergunta, sem nada é novo; embalagem nunca', () => {
    expect(casar({ texto: '', nome: 'cheddar' }, ft.insumos).estado).toBe('ligado');
    expect(casar({ texto: '', nome: 'Blend' }, ft.insumos)).toMatchObject({ estado: 'parecido', alvo: { insumo: { id: 'blend' } } });
    expect(casar({ texto: '', nome: 'Maionese da casa' }, ft.insumos).estado).toBe('novo');
    expect(casar({ texto: '', nome: 'Caixa kraft' }, ft.insumos).estado).toBe('novo');
  });
  it('quantidade: escrita, senão "a compra rende"', () => {
    expect(itemPara(ft.insumos[1], { texto: '', nome: 'Blend', qtd: 90, unidade: 'g' }, ft)).toMatchObject({ qtd: 90, unidade: 'g' });
    expect(itemPara(ft.insumos[2], { texto: '', nome: 'Cheddar' }, ft)).toMatchObject({ rende: 40 });
    expect(itemPara(ft.insumos[0], { texto: '', nome: 'Pão' }, ft)).toMatchObject({ qtd: 1, unidade: 'un' });
  });
  it('combo: as partes viram os produtos da loja', () => {
    const produtos = [{ id: 'sd', nome: 'Smash Duplo' }, { id: 'bf', nome: 'Batata Frita' }, { id: 'cc', nome: 'Coca-Cola Lata' }];
    const combo = { id: 'c1', nome: 'Combo Smash Duplo Individual', categoria: 'Combos', ingredientes: '1 Smash Duplo + Batata frita + Coca-Cola lata' };
    const l = lerProduto(combo, ft, produtos);
    expect(l.map((x) => (x.casa.estado === 'novo' ? 'novo' : `${x.casa.estado}:${x.casa.alvo.nome}`))).toEqual(['ligado:Smash Duplo', 'ligado:Batata Frita', 'ligado:Coca-Cola Lata']);
    const r = ligarCertinhos(ft, [combo, ...produtos.map((p) => ({ ...p, categoria: 'x', ingredientes: '' }))]);
    expect(r.ft.fichas.find((f) => f.produtoId === 'c1')?.itens.map((i) => `${i.tipo}:${i.id}`)).toEqual(['produto:sd', 'produto:bf', 'produto:cc']);
  });
  it('liga em lote só o que bate certinho, sem repetir', () => {
    const prods = [{ id: 's', nome: 'Smash', categoria: 'Lanches', ingredientes: 'pão brioche, blend, cheddar' }];
    const r = ligarCertinhos(ft, prods);
    expect(r.itens).toBe(2);
    expect(ligarCertinhos(r.ft, prods).itens).toBe(0);
    expect(lerProduto(prods[0], r.ft).filter((l) => l.naReceita)).toHaveLength(2);
  });
});

describe('pendências da descrição', () => {
  it('"2 blends 90 g" = 180 g; não entra fica guardado; pendente bloqueia', async () => {
    const { lerDescricao, pendentesDaDescricao, ignorarNaReceita } = await import('../src/core/descricaoFicha');
    expect(lerDescricao('pão, 2 blends 90 g')[1]).toMatchObject({ qtd: 180, unidade: 'g' });
    const ft = { insumos: [{ id: 'p', nome: 'Pão', qtd: 10, unidade: 'un' as const, preco: 1000 }], fichas: [{ produtoId: 's', itens: [{ tipo: 'insumo' as const, id: 'p', qtd: 1, unidade: 'un' as const }] }] };
    const p = { id: 's', nome: 'Smash', categoria: 'Lanches', ingredientes: 'pão, alface' };
    expect(pendentesDaDescricao(p, ft)).toBe(1);
    expect(pendentesDaDescricao(p, ignorarNaReceita(ft, 's', ['Alface']))).toBe(0);
  });
});
