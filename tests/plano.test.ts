import { describe, expect, it } from 'vitest';
import { CATALOGO_PADRAO as C, comPlanosNovos, mensalidade, planosParaLojas, type FichaCliente } from '../src/core/comercial';
import { cardapioNoPlano, COMPARAR, descontoAnual, conviteDoDia, diasDeTeste, pausaEm, PESSOAS, PLANOS, planosNaTela, porDia, PLANOS_NA_TELA, situacaoDoPlano, telaTrancada } from '../src/core/plano';
import { TELAS } from '../src/core/menu';
import { TERMOS_VERSAO } from '../src/core/lojas';
const T = Date.parse('2027-03-01T12:00:00Z');
const a = (o: object) => ({ plano: 'teste' as const, criado: new Date(T).toISOString(), termosVersao: TERMOS_VERSAO, ...o });
const dias = (n: number) => new Date(T - n * 864e5).toISOString();
const f = (o: Partial<FichaCliente>): FichaCliente => ({ loja: 'x', planoId: 'completo', extras: [], vencimento: 10, inicio: '2027-01-01', pagamentos: [], obs: '', ...o });

describe('plano da loja', () => {
  it('lojas de antes dos planos ficam livres, em qualquer situação', () => {
    for (const plano of ['teste', 'ativo', 'atrasado', 'pausado'] as const) expect(situacaoDoPlano({ plano, criado: '2026-12-10T10:00:00Z' }, T)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano(null)).toEqual({ fase: 'livre', pacote: 'completo' });
    expect(situacaoDoPlano({ plano: 'teste', criado: '' }, T).fase).toBe('livre');
  });
  it('15 dias com tudo, 2 para pagar, e a pausa só entra às 6h da manhã', () => {
    expect(situacaoDoPlano(a({}), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 15 });
    expect(situacaoDoPlano(a({ criado: dias(14.5) }), T)).toEqual({ fase: 'teste', pacote: 'completo', faltam: 1 });
    expect(situacaoDoPlano(a({ criado: dias(15) }), T)).toMatchObject({ fase: 'escolher', pacote: 'completo' });
    // criada às 20h (Brasília): o prazo vence de noite, mas a loja vende até a manhã seguinte
    const noite = { plano: 'teste' as const, criado: '2027-01-01T23:00:00.000Z', termosVersao: TERMOS_VERSAO };
    expect(new Date(pausaEm(noite)!).toISOString()).toBe('2027-01-19T09:00:00.000Z');
    expect(situacaoDoPlano(noite, Date.parse('2027-01-19T08:59:00Z'))).toEqual({ fase: 'escolher', pacote: 'completo', resta: 1 });
    expect(situacaoDoPlano(noite, Date.parse('2027-01-19T09:00:00Z'))).toEqual({ fase: 'parado', pacote: 'parado' });
    // quem aceitou os Termos de 30 dias continua com 30
    expect(situacaoDoPlano(a({ termosVersao: '2026-12-31' }), T)).toMatchObject({ faltam: 30 });
    expect([diasDeTeste({ termosVersao: '2026-12-31' }), diasDeTeste({ termosVersao: TERMOS_VERSAO })]).toEqual([30, 15]);
    expect(situacaoDoPlano(a({ pacote: 'entrada' }), T).pacote).toBe('completo');
    expect(situacaoDoPlano(a({ plano: 'ativo', pacote: 'plus' }), T)).toEqual({ fase: 'assinante', pacote: 'plus' });
    expect(situacaoDoPlano(a({ plano: 'pausado', pacote: 'plus' }), T).fase).toBe('parado');
    expect(pausaEm({ plano: 'teste', criado: '2026-12-10T10:00:00Z' })).toBeNull();
  });
  it('cada plano abre o que promete', () => {
    const abre = (p: 'entrada' | 'plus' | 'completo' | 'parado') => TELAS.map((t) => t.to).filter((r) => !telaTrancada(r, p));
    expect(abre('completo')).toHaveLength(TELAS.length);
    for (const r of ['/', '/produtos', '/adicionais', '/kits', '/pdf', '/pedidos', '/pagina', '/loja', '/equipe', '/planos']) expect(abre('entrada')).toContain(r);
    expect(abre('plus').filter((r) => !abre('entrada').includes(r)).sort()).toEqual(['/balanca', '/clientes', '/compras', '/contas', '/cozinha', '/etiquetas', '/orcamento', '/vendas'].filter((r) => TELAS.some((t) => t.to === r)));
    expect(telaTrancada('/relatorios?aba=declaracao', 'plus')?.desde).toBe('completo');
    expect(abre('parado').sort()).toEqual(['/', '/equipe', '/excel', '/pedidos', '/planos']);
  });
  it('Cardápio: tudo no link, sem limite de itens, com cupons, e 2 pessoas', () => {
    const arq = { v: 1, gerado: '', loja: { nome: 'L', cup: [1] }, dc: [1], categorias: [{ nome: 'c', itens: Array.from({ length: 200 }, (_, i) => ({ i: String(i), n: 'x' })) }] } as never;
    expect(cardapioNoPlano(arq, 'entrada')).toBe(arq);
    expect(PESSOAS.entrada).toBe(2);
    const textos = PLANOS.map((p) => p.itens.join('|'));
    expect(textos[0]).toMatch(/Itens sem limite.*com som.*Cupons/);
    expect(textos[1]).not.toMatch(/sem limite|Painel de pedidos|Cupons/);
  });
  it('cartões: cada plano mostra mais que o anterior, e a comparação traz tudo', () => {
    expect(PLANOS.map((p) => p.destaque.length)).toEqual([4, 5, 6]);
    expect(COMPARAR.filter((l) => l.em[0]).length).toBe(PLANOS[0].itens.length - 1);
    expect(COMPARAR.every((l) => l.em[2])).toBe(true);
    expect([porDia(4990), porDia(7990, 4990), porDia(11990, 7990), porDia(7990, 7990)]).toEqual([166, 100, 133, 0]);
  });
  it('loja pausada: o link avisa sozinho na hora certa, e o cardápio fica pronto para voltar', () => {
    const arq = { v: 1, gerado: '', loja: { nome: 'L' }, categorias: [{ nome: 'c', itens: [{ i: '1' }] }] } as never;
    expect(cardapioNoPlano(arq, 'completo', T).loja).toEqual({ nome: 'L', ate: T });
    expect(cardapioNoPlano(arq, 'parado')).toEqual({ ...(arq as object), loja: { nome: 'L', ate: 1 } });
    expect(cardapioNoPlano(arq, 'parado', Date.now() + 9e7).loja).toMatchObject({ ate: 1 });
  });
  it('preços: 49,90, 79,90 e 119,90 para todos; a oferta de lançamento só existe se abrir vagas', () => {
    expect(PLANOS.map((p) => PLANOS_NA_TELA[p.id])).toEqual([4990, 7990, 11990]);
    expect(['entrada', 'plus', 'completo'].map((p) => mensalidade(f({ planoId: p, fundador: true }), C))).toEqual([4990, 7990, 7990]);
    expect(planosParaLojas(C, [])).toEqual({ entrada: 4990, plus: 7990, completo: 11990, anual: 10 });
    expect([10, 11, 12, undefined].map(descontoAnual)).toEqual([16, 8, 0, 0]);
    const O = { ...C, fundador: { ...C.fundador, vagas: 10 } };
    expect(planosParaLojas(O, [f({ fundador: true })])).toEqual({ entrada: 4990, plus: 7990, completo: 11990, anual: 10, primeiros: 7990, vagas: 9 });
    expect(planosParaLojas(O, Array.from({ length: 10 }, () => f({ fundador: true })))).toEqual({ entrada: 4990, plus: 7990, completo: 11990, anual: 10 });
  });
  it('catálogo salvo antes: os novos entram e os antigos só saem de venda', () => {
    const n = comPlanosNovos({ ...C, planos: [{ id: 'medio', nome: 'Médio', preco: 8900, descricao: '', itens: [], ativo: true }, { id: 'completo', nome: 'Completo', preco: 14900, descricao: '', itens: [], ativo: true }] });
    expect(n.planos.map((p) => [p.id, p.preco, p.ativo])).toEqual([['entrada', 4990, true], ['plus', 7990, true], ['completo', 11990, true], ['medio', 8900, false]]);
  });
  it('lê o que vem da nuvem e convida uma vez por dia', () => {
    expect(planosNaTela({ entrada: 1 })).toBe(PLANOS_NA_TELA);
    expect(planosNaTela({ entrada: 1, plus: 2, completo: 3, primeiros: 2, vagas: 0, zap: '(89) 99999-0000' })).toEqual({ entrada: 1, plus: 2, completo: 3, zap: '89999990000' });
    expect(conviteDoDia('2027-01-02', '2027-01-02')).toBeNull();
    expect(conviteDoDia('2027-01-03', '2027-01-02')!.id).not.toBe(conviteDoDia('2027-01-02', null)!.id);
  });
});
