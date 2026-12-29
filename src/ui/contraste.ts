import { useMemo } from 'react';
import { useApp } from '../state/store';
import { contrast, isHex, mix } from './theme';

/** A cor de contraste da loja, visível sobre a dominante (mistura com o texto até aparecer). */
function contrasteSobre(destaque: string, dominante: string, texto: string): string {
  if (![destaque, dominante, texto].every(isHex)) return texto;
  let c = destaque;
  for (let i = 0; i < 12 && contrast(c, dominante) < 3; i++) c = mix(c, texto, 0.15);
  return c;
}

/** A cor de contraste das cores do painel, para o número que deve chamar o olhar sobre a dominante. */
export function useContraste(): string {
  const { state } = useApp();
  return useMemo(() => {
    const s = getComputedStyle(document.documentElement);
    const de = (k: string) => s.getPropertyValue(k).trim();
    return contrasteSobre(de('--accent'), de('--primary'), de('--on-primary'));
    // as cores do painel saem das cores da loja
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loja.cores]);
}
