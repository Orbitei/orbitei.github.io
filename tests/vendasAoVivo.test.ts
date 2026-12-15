import { describe, expect, it, vi } from 'vitest';
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({}), GoogleAuthProvider: class {}, onAuthStateChanged: () => () => {} }));
vi.mock('firebase/firestore', () => ({ initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}) }));

describe('vendas ao vivo', () => {
  it('só os últimos 45 dias ficam ao vivo', async () => {
    const { corteVendasAoVivo } = await import('../src/nuvem/servico');
    expect(corteVendasAoVivo('2025-12-15', new Date('2026-12-15T12:00:00'))).toBe('2026-10-31');
    expect(corteVendasAoVivo('2026-11-20', new Date('2026-12-15T12:00:00'))).toBe('2026-11-20');
  });
});
