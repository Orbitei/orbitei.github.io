/**
 * Foto do cartão que abre: vira um adesivo, com contorno branco.
 * PNG sem fundo: o contorno segue o produto. Foto comum (com fundo): recorta em círculo.
 */
export async function adesivo(file: File, lado = 760): Promise<{ dados: string; razao: number; recortada: boolean }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('Este arquivo não parece ser uma imagem.'));
      img.src = url;
    });
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const a = tela(w, h);
    a.x.drawImage(img, 0, 0, w, h);
    const cx = caixaVisivel(a.x.getImageData(0, 0, w, h).data, w, h);
    if (!cx) throw new Error('A imagem está vazia.');
    let peca: HTMLCanvasElement;
    if (cx.recortada) {
      peca = tela(cx.w, cx.h).c;
      peca.getContext('2d')!.drawImage(a.c, cx.x, cx.y, cx.w, cx.h, 0, 0, cx.w, cx.h);
    } else {
      const m = Math.min(w, h);
      const c = tela(m, m);
      c.x.beginPath();
      c.x.arc(m / 2, m / 2, m / 2, 0, Math.PI * 2);
      c.x.clip();
      c.x.drawImage(a.c, (w - m) / 2, (h - m) / 2, m, m, 0, 0, m, m);
      peca = c.c;
    }
    const borda = 22;
    const e = (lado - borda * 2) / Math.max(peca.width, peca.height);
    const pw = Math.round(peca.width * e);
    const ph = Math.round(peca.height * e);
    // silhueta branca, repetida em volta do produto: é o contorno do adesivo
    const s = tela(pw, ph);
    s.x.drawImage(peca, 0, 0, pw, ph);
    s.x.globalCompositeOperation = 'source-in';
    s.x.fillStyle = '#fff';
    s.x.fillRect(0, 0, pw, ph);
    const f = tela(pw + borda * 2, ph + borda * 2);
    for (const r of [borda - 2, borda / 2]) for (let i = 0; i < 48; i++) f.x.drawImage(s.c, borda + Math.cos((i * Math.PI) / 24) * r, borda + Math.sin((i * Math.PI) / 24) * r);
    f.x.imageSmoothingQuality = 'high';
    f.x.drawImage(peca, borda, borda, pw, ph);
    let dados = f.c.toDataURL('image/webp', 0.88);
    if (!dados.startsWith('data:image/webp')) dados = f.c.toDataURL('image/png'); // Safari antigo não grava WebP
    if (dados.length > 900_000) return adesivoMenor(file, lado);
    return { dados, razao: Math.round((f.c.height / f.c.width) * 1000) / 1000, recortada: cx.recortada };
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** A nuvem guarda até 1 MB por foto. */
function adesivoMenor(file: File, lado: number) {
  if (lado < 300) throw new Error('A foto ficou pesada demais.');
  return adesivo(file, Math.round(lado * 0.75));
}
function tela(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, x: c.getContext('2d', { willReadFrequently: true })! };
}
/** Onde está o produto, e se o fundo é transparente (pelo menos 3 dos 4 cantos vazios). */
export function caixaVisivel(d: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number; recortada: boolean } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 40) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const cantos = [0, w - 1, (h - 1) * w, h * w - 1].filter((i) => d[i * 4 + 3] <= 40).length;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, recortada: cantos >= 3 };
}
