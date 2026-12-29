import { describe, expect, it } from 'vitest';
import type { Product } from '../src/types';
import { restauranteVazio, produtosComFoto } from '../src/core/adicionais';
import { comFotosDoMonte, montarCardapio, VITRINE_PADRAO } from '../src/core/vitrine';
import { defaultStore } from '../src/core/defaults';

const FOTO = 'data:image/webp;base64,QkFUQVRB';
const p = (id: string, nome: string, x: Partial<Product> = {}): Product => ({ id, nome, categoria: 'Acompanhamentos', unidade: 'un', custo: null, custosAdicionais: 0, venda: 1199, propQtd: null, propUnidade: null, observacoes: '', estoque: null, ...x });
const ps = [p('bt', 'Batata Frita'), p('bg', 'Smash', { foto: 'data:image/webp;base64,U01BU0g=' })];
const rest = (ativo: boolean) => ({ ...restauranteVazio(), adicionais: [{ id: 'ba', nome: 'Bacon', preco: 400, max: 2, ativo: true, disponivel: true }], monteSeu: [{ nome: 'Monte sua batata', ativo, baseId: 'bt', adicionais: ['ba'], foto: FOTO }] });
const loja = { ...defaultStore(), nomeFantasia: 'L', vitrine: { ...VITRINE_PADRAO, visual: { estilo: 'restaurante' as const } } };
const batata = (a: ReturnType<typeof montarCardapio>['arquivo']) => a.categorias.flatMap((c) => c.itens).find((i) => i.i === 'bt')!;

describe('a foto da batata vale em todo lugar', () => {
  it('painel: produto sem foto usa a do Monte; quem tem foto fica com a sua', () => {
    const r = produtosComFoto(ps, rest(true));
    expect(r.map((x) => x.foto)).toEqual([FOTO, ps[1].foto]);
    expect(ps[0].foto).toBeUndefined();
    expect(produtosComFoto(ps, undefined)).toBe(ps);
  });
  it('PDF leva a foto; no catálogo ela vai uma vez só, dentro do Monte', () => {
    const a = montarCardapio({ nome: 'L', categorias: [], produtos: ps }, loja, null, new Date(), { restaurante: rest(true) }).arquivo;
    expect(batata(a).f).toBeUndefined();
    expect(JSON.stringify(a).split(FOTO).length - 1).toBe(1);
    expect(batata(comFotosDoMonte(a)).f).toBe(FOTO);
  });
  it('Monte desligado: a foto continua no produto', () => {
    const a = montarCardapio({ nome: 'L', categorias: [], produtos: ps }, loja, null, new Date(), { restaurante: rest(false) }).arquivo;
    expect(batata(a).f).toBe(FOTO);
  });
});
