import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vitrine } from '../src/types';
import { comRascunho, guardarRascunho, lerRascunho, mudarRascunho } from '../src/core/rascunhoVisual';
import { VITRINE_PADRAO } from '../src/core/vitrine';
import { TEMAS, visualDoTema } from '../src/core/temas';

const m = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
beforeEach(() => m.clear());
const vivo = { ...VITRINE_PADRAO, slogan: 'Oi', visual: { estilo: 'restaurante', ...visualDoTema(TEMAS[0]) }, artes: 'mescla' } as Vitrine;

describe('rascunho do visual', () => {
  it('mudar não toca no que está no ar; só o visual muda na prévia', () => {
    const r = mudarRascunho(vivo, null, { visual: { estilo: 'restaurante', ...visualDoTema(TEMAS[1]) } });
    expect(vivo.visual?.esquema).toBe(TEMAS[0].id);
    const p = comRascunho({ ...vivo, slogan: 'Mudou depois' }, r);
    expect([p.visual?.esquema, p.artes, p.slogan]).toEqual([TEMAS[1].id, 'mescla', 'Mudou depois']);
  });
  it('voltou ao que já está no ar: não há o que publicar', () => {
    const r = mudarRascunho(vivo, null, { artes: 'recorte' });
    expect(r).not.toBeNull();
    expect(mudarRascunho(vivo, r, { artes: 'mescla' })).toBeNull();
  });
  it('cada loja tem o seu, e descartar apaga', () => {
    guardarRascunho('a', { visual: null, artes: 'cartao' });
    expect(lerRascunho('a')?.artes).toBe('cartao');
    expect(lerRascunho('b')).toBeNull();
    guardarRascunho('a', null);
    expect(lerRascunho('a')).toBeNull();
    m.set('orbitei.visual-rascunho:a', '{x');
    expect(lerRascunho('a')).toBeNull();
  });
});
