import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultStore } from '../src/core/defaults';
import { TEMAS, temasDoRamo, visualDoTema } from '../src/core/temas';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';

const m = { exports: {} as unknown };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports as { temaRestaurante(c: object, t?: string): { escuro: boolean; chapado: boolean; v: Record<string, string> }; contraste(a: string, b: string): number };
const publicar = (visual: object) => {
  const loja = { ...defaultStore(), vitrine: { ...vitrineDe(null), visual } } as never;
  return montarCardapio({ produtos: [], categorias: [] } as never, loja, null).arquivo.loja;
};

describe('temas prontos do catálogo', () => {
  for (const t of TEMAS)
    it(`${t.nome}: tudo legível e uma cor forte só`, () => {
      const lj = publicar({ estilo: 'restaurante', ...visualDoTema(t) });
      expect(lj.cores.s).toBe(t.cor);
      const r = L.temaRestaurante(lj.cores, lj.tema);
      const v = r.v;
      expect(r.chapado).toBe(true);
      expect(r.escuro).toBe(t.tema === 'escuro');
      expect(v['--r-dest'].toUpperCase()).toBe(t.cor); // a cor do tema não é alterada
      for (const [a, b, min] of [['--r-texto', '--r-bg', 7], ['--r-texto2', '--r-bg', 4.5], ['--r-texto2', '--r-sup', 4.5], ['--r-dest-t', '--r-dest', 4.5], ['--r-acao-t', '--r-acao', 4.5], ['--r-selo-t', '--r-selo', 4.5], ['--r-acao-tx', '--r-sup', 4.5], ['--r-acao', '--r-bg', 3], ['--r-ok', '--r-sup', 4.5], ['--r-fechado', '--r-sup', 4.5]] as const) expect(L.contraste(v[a], v[b]), `${a} em ${b}`).toBeGreaterThanOrEqual(min);
    });
  it('loja sem tema pronto continua exatamente como estava', () => {
    const lj = publicar({ estilo: 'restaurante', tema: 'escuro', principal: '#C8231C', destaque: '#F3B229', papel: '#F6EEDD', escuro: '#1C1210' });
    expect(lj.cores).not.toHaveProperty('u');
    const r = L.temaRestaurante(lj.cores, lj.tema);
    expect(r.chapado).toBe(false);
    expect(r.v['--r-faixa']).toBe('#C8231C');
    expect(r.v['--r-acao'].toUpperCase()).toBe('#F3B229');
  });
  it('tema desconhecido é ignorado e a lista simples não usa tema', () => {
    expect(vitrineDe({ vitrine: { visual: { estilo: 'restaurante', esquema: 'xx' } } } as never).visual).toEqual({ estilo: 'restaurante' });
    expect(publicar({ esquema: 'brasa' }).cores).not.toHaveProperty('u');
  });
  it('cada ramo vê primeiro os seus', () => {
    expect(temasDoRamo('hamburgueria', true).do.map((t) => t.familia)).toEqual(Array(5).fill('comida'));
    expect(temasDoRamo('emporio', false).do.map((t) => t.familia)).toEqual(Array(3).fill('natural'));
  });
});

describe('arte do destaque', () => {
  it('publica a foto sem fundo à parte e a escolha da arte só com tema pronto', () => {
    const visual = { estilo: 'restaurante', ...visualDoTema(TEMAS[0]) };
    const p = { id: 'a', nome: 'X', categoria: 'L', unidade: 'un', venda: 1000, propQtd: null, propUnidade: null, observacoes: '', foto: 'data:image/jpeg;base64,AA', fotoG: 'foto-normal1', fotoD: 'foto-solta11' };
    const pub = (v: object) => montarCardapio({ produtos: [p], categorias: ['L'] } as never, { ...defaultStore(), vitrine: { ...vitrineDe(null), ...v } } as never, null).arquivo;
    const a = pub({ visual, artes: 'cartao' });
    expect(a.loja.ha).toBe('cartao');
    expect(a.categorias[0].itens[0]).toMatchObject({ fg: 'foto-normal1', fd: 'foto-solta11' });
    expect(pub({ visual }).loja).not.toHaveProperty('ha');
    expect(pub({ visual: { estilo: 'restaurante' }, artes: 'mescla' }).loja).not.toHaveProperty('ha');
    expect(vitrineDe({ vitrine: { artes: 'zz' } } as never)).not.toHaveProperty('artes');
  });
  it('topo escolhido vai para o catálogo; raios é o padrão e a vitrine não recebe', () => {
    expect(publicar({ estilo: 'restaurante', topo: 'papel' })).toMatchObject({ tp: 'papel' });
    expect(publicar({ estilo: 'restaurante', topo: 'raios' })).not.toHaveProperty('tp');
    expect(publicar({ estilo: 'vitrine', topo: 'papel' })).not.toHaveProperty('tp');
    // produto que não está no catálogo não leva foto
    expect(publicar({ estilo: 'restaurante', topo: 'lanche', topoProduto: 'nao-existe' })).not.toHaveProperty('tpf');
    expect(vitrineDe({ vitrine: { visual: { estilo: 'restaurante', topo: 'rabiscos', topoProduto: 'p1' } } } as never).visual).toEqual({ estilo: 'restaurante', topo: 'rabiscos', topoProduto: 'p1' });
    expect(vitrineDe({ vitrine: { visual: { estilo: 'restaurante', topo: 'zzz' } } } as never).visual).toEqual({ estilo: 'restaurante' });
  });
});
