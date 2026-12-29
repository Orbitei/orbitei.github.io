import { describe, expect, it } from 'vitest';
import { copiasParaApagar, emPartes, PEDACO } from '../src/core/copias';

const dia = (n: number) => new Date(Date.UTC(2026, 11, 29) - n * 86400000).toISOString();

describe('cópias automáticas', () => {
  it('cópia grande vai em pedaços e volta igual', () => {
    const t = 'abc123'.repeat(400_000);
    const p = emPartes(t);
    expect(p.length).toBe(Math.ceil(t.length / PEDACO));
    expect(p.every((x) => x.length <= PEDACO)).toBe(true);
    expect(p.join('')).toBe(t);
    expect(emPartes('')).toEqual(['']);
  });
  it('ficam os últimos 7 dias e uma por semana antes disso', () => {
    // simula 120 dias de uso, uma cópia por dia, apagando a cada dia
    let lista: { id: string; quando: string }[] = [];
    for (let d = 120; d >= 0; d--) {
      lista.push({ id: dia(d).slice(0, 10), quando: dia(d) });
      const fora = copiasParaApagar(lista);
      lista = lista.filter((c) => !fora.includes(c.id));
    }
    const idades = lista.map((c) => Math.round((Date.parse(dia(0)) - Date.parse(c.quando)) / 86400000)).sort((a, b) => a - b);
    expect(idades.slice(0, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(lista.length).toBeLessThanOrEqual(15);
    expect(idades[idades.length - 1]).toBeGreaterThan(45);
  });
  it('poucas cópias: nada é apagado', () => {
    expect(copiasParaApagar([{ id: 'a', quando: dia(1) }, { id: 'b', quando: dia(40) }])).toEqual([]);
  });
});
