/** Lado da logo no catálogo: aparece com até 140 px, e 420 px fica nítida em tela de celular (3×). */
const LADO = 420;
let ultima: { de: string; para: string } | null = null;

/**
 * Logo leve para o catálogo e para a lista de lojas (WebP com transparência, 420 px).
 * A original continua na loja, para PDF, etiquetas e artes. Se algo der errado, devolve a original.
 */
export async function logoLeve(logo: string | null): Promise<string | null> {
  if (!logo || !logo.startsWith('data:image/')) return logo;
  if (ultima?.de === logo) return ultima.para;
  let para = logo;
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => {
      img.onload = () => ok();
      img.onerror = () => erro(new Error('logo'));
      img.src = logo;
    });
    for (const lado of [LADO, 300, 220]) {
      const k = Math.min(1, lado / Math.max(img.naturalWidth || lado, img.naturalHeight || lado));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || lado) * k));
      c.height = Math.max(1, Math.round((img.naturalHeight || lado) * k));
      const x = c.getContext('2d');
      if (!x) break;
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      // navegador que não grava WebP (Safari antigo) devolve PNG: serve igual, só pesa mais
      const u = c.toDataURL('image/webp', 0.88);
      if (u.length < para.length) para = u;
      if (para.length <= 120_000) break;
    }
  } catch {
    /* fica a original */
  }
  ultima = { de: logo, para };
  return para;
}
