import { describe, expect, it } from 'vitest';
import { achadorDeBrinde, casaDe, casaParaCardapio, novoDestaque, situacoes, textosDoBrinde } from '../src/core/destaquesCasa';
import { mensagemDestaque, mensagemPronta, validadeDe } from '../src/core/divulga';
import { lerPedidoWhatsapp } from '../src/core/vendas';
import { vendaDoPedido } from '../src/core/pedidoVenda';
import { defaultSettings } from '../src/core/defaults';

const prod = (id: string, nome: string, venda: number, o = {}) => ({ id, nome, categoria: 'L', unidade: 'un', custo: 500, custosAdicionais: 0, venda, propQtd: null, propUnidade: null, observacoes: '', ...o });
const br = prod('br', 'Duplo Brutão', 3799);
const bt = prod('bt', 'Batata Frita', 1199);
const bacon = { id: 'bc', nome: 'Bacon', preco: 400, max: 2, ativo: true, disponivel: true };
const d = (o = {}) => ({ ...novoDestaque('brinde', br), brinde: 'p:bt', ...o });
const cat = new Set(['br']);

describe('brinde do dia', () => {
  it('publica o lanche com o item grátis; em falta, sai do ar', () => {
    const achar = achadorDeBrinde([br, bt], [bacon]);
    expect(casaParaCardapio([d()], cat, '2026-12-27', achar)).toMatchObject([{ t: 'b', i: 'br', br: { n: 'Batata Frita', i: 'bt' } }]);
    expect(casaParaCardapio([d({ brinde: 'a:bc' })], cat, '2026-12-27', achar)).toMatchObject([{ br: { n: 'Bacon' } }]);
    expect(situacoes([d({ brinde: undefined }), d({ brinde: 'p:xx' })], cat, '2026-12-27', achar)).toEqual(['sem-brinde', 'sem-brinde']);
    expect(casaParaCardapio([d()], cat, '2026-12-27', achadorDeBrinde([br, { ...bt, esgotado: true }], []))).toEqual([]);
    expect(casaParaCardapio([d({ ate: '2026-12-26' })], cat, '2026-12-27', achar)).toEqual([]);
  });
  it('guarda e lê o brinde', () => {
    expect(casaDe([d(), d({ brinde: 'x' })]).map((x) => x.brinde)).toEqual(['p:bt', undefined]);
  });
  it('sugere os textos', () => {
    expect(textosDoBrinde('Duplo Brutão', 'Batata Frita')).toEqual({ linha1: 'Duplo Brutão', linha2: '+ Batata Frita' });
    expect(textosDoBrinde('Burguer do Xerife', 'Bacon')).toEqual({ linha1: 'Xerife', linha2: '+ Bacon' });
  });
  it('lê o brinde colado do WhatsApp a R$ 0,00, nunca com o preço cheio', () => {
    const t = '1. *Duplo Brutão* · 2 unidades · R$ 75,98\n2. *Batata Frita (grátis)* · 2 unidades · R$ 0,00';
    expect(lerPedidoWhatsapp(t, [br, bt] as never).itens).toMatchObject([{ produtoId: 'br', qtd: 2 }, { produtoId: 'bt', qtd: 2, total: 0 }]);
    const a = lerPedidoWhatsapp('1. *Duplo Brutão* · 1 unidade · R$ 37,99\n2. *Bacon (grátis no Duplo Brutão)* · 1 unidade · R$ 0,00', [br, bt] as never);
    expect(a.itens).toMatchObject([{ produtoId: 'br', total: 3799, extra: 'Bacon grátis' }]);
    expect(a.naoAchados).toEqual([]);
  });
  it('vira venda com o valor do pedido e o custo das fritas', () => {
    const p = { id: 'x', criado: '', nome: 'A', telefone: '', endereco: '', obs: '', total: 3799, origem: '', situacao: 'novo', itens: [{ i: 'br', n: 'Duplo Brutão', g: 1, t: 3799, u: 'un' }, { i: 'bt', n: 'Batata Frita (grátis)', g: 1, t: 0, u: 'unidade' }] };
    const v = vendaDoPedido(p as never, [br, bt] as never, defaultSettings(), { id: 'v', forma: 'pix', entrega: 0, clienteId: null, por: '' });
    expect(v.total).toBe(3799);
    expect(v.itens[1]).toMatchObject({ produtoId: 'bt', qtd: 1, total: 0, custo: 500 });
  });
});

describe('mandar o destaque', () => {
  it('escreve a mensagem com nome, preço, brinde e validade', () => {
    const m = mensagemDestaque({ tipo: 'brinde', chamada: 'Hoje vamos de', linha1: 'Brutãooo', linha2: '+ Fritas', texto: '' }, { produto: 'Duplo Brutão', preco: 3799, brinde: 'Batata Frita', validade: validadeDe('2026-12-27', '2026-12-27') });
    expect(m.replace(/\u00a0/g, ' ')).toBe('*Hoje vamos de Brutãooo + Fritas*\nPeça o *Duplo Brutão* por *R$ 37,99* e leve *Batata Frita grátis*.\n_O brinde é só este item, sem troca._\n_Só hoje, 27/12._\n\nPeça aqui:\n{link}');
    expect(validadeDe('2026-12-26', '2026-12-27')).toBe('');
    expect(validadeDe('2026-12-30', '2026-12-27')).toBe('Até 30/12');
  });
  it('não repete o link que a loja escreveu à mão', () => {
    expect(mensagemPronta('Peça: https://x.com/a', 'L', 'https://x.com/a', '')).toBe('Peça: https://x.com/a');
    expect(mensagemPronta('Oi', 'L', 'https://x.com/a', '')).toBe('Oi\nhttps://x.com/a');
  });
});
