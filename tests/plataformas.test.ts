import { describe, it, expect } from 'vitest';
import { ficouComApp, parteNoApp, appsParaLancar, comQuantoCaiu, faturouNoDia, lancadas, avaliar, comPrecoNa, descontoPct, MODELOS_PLATAFORMA, novaPlataforma, plataformasDaLoja, plataformasDe, precoNa, precoRedondo, resumoMes, vendaNaPlataforma, type Plataforma } from '../src/core/plataformas';
import { dinheiroRecebido } from '../src/core/caixa';
import { vendasDeOutroDia } from '../src/core/pedidoVenda';
import { lerVenda } from '../src/core/backup';
import { resumoVendas } from '../src/core/vendas';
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
  it('apps prontos sem cadastro, sem repetir os da loja', () => {
    expect(appsParaLancar([]).map((p) => p.nome)).toEqual(['iFood', '99Food']);
    expect(appsParaLancar([{ ...ifood, id: 'app', nome: 'ifood' }]).map((p) => p.id)).toEqual(['app', '99food']);
  });
  it('preço escrito na hora, o que caiu na conta e o que falta informar', () => {
    const q = '2026-12-21T20:00:00.000Z';
    const pronto = appsParaLancar([])[0];
    const v = vendaNaPlataforma([{ produto: burger(), qtd: 3, preco: 2590 }], pronto, q)!;
    expect([v.total, v.taxa, v.taxaAInformar]).toEqual([7770, 0, true]);
    expect(resumoVendas([v])).toMatchObject({ total: 7770, semTaxa: 7770 });
    const certo = comQuantoCaiu(v, 6600);
    expect([certo.taxa, certo.taxaAInformar, certo.total]).toEqual([1170, undefined, 7770]);
    expect(resumoVendas([certo])).toMatchObject({ semTaxa: 0, liquido: 6600 });
    // preço apagado enquanto digita, pago só na entrega: total zero não pode derrubar a tela (Sentry ORBITEI-6)
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 1, preco: 0 }], ifood, q, undefined, 0, null, [{ forma: 'pix', label: 'Pix', valor: 0, taxaPct: 0 }])!.pagamento).toBe(`app:${ifood.id}`);
    const direto = vendaNaPlataforma([{ produto: burger(), qtd: 1, preco: 2500 }], ifood, q, undefined, 0, 2000)!;
    expect([direto.taxa, direto.taxaAInformar]).toEqual([500, undefined]);
    // pelo contrato não falta nada
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 1 }], ifood, q)!.taxaAInformar).toBeUndefined();
    // caiu tudo: taxa zero informada não é "falta informar"
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 1 }], pronto, q, undefined, 0, 2000)!.taxaAInformar).toBeUndefined();
    expect(lancadas([certo, { ...v, id: 'x' }]).map((x) => x.id)).toEqual(['x', certo.id]);
  });
  it('o dia junta a loja e os apps, sem cancelados', () => {
    const v = vendaNaPlataforma([{ produto: burger(), qtd: 1 }], app99, '2026-12-21T15:00:00.000Z')!;
    const loja = { ...v, id: 'l', canal: undefined, total: 3000 };
    expect(faturouNoDia([v, loja, { ...v, id: 'c', cancelada: 'x' }, { ...v, id: 'o', quando: '2026-12-19T15:00:00.000Z' }], '2026-12-21')).toEqual({ loja: 3000, apps: [{ id: '99food', nome: '99Food', total: 2000 }], total: 5000 });
  });
  it('a cópia de segurança guarda a marca de comissão a informar', () => {
    const v = vendaNaPlataforma([{ produto: burger(), qtd: 1 }], appsParaLancar([])[0], '2026-12-21T15:00:00.000Z')!;
    expect(lerVenda(JSON.parse(JSON.stringify(v)))).toMatchObject({ canal: 'ifood', taxaAInformar: true });
  });
  it('forma de pagamento: o que foi pago na entrega entra na forma certa e na gaveta', () => {
    const q = '2026-12-21T15:00:00.000Z';
    const din = { forma: 'dinheiro', label: 'Dinheiro', valor: 1500, taxaPct: 0 };
    const v = vendaNaPlataforma([{ produto: burger(), qtd: 2 }], appsParaLancar([])[0], q, undefined, 0, 2000, [din, { forma: 'debito', label: 'Cartão de débito', valor: 500, taxaPct: 2 }])!;
    expect(v.pagamentos).toEqual([{ forma: 'app:ifood', label: 'iFood', valor: 2000, taxa: 0 }, { forma: 'dinheiro', label: 'Dinheiro', valor: 1500, taxa: 0 }, { forma: 'debito', label: 'Cartão de débito', valor: 500, taxa: 10 }]);
    expect([parteNoApp(v), ficouComApp(v), v.taxa, dinheiroRecebido([v])]).toEqual([2000, 0, 10, 1500]);
    expect([comQuantoCaiu(v, 1700).taxa, ficouComApp(comQuantoCaiu(comQuantoCaiu(v, 1700), 1600))]).toEqual([310, 400]);
    expect(resumoVendas([v]).porPagamento.map((x) => [x.label, x.total])).toEqual([['iFood', 2000], ['Dinheiro', 1500], ['Cartão de débito', 500]]);
    // tudo na entrega: o valor informado é a comissão
    const t = vendaNaPlataforma([{ produto: burger(), qtd: 2 }], appsParaLancar([])[0], q, undefined, 0, 480, [{ ...din, valor: 4000 }])!;
    expect([t.pagamento, parteNoApp(t), t.taxa]).toEqual(['dinheiro', 0, 480]);
    // pelo contrato: comissão sobre tudo, taxa online só no que passou pelo app
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 2 }], ifood, q, undefined, 0, null, [{ ...din, valor: 4000 }])!.taxa).toBe(480);
    expect(vendaNaPlataforma([{ produto: burger(), qtd: 1 }], ifood, q, undefined, 0, null, [{ ...din, valor: 4000 }])).toBeNull();
  });
  it('acha a venda de pedido feito em outro dia', () => {
    const v = { ...vendaNaPlataforma([{ produto: burger(), qtd: 1 }], ifood, '2026-12-22T15:00:00.000Z')!, canal: undefined, id: 'ped-a', lancadaEm: undefined };
    const p = { id: 'a', criado: '2026-12-21T23:00:00.000Z' };
    expect(vendasDeOutroDia([v], [p]).map((x) => x.venda.id)).toEqual(['ped-a']);
    expect(vendasDeOutroDia([{ ...v, lancadaEm: v.quando }], [p])).toEqual([]);
    expect(vendasDeOutroDia([v], [{ ...p, criado: '2026-12-22T14:00:00.000Z' }])).toEqual([]);
  });
});
