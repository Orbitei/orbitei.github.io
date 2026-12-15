import type { StoreInfo } from '../types';

export const DEFAULT_LOGO_URL = `${import.meta.env.BASE_URL}logo.jpg`;

const iniciais = new Map<string, string>();
/** Loja sem logo: a inicial do nome da loja num círculo com as cores dela (nunca a logo do sistema). */
export function logoInicial(loja: Pick<StoreInfo, 'nomeFantasia' | 'cores'>): string {
  const nome = (loja.nomeFantasia ?? '').trim();
  const letra = (nome.match(/[\p{L}\p{N}]/u)?.[0] ?? 'L').toLocaleUpperCase('pt-BR');
  const fundo = loja.cores?.primaria || '#1F3326';
  const cor = loja.cores?.fundo || '#F7F6F2';
  const chave = `${letra}|${fundo}|${cor}`;
  const salvo = iniciais.get(chave);
  if (salvo) return salvo;
  let url = '';
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    if (g) {
      g.fillStyle = fundo;
      g.beginPath();
      g.arc(256, 256, 256, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = cor;
      g.font = '700 280px "Figtree", "DM Sans Variable", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(letra, 256, 270);
      try {
        url = cv.toDataURL('image/png');
      } catch {
        url = '';
      }
    }
  }
  if (!url) {
    const esc = (t: string) => t.replace(/[<&"]/g, '');
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="256" fill="${esc(fundo)}"/><text x="256" y="350" font-family="Arial,sans-serif" font-weight="700" font-size="280" text-anchor="middle" fill="${esc(cor)}">${esc(letra)}</text></svg>`)}`;
  }
  iniciais.set(chave, url);
  return url;
}

export function logoSrc(loja: StoreInfo): string {
  return loja.logo ?? logoInicial(loja);
}

/** A logo como data URL (necessário para embutir no PDF). */
export async function logoDataUrl(loja: StoreInfo): Promise<string | null> {
  if (loja.logo) return loja.logo;
  const ini = logoInicial(loja);
  return ini.startsWith('data:image/png') ? ini : null;
}
