/**
 * Os 4 modelos do cardápio em PDF (Lousa, Kraft, Pincelada e Faroeste), em folha A4 ou páginas de celular.
 * Tudo em vetor, menos fotos e texturas. O texto nunca é cortado: primeiro mede tudo, escolhe o maior tamanho
 * de letra que cabe numa folha e, se não couber, abre outra página. No fim confere se cada item foi escrito.
 */
import { jsPDF } from 'jspdf';
import type { CardapioArquivo } from '../../core/vitrine';
import { condicoes, contraste, horariosEmLinhas, limparTextoPdf } from '../cardapioPdf';
import { formatBRL } from '../../core/money';
import { blocosDoCardapio, itemPdf, type Bloco, type ItemPdf } from './conteudo';

import { ordenar, type Edicao, type Parte, type Textura } from './edicao';

export type ModeloId = 'lousa' | 'kraft' | 'pincelada' | 'faroeste';
export type FundoLousa = 'marca' | 'desenhos' | 'preto' | 'vinho' | 'madeira' | 'creme';
export interface OpcoesModelo {
  modelo: ModeloId;
  formato: 'celular' | 'whats' | 'a4';
  /** só na Lousa */
  fundo: FundoLousa;
  /** id do produto da capa */
  destaque?: string;
  /** frase do cartaz do Faroeste */
  frase?: string;
  fotos: boolean;
  /** folha A4: se faltar pouco para caber em uma folha, tira a descrição das seções do fim (nomes e preços ficam) */
  umaFolha?: boolean;
  semCategorias?: string[];
  link: string;
  /** ajustes da loja neste modelo */
  edicao?: Edicao;
  /** produtos das fotos soltas (f1, f2, f3), escolhidos no preparo das imagens */
  extras?: Record<string, string>;
}
export interface ImagemPdf {
  d: string;
  w: number;
  h: number;
  /** recortada: fundo transparente */
  alfa?: boolean;
}
export type ImagensModelo = Record<string, ImagemPdf | undefined>;
type Papel = 'cap' | 'tit' | 'nome' | 'txt' | 'forte';
export type FontesModelo = Record<Papel, string>;

/** Arquivos de letra de cada modelo (em public/fontes-pdf). */
export const LETRAS: Record<ModeloId, Record<Papel, string>> = {
  lousa: { cap: 'kaushan-400', tit: 'caveatbrush-400', nome: 'barlowc-700', txt: 'barlowc-500', forte: 'barlowc-700' },
  kraft: { cap: 'inline-900', tit: 'bebas-400', nome: 'bebas-400', txt: 'barlowc-500', forte: 'bebas-400' },
  pincelada: { cap: 'knewave-400', tit: 'knewave-400', nome: 'oswald-600', txt: 'barlowc-500', forte: 'oswald-600' },
  faroeste: { cap: 'rye-400', tit: 'rye-400', nome: 'rye-400', txt: 'barlowc-500', forte: 'barlowc-700' },
};

type RGB = [number, number, number];
const rgb = (h: string): RGB => {
  const x = /^#[0-9a-f]{6}$/i.test(h) ? h.slice(1) : '333333';
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as RGB;
};
const mix = (a: RGB, b: RGB, q: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] * (1 - q) + b[i] * q)) as RGB;
const BRANCO: RGB = [255, 255, 255];
const PT = 0.352778;
const T = limparTextoPdf;

interface Cores {
  tinta: RGB;
  suave: RGB;
  preco: RGB;
  linha: RGB;
  tit: RGB;
}
export interface Tema extends Cores {
  fundo: RGB;
  textura?: string;
  destaque: RGB;
  /** cor do slogan: o destaque, se der para ler sobre o fundo */
  slogan: RGB;
  caixaAlta: boolean;
  /** tamanhos em pontos, na folha A4 */
  pt: { tit: number; nome: number; desc: number; preco: number; simples: number };
}

/** A cor da loja escurecida até o texto claro ficar bem legível. */
export function escurecer(cor: string, min = 9): RGB {
  let c = rgb(cor);
  for (let k = 0; k < 14 && contraste(c, [251, 247, 236]) < min; k++) c = mix(c, [10, 10, 10], 0.15);
  return c;
}

export function fundoDaLousa(f: FundoLousa, marca: string): { cor: RGB; textura?: string; claro?: boolean } {
  if (f === 'preto') return { cor: [20, 20, 20] };
  if (f === 'vinho') return { cor: [94, 21, 18] };
  if (f === 'madeira') return { cor: [47, 33, 24], textura: 'madeira' };
  if (f === 'creme') return { cor: [255, 243, 220], textura: 'estampa', claro: true };
  return { cor: escurecer(marca), textura: f === 'desenhos' ? 'estampa' : undefined };
}

const LETRA_CLARA: Record<ModeloId, RGB> = { lousa: [251, 247, 236], kraft: [247, 226, 192], pincelada: [255, 246, 226], faroeste: [255, 243, 214] };
const LETRA_ESCURA: RGB = [29, 25, 22];
/** Letra que se lê em cima de uma cor chapada (tarja, botão, etiqueta). */
export const letraSobre = (c: RGB, m: ModeloId): RGB => (contraste(LETRA_CLARA[m], c) >= 3 ? LETRA_CLARA[m] : LETRA_ESCURA);
const TEXTURA: Record<Textura, string | undefined> = { lisa: undefined, papel: 'papel', desenhos: 'estampa', madeira: 'madeira' };

/** Cores do modelo com os ajustes da loja. A letra muda sozinha para continuar legível em qualquer fundo. */
export function temaDe(op: OpcoesModelo, a: CardapioArquivo): Tema {
  const t = { ...temaOriginal(op, a) };
  const e = op.edicao ?? {};
  if (e.textura) t.textura = TEXTURA[e.textura];
  if (e.destaque) t.destaque = rgb(e.destaque);
  if (e.cor) {
    const f = rgb(e.cor);
    const claro = contraste(LETRA_ESCURA, f) >= contraste(LETRA_CLARA[op.modelo], f);
    t.fundo = f;
    t.tinta = claro ? LETRA_ESCURA : LETRA_CLARA[op.modelo];
    // cor do meio (nem clara nem escura): só o branco ou o preto puro dão leitura
    if (contraste(t.tinta, f) < 4.6) t.tinta = contraste(BRANCO, f) >= contraste([0, 0, 0], f) ? BRANCO : [0, 0, 0];
    t.tit = t.tinta;
    t.suave = mix(t.tinta, f, contraste(t.tinta, f) > 9 ? 0.16 : 0);
    t.linha = mix(f, t.tinta, 0.35);
  }
  if (e.cor || e.destaque) {
    const vale = (c: RGB) => contraste(c, t.fundo) >= 3.2;
    t.preco = op.modelo === 'pincelada' ? t.tinta : vale(t.destaque) ? t.destaque : t.tinta;
    t.slogan = op.modelo === 'lousa' && vale(t.destaque) ? t.destaque : t.tinta;
  }
  return t;
}
function temaOriginal(op: OpcoesModelo, a: CardapioArquivo): Tema {
  if (op.modelo === 'kraft') {
    const t: RGB = [26, 21, 18];
    return { fundo: [208, 166, 118], textura: 'papel', tinta: t, suave: t, preco: [148, 24, 18], linha: t, tit: t, destaque: [158, 31, 24], slogan: t, caixaAlta: true, pt: { tit: 34, nome: 18.5, desc: 10.8, preco: 20, simples: 15 } };
  }
  if (op.modelo === 'pincelada') {
    const f: RGB = [18, 16, 17];
    const t: RGB = [246, 241, 231];
    return { fundo: f, tinta: t, suave: [201, 194, 182], preco: t, linha: mix(f, t, 0.2), tit: t, destaque: [216, 38, 30], slogan: t, caixaAlta: true, pt: { tit: 29, nome: 14.5, desc: 10.6, preco: 16, simples: 12 } };
  }
  if (op.modelo === 'faroeste') {
    const t: RGB = [36, 23, 17];
    return { fundo: [238, 217, 160], textura: 'papel', tinta: t, suave: t, preco: [168, 38, 26], linha: mix([238, 217, 160], t, 0.5), tit: t, destaque: [168, 38, 26], slogan: t, caixaAlta: false, pt: { tit: 23, nome: 15.5, desc: 11.4, preco: 14, simples: 12.6 } };
  }
  const f = fundoDaLousa(op.fundo, a.loja.cores.p);
  const t: RGB = f.claro ? [31, 26, 20] : [251, 247, 236];
  return { fundo: f.cor, textura: f.textura, tinta: t, suave: f.claro ? [91, 76, 60] : mix(t, f.cor, 0.18), preco: f.claro ? [179, 38, 26] : [255, 181, 43], linha: mix(f.cor, t, 0.28), tit: t, destaque: [255, 181, 43], slogan: f.claro ? [179, 38, 26] : [255, 181, 43], caixaAlta: false, pt: { tit: 33, nome: 15, desc: 11.4, preco: 15.5, simples: 12.8 } };
}

export function telefoneBonito(z: string): string {
  const n = z.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const m = /^(\d{2})(\d{4,5})(\d{4})$/.exec(n);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : z;
}
const arroba = (u: string) => {
  const m = /instagram\.com\/([\w.]+)/i.exec(u);
  return m ? `@${m[1]}` : '';
};

