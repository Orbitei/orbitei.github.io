import { describe, expect, it } from 'vitest';
import { conferir, darBaixa, lerExtrato, type LojaDoExtrato } from '../src/core/extrato';
import { CATALOGO_PADRAO as C, fichaDe, fichaNova, mensalidadeDaLoja, type FichaCliente } from '../src/core/comercial';
import { codigoPix } from '../src/core/assinatura';
import { parseDelimited } from '../src/import/text';

// formato do extrato da conta do Mercado Pago (nomes inventados)
const CSV = `RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE
16-02-2027;Transferência Pix recebida Maria Exemplo;111;79,90;79,90
16-02-2027;Transferência Pix enviada Mercado;112;-50,00;29,90
17-02-2027;Transferência Pix recebida Joao Teste;113;119,90;149,80
17-02-2027;Rendimentos;114;0,03;149,83
18-02-2027;Transferência Pix recebida Ana Outra;115;1.250,00;1.399,83`;
const entradas = lerExtrato(parseDelimited(CSV).rows)!;
const ficha = (id: string, planoId: string, o: Partial<FichaCliente> = {}): FichaCliente => ({ ...fichaNova(id, '2027-01-01T12:00:00Z', C), planoId, ...o });
const loja = (id: string, nome: string, f: FichaCliente): LojaDoExtrato => ({ id, nome, ficha: f });
const pago = [{ mes: '2027-01', valor: 7990, pagoEm: '2027-01-16' }];

describe('extrato do banco', () => {
  it('lê só o que entrou, com data, valor e nome', () => {
    expect(entradas.map((e) => [e.dia, e.valor, e.nome])).toEqual([
      ['2027-02-16', 7990, 'Maria Exemplo'],
      ['2027-02-17', 11990, 'Joao Teste'],
      ['2027-02-17', 3, ''],
      ['2027-02-18', 125000, 'Ana Outra'],
    ]);
    expect(lerExtrato([['a', 'b'], ['1', '2']])).toBeNull();
  });
  it('lê também o relatório de liberações', () => {
    const r = lerExtrato(parseDelimited(`DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT\n2027-02-16T10:00:00.000-03:00,900,${codigoPix('lanche')},release,payment,79.90,0.00`).rows)!;
    expect(r[0]).toMatchObject({ ref: '900', dia: '2027-02-16', valor: 7990 });
    expect(conferir(r, [loja('lanche', 'Lanche', ficha('lanche', 'plus'))], C).achados[0]).toMatchObject({ loja: 'lanche', certa: true });
  });
  it('lê o extrato do Nubank', () => {
    const r = lerExtrato(parseDelimited('Data,Valor,Identificador,Descrição\n16/02/2027,79.90,6a44-01,Transferência recebida pelo Pix - MARIA EXEMPLO - •••.000.000-•• - BANCO X (0341) Agência: 1 Conta: 12345-6\n16/02/2027,-62.40,6a44-02,Compra no débito - Mercado').rows)!;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ref: '6a44-01', dia: '2027-02-16', valor: 7990, nome: 'MARIA EXEMPLO' });
  });
  it('código bate: certeza; código parecido não confunde', () => {
    const e = [{ ref: '1', dia: '2027-02-16', valor: 7990, nome: 'X', texto: `pix ${codigoPix('lanche-da-praca')}` }];
    const r = conferir(e, [loja('lanche', 'L', ficha('lanche', 'plus')), loja('lanche-da-praca', 'LP', ficha('lanche-da-praca', 'plus'))], C);
    expect(r.achados[0]).toMatchObject({ loja: 'lanche-da-praca', certa: true });
  });
  it('só o valor: pergunta; depois lembra do nome', () => {
    const l = [loja('a', 'A', ficha('a', 'plus', { pagamentos: pago })), loja('b', 'B', ficha('b', 'plus', { pagamentos: pago }))];
    const r = conferir(entradas.slice(0, 1), l, C);
    expect(r.achados[0]).toMatchObject({ loja: '', certa: false });
    const f = darBaixa(l[0].ficha, entradas[0], C);
    expect(mensalidadeDaLoja(f, C)!.vence).toBe('2027-03-16');
    expect(fichaDe('a', JSON.parse(JSON.stringify(f)))).toMatchObject({ pagadores: ['maria exemplo'] });
    const l2 = [loja('a', 'A', f), l[1]];
    expect(conferir(entradas.slice(0, 1), l2, C)).toMatchObject({ achados: [], jaTinha: 1 });
    const mar = [{ ...entradas[0], ref: '222', dia: '2027-03-16' }];
    expect(conferir(mar, l2, C).achados[0]).toMatchObject({ loja: 'a', certa: false, motivo: 'Mesma pessoa que já pagou por esta loja. Confirme' });
  });
  it('baixa feita à mão não repete; o que não é mensalidade só é contado', () => {
    const f = ficha('a', 'plus', { pagamentos: [...pago, { mes: '2027-02', valor: 7990, pagoEm: '2027-02-17' }], pagadores: ['maria exemplo'] });
    expect(conferir(entradas, [loja('a', 'A', f)], C)).toMatchObject({ jaTinha: 1, outras: 2 });
  });
  it('valor diferente da mensalidade nunca é certeza', () => {
    const e = [{ ...entradas[0], valor: 5000 }];
    expect(conferir(e, [loja('a', 'A', ficha('a', 'plus', { pagamentos: pago, pagadores: ['maria exemplo'] }))], C).achados[0]).toMatchObject({ certa: false, motivo: 'O valor é diferente da mensalidade' });
  });
  it('tarifa do banco descontada: a mensalidade conta inteira', () => {
    const e = { ...entradas[0], valor: 7911, texto: codigoPix('a') };
    const f = ficha('a', 'plus', { pagamentos: pago, pagadores: ['maria exemplo'] });
    expect(conferir([e], [loja('a', 'A', f)], C).achados[0].certa).toBe(true);
    expect(darBaixa(f, e, C).pagamentos.at(-1)).toMatchObject({ mes: '2027-02', valor: 7990 });
    expect(conferir([{ ...e, valor: 7800 }], [loja('a', 'A', f)], C).achados[0].certa).toBe(false);
  });
  it('loja em teste que pagou: o plano sai do valor', () => {
    const f = darBaixa(ficha('a', 'completo', { emTeste: true }), { ...entradas[0], dia: '2027-01-17' }, C);
    expect(f.planoId).toBe('plus');
    expect(f.pagamentos).toHaveLength(1);
    const ano = darBaixa(ficha('a', 'completo', { emTeste: true }), { ...entradas[0], valor: 79900, dia: '2027-01-17' }, C);
    expect([ano.planoId, ano.ciclo, ano.pagamentos.length]).toEqual(['plus', 'anual', 12]);
  });
});
