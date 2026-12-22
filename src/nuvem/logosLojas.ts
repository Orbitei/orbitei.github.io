import { useEffect, useState } from 'react';
import { marcaDoCardapio } from '../core/marcaLoja';

/** Logos das lojas da conta, lidas do catálogo público de cada uma (uma vez por sessão). */
const logos = new Map<string, string | null>();
const pendentes = new Map<string, Promise<string | null>>();

export function logoGuardada(loja: string): string | null | undefined {
  return logos.get(loja);
}

export function logoDe(loja: string): Promise<string | null> {
  if (logos.has(loja)) return Promise.resolve(logos.get(loja)!);
  let p = pendentes.get(loja);
  if (!p) {
    p = (async () => {
      const s = import.meta.env.VITE_NUVEM_FALSA ? await import('./servicoFalso') : await import('./servico');
      let logo: string | null = null;
      // primeiro a marca pequena (publico/marca); loja que ainda não publicou: a logo do catálogo
      try {
        const m = marcaDoCardapio(await s.lerMarcaPublica(loja));
        logo = m ? m.logo : marcaDoCardapio(await s.lerCardapioPublico(loja))?.logo ?? null;
      } catch {
        logo = null;
      }
      logos.set(loja, logo);
      return logo;
    })();
    pendentes.set(loja, p);
  }
  return p;
}

/** Carrega as logos das lojas pedidas quando `ligado`; devolve um mapa que se atualiza ao chegarem. */
export function useLogosLojas(ids: string[], ligado = true): Map<string, string | null> {
  const [, setVersao] = useState(0);
  const chave = ids.join('|');
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    for (const id of ids) if (!logos.has(id)) void logoDe(id).then(() => vivo && setVersao((v) => v + 1));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, ligado]);
  return logos;
}

/** Endereço do site onde o Orbitei está (ex.: victor30011991.github.io/orbitei/). */
export function siteDoOrbitei(): string {
  if (typeof location === 'undefined') return 'orbitei.com.br/';
  return location.host + location.pathname.replace(/[^/]*$/, '');
}
