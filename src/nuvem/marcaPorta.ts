import { useEffect, useState } from 'react';
import { lojaDaPorta, marcaDoCardapio, type MarcaLoja } from '../core/marcaLoja';

/**
 * Marca da loja da porta {site}/{loja}/painel (?loja=), lida do catálogo público (leitura liberada a todos).
 * Sem loja no endereço, sem catálogo publicado ou sem internet: null (a tela Entrar fica com o visual do Orbitei).
 */
export function useMarcaDaPorta(): { loja: string; marca: MarcaLoja | null } {
  const [loja] = useState(() => (typeof location === 'undefined' ? '' : lojaDaPorta(location.search)));
  const [marca, setMarca] = useState<MarcaLoja | null>(null);
  useEffect(() => {
    if (!loja) return;
    let vivo = true;
    (async () => {
      const s = import.meta.env.VITE_NUVEM_FALSA ? await import('./servicoFalso') : import.meta.env.VITE_FB_PROJECT_ID ? await import('./servico') : null;
      if (!s) return;
      const m = marcaDoCardapio(await s.lerCardapioPublico(loja));
      if (vivo) setMarca(m);
    })().catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [loja]);
  return { loja, marca };
}
