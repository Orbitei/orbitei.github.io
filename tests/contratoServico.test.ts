import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Contrato do serviço de nuvem: tudo que o sistema usa de src/nuvem/servico.ts (Firebase)
 * existe também em servicoFalso.ts (testes). Um banco novo (migração) precisa exportar a mesma lista.
 */
const exportsDe = (f: string) =>
  new Set(
    [...readFileSync(new URL(`../src/nuvem/${f}`, import.meta.url), 'utf8').matchAll(/^export (?:async )?(?:function|const|let) (\w+)/gm)].map((m) => m[1]),
  );

describe('contrato do serviço de nuvem', () => {
  it('o serviço de teste tem tudo que o Firebase tem', () => {
    const real = exportsDe('servico.ts');
    const falso = exportsDe('servicoFalso.ts');
    const faltam = [...real].filter((n) => !falso.has(n));
    expect(faltam).toEqual([]);
    expect(real.size).toBeGreaterThan(30);
  });
});
