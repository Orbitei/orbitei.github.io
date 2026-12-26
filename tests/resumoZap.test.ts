import { describe, expect, it } from 'vitest';
import { periodosDoResumo, resumoZapTexto } from '../src/core/resumoZap';
import type { Product, Venda } from '../src/types';

const nomes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
const produtos = nomes.map((n) => ({ id: n, nome: `Lanche ${n}`, categoria: 'x', unidade: 'un', custo: 500, custosAdicionais: 0, venda: 1000 })) as unknown as Product[];
let k = 0;
const v = (dia: string, id: string, qtd: number, custo: number | null = 500): Venda =>
  ({ id: String(++k), quando: `${dia}T15:00:00`, cliente: '', itens: [{ produtoId: id, nome: `Lanche ${id}`, qtd, unidade: 'un', total: qtd * 1000, custo: custo == null ? null : custo * qtd }], desconto: 0, taxa: 0, total: qtd * 1000, pagamento: 'pix', pagamentoLabel: 'Pix' }) as unknown as Venda;
const vendas = [v('2026-12-18', 'A', 5), ...['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => v('2026-12-25', n, 9 - i)), v('2026-12-22', 'A', 1), v('2026-12-05', 'H', 1)];
const loja = { nomeFantasia: 'JottaV Burguer' };
const faz = (t: 'dia' | 'semana' | 'mes', lucro = true) => resumoZapTexto(t, '2026-12-25', vendas, produtos, loja, lucro, '2026-12-25').replace(/\u00a0/g, ' ');

describe('resumos para o WhatsApp', () => {
  it('períodos: semana de segunda ao dia, mês do dia 1 ao dia, e os iguais de antes', () => {
    expect(periodosDoResumo('semana', '2026-12-25')).toEqual({ atual: { de: '2026-12-21', ate: '2026-12-25' }, antes: { de: '2026-12-14', ate: '2026-12-18' } });
    expect(periodosDoResumo('semana', '2026-12-27').atual).toEqual({ de: '2026-12-21', ate: '2026-12-27' }); // domingo fecha a semana
    expect(periodosDoResumo('mes', '2026-12-25')).toEqual({ atual: { de: '2026-12-01', ate: '2026-12-25' }, antes: { de: '2026-11-01', ate: '2026-11-25' } });
  });
  it('dia: só o top 3 e a soma do resto', () => {
    const t = faz('dia');
    expect(t).toContain('*VENDAS DE HOJE*\n_JottaV Burguer · 25/12/2026_');
    expect(t).toContain('*Top 3 de vendas*\n1. 9x Lanche A: *R$ 90,00*\n2. 8x Lanche B: *R$ 80,00*\n3. 7x Lanche C: *R$ 70,00*\n_E mais 4 produtos: R$ 180,00_');
    expect(t).not.toContain('Menos vendidos');
  });
  it('semana e mês: top 5, menos vendidos e os sem venda', () => {
    const s = faz('semana');
    expect(s).toContain('*Menos vendidos*\n1. 3x Lanche G: *R$ 30,00*\n2. 4x Lanche F: *R$ 40,00*');
    expect(s).toContain('*Sem nenhuma venda (2)*\n- Lanche H\n- Lanche I');
    expect(s).toContain('Melhor dia: sexta, 25/12');
    const m = faz('mes');
    expect(m).toContain('*RESUMO DE DEZEMBRO*');
    expect(m).toContain('*Menos vendidos*\n1. 1x Lanche H');
    expect(m).toContain('*Sem nenhuma venda (1)*');
  });
  it('sem permissão não mostra lucro; sem custo avisa; só símbolos simples', () => {
    expect(faz('mes', false)).not.toMatch(/Lucro|Taxas/);
    expect(resumoZapTexto('dia', '2026-12-25', [v('2026-12-25', 'A', 1, null)], produtos, loja, true)).toContain('Lucro parcial');
    expect(faz('semana')).not.toMatch(/[^\n\x20-\u017F]/);
    expect(resumoZapTexto('dia', '2026-12-24', vendas, produtos, loja, true)).toContain('Nenhuma venda');
  });
});
