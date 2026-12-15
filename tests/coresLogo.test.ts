import { describe, expect, it } from 'vitest';
import { coresDaLogo, firme, fundoSuave } from '../src/core/coresLogo';

describe('cores da logo', () => {
  it('logo vermelha e amarela (hamburgueria)', () => {
    const c = coresDaLogo(['#D62828', '#F7B32B', '#3A3A3A'])!;
    expect(c.primaria).toMatch(/^#[A-F0-9]{6}$/);
    expect(c.destaque).toBe('#F7B32B');
    expect(c.fundo > '#F0').toBe(true); // fundo claro
  });
  it('logo de uma cor só: destaque sai da própria cor', () => {
    const c = coresDaLogo(['#5B2A86'])!;
    expect(c.primaria).toBe('#5B2A86');
    expect(c.destaque).not.toBe(c.primaria);
  });
  it('ajustes leves', () => {
    expect(firme('#24392C')).toBe('#24392C'); // já firme: não mexe
    expect(firme('#FFD60A')).not.toBe('#FFD60A'); // amarelo claro escurece para ler texto branco
    expect(fundoSuave('#F7F6F2')).toBe('#F7F6F2');
    expect(fundoSuave('#1F3326')).not.toBe('#1F3326');
    expect(coresDaLogo([])).toBeNull();
  });
});
