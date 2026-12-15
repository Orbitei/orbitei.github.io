import { describe, expect, it } from 'vitest';
import { lembretesDe, lembretesIniciais, mover, vizinho, type Lembrete } from '../src/core/lembretes';

const l = (id: string, nivel: Lembrete['nivel']): Lembrete => ({ id, texto: id, nivel, criado: '' });

describe('lembretes', () => {
  const base = [l('a', 'prioridade'), l('b', 'prioridade'), l('c', 'moderado'), l('d', 'relevante')];
  it('move para outra camada, no fim ou antes de um', () => {
    expect(mover(base, 'd', 'prioridade').map((x) => x.id + x.nivel[0])).toEqual(['ap', 'bp', 'dp', 'cm']);
    expect(mover(base, 'c', 'prioridade', 'a').map((x) => x.id)).toEqual(['c', 'a', 'b', 'd']);
    expect(mover(base, 'a', 'prioridade', 'a')).toBe(base);
  });
  it('setas e leitura', () => {
    expect(vizinho('prioridade', -1)).toBeNull();
    expect(vizinho('moderado', 1)).toBe('relevante');
    expect(lembretesDe({ itens: [{ texto: ' x ', nivel: 'xx' }, { texto: '' }, null] })).toMatchObject([{ texto: 'x', nivel: 'relevante' }]);
    expect(lembretesIniciais().length).toBeGreaterThan(5);
  });
});
