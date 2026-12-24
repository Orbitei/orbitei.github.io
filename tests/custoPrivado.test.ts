/** Custo fora do que o caixa lê: lojas de antes passam para `privado` sem perder nada, e o caixa segue gravando. */
import { beforeEach, describe, expect, it } from 'vitest';
import { podeGravar } from '../src/core/permissoes';
import { aplicarOps, definirLoja, dividir, juntar, limparLegado, mesmoRetrato, nuvemVazia, planejarEscritas, receberParte, semLegadoLimpo, temLegado, type Estado, type Nuvem, type Raiz } from '../src/nuvem/modelo';
import { filtrarPorPapel } from '../src/nuvem/papelNuvem';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Product, Venda } from '../src/types';

const DIA = '2026-12-09';
const CFG = defaultSettings();
const LOJA = defaultStore();
const prod = (id: string, custo: number | null): Product => ({ id, nome: id, categoria: 'A', unidade: 'un', custo, custosAdicionais: 0, venda: 500, propQtd: null, propUnidade: null, observacoes: '', estoque: 10 }) as Product;
const venda = (id: string): Venda => ({ id, quando: `${DIA}T15:00:00.000Z`, itens: [{ produtoId: 'p1', nome: 'p1', qtd: 1, unidade: 'un', total: 500, custo: 120 }], desconto: 0, total: 500, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '' });

/** Como a nuvem de uma loja de antes chega: custo no produto, na venda e margem na raiz. */
function nuvemDeAntes(): Nuvem {
  const raiz: Raiz = { nome: 'L', categorias: ['A'], ordem: ['p1'], config: { ...(CFG as unknown as Raiz['config']), margem: { modo: 'margem', valor: 42 } } as Raiz['config'] };
  let n = nuvemVazia(true);
  n = receberParte(n, 'raiz', raiz);
  n = receberParte(n, 'loja', LOJA);
  n = receberParte(n, 'produtos', new Map([['p1', prod('p1', 120)]]));
  n = receberParte(n, 'dias', new Map([[DIA, { v1: venda('v1') }]]));
  n = receberParte(n, 'privCustos', null);
  n = receberParte(n, 'privConfig', null);
  n = receberParte(n, 'privVendas', new Map());
  return n;
}

