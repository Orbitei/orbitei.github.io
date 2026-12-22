import { describe, it, expect } from 'vitest';
import { avaliar, comPrecoNa, descontoPct, MODELOS_PLATAFORMA, novaPlataforma, plataformasDaLoja, plataformasDe, precoNa, precoRedondo, resumoMes, vendaNaPlataforma, type Plataforma } from '../src/core/plataformas';
import type { Product, Settings } from '../src/types';

const cfg = (o: Partial<Settings> = {}): Settings => ({ custosFixos: [], custosVariaveis: [{ id: 'i', descricao: 'Simples', tipo: 'percentual', valor: 6 }], margem: { modo: 'margem', valor: 30 }, pagamentos: [], pagamentoBase: 'pix', rateio: { metodo: 'faturamento', faturamentoPrevisto: 0, quantidadePrevista: 0 }, ...o } as unknown as Settings);
const burger = (o: Partial<Product> = {}): Product => ({ id: 'b', nome: 'Smash', categoria: 'Lanches', unidade: 'un', custo: 900, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '', ...o });
const ifood: Plataforma = { id: 'ifood', ...MODELOS_PLATAFORMA[0].p };
const app99: Plataforma = { id: '99food', ...MODELOS_PLATAFORMA[2].p, comissao: 10 };

describe('outras plataformas', () => {
  it('desconto: comissão + taxa do app na parte paga pelo app', () => {
    expect(descontoPct(ifood)).toBe(15.2);
    expect(descontoPct({ ...ifood, comissao: 23, pagoNoApp: 50 })).toBe(24.6);
  });
  it('preço próprio por plataforma, ou o do balcão', () => {
    const p = burger({ precosApps: { ifood: 2400 } });
    expect(precoNa(p, 'ifood')).toBe(2400);
    expect(precoNa(p, '99food')).toBe(2000);
    expect(precoNa(burger({ precoIfood: 2300 }), 'ifood')).toBe(2300);
    const q = comPrecoNa(burger({ precoIfood: 2300 }), '99food', 2200);
    expect(q.precosApps).toEqual({ ifood: 2300, '99food': 2200 });
    expect(q.precoIfood).toBeUndefined();
    expect(comPrecoNa(q, '99food', 2000).precosApps).toEqual({ ifood: 2300 });
  });
  it('avalia o preço e sugere em ,90', () => {
    const a = avaliar(burger({ precosApps: { ifood: 2400 } }), cfg(), ifood);
    expect(a.taxa).toBe(365);
    expect(a.sobra).toBe(2400 - 365 - 144 - 900);
    expect(a.estado).toBe('bom');
    expect(avaliar(burger({ venda: 1500 }), cfg(), ifood).estado).toBe('baixo');
    expect(avaliar(burger({ venda: 1000 }), cfg(), ifood).estado).toBe('prejuizo');
    expect(avaliar(burger(), cfg(), ifood).sugerido).toBe(1890);
    expect(precoRedondo(2337)).toBe(2390);
  });
  it('lança a venda com o nome da plataforma e a comissão também na entrega', () => {
    const v = vendaNaPlataforma([{ produto: burger({ precosApps: { '99food': 2000 } }), qtd: 1 }], app99, '2026-12-21T20:00:00.000Z', 'Samara', 500)!;
    expect(v.total).toBe(2500);
    expect(v.taxa).toBe(250);
    expect(v.canal).toBe('99food');
    expect(v.pagamentoLabel).toBe('99Food');
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 1 }], { ...ifood, comissaoNaEntrega: false }, '2026-12-21T20:00:00.000Z', undefined, 500)!.taxa).toBe(320);
    expect(resumoMes([v], app99, '2026-12')).toEqual({ pedidos: 1, vendido: 2500, taxas: 250, mensalidade: 0, repasse: 2250 });
  });
  it('configuração: antiga só do iFood vira plataforma; ids únicos; limites', () => {
    expect(plataformasDaLoja({ ifood: { plano: 'entrega', comissao: 20 } })[0]).toMatchObject({ id: 'ifood', nome: 'iFood', comissao: 20 });
    expect(novaPlataforma('ifood-basico', [ifood]).id).toBe('ifood-2');
    expect(plataformasDe([{ id: 'x', comissao: 500 }, { id: '../' }])).toEqual([expect.objectContaining({ id: 'x', comissao: 60 })]);
  });
});
