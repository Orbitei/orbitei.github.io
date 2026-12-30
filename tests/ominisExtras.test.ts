import { describe, expect, it } from 'vitest';
import { podeGravar, pode } from '../src/core/permissoes';
import { faltaDesligarSuporte, novoAcesso, papelDe, suporteLigado } from '../src/core/lojas';
import { avisoAtivo, avisoDe } from '../src/core/avisoGeral';
import { CATALOGO_PADRAO as C, crescimento, csvLojas, fichaDe, mensagemCobranca, type FichaCliente } from '../src/core/comercial';

const f = (p: Partial<FichaCliente> = {}): FichaCliente => ({ loja: 'x', planoId: 'medio', extras: [], vencimento: 10, inicio: '2026-10-01', pagamentos: [], obs: '', ...p });

describe('painel Ominis: extras', () => {
  it('caixa marca acabou/chegou, mas não mexe em preço', () => {
    expect(pode('caixa', 'disponivel')).toBe(true);
    const g = (campos: string[]) => ({ caminho: ['lojas', 'l', 'produtos', 'p'], dados: {}, campos: campos.map((c) => [c]) });
    expect(podeGravar('caixa', g(['esgotado']), { nome: 'a' })).toBe(true);
    expect(podeGravar('caixa', g(['venda']), { nome: 'a' })).toBe(false);
  });
  it('a Ominis só entra como gerente quando o suporte está ligado', () => {
    const a = { equipe: ['d@x.com'], papeis: { 'd@x.com': 'dono' as const } };
    expect(papelDe(a, 'j.victor.baros.live@gmail.com')).toBe('gerente');
    expect(papelDe({ ...a, suporte: false }, 'j.victor.baros.live@gmail.com')).toBe('');
  });
  it('loja nova começa com o suporte desligado; a antiga fica como estava', () => {
    const nova = { id: 'x', ...novoAcesso('x', 'X', 'D@x.com') };
    expect(suporteLigado(nova)).toBe(false);
    expect(faltaDesligarSuporte(nova, 'd@x.com')).toBe(true);
    expect(faltaDesligarSuporte({ ...nova, suporte: true }, 'd@x.com')).toBe(false);
    expect(suporteLigado({ ...nova, suporte: true })).toBe(true);
    const antiga = { ...nova, termosVersao: '2026-12-15' };
    expect(suporteLigado(antiga)).toBe(true);
    expect(faltaDesligarSuporte(antiga, 'd@x.com')).toBe(false);
  });
  it('aviso: valida, some depois da data e quando a pessoa fecha', () => {
    expect(avisoDe({ texto: '  ' })).toBeNull();
    const a = avisoDe({ id: 'a1', tipo: 'novidade', texto: 'Oi', link: 'javascript:x', ate: '2026-12-20' })!;
    expect(a.link).toBeUndefined();
    expect(avisoAtivo(a, '2026-12-15', [])).toBe(true);
    expect(avisoAtivo(a, '2026-12-21', [])).toBe(false);
    expect(avisoAtivo(a, '2026-12-15', ['a1'])).toBe(false);
  });
  it('crescimento do mês e cancelamento', () => {
    const lojas = [{ id: 'a', criado: '2026-09-01' }, { id: 'b', criado: '2026-12-02' }, { id: 'c', criado: '2026-08-01' }];
    const pg = (mes: string) => [{ mes, valor: 8900, pagoEm: `${mes}-10` }];
    const fichas = { a: f({ loja: 'a', pagamentos: pg('2026-10') }), b: f({ loja: 'b', inicio: '2026-12-10', pagamentos: pg('2026-12') }), c: f({ loja: 'c', inicio: '2026-08-15', saida: '2026-12-05', pagamentos: pg('2026-09') }) };
    const r = crescimento(lojas, fichas, C, '2026-12-15');
    expect(r).toMatchObject({ entraram: 1, viraramClientes: 1, sairam: 1, mrrAntigo: 8900, mrrNovo: 8900, mrrPerdido: 8900, churn: 50 });
    // testes que desistiram não são cancelamento, nem quem não pagou virou cliente
    const testes = crescimento(lojas, { a: fichas.a, b: f({ loja: 'b', inicio: '2026-12-10' }), c: f({ loja: 'c', saida: '2026-12-05' }) }, C, '2026-12-15');
    expect(testes).toMatchObject({ viraramClientes: 0, sairam: 0, mrrPerdido: 0, churn: 0 });
  });
  it('atendimentos e saída passam pela validação', () => {
    const x = fichaDe('x', { ...f(), atendimentos: [{ quando: '2026-12-15', problema: 'p', solucao: '', feito: false }], saida: '2026-12-01' })!;
    expect(x.atendimentos?.[0]).toMatchObject({ problema: 'p', feito: false });
    expect(x.saida).toBe('2026-12-01');
  });
  it('planilha e mensagem de cobrança', () => {
    const t = csvLojas([{ Loja: 'A;B', Valor: 10 }]);
    expect(t.startsWith('﻿Loja;Valor')).toBe(true);
    expect(t).toContain('"A;B";10');
    expect(mensagemCobranca('Temperei', 8900, '2026-12-10', 5)).toContain('venceu em 10/12/2026');
    expect(mensagemCobranca('Temperei', 89004, '2026-12-10', 5, { anual: true, meses: 1 })).toMatch(/anuidade.*890,04/);
    expect(mensagemCobranca('Temperei', 8900, '2026-10-10', 70, { meses: 3 })).toMatch(/3 mensalidades.*267,00/);
    expect(mensagemCobranca('Temperei', 8900, '2026-12-18', 0)).toContain('vence em 18/12/2026');
  });
});
