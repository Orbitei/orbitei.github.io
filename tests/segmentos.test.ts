import { describe, expect, it } from 'vitest';
import { FUNCOES, SEGMENTOS, ajustesDe, funcoesLigadas, rotaVisivel, segmentoDe } from '../src/core/segmentos';

describe('segmentos', () => {
  it('hamburgueria esconde balança e etiquetas; mantém ficha, combos e nota de compra (ingredientes)', () => {
    const l = funcoesLigadas('hamburgueria', undefined, false);
    expect(rotaVisivel('/balanca', l)).toBe(false);
    expect(rotaVisivel('/lotes', l)).toBe(true);
    expect(rotaVisivel('/ficha', l)).toBe(true);
    expect(rotaVisivel('/kits', l)).toBe(true);
    expect(rotaVisivel('/vendas', l)).toBe(true);
    expect(segmentoDe('hamburgueria')?.kits).toBe('Combos e ofertas');
  });
  it('sem segmento ou com "mostrar tudo", tudo aparece', () => {
    expect(funcoesLigadas(undefined, undefined, false).size).toBe(FUNCOES.length);
    expect(funcoesLigadas('agua-gas', undefined, true).size).toBe(FUNCOES.length);
  });
  it('a equipe Orbitei liga e desliga por cima de tudo', () => {
    const l = funcoesLigadas('hamburgueria', { balanca: true, kits: false }, false);
    expect(l.has('balanca')).toBe(true);
    expect(l.has('kits')).toBe(false);
    expect(funcoesLigadas('hamburgueria', { kits: false }, true).has('kits')).toBe(false);
    expect(ajustesDe({ balanca: true, x: true, lotes: 'sim' })).toEqual({ balanca: true });
  });
  it('todos os segmentos têm nome e catálogo', () => {
    expect(SEGMENTOS.length).toBeGreaterThanOrEqual(17);
    for (const s of SEGMENTOS) expect(s.nome && s.catalogo && s.kits).toBeTruthy();
  });
});
