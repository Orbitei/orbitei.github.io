import { describe, expect, it } from 'vitest';
import { descontoDoTexto } from '../src/core/vendas';
import { bytesDe, caberNaNuvem, LIMITE_CATALOGO } from '../src/core/tamanhoCatalogo';
import { pode } from '../src/core/permissoes';

describe('desconto do item: ponto e vírgula valem igual', () => {
  it.each([
    ['2.50', 250], ['2,50', 250], ['R$ 2.50', 250], ['7,5%', 150], ['7.5%', 150], ['10.5%', 210], ['10,5 %', 210], ['150%', 2000], ['0', 0], ['.', 0], ['%', 0],
  ])('%s', (t, d) => expect(descontoDoTexto(t, 2000)).toBe(d));
  it('milhar continua valendo', () => {
    expect(descontoDoTexto('1.234,50', 500000)).toBe(123450);
    expect(descontoDoTexto('1.234', 500000)).toBe(123400);
  });
});

describe('catálogo cabe na nuvem', () => {
  const foto = (n: number, c: string) => 'data:image/jpeg;base64,' + c.repeat(n);
  const item = (i: string, f?: string) => ({ i, n: `Lanche ${i} é bom`, pu: 1000, ...(f ? { f } : {}) });
  it('pequeno: não muda nada', () => {
    const a = { loja: { logo: foto(10, 'L') }, categorias: [{ nome: 'A', itens: [item('1', foto(10, 'a'))] }] };
    expect(caberNaNuvem(a)).toEqual({ json: JSON.stringify(a), bytes: bytesDe(JSON.stringify(a)), tiradas: 0 });
  });
  it('grande: tira a mais pesada primeiro, dos dois lugares, e guarda logo e produtos', () => {
    const pesada = foto(300_000, 'p');
    const a = { loja: { logo: foto(390_000, 'L') }, categorias: [{ nome: 'Mais vendidos', itens: [item('1', pesada)] }, { nome: 'A', itens: [item('1', pesada), item('2', foto(100_000, 'b'))] }] };
    const r = caberNaNuvem(a);
    const p = JSON.parse(r.json);
    expect(r.tiradas).toBe(1);
    expect(r.bytes).toBeLessThanOrEqual(LIMITE_CATALOGO);
    expect(r.bytes).toBe(bytesDe(r.json));
    expect(p.loja.logo).toBe(a.loja.logo);
    expect(p.categorias[0].itens[0]).toEqual(item('1'));
    expect(p.categorias[1].itens).toEqual([item('1'), item('2', foto(100_000, 'b'))]);
    expect(a.categorias[0].itens[0].f).toBe(pesada);
  });
  it('só a logo já passa: ela sai por último', () => {
    const r = caberNaNuvem({ loja: { nome: 'X', logo: foto(950_000, 'L') }, categorias: [{ nome: 'A', itens: [item('1', foto(50, 'a'))] }] });
    expect(JSON.parse(r.json).loja).toEqual({ nome: 'X', logo: null });
    expect(r.bytes).toBeLessThan(LIMITE_CATALOGO);
  });
  it('conta acento como a nuvem conta', () => expect(bytesDe('pão')).toBe(4));
});

it('só dono e gerente marcam cupom de panfleto como usado', () => {
  expect([pode('dono', 'loja'), pode('gerente', 'loja'), pode('caixa', 'loja')]).toEqual([true, true, false]);
});
