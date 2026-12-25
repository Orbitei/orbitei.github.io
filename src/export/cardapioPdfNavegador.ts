/** Prepara letras e fotos no navegador e gera o cardápio em PDF (o desenho está em cardapioPdf.ts). */
import type { StoreInfo } from '../types';
import type { CardapioArquivo } from '../core/vitrine';
import { qrMatriz } from '../core/qr';
import { logoDataUrl } from '../ui/logo';
import { desenharCardapio, secoesDoCardapio, type Fontes, type Imagens, type OpcoesCardapio } from './cardapioPdf';

const cache = new Map<string, Promise<string>>();
/** Arquivo da letra em base64 (guardado: gerar de novo não baixa outra vez). */
function letra(nome: string): Promise<string> {
  let p = cache.get(nome);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}fontes-pdf/${nome}.ttf`).then(async (r) => {
      if (!r.ok) throw new Error('Não consegui carregar as letras do PDF. Confira a internet e tente de novo.');
      const b = new Uint8Array(await r.arrayBuffer());
      let s = '';
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return btoa(s);
    });
    p.catch(() => cache.delete(nome));
    cache.set(nome, p);
  }
  return p;
}
const TITULO = { slab: 'zilla-700', classica: 'playfair-700', simples: 'figtree-800' } as const;
async function letrasDa(a: CardapioArquivo): Promise<Fontes> {
  // o mesmo par de letras do catálogo da loja
  const t = a.loja.estilo === 'restaurante' && (!a.loja.letra || a.loja.letra === 'slab') ? 'kanit-700' : TITULO[a.loja.letra ?? 'slab'] ?? 'zilla-700';
  const [regular, media, forte, titulo] = await Promise.all([letra('poppins-400'), letra('poppins-600'), letra('poppins-700'), letra(t)]);
  return { regular, media, forte, titulo };
}

const abrir = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });

/** Foto quadrada em JPEG (o PDF não aceita WebP), no tamanho que a página precisa. */
async function quadrada(src: string, lado: number): Promise<string> {
  const img = await abrir(src);
  if (!img?.naturalWidth) return '';
  const l = Math.min(lado, Math.max(160, Math.min(img.naturalWidth, img.naturalHeight)));
  const cv = document.createElement('canvas');
  cv.width = cv.height = l;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, l, l);
  const e = Math.max(l / img.naturalWidth, l / img.naturalHeight);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (l - img.naturalWidth * e) / 2, (l - img.naturalHeight * e) / 2, img.naturalWidth * e, img.naturalHeight * e);
  return cv.toDataURL('image/jpeg', 0.84);
}

/** Logo inteira dentro do disco; logo clara e transparente ganha a cor da loja atrás, para não sumir no branco. */
async function logoNoDisco(src: string, cor: string): Promise<string> {
  const img = await abrir(src);
  if (!img?.naturalWidth) return '';
  const L = 560;
  const cv = document.createElement('canvas');
  cv.width = cv.height = L;
  const g = cv.getContext('2d')!;
  const prop = img.naturalWidth / img.naturalHeight;
  const quase = prop > 0.9 && prop < 1.12;
  const cabe = (quase ? L : L * 0.78) / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * cabe;
  const h = img.naturalHeight * cabe;
  g.drawImage(img, (L - w) / 2, (L - h) / 2, w, h);
  let soma = 0, cheios = 0;
  const d = g.getImageData(0, 0, L, L).data;
  for (let i = 0; i < d.length; i += 4 * 37) if (d[i + 3] > 128) { cheios++; soma += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; }
  const vazios = cheios < (d.length / (4 * 37)) * 0.7;
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = vazios && cheios && soma / cheios > 0.78 ? cor : '#fff';
  g.fillRect(0, 0, L, L);
  return cv.toDataURL('image/jpeg', 0.9);
}

/** Tudo pronto: devolve o PDF. `grande` busca a foto nítida guardada à parte (opcional). */
export async function gerarCardapioPdf(a: CardapioArquivo, loja: StoreInfo, op: OpcoesCardapio, grande?: (nome: string) => Promise<string>): Promise<ArrayBuffer> {
  const imagens: Imagens = {};
  const logo = await logoDataUrl(loja);
  if (logo) imagens.logo = await logoNoDisco(logo, a.loja.cores.p);
  if (op.fotos) {
    const itens = new Map(a.categorias.flatMap((c) => c.itens).map((i) => [i.i, i]));
    const usados = new Set([...secoesDoCardapio(a, op.semCategorias).flatMap((s) => s.itens.map((i) => i.id)), ...(a.nv?.i ?? []), ...(a.ms ?? []).map((m) => m.b)]);
    const fonte = async (id: string) => {
      const it = itens.get(id);
      if (!it?.f) return '';
      const g = it.fg && grande ? await grande(it.fg).catch(() => '') : '';
      return g || it.f;
    };
    // de 6 em 6, para não travar celular simples
    const fila = [...usados].filter((id) => itens.get(id)?.f);
    for (let i = 0; i < fila.length; i += 6)
      await Promise.all(fila.slice(i, i + 6).map(async (id) => {
        const f = await quadrada(await fonte(id), 340);
        if (f) imagens[id] = f;
      }));
    const est = op.formato === 'celular' ? secoesDoCardapio(a, op.semCategorias).flatMap((s) => s.itens) : [];
    const estrela = est.find((i) => imagens[i.id] && i.selo) ?? est.find((i) => imagens[i.id]);
    if (estrela) {
      const f = await quadrada(await fonte(estrela.id), 900);
      if (f) imagens[`capa:${estrela.id}`] = f;
    }
    for (const [n, m] of (a.ms ?? []).entries()) if (m.f) {
      const f = await quadrada(m.f, 420);
      if (f) imagens[`monte:${n}`] = f;
    }
  }
  return desenharCardapio(a, await letrasDa(a), imagens, { quadros: qrMatriz(op.link) }, op);
}

/** Primeiras páginas como imagem, para a prévia (funciona também no celular, onde PDF não abre dentro da página). */
/** Carrega antes o que a prévia usa, enquanto a pessoa ainda está olhando a tela. */
export async function aquecerPrevia(): Promise<void> {
  await Promise.all([import('pdfjs-dist'), import('./modelos/preparo')]).catch(() => undefined);
}

export async function previaDoPdf(dados: ArrayBuffer, max = 6, mostrar?: (paginas: string[], total: number) => void): Promise<{ paginas: string[]; total: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(dados.slice(0)), isEvalSupported: false }).promise;
  const paginas: string[] = [];
  for (let n = 1; n <= Math.min(max, doc.numPages); n++) {
    const p = await doc.getPage(n);
    const v = p.getViewport({ scale: (doc.numPages === 1 ? 1100 : 560) / p.getViewport({ scale: 1 }).width });
    const cv = document.createElement('canvas');
    cv.width = v.width;
    cv.height = v.height;
    await p.render({ canvasContext: cv.getContext('2d')!, viewport: v }).promise;
    paginas.push(cv.toDataURL('image/jpeg', 0.85));
    mostrar?.([...paginas], doc.numPages);
  }
  const total = doc.numPages;
  void doc.destroy();
  return { paginas, total };
}