describe('custo privado: loja de antes', () => {
  beforeEach(() => definirLoja('loja'));

  it('o que chega com custo vai para o legado; a tela continua vendo o custo', () => {
    const n = nuvemDeAntes();
    expect(n.produtos.get('p1')!.custo).toBeUndefined();
    expect(n.legado.custos.p1).toEqual({ c: 120 });
    expect((n.raiz!.config as unknown as Record<string, unknown>).margem).toBeUndefined();
    const e = juntar(n, { lista: { nome: '', categorias: [], produtos: [] }, loja: LOJA, config: CFG });
    expect(e.lista.produtos[0].custo).toBe(120);
    expect(e.config.margem.valor).toBe(42);
    expect(e.config.vendas![0].itens[0].custo).toBe(120);
  });

  it('dono: primeiro grava em privado sem apagar nada; depois de confirmado, limpa o antigo; e fica estável', () => {
    let base = nuvemDeAntes();
    const e = juntar(base, { lista: { nome: '', categorias: [], produtos: [] }, loja: LOJA, config: CFG });
    const ops = planejarEscritas(base, dividir(e, true));
    const caminhos = ops.map((o) => o.caminho.slice(2).join('/'));
    expect(caminhos.sort()).toEqual(['custoVendas/' + DIA, 'privado/config', 'privado/custos']);
    // nada de apagar custo no produto, na venda ou na raiz nesta primeira vez
    expect(limparLegado(base)).toEqual([]);
    base = aplicarOps(base, ops); // a nuvem confirmou
    const limpeza = limparLegado(base);
    expect(limpeza.map((o) => o.caminho.slice(2).join('/') || 'raiz').sort()).toEqual(['produtos/p1', 'raiz', 'vendasDia/' + DIA]);
    expect(limpeza.every((o) => podeGravar('dono', o, undefined))).toBe(true);
    base = semLegadoLimpo(aplicarOps(base, limpeza), limpeza);
    expect(temLegado(base.legado)).toBe(false);
    const e2 = juntar(base, e);
    expect(e2.lista.produtos[0].custo).toBe(120);
    expect(e2.config.margem.valor).toBe(42);
    expect(e2.config.vendas![0].itens[0].custo).toBe(120);
    expect(planejarEscritas(base, dividir(e2, true))).toEqual([]);
    expect(mesmoRetrato(dividir(e2, true), base)).toBe(true);
  });

  it('caixa numa loja de antes: pausar venda não apaga a margem da raiz; cancelar venda antiga mantém o custo', () => {
    const n0 = nuvemDeAntes();
    const base = { ...n0, privado: null };
    const e = juntar(base, { lista: { nome: '', categorias: [], produtos: [] }, loja: LOJA, config: CFG });
    const pausada = { id: 'pz', quando: `${DIA}T16:00:00.000Z`, cliente: 'Mesa 1', linhas: [{ produtoId: 'p1', qtd: 1, unidade: 'un' }] };
    const cancelada = { ...e.config.vendas![0], cancelada: `${DIA}T17:00:00.000Z` };
    const agora = dividir({ ...e, config: { ...e.config, vendasPausadas: [pausada], vendas: [cancelada] } }, false);
    const { ops, recusadas } = filtrarPorPapel('caixa', base, agora);
    expect(recusadas.map((o) => [o.caminho.join('/'), JSON.stringify(o.dados).slice(0, 300)])).toEqual([]);
    const raiz = ops.find((o) => o.caminho.length === 2)!;
    // só a venda pausada vai; a margem que mora na raiz nem é tocada
    expect(raiz.campos).toEqual([['config', 'vendasPausadas']]);
    expect((aplicarOps(base, ops).legado.config.margem as { valor: number }).valor).toBe(42);
    const dia = ops.find((o) => o.caminho[2] === 'vendasDia')!;
    const v = (dia.dados!.v as Record<string, Venda>).v1;
    expect(v.itens[0].custo).toBe(120);
    expect(ops.some((o) => o.caminho[2] === 'privado' || o.caminho[2] === 'custoVendas')).toBe(false);
  });

  it('caixa numa loja nova: não lê nem manda custo; a venda dele não leva custo', () => {
    const n = { ...nuvemVazia(false), raiz: { nome: 'L', categorias: [], ordem: ['p1'], config: {} as Raiz['config'] }, produtos: new Map([['p1', { ...prod('p1', null), custo: undefined } as unknown as Product]]) };
    const e = juntar(n, { lista: { nome: '', categorias: [], produtos: [] }, loja: LOJA, config: CFG }) as Estado;
    expect(e.lista.produtos[0].custo).toBeNull();
    // margem do caixa: o padrão, não a da loja
    expect(e.config.margem).toEqual(CFG.margem);
    const agora = dividir({ ...e, config: { ...e.config, vendas: [venda('v9')] } }, false);
    const dia = planejarEscritas(n, agora).find((o) => o.caminho[2] === 'vendasDia')!;
    expect(((dia.dados!.v as Record<string, Venda>).v9.itens[0] as unknown as Record<string, unknown>).custo).toBeUndefined();
  });
});

describe('trocar de loja não leva a ficha de uma para a outra', () => {
  beforeEach(() => definirLoja('loja'));
  it('loja aberta sem fichas não herda as fichas e custos da tela anterior', () => {
    let n = nuvemDeAntes();
    n = receberParte(n, 'privConfig', { config: { margem: { modo: 'margem', valor: 30 } } });
    const telaDaOutraLoja = { ...CFG, fichas: { insumos: [{ id: 'pao', nome: 'Pães' }] }, regime: 'mei', custosFixos: [{ nome: 'Aluguel', valor: 99 }] } as unknown as Estado['config'];
    const e = juntar(n, { lista: { nome: '', categorias: [], produtos: [] }, loja: LOJA, config: telaDaOutraLoja });
    expect(e.config.fichas).toBeUndefined();
    expect(e.config.regime).toBe(CFG.regime);
    expect(e.config.custosFixos).toEqual(CFG.custosFixos);
    expect(e.config.margem.valor).toBe(30);
  });
});
