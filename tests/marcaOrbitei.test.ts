import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARCA_PADRAO, avisosMarca, ehPadrao, marcaDe, varsEntrar } from '../src/core/marcaOrbitei';

describe('cores do Orbitei', () => {
  it('valida e volta ao padrão no que vier errado', () => {
    expect(marcaDe({ primaria: '#123456', destaque: 'vermelho' })).toEqual({ primaria: '#123456', destaque: MARCA_PADRAO.destaque, papel: MARCA_PADRAO.papel });
    expect(ehPadrao(marcaDe(null))).toBe(true);
  });
  it('texto sempre legível e avisa fundo escuro', () => {
    const v = varsEntrar({ primaria: '#F0F0F0', destaque: '#FFEE00', papel: '#FFFFFF' });
    expect(v['--em-texto']).toBe('#17231A');
    expect(avisosMarca({ ...MARCA_PADRAO, papel: '#333333' }).length).toBeGreaterThan(0);
  });
  it('regra: qualquer pessoa lê, só a equipe Orbitei grava', () => {
    const r = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
    const i = r.indexOf('match /orbitei/{doc} {');
    expect(r.slice(i, i + 120)).toContain('allow read: if true;');
    expect(r.slice(i, i + 120)).toContain('allow write: if ominis();');
  });
});
