import { describe, it, expect } from 'vitest';
import { ehNomeFotoG } from '../src/ui/foto';

describe('foto grande', () => {
  it('só aceita nomes gerados pelo sistema', () => {
    expect(ehNomeFotoG('foto-mxq0ijks1a2b3c')).toBe(true);
    expect(ehNomeFotoG('cardapio')).toBe(false);
    expect(ehNomeFotoG('foto-../x')).toBe(false);
    expect(ehNomeFotoG(undefined)).toBe(false);
  });
});
