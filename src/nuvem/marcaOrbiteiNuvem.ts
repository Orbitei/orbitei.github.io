/**
 * Lê as cores do Orbitei sem carregar o Firebase inteiro (a tela de entrar precisa delas antes do login):
 * uma leitura pública pelo endereço REST do Firestore, guardada no aparelho para a próxima vez.
 */
import { useEffect, useState } from 'react';
import { MARCA_PADRAO, marcaDe, type MarcaOrbitei } from '../core/marcaOrbitei';

const CHAVE = 'orbitei-marca';
const guardada = (): MarcaOrbitei => {
  try {
    return marcaDe(JSON.parse(localStorage.getItem(CHAVE) ?? 'null'));
  } catch {
    return MARCA_PADRAO;
  }
};

export async function lerMarcaOrbitei(): Promise<MarcaOrbitei> {
  if (import.meta.env.VITE_NUVEM_FALSA) return marcaDe(JSON.parse(localStorage.getItem('falso.marca') ?? 'null'));
  const p = import.meta.env.VITE_FB_PROJECT_ID, k = import.meta.env.VITE_FB_API_KEY;
  if (!p || !k) return MARCA_PADRAO;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${p}/databases/(default)/documents/orbitei/marca?key=${k}`);
  if (!r.ok) return MARCA_PADRAO;
  const f = ((await r.json()) as { fields?: Record<string, { stringValue?: string }> }).fields ?? {};
  return marcaDe(Object.fromEntries(Object.entries(f).map(([a, b]) => [a, b.stringValue])));
}

/** Cores do Orbitei: começa com a guardada no aparelho e atualiza da nuvem. */
export function useMarcaOrbitei(): [MarcaOrbitei, (m: MarcaOrbitei) => void] {
  const [m, setM] = useState<MarcaOrbitei>(guardada);
  useEffect(() => {
    let vivo = true;
    lerMarcaOrbitei()
      .then((x) => {
        if (!vivo) return;
        setM(x);
        try {
          localStorage.setItem(CHAVE, JSON.stringify(x));
        } catch {
          /* sem armazenamento */
        }
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  const trocar = (x: MarcaOrbitei) => {
    setM(x);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(x));
    } catch {
      /* sem armazenamento */
    }
  };
  return [m, trocar];
}
