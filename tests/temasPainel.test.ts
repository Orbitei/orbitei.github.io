import { describe, expect, it } from 'vitest';
import { contraste, temaDoPainel } from '../src/core/marcaLoja';
import { TEMAS_PAINEL, temaDoPainelPronto } from '../src/core/temasPainel';
import { LOGO_COLORS, defaultStore } from '../src/core/defaults';
import { montarCardapio } from '../src/core/vitrine';

describe('temas prontos do painel', () => {
  it('todo texto lê bem (AA) em todos', () => {
    for (const t of TEMAS_PAINEL) {
      const v = temaDoPainel(t.cores);
      for (const [a, b] of [['--primary', '--on-primary'], ['--primary-dark', '--on-dark'], ['--accent', '--on-accent'], ['--base', '--primary']]) expect(contraste(v[a], v[b]), `${t.id} ${a}`).toBeGreaterThanOrEqual(4.5);
      expect(v['--primary-dark']).toBe(t.cores.primaria);
    }
  });
  it('reconhece o tema pelas cores; mexeu numa, deixa de ser', () => {
    expect(temaDoPainelPronto({ ...TEMAS_PAINEL[0].cores, primaria: '#132a13' })?.id).toBe('escuro-manga');
    expect(temaDoPainelPronto({ ...TEMAS_PAINEL[0].cores, destaque: '#000000' })).toBeNull();
    expect(temaDoPainelPronto(LOGO_COLORS)).toBeNull();
  });
  it('catálogo com tema próprio não muda de cor com o painel', () => {
    const loja = { ...defaultStore(), vitrine: { visual: { estilo: 'restaurante', esquema: 'mostarda', principal: '#121212', destaque: '#FFB81C', papel: '#FFFFFF', fundo: '#F6EEDD' } } } as never as ReturnType<typeof defaultStore>;
    const l = { nome: 'L', categorias: [], produtos: [] };
    const cores = (c: typeof loja.cores) => montarCardapio(l, { ...loja, cores: c }, null).arquivo.loja.cores;
    expect(cores(TEMAS_PAINEL[0].cores)).toEqual(cores(loja.cores));
  });
});
