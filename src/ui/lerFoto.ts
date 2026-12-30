import type { Worker } from 'tesseract.js';
import { ateAltura, cantosDoPapel, endireitar, separarLinhas, tirarSombra, type Cinza } from '../core/papel';
import { juntarLeituras, lerCupom, notaDaLeitura, somarLeituras, type CupomLido } from '../core/investimento';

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
export async function limparNota(file: File): Promise<Cinza> {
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
    return tirarSombra(endireitar(grande, q, L, A));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Depois disto só vem pagamento, propaganda e QR Code: não precisa ler de novo. */
const FIM_DOS_ITENS = /DE \W?ITE[NM]S|A PAGA|INCENTIVO|TROCO|APROVADA|EMISSOR|CHAVE DE|CONSULTE|\bPIX\b|DEBITO|CREDITO/;

/** Lê o cupom de mais de um jeito, até a soma dos itens bater com o total. Fica com a melhor leitura. */
export async function lerNota(file: File, progresso: Progresso): Promise<CupomLido> {
  const w = await prepararLeitor();
  let papel = await limparNota(file);
  const separada = (coladas?: number, solto?: boolean) => () => {
    const x = separarLinhas(papel, coladas, solto);
    return x && paraTela(x);
  };
  // impressora boa: a primeira basta. As outras afastam as linhas que saíram grudadas no papel.
  const jeitos: [string, () => HTMLCanvasElement | File | null][] = [
    ['6', () => paraTela(papel)],
    ['6', separada(0.9, true)],
    ['6', separada(0.9)],
    ['6', separada()],
    ['3', () => file],
  ];
  let melhor: CupomLido = { total: null, itens: [] };
  const lidas: CupomLido[] = [];
  for (const [k, [modo, foto]] of jeitos.entries()) {
    const f = foto();
    if (!f) continue;
    avisar = (p) => progresso((k + p) / jeitos.length);
    await w.setParameters({ tessedit_pageseg_mode: modo as never });
    const { data } = await w.recognize(f);
    const lido = lerCupom(data.text);
    lidas.push(lido);
    for (const x of [lido, juntarLeituras(lidas), somarLeituras(lidas)]) if (x && notaDaLeitura(x) > notaDaLeitura(melhor)) melhor = x;
    if (notaDaLeitura(melhor) >= 1000) break;
    if (!k) {
      const fim = data.lines.find((l) => FIM_DOS_ITENS.test(l.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()));
      if (fim) papel = ateAltura(papel, fim.bbox.y1 + 320);
    }
  }
  // não fechou: ao menos o total, se duas leituras viram o mesmo
  const vistos = lidas.flatMap((l) => [...new Set(l.totais ?? [])]);
  return melhor.total ? melhor : { ...melhor, total: vistos.find((t, i) => vistos.indexOf(t) !== i) ?? null };
}
