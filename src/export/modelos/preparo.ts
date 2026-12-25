/** Prepara no navegador o que o desenho precisa: letras, texturas, logo, fotos e a gravura do Kraft. */
import type { CardapioArquivo, ItemCardapio } from '../../core/vitrine';
import { qrMatriz } from '../../core/qr';
import { contraste } from '../cardapioPdf';
import { blocosDoCardapio } from './conteudo';
import type { Parte } from './edicao';
import { LETRAS, desenharModelo, temaDe, type FontesModelo, type ImagemPdf, type ImagensModelo, type OpcoesModelo, type ResultadoModelo } from './desenho';

const guardado = new Map<string, Promise<string>>();
function arquivo(caminho: string): Promise<string> {
  let p = guardado.get(caminho);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${caminho}`).then(async (r) => {
      if (!r.ok) throw new Error('Não consegui carregar o modelo do cardápio. Confira a internet e tente de novo.');
      const b = new Uint8Array(await r.arrayBuffer());
      let s = '';
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return btoa(s);
    });
    p.catch(() => guardado.delete(caminho));
    guardado.set(caminho, p);
  }
  return p;
}

const abrir = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const i = new Image();
    i.onload = () => ok(i.naturalWidth ? i : null);
    i.onerror = () => ok(null);
    i.src = src;
  });
const tela = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return { c, g: c.getContext('2d', { willReadFrequently: true })! };
};

/** Foto com os cantos transparentes = já veio recortada. */
function temRecorte(d: ImageData): boolean {
  const { data, width: w, height: h } = d;
  let vazios = 0;
  let total = 0;
  for (let y = 0; y < h; y += 4)
    for (let x = 0; x < w; x += 4) {
      total++;
      if (data[(y * w + x) * 4 + 3] < 20) vazios++;
    }
  const cantos = [0, w - 1, (h - 1) * w, h * w - 1].filter((i) => data[i * 4 + 3] < 20).length;
  return cantos >= 3 && vazios / total > 0.06;
}

/** Reduz para o tamanho de uso. JPEG quando é foto cheia; PNG (sem as bordas vazias) quando é recortada. */
async function tratarFoto(src: string, lado: number): Promise<ImagemPdf | undefined> {
  const im = await abrir(src);
  if (!im) return undefined;
  const e = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight));
  const { c, g } = tela(im.naturalWidth * e, im.naturalHeight * e);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  if (!temRecorte(d)) {
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    return { d: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height };
  }
  let [x1, y1, x2, y2] = [c.width, c.height, 0, 0];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d.data[(y * c.width + x) * 4 + 3] > 24) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        if (y > y2) y2 = y;
      }
  const r = tela(x2 - x1 + 1, y2 - y1 + 1);
  r.g.drawImage(c, -x1, -y1);
  return { d: r.c.toDataURL('image/png'), w: r.c.width, h: r.c.height, alfa: true };
}

type RGB = [number, number, number];
async function logoPdf(src: string, fundo: RGB): Promise<ImagemPdf | undefined> {
  const i = await tratarFoto(src, 620);
  if (!i?.alfa) return i;
  // logo recortada que some na cor do fundo volta para o disco branco
  const im = (await abrir(i.d))!;
  const { c, g } = tela(i.w, i.h);
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  let some = 0;
  for (let p = 0; p < d.length; p += 4 * 23)
    if (d[p + 3] > 128) {
      n++;
      if (contraste([d[p], d[p + 1], d[p + 2]], fundo) < 1.7) some++;
    }
  if (n && some / n < 0.55) return i;
  const q = tela(620, 620);
  q.g.fillStyle = '#fff';
  q.g.fillRect(0, 0, 620, 620);
  const e = 440 / Math.max(i.w, i.h);
  q.g.drawImage(im, 310 - (i.w * e) / 2, 310 - (i.h * e) / 2, i.w * e, i.h * e);
  return { d: q.c.toDataURL('image/jpeg', 0.9), w: 620, h: 620 };
}

/** Desfoque simples e rápido (três passadas de média), igual em todo navegador. */
function desfocar(a: Float32Array, w: number, h: number, r: number): Float32Array {
  let o = a;
  const passo = Math.max(1, Math.round(r));
  for (let v = 0; v < 3; v++) {
    const t = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = -passo; x <= passo; x++) s += o[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        t[y * w + x] = s / (2 * passo + 1);
        s += o[y * w + Math.min(w - 1, x + passo + 1)] - o[y * w + Math.max(0, x - passo)];
      }
    }
    const u = new Float32Array(w * h);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -passo; y <= passo; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        u[y * w + x] = s / (2 * passo + 1);
        s += t[Math.min(h - 1, y + passo + 1) * w + x] - t[Math.max(0, y - passo) * w + x];
      }
    }
    o = u;
  }
  return o;
}

/** Transforma a foto em gravura antiga: contorno e linhas de tinta. Só conta, sem serviço de fora. */
export async function fazerGravura(src: string, papel: RGB = [222, 182, 140]): Promise<ImagemPdf | undefined> {
  const im = await abrir(src);
  if (!im) return undefined;
  const W = 900;
  const H = Math.round((im.naturalHeight / im.naturalWidth) * W);
  const { c, g } = tela(W, H);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 6, 6, W - 12, H - 12);
  const d = g.getImageData(0, 0, W, H);
  const p = d.data;
  // foto cheia: o desenho mora num medalhão redondo
  const cheia = (() => {
    let n = 0;
    for (const q of [[10, 10], [W - 11, 10], [10, H - 11], [W - 11, H - 11]]) if (p[(q[1] * W + q[0]) * 4 + 3] > 200) n++;
    return n >= 2;
  })();
  const raio = Math.min(W, H) / 2 - 8;
  const dentro = new Uint8Array(W * H);
  const cinza = new Float32Array(W * H);
  for (let i = 0, y = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      dentro[i] = p[i * 4 + 3] > 127 && (!cheia || Math.hypot(x - W / 2, y - H / 2) < raio) ? 1 : 0;
      cinza[i] = (p[i * 4] * 0.299 + p[i * 4 + 1] * 0.587 + p[i * 4 + 2] * 0.114) / 255;
    }
  // contraste local: a parte escura da foto também mostra detalhe
  const largo = desfocar(cinza, W, H, 42);
  const amostra: number[] = [];
  for (let i = 0; i < cinza.length; i++) {
    cinza[i] = cinza[i] - 0.45 * largo[i];
    if (dentro[i] && i % 17 === 0) amostra.push(cinza[i]);
  }
  amostra.sort((a, b) => a - b);
  const lo = amostra[Math.floor(amostra.length * 0.03)] ?? 0;
  const hi = amostra[Math.floor(amostra.length * 0.93)] ?? 1;
  for (let i = 0; i < cinza.length; i++) cinza[i] = dentro[i] ? Math.min(1, Math.max(0, (cinza[i] - lo) / (hi - lo || 1))) ** (cheia ? 0.8 : 1.7) : 1; // recortada: puxa o traço para o pão claro não sumir
  const fino = desfocar(cinza, W, H, 1);
  const medio = desfocar(cinza, W, H, 2.4);
  const tinta = new Float32Array(W * H);
  const passo = 5.6;
  for (let i = 0, y = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      if (!dentro[i]) continue;
      const f = fino[i];
      const t = 0.5 + 0.5 * Math.sin((2 * Math.PI * (y + ((x - W / 2) / W) ** 2 * W * 0.22)) / passo);
      const u = 0.5 + 0.5 * Math.sin((2 * Math.PI * (x * 0.8 + y * 0.6)) / passo);
      let borda = false;
      for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
        const [a, b] = [x + dx, y + dy];
        if (a < 0 || b < 0 || a >= W || b >= H || !dentro[b * W + a]) borda = true;
      }
      if (borda || f < t * 0.6 || (f < 0.33 && f < u * 0.36) || f < 0.09 || f - 0.98 * medio[i] < -0.03) tinta[i] = 1;
    }
  const suave = desfocar(tinta, W, H, 0.6);
  for (let i = 0; i < suave.length; i++) {
    const q = Math.min(1, Math.max(0, (suave[i] - 0.25) * 2));
    p[i * 4] = papel[0] * (1 - q) + 26 * q;
    p[i * 4 + 1] = papel[1] * (1 - q) + 21 * q;
    p[i * 4 + 2] = papel[2] * (1 - q) + 18 * q;
    p[i * 4 + 3] = dentro[i] ? 255 : 0;
  }
  g.putImageData(d, 0, 0);
  if (!cheia) return { d: c.toDataURL('image/png'), w: W, h: H, alfa: true };
  const m = tela(raio * 2, raio * 2);
  m.g.drawImage(c, raio - W / 2, raio - H / 2);
  return { d: m.c.toDataURL('image/png'), w: m.c.width, h: m.c.height, alfa: true };
}

const tingir = (caminho: string, cor: RGB, w: number, h: number) => uma(`tingir|${caminho}|${cor}|${w}`, () => tingirAgora(caminho, cor, w, h));
async function tingirAgora(caminho: string, cor: RGB, w: number, h: number): Promise<ImagemPdf | undefined> {
  const im = await abrir(`${import.meta.env.BASE_URL}${caminho}`);
  if (!im) return undefined;
  const { c, g } = tela(w, h);
  g.drawImage(im, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  // a máscara é preto e branco: branco vira a cor, preto vira transparente
  for (let i = 0; i < d.data.length; i += 4) {
    const v = d.data[i];
    d.data[i] = cor[0];
    d.data[i + 1] = cor[1];
    d.data[i + 2] = cor[2];
    d.data[i + 3] = v;
  }
  g.putImageData(d, 0, 0);
  return { d: c.toDataURL('image/png'), w: c.width, h: c.height };
}
const textura = (nome: string) => uma(`textura|${nome}`, () => lerTextura(nome));
const lerTextura = async (nome: string): Promise<ImagemPdf | undefined> => {
  const png = nome.endsWith('.png');
  const d = `data:image/${png ? 'png' : 'jpeg'};base64,${await arquivo(`pdf-modelos/${nome}`)}`;
  const im = await abrir(d);
  return im ? { d, w: im.naturalWidth, h: im.naturalHeight } : undefined;
};
/** Troca a cor de uma textura e guarda as marcas dela (fibras, veios, falhas do pincel). */
const colorir = (nome: string, c: RGB) =>
  uma(`colorir|${nome}|${c}`, async () => {
    const t = await textura(nome);
    const im = t && (await abrir(t.d));
    if (!im) return undefined;
    const { c: tl, g } = tela(im.naturalWidth, im.naturalHeight);
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, tl.width, tl.height);
    const luz = (i: number) => d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114;
    let soma = 0;
    let n = 0;
    for (let i = 0; i < d.data.length; i += 4 * 37) if (d.data[i + 3] > 200) (soma += luz(i)), n++;
    const media = soma / (n || 1) || 1;
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (luz(i) - media) / Math.max(media, 70);
      for (let k = 0; k < 3; k++) d.data[i + k] = v < 0 ? c[k] * Math.max(0.4, 1 + v) : c[k] + (255 - c[k]) * Math.min(0.35, v * 0.5);
    }
    g.putImageData(d, 0, 0);
    const png = nome.endsWith('.png');
    return { d: tl.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86), w: tl.width, h: tl.height, ...(png ? { alfa: true } : {}) };
  });
async function estampa(cor: string, forca: number): Promise<ImagemPdf | undefined> {
  const svg = atob(await arquivo('pdf-modelos/estampa.svg')).replace(/stroke="#[0-9A-Fa-f]{6}"/, `stroke="${cor}"`).replace(/stroke-opacity="[\d.]+"/, `stroke-opacity="${forca}"`);
  const im = await abrir(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  if (!im) return undefined;
  const { c, g } = tela(1120, 896);
  g.drawImage(im, 0, 0, 1120, 896);
  return { d: c.toDataURL('image/png'), w: 1120, h: 896 };
}

/** O produto da capa: o escolhido; senão o de melhor foto (sem fundo, depois nítida), e entre eles o mais vendido. */
export function produtoDestaque(a: CardapioArquivo, id?: string): ItemCardapio | undefined {
  const l = a.categorias.flatMap((c) => c.itens).filter((i) => !i.eg);
  const nota = (i: ItemCardapio) => (i.fd ? 8 : 0) + (i.fg ? 4 : 0) + (i.f ? 2 : 0) + (i.mv ? 1 : 0);
  return l.find((i) => i.i === id) ?? l.reduce<ItemCardapio | undefined>((m, i) => (!m || nota(i) > nota(m) ? i : m), undefined);
}

/** Guarda o que já foi tratado: trocar de modelo não busca nem processa a mesma foto outra vez. */
const prontas = new Map<string, Promise<ImagemPdf | undefined>>();
function uma(chave: string, f: () => Promise<ImagemPdf | undefined>): Promise<ImagemPdf | undefined> {
  let r = prontas.get(chave);
  if (!r) {
    if (prontas.size > 120) prontas.clear();
    r = f();
    prontas.set(chave, r);
    r.then((i) => !i && prontas.delete(chave), () => prontas.delete(chave));
  }
  return r;
}
const grandes = new Map<string, Promise<string>>();

export interface PedidoModelo {
  opcoes: OpcoesModelo;
  logo?: string | null;
  /** foto escolhida só para a capa (pode ser PNG recortado) */
  fotoDestaque?: string;
  /** busca a foto nítida guardada à parte */
  grande?: (nome: string) => Promise<string>;
}
export interface SaidaModelo extends ResultadoModelo {
  /** lado menor da foto da capa, para avisar quando é pequena (0 = sem foto) */
  fotoCapa: number;
}

export async function gerarModelo(a: CardapioArquivo, p: PedidoModelo): Promise<SaidaModelo> {
  const op = { ...p.opcoes };
  const m = op.modelo;
  const cel = op.formato === 'celular';
  const img: ImagensModelo = {};
  const itens = a.categorias.flatMap((c) => c.itens).filter((i) => !i.eg);
  const buscar = (nome?: string): Promise<string> => {
    if (!nome || !p.grande) return Promise.resolve('');
    let r = grandes.get(nome);
    if (!r) {
      r = p.grande(nome).catch(() => '');
      grandes.set(nome, r);
      void r.then((x) => !x && grandes.delete(nome));
    }
    return r;
  };
  const boa = async (i: ItemCardapio) => (await buscar(i.fg)) || i.f || '';
  const foto = (src: string, lado: number) => uma(`foto|${lado}|${src}`, () => tratarFoto(src, lado));
  const capa = produtoDestaque(a, op.destaque);
  op.destaque = capa?.i;

  const tema = temaDe(op, a);
  const fundo: RGB = tema.fundo;
  const ed = op.edicao ?? {};
  const some = (x: Parte) => !!ed.esconder?.includes(x);
  const papel: RGB = ed.cor && contraste([26, 21, 18], tema.fundo) > 7 ? tema.fundo : [222, 182, 140];
  const gravura = (src: string) => uma(`gravura|${papel}|${src}`, () => fazerGravura(src, papel));
  const tarefas: Promise<unknown>[] = [];
  const por = (id: string, f: Promise<ImagemPdf | undefined>) => tarefas.push(f.then((i) => (img[id] = i)));
  if (p.logo && !some('logo')) por('logo', uma(`logo|${fundo}|${p.logo}`, () => logoPdf(p.logo!, fundo)));
  if (m === 'lousa' || m === 'kraft') por('gasto:fundo', tingir('pdf-modelos/gasto.png', fundo, 900, 450));
  if (m === 'kraft') {
    por('gasto:destaque', tingir('pdf-modelos/gasto.png', tema.destaque, 900, 450));
    por('gasto:tinta', tingir('pdf-modelos/gasto.png', tema.tinta, 900, 450));
  }
  const arq = tema.textura === 'papel' ? (m === 'faroeste' ? 'palha.jpg' : 'kraft.jpg') : tema.textura === 'madeira' ? 'madeira.jpg' : '';
  // a textura original serve para a cor original; nas outras cores ela é tingida
  const daCasa = !ed.cor && ((arq === 'palha.jpg' && m === 'faroeste') || (arq === 'kraft.jpg' && m === 'kraft') || (arq === 'madeira.jpg' && m === 'lousa' && op.fundo === 'madeira'));
  if (arq) por('fundo', daCasa ? textura(arq) : colorir(arq, fundo));
  if (tema.textura === 'estampa') {
    const claro = contraste([29, 25, 22], fundo) > contraste([255, 255, 255], fundo);
    por('estampa', uma(`estampa|${claro}`, () => estampa(claro ? '#7A4A1E' : '#F6E7C4', claro ? 0.13 : 0.1)));
  }
  if (m === 'pincelada') {
    por('pincel', ed.destaque ? colorir('pincel.png', tema.destaque) : textura('pincel.png'));
    por('pincel-grande', ed.destaque ? colorir('pincel-grande.png', tema.destaque) : textura('pincel-grande.png'));
  }

  let fotoCapa = 0;
  const desenhos: [string, string][] = [];
  if (op.fotos) {
    // a Lousa põe a capa em moldura (foto normal); nos outros o produto sai solto quando há foto sem fundo
    const solta = p.fotoDestaque || !capa || m === 'lousa' ? '' : await buscar(capa.fd);
    const srcCapa = p.fotoDestaque || solta || (capa ? await boa(capa) : '');
    if (srcCapa && !some('capa')) {
      por('destaque', foto(srcCapa, 1100).then((i) => ((fotoCapa = i ? Math.min(i.w, i.h) : 0), i)));
      if (m === 'kraft') por('gravura', gravura(srcCapa));
    }
    // fotos soltas: outros produtos, sem repetir a mesma foto
    const usadas = new Set([capa?.f]);
    const livre = (l: (ItemCardapio | undefined)[]) => l.find((i) => i?.f && !usadas.has(i.f) && (usadas.add(i.f), true));
    const naTabela = blocosDoCardapio(a, op.semCategorias).flatMap((b) => (b.tipo === 'tabela' ? b.linhas.map((l) => l.ids[0]) : []));
    const visiveis = a.categorias.filter((c) => !(op.semCategorias ?? []).includes(c.nome)).flatMap((c) => c.itens).filter((i) => !i.eg);
    const f3 = livre(naTabela.map((id) => itens.find((i) => i.i === id)).reverse());
    const f1 = livre(visiveis);
    const f2 = livre(visiveis);
    op.extras = {};
    for (const [k, it] of [['f1', f1], ['f2', f2], ['f3', f3]] as const) {
      if (!it || some('fotos')) continue;
      op.extras[k] = it.i;
      const src = await boa(it);
      if (m !== 'kraft') por(k, foto(src, 760));
      if (m === 'kraft') desenhos.push([`g:${k}`, src]);
    }
    if (cel && m !== 'kraft')
      for (let i = 0; i < visiveis.length; i += 8)
        await Promise.all(visiveis.slice(i, i + 8).filter((x) => x.f).map(async (x) => (img[`p:${x.i}`] = await foto(await boa(x), 300))));
  }
  const nomes = LETRAS[m];
  const fontes = {} as FontesModelo;
  tarefas.push(...(Object.keys(nomes) as (keyof FontesModelo)[]).map(async (k) => (fontes[k] = await arquivo(`fontes-pdf/${nomes[k]}.ttf`))));
  await Promise.all(tarefas);
  const desenhar = () => desenharModelo(a, fontes, img, qrMatriz(op.link.replace(/&o=\w+/, '')), op);
  let r = desenhar();
  // Kraft: transformar foto em gravura demora; só faz as que têm lugar na página
  for (const [id, src] of desenhos) {
    if (!r.espacoVago) break;
    img[id] = await gravura(src);
    r = desenhar();
  }
  return { ...r, fotoCapa };
}
