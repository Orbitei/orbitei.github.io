import { describe, it, expect } from 'vitest';
import { conviteDe, vitrineDe } from '../src/core/vitrine';

describe('convite para criar conta', () => {
  it('não guarda nada quando está no padrão', () => {
    expect(conviteDe({ titulo: ' ', texto: '' })).toBeUndefined();
    expect(conviteDe(null)).toBeUndefined();
    expect(vitrineDe({ vitrine: {} as never }).convite).toBeUndefined();
  });
  it('guarda texto próprio e o desligado, com limite de tamanho', () => {
    expect(conviteDe({ titulo: 'Oi', texto: 'x'.repeat(500) })).toEqual({ titulo: 'Oi', texto: 'x'.repeat(240) });
    expect(conviteDe({ desligado: true })).toEqual({ titulo: '', texto: '', desligado: true });
    expect(conviteDe({ titulo: 5, texto: 'Olá' })).toEqual({ titulo: '', texto: 'Olá' });
  });
});
