import { describe, expect, it } from 'vitest';
import { bebidasDoCombo, ignorarNaReceita, montarCombos, pendentesDaDescricao } from '../src/core/descricaoFicha';
import { calcularFicha, custosDasFichas, faltaParaOCusto, FICHAS_VAZIAS } from '../src/core/ficha';
import { juntarProduto } from '../src/core/juntarProduto';
import { NO_LUGAR, pedidoNoLugar, vendaLigada } from '../src/core/pedidoVenda';
import { pedidoParaPdv } from '../src/core/clientes';
import { montarCardapio } from '../src/core/vitrine';
import { defaultStore } from '../src/core/defaults';
import type { Pedido, Product, Venda } from '../src/types';

const p = (id: string, nome: string, categoria: string, custo: number | null, venda: number, ingredientes = ''): Product =>
  ({ id, nome, categoria, unidade: 'un', custo, custosAdicionais: 0, venda, propQtd: null, propUnidade: null, observacoes: '', ingredientes }) as Product;
const LOJA = [
  p('sd', 'Smash Duplo', 'Lanches', 900, 2499),
  p('bt', 'Batata Frita', 'Acompanhamentos', 300, 1199),
  p('cc', 'Coca-Cola Lata', 'Bebidas', 350, 700, 'Refrigerante lata 350ml de Coca-Cola.'),
  p('gl', 'Guaraná Lata', 'Bebidas', 280, 600, 'Refrigerante lata 350ml de Guaraná Antarctica.'),
  p('g1', 'Guaraná 1L', 'Bebidas', 550, 900, 'Refrigerante Guaraná Antarctica de 1 litro.'),
  p('ind', 'Combo Smash Duplo Individual', 'Combos', null, 3799, '1 Smash Duplo + batata frita + refrigerante lata.'),
  p('cas', 'Combo Smash Duplo Casal', 'Combos', null, 6199, '2 Smash Duplo + batata frita + refrigerante 1L.'),
  p('dois', 'Combo Turma', 'Combos', null, 9000, '4 Smash Duplo + batata frita + 2 refrigerantes 1L.'),
];

describe('custo do combo sai do que vem nele', () => {
  it('refrigerante do tamanho certo, o mais caro primeiro', () => {
    expect(bebidasDoCombo({ texto: 'refrigerante lata' }, LOJA).map((x) => x.id)).toEqual(['cc', 'gl']);
    expect(bebidasDoCombo({ texto: 'refrigerante 1L' }, LOJA).map((x) => x.id)).toEqual(['g1']);
    expect(bebidasDoCombo({ texto: 'refrigerante 2L' }, LOJA)).toEqual([]);
    expect(bebidasDoCombo({ texto: 'batata frita' }, LOJA)).toEqual([]);
  });
  it('monta a receita e o custo sozinho', () => {
    const ft = montarCombos(FICHAS_VAZIAS, LOJA);
    const c = new Map(custosDasFichas(ft, LOJA).map((x) => [x.id, x.custo]));
    expect(c.get('ind')).toBe(900 + 300 + 350);
    expect(c.get('cas')).toBe(1800 + 300 + 550);
    expect(c.get('dois')).toBe(3600 + 300 + 1100);
    expect(montarCombos(ft, LOJA)).toBe(ft);
  });
  it('bebida escolhida pela loja vale; o que ela tirou não volta', () => {
    const ft = { ...FICHAS_VAZIAS, fichas: [{ produtoId: 'ind', itens: ['sd', 'bt', 'gl'].map((id) => ({ tipo: 'produto' as const, id, qtd: 1, unidade: 'un' as const })) }] };
    expect(pendentesDaDescricao(LOJA[5], ft, LOJA)).toBe(0);
    expect(calcularFicha('ind', montarCombos(ft, LOJA), LOJA).custo).toBe(1480);
    const sem = ignorarNaReceita(FICHAS_VAZIAS, 'ind', ['Batata frita']);
    expect(montarCombos(sem, LOJA).fichas.find((f) => f.produtoId === 'ind')?.itens.map((i) => i.id)).toEqual(['sd', 'cc']);
  });
  it('parte que ninguém conhece: não monta; sem custo: diz o que falta', () => {
    const l = [...LOJA.slice(0, 5), p('x', 'Combo X', 'Combos', null, 1000, '1 Smash Duplo + sorvete')];
    expect(montarCombos(FICHAS_VAZIAS, l)).toBe(FICHAS_VAZIAS);
    const semBatata = LOJA.map((x) => (x.id === 'bt' ? { ...x, custo: null } : x));
    const ft = montarCombos(FICHAS_VAZIAS, semBatata);
    expect(custosDasFichas(ft, semBatata)).toEqual([]);
    expect(faltaParaOCusto('ind', ft, semBatata)).toEqual(['Batata Frita']);
  });
});

