/**
 * Cores da loja a partir da logo: a logo manda, o sistema só ajusta o mínimo para ler bem.
 * Principal = a cor mais firme da logo (escurecida só se clara demais para texto branco);
 * destaque = a segunda cor de outro tom (ou a principal mais viva); fundo = um tom bem claro da principal.
 * Puro, para testar.
 */
import type { Colors } from '../types';

type RGB = [number, number, number];
const rgb = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const sat = ([r, g, b]: RGB) => {
  const mx = Math.max(r, g, b);
  return mx ? (mx - Math.min(r, g, b)) / mx : 0;
};
const misturar = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const matiz = ([r, g, b]: RGB) => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const BRANCO: RGB = [255, 255, 255];
const PRETO: RGB = [0, 0, 0];

/** Escurece só o necessário para texto branco ler em cima (contraste ≥ 4,5). */
export function firme(h: string): string {
  let c = rgb(h);
  for (let i = 0; i < 20 && contraste(c, BRANCO) < 4.5; i++) c = misturar(c, PRETO, 0.08);
  return hex(c);
}

/** Fundo sempre claro: um tom bem leve da cor (o sistema nunca fica com fundo forte). */
export function fundoSuave(h: string): string {
  const c = rgb(h);
  if (lum(c) >= 0.86 && sat(c) <= 0.12) return hex(c);
  return hex(misturar(c, BRANCO, 0.94));
}

/** Cores sugeridas para a loja a partir das cores encontradas na logo (em ordem de quantidade). */
export function coresDaLogo(paleta: string[]): Colors | null {
  const cs = paleta.filter((p) => /^#[0-9A-F]{6}$/i.test(p)).map(rgb);
  if (!cs.length) return null;
  // a principal: entre as 3 mais presentes, a mais firme (saturada e não clara demais)
  const nota = (c: RGB) => sat(c) * 0.6 + (1 - lum(c)) * 0.4;
  const top = cs.slice(0, 3);
  const pri = top.reduce((a, b) => (nota(b) > nota(a) + 0.08 ? b : a));
  const outra = cs.find((c) => c !== pri && Math.min(Math.abs(matiz(c) - matiz(pri)), 360 - Math.abs(matiz(c) - matiz(pri))) > 35 && sat(c) > 0.25);
  const destaque = outra ?? misturar(pri, BRANCO, 0.25);
  return { primaria: firme(hex(pri)), destaque: hex(destaque), fundo: fundoSuave(hex(pri)) };
}
