/** Escolhas do cardápio em PDF, guardadas só neste aparelho e separadas por loja. */
import type { FundoLousa, ModeloId } from './desenho';

export type Modelo = ModeloId | 'classico';
export interface EscolhasPdf {
  modelo: Modelo;
  formato: 'celular' | 'whats' | 'a4';
  /** 2 = já abre com o cardápio inteiro em uma página */
  v?: number;
  fundo: FundoLousa;
  destaque: string;
  frase: string;
  umaFolha: boolean;
  fotos: boolean;
  sem: string[];
}
export const ESCOLHAS_PADRAO: EscolhasPdf = { modelo: 'lousa', formato: 'whats', v: 2, fundo: 'marca', destaque: '', frase: 'por ser gostoso demais', umaFolha: true, fotos: true, sem: [] };
const chave = (loja: string, q: string) => `orbitei.pdf.${q}.${loja || 'local'}`;
const ler = <T,>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const gravar = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* aparelho sem espaço: segue sem guardar */
  }
};
export function lerEscolhas(loja: string): EscolhasPdf {
  const g = ler<Partial<EscolhasPdf>>(chave(loja, 'opcoes')) ?? {};
  // antes o padrão era repartido em páginas de celular: quem estava nele passa para a página única
  if (g.v !== 2 && g.formato === 'celular') delete g.formato;
  return { ...ESCOLHAS_PADRAO, ...g, v: 2 };
}
export const guardarEscolhas = (loja: string, e: EscolhasPdf) => gravar(chave(loja, 'opcoes'), e);

/** O que estava escrito no último PDF baixado: serve para avisar quando um preço mudou depois. */
export interface UltimoPdf {
  marca: string;
  quando: string;
}
export const lerUltimoPdf = (loja: string) => ler<UltimoPdf>(chave(loja, 'ultimo'));
export const guardarUltimoPdf = (loja: string, marca: string) => gravar(chave(loja, 'ultimo'), { marca, quando: new Date().toISOString() });

// a foto da capa é grande demais para o localStorage: mora no IndexedDB
const banco = () =>
  new Promise<IDBDatabase | null>((ok) => {
    try {
      const r = indexedDB.open('orbitei-pdf', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('capa');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
export async function lerCapa(loja: string): Promise<string> {
  const b = await banco();
  if (!b) return '';
  return new Promise((ok) => {
    const r = b.transaction('capa').objectStore('capa').get(loja || 'local');
    r.onsuccess = () => ok(typeof r.result === 'string' ? r.result : '');
    r.onerror = () => ok('');
  });
}
export async function guardarCapa(loja: string, d: string): Promise<void> {
  const b = await banco();
  if (!b) return;
  await new Promise<void>((ok) => {
    const t = b.transaction('capa', 'readwrite');
    if (d) t.objectStore('capa').put(d, loja || 'local');
    else t.objectStore('capa').delete(loja || 'local');
    t.oncomplete = () => ok();
    t.onerror = () => ok();
  });
}
