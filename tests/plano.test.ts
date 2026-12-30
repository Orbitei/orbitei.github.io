import { describe, expect, it } from 'vitest';
import { CATALOGO_PADRAO as C, comPlanosNovos, mensalidade, planosParaLojas, type FichaCliente } from '../src/core/comercial';
import { cardapioNoPlano, conviteDoDia, lojaNoPlano, PLANOS, planosNaTela, PLANOS_NA_TELA, situacaoDoPlano, telaTrancada } from '../src/core/plano';
import { TELAS } from '../src/core/menu';
import { defaultStore } from '../src/core/defaults';
const T = Date.parse('2027-03-01T12:00:00Z');
const a = (o: object) => ({ plano: 'teste' as const, criado: new Date(T).toISOString(), ...o });
const dias = (n: number) => new Date(T - n * 864e5).toISOString();
const f = (o: Partial<FichaCliente>): FichaCliente => ({ loja: 'x', planoId: 'completo', extras: [], vencimento: 10, inicio: '2027-01-01', pagamentos: [], obs: '', ...o });

describe('plano da loja', () => {
  it('lojas de antes dos planos ficam livres, em teste, ativas ou atrasadas', () => {
    for (const plano of ['teste', 'ativo', 'atrasado', 'pausado'] as const) expect(situacaoDoPlano({ plano, criado: '2026-12-10T10:00:00Z' }, T)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano(null)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano({ plano: 'teste', criado: '' }, T).fase).toBe('livre');
  });
  it('14 dias com tudo, depois 5 de aviso, e só então o Grátis', () => {
    expect(situacaoDoPlano(a({}), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 14 });
    expect(situacaoDoPlano(a({ criado: dias(13.5) }), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 1 });
    expect(situacaoDoPlano(a({ criado: dias(14) }), T)).toEqual({ fase: 'escolher', pacote: 'completo', resta: 5 });
    expect(situacaoDoPlano(a({ criado: dias(40) }), T)).toEqual({ fase: 'gratis', pacote: 'gratis' });
    expect(situacaoDoPlano(a({ criado: dias(18.9) }), T)).toEqual({ fase: 'escolher', pacote: 'completo', resta: 1 });
    expect(situacaoDoPlano(a({ plano: 'ativo', pacote: 'gratis' }), T).fase).toBe('gratis');
    expect(situacaoDoPlano(a({ pacote: 'entrada' }), T).pacote).toBe('completo');
    expect(situacaoDoPlano(a({ plano: 'ativo', pacote: 'plus' }), T)).toEqual({ fase: 'assinante', pacote: 'plus' });
  });
  it('cada plano abre o que promete', () => {
    const abre = (p: 'entrada' | 'plus' | 'completo') => TELAS.map((t) => t.to).filter((r) => !telaTrancada(r, p));
    expect(abre('completo')).toHaveLength(TELAS.length);
    for (const r of ['/', '/vendas', '/pedidos', '/produtos', '/adicionais', '/clientes', '/contas', '/pagina', '/loja', '/equipe', '/planos']) expect(abre('entrada')).toContain(r);
    expect(abre('plus').filter((r) => !abre('entrada').includes(r)).sort()).toEqual(['/compras', '/orcamento', '/pdf']);
    expect(telaTrancada('/relatorios?aba=declaracao', 'plus')?.desde).toBe('completo');
    expect(telaTrancada('/pdf', 'entrada')?.desde).toBe('plus');
  });
  it('Grátis: só o cardápio, 15 itens, sem adicional, com o link no rodapé', () => {
    const abre = TELAS.map((t) => t.to).filter((r) => !telaTrancada(r, 'gratis'));
    for (const r of ['/', '/produtos', '/categorias', '/pagina', '/loja', '/planos', '/importar']) expect(abre).toContain(r);
    for (const r of ['/pedidos', '/vendas', '/adicionais', '/kits', '/clientes', '/contas', '/pdf', '/relatorios']) expect(abre).not.toContain(r);
    const cat = (n: number) => ({ nome: 'c', itens: Array.from({ length: n }, (_, i) => ({ i: String(i), n: 'x' })) });
    const arq = { v: 1, gerado: '', loja: { nome: 'L', cv: {}, whatsapp: '9' }, categorias: [cat(10), cat(10), cat(3)], ad: [], gr: [], dc: [] } as never;
    const g = cardapioNoPlano(arq, 'gratis');
    expect(g.categorias.map((c) => c.itens.length)).toEqual([10, 5]);
    expect(Object.keys(g).sort()).toEqual(['categorias', 'gerado', 'loja', 'v']);
    expect(g.loja).toEqual({ nome: 'L', whatsapp: '9', gt: 1 });
    expect(cardapioNoPlano(arq, 'entrada')).toBe(arq);
  });
  it('fora do Completo o cardápio sai sem cupom e destaque, e nada é apagado da loja', () => {
    const l = { ...defaultStore(), vitrine: { slogan: 's', cupons: [{}], casa: [{}] } } as never as ReturnType<typeof defaultStore>;
    expect(Object.keys(lojaNoPlano(l, 'plus').vitrine!)).toEqual(['slogan']);
    expect(Object.keys(l.vitrine!)).toHaveLength(3);
    expect(lojaNoPlano(l, 'completo')).toBe(l);
  });
  it('preços: 59,90, 89,90 e 99,90, com 69,90 para os primeiros só no Completo', () => {
    expect(PLANOS.map((p) => PLANOS_NA_TELA[p.id])).toEqual([5990, 8990, 9990]);
    expect(['entrada', 'plus', 'completo'].map((p) => mensalidade(f({ planoId: p, fundador: true }), C))).toEqual([5990, 8990, 6990]);
    expect(planosParaLojas(C, [f({ fundador: true })])).toEqual({ entrada: 5990, plus: 8990, completo: 9990, primeiros: 6990, vagas: 9 });
    expect(planosParaLojas(C, Array.from({ length: 10 }, () => f({ fundador: true })))).toEqual({ entrada: 5990, plus: 8990, completo: 9990 });
  });
  it('catálogo salvo antes: os novos entram e os antigos só saem de venda', () => {
    const n = comPlanosNovos({ ...C, planos: [{ id: 'medio', nome: 'Médio', preco: 8900, descricao: '', itens: [], ativo: true }, { id: 'completo', nome: 'Completo', preco: 14900, descricao: '', itens: [], ativo: true }] });
    expect(n.planos.map((p) => [p.id, p.preco, p.ativo])).toEqual([['entrada', 5990, true], ['plus', 8990, true], ['completo', 9990, true], ['medio', 8900, false]]);
  });
  it('lê o que vem da nuvem e convida uma vez por dia', () => {
    expect(planosNaTela({ entrada: 1 })).toBe(PLANOS_NA_TELA);
    expect(planosNaTela({ entrada: 1, plus: 2, completo: 3, primeiros: 2, vagas: 0, zap: '(89) 99999-0000' })).toEqual({ entrada: 1, plus: 2, completo: 3, zap: '89999990000' });
    expect(conviteDoDia('2027-01-02', '2027-01-02')).toBeNull();
    expect(conviteDoDia('2027-01-03', '2027-01-02')!.id).not.toBe(conviteDoDia('2027-01-02', null)!.id);
  });
});
