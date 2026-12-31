import { describe, expect, it } from 'vitest';
import { CATALOGO_PADRAO as C, catalogoDe, fichaDe, fichaNova, mensalidade, mesAPagar, registrarPagamento, resumoMes, situacao, type FichaCliente } from '../src/core/comercial';

const f = (p: Partial<FichaCliente> = {}): FichaCliente => ({ loja: 'x', planoId: 'medio', extras: [], vencimento: 10, inicio: '2026-10-01', pagamentos: [], obs: '', ...p });

describe('comercial', () => {
  it('mensalidade soma plano e pacotes mensais; valor combinado manda', () => {
    expect(mensalidade(f(), C)).toBe(8900);
    expect(mensalidade(f({ extras: ['loja', 'fotos'] }), C)).toBe(12800);
    expect(mensalidade(f({ valorEspecial: 5900 }), C)).toBe(5900);
  });
  it('situação: teste, em dia, vence logo, atrasada com lembrete e pausa', () => {
    expect(situacao(f({ inicio: '2026-12-20' }), '2026-12-15', C).tipo).toBe('teste');
    const pago = f({ inicio: '2026-12-01', pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-09' }] });
    expect(situacao(pago, '2026-12-15', C)).toEqual({ tipo: 'em-dia', proximo: '2027-01-10' });
    expect(situacao(pago, '2027-01-08', C).tipo).toBe('vence-logo');
    expect(situacao(f({ inicio: '2026-12-01' }), '2026-12-12', C)).toMatchObject({ tipo: 'atrasado', dias: 2, acao: 'aguardar' });
    expect(situacao(f({ inicio: '2026-12-01' }), '2026-12-16', C)).toMatchObject({ acao: 'lembrar' });
    expect(situacao(f({ inicio: '2026-12-01' }), '2026-12-21', C)).toMatchObject({ acao: 'pausar' });
    // sem pagar nada desde outubro: conta do mais antigo
    expect(situacao(f(), '2026-12-05', C)).toMatchObject({ tipo: 'atrasado', vence: '2026-10-10', dias: 56, meses: 2, acao: 'pausar' });
    // pagar só o mês novo não esconde os que ficaram para trás
    expect(situacao(f({ pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-10' }] }), '2026-12-15', C)).toMatchObject({ tipo: 'atrasado', vence: '2026-10-10', meses: 2 });
    // quem saiu não acumula dívida depois da saída
    expect(situacao(f({ saida: '2026-10-20' }), '2026-12-15', C)).toMatchObject({ meses: 1 });
  });
  it('registrar pagamento marca o mês certo', () => {
    expect(mesAPagar(f(), '2026-12-16', C)).toBe('2026-10');
    const a = f({ inicio: '2026-12-01' });
    const m = mesAPagar(a, '2026-12-16', C);
    expect(m).toBe('2026-12');
    expect(situacao(registrarPagamento(a, m, 8900, '2026-12-16'), '2026-12-16', C).tipo).toBe('em-dia');
  });
  it('resumo do mês', () => {
    const r = resumoMes([f({ inicio: '2026-12-01', pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-09' }] }), f({ loja: 'y' }), f({ loja: 'z', inicio: '2027-01-01' })], C, '2026-12-15');
    expect(r.previsto).toBe(17800);
    expect(r.recebido).toBe(8900);
    expect(r.conta).toEqual({ teste: 1, decidir: 0, 'em-dia': 1, 'vence-logo': 0, atrasado: 1 });
  });
  it('valida o que vem da nuvem', () => {
    expect(catalogoDe(null)).toBe(C);
    expect(catalogoDe({ planos: [{ id: 'a', nome: 'A', preco: -5 }], extras: [] }).planos[0].preco).toBe(0);
    expect(fichaDe('x', { vencimento: 40, pagamentos: [{ mes: 'ruim' }] })).toMatchObject({ vencimento: 28, pagamentos: [] });
    expect(fichaNova('x', '2026-12-01T10:00:00Z', C)).toMatchObject({ planoId: 'completo', inicio: '2026-12-16', vencimento: 16 });
  });
});

import { serieMeses, ultimosMeses, variacao, vencendo } from '../src/core/comercial';
describe('séries do painel', () => {
  it('últimos meses atravessam o ano', () => {
    expect(ultimosMeses('2027-02-10', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('previsto x recebido por mês', () => {
    const s = serieMeses([f({ inicio: '2026-11-01', pagamentos: [{ mes: '2026-11', valor: 8900, pagoEm: '2026-11-09' }] })], C, '2026-12-15', 3);
    expect(s).toEqual([
      { mes: '2026-10', previsto: 0, recebido: 0 },
      { mes: '2026-11', previsto: 8900, recebido: 8900 },
      { mes: '2026-12', previsto: 8900, recebido: 0 },
    ]);
    expect(variacao(120, 100)).toBe(20);
    expect(variacao(5, 0)).toBeNull();
  });
  it('vencendo nos próximos dias', () => {
    const pago = f({ inicio: '2026-12-01', pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-09' }] });
    expect(vencendo([pago], '2027-01-05', C).map((x) => x.vence)).toEqual(['2027-01-10']);
    expect(vencendo([pago], '2026-12-20', C)).toEqual([]);
  });
});

import { fundadoresUsados, valorCobranca } from '../src/core/comercial';
describe('fundador e anual', () => {
  it('fundador tira o desconto; anual paga 10 e leva 12', () => {
    expect(mensalidade(f({ fundador: true }), C)).toBe(6230);
    expect(mensalidade(f({ ciclo: 'anual' }), C)).toBe(7417);
    expect(valorCobranca(f({ ciclo: 'anual' }), C)).toBe(7417 * 12);
    expect(fundadoresUsados([f({ fundador: true }), f()])).toBe(1);
  });
  it('pagamento anual marca 12 meses', () => {
    const r = registrarPagamento(f({ inicio: '2026-12-01', ciclo: 'anual' }), '2026-12', 89000, '2026-12-10');
    expect(r.pagamentos).toHaveLength(12);
    expect(r.pagamentos.at(-1)?.mes).toBe('2027-11');
    expect(situacao(r, '2027-06-20', C).tipo).toBe('em-dia');
  });
});

import { aReceber, contratar, mesesEmAberto, voltar } from '../src/core/comercial';
describe('contas da Administração (auditoria P3, P4, P5, P7)', () => {
  it('no dia do vencimento é "vence hoje", não atrasada', () => {
    const a = f({ inicio: '2026-12-01' });
    expect(situacao(a, '2026-12-10', C)).toEqual({ tipo: 'vence-logo', vence: '2026-12-10', faltam: 0 });
    expect(situacao(a, '2026-12-11', C)).toMatchObject({ tipo: 'atrasado', dias: 1 });
    expect(mesAPagar(a, '2026-12-10', C)).toBe('2026-12');
    expect(situacao(registrarPagamento(a, '2026-12', 8900, '2026-12-10'), '2026-12-10', C)).toEqual({ tipo: 'em-dia', proximo: '2027-01-10' });
  });
  it('teste vencido sem contratar não é receita nem atraso; contratar começa no dia', () => {
    const t = f({ emTeste: true, inicio: '2026-12-01' });
    expect(situacao(t, '2026-12-20', C)).toEqual({ tipo: 'decidir', dias: 19 });
    expect(resumoMes([t], C, '2026-12-20')).toMatchObject({ previsto: 0, conta: { decidir: 1, atrasado: 0 } });
    expect(situacao({ ...contratar(t, '2026-12-20'), emTeste: false }, '2026-12-20', C)).toMatchObject({ tipo: 'vence-logo', faltam: 0 });
  });
  it('loja que voltou deve só o mês de antes da pausa', () => {
    const v = voltar(f({ inicio: '2026-07-01', saida: '2026-07-20' }), '2026-12-20');
    expect(v.saida).toBeUndefined();
    expect(mesesEmAberto(v, '2027-01-05')).toEqual(['2026-07']);
    expect(mesesEmAberto(v, '2027-01-12')).toEqual(['2026-07', '2027-01']);
    expect(fichaDe('x', v)!.pausas).toEqual([{ de: '2026-07-20', ate: '2026-12-20' }]);
  });
  it('as duas telas dão o mesmo número, também com plano anual e pagamento atrasado', () => {
    const anual = registrarPagamento(f({ loja: 'a', inicio: '2026-12-01', ciclo: 'anual' }), '2026-12', 89004, '2026-12-10');
    const tarde = f({ loja: 'b', inicio: '2026-11-01', pagamentos: [{ mes: '2026-11', valor: 8900, pagoEm: '2026-12-02' }] });
    const r = resumoMes([anual, tarde], C, '2026-12-15');
    const s = serieMeses([anual, tarde], C, '2026-12-15', 2);
    expect(s[1]).toEqual({ mes: '2026-12', previsto: r.previsto, recebido: r.recebido });
    expect([r.previsto, r.recebido]).toEqual([89004 + 8900, 89004 + 8900]);
    expect([aReceber(anual, C, '2027-03'), aReceber(anual, C, '2027-12')]).toEqual([0, 7417 * 12]);
    expect(situacao(anual, '2027-01-08', C)).toEqual({ tipo: 'em-dia', proximo: '2027-12-10' });
  });
});
