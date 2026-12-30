import { describe, expect, it } from 'vitest';
import { controle, juntarLeituras, somarLeituras, notaDaLeitura, contaDoDia, investido, lerCupom, lerInvestimentos, lerTotalNota, noCaixa, paraVender, somaLinhas, type Investimento } from '../src/core/investimento';
import { dividir, juntar } from '../src/nuvem/modelo';
import { criarBackup, juntarRestaurado, lerBackup } from '../src/core/backup';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Caixa, Lote, Venda } from '../src/types';

const c = (o: Partial<Investimento> = {}): Investimento => ({ id: 'i1', dia: '2026-12-29', lancado: '2026-12-29T15:00:00.000Z', onde: 'Atacadão', total: 41280, loja: 6440, pessoal: 3000, pago: 'pix', ...o });
const lote = (o: Partial<Lote> = {}): Lote => ({ id: 'l1', data: '2026-12-29', fornecedor: 'F', numero: '1', frete: 0, juros: 0, outras: 0, desconto: 0, rateio: 'valor', custo: 'medio', aplicadoEm: 'x', itens: [{ id: 'a', nome: 'Pão', produtoId: null, categoria: '', ncm: '', unidade: 'un', qtd: 10, valor: 100, desconto: 0 }], ...o }) as Lote;
const caixa = (o: Partial<Caixa> = {}): Caixa => ({ id: 'cx', dia: '2026-12-29', abertoEm: '2026-12-29T18:00:00.000Z', abertoPor: '', trocoInicial: 5000, movimentos: [], ...o });
const v = (o: Partial<Venda> = {}) => ({ id: 'v', quando: '2026-12-29T20:00:00.000Z', itens: [], desconto: 0, total: 100000, taxa: 0, pagamento: 'pix', pagamentoLabel: 'Pix', cliente: '', ...o }) as Venda;

