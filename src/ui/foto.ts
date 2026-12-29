import { caixaVisivel } from './adesivo';

/** Foto do produto para o catálogo: quadrada, 200 px, JPEG leve (uns 10 KB). A grande vem de fotoGrande(). */
export async function fotoProduto(file: File, lado = 200, quadrado = true, formato: 'image/jpeg' | 'image/webp' = 'image/jpeg', q = 0.8): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('Este arquivo não parece ser uma imagem.'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    if (quadrado) {
      c.width = c.height = lado;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, lado, lado);
      const m = Math.min(img.width, img.height); // recorta o centro
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, lado, lado);
      const u = c.toDataURL(formato, q);
      return u.startsWith(`data:${formato}`) ? u : c.toDataURL('image/jpeg', q);
    }
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    // PNG mantém o fundo transparente (bom para ilustrações); foto vira JPEG leve
    return file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Arte de divulgação: inteira, sem cortar, em JPEG (WebP viraria figurinha no WhatsApp), até caber na nuvem. */
export async function arteDivulgacao(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('Este arquivo não parece ser uma imagem.'));
      img.src = url;
    });
    for (const [lado, q] of [[1600, 0.88], [1280, 0.85], [1080, 0.78], [900, 0.7]] as const) {
      const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d')!;
      x.imageSmoothingQuality = 'high';
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const u = c.toDataURL('image/jpeg', q);
      if (u.length < 700_000) return u;
    }
    throw new Error('Arte grande demais.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto grande (quadrada, 640 px, WebP): nítida no destaque e nos cartões em tela retina; uns 40 KB. */
export async function fotoGrande(file: File): Promise<string> {
  const solta = /png|webp/.test(file.type) ? await produtoSolto(file, 640) : '';
  if (solta) return solta;
  return fotoProduto(file, 640, true, 'image/webp', 0.82);
}

/** Nome válido de uma foto grande guardada na nuvem. */
export const ehNomeFotoG = (n: unknown): n is string => typeof n === 'string' && /^foto-[a-z0-9]{6,40}$/.test(n);

/** Produto sem fundo (PNG recortado): inteiro, centralizado e transparente, para ficar solto sobre a cor do tema. '' = foto comum. */
export async function produtoSolto(file: File, lado: number): Promise<string> {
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
    const a = document.createElement('canvas');
    a.width = w;
    a.height = h;
    const x = a.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, w, h);
    const cx = caixaVisivel(x.getImageData(0, 0, w, h).data, w, h);
    if (!cx?.recortada) return '';
    const c = document.createElement('canvas');
    c.width = c.height = lado;
    const e = (lado * 0.94) / Math.max(cx.w, cx.h);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(a, cx.x, cx.y, cx.w, cx.h, (lado - cx.w * e) / 2, (lado - cx.h * e) / 2, cx.w * e, cx.h * e);
    const u = c.toDataURL('image/webp', 0.85);
    return u.startsWith('data:image/webp') ? u : c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto da capa do cardápio em PDF: grande e sem cortar; PNG e WebP mantêm o fundo transparente. */
export async function fotoCapaPdf(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('Este arquivo não parece ser uma imagem.'));
      img.src = url;
    });
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return /png|webp/.test(file.type) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto de nota ou cupom: em cinza e leve (o texto continua legível), para guardar muitas sem pesar. */
export async function fotoNota(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('Este arquivo não parece ser uma imagem.'));
      img.src = url;
    });
    let menor = '';
    for (const [lado, q] of [[1500, 0.6], [1300, 0.5], [1100, 0.45], [900, 0.4]] as const) {
      const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d')!;
      x.imageSmoothingQuality = 'high';
      x.filter = 'grayscale(1) contrast(1.1)';
      x.drawImage(img, 0, 0, c.width, c.height);
      const u = c.toDataURL('image/webp', q);
      menor = u.startsWith('data:image/webp') ? u : c.toDataURL('image/jpeg', q);
      if (menor.length < 160_000) return menor;
    }
    if (menor.length > 700_000) throw new Error('Esta foto é pesada demais. Tire outra mais de perto da nota.');
    return menor;
  } finally {
    URL.revokeObjectURL(url);
  }
}
