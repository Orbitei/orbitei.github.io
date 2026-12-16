import { describe, it, expect } from 'vitest';
import { ehVersaoVelha } from '../src/ui/lazyNovo';

describe('versão velha do site', () => {
  it('reconhece o erro de pedaço de tela que sumiu', () => {
    expect(ehVersaoVelha(new TypeError('Failed to fetch dynamically imported module: https://orbitei.github.io/assets/Relatorios-x.js'))).toBe(true);
    expect(ehVersaoVelha(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(ehVersaoVelha(new Error('x is undefined'))).toBe(false);
  });
});