describe('investimento do dia', () => {
  it('pessoal fica fora; vender e usar na loja somam', () => {
    expect(paraVender(c())).toBe(31840);
    expect(investido([c(), c({ id: 'i2', dia: '2026-12-28' })], [], '2026-12-29', '2026-12-29')).toMatchObject({ total: 38280, vender: 31840, loja: 6440, pessoal: 3000 });
    expect(somaLinhas([{ nome: 'Carne', valor: 1000, destino: 'vender' }, { nome: 'Gás', valor: 500, destino: 'loja' }, { nome: 'Doce', valor: 200, destino: 'pessoal' }])).toEqual({ total: 1700, loja: 500, pessoal: 200 });
  });
  it('a nota do estoque entra, mas não duas vezes quando veio de uma compra', () => {
    const t = investido([], [lote()], '2026-12-29', '2026-12-29').total;
    expect(t).toBeGreaterThan(0);
    expect(investido([c()], [lote()], '2026-12-29', '2026-12-29').total).toBe(38280 + t);
    expect(investido([c()], [lote({ compra: 'i1' })], '2026-12-29', '2026-12-29').total).toBe(38280);
    expect(investido([], [lote({ aplicadoEm: undefined })], '2026-12-29', '2026-12-29').total).toBe(0);
  });
  it('ficou do dia tira taxas, fiado e compras; cancelada não conta', () => {
    const fiado = v({ id: 'f', total: 2000, pagamentos: [{ forma: 'fiado', label: 'Fiado', valor: 1500, taxa: 0 }, { forma: 'pix', label: 'Pix', valor: 500, taxa: 0 }] });
    expect(contaDoDia([v({ taxa: 1000 }), fiado, v({ id: 'c', cancelada: 'x' })], 38280)).toEqual({ faturou: 102000, taxas: 1000, entregas: 0, fiado: 1500, investiu: 38280, ficou: 61220 });
  });
  it('paga com o caixa vira retirada; corrigir troca o valor; apagar tira; caixa fechado não muda', () => {
    const p = noCaixa([caixa()], 'i1', c({ pago: 'caixa' }), 'Ana');
    expect(p[0].movimentos).toMatchObject([{ id: 'inv-i1', tipo: 'sangria', valor: 41280, motivo: 'Compra: Atacadão', por: 'Ana' }]);
    const q = noCaixa(p, 'i1', c({ pago: 'caixa', total: 5000 }), 'Ana');
    expect(q[0].movimentos.map((m) => m.valor)).toEqual([5000]);
    expect(noCaixa(q, 'i1', c({ pago: 'pix' }), 'Ana')[0].movimentos).toEqual([]);
    expect(noCaixa(q, 'i1', null, 'Ana')[0].movimentos).toEqual([]);
    const fechado = [caixa({ id: 'n' }), { ...p[0], fechadoEm: 'x' }];
    expect(noCaixa(fechado, 'i1', c({ pago: 'caixa', total: 1 }), 'Ana')).toEqual(fechado);
  });
  it('na nuvem fica junto dos lotes, sem se misturar, e fora do documento que o caixa lê', () => {
    const config = { ...defaultSettings(), lotes: [lote()], investimentos: [c({ linhas: [{ nome: 'Carne', valor: 41280, destino: 'vender' }], foto: true })] };
    const n = dividir({ lista: { nome: 'L', categorias: [], produtos: [] }, loja: defaultStore(), config });
    expect([...n.col.lotes.keys()]).toEqual(['l1', 'i1']);
    expect(JSON.stringify(n.raiz)).not.toContain('Atacadão');
    const volta = juntar(n, { lista: { nome: '', categorias: [], produtos: [] }, loja: defaultStore(), config: defaultSettings() });
    expect(volta.config.investimentos).toEqual(config.investimentos);
    expect(volta.config.lotes?.map((l) => l.id)).toEqual(['l1']);
  });
  it('vai na cópia de segurança e não some ao restaurar', () => {
    const cfg = { ...defaultSettings(), investimentos: [c()] };
    const r = lerBackup(criarBackup({ nome: 'L', categorias: [], produtos: [] }, defaultStore(), cfg));
    expect(r.ok && r.config.investimentos).toEqual([c()]);
    expect(juntarRestaurado(cfg, defaultSettings()).investimentos).toEqual([c()]);
    expect(lerInvestimentos([{ dia: 'x', total: 1 }, { dia: '2026-01-01', total: 100, loja: 900, pessoal: 50 }])).toMatchObject([{ loja: 100, pessoal: 0 }]);
  });
  it('acha o total no texto do cupom', () => {
    expect(lerTotalNota('CARNE 5KG 189,90\nSUBTOTAL R$ 420,00\nDESCONTO 7,20\nVALOR A PAGAR R$ 412,80\nPIX 412,80\nTRIBUTOS TOTAIS 38,11')).toBe(41280);
    expect(lerTotalNota('Qtd. total de itens 12\nTotal R$\n1.234,56')).toBe(123456);
    expect(lerTotalNota('QTD TOTAL DE ITENS 12\nTROCO 3,00')).toBeNull();
  });
  // textos que o leitor de fotos devolveu de cupons de teste (inventados) fotografados tortos
  it('lê os itens de um cupom com a quantidade na linha de baixo, com desconto', () => {
    const r = lerCupom("AAA A: CP !Á o ed\n—  ATACADAO PARNAIBA LTDA &\n— CNPJ 12.345.678/0001-90 -\nAV SAO SEBASTIÃO 1200 PARNAIBA PI -\n| DOCUMENTO AUXILIAR DA NOTA FISCAL é\n— DE CONSUMIDOR ELETRONICA &\n— CODIGO DESCRICAO QTDE UN VL UNIT VL TOTAL É\n001 7891000100103 CARNE MOIDA KG F\ne 2,500 KG X 29,90 74,75 =\n092 7896004000855 PAO HAMBURGUER BUN -\nÀ 6 UN X 7,49 44,94 S\n— 093 7891149103102 QUEIJO CHEDDAR 1K6 -\nE. 1 UN X 42,90 42,90 -\n— 904 7894900010015 REFRI COLA LATA í\n= 12 UN X 3,29 39,48 Ê\n— 005 7891022100013 DETERGENTE NEUTRO É\n: 2 UN X 2,59 5,18 ê\n— 006 7896090122233 GUARDANAPO 50F |\n= 4 UN X 1,99 7,96 Ú\n— QTDE TOTAL DE ITENS 6 É\n— VALOR TOTAL R$ 215,21 :\n— DESCONTO R$ 5,21 |\n— VALOR A PAGAR R$ 210,00 |\n— FORMA DE PAGAMENTO VALOR PAGO\nPIA 210,00 '\n— TRIBUTOS TOTAIS 38,20\n");
    expect(r.total).toBe(21000);
    expect(r.itens.map((i) => [i.nome, i.destino])).toEqual([['Carne moida kg', 'vender'], ['Pao hamburguer bun', 'vender'], ['Queijo cheddar 1k6', 'vender'], ['Refri cola lata', 'vender'], ['Detergente neutro', 'loja'], ['Guardanapo 50f', 'loja']]);
    expect(r.itens.reduce((a, i) => a + i.valor, 0)).toBe(21000);
  });
  it('lê os itens de um cupom de uma linha por item', () => {
    const r = lerCupom("— SUPERMERCADO BOM PRECO Í\n— CNPJ: 98.765.432/0001-10 :\n| CUPOM FISCAL ELETRONICO :\n| com DESC QTD UN VLUN VLITEM |\n1 1023 ALFACE CRESPA 3 UN x 2,99 8,97 É\n| 2 1168 TOMATE KG 1,235 KG x 8,99 11,10 ;\n| 3 2201 BACON FATIADO 2 PCT x 18,90 37,80 :\n| 4 3310 SACOLA PLASTICA 1 UN x 14,50 14,50 Í\n| 5 4120 MAIONESE 3KG 1 UN x 32,90 32,90 |\n— TOTAL R$ 105,27 |\n| DINHEIRO 119,00\n| TROCO 4,73\n");
    expect(r.total).toBe(10527);
    expect(r.itens.map((i) => [i.nome, i.valor, i.destino])).toEqual([['Alface crespa', 897, 'vender'], ['Tomate kg', 1110, 'vender'], ['Bacon fatiado', 3780, 'vender'], ['Sacola plastica', 1450, 'loja'], ['Maionese 3kg', 3290, 'vender']]);
  });
  it('foto que não é cupom não inventa item', () => {
    expect(lerCupom('BOM DIA\nloja aberta\n(86) 99999-0000')).toMatchObject({ total: null, itens: [] });
  });
});

