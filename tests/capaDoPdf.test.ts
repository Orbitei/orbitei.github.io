import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { produtoDestaque } from '../src/export/modelos/preparo';
import { lerEscolhas } from '../src/export/modelos/guarda';

const m = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), clear: () => m.clear() });
afterAll(() => vi.unstubAllGlobals());

const a = (itens: unknown[]) => ({ categorias: [{ nome: 'A', itens }] }) as never;
describe('capa e formato do cardápio em PDF', () => {
  beforeEach(() => localStorage.clear());
  it('a capa é a melhor foto, não a do mais vendido borrado', () => {
    const combo = { i: 'c', n: 'Combo', f: 'x', mv: 1 };
    const nitido = { i: 'n', n: 'Nítido', f: 'x', fg: 'foto-aaaaaa' };
    const solto = { i: 's', n: 'Solto', f: 'x', fg: 'foto-bbbbbb', fd: 'foto-cccccc' };
    expect(produtoDestaque(a([combo, nitido, solto]))!.i).toBe('s');
    expect(produtoDestaque(a([combo, nitido]))!.i).toBe('n');
    expect(produtoDestaque(a([combo, nitido, solto]), 'c')!.i).toBe('c');
    expect(produtoDestaque(a([{ ...solto, eg: 1 }, combo]))!.i).toBe('c');
  });
  it('quem estava no formato repartido abre na página única; escolha nova é respeitada', () => {
    localStorage.setItem('orbitei.pdf.opcoes.l', JSON.stringify({ modelo: 'kraft', formato: 'celular' }));
    expect(lerEscolhas('l')).toMatchObject({ modelo: 'kraft', formato: 'whats' });
    localStorage.setItem('orbitei.pdf.opcoes.l', JSON.stringify({ modelo: 'kraft', formato: 'celular', v: 2 }));
    expect(lerEscolhas('l').formato).toBe('celular');
  });
});