export interface ResultadoModelo {
  pdf: ArrayBuffer;
  paginas: number;
  /** ids escritos, para a conferência */
  escritos: string[];
  /** seções que saíram sem descrição para caber em uma folha */
  semDescricao: string[];
  /** sobrou lugar para mais uma foto ou desenho */
  espacoVago: boolean;
}

export function desenharModelo(a: CardapioArquivo, fontes: FontesModelo, img: ImagensModelo, qr: boolean[][], op: OpcoesModelo, quando = new Date()): ResultadoModelo {
  const cel = op.formato === 'celular';
  const [W, H] = cel ? [108, 192] : [210, 297];
  const tema = temaDe(op, a);
  const M = op.modelo;
  const loja = a.loja;
  const palavra = loja.estilo === 'restaurante' ? 'Cardápio' : 'Catálogo';
  const ed = op.edicao ?? {};
  const some = (p: Parte) => !!ed.esconder?.includes(p);
  const tituloCapa = T(ed.titulo ?? '') || palavra;
  const textoBotao = T(ed.botao ?? '');
  const slogan = some('slogan') ? '' : T(ed.slogan ?? '') || T(loja.slogan);
  const letra = (c: RGB) => letraSobre(c, M);
  /** o destaque, quando dá para ler no fundo da página */
  const realce = contraste(tema.destaque, tema.fundo) >= 2.6 ? tema.destaque : tema.tinta;
  const inteiros = ordenar(blocosDoCardapio(a, op.semCategorias), (b) => b.titulo, ed.ordem)
    .filter((b) => !(b.tipo === 'adicionais' && some('adicionais')))
    .map((b) => (some('descricoes') && b.tipo === 'lista' ? { ...b, itens: b.itens.map((i) => ({ ...i, desc: '' })) } : b));
  let blocos = inteiros;
  const todos = a.categorias.flatMap((c) => c.itens).filter((i) => !i.eg);
  const estrela = todos.find((i) => i.i === op.destaque) ?? todos.find((i) => i.mv && i.f) ?? todos.find((i) => i.f) ?? todos[0];
  const heroi = estrela && !some('capa') ? { ...itemPdf(estrela), ...(some('descricoes') ? { desc: '' } : {}) } : null;
  const info = some('info') ? [] : [...horariosEmLinhas(loja.horarios), ...condicoes(a), ...(loja.endereco ? [T(loja.endereco)] : []), ...(loja.fid ? [T(`Cartão fidelidade: a cada ${loja.fid.n} compras${loja.fid.m ? ` acima de ${formatBRL(loja.fid.m)}` : ''}, ganhe ${loja.fid.p}`)] : [])];
  const fone = loja.whatsapp && !some('contatos') ? telefoneBonito(loja.whatsapp) : '';
  const insta = some('contatos') ? '' : arroba(loja.instagram);
  const semOrigem = op.link.replace(/&o=\w+/, '');

  const novoDoc = () => {
    const d = new jsPDF({ unit: 'mm', format: [W, H], orientation: 'portrait', compress: true });
    for (const [n, f] of Object.entries(fontes)) {
      d.addFileToVFS(`${n}.ttf`, f);
      d.addFont(`${n}.ttf`, n, 'normal', undefined, 'Identity-H');
    }
    return d;
  };
  const regua = novoDoc();

  /** Uma passada completa. seco = só mede (não desenha), para achar o tamanho que cabe. */
  function passada(seco: boolean, s: number, vao: number, plano?: number[]) {
    const doc = seco ? regua : novoDoc();
    let paginas = 0;
    const escritos: string[] = [];
    let girando = 0;
    const fora: string[] = [];
    let partidos = 0;

    // ---------------------------------------------- traços
    const fill = (c: RGB) => doc.setFillColor(...c);
    const draw = (c: RGB, w: number) => {
      doc.setDrawColor(...c);
      doc.setLineWidth(w);
    };
    const caixa = (x: number, y: number, w: number, h: number, c: RGB, r = 0) => {
      if (seco) return;
      fill(c);
      if (r) doc.roundedRect(x, y, w, h, r, r, 'F');
      else doc.rect(x, y, w, h, 'F');
    };
    const contorno = (x: number, y: number, w: number, h: number, c: RGB, e: number, r = 0) => {
      if (seco) return;
      draw(c, e);
      if (r) doc.roundedRect(x, y, w, h, r, r, 'S');
      else doc.rect(x, y, w, h, 'S');
    };
    const reta = (x1: number, y1: number, x2: number, y2: number, c: RGB, e: number, trac?: number[]) => {
      if (seco) return;
      draw(c, e);
      doc.setLineDashPattern(trac ?? [], 0);
      doc.line(x1, y1, x2, y2);
      if (trac) doc.setLineDashPattern([], 0);
    };
    const girar = (graus: number, cx: number, cy: number, f: () => void) => {
      if (seco) return f();
      const r = (graus * Math.PI) / 180;
      const k = 1 / PT;
      const [px, py] = [cx * k, (H - cy) * k];
      const [c, n] = [Math.cos(r), Math.sin(r)];
      doc.saveGraphicsState();
      (doc.internal as unknown as { write: (t: string) => void }).write(`${c.toFixed(5)} ${n.toFixed(5)} ${(-n).toFixed(5)} ${c.toFixed(5)} ${(px - px * c + py * n).toFixed(3)} ${(py - px * n - py * c).toFixed(3)} cm`);
      girando++;
      f();
      girando--;
      doc.restoreGraphicsState();
    };
    const imagem = (id: string, x: number, y: number, w: number, h: number) => {
      const i = img[id];
      if (!i) return false;
      if (!seco) doc.addImage(i.d, i.d.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, y, w, h, id, 'FAST');
      return true;
    };
    /** Foto preenchendo a caixa (corta as sobras da foto, nunca estica). */
    const cobre = (id: string, x: number, y: number, w: number, h: number, r = 0) => {
      const i = img[id];
      if (!i) return false;
      if (seco) return true;
      const e = Math.max(w / i.w, h / i.h);
      const [iw, ih] = [i.w * e, i.h * e];
      doc.saveGraphicsState();
      if (r) doc.roundedRect(x, y, w, h, r, r, null as unknown as string);
      else doc.rect(x, y, w, h, null as unknown as string);
      doc.clip();
      doc.discardPath();
      imagem(id, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      doc.restoreGraphicsState();
      return true;
    };
    /** Imagem inteira dentro da caixa. Devolve onde ficou. */
    const cabe = (id: string, x: number, y: number, w: number, h: number, base = false) => {
      const i = img[id];
      if (!i) return null;
      const e = Math.min(w / i.w, h / i.h);
      const r = { x: x + (w - i.w * e) / 2, y: base ? y + h - i.h * e : y + (h - i.h * e) / 2, w: i.w * e, h: i.h * e };
      imagem(id, r.x, r.y, r.w, r.h);
      return r;
    };

    // ---------------------------------------------- letras
    const usar = (f: Papel, pt: number) => {
      doc.setFont(f, 'normal');
      doc.setFontSize(pt);
    };
    const larg = (t: string, f: Papel, pt: number) => {
      usar(f, pt);
      return doc.getTextWidth(t);
    };
    const quebrar = (t: string, f: Papel, pt: number, w: number): string[] => {
      usar(f, pt);
      return (doc.splitTextToSize(t, Math.max(w, 6)) as string[]).map((x) => x.trim()).filter(Boolean);
    };
    const alt = (n: number, pt: number, lh = 1.16) => n * pt * PT * lh;
    const esc = (l: string[] | string, x: number, y: number, f: Papel, pt: number, cor: RGB, o: { al?: 'left' | 'center' | 'right'; lh?: number } = {}) => {
      const linhas = typeof l === 'string' ? [l] : l;
      const lh = o.lh ?? 1.16;
      usar(f, pt);
      if (!seco) doc.setTextColor(...cor);
      linhas.forEach((t, i) => {
        const by = y + pt * PT * (0.8 + (lh - 1) / 2) + i * pt * PT * lh;
        if (!girando) {
          const w = doc.getTextWidth(t);
          const x1 = o.al === 'center' ? x - w / 2 : o.al === 'right' ? x - w : x;
          if (x1 < 0 || x1 + w > W + 0.2 || by > H) fora.push(t);
        }
        if (!seco) doc.text(t, x, by, { align: o.al ?? 'left' });
      });
      return alt(linhas.length, pt, lh);
    };
    /** Maior letra (até `pt`) em que o texto cabe numa linha. */
    const ajuste = (t: string, f: Papel, pt: number, w: number, min = 6) => {
      const l = larg(t, f, pt);
      return l <= w ? pt : Math.max(min, (pt * w) / l);
    };
    const CA = (t: string) => (tema.caixaAlta ? t.toLocaleUpperCase('pt-BR') : t);
    const gasto = (x: number, y: number, w: number, h: number, qual: 'fundo' | 'destaque' | 'tinta') => {
      const id = `gasto:${qual}`;
      if (seco || !img[id]) return;
      doc.saveGraphicsState();
      doc.rect(x, y, w, h, null as unknown as string);
      doc.clip();
      doc.discardPath();
      for (let px = x; px < x + w; px += 60) for (let py = y; py < y + h; py += 30) imagem(id, px, py, 60, 30);
      doc.restoreGraphicsState();
    };
    const estrelinha = (cx: number, cy: number, r: number, c: RGB, pontas = 5, dentro = 0.4) => {
      if (seco) return;
      fill(c);
      const p = Array.from({ length: pontas * 2 }, (_, i) => {
        const q = -Math.PI / 2 + (i * Math.PI) / pontas;
        const R = i % 2 ? r * dentro : r;
        return [cx + R * Math.cos(q), cy + R * Math.sin(q)];
      });
      doc.lines(p.slice(1).map((v, i) => [v[0] - p[i][0], v[1] - p[i][1]]), p[0][0], p[0][1], [1, 1], 'F', true);
    };
    const desenharQr = (x: number, y: number, l: number) => {
      if (seco) return;
      caixa(x, y, l, l, BRANCO, 1.2);
      const n = qr.length;
      if (!n) return;
      const q = (l * 0.88) / n;
      fill([16, 14, 13]);
      qr.forEach((r, i) => r.forEach((on, j) => on && doc.rect(x + l * 0.06 + j * q, y + l * 0.06 + i * q, q + 0.02, q + 0.02, 'F')));
      doc.link(x, y, l, l, { url: semOrigem });
    };
    const logo = (x: number, y: number, w: number, h: number) => {
      const i = img.logo;
      if (!i) return false;
      if (i.alfa) return !!cabe('logo', x, y, w, h);
      const d = Math.min(w, h);
      const [cx, cy] = [x + w / 2, y + h / 2];
      if (seco) return true;
      fill(BRANCO);
      doc.circle(cx, cy, d / 2, 'F');
      doc.saveGraphicsState();
      doc.circle(cx, cy, d / 2 - 0.8, null as unknown as string);
      doc.clip();
      doc.discardPath();
      imagem('logo', cx - d / 2 + 0.8, cy - d / 2 + 0.8, d - 1.6, d - 1.6);
      doc.restoreGraphicsState();
      return true;
    };

    // ---------------------------------------------- tamanhos desta passada
    const k = cel ? 1.12 * s : s;
    const P = { tit: tema.pt.tit * (cel ? 0.95 : Math.max(k, 0.9)), nome: tema.pt.nome * k, desc: tema.pt.desc * k, preco: tema.pt.preco * k, simples: tema.pt.simples * k };
    const base: Cores = tema;

    /** Título comprido vira duas linhas em vez de letra miúda. */
    const linhasTit = (t: string, pt: number, w: number): { l: string[]; pt: number } => {
      const um = ajuste(t, 'tit', pt, w);
      const ps = t.split(' ');
      if (um >= pt * 0.72 || ps.length < 2) return { l: [t], pt: um };
      let m = { l: [t], pt: um };
      for (let n = 1; n < ps.length; n++) {
        const l = [ps.slice(0, n).join(' '), ps.slice(n).join(' ')];
        const q = Math.min(...l.map((x) => ajuste(x, 'tit', pt * 0.9, w)));
        if (q > m.pt) m = { l, pt: q };
      }
      return m;
    };
    // ---------------------------------------------- título de seção
    const titulo = (t0: string, x: number, y: number, w: number, C: Cores): number => {
      const t = M === 'kraft' ? CA(t0) : t0;
      if (M === 'pincelada') {
        // letra escura em pincelada clara: o pincel vai mais longe, para a ponta falhada não ficar embaixo da letra
        const troca = contraste(C.tit, tema.destaque) < 2.6;
        const pt = ajuste(t, 'tit', P.tit, troca ? (w - 6) * 0.82 : w - 6, 11);
        const tw = larg(t, 'tit', pt);
        const h = pt * PT * 1.42;
        if (!imagem('pincel', x - 5, y, troca ? tw * 1.28 + 19 : tw + 19, h)) caixa(x - 4, y, tw + 8, h, tema.destaque);
        esc(t, x, y + h * 0.12, 'tit', pt, troca ? letra(tema.destaque) : C.tit, { lh: 1.05 });
        return h + 2.4;
      }
      if (M === 'faroeste') {
        const e = 2.6;
        const pt = ajuste(t, 'tit', P.tit, w - 2 * e - 2.5, 11);
        const h = alt(1, pt, 1.1);
        estrelinha(x + e, y + h * 0.5, e, tema.destaque);
        esc(t, x + 2 * e + 2.2, y, 'tit', pt, C.tit, { lh: 1.1 });
        const fx = x + 2 * e + 2.2 + larg(t, 'tit', pt) + 2.5;
        if (fx < x + w - 3) {
          reta(fx, y + h * 0.46, x + w, y + h * 0.46, C.tit, 0.4);
          reta(fx, y + h * 0.46 + 0.95, x + w, y + h * 0.46 + 0.95, C.tit, 0.18);
        }
        return h + 2;
      }
      const pt = ajuste(t, 'tit', P.tit, w, 14);
      const h = alt(1, pt, 1);
      esc(t, x, y, 'tit', pt, C.tit, { lh: 1 });
      const tw = larg(t, 'tit', pt);
      gasto(x, y, tw, h, 'fundo');
      if (!seco) {
        draw(tema.destaque, 0.75);
        doc.setLineCap('round');
        doc.lines([[tw * 0.3, -0.9, tw * 0.6, 0.7, tw, -0.45]], x, y + h + 0.7, [1, 1], 'S');
        doc.setLineCap('butt');
      }
      return h + 3.2;
    };

    // ---------------------------------------------- linhas de produto
    const pontos = (x1: number, x2: number, y: number, c: RGB) => {
      if (x2 - x1 > 2.5) reta(x1, y, x2, y, c, 0.28, [0.28, 0.75]);
    };
    const larguraPreco = (i: ItemPdf, pt: number) => larg(i.preco, 'forte', pt) + (i.un ? larg(` / ${i.un}`, 'txt', pt * 0.68) : 0) + (i.antes ? larg(`${i.antes} `, 'txt', pt * 0.7) + 1 : 0);
    const escreverPreco = (i: ItemPdf, xd: number, y: number, pt: number, C: Cores, etiqueta: boolean) => {
      let x = xd - larguraPreco(i, pt);
      if (etiqueta) {
        const w = larg(i.preco, 'forte', pt) + (i.un ? larg(` / ${i.un}`, 'txt', pt * 0.68) : 0);
        const h = pt * PT * 1.3;
        const x1 = xd - w - 2.2;
        x -= 2.2;
        if (!seco) {
          fill(tema.destaque);
          doc.lines([[2, -h / 2], [w + 2.6, 0], [0, h], [-w - 2.6, 0]], x1 - 2.4, y + pt * PT * 0.5 + 0.1, [1, 1], 'F', true);
        }
      }
      const cor: RGB = etiqueta ? letra(tema.destaque) : C.preco;
      if (i.antes) {
        const w = larg(i.antes, 'txt', pt * 0.7);
        const oy = pt * PT * 0.24;
        esc(i.antes, x, y + oy, 'txt', pt * 0.7, C.suave, { lh: 1 });
        reta(x, y + oy + pt * PT * 0.4, x + w, y + oy + pt * PT * 0.4, C.suave, 0.25);
        x += larg(`${i.antes} `, 'txt', pt * 0.7) + 1;
      }
      esc(i.preco, x, y, 'forte', pt, cor, { lh: 1 });
      if (i.un) esc(` / ${i.un}`, x + larg(i.preco, 'forte', pt), y + pt * PT * 0.26, 'txt', pt * 0.68, etiqueta ? cor : C.suave, { lh: 1 });
    };
    const comRisco = M !== 'lousa';
    const linha = (i: ItemPdf, x: number, y: number, w: number, C: Cores, compacto: boolean, mini: number): number => {
      const ptN = compacto ? P.simples : P.nome;
      const ptP = compacto ? P.simples * 1.04 : P.preco;
      const etq = M === 'faroeste' && !compacto;
      const temMini = mini > 0 && !!img[`p:${i.id}`];
      const tx = x + (temMini ? mini + 3 : 0);
      const lw = w - (temMini ? mini + 3 : 0);
      const pw = larguraPreco(i, ptP) + (etq ? 5 : 0);
      const nome = quebrar(CA2(i.nome), 'nome', ptN, lw - pw - 3);
      const desc = i.desc ? quebrar(i.desc, 'txt', P.desc, lw) : [];
      const hs = i.selo ? alt(1, P.desc * 0.92, 1.15) : 0;
      const hT = hs + alt(nome.length, ptN, 1.08) + (desc.length ? alt(desc.length, P.desc, 1.15) + 0.6 : 0);
      const h = Math.max(hT, temMini ? mini : 0);
      if (temMini) {
        caixa(x, y, mini, mini, BRANCO);
        cobre(`p:${i.id}`, x + 0.8, y + 0.8, mini - 1.6, mini - 1.6);
      }
      let ty = y + (temMini ? Math.max(0, (mini - hT) / 2) : 0);
      if (i.selo) ty += esc(i.selo, tx, ty, 'forte', P.desc * 0.92, realce, { lh: 1.15 });
      escreverPreco(i, x + w, ty + (ptN - ptP) * PT * 0.42, ptP, C, etq);
      esc(nome, tx, ty, 'nome', ptN, C.tinta, { lh: 1.08 });
      if (!comRisco || M === 'faroeste' && compacto || M === 'pincelada' && compacto) {
        const nw = larg(nome[0], 'nome', ptN);
        if (nome.length === 1) pontos(tx + nw + 1.4, x + w - pw - 1.4, ty + ptN * PT * 0.86, mix(C.tinta, tema.fundo, 0.45));
      }
      ty += alt(nome.length, ptN, 1.08);
      if (desc.length) esc(desc, tx, ty + 0.6, 'txt', P.desc, C.suave, { lh: 1.15 });
      escritos.push(i.id);
      return h;
    };
    const CA2 = (t: string) => (M === 'kraft' || M === 'pincelada' ? t.toLocaleUpperCase('pt-BR') : t);
    const vaoItem = (compacto: boolean) => (compacto ? (M === 'kraft' ? 3.6 : 2) : comRisco ? 3.6 : 2.9) * (cel ? 1.1 : 0.55 + 0.45 * s) * (vao > 11 ? 1.18 : 1);
    const lista = (itens: ItemPdf[], x: number, y0: number, w: number, C: Cores, compacto: boolean, mini = 0): number => {
      let y = y0;
      itens.forEach((i, n) => {
        if (n) {
          const v = vaoItem(compacto) * (mini ? 1.25 : 1);
          if (comRisco && !(compacto && M !== 'kraft')) reta(x, y + v / 2, x + w, y + v / 2, C.linha, 0.2, M === 'faroeste' ? [1.1, 0.8] : undefined);
          y += v;
        }
        y += linha(i, x, y, w, C, compacto, mini);
      });
      return y - y0;
    };
    const tabela = (b: Extract<Bloco, { tipo: 'tabela' }>, x: number, y0: number, w: number, C: Cores): number => {
      const n = b.colunas.length;
      const ptP = P.preco * (n > 3 ? 0.82 : 0.92);
      const ptS = P.desc * 0.86;
      const minP = Math.max(...b.linhas.flatMap((l) => l.precos.map((p) => larg(p, 'forte', ptP)))) + 1.8;
      const cw = Math.max(minP, Math.min((w * 0.62) / n, 24));
      const nw = w - cw * n - 1.5;
      let y = y0;
      if (b.nota) y += esc(quebrar(b.nota, 'forte', P.desc, w), x, y, 'forte', P.desc, C.tinta) + 1.6;
      const cab = b.colunas.map((c) => ({ n: quebrar(c.nome, 'forte', P.desc * 0.96, cw), s: c.sub ? quebrar(c.sub, 'txt', ptS, cw - 0.8) : [] }));
      const hc = Math.max(...cab.map((c) => alt(c.n.length, P.desc * 0.96) + alt(c.s.length, ptS, 1.1)));
      cab.forEach((c, i) => {
        const cx = x + w - cw * (n - i) + cw / 2;
        const h1 = esc(c.n, cx, y, 'forte', P.desc * 0.96, C.tinta, { al: 'center' });
        esc(c.s, cx, y + h1, 'txt', ptS, C.suave, { al: 'center', lh: 1.1 });
      });
      y += hc + 1.6;
      for (const l of b.linhas) {
        const v = vaoItem(false) / 2;
        reta(x, y, x + w, y, C.linha, 0.2);
        const maior = l.nome.split(' ').reduce((m, p) => (p.length > m.length ? p : m), '');
        const ptN = ajuste(CA2(maior), 'nome', P.nome * 0.94, nw, 7);
        const nome = quebrar(CA2(l.nome.charAt(0).toLocaleUpperCase('pt-BR') + l.nome.slice(1)), 'nome', ptN, nw);
        const sub = l.sub ? quebrar(l.sub, 'txt', P.desc * 0.95, nw) : [];
        const hl = alt(nome.length, ptN, 1.05) + (sub.length ? alt(sub.length, P.desc * 0.95, 1.1) + 0.3 : 0);
        const h1 = esc(nome, x, y + v, 'nome', ptN, C.tinta, { lh: 1.05 });
        if (sub.length) esc(sub, x, y + v + h1 + 0.3, 'txt', P.desc * 0.95, C.suave, { lh: 1.1 });
        l.precos.forEach((p, i) => esc(p, x + w - cw * (n - i) + cw / 2, y + v + (hl - ptP * PT) / 2, 'forte', ptP, C.preco, { al: 'center', lh: 1 }));
        escritos.push(...l.ids);
        y += hl + 2 * v;
      }
      return y - y0;
    };
    const corpo = (b: Bloco, x: number, y: number, w: number, C: Cores): number => {
      if (b.tipo === 'tabela') return tabela(b, x, y, w, C);
      const compacto = b.tipo === 'adicionais' || b.itens.every((i) => !i.desc);
      const mini = cel && op.fotos && M !== 'kraft' && b.tipo === 'lista' && !compacto ? 23 * s : 0;
      if (b.tipo === 'adicionais' && b.itens.length > 3) {
        const meio = (w - 6) / 2;
        if (b.itens.every((i) => larg(CA2(i.nome), 'nome', P.simples) + larguraPreco(i, P.simples * 1.04) + 3.5 <= meio)) {
          const n = Math.ceil(b.itens.length / 2);
          return Math.max(lista(b.itens.slice(0, n), x, y, meio, C, true), lista(b.itens.slice(n), x + meio + 6, y, meio, C, true));
        }
      }
      return lista(b.itens, x, y, w, C, compacto, mini);
    };

    // ---------------------------------------------- blocos (com a moldura de cada modelo)
    const bloco = (b: Bloco, x: number, y: number, w: number): number => {
      // mede antes de pintar a moldura: ela fica atrás do texto
      const medir = (f: () => number) => {
        if (seco) return f();
        const n = escritos.length;
        const f0 = fora.length;
        const m = medidor(f);
        escritos.length = n;
        fora.length = f0;
        return m;
      };
      if (M === 'kraft') {
        const pad = 4.6;
        if (b.tipo === 'tabela') {
          const L = letra(tema.destaque);
          const C: Cores = { tinta: L, suave: L, preco: L, linha: mix(tema.destaque, L, 0.45), tit: L };
          const t = CA(b.titulo);
          const pt = ajuste(t, 'tit', P.tit * 1.3, w - 2 * pad, 14);
          const ht = alt(1, pt, 1);
          const hc = medir(() => corpo(b, x + pad, y, w - 2 * pad, C));
          const h = pad + ht + 1.6 + hc + pad - 1;
          caixa(x, y, w, h, tema.destaque);
          contorno(x + 1.4, y + 1.4, w - 2.8, h - 2.8, C.tinta, 0.35);
          esc(t, x + w / 2, y + pad, 'tit', pt, C.tit, { al: 'center', lh: 1 });
          const tw = larg(t, 'tit', pt);
          gasto(x + w / 2 - tw / 2, y + pad, tw, ht, 'destaque');
          corpo(b, x + pad, y + pad + ht + 1.6, w - 2 * pad, C);
          return h;
        }
        const t = CA(b.titulo);
        const compacto = b.tipo === 'adicionais' || b.itens.every((i) => !i.desc);
        const tarja = 13;
        const hv = compacto ? medir(() => corpo(b, x, y, w - tarja - 2 * pad - 1, base)) + 2 * pad : 0;
        const ptV = compacto ? ajuste(t, 'tit', P.tit * 0.95, hv - 7, 5) : 0;
        const cor = b.tipo === 'adicionais' ? tema.destaque : tema.tinta;
        const moldura = (h: number) => {
          contorno(x, y, w, h, cor, 0.85, 1.4);
          contorno(x + 1.3, y + 1.3, w - 2.6, h - 2.6, cor, 0.22, 0.7);
        };
        if (compacto && ptV >= P.tit * 0.55) {
          moldura(hv);
          caixa(x + 2, y + 2, tarja, hv - 4, cor);
          if (!seco) {
            usar('tit', ptV);
            doc.setTextColor(...letra(cor));
            doc.text(t, x + 2 + tarja / 2 + ptV * PT * 0.35, y + hv / 2 + larg(t, 'tit', ptV) / 2, { angle: 90 });
            gasto(x + 2, y + 2, tarja, hv - 4, b.tipo === 'adicionais' ? 'destaque' : 'tinta');
          }
          corpo(b, x + tarja + pad + 1, y + pad, w - tarja - 2 * pad - 1, base);
          return hv;
        }
        const comDesenho = !!reserva && y === reserva.y && x === reserva.x;
        const { l: lt, pt } = linhasTit(t, P.tit, w - 2 * pad - 8 - (comDesenho ? 36 : 0));
        const ht = pt * PT * (0.28 + lt.length);
        const hc = medir(() => corpo(b, x + pad, y, w - 2 * pad, base));
        const folgaDes = comDesenho ? Math.max(0, 23 - ht) : 0;
        const h = pad - 0.6 + ht + 3 + folgaDes + hc + pad;
        moldura(h);
        const tw = Math.max(...lt.map((q) => larg(q, 'tit', pt)));
        caixa(x + pad - 1, y + pad - 0.6, tw + 8, ht, tema.destaque);
        esc(lt, x + pad + 3, y + pad - 0.6 + (ht - alt(lt.length, pt, 1)) / 2 + pt * PT * 0.06, 'tit', pt, letra(tema.destaque), { lh: 1 });
        gasto(x + pad - 1, y + pad - 0.6, tw + 8, ht, 'destaque');
        corpo(b, x + pad, y + pad - 0.6 + ht + 3 + folgaDes, w - 2 * pad, base);
        if (comDesenho) cabe('gravura', x + w - 40, y - 8, 39, 33);
        return h;
      }
      if (M === 'pincelada' && b.tipo === 'tabela') {
        const pad = 5;
        const pt = ajuste(b.titulo, 'tit', P.tit, w - 16, 13);
        const meio = pt * PT * 0.8;
        const hc = medir(() => corpo(b, x + pad, y, w - 2 * pad, base));
        const h = meio + pt * PT * 0.95 + hc + pad;
        contorno(x, y + meio, w, h - meio, tema.tinta, 0.45);
        contorno(x + 1.2, y + meio + 1.2, w - 2.4, h - meio - 2.4, tema.tinta, 0.18);
        titulo(b.titulo, x + pad, y, w - 2 * pad, base);
        corpo(b, x + pad, y + meio + pt * PT * 0.95, w - 2 * pad, base);
        return h;
      }
      const ht = titulo(b.titulo, x, y, w, base);
      return ht + corpo(b, x, y + ht, w, base);
    };
    /** Roda um desenho só para medir, mesmo na passada de verdade. */
    const medidor = (f: () => number) => {
      const antes = seco;
      seco = true;
      const h = f();
      seco = antes;
      return h;
    };
    const altura = (f: () => number) => {
      const n = escritos.length;
      const f0 = fora.length;
      const h = medidor(f);
      escritos.length = n;
      fora.length = f0;
      return h;
    };
    /** Kraft: espaço do desenho que entra por cima da primeira caixa. */
    let reserva = null as { x: number; y: number } | null;

    // ---------------------------------------------- páginas
    const pintar = () => {
      caixa(0, 0, W, H, tema.fundo);
      if (tema.textura === 'estampa') {
        if (img.estampa) for (let py = 0; py < H; py += 70.4) for (let px = 0; px < W; px += 88) imagem('estampa', px, py, 88, 70.4);
      } else if (tema.textura) cobre('fundo', 0, 0, W, H);
      if (M === 'faroeste') {
        const m = cel ? 4 : 6;
        contorno(m, m, W - 2 * m, H - 2 * m, tema.tinta, 0.9);
        contorno(m + 1.3, m + 1.3, W - 2 * m - 2.6, H - 2 * m - 2.6, tema.tinta, 0.25);
      }
    };
    const novaFolha = () => {
      if (paginas && !seco) doc.addPage([W, H], 'portrait');
      paginas++;
      pintar();
    };
    const mg = cel ? (M === 'faroeste' ? 8.5 : 7) : M === 'faroeste' ? 13.5 : M === 'kraft' ? 9 : 11;
    const fim = cel ? H - 11 - (M === 'faroeste' ? 2 : 0) : H - (M === 'faroeste' ? 31 : 27);
    const larguraCol = cel ? W - 2 * mg : (W - 2 * mg - (M === 'kraft' ? 6 : 9)) / 2;
    interface Col { x: number; w: number; y: number; topo: number }
    let cols: Col[] = [];
    const colunas = (ys: number[]) => {
      cols = (cel ? [0] : [0, 1]).map((n) => ({ x: mg + n * (W - 2 * mg - larguraCol), w: larguraCol, y: ys[n] ?? ys[0], topo: ys[n] ?? ys[0] }));
    };

    const moldurada = (id: string, x: number, y: number, w: number, h: number, item: ItemPdf | null, graus = 0) =>
      girar(graus, x + w / 2, y + h / 2, () => {
        if (!seco) {
          doc.saveGraphicsState();
          doc.setGState(doc.GState({ opacity: 0.28 }));
          caixa(x + 0.8, y + 1.4, w, h, [0, 0, 0]);
          doc.restoreGraphicsState();
        }
        const pt = 13.5;
        const nome = item ? quebrar(item.nome, 'forte', pt, w - 8 - larguraPreco(item, pt)) : [];
        const hl = item ? alt(nome.length, pt, 1.08) + 3.4 : 1.5;
        caixa(x, y, w, h, BRANCO);
        cobre(id, x + 1.5, y + 1.5, w - 3, h - 1.5 - hl);
        if (item) {
          const C: Cores = { tinta: [29, 33, 38], suave: [90, 90, 90], preco: [179, 38, 26], linha: [0, 0, 0], tit: [0, 0, 0] };
          esc(nome, x + 3, y + h - hl + 1.5, 'forte', pt, C.tinta, { lh: 1.08 });
          escreverPreco(item, x + w - 3, y + h - hl + 1.6, pt, C, false);
        }
      });
    const precoGrande = (i: ItemPdf, x: number, y: number, pt: number, cor: RGB, al: 'left' | 'center' = 'left') => {
      const ps = pt * 0.46;
      const w = larg('R$ ', 'forte', ps) + larg(i.preco, 'forte', pt) + (i.un ? larg(` / ${i.un}`, 'txt', ps) : 0);
      const x0 = al === 'center' ? x - w / 2 : x;
      esc('R$ ', x0, y + pt * PT * 0.1, 'forte', ps, cor, { lh: 1 });
      esc(i.preco, x0 + larg('R$ ', 'forte', ps), y, 'forte', pt, cor, { lh: 1 });
      if (i.un) esc(` / ${i.un}`, x0 + larg('R$ ', 'forte', ps) + larg(i.preco, 'forte', pt), y + pt * PT * 0.42, 'txt', ps, cor, { lh: 1 });
      return alt(1, pt, 1);
    };
    /** Texto em arco para o carimbo. */
    const arco = (t: string, cx: number, cy: number, r: number, pt: number, baixo: boolean) => {
      if (seco) return;
      usar('tit', pt);
      doc.setTextColor(...tema.tinta);
      const esp = 0.28;
      const ws = [...t].map((c) => doc.getTextWidth(c) + esp);
      let ang = (-ws.reduce((x, y) => x + y, 0) / 2) / r;
      [...t].forEach((c, i) => {
        const q = ang + ws[i] / 2 / r;
        ang += ws[i] / r;
        const px = cx + r * Math.sin(q);
        const py = baixo ? cy + r * Math.cos(q) : cy - r * Math.cos(q);
        const g = baixo ? q : -q;
        // a letra é escrita a partir do canto esquerdo: recua meia largura na direção dela
        doc.text(c, px - ((ws[i] - esp) / 2) * Math.cos(q), baixo ? py + ((ws[i] - esp) / 2) * Math.sin(q) : py - ((ws[i] - esp) / 2) * Math.sin(q), { angle: (g * 180) / Math.PI });
      });
    };
    const carimbo = (x: number, y: number, d: number) => {
      const [cx, cy] = [x + d / 2, y + d / 2];
      if (!seco) {
        draw(tema.tinta, 0.65);
        doc.circle(cx, cy, d / 2 - 0.4, 'S');
        draw(tema.tinta, 0.25);
        doc.circle(cx, cy, d / 2 - 1.4, 'S');
        doc.circle(cx, cy, d / 2 - 6, 'S');
      }
      const r = d / 2 - 4.7;
      const cima = CA(T(loja.nome));
      const ptC = Math.min(10.5, (10.5 * r * 2.7) / Math.max(1, larg(cima, 'tit', 10.5) + cima.length * 0.28));
      arco(cima, cx, cy, r, ptC, false);
      const em = CA(T(loja.endereco && loja.endereco.length <= 26 ? loja.endereco : insta));
      if (em) arco(em, cx, cy, d / 2 - 2.3, Math.min(9, (9 * r * 2.1) / Math.max(1, larg(em, 'tit', 9) + em.length * 0.28)), true);
      if (!cabe('gravura', cx - d * 0.25, cy - d * 0.23, d * 0.5, d * 0.46)) logo(cx - d * 0.25, cy - d * 0.25, d * 0.5, d * 0.5);
    };
    const cartaz = (x: number, y: number, w: number): number => {
      if (!heroi) return 0;
      const LETRA_CARTAZ: RGB = [36, 23, 17];
      const corPreco = contraste(tema.destaque, [248, 236, 200]) >= 3 ? tema.destaque : LETRA_CARTAZ;
      const pad = 6;
      const dentro = w - 2 * pad;
      const ptT = ajuste('Procurado', 'cap', cel ? 34 : 34, dentro - 4);
      const frase = T(op.frase ?? 'por ser gostoso demais');
      const lf = frase ? quebrar(frase, 'forte', 12, dentro) : [];
      const hf = op.fotos && img.destaque ? w * (cel ? 0.58 : 0.4 + 0.2 * Math.min(1, s)) : 0;
      const nome = quebrar(heroi.nome, 'cap', ajuste(heroi.nome.split(' ').reduce((m, p) => (p.length > m.length ? p : m), ''), 'cap', 20, dentro), dentro);
      const ptN = ajuste(heroi.nome.split(' ').reduce((m, p) => (p.length > m.length ? p : m), ''), 'cap', 20, dentro);
      const desc = heroi.desc ? quebrar(heroi.desc, 'txt', 11.6, dentro) : [];
      const h = 7 + alt(1, ptT, 1) + 1 + alt(lf.length, 12) + 2.4 + hf + (hf ? 3 : 0) + alt(nome.length, ptN, 1.05) + 1.4 + alt(desc.length, 11.6) + 2.4 + alt(1, 27, 1) + 5.5;
      girar(cel ? 1.2 : 1.6, x + w / 2, y + h / 2, () => {
        if (!seco) {
          doc.saveGraphicsState();
          doc.setGState(doc.GState({ opacity: 0.25 }));
          caixa(x + 1, y + 1.6, w, h, [0, 0, 0]);
          doc.restoreGraphicsState();
          caixa(x, y, w, h, [248, 236, 200]);
          for (const px of [x + 4.5, x + w - 4.5]) {
            fill([70, 66, 62]);
            doc.circle(px, y + 4.5, 1.4, 'F');
            fill([160, 156, 150]);
            doc.circle(px - 0.35, y + 4.1, 0.5, 'F');
          }
        }
        let ty = y + 7;
        ty += esc('Procurado', x + w / 2, ty, 'cap', ptT, LETRA_CARTAZ, { al: 'center', lh: 1 }) + 1;
        ty += esc(lf, x + w / 2, ty, 'forte', 12, LETRA_CARTAZ, { al: 'center' }) + 2.4;
        if (hf) {
          caixa(x + pad, ty, dentro, hf, [221, 187, 114]);
          if (img.destaque!.alfa) cabe('destaque', x + pad + 2, ty + 1.5, dentro - 4, hf - 2.5, true);
          else cobre('destaque', x + pad, ty, dentro, hf);
          contorno(x + pad, ty, dentro, hf, LETRA_CARTAZ, 0.7);
          ty += hf + 3;
        }
        ty += esc(nome, x + w / 2, ty, 'cap', ptN, LETRA_CARTAZ, { al: 'center', lh: 1.05 }) + 1.4;
        ty += esc(desc, x + w / 2, ty, 'txt', 11.6, LETRA_CARTAZ, { al: 'center' }) + 2.4;
        const ptP = 27;
        const pr = `R$ ${heroi.preco}${heroi.un ? ` / ${heroi.un}` : ''}`;
        esc(pr, x + w / 2, ty, 'cap', ajuste(pr, 'cap', ptP, dentro), corPreco, { al: 'center', lh: 1 });
      });
      return h;
    };
    /** "Burguer do" pequeno e "Xerife" enorme. */
    const nomeGigante = (t: string, x: number, y: number, w: number, max: number, al: 'left' | 'center' = 'left') => {
      const ps = t.split(' ');
      const fimN = ps.length > 1 ? ps.pop()! : '';
      const ini = fimN ? ps.join(' ') : t;
      const p1 = fimN ? Math.min(max * 0.4, ajuste(ini, 'cap', max * 0.4, w, 12)) : ajuste(ini, 'cap', max, w, 14);
      const xx = al === 'center' ? x + w / 2 : x;
      let h = 0;
      const l1 = quebrar(ini, 'cap', p1, w);
      h += esc(l1, xx, y, 'cap', p1, tema.tinta, { al, lh: 1.05 });
      if (fimN) h += esc(fimN, xx, y + h - 1, 'cap', ajuste(fimN, 'cap', max, w, 14), tema.tinta, { al, lh: 1.02 });
      return h;
    };

    // ---------------------------------------------- abertura de cada modelo
    const frase = slogan;
    const fotosExtra = ['f1', 'f2'].filter((x) => img[x]);
    const botao = (t: string, url: string, x: number, y: number, w: number, h: number, cor: RGB, tinta: RGB) => {
      const canto = M === 'kraft' || M === 'faroeste' ? 0.8 : 2.4;
      caixa(x, y, w, h, cor, canto);
      if (contraste(cor, tema.fundo) < 1.3) contorno(x, y, w, h, tema.tinta, 0.4, canto);
      const f: Papel = M === 'lousa' ? 'forte' : 'tit';
      const pt = ajuste(t, f, 17, w - 8);
      esc(t, x + w / 2, y + (h - pt * PT) / 2 + (f === 'tit' && M === 'kraft' ? 0.5 : 0), f, pt, tinta, { al: 'center', lh: 1 });
      if (!seco) doc.link(x, y, w, h, { url });
    };
    const corBotao: [RGB, RGB] = [tema.destaque, letra(tema.destaque)];

    const aberturaA4 = () => {
      const temHeroi = op.fotos && !!img.destaque && !!heroi;
      if (M === 'pincelada') {
        const hh = 112;
        girar(11, 125, 60, () => imagem('pincel-grande', 30, 20, 205, 72));
        logo(11, 9, 34, 34);
        if (heroi) {
          const alfa = !!img.destaque?.alfa;
          const wT = temHeroi ? (alfa ? 78 : 90) : 188;
          const temLogo = !!img.logo;
          let y = temLogo ? 56 : 30;
          if (temHeroi) {
            if (alfa) cabe('destaque', 80, 12, 126, 100);
            else moldurada('destaque', 112, 16, 82, 86, null, -3);
          }
          y += nomeGigante(heroi.nome, 11, y, wT, 80) + 1;
          const hp = precoGrande(heroi, 11, y, 38, tema.tinta);
          const dx = 11 + larg('R$ ', 'forte', 17.5) + larg(heroi.preco, 'forte', 38) + (heroi.un ? larg(` / ${heroi.un}`, 'txt', 17.5) : 0) + 5;
          const ld = quebrar(heroi.desc, 'txt', 12, Math.max(28, wT + 11 - dx + (alfa ? 4 : 0)));
          const hd = esc(ld, dx, y, 'txt', 12, tema.tinta);
          return [Math.max(y + Math.max(hp, hd) + 5, temHeroi ? hh : 0), Math.max(y + Math.max(hp, hd) + 5, temHeroi ? hh + 4 : 0)];
        }
        return [50];
      }
      if (M === 'faroeste') {
        logo(14, 12, 36, 36);
        const x = img.logo ? 54 : 14;
        const w = W - 14 - x;
        const pt = ajuste(tituloCapa, 'cap', 72, w - 4);
        const h = esc(tituloCapa, x + w / 2, 15 + (72 - pt) * PT * 0.4, 'cap', pt, realce, { al: 'center', lh: 1 });
        if (frase) {
          const l = quebrar(frase, 'forte', 14.5, w - 16);
          esc(l, x + w / 2, 15 + h + 2.5, 'forte', 14.5, tema.tinta, { al: 'center' });
          if (l.length === 1) {
            const lw = larg(l[0], 'forte', 14.5) / 2 + 4.5;
            estrelinha(x + w / 2 - lw, 15 + h + 5.2, 2, tema.destaque);
            estrelinha(x + w / 2 + lw, 15 + h + 5.2, 2, tema.destaque);
          }
        }
        const y = 54;
        const hc = heroi ? cartaz(mg, y + 1, larguraCol - 5) + 9 : 0;
        return [y + hc, y];
      }
      if (M === 'kraft') {
        logo(9, 8, 37, 37);
        if (!some('carimbo')) carimbo(W - 9 - 37, 8, 37);
        const [x1, x2] = [img.logo ? 50 : 9, some('carimbo') ? W - 9 : W - 50];
        reta(x1, 10.5, x2, 10.5, tema.tinta, 0.9);
        reta(x1, 11.8, x2, 11.8, tema.tinta, 0.25);
        const t = tituloCapa.toLocaleUpperCase('pt-BR');
        const pt = ajuste(t, 'cap', 74, x2 - x1 - 4);
        esc(t, (x1 + x2) / 2, 26.5 - (pt * PT) / 2 + 1.5, 'cap', pt, tema.tinta, { al: 'center', lh: 1 });
        gasto(x1, 13, x2 - x1, 28, 'fundo');
        reta(x1, 42, x2, 42, tema.tinta, 0.25);
        reta(x1, 43.3, x2, 43.3, tema.tinta, 0.9);
        if (img.gravura) reserva = { x: mg, y: 54 };
        return [54, 54];
      }
      // lousa
      logo(11, 9, 36, 36);
      const x = img.logo ? 52 : 11;
      const lim = fotosExtra.length === 2 ? 122 : W - 11;
      const pt = ajuste(tituloCapa, 'cap', 48, lim - x - 2);
      const h = esc(tituloCapa, x, 9, 'cap', pt, tema.tinta, { lh: 1.2 });
      if (frase) esc(quebrar(frase, 'tit', 16.5, lim - x), x + 1, 9 + h + 1, 'tit', 16.5, tema.slogan, { lh: 1.05 });
      if (fotosExtra.length === 2) {
        moldurada('f1', 125, 8, 37, 37, null, 2);
        moldurada('f2', 162, 10, 37, 37, null, -2.5);
      }
      if (temHeroi) {
        const wF = larguraCol;
        moldurada('destaque', W - mg - wF, 52, wF, 88 * Math.min(1, s + 0.06), heroi);
        return [50, 52 + 88 * Math.min(1, s + 0.06) + 7];
      }
      return [50, 50];
    };

    const capaCelular = () => {
      const temHeroi = op.fotos && !!img.destaque && !!heroi;
      const by = H - 26;
      const pedir = () => botao(textoBotao || `Pedir pelo ${palavra.toLowerCase()}`, op.link, 15, by, W - 30, 14, ...corBotao);
      if (M === 'pincelada') {
        girar(14, W / 2, 105, () => imagem('pincel-grande', -8, 72, 125, 62));
        logo(34, 6, 40, 38);
        if (heroi) {
          let y = img.logo ? 46 : 20;
          y += nomeGigante(heroi.nome, 6, y, W - 12, 66, 'center') + 1;
          const ld = quebrar(heroi.desc, 'txt', 13, W - 18);
          const hd = alt(ld.length, 13);
          const livre = by - 5 - hd - 3 - 14 - y;
          if (temHeroi) {
            if (img.destaque!.alfa) cabe('destaque', 4, y, W - 8, livre);
            else moldurada('destaque', W / 2 - Math.min(livre, 84) / 2, y + 2, Math.min(livre, 84), livre - 4, null, -2);
          }
          const yp = by - 5 - hd - 3 - 13;
          precoGrande(heroi, W / 2, yp, 36, tema.tinta, 'center');
          esc(ld, W / 2, yp + 15, 'txt', 13, tema.tinta, { al: 'center' });
        }
        return pedir();
      }
      if (M === 'faroeste') {
        logo(W / 2 - 14, 7.5, 28, 26);
        const y = img.logo ? 35 : 14;
        const pt = ajuste(tituloCapa, 'cap', 38, W - 24);
        const h = esc(tituloCapa, W / 2, y, 'cap', pt, realce, { al: 'center', lh: 1 });
        const hc = altura(() => cartaz(16, 0, W - 32));
        const livre = by - 4 - (y + h + 4);
        if (heroi && hc <= livre) cartaz(16, y + h + 4 + (livre - hc) / 2, W - 32);
        else if (heroi) {
          // cartaz grande demais para a sobra: entra mais estreito
          let w = W - 32;
          while (w > 52 && altura(() => cartaz((W - w) / 2, 0, w)) > livre) w -= 3;
          const h2 = altura(() => cartaz((W - w) / 2, 0, w));
          cartaz((W - w) / 2, y + h + 4 + Math.max(0, (livre - h2) / 2), w);
        }
        return pedir();
      }
      if (M === 'kraft') {
        logo(W / 2 - 20, 7, 40, 37);
        const y = img.logo ? 48 : 14;
        reta(9, y, W - 9, y, tema.tinta, 0.8);
        const t = tituloCapa.toLocaleUpperCase('pt-BR');
        const pt = ajuste(t, 'cap', 60, W - 24);
        const h = esc(t, W / 2, y + 2.5, 'cap', pt, tema.tinta, { al: 'center', lh: 1.02 });
        gasto(9, y + 2, W - 18, h, 'fundo');
        reta(9, y + h + 3.5, W - 9, y + h + 3.5, tema.tinta, 0.8);
        if (heroi) {
          const y1 = y + h + 7;
          const pn = ajuste(CA(heroi.nome), 'tit', 34, W - 20, 18);
          const nome = quebrar(CA(heroi.nome), 'tit', pn, W - 20);
          const ld = quebrar(heroi.desc, 'txt', 13, W - 24);
          const hb = alt(nome.length, pn, 1) + 1.5 + alt(ld.length, 13) + 2 + 12;
          const livre = by - 5 - hb - y1;
          cabe('gravura', 12, y1, W - 24, livre - 2);
          let ty = by - 5 - hb + 1;
          ty += esc(nome, W / 2, ty, 'tit', pn, tema.tinta, { al: 'center', lh: 1 }) + 1.5;
          ty += esc(ld, W / 2, ty, 'txt', 13, tema.tinta, { al: 'center' }) + 2;
          precoGrande(heroi, W / 2, ty, 32, realce, 'center');
        }
        return pedir();
      }
      logo(W / 2 - 20, 7, 40, 38);
      let y = img.logo ? 47 : 20;
      const pt = ajuste(tituloCapa, 'cap', 46, W - 20);
      y += esc(tituloCapa, W / 2, y, 'cap', pt, tema.tinta, { al: 'center', lh: 1.2 }) + 0.5;
      if (frase) y += esc(quebrar(frase, 'tit', 16, W - 20), W / 2, y, 'tit', 16, tema.slogan, { al: 'center', lh: 1.05 }) + 4;
      if (temHeroi) moldurada('destaque', 13, y, W - 26, by - 6 - y, heroi, 1.2);
      pedir();
    };

    // ---------------------------------------------- distribuição
    /** Sobrou espaço no pé da coluna: entra uma foto (ou desenho) de outro produto, com nome e preço. */
    const cand = (M === 'lousa' && !cel ? ['f3'] : ['f3', 'f1', 'f2']).filter((f) => img[M === 'kraft' ? `g:${f}` : f]);
    let espacoVago = false;
    const enfeitar = () => {
      if (!op.fotos) return;
      for (const c of cols) {
        const livre = fim - c.y - vao;
        if (livre < (cel ? 46 : 38)) continue;
        if (!cand.length) {
          espacoVago = true;
          continue;
        }
        const f = cand.shift()!;
        if (M === 'kraft') cabe(`g:${f}`, c.x + 4, c.y + vao * 0.8, c.w - 8, Math.min(livre - 1, 66));
        else {
          const h = Math.min(livre - 2, cel ? 78 : 66);
          // foto pequena não é esticada: passa de uns 110 pontos por polegada, fica borrada
          const w = Math.min(c.w - (cel ? 6 : 2), h * 1.25, Math.max(44, img[f]!.w / 4.2));
          const it = itens3[f];
          if (it) moldurada(f, c.x + (c.w - w) / 2, c.y + vao * 0.8, w, Math.min(h, w * 0.95), it, M === 'lousa' ? 1.5 : -1.2);
        }
      }
    };
    const itens3: Record<string, ItemPdf | undefined> = Object.fromEntries(['f1', 'f2', 'f3'].map((f) => [f, extra(f)]));

    novaFolha();
    if (cel) {
      // sem produto em destaque não há capa: a logo abre a primeira página da lista
      if (heroi) {
        capaCelular();
        novaFolha();
        colunas([M === 'faroeste' ? 9.5 : 9]);
      } else {
        const com = logo(W / 2 - 17, M === 'faroeste' ? 9 : 7, 34, 28);
        colunas([com ? 40 : M === 'faroeste' ? 9.5 : 9]);
      }
    } else colunas(aberturaA4());

    const topoPagina = cel ? (M === 'faroeste' ? 9.5 : 9) : M === 'faroeste' ? 14 : 12;
    const outraPagina = () => {
      enfeitar();
      novaFolha();
      reserva = null;
      colunas([topoPagina, topoPagina]);
    };
    const partir = (b: Bloco, n: number): [Bloco, Bloco] =>
      b.tipo === 'tabela' ? [{ ...b, linhas: b.linhas.slice(0, n) }, { ...b, linhas: b.linhas.slice(n) }] : [{ ...b, itens: b.itens.slice(0, n) }, { ...b, itens: b.itens.slice(n) }];
    const tam = (b: Bloco) => (b.tipo === 'tabela' ? b.linhas.length : b.itens.length);

    /** alturas dos blocos e início das colunas: base para achar a divisão que deixa tudo numa folha só */
    const medidas = { inicio: cols.map((c) => c.y), alturas: [] as number[], fim };
    if (seco && !cel && !plano) medidas.alturas = blocos.map((b, i) => altura(() => bloco(b, cols[i ? 1 : 0].x, i ? 0 : cols[0].y, larguraCol)));
    for (const [ib, b0] of blocos.entries()) {
      let b: Bloco | null = b0;
      while (b) {
        const atual: Bloco = b;
        const ord = [...cols].sort((p, q) => p.y - q.y);
        const cabeEm = (c: Col, x: Bloco) => {
          const ini = c.y > c.topo ? c.y + vao : c.y;
          return ini + altura(() => bloco(x, c.x, ini, c.w)) <= fim;
        };
        const alvo = plano && paginas === 1 ? cols[plano[ib]] : undefined;
        const c = (alvo && cabeEm(alvo, atual) ? alvo : undefined) ?? ord.find((q) => cabeEm(q, atual));
        if (c) {
          const ini = c.y > c.topo ? c.y + vao : c.y;
          c.y = ini + bloco(atual, c.x, ini, c.w);
          b = null;
          continue;
        }
        // não coube inteiro: põe o que dá (nunca parte um produto no meio) e segue adiante
        const vazia = cols.every((q) => q.y === q.topo);
        const q = ord[0];
        let n = tam(atual) - 1;
        while (n > 0 && !cabeEm(q, partir(atual, n)[0])) n--;
        const vale = vazia ? n >= 1 : n >= (cel ? 2 : 3) && tam(atual) - n >= 2;
        if (vale) {
          const [p1, p2] = partir(atual, n);
          const ini = q.y > q.topo ? q.y + vao : q.y;
          partidos++;
          bloco(p1, q.x, ini, q.w);
          q.y = fim; // coluna cheia
          b = p2;
          if (cel) outraPagina();
        } else if (vazia) {
          // um produto sozinho maior que a página: não acontece na prática, mas nunca pode travar
          q.y = q.y + bloco(atual, q.x, q.y, q.w);
          b = null;
        } else outraPagina();
      }
    }

    // ---------------------------------------------- como pedir
    if (cel) {
      const lw = W - 2 * mg;
      const li = info.map((t) => quebrar(t, 'txt', 13, lw - 4));
      const hi = li.reduce((x, l) => x + alt(l.length, 13) + 1, 0);
      const zap = loja.whatsapp ? `https://wa.me/${loja.whatsapp}` : '';
      const alturaCom = (l: number) => 14 + l + 5 + 15 + (zap ? 15 : 0) + hi + 1;
      let c = cols[0];
      const lq = c.y + 9 + alturaCom(38) > fim && c.y + 9 + alturaCom(29) <= fim ? 29 : 38;
      if (c.y + 9 + alturaCom(lq) > fim) {
        outraPagina();
        c = cols[0];
      }
      let y = c.y > c.topo ? c.y + 9 : c.y + 6;
      y += titulo('Faça o seu pedido', mg + (M === 'pincelada' ? 1 : 0), y, lw, base) + 2;
      desenharQr((W - lq) / 2, y, lq);
      y += lq + 5;
      botao(`Abrir o ${palavra.toLowerCase()}`, op.link, mg, y, lw, 12.5, ...corBotao);
      y += 15;
      if (zap) {
        botao('Chamar no WhatsApp', zap, mg, y, lw, 12.5, tema.tinta, tema.fundo);
        y += 16;
      }
      for (const l of li) y += esc(l, W / 2, y, 'txt', 13, tema.tinta, { al: 'center' }) + 1;
      c.y = y;
      if (c.y < fim - 50 && paginas > 2) enfeitar();
    } else {
      // na folha: horário e condições entram na coluna mais folgada
      const pt = 11 * Math.max(s, 0.92);
      const extras = info.filter((t) => !/^(Entrega|Retirada|Só retirada)/.test(t) || /R\$|acima|mínimo/.test(t));
      const c0 = [...cols].sort((p, q) => p.y - q.y)[0];
      const li = extras.map((t) => quebrar(t, 'forte', pt, c0.w));
      const hi = li.reduce((x, l) => x + alt(l.length, pt) + 0.7, 0);
      let c = c0;
      if (li.length) {
        if (c.y + vao * 0.8 + hi > fim) {
          outraPagina();
          c = cols[0];
        }
        let y = c.y > c.topo ? c.y + vao * 0.8 : c.y;
        for (const l of li) y += esc(l, c.x, y, 'forte', pt, tema.tinta) + 0.7;
        c.y = y;
      }
      enfeitar();
    }

    // ---------------------------------------------- rodapé
    const data = `Preços de ${quando.toLocaleDateString('pt-BR')}, podem mudar.`;
    if (!seco)
      for (let p = 1; p <= paginas; p++) {
        doc.setPage(p);
        if (cel) {
          if (p === 1 && heroi) continue;
          const y = H - (M === 'faroeste' ? 10.5 : 8);
          esc(data, mg, y, 'txt', 9.5, tema.suave);
          esc(heroi ? `${p - 1} de ${paginas - 1}` : `${p} de ${paginas}`, W - mg, y, 'txt', 9.5, tema.suave, { al: 'right' });
          continue;
        }
        const partes = [fone, insta, loja.entrega?.ativa && loja.entrega.retirada ? 'Entrega ou retirada' : loja.entrega?.ativa ? 'Fazemos entrega' : loja.entrega?.retirada ? 'Retirada na loja' : ''].filter(Boolean);
        const zapPdf = op.formato === 'whats';
        const lq = zapPdf ? 46 : M === 'faroeste' ? 17 : 20;
        const m = M === 'kraft' ? 9 : M === 'faroeste' ? 14 : 11;
        const yq = H - (M === 'faroeste' ? 9 : 5) - lq;
        const faixa = M === 'lousa';
        const yb = M === 'faroeste' ? H - 27.5 : H - 25;
        if (faixa) caixa(0, H - 16, W, 16, tema.destaque);
        else reta(m, yb, W - m, yb, tema.tinta, M === 'pincelada' ? 0.2 : 0.4);
        const cor: RGB = faixa ? letra(tema.destaque) : tema.tinta;
        const lt = W - 2 * m - lq - 8;
        let pt = 15.5;
        while (pt > 8 && partes.reduce((x, t) => x + larg(t, 'forte', pt), 0) + (partes.length - 1) * 8 > lt) pt -= 0.5;
        const sobra = partes.length > 1 ? (lt - partes.reduce((x, t) => x + larg(t, 'forte', pt), 0)) / (partes.length - 1) : 0;
        const yt = faixa ? H - 13 : yb + 5.5;
        let x = m;
        for (const t of partes) {
          esc(t, x, yt, 'forte', pt, cor, { lh: 1 });
          // tocar no telefone ou no perfil abre a conversa e o Instagram
          const url = t === fone && loja.whatsapp ? `https://wa.me/${loja.whatsapp}` : t === insta ? loja.instagram : op.link;
          doc.link(x, yt - 1.5, larg(t, 'forte', pt), 8, { url });
          x += larg(t, 'forte', pt) + sobra;
        }
        esc(paginas > 1 ? `${data} Folha ${p} de ${paginas}.` : data, m, yt + pt * PT + 2, 'txt', 9, cor, { lh: 1 });
        if (zapPdf) {
          const hb = 13;
          const [cb, tb]: [RGB, RGB] = faixa ? [letra(tema.destaque), tema.destaque] : corBotao;
          botao(textoBotao || 'Toque e peça', op.link, W - m - lq, faixa ? H - 14.5 : yb + 4, lq, hb, cb, tb);
        } else desenharQr(W - m - lq, yq, lq);
      }
    return { doc, paginas, escritos, fora, partidos, medidas, espacoVago };
  }

  /** Produto das fotos soltas: f1, f2 e f3 seguem o que o preparo das imagens escolheu. */
  function extra(f: string): ItemPdf | undefined {
    const id = op.extras?.[f];
    const it = todos.find((i) => i.i === id);
    return it ? itemPdf(it) : undefined;
  }

  // ------------------------------------------------ escolhe o tamanho e desenha
  const tentativas: [number, number][] = cel ? [[1, 8], [0.95, 7], [0.9, 6], [0.86, 6]] : [1.1, 1.04, 0.98, 0.93, 0.88, 0.84, 0.8].flatMap((x) => [15, 11, 8].map((v) => [x, v] as [number, number]));
  /** Divide os blocos em duas colunas, na ordem, para nada passar do pé da página e as duas terminarem parecidas. */
  const dividir2 = (m: { inicio: number[]; alturas: number[]; fim: number }, vao: number): number[] | undefined => {
    const n = m.alturas.length;
    if (!n || n > 10) return undefined;
    let melhorP: { p: number[]; c: number } | undefined;
    for (let q = 0; q < 1 << n; q++) {
      const p = m.alturas.map((_, i) => (q >> i) & 1);
      const y = [...m.inicio];
      const tem = [false, false];
      p.forEach((c, i) => {
        y[c] += m.alturas[i] + (tem[c] ? vao : 0);
        tem[c] = true;
      });
      if (y[0] > m.fim + 0.01 || y[1] > m.fim + 0.01) continue;
      // a leitura vem primeiro: cada volta para a outra coluna pesa um pouco
      const voltas = p.reduce((t, c, i) => t + (i && c < p[i - 1] ? 1 : 0), 0);
      const c = Math.abs(y[0] - y[1]) + voltas * 14;
      if (!melhorP || c < melhorP.c) melhorP = { p, c };
    }
    return melhorP?.p;
  };
  const escolher = () => {
    let m: { t: [number, number, number[]?]; n: number; custo: number } = { t: tentativas[0], n: Infinity, custo: Infinity };
    for (const t of tentativas) {
      let q = passada(true, ...t);
      let plano: number[] | undefined;
      if (!cel) {
        const p = dividir2(q.medidas, t[1]);
        if (p) {
          const r = passada(true, ...t, p);
          if (r.paginas <= q.paginas) {
            q = r;
            plano = p;
          }
        }
      }
      // no celular, seção partida em duas páginas pesa como meia página
      const custo = q.paginas + (cel ? q.partidos * 0.5 : 0);
      if (custo < m.custo) m = { t: [...t, plano], n: q.paginas, custo };
      if (q.paginas === 1) break;
    }
    return m;
  };
  let melhor = escolher();
  const semDescricao: string[] = [];
  if (!cel && op.umaFolha && melhor.n === 2) {
    // do fim para o começo, uma seção por vez; a primeira lista (o prato principal) nunca perde a descrição
    const cand = inteiros.map((b, i) => ({ b, i })).filter(({ b }) => b.tipo === 'lista' && b.itens.some((i) => i.desc)).slice(1).reverse();
    let teste = [...inteiros];
    const tirados: string[] = [];
    for (const { b, i } of cand) {
      if (b.tipo !== 'lista') continue;
      teste = teste.map((x, n) => (n === i ? { ...b, itens: b.itens.map((it) => ({ ...it, desc: '' })) } : x));
      tirados.unshift(b.titulo);
      blocos = teste;
      const m = escolher();
      if (m.n === 1) {
        melhor = m;
        semDescricao.push(...tirados);
        break;
      }
    }
    if (!semDescricao.length) blocos = inteiros; // não adiantou: volta tudo inteiro
  }
  const r = passada(false, ...melhor.t);

  // ------------------------------------------------ conferência: nada sai faltando, repetido ou para fora
  const esperado = inteiros.flatMap((b) => (b.tipo === 'tabela' ? b.linhas.flatMap((l) => l.ids) : b.itens.map((i) => i.id)));
  const conta = new Map<string, number>();
  for (const id of r.escritos) conta.set(id, (conta.get(id) ?? 0) + 1);
  const falha = esperado.filter((id) => conta.get(id) !== 1);
  if (falha.length || conta.size !== esperado.length || r.fora.length) throw new Error(`A conferência do cardápio achou um problema${r.fora.length ? ` em “${r.fora[0]}”` : ''} e o PDF não foi gerado. Tente outro modelo e avise o suporte.`);
  r.doc.setProperties({ title: `${palavra} ${T(loja.nome)}`, subject: T(loja.slogan), creator: 'Orbitei' });
  return { pdf: r.doc.output('arraybuffer'), paginas: r.paginas, escritos: r.escritos, semDescricao, espacoVago: r.espacoVago };
}