describe('cupom com a foto ruim', () => {
  it('conserta o valor pela conta quando a soma fecha com o total', () => {
    const r = lerCupom('463701 OVOS BRANCOS 1UN x 19,90 19,90\n9O958& TOMATE KG 1,420K6 x 6,98 9,91\n858145 QUEIJO CHEDDAR 2UN x 28,50 57,90\n917204 MAIONESE 2UN x 11,98 22,96\nQTDE. TOTAL DE ITENS 4\nVALOR A PAGAR R$ 110,77\nPIX 110,77');
    expect(r.itens.map((i) => [i.nome, i.valor])).toEqual([['Ovos brancos', 1990], ['Tomate kg', 991], ['Queijo cheddar', 5700], ['Maionese', 2396]]);
    expect(r.itens.some((i) => i.duvida)).toBe(false);
    expect(notaDaLeitura(r)).toBeGreaterThan(1000);
  });
  it('sem o valor no fim, usa quantidade x preço; total lido errado cede ao pago', () => {
    const r = lerCupom('001 7899545296415 OVOS BRANCOS C30\n2 UN X 19,90 19,9%\n002 7899263905758 KETCHUP 397G\n2 UN X 13,49 26,98\nVALOR A PAGAR R$ 26,78\nPIX 66,78');
    expect(r.total).toBe(6678);
    expect(r.itens.map((i) => i.valor)).toEqual([3980, 2698]);
  });
  it('não fechou: marca a linha em dúvida em vez de adivinhar', () => {
    const r = lerCupom('CARNE MOIDA 2,000 KG X 32,90 95,80\nPAO BRIOCHE 6 UN X 7,49 44,94\nTOTAL R$ 999,00');
    expect(r.itens.map((i) => !!i.duvida)).toEqual([true, false]);
  });
  it('colunas sem o "x", com desconto dentro da lista', () => {
    const r = lerCupom('RUA TESTE 3685 LOJA 16\nCODIGO DESCRICAO QTDE UN VL UNIT VL TOTAL\n7890000000000 REFRI LATA UNDS\n1UN 9.59 9.59\n2019 CARNE MOIDA KG 2.110KG 30.90 65.20\n7890000015838 OLEO SOJA 900ML PET 1UN 8.69 8.69\nDESCONTO 8.06% R$ -0O.70 7.99\n1098 QUEIJO KG 0.444KG 56.90 25.20\nQtde. Total de Itens 4\nPojor a Pagsr R$ 108,04\nCartao Debito 108,04\nDesconto por incentivo no item 0,70\nREDE\nCOMPROV: 345 VALOR: 108,04');
    expect(r.total).toBe(10804);
    expect(r.itens.map((i) => [i.nome, i.valor])).toEqual([['Refri lata', 959], ['Carne moida kg', 6520], ['Oleo soja 900ml pet', 799], ['Queijo kg', 2526]]);
  });
  it('duas leituras com erros em lugares diferentes se completam', () => {
    const um = lerCupom('ARROZ 5KG 1UN 20.00 28.00\nFEIJAO 1KG 2UN 8.00 16.00\nCARTAO DEBITO 36,00');
    const dois = lerCupom('ARROZ 5KG 1UN 20.00 20.00\nFEIJAO 1KG 2UN 8.00 18.00\nCARTAO DEBITO 36,00');
    expect(juntarLeituras([um, dois])!.itens.map((i) => i.valor)).toEqual([2000, 1600]);
  });
  it('item com código e sem valor legível aparece em branco, ou com o que falta', () => {
    const t = (fim: string) => lerCupom(`CODIGO DESCRICAO\n7890000000000 REFRI LATA 1UN 9.59 9.59\n1098 QUEIJO MUSSARELA KG S6 9O 2S\nQtde. Total de Itens 2\n${fim}`);
    expect(t('REDE').itens.map((i) => [i.nome.slice(0, 6), i.valor, !!i.duvida])).toEqual([['Refri ', 959, false], ['Queijo', 0, true]]);
    expect(t('Valor a Pagar R$ 34,85').itens[1]).toMatchObject({ valor: 2526, duvida: true });
  });
  it('o item que uma leitura pulou vem da outra', () => {
    const c = 'CODIGO DESCRICAO\n';
    const a = lerCupom(`${c}7890000000000 REFRI LATA 1UN 9.59 9.59\n7890000015838 OLEO SOJA 900ML PET 1UN 8.53 8.53\nCARTAO DEBITO 43,54`);
    const b = lerCupom(`${c}7890000000000 REFRI LATA 1UN 9.59 9.59\n7890000015838 OLEO SOJA 900ML PET 1UN 8.69 8.69\n1098 QUEIJO MUSSARELA KG 0.444KG 56.90 25.36\nCARTAO DEBITO`);
    const j = somarLeituras([a, b])!;
    expect(j.total).toBe(4354);
    expect(j.itens.map((i) => i.valor)).toEqual([959, 869, 2526]);
  });
});

