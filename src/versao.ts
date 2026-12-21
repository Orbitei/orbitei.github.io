declare const __VERSAO__: string;
/** Versão deste build ('dev' fora do build). */
export const VERSAO: string = typeof __VERSAO__ === 'string' ? __VERSAO__ : 'dev';

/** A versão publicada no site é mais nova que a deste aparelho? */
export async function haVersaoNova(): Promise<boolean> {
  if (VERSAO === 'dev') return false;
  try {
    const r = await fetch(`versao.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const { v } = (await r.json()) as { v?: string };
    return typeof v === 'string' && v > VERSAO;
  } catch {
    return false;
  }
}
