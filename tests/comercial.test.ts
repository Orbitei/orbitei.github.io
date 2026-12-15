import { describe, expect, it } from 'vitest';
import { CATALOGO_PADRAO as C, catalogoDe, fichaDe, fichaNova, mensalidade, mesAPagar, registrarPagamento, resumoMes, situacao, type FichaCliente } from '../src/core/comercial';

const f = (p: Partial<FichaCliente> = {}): FichaCliente => ({ loja: 'x', planoId: 'medio', extras: [], vencimento: 10, inicio: '2026-10-01', pagamentos: [], obs: '', ...p });

describe('comercial', () => {
  it('mensalidade soma plano e pacotes mensais; valor combinado manda', () => {
    expect(mensalidade(f(), C)).toBe(8900);
    expect(mensalidade(f({ extras: ['automacao', 'fotos'] }), C)).toBe(12800);
    expect(mensalidade(f({ valorEspecial: 5900 }), C)).toBe(5900);
  });
  it('situação: teste, em dia, vence logo, atrasada com lembrete e pausa', () => {
    expect(situacao(f({ inicio: '2026-12-20' }), '2026-12-15', C).tipo).toBe('teste');
    const pago = f({ pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-09' }] });
    expect(situacao(pago, '2026-12-15', C)).toEqual({ tipo: 'em-dia', proximo: '2027-01-10' });
    expect(situacao(pago, '2027-01-08', C).tipo).toBe('vence-logo');
    expect(situacao(f(), '2026-12-12', C)).toMatchObject({ tipo: 'atrasado', dias: 2, acao: 'aguardar' });
    expect(situacao(f(), '2026-12-16', C)).toMatchObject({ acao: 'lembrar' });
    expect(situacao(f(), '2026-12-21', C)).toMatchObject({ acao: 'pausar' });
    // antes do dia 10, olha novembro
    expect(situacao(f(), '2026-12-05', C)).toMatchObject({ tipo: 'atrasado', vence: '2026-11-10' });
  });
  it('registrar pagamento marca o mês certo', () => {
    const a = f();
    const m = mesAPagar(a, '2026-12-16', C);
    expect(m).toBe('2026-12');
    expect(situacao(registrarPagamento(a, m, 8900, '2026-12-16'), '2026-12-16', C).tipo).toBe('em-dia');
  });
  it('resumo do mês', () => {
    const r = resumoMes([f({ pagamentos: [{ mes: '2026-12', valor: 8900, pagoEm: '2026-12-09' }] }), f({ loja: 'y' }), f({ loja: 'z', inicio: '2027-01-01' })], C, '2026-12-15');
    expect(r.previsto).toBe(17800);
    expect(r.recebido).toBe(8900);
    expect(r.conta).toEqual({ teste: 1, 'em-dia': 1, 'vence-logo': 0, atrasado: 1 });
  });
  it('valida o que vem da nuvem', () => {
    expect(catalogoDe(null)).toBe(C);
    expect(catalogoDe({ planos: [{ id: 'a', nome: 'A', preco: -5 }], extras: [] }).planos[0].preco).toBe(0);
    expect(fichaDe('x', { vencimento: 40, pagamentos: [{ mes: 'ruim' }] })).toMatchObject({ vencimento: 28, pagamentos: [] });
    expect(fichaNova('x', '2026-12-01T10:00:00Z', C)).toMatchObject({ planoId: 'medio', inicio: '2026-12-15', vencimento: 15 });
  });
});
