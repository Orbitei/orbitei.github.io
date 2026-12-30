import { describe, expect, it } from 'vitest';
import { anoDaDeclaracao, lerDeclaracao, resumoDoAno, textoDeclaracao } from '../src/core/declaracao';
import { lojaPronta, mensagemPronta } from '../src/core/implantacao';
import type { Venda } from '../src/types';
const v = (quando: string, total: number, cancelada?: string) => ({ quando, total, cancelada }) as Venda;
const FIM = new Date(2026, 11, 30);

describe('declaração anual', () => {
  it('soma as lojas por mês, sem canceladas e sem outros anos', () => {
    const r = resumoDoAno([{ vendas: [v('2026-03-10T15:00:00Z', 1000), v('2026-03-11T15:00:00Z', 500, 'x'), v('2025-12-10T15:00:00Z', 900)] }, { vendas: [v('2026-03-20T15:00:00Z', 300), v('2026-12-01T15:00:00Z', 200)] }], 2026, { fora: { '2026-01': 700, '2025-01': 9 }, servicos: { 2026: 250 } }, undefined, FIM);
    expect(r.meses[2]).toEqual({ mes: '2026-03', porLoja: [1000, 300], sistema: 1300, fora: 0, total: 1300 });
    expect([r.total, r.porLoja, r.fora, r.servicos, r.comercio]).toEqual([2200, [1000, 500], 700, 250, 1950]);
    expect(r.vazios).toHaveLength(9);
    expect(r.vazios).not.toContain('2026-12');
  });
  it('MEI aberto no ano: limite proporcional e meses de antes não faltam', () => {
    const r = resumoDoAno([{ vendas: [v('2026-11-10T15:00:00Z', 2_100_000)] }], 2026, {}, '2026-10', FIM);
    expect([r.limite, r.passou, r.vazios]).toEqual([2_025_000, true, ['2026-10']]);
  });
  it('serviço nunca passa do total; dado estranho é descartado', () => {
    expect(resumoDoAno([{ vendas: [v('2026-03-10T15:00:00Z', 100)] }], 2026, { servicos: { 2026: 999 } }).comercio).toBe(0);
    expect(lerDeclaracao({ fora: { '2026-13': 5, '2026-02': 5.4, x: 1 }, servicos: { 2026: -1 }, empregado: { 2026: false, a: true } })).toEqual({ fora: { '2026-02': 5 }, empregado: { 2026: false } });
    expect(lerDeclaracao({})).toBeUndefined();
  });
  it('até maio mostra o ano passado', () => {
    expect([anoDaDeclaracao(new Date(2027, 0, 2)), anoDaDeclaracao(new Date(2027, 4, 31)), anoDaDeclaracao(new Date(2027, 5, 1))]).toEqual([2026, 2026, 2027]);
  });
  it('texto pronto para o contador', () => {
    const t = textoDeclaracao(resumoDoAno([{ vendas: [v('2026-03-10T15:00:00Z', 1000)] }, { vendas: [] }], 2026), ['A', 'B'], false);
    expect(t).toContain('A: R$ 10,00');
    expect(t).toContain('Total do ano: R$ 10,00');
    expect(t).toContain('Teve empregado: não');
  });
});

describe('loja pronta', () => {
  it('sem cardápio, falta tudo; a mensagem pede só o que falta e não mostra a chave Pix', () => {
    expect(lojaPronta('').every((i) => !i.feito)).toBe(true);
    const it5 = Array.from({ length: 5 }, (_, i) => ({ i: String(i), n: 'x', f: i < 3 ? 'a' : undefined }));
    const j = JSON.stringify({ loja: { logo: 'x', whatsapp: '55', horarios: [null, ['18:00', '23:00']], entrega: { ativa: true, retirada: false }, pix: { k: 'SEGREDO', n: 'n', c: 'c' } }, categorias: [{ nome: 'a', itens: it5 }] });
    const l = lojaPronta(j, '2026-12-30');
    expect(l.filter((i) => !i.feito)).toEqual([]);
    expect(JSON.stringify(l)).not.toContain('SEGREDO');
    const m = mensagemPronta('Loja', lojaPronta(j));
    expect(m).toContain('1. Fazer um pedido de teste');
    expect(m).not.toContain('2. ');
  });
});