describe('arte do destaque por produto', () => {
  const ha = (x: Partial<Product>) => {
    const r = montarCardapio({ nome: 'L', categorias: ['Lanches'], produtos: [{ ...LOJA[0], ...x }] }, defaultStore(), null);
    return r.arquivo.categorias[0].itens[0].ha;
  };
  it('vai para o catálogo; solto só com foto sem fundo', () => {
    expect(ha({})).toBeUndefined();
    expect(ha({ arteD: 'mescla' })).toBe('mescla');
    expect(ha({ arteD: 'recorte' })).toBeUndefined();
    expect(ha({ arteD: 'recorte', fotoD: 'foto-abc1234' })).toBe('recorte');
  });
});

describe('salvar o cadastro não desfaz a venda', () => {
  const antes = { ...LOJA[0], estoque: 50 };
  it('mudou só o nome: o estoque de agora fica', () =>
    expect(juntarProduto(antes, { ...antes, nome: 'Novo' }, { ...antes, estoque: 49, venda: 2599 })).toMatchObject({ nome: 'Novo', estoque: 49, venda: 2599 }));
  it('digitou o estoque: vale o digitado', () => expect(juntarProduto(antes, { ...antes, estoque: 80 }, { ...antes, estoque: 49 }).estoque).toBe(80));
  it('lançou compra de 30: soma no de agora', () => expect(juntarProduto(antes, { ...antes, estoque: 80 }, { ...antes, estoque: 49 }, true).estoque).toBe(79));
  it('campo apagado sai', () => expect('ean' in juntarProduto({ ...antes, ean: '1' }, { ...antes, ean: undefined }, { ...antes, ean: '1' })).toBe(false));
});

describe('pedido e PDV', () => {
  const ped = (id: string, criado: string, obs = '', telefone = '(86) 99999-0000') => ({ id, criado, nome: 'Ana', telefone, endereco: '', obs, itens: [{ i: 'sd', n: 'Smash Duplo', g: 1, u: 'un', t: 2499 }], total: 2499, origem: '', situacao: 'novo' }) as Pedido;
  const v = (id: string, cancelada?: string) => ({ id, ...(cancelada ? { cancelada } : {}) }) as Venda;
  it('a venda pausada leva o número do pedido', () => expect(pedidoParaPdv(ped('a1', '2026-12-29T20:00:00.000Z'), LOJA, null).venda.pedido).toBe('a1'));
  it('acha a venda recebida no PDV', () => {
    expect(vendaLigada({ id: 'a1', vendaPausada: 'pausa9' }, [v('ped-a1')])?.id).toBe('ped-a1');
    expect(vendaLigada({ id: 'a1', vendaPausada: 'ped-a1' }, [v('ped-a1', 'x'), v('ped-a1-2')])?.id).toBe('ped-a1-2');
    expect(vendaLigada({ id: 'a1' }, [v('ped-a10')])).toBeUndefined();
  });
  it('pedido trocado: aponta o novo só com aviso, mesmo telefone e até 2 h', () => {
    const a = ped('a', '2026-12-29T20:00:00.000Z');
    const b = ped('b', '2026-12-29T20:10:00.000Z', `Retirada na loja\n${NO_LUGAR} no lugar do que mandei às 17h00.`, '86999990000');
    expect(pedidoNoLugar(a, [a, b])?.id).toBe('b');
    expect(pedidoNoLugar(b, [a, b])).toBeUndefined();
    expect(pedidoNoLugar(a, [a, { ...b, obs: '' }])).toBeUndefined();
  });
});