describe('controle das compras', () => {
  it('soma por coisa e por lugar, sem o pessoal, juntando nome escrito diferente', () => {
    const k = controle([
      c({ id: 'a', dia: '2026-12-20', onde: 'Atacadão', total: 10000, loja: 2000, pessoal: 1000, linhas: [{ nome: 'Carne moida', valor: 6000, destino: 'vender' }, { nome: 'Embalagem', valor: 2000, destino: 'loja' }, { nome: 'Chocolate', valor: 1000, destino: 'pessoal' }] }),
      c({ id: 'b', dia: '2026-12-28', onde: 'atacadao', total: 7000, loja: 0, pessoal: 0, linhas: [{ nome: 'Carne Moída', valor: 7000, destino: 'vender' }] }),
    ]);
    expect(k.coisas).toEqual([{ nome: 'Carne Moída', total: 13000, vezes: 2, ultimo: { valor: 7000, dia: '2026-12-28' } }, { nome: 'Embalagem', total: 2000, vezes: 1, ultimo: { valor: 2000, dia: '2026-12-20' } }]);
    expect(k.lugares).toHaveLength(1);
    expect(k.lugares[0]).toMatchObject({ total: 16000, vezes: 2 });
    expect(k.semDetalhe).toBe(1000);
  });
});
