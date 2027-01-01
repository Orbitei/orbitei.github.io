import { describe, expect, it } from 'vitest';
import { avisoDaConta, pausaEm, situacaoDoPlano, telaTrancada } from '../src/core/plano';
import { CATALOGO_PADRAO as C, encerrarPausa, fichaNova, mensalidadeDaLoja, mesAPagar, registrarPagamento, situacao, type FichaCliente } from '../src/core/comercial';

const loja = { plano: 'ativo' as const, criado: '2027-01-01T12:00:00Z', pacote: 'plus' as const, termosVersao: '2026-12-31.2', mensalidade: { vence: '2027-02-16', valor: 7990 } };
const em = (dia: string, hora = '15:00') => situacaoDoPlano(loja, Date.parse(`${dia}T${hora}:00Z`));

describe('mensalidade atrasada: o sistema cuida sozinho', () => {
  it('avisa 3 dias antes, no dia e no atraso, com tudo funcionando', () => {
    expect(avisoDaConta(em('2027-02-10'))).toBeNull();
    expect(avisoDaConta(em('2027-02-13'))!.titulo).toBe('Sua mensalidade vence dia 16/02');
    expect(avisoDaConta(em('2027-02-16'))!.titulo).toBe('Sua mensalidade vence hoje');
    expect(avisoDaConta(em('2027-02-20'))).toEqual({ titulo: 'Sua mensalidade venceu dia 16/02', texto: 'Tudo continua funcionando até dia 25/02.' });
    expect(em('2027-02-25')).toMatchObject({ fase: 'assinante', pacote: 'plus' });
    expect('essencial' in em('2027-02-25')).toBe(false);
  });
  it('10 dias: essencial; 20 dias: pausa. Sempre às 6h, nunca de noite', () => {
    expect('essencial' in em('2027-02-26', '03:30')).toBe(false); // 0h30 em Brasília
    expect(em('2027-02-26', '09:00')).toMatchObject({ fase: 'assinante', essencial: true });
    expect(avisoDaConta(em('2027-02-27'))!.texto).toContain('o link pausa dia 08/03');
    expect(em('2027-03-08', '08:59').fase).toBe('assinante');
    expect(em('2027-03-08', '09:00').fase).toBe('parado');
  });
  it('no essencial ficam pedidos, produtos, a loja e as cópias; o resto espera', () => {
    for (const r of ['/', '/pedidos', '/produtos', '/produtos/x', '/loja', '/excel', '/planos', '/equipe']) expect(telaTrancada(r, 'entrada', true)).toBeNull();
    for (const r of ['/vendas', '/relatorios', '/posta-ai', '/clientes', '/cozinha', '/pdf']) expect(telaTrancada(r, 'entrada', true)?.texto).toMatch(/guardado/);
  });
  it('quem paga nunca tem o link com data para pausar', () => {
    expect(pausaEm(loja)).toBeNull();
  });
  it('sem mensalidade gravada (lojas de antes) nada muda', () => {
    const { mensalidade: _m, ...antiga } = loja;
    expect(situacaoDoPlano(antiga, Date.parse('2028-01-01'))).toEqual({ fase: 'assinante', pacote: 'plus' });
    expect(situacaoDoPlano({ plano: 'ativo', criado: '2026-10-01' }, Date.parse('2028-01-01')).fase).toBe('livre');
  });
});

describe('o vencimento sai da ficha', () => {
  const nova: FichaCliente = { ...fichaNova('x', '2027-01-01T12:00:00Z', C), planoId: 'plus' };
  it('só nas lojas novas, e só depois de contratar', () => {
    expect(nova.automatico).toBe(true);
    expect(fichaNova('jottav', '2026-09-01T12:00:00Z', C).automatico).toBeUndefined();
    expect(mensalidadeDaLoja({ ...nova, emTeste: true }, C)).toBeNull();
    expect(mensalidadeDaLoja({ ...nova, automatico: undefined }, C)).toBeNull();
    expect(mensalidadeDaLoja(nova, C)).toEqual({ vence: '2027-01-16', valor: 7990 });
  });
  it('pagou: vai para o mês seguinte; no anual, para o ano seguinte', () => {
    expect(mensalidadeDaLoja(registrarPagamento(nova, '2027-01', 7990, '2027-01-10'), C)!.vence).toBe('2027-02-16');
    const a = { ...nova, ciclo: 'anual' as const };
    expect(mensalidadeDaLoja(registrarPagamento(a, '2027-01', 79900, '2027-01-16'), C)).toEqual({ vence: '2028-01-16', valor: 79900 });
  });
  it('voltou depois de pausar: paga um mês só, e o tempo parado fica de fora', () => {
    const hoje = '2027-03-20'; // venceu 16/01, pausou 05/02
    expect(situacao(nova, hoje, C)).toMatchObject({ tipo: 'atrasado', meses: 1 });
    const f = encerrarPausa(nova, hoje);
    expect(f.pausas).toEqual([{ de: '2027-02-05', ate: hoje }]);
    const pago = registrarPagamento(f, mesAPagar(f, hoje, C), 7990, hoje);
    expect(mensalidadeDaLoja(pago, C)!.vence).toBe('2027-04-16');
    expect(situacao(pago, hoje, C).tipo).toBe('em-dia');
  });
});
