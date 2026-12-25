import { describe, expect, it } from 'vitest';
import { edicaoDe, edicoesDe, ordenar } from '../src/export/modelos/edicao';
import { letraSobre, temaDe } from '../src/export/modelos/desenho';
import { contraste } from '../src/export/cardapioPdf';

const loja = { loja: { cores: { p: '#24392C' } } } as never;
describe('editor do cardápio em PDF', () => {
  it('só guarda o que entende', () => {
    expect(edicaoDe({ cor: '#ffb81c', textura: 'x', destaque: 'red', titulo: '  ', esconder: ['capa', 'preco'], ordem: ['A', 1] })).toEqual({ cor: '#FFB81C', esconder: ['capa'], ordem: ['A'] });
    expect(edicoesDe({ kraft: { cor: 'x' }, outro: { cor: '#000000' } })).toBeUndefined();
    expect(edicoesDe({ lousa: { esconder: ['adicionais'] } })).toEqual({ lousa: { esconder: ['adicionais'] } });
  });
  it('seção nova entra no fim da ordem escolhida', () => {
    expect(ordenar(['A', 'B', 'C', 'D'], (x) => x, ['C', 'A'])).toEqual(['C', 'A', 'B', 'D']);
    expect(ordenar(['A', 'B'], (x) => x)).toEqual(['A', 'B']);
  });
  it('a letra continua legível em qualquer fundo e destaque', () => {
    for (const modelo of ['lousa', 'kraft', 'pincelada', 'faroeste'] as const)
      for (let i = 0; i < 216; i++) {
        const c = `#${[i % 6, Math.floor(i / 6) % 6, Math.floor(i / 36)].map((v) => (v * 51).toString(16).padStart(2, '0')).join('')}`;
        const t = temaDe({ modelo, formato: 'whats', fundo: 'marca', fotos: true, link: '', edicao: { cor: c, destaque: c } }, loja);
        expect(contraste(t.tinta, t.fundo), `${modelo} ${c}`).toBeGreaterThan(4.5);
        expect(contraste(t.preco, t.fundo), `${modelo} ${c}`).toBeGreaterThan(3.1);
        expect(contraste(letraSobre(t.destaque, modelo), t.destaque), `${modelo} ${c}`).toBeGreaterThan(2.9);
      }
  });
  it('sem ajuste, as cores aprovadas não mudam', () => {
    expect(temaDe({ modelo: 'kraft', formato: 'a4', fundo: 'marca', fotos: true, link: '' }, loja)).toMatchObject({ fundo: [208, 166, 118], destaque: [158, 31, 24], preco: [148, 24, 18] });
    expect(letraSobre([158, 31, 24], 'kraft')).toEqual([247, 226, 192]);
  });
});
