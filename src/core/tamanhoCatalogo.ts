/**
 * O catálogo público é um documento só na nuvem, que aceita até 1 MiB (1.048.576 bytes).
 * Passou disso, a gravação inteira é recusada. Aqui ele é medido antes e as imagens mais pesadas saem até caber:
 * produto, preço e descrição nunca saem.
 */
export const LIMITE_CATALOGO = 900_000;

/** Tamanho que a nuvem conta: bytes em UTF-8 (letra com acento ocupa 2). */
export function bytesDe(texto: string): number {
  return new TextEncoder().encode(texto).length;
}

type Lugar = { de: Record<string, unknown>; chave: string };

/** Imagens embutidas, agrupadas pelo conteúdo: a mesma foto pode aparecer em "Mais vendidos" e na categoria. */
function imagensDe(raiz: unknown): Map<string, Lugar[]> {
  const mapa = new Map<string, Lugar[]>();
  const andar = (x: unknown) => {
    if (Array.isArray(x)) return x.forEach(andar);
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    for (const chave of Object.keys(o)) {
      const v = o[chave];
      if (typeof v === 'string') {
        if (v.startsWith('data:image/')) mapa.set(v, [...(mapa.get(v) ?? []), { de: o, chave }]);
      } else andar(v);
    }
  };
  andar(raiz);
  return mapa;
}

export interface CatalogoMedido {
  json: string;
  bytes: number;
  /** imagens que ficaram de fora para caber */
  tiradas: number;
}

/** Devolve o catálogo pronto para gravar, dentro do limite. O arquivo recebido não muda. */
export function caberNaNuvem(arquivo: unknown, limite = LIMITE_CATALOGO): CatalogoMedido {
  let json = JSON.stringify(arquivo);
  let bytes = bytesDe(json);
  if (bytes <= limite) return { json, bytes, tiradas: 0 };
  const copia = JSON.parse(json) as { loja?: { logo?: unknown } };
  const logo = copia.loja?.logo;
  // as mais pesadas saem primeiro (assim sai o menor número de fotos); a logo, só em último caso
  const peso = (v: string, l: Lugar[]) => (v === logo ? 0 : v.length * l.length);
  const fila = [...imagensDe(copia)].sort((a, b) => peso(...b) - peso(...a));
  let tiradas = 0;
  for (const [v, lugares] of fila) {
    if (bytes <= limite) break;
    for (const { de, chave } of lugares) {
      if (v === logo && de === copia.loja) de[chave] = null;
      else delete de[chave];
    }
    tiradas++;
    bytes -= v.length * lugares.length;
  }
  json = JSON.stringify(copia);
  return { json, bytes: bytesDe(json), tiradas };
}
