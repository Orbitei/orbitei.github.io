/** Achados da vistoria de relatórios: esperado x obtido, com os mesmos números. */
import { describe, expect, it } from 'vitest';
import { itemVenda } from '../src/core/vendas';
import { completarCustos, curvaABC, fracaoDoMes, periodoAnterior, ranking, resultado } from '../src/core/relatorios';
import { defaultSettings } from '../src/core/defaults';
import type { Product, Settings, Venda } from '../src/types';

const prod = (o: Partial<Product> = {}): Product => ({ id: 'p', nome: 'X', categoria: 'L', unidade: 'un', custo: 1000, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '', ...o });
const venda = (o: Partial<Venda> = {}): Venda => ({ id: 'v', quando: new Date(2026, 10, 10, 12).toISOString(), itens: [{ produtoId: 'p', nome: 'X', qtd: 1, unidade: 'un', total: 2000, custo: 1000 }], desconto: 0, total: 2000, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '', ...o });
const NOV = { de: '2026-11-01', ate: '2026-11-30' };
const cfg = (o: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), custosFixos: [], custosVariaveis: [], ...o });

describe('números certos', () => {
  it('embalagem de R$ 1 por unidade em 10 lanches = R$ 10; no peso, uma por item', () => {
    const s = cfg({ custosVariaveis: [{ id: 'e', descricao: 'Embalagem', tipo: 'valor', valor: 100 }] });
    expect(resultado([venda({ itens: [{ produtoId: 'p', nome: 'X', qtd: 10, unidade: 'un', total: 20000, custo: 0 }] })], s, NOV).variaveis).toBe(1000);
    expect(resultado([venda({ itens: [{ produtoId: 'p', nome: 'X', qtd: 350, unidade: 'g', total: 2000, custo: 0 }] })], s, NOV).variaveis).toBe(100);
  });
  it('custo da venda inclui os custos adicionais do produto', () => {
    expect(itemVenda(prod({ custosAdicionais: 500 }), 1)!.custo).toBe(1500);
  });
  it('venda do caixa: o adicional escolhido entra no custo completado', () => {
    const v = venda({ itens: [{ produtoId: 'p', nome: 'X + Bacon', qtd: 2, unidade: 'un', total: 4800, custo: null }] });
    expect(completarCustos([v], [prod({ custo: 800 })], (t) => (t === 'Bacon' ? 150 : 0)).vendas[0].itens[0].custo).toBe(1900);
  });
  it('sem custo: o resultado avisa e o produto não vira classe A', () => {
    const sem = venda({ id: 'b', itens: [{ produtoId: 'q', nome: 'Y', qtd: 1, unidade: 'un', total: 5000, custo: null }], total: 5000 });
    expect(resultado([venda(), sem], cfg(), NOV).semCusto).toBe(5000);
    const c = curvaABC(ranking([venda(), sem], [prod(), prod({ id: 'q', nome: 'Y', custo: null })]).produtos);
    expect([c.classe.get('p'), c.classe.get('q')]).toEqual(['A', 'C']);
  });
  it('desconto da venda inteira sai do ranking: soma igual ao faturado', () => {
    const v = venda({ desconto: 500, total: 3500, itens: [{ produtoId: 'p', nome: 'X', qtd: 1, unidade: 'un', total: 3000, custo: 0 }, { produtoId: 'q', nome: 'Y', qtd: 1, unidade: 'un', total: 1000, custo: 0 }] });
    expect(ranking([v], [prod()]).produtos.reduce((a, x) => a + x.total, 0)).toBe(3500);
  });
  it('mensalidade da plataforma entra no resultado do mês', () => {
    const s = cfg({ plataformas: [{ id: 'ifood', nome: 'iFood', comissao: 12, taxaOnline: 0, pagoNoApp: 0, mensalidade: 11000, limiteMensalidade: 0, comissaoNaEntrega: false }] as unknown as Settings['plataformas'] });
    const r = resultado([venda({ canal: 'ifood', taxa: 240 })], s, NOV);
    expect([r.mensalidades, r.lucro]).toEqual([11000, 2000 - 1000 - 240 - 11000]);
    expect(resultado([venda()], s, NOV).mensalidades).toBe(0);
  });
  it('despesas fixas: ano inteiro = 12 meses; um dia só é proporcional; mais de um ano soma tudo', () => {
    expect(fracaoDoMes({ de: '2025-01-01', ate: '2025-12-31' })).toBe(12);
    expect(fracaoDoMes({ de: '2026-12-01', ate: '2026-12-01' })).toBeCloseTo(1 / 31, 3);
    expect(fracaoDoMes({ de: '2025-12-01', ate: '2026-12-31' })).toBe(13);
    expect(fracaoDoMes({ de: '2026-12-01', ate: '2026-12-24' })).toBe(1);
  });
  it('este ano compara com as mesmas datas do ano passado', () => {
    expect(periodoAnterior({ de: '2026-01-01', ate: '2026-12-24' })).toEqual({ de: '2025-01-01', ate: '2025-12-24' });
  });
});
