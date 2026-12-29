import { beforeEach, describe, expect, it, vi } from 'vitest';

// banco de mentira, com o limite de 1 MiB por documento que o de verdade tem
const banco = new Map<string, Record<string, unknown>>();
let falharEm = '';
vi.mock('firebase/auth', async (orig) => ({ ...(await orig<Record<string, unknown>>()), getAuth: () => ({ onAuthStateChanged: () => () => {} }) }));
vi.mock('firebase/firestore', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const nome = (...p: unknown[]) => p.filter((x) => typeof x === 'string').join('/');
  const snap = (k: string) => ({ exists: () => banco.has(k), data: () => banco.get(k) });
  return {
    ...real,
    initializeFirestore: () => ({}),
    doc: (...p: unknown[]) => nome(...p),
    collection: (...p: unknown[]) => nome(...p),
    orderBy: (c: string) => c,
    query: (c: string, campo: string) => ({ c, campo }),
    setDoc: async (k: string, v: Record<string, unknown>) => {
      if (falharEm && k.endsWith(falharEm)) throw new Error('caiu a internet');
      if (JSON.stringify(v).length > 1_048_576) throw new Error('documento grande demais');
      banco.set(k, structuredClone(v));
    },
    getDoc: async (k: string) => snap(k),
    deleteDoc: async (k: string) => void banco.delete(k),
    getDocs: async ({ c, campo }: { c: string; campo: string }) => ({
      docs: [...banco].filter(([k, v]) => k.startsWith(`${c}/`) && campo in v).sort(([, a], [, b]) => (String(a[campo]) < String(b[campo]) ? 1 : -1)).map(([k]) => snap(k)),
    }),
  };
});
import { apagarCopias, lerCopia, listarCopias, salvarCopia } from '../src/nuvem/servico';
import { compactar, descompactar } from '../src/core/compactar';
import { criarBackup, lerBackup } from '../src/core/backup';
import { defaultSettings, defaultStore } from '../src/core/defaults';

const info = (id: string, gz: string) => ({ id, quando: `${id}T12:00:00.000Z`, produtos: 1, tamanho: gz.length, gz });
beforeEach(() => {
  banco.clear();
  falharEm = '';
});

describe('cópia na nuvem', () => {
  it('loja com muita venda: a cópia grande é guardada, lida e restaurada igual', async () => {
    const vendas = Array.from({ length: 30_000 }, (_, i) => ({ id: `v${i}-${Math.random().toString(36).slice(2)}`, quando: new Date(1.79e12 + i * 6e4).toISOString(), itens: [{ produtoId: 'p1', nome: `Lanche ${Math.random()}`, qtd: 1, unidade: 'un', total: 2000 + i, custo: 800 }], desconto: 0, total: 2000 + i, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: `C ${Math.random()}` }));
    const s = { lista: { nome: 'Loja', categorias: [], produtos: [] }, loja: defaultStore(), config: defaultSettings() };
    const texto = criarBackup(s.lista, s.loja, { ...s.config, vendas } as typeof s.config);
    const gz = (await compactar(texto))!;
    expect(gz.length).toBeGreaterThan(900_000); // antes disto a cópia não era feita
    await salvarCopia(info('2026-12-29', gz));
    expect((await listarCopias()).map((c) => c.id)).toEqual(['2026-12-29']);
    const volta = await descompactar((await lerCopia('2026-12-29'))!);
    expect(volta === texto).toBe(true);
    const r = lerBackup(volta);
    expect(r.ok && r.config.vendas?.length).toBe(30_000);
    expect(r.ok && r.config.vendas?.reduce((t, v) => t + v.total, 0)).toBe(vendas.reduce((t, v) => t + v.total, 0));
    await apagarCopias(['2026-12-29']);
    expect([...banco.keys()].filter((k) => !k.endsWith('indice'))).toEqual([]);
  }, 60_000);
  it('as cópias antigas (sem índice) continuam na lista', async () => {
    await salvarCopia(info('2026-12-28', 'a'));
    const base = [...banco.keys()].find((k) => k.endsWith('2026-12-28'))!.replace('2026-12-28', '');
    banco.clear();
    banco.set(`${base}2026-12-20`, info('2026-12-20', 'velha'));
    await salvarCopia(info('2026-12-29', 'nova'));
    expect((await listarCopias()).map((c) => c.id)).toEqual(['2026-12-29', '2026-12-20']);
    expect(await lerCopia('2026-12-20')).toBe('velha');
  });
  it('internet caiu no meio: a cópia pela metade não aparece, e a de antes continua boa', async () => {
    await salvarCopia(info('2026-12-28', 'boa'));
    falharEm = '2026-12-29-p2';
    await expect(salvarCopia(info('2026-12-29', 'y'.repeat(2_000_000)))).rejects.toThrow();
    expect((await listarCopias()).map((c) => c.id)).toEqual(['2026-12-28']);
    expect(await lerCopia('2026-12-28')).toBe('boa');
  });
});
