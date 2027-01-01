import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const base = 'https://orbitei.github.io/?x=1#/clientes';
const com = async (loja: string) => {
  vi.resetModules();
  vi.doMock('../src/core/lojaAtual', () => ({ LOJA_ID: loja }));
  return (await import('../src/core/vitrine')).linkParaMandar(base, 'whatsapp');
};
describe('link que vai em mensagem leva a foto da loja', () => {
  it('loja com página própria manda o curto; as outras, o completo', async () => {
    expect(await com('jottav-burguer')).toBe('https://orbitei.github.io/jottav/cardapio');
    expect(await com('outra')).toBe('https://orbitei.github.io/cardapio/?loja=outra&o=whatsapp');
  });
  it('campanhas, kits, clientes e movimento usam esse link', () => {
    for (const p of ['pages/Campanhas', 'pages/Kits', 'pages/Clientes', 'components/MovimentoCardapio']) expect(readFileSync(`src/${p}.tsx`, 'utf8')).not.toContain('linkCardapio');
  });
});
