import { describe, expect, it } from 'vitest';
import { avisoDaConta, pausaEm, podeConfiar, situacaoDoPlano, telaTrancada } from '../src/core/plano';
import { CATALOGO_PADRAO as C, fichaNova, mensalidadeDaLoja, receber, registrarPagamento, situacao, type FichaCliente } from '../src/core/comercial';

const loja = { plano: 'ativo' as const, criado: '2027-01-01T12:00:00Z', pacote: 'plus' as const, termosVersao: '2026-12-31.2', mensalidade: { vence: '2027-02-16', valor: 7990 } };
const em = (dia: string, hora = '15:00') => situacaoDoPlano(loja, Date.parse(`${dia}T${hora}:00Z`));

describe('mensalidade atrasada: o sistema cuida sozinho', () => {
  it('avisa 3 dias antes, no dia e no atraso, com tudo funcionando', () => {
    expect(avisoDaConta(em('2027-02-10'))).toBeNull();
    expect(avisoDaConta(em('2027-02-13'))!.titulo).toBe('Sua mensalidade vence dia 16/02');
    expect(avisoDaConta(em('2027-02-16'))!.titulo).toBe('Sua mensalidade vence hoje');
    expect(avisoDaConta(em('2027-02-18'))).toEqual({ titulo: 'Sua mensalidade venceu dia 16/02', texto: 'Tudo continua funcionando até dia 20/02.' });
    expect(em('2027-02-20')).not.toHaveProperty('etapa');
  });
  it('5 dias: fecham as vantagens; 10: essencial; 15: pausa. Sempre às 6h, nunca de noite', () => {
    expect(em('2027-02-21', '03:30')).not.toHaveProperty('etapa'); // 0h30 em Brasília
    expect(em('2027-02-21', '09:00')).toMatchObject({ etapa: 'leve' });
    expect(em('2027-02-26', '09:00')).toMatchObject({ etapa: 'essencial' });
    expect(avisoDaConta(em('2027-02-27'))!.texto).toContain('o link pausa dia 03/03');
    expect(em('2027-03-03', '08:59').fase).toBe('assinante');
    expect(em('2027-03-03', '09:00').fase).toBe('parado');
  });
  it('o que fecha em cada etapa', () => {
    for (const r of ['/pedidos', '/vendas', '/cozinha', '/clientes', '/contas', '/produtos']) expect(telaTrancada(r, 'plus', 'leve')).toBeNull();
    for (const r of ['/relatorios', '/posta-ai', '/kits', '/pdf', '/orcamento']) expect(telaTrancada(r, 'plus', 'leve')?.texto).toMatch(/guardado/);
    for (const r of ['/', '/pedidos', '/produtos', '/produtos/x', '/pagina', '/loja', '/excel', '/planos', '/equipe']) expect(telaTrancada(r, 'entrada', 'essencial')).toBeNull();
    for (const r of ['/vendas', '/relatorios', '/clientes', '/cozinha', '/pdf']) expect(telaTrancada(r, 'entrada', 'essencial')?.texto).toMatch(/guardado/);
  });
  it('"Já paguei" libera por 2 dias, uma vez por vencimento', () => {
    const t = Date.parse('2027-03-05T15:00:00Z');
    const parada = situacaoDoPlano(loja, t);
    expect(podeConfiar(parada)).toBe(true);
    const c = { vence: '2027-02-16', em: '2027-03-05T14:59:00Z' };
    expect(situacaoDoPlano(loja, t, c)).toMatchObject({ fase: 'assinante', pacote: 'plus', confianca: true });
    expect(situacaoDoPlano(loja, Date.parse('2027-03-08T08:59:00Z'), c).fase).toBe('assinante');
    expect(situacaoDoPlano(loja, Date.parse('2027-03-08T09:00:00Z'), c).fase).toBe('parado'); // às 6h, não às 12h
    expect(podeConfiar(parada, c)).toBe(false);
    expect(podeConfiar(em('2027-02-18'))).toBe(false);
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
    const hoje = '2027-03-20'; // venceu 16/01, pausou 31/01
    expect(situacao(nova, hoje, C)).toMatchObject({ tipo: 'atrasado', meses: 1 });
    const pago = receber(nova, C, hoje);
    expect(pago.pagamentos).toHaveLength(1);
    // 15 dias do mês já tinham sido usados: sobram 15 a partir do pagamento
    expect(mensalidadeDaLoja(pago, C)!.vence).toBe('2027-04-05');
    expect(situacao(pago, hoje, C).tipo).toBe('em-dia');
  });
});
