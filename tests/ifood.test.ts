import { describe, it, expect } from 'vitest';
import { avaliarIfood, descontoIfoodPct, PLANOS_IFOOD, precoRedondo, resumoIfoodMes, vendaIfood, ifoodDe } from '../src/core/ifood';
import type { Product, Settings } from '../src/types';

const cfg = (o: Partial<Settings> = {}): Settings => ({ custosFixos: [], custosVariaveis: [{ id: 'i', descricao: 'Simples', tipo: 'percentual', valor: 6 }], margem: { modo: 'margem', valor: 30 }, pagamentos: [], pagamentoBase: 'pix', rateio: { metodo: 'faturamento', faturamentoPrevisto: 0, quantidadePrevista: 0 }, ...o } as unknown as Settings);
const burger = (o: Partial<Product> = {}): Product => ({ id: 'b', nome: 'Smash', categoria: 'Lanches', unidade: 'un', custo: 900, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '', ...o });

describe('iFood', () => {
  it('desconto do plano básico: 12% + 3,2% do app', () => {
    expect(descontoIfoodPct(PLANOS_IFOOD.basico.cfg)).toBe(15.2);
    expect(descontoIfoodPct({ ...PLANOS_IFOOD.entrega.cfg, pagoNoApp: 50 })).toBe(24.6);
  });
  it('avalia o preço: sobra depois do iFood e do imposto', () => {
    const a = avaliarIfood(burger({ precoIfood: 2400 }), cfg());
    expect(a.ifood).toBe(365);
    expect(a.outros).toBe(144);
    expect(a.sobra).toBe(2400 - 365 - 144 - 900);
    expect(a.estado).toBe('bom');
    // mesmo preço do balcão no iFood: sobra pouco
    expect(avaliarIfood(burger({ venda: 1500 }), cfg()).estado).toBe('baixo');
    expect(avaliarIfood(burger({ precoIfood: 1000 }), cfg()).estado).toBe('prejuizo');
  });
  it('sugere o preço que mantém a margem da loja, em ,90', () => {
    // 900 ÷ (1 − 0,152 − 0,06 − 0,30) = 1844 → R$ 18,90
    expect(avaliarIfood(burger(), cfg()).sugerido).toBe(1890);
    expect(precoRedondo(2337)).toBe(2390);
    expect(precoRedondo(2390)).toBe(2390);
  });
  it('lança a venda com o preço do iFood e a comissão como taxa', () => {
    const v = vendaIfood([{ produto: burger({ precoIfood: 2400 }), qtd: 2 }], cfg(), '2026-12-21T20:00:00.000Z')!;
    expect(v.total).toBe(4800);
    expect(v.taxa).toBe(730);
    expect(v.canal).toBe('ifood');
    expect(v.itens[0].custo).toBe(1800);
    const r = resumoIfoodMes([v], cfg(), '2026-12');
    expect(r).toEqual({ pedidos: 1, vendido: 4800, taxas: 730, mensalidade: 0, repasse: 4070 });
  });
  it('lê a configuração com limites', () => {
    expect(ifoodDe({ plano: 'entrega', comissao: 500 })?.comissao).toBe(60);
    expect(ifoodDe(null)).toBeUndefined();
  });
});

describe('iFood: taxa de entrega', () => {
  it('a comissão pega também a entrega cobrada do cliente', () => {
    const v = vendaIfood([{ produto: burger({ precoIfood: 2000 }), qtd: 1 }], cfg(), '2026-12-21T20:00:00.000Z', undefined, 500)!;
    expect(v.total).toBe(2500);
    expect(v.entrega).toBe(500);
    // 12% de 25,00 + 3,2% de 25,00
    expect(v.taxa).toBe(380);
    const sem = vendaIfood([{ produto: burger({ precoIfood: 2000 }), qtd: 1 }], cfg({ ifood: { ...PLANOS_IFOOD.basico.cfg, comissaoNaEntrega: false } } as Partial<Settings>), '2026-12-21T20:00:00.000Z', undefined, 500)!;
    expect(sem.taxa).toBe(320);
  });
});
