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

/** Foto grande (quadrada, 640 px, WebP): nítida no destaque e nos cartões em tela retina; uns 40 KB. */
export function fotoGrande(file: File): Promise<string> {
  return fotoProduto(file, 640, true, 'image/webp', 0.82);
}

/** Nome válido de uma foto grande guardada na nuvem. */
export const ehNomeFotoG = (n: unknown): n is string => typeof n === 'string' && /^foto-[a-z0-9]{6,40}$/.test(n);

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
