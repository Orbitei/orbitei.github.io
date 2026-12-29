import { describe, expect, it } from 'vitest';
import type { Cliente, Product, Venda } from '../src/types';
import { faltaHistorico, indicadores, recomendacoes, type DadosRec } from '../src/core/visaoGeral';

const AGORA = new Date(2026, 11, 29, 20, 0); // terça, 20h
const dia = (n: number, h = 19) => { const d = new Date(AGORA); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const p = (id: string, venda: number, custo: number | null, x: Partial<Product> = {}) => ({ id, nome: id, categoria: 'Burgers', unidade: 'un', venda, custo, ...x }) as Product;
let k = 0;
const v = (n: number, itens: [string, number, number | null][], x: Partial<Venda> = {}, h = 19): Venda => ({ id: `v${k++}`, quando: dia(n, h), itens: itens.map(([produtoId, total, custo]) => ({ produtoId, nome: produtoId, qtd: 1, unidade: 'un', total, custo })), desconto: 0, total: itens.reduce((a, i) => a + i[1], 0), pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '', ...x }) as Venda;
const dados = (o: Partial<DadosRec>): DadosRec => ({ vendas: [], produtos: [], clientes: [], visitas30: null, pedidos30: 0, emCombo: new Set(), agora: AGORA, ...o });
const ids = (o: Partial<DadosRec>) => recomendacoes(dados(o)).map((r) => r.id.split(':')[0]);

describe('indicadores', () => {
  const ps = [p('a', 2000, 1000), p('b', 1000, 400)];
  it('soma o período, o lucro, o valor por venda e quem voltou', () => {
    const vs = [v(0, [['a', 2000, 1000]], { cliente: 'Ana' }), v(3, [['b', 1000, 400]], { cliente: 'Bia' }), v(20, [['a', 2000, 1000]], { cliente: 'ANA' }), v(2, [['a', 2000, 1000]], { cancelada: 'x' })];
    const x = indicadores(vs, ps, '7d', AGORA);
    expect([x.total, x.vendas, x.ticket, x.lucro, x.margem]).toEqual([3000, 2, 1500, 1600, 53]);
    expect([x.clientes, x.voltaram]).toEqual([2, 1]);
    expect(x.barras).toHaveLength(7);
    expect(x.barras.at(-1)).toMatchObject({ rotulo: 'hoje', total: 2000 });
  });
  it('só compara quando a loja já vendia no período anterior inteiro', () => {
    expect(indicadores([v(0, [['a', 2000, 1000]]), v(9, [['a', 1000, 500]])], ps, '7d', AGORA).variacao).toBeNull();
    expect(indicadores([v(0, [['a', 2000, 1000]]), v(9, [['a', 1000, 500]]), v(13, [['a', 600, 500]])], ps, '7d', AGORA).variacao).toBe(25);
  });
  it('hoje compara com o mesmo dia da semana passada, até a mesma hora', () => {
    const vs = [v(0, [['a', 1500, 1000]]), v(7, [['a', 1000, 500]], {}, 18), v(7, [['a', 9000, 500]], {}, 22), v(1, [['a', 5000, 500]])];
    expect(indicadores(vs, ps, 'hoje', AGORA).variacao).toBe(50);
  });
  it('loja sem venda não quebra', () => {
    expect(indicadores([], ps, 'hoje', AGORA)).toMatchObject({ total: 0, margem: null, variacao: null, barras: [], maisVendidos: [] });
  });
});

describe('o que pode melhorar', () => {
  // 4 semanas: 2 vendas por dia, segunda fraca
  const mes = (extra: (n: number) => [string, number, number | null][] = () => []) =>
    Array.from({ length: 30 }, (_, n) => { const seg = new Date(dia(n)).getDay() === 1; return [v(n, [['a', seg ? 500 : 3000, 200]]), v(n, [['b', seg ? 500 : 3000, 200], ...extra(n)])]; }).flat();
  const ps = [p('a', 3000, 200), p('b', 3000, 200)];

  it('poucos dados: não inventa conselho', () => {
    const vs = Array.from({ length: 10 }, (_, n) => v(n, [['a', n === 1 ? 100 : 3000, 200]]));
    expect(ids({ vendas: vs, produtos: ps })).toEqual([]);
    expect(faltaHistorico(vs, '2026-12-29')).toBe(19);
    expect(faltaHistorico([], '2026-12-29')).toBe(28);
  });
  it('dia fraco com 4 semanas, e nunca um dia em que a loja fecha', () => {
    const r = recomendacoes(dados({ vendas: mes(), produtos: ps }));
    expect(r[0]).toMatchObject({ id: 'dia:1', titulo: 'Segunda é o seu dia mais fraco' });
    expect(r[0].motivo).toContain('10');
    const horarios = Array.from({ length: 7 }, (_, i) => ({ aberto: i !== 1, abre: '18:00', fecha: '23:00' }));
    expect(ids({ vendas: mes(), produtos: ps, horarios })).not.toContain('dia');
  });
  it('margem apertada só com o custo conhecido', () => {
    const vs = Array.from({ length: 12 }, (_, n) => v(n, [['a', 1000, 900]]));
    expect(ids({ vendas: vs, produtos: [p('a', 1000, 900)] })).toEqual(['margem']);
    expect(ids({ vendas: vs.map((x) => ({ ...x, itens: x.itens.map((i) => ({ ...i, custo: null })) })), produtos: [p('a', 1000, null)] })).toEqual(['custo']);
  });
  it('cliente sumido: comprou 2 vezes, 45 dias, com WhatsApp e sem ter pedido para sair', () => {
    const c = (o: Partial<Cliente> = {}) => ({ id: 'c1', nome: 'Ana', telefone: '86999990000', endereco: '', obs: '', criado: '', ...o }) as Cliente;
    const vs = [v(50, [['a', 3000, 200]], { clienteId: 'c1' }), v(60, [['a', 3000, 200]], { clienteId: 'c1' })];
    expect(ids({ vendas: vs, produtos: ps, clientes: [c()] })).toContain('sumidos');
    expect(ids({ vendas: vs, produtos: ps, clientes: [c({ semCampanha: true })] })).not.toContain('sumidos');
    expect(ids({ vendas: vs.slice(0, 1), produtos: ps, clientes: [c()] })).not.toContain('sumidos');
    expect(ids({ vendas: [...vs, v(3, [['a', 3000, 200]], { clienteId: 'c1' })], produtos: ps, clientes: [c()] })).not.toContain('sumidos');
  });
  it('saem juntos vira combo, menos o que já é combo', () => {
    const vs = Array.from({ length: 6 }, (_, n) => v(n, [['a', 3000, 200], ['b', 3000, 200]]));
    expect(ids({ vendas: vs, produtos: ps })).toEqual(['par']);
    expect(recomendacoes(dados({ vendas: vs, produtos: ps }))[0].acao).toBe('Montar um combo');
    expect(recomendacoes(dados({ vendas: vs, produtos: [...ps, p('Combo Casal', 5000, null)] }))[0].acao).toBe('Ver combos');
    expect(ids({ vendas: vs, produtos: ps, emCombo: new Set(['a']) })).toEqual([]);
    expect(ids({ vendas: vs, produtos: [p('a', 3000, 200, { categoria: 'Bebidas' }), p('b', 3000, 200, { categoria: 'Acompanhamentos' })] })).toEqual([]);
  });
  it('bom lucro e pouca saída vai para o destaque', () => {
    const muitos = [...ps, p('c', 4000, 500), p('d', 1000, 800)];
    expect(recomendacoes(dados({ vendas: mes(), produtos: muitos })).find((r) => r.id === 'destaque:c')?.titulo).toBe('c dá bom lucro e vende pouco');
  });
  it('muita visita e pouco pedido; e o que vai faltar vem primeiro', () => {
    expect(ids({ visitas30: 100, pedidos30: 2 })).toEqual(['conversao']);
    expect(ids({ visitas30: 100, pedidos30: 3 })).toEqual([]);
    expect(ids({ visitas30: 20, pedidos30: 0 })).toEqual([]);
    const vs = Array.from({ length: 30 }, (_, n) => v(n, [['a', 3000, 200]]));
    expect(ids({ vendas: vs, produtos: [p('a', 3000, 200, { estoque: 2 })] })[0]).toBe('faltar');
  });
});
