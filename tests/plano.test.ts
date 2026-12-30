import { describe, expect, it } from 'vitest';
import { CATALOGO_PADRAO as C, comPlanosNovos, mensalidade, planosParaLojas, type FichaCliente } from '../src/core/comercial';
import { cardapioNoPlano, conviteDoDia, itensDeFora, lojaNoPlano, pausaEm, PLANOS, planosNaTela, PLANOS_NA_TELA, situacaoDoPlano, telaTrancada } from '../src/core/plano';
import { TELAS } from '../src/core/menu';
import { defaultStore } from '../src/core/defaults';
const T = Date.parse('2027-03-01T12:00:00Z');
const a = (o: object) => ({ plano: 'teste' as const, criado: new Date(T).toISOString(), ...o });
const dias = (n: number) => new Date(T - n * 864e5).toISOString();
const f = (o: Partial<FichaCliente>): FichaCliente => ({ loja: 'x', planoId: 'completo', extras: [], vencimento: 10, inicio: '2027-01-01', pagamentos: [], obs: '', ...o });

describe('plano da loja', () => {
  it('lojas de antes dos planos ficam livres, em qualquer situação', () => {
    for (const plano of ['teste', 'ativo', 'atrasado', 'pausado'] as const) expect(situacaoDoPlano({ plano, criado: '2026-12-10T10:00:00Z' }, T)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano(null)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano({ plano: 'teste', criado: '' }, T).fase).toBe('livre');
  });
  it('30 dias com tudo, 2 para pagar, e a pausa só entra às 6h da manhã', () => {
    expect(situacaoDoPlano(a({}), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 30 });
    expect(situacaoDoPlano(a({ criado: dias(29.5) }), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 1 });
    expect(situacaoDoPlano(a({ criado: dias(30) }), T)).toMatchObject({ fase: 'escolher', pacote: 'completo' });
    // criada às 20h (Brasília): o prazo vence de noite, mas a loja vende até a manhã seguinte
    const noite = { plano: 'teste' as const, criado: '2027-01-01T23:00:00.000Z' };
    expect(new Date(pausaEm(noite)!).toISOString()).toBe('2027-02-03T09:00:00.000Z');
    expect(situacaoDoPlano(noite, Date.parse('2027-02-03T08:59:00Z'))).toEqual({ fase: 'escolher', pacote: 'completo', resta: 1 });
    expect(situacaoDoPlano(noite, Date.parse('2027-02-03T09:00:00Z'))).toEqual({ fase: 'parado', pacote: 'parado' });
    expect(situacaoDoPlano(a({ pacote: 'entrada' }), T).pacote).toBe('completo');
    expect(situacaoDoPlano(a({ plano: 'ativo', pacote: 'plus' }), T)).toEqual({ fase: 'assinante', pacote: 'plus' });
    expect(situacaoDoPlano(a({ plano: 'pausado', pacote: 'plus' }), T).fase).toBe('parado');
    expect(pausaEm({ plano: 'teste', criado: '2026-12-10T10:00:00Z' })).toBeNull();
  });
  it('cada plano abre o que promete', () => {
    const abre = (p: 'entrada' | 'plus' | 'completo' | 'parado') => TELAS.map((t) => t.to).filter((r) => !telaTrancada(r, p));
    expect(abre('completo')).toHaveLength(TELAS.length);
    for (const r of ['/', '/produtos', '/adicionais', '/kits', '/pdf', '/pagina', '/loja', '/equipe', '/planos']) expect(abre('entrada')).toContain(r);
    expect(abre('plus').filter((r) => !abre('entrada').includes(r)).sort()).toEqual(['/balanca', '/clientes', '/compras', '/contas', '/cozinha', '/etiquetas', '/orcamento', '/pedidos', '/vendas'].filter((r) => TELAS.some((t) => t.to === r)));
    expect(telaTrancada('/relatorios?aba=declaracao', 'plus')?.desde).toBe('completo');
    expect(abre('parado').sort()).toEqual(['/', '/equipe', '/planos']);
  });
  it('Cardápio: até 40 itens no link, com adicionais; Gestão sem limite', () => {
    const cat = (de: number, n: number) => ({ nome: 'c', itens: Array.from({ length: n }, (_, i) => ({ i: String(de + i), n: 'x' })) });
    // a primeira é "Mais vendidos": repete itens das outras
    const arq = { v: 1, gerado: '', loja: { nome: 'L', whatsapp: '9' }, categorias: [cat(0, 5), cat(0, 30), cat(30, 15), cat(45, 3)], ad: [1] } as never;
    const g = cardapioNoPlano(arq, 'entrada');
    expect(g.categorias.map((c) => c.itens.length)).toEqual([5, 30, 10]);
    expect(g).toMatchObject({ ad: [1] });
    expect(itensDeFora(arq, 'entrada')).toBe(8);
    expect(itensDeFora(arq, 'plus')).toBe(0);
    expect(cardapioNoPlano(arq, 'plus')).toBe(arq);
  });
  it('loja pausada: o link avisa sozinho na hora certa, sem mostrar os itens', () => {
    const arq = { v: 1, gerado: '', loja: { nome: 'L' }, categorias: [{ nome: 'c', itens: [{ i: '1' }] }] } as never;
    expect(cardapioNoPlano(arq, 'completo', T).loja).toEqual({ nome: 'L', ate: T });
    expect(cardapioNoPlano(arq, 'parado')).toEqual({ v: 1, gerado: '', loja: { nome: 'L', ate: 1 }, categorias: [] });
  });
  it('cupom e destaque são do Gestão para cima, e nada é apagado da loja', () => {
    const l = { ...defaultStore(), vitrine: { slogan: 's', cupons: [{}], casa: [{}] } } as never as ReturnType<typeof defaultStore>;
    expect(Object.keys(lojaNoPlano(l, 'entrada').vitrine!)).toEqual(['slogan']);
    expect(Object.keys(l.vitrine!)).toHaveLength(3);
    expect(lojaNoPlano(l, 'plus')).toBe(l);
  });
  it('preços: 39,90, 79,90 e 119,90, com 79,90 para os 10 primeiros no Completo', () => {
    expect(PLANOS.map((p) => PLANOS_NA_TELA[p.id])).toEqual([3990, 7990, 11990]);
    expect(['entrada', 'plus', 'completo'].map((p) => mensalidade(f({ planoId: p, fundador: true }), C))).toEqual([3990, 7990, 7990]);
    expect(planosParaLojas(C, [f({ fundador: true })])).toEqual({ entrada: 3990, plus: 7990, completo: 11990, primeiros: 7990, vagas: 9 });
    expect(planosParaLojas(C, Array.from({ length: 10 }, () => f({ fundador: true })))).toEqual({ entrada: 3990, plus: 7990, completo: 11990 });
  });
  it('catálogo salvo antes: os novos entram e os antigos só saem de venda', () => {
    const n = comPlanosNovos({ ...C, planos: [{ id: 'medio', nome: 'Médio', preco: 8900, descricao: '', itens: [], ativo: true }, { id: 'completo', nome: 'Completo', preco: 14900, descricao: '', itens: [], ativo: true }] });
    expect(n.planos.map((p) => [p.id, p.preco, p.ativo])).toEqual([['entrada', 3990, true], ['plus', 7990, true], ['completo', 11990, true], ['medio', 8900, false]]);
  });
  it('lê o que vem da nuvem e convida uma vez por dia', () => {
    expect(planosNaTela({ entrada: 1 })).toBe(PLANOS_NA_TELA);
    expect(planosNaTela({ entrada: 1, plus: 2, completo: 3, primeiros: 2, vagas: 0, zap: '(89) 99999-0000' })).toEqual({ entrada: 1, plus: 2, completo: 3, zap: '89999990000' });
    expect(conviteDoDia('2027-01-02', '2027-01-02')).toBeNull();
    expect(conviteDoDia('2027-01-03', '2027-01-02')!.id).not.toBe(conviteDoDia('2027-01-02', null)!.id);
  });
});
