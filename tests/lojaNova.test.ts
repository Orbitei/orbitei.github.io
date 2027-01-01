import { describe, expect, it } from 'vitest';
import { menuCurto, nivelDaLoja, NOVA_DESDE, passosParaVender, VENDAS_MENU_INTEIRO } from '../src/core/lojaNova';
import { ehFamilia, menuDa } from '../src/core/menu';
import { funcoesLigadas } from '../src/core/segmentos';
import type { Passo } from '../src/core/primeirosPassos';

const base = { criado: '2027-01-02T12:00:00.000Z', papel: 'dono' as const, mostrarTudo: false, pedidos: 0, vendas: 0 };
const menu = menuDa('dono', funcoesLigadas('hamburgueria', undefined, false), 'hamburgueria', true);
const nomes = (n: 0 | 1 | 2, planos = false) => menuCurto(menu, n, planos).map((x) => (ehFamilia(x) ? x.titulo : x.label));

describe('loja nova', () => {
  it('cresce com a loja: essencial, primeiro pedido, menu inteiro', () => {
    expect(nivelDaLoja(base)).toBe(0);
    expect(nivelDaLoja({ ...base, pedidos: 1 })).toBe(1);
    expect(nivelDaLoja({ ...base, vendas: 1 })).toBe(1);
    expect(nivelDaLoja({ ...base, vendas: VENDAS_MENU_INTEIRO })).toBe(2);
    expect(nivelDaLoja({ ...base, mostrarTudo: true })).toBe(2);
  });
  it('loja que já existia, caixa e uso sem nuvem continuam com o menu inteiro', () => {
    expect(nivelDaLoja({ ...base, criado: '2026-12-30T10:00:00.000Z' })).toBe(2);
    expect(nivelDaLoja({ ...base, criado: undefined })).toBe(2);
    expect(nivelDaLoja({ ...base, papel: 'caixa' })).toBe(2);
    expect(NOVA_DESDE > '2026-12-31T23:59').toBe(true);
  });
  it('menu: cinco telas, depois entram PDV e cardápio; Planos aparece quando o teste vai acabar', () => {
    expect(nomes(0)).toEqual(['Visão geral', 'Pedidos', 'Produtos', 'Página da loja', 'Minha loja']);
    expect(nomes(0, true)).toEqual(['Visão geral', 'Pedidos', 'Produtos', 'Página da loja', 'Minha loja', 'Planos']);
    expect(nomes(1)).toEqual(['Visão geral', 'Pedidos', 'Vendas (PDV)', 'Cardápio', 'Página da loja', 'Minha loja']);
    expect(menuCurto(menu, 2, true)).toBe(menu);
  });
  it('quatro passos para vender, um de cada vez', () => {
    const p = (id: Passo['id'], feito = false): Passo => ({ id, titulo: id, texto: '', to: '', feito });
    const r = passosParaVender([p('segmento', true), p('logo'), p('produtos', true), p('fotos'), p('whatsapp'), p('horarios'), p('pix'), p('compartilhar')]);
    expect(r.vender.map((x) => x.id)).toEqual(['produtos', 'whatsapp', 'horarios', 'compartilhar']);
    expect([r.proximo?.id, r.faltam]).toEqual(['whatsapp', 3]);
    expect(r.depois.map((x) => x.id)).toEqual(['logo', 'fotos', 'pix']);
  });
});
