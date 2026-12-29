import type { Worker } from 'tesseract.js';
import { cantosDoPapel, endireitar, tirarSombra, type Cinza } from '../core/papel';
import { lerCupom, notaDaLeitura, type CupomLido } from '../core/investimento';

type Progresso = (p: number) => void;
let avisar: Progresso = () => undefined;
let motor: Promise<Worker> | null = null;

/** Baixa o leitor antes da foto (uma vez só), para a leitura começar na hora. */
export function prepararLeitor(): Promise<Worker> {
  motor ??= import('tesseract.js')
    .then(({ createWorker }) => createWorker('por', 1, { logger: (m: { status: string; progress: number }) => m.status === 'recognizing text' && avisar(m.progress) }))
    .catch((e) => {
      motor = null; // sem internet agora: tenta de novo na próxima
      throw e;
    });
  return motor;
}
/** Solta a memória do leitor. */
export function fecharLeitor() {
  const m = motor;
  motor = null;
  void m?.then((w) => w.terminate()).catch(() => undefined);
}

/** Lê o texto de uma foto (cardápio, nota) no próprio aparelho (nada sai do navegador). A biblioteca só baixa quando precisa. */
export async function textoDaFoto(file: File, progresso: Progresso): Promise<string> {
  try {
    const w = await prepararLeitor();
    avisar = progresso;
    return (await w.recognize(file)).data.text;
  } finally {
    fecharLeitor();
  }
}

const tela = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function cinzaDe(fonte: CanvasImageSource, w: number, h: number): Cinza {
  const x = tela(w, h).getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(fonte, 0, 0, w, h);
  const p = x.getImageData(0, 0, w, h).data;
  const d = new Uint8ClampedArray(w * h);
  for (let i = 0; i < d.length; i++) d[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11;
  return { w, h, d };
}
function paraTela({ w, h, d }: Cinza): HTMLCanvasElement {
  const c = tela(w, h);
  const x = c.getContext('2d')!;
  const im = x.createImageData(w, h);
  for (let i = 0; i < d.length; i++) {
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = d[i];
    im.data[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return c;
}

/** A foto do cupom pronta para ler: só o papel, reto e sem sombra. */
export async function limparNota(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [W, H] = [img.naturalWidth, img.naturalHeight];
    const kp = Math.min(1, 320 / Math.max(W, H));
    const mini = cinzaDe(img, Math.round(W * kp), Math.round(H * kp));
    const kg = Math.min(1, 3600 / Math.max(W, H));
    const grande = cinzaDe(img, Math.round(W * kg), Math.round(H * kg));
    const q = cantosDoPapel(mini)?.map(([x, y]) => [(x * kg) / kp, (y * kg) / kp] as [number, number]) ?? [
      [0, 0],
      [grande.w - 1, 0],
      [grande.w - 1, grande.h - 1],
      [0, grande.h - 1],
    ] as [number, number][];
    const lado = (a: number, b: number) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
    const larg = Math.max(lado(0, 1), lado(3, 2));
    const alt = Math.max(lado(0, 3), lado(1, 2));
    // cupom comprido: menos largura, para a leitura não pesar
    const L = Math.round(Math.min(1300, Math.max(900, Math.sqrt((6e6 * larg) / alt))));
    const A = Math.min(9000, Math.max(300, Math.round((alt / larg) * L)));
    return paraTela(tirarSombra(endireitar(grande, q, L, A)));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Lê o cupom: uma vez com a foto limpa e, se a soma não bater com o total, mais uma de outro jeito. Fica com a melhor. */
export async function lerNota(file: File, progresso: Progresso): Promise<CupomLido> {
  const w = await prepararLeitor();
  const limpa = await limparNota(file);
  let melhor: CupomLido = { total: null, itens: [] };
  const jeitos: [string, HTMLCanvasElement | File][] = [
    ['6', limpa],
    ['4', limpa],
    ['3', file],
  ];
  for (const [k, [modo, foto]] of jeitos.entries()) {
    avisar = (p) => progresso((k + p) / jeitos.length);
    await w.setParameters({ tessedit_pageseg_mode: modo as never });
    const lido = lerCupom((await w.recognize(foto)).data.text);
    if (notaDaLeitura(lido) > notaDaLeitura(melhor)) melhor = lido;
    if (notaDaLeitura(melhor) >= 1000) break;
  }
  return melhor;
}
