import { describe, expect, it } from 'vitest';
import { primeirosPassos } from '../src/core/primeirosPassos';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Product } from '../src/types';

const p = (id: string, extra: Partial<Product> = {}) => ({ id, nome: id, venda: 1000, unidade: 'un', ...extra }) as Product;

describe('primeiros passos', () => {
  it('loja nova: nada feito', () => {
    const r = primeirosPassos(defaultStore(), [], defaultSettings(), false);
    expect(r.filter((x) => x.feito).map((x) => x.id)).toEqual([]);
    expect(r).toHaveLength(7);
  });
  it('conta produtos com preço e com foto', () => {
    const prods = [p('a', { foto: 'x' }), p('b', { foto: 'x' }), p('c', { foto: 'x' }), p('d'), p('e'), p('f', { venda: 0 })];
    const r = primeirosPassos({ ...defaultStore(), logo: 'data:x' }, prods, defaultSettings(), true);
    const feito = Object.fromEntries(r.map((x) => [x.id, x.feito]));
    expect(feito).toMatchObject({ logo: true, produtos: true, fotos: true, compartilhar: true, pix: false });
  });
});
