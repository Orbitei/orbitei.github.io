/**
 * Cardápio em PDF com a cara da loja, para mandar no WhatsApp (páginas do tamanho do celular) ou imprimir (A4).
 * Parte do mesmo arquivo do catálogo publicado: só entra o que o cliente já vê (nunca custo, margem ou estoque).
 * O desenho é todo em vetor (texto nítido, pesquisável, links que abrem); só as fotos são imagem.
 */
import { jsPDF } from 'jspdf';
import { formatBRL } from '../core/money';
import type { CardapioArquivo, ItemCardapio } from '../core/vitrine';
import { DIAS } from '../core/vitrine';

export type FormatoCardapio = 'celular' | 'a4';
export interface OpcoesCardapio {
  formato: FormatoCardapio;
  /** loja = o tema do catálogo (pode ser escuro); claro = economiza tinta */
  fundo: 'loja' | 'claro';
  fotos: boolean;
  /** nomes das categorias que ficam de fora */
  semCategorias?: string[];
  /** endereço do catálogo (QR e botão) */
  link: string;
}
/** Imagem já pronta para o PDF (JPEG ou PNG em data URL). */
export type Imagens = Record<string, string>;
export interface Fontes {
  regular: string;
  media: string;
  forte: string;
  titulo: string;
}

// ---------------------------------------------------------------- conteúdo (puro)

export interface LinhaPdf {
  id: string;
  nome: string;
  desc: string;
  preco: string;
  unidade: string;
  antes: string;
  selo: string;
}
export interface SecaoPdf {
  nome: string;
  itens: LinhaPdf[];
}

/** Só letras que a fonte tem: tira emoji e troca sinais parecidos. */
export function limparTextoPdf(t: string): string {
  return t
    .normalize('NFC')
    .replace(/[\u2010-\u2012\u2212]/g, '-')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/[^\u0020-\u007E\u00A1-\u00FF\u0152\u0153\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
const T = limparTextoPdf;

function linhaDe(it: ItemCardapio, maisPedidos: Set<string> = new Set(), rotulo = 'Mais pedido'): LinhaPdf {
  const peso = it.pk != null;
  const valor = (c: number) => formatBRL(peso ? Math.round(c / 10) : c).replace(/\u00A0/g, ' ');
  const un = peso ? '100 g' : it.ud && !/^(un|unidade)$/i.test(it.ud) ? it.ud : '';
  return {
    id: it.i,
    nome: T(it.n),
    desc: T(it.ig || it.u || it.ch || ''),
    preco: valor(it.pk ?? it.pu ?? 0),
    unidade: T(un),
    antes: it.pa ? valor(it.pa) : '',
    selo: T(it.s || (maisPedidos.has(it.i) ? rotulo : '')),
  };
}

/** Seções do cardápio na ordem do catálogo, sem as repetidas do topo (Ofertas, Mais vendidos…) e sem o que está em falta. */
export function secoesDoCardapio(a: CardapioArquivo, sem: string[] = []): SecaoPdf[] {
  const montes = new Set((a.ms ?? []).map((m) => m.b));
  const topo = new Set(['Ofertas', 'Mais vendidos', 'Chegou agora']);
  const vistos = new Set<string>();
  // selo só nos 3 primeiros: se todo produto é "mais pedido", nenhum é
  const rotulo = a.loja.estilo === 'restaurante' ? 'Mais pedido' : 'Mais vendido';
  const top = new Set((a.categorias.find((c) => c.nome === 'Mais vendidos')?.itens ?? []).slice(0, 3).map((i) => i.i));
  // as categorias do topo repetem produtos das outras: ficam só as da loja
  const reais = a.categorias.filter((c, i) => !(topo.has(c.nome) && c.itens.every((x) => a.categorias.some((d, j) => j !== i && !topo.has(d.nome) && d.itens.some((y) => y.i === x.i)))));
  return reais
    .filter((c) => !sem.includes(c.nome))
    .map((c) => ({
      nome: T(c.nome),
      itens: c.itens
        .filter((it) => !it.eg && !montes.has(it.i) && !vistos.has(it.i) && (vistos.add(it.i), true))
        // o que mais sai abre a seção; o resto segue a ordem do catálogo
        .sort((x, y) => Number(top.has(y.i)) - Number(top.has(x.i)))
        .map((i) => linhaDe(i, top, rotulo)),
    }))
    .filter((c) => c.itens.length);
}

/** Horários agrupados: "Segunda a sexta: 18:00 às 23:00". */
export function horariosEmLinhas(h: ([string, string] | null)[] | undefined): string[] {
  if (!h || h.length !== 7) return [];
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  const txt = (d: [string, string] | null) => (d ? `${d[0]} às ${d[1]}` : 'fechado');
  const grupos: { de: number; ate: number; t: string }[] = [];
  for (const d of ordem) {
    const t = txt(h[d]);
    const u = grupos.at(-1);
    if (u && u.t === t) u.ate = d;
    else grupos.push({ de: d, ate: d, t });
  }
  if (grupos.length === 1) return [grupos[0].t === 'fechado' ? '' : `Todos os dias: ${grupos[0].t}`].filter(Boolean);
  return grupos.map((g) => `${DIAS[g.de]}${g.ate !== g.de ? ` a ${DIAS[g.ate].toLowerCase()}` : ''}: ${g.t}`);
}

/** Como receber e pagar, em frases curtas. */
export function condicoes(a: CardapioArquivo): string[] {
  const e = a.loja.entrega;
  const l: string[] = [];
  if (e?.ativa) l.push(`Entrega ${e.taxa === 'fixa' ? (e.valor > 0 ? formatBRL(e.valor) : 'grátis') : 'com taxa a combinar'}${e.gratisAcima ? `, grátis acima de ${formatBRL(e.gratisAcima)}` : ''}${e.minimo ? ` (pedido mínimo ${formatBRL(e.minimo)})` : ''}`);
  if (e?.retirada) l.push(e.ativa ? 'Retirada na loja' : 'Só retirada na loja');
  const p = a.loja.pag;
  const formas = p ? [p.pix && 'Pix', p.cartao && 'cartão', p.dinheiro && 'dinheiro'].filter(Boolean) : [];
  if (formas.length) l.push(`Pagamento em ${formas.join(', ').replace(/, ([^,]*)$/, ' ou $1')}`);
  return l.map(T);
}

// ---------------------------------------------------------------- cores

type RGB = [number, number, number];
const rgb = (h: string): RGB => {
  const x = /^#[0-9a-f]{6}$/i.test(h) ? h.slice(1) : '333333';
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as RGB;
};
const mistura = (a: RGB, b: RGB, q: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] * (1 - q) + b[i] * q)) as RGB;
const lum = (c: RGB) => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
export const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const CLARO: RGB = [255, 252, 246];
const ESCURO: RGB = [29, 24, 20];
const sobre = (fundo: RGB): RGB => (contraste(CLARO, fundo) >= contraste(ESCURO, fundo) ? CLARO : ESCURO);
/** A cor da loja, puxada para a tinta até dar para ler sobre o fundo. */
function legivel(cor: RGB, fundo: RGB, min = 4.5): RGB {
  const alvo = sobre(fundo);
  for (let q = 0; q <= 1; q += 0.1) {
    const c = mistura(cor, alvo, q);
    if (contraste(c, fundo) >= min) return c;
  }
  return alvo;
}

// ---------------------------------------------------------------- desenho

interface Medida {
  W: number;
  H: number;
  m: number;
  colunas: number;
  vao: number;
  foto: number;
  nome: number;
  desc: number;
  preco: number;
  secao: number;
  rodape: number;
}
const MEDIDAS: Record<FormatoCardapio, Medida> = {
  // 9:16: enche a tela do celular sem precisar dar zoom
  celular: { W: 108, H: 192, m: 8, colunas: 1, vao: 0, foto: 25, nome: 12.5, desc: 9, preco: 13, secao: 21, rodape: 10 },
  a4: { W: 210, H: 297, m: 13, colunas: 2, vao: 9, foto: 23, nome: 10.5, desc: 8, preco: 11.5, secao: 19, rodape: 13 },
};
const PT = 0.352778;

export interface QrPdf {
  /** linhas do QR: true = quadradinho escuro */
  quadros: boolean[][];
}

export function desenharCardapio(a: CardapioArquivo, fontes: Fontes, imagens: Imagens, qr: QrPdf, op: OpcoesCardapio, quando = new Date()): ArrayBuffer {
  const M = MEDIDAS[op.formato];
  const { W, H, m } = M;
  const cel = op.formato === 'celular';
  const doc = new jsPDF({ unit: 'mm', format: [W, H], orientation: 'portrait', compress: true });
  for (const [n, d] of Object.entries(fontes)) {
    doc.addFileToVFS(`${n}.ttf`, d);
    doc.addFont(`${n}.ttf`, n, 'normal', undefined, 'Identity-H');
  }
  const loja = a.loja;
  const nomeLoja = T(loja.nome);
  doc.setProperties({ title: `Cardápio ${nomeLoja}`, subject: T(loja.slogan), creator: 'Orbitei' });

  const marca = rgb(loja.cores.p);
  const destaque = rgb(loja.cores.d);
  const escuro = op.fundo === 'loja' && loja.estilo === 'restaurante' && loja.tema !== 'claro';
  const fundo: RGB = escuro ? rgb(loja.cores.k ?? '#1d1916') : op.fundo === 'claro' ? [255, 255, 255] : rgb(loja.cores.b ?? '#FAFAF7');
  const tinta: RGB = escuro ? CLARO : ESCURO;
  const suave = mistura(tinta, fundo, escuro ? 0.3 : 0.32);
  const linha = mistura(fundo, tinta, 0.14);
  const caixa = escuro ? mistura(fundo, [255, 255, 255], 0.07) : mistura(fundo, marca, 0.07);
  const corPreco = legivel(escuro ? destaque : marca, fundo);
  const naMarca = sobre(marca);
  const noDestaque = sobre(destaque);

  const fill = (c: RGB) => doc.setFillColor(...c);
  type Fonte = keyof Fontes;
  /** Mede e quebra um texto na largura (mm). */
  const quebrar = (t: string, f: Fonte, pt: number, larg: number, max = 99): string[] => {
    doc.setFont(f, 'normal');
    doc.setFontSize(pt);
    const l = (doc.splitTextToSize(t, larg) as string[]).filter((x) => x.trim());
    if (l.length <= max) return l;
    const r = l.slice(0, max);
    let u = r[max - 1];
    while (u && doc.getTextWidth(`${u}…`) > larg) u = u.replace(/\s*\S+$/, '') || u.slice(0, -1);
    r[max - 1] = `${u.replace(/[,.;:\s]+$/, '')}…`;
    return r;
  };
  const alt = (n: number, pt: number, lh = 1.25) => n * pt * PT * lh;
  const escrever = (l: string[], x: number, y: number, f: Fonte, pt: number, cor: RGB, o: { lh?: number; al?: 'left' | 'center' | 'right' } = {}) => {
    doc.setFont(f, 'normal');
    doc.setFontSize(pt);
    doc.setTextColor(...cor);
    const lh = o.lh ?? 1.25;
    l.forEach((s, i) => doc.text(s, x, y + pt * PT * (0.92 + (lh - 1) / 2) + i * pt * PT * lh, { align: o.al ?? 'left' }));
    return alt(l.length, pt, lh);
  };
  const largura = (t: string, f: Fonte, pt: number) => {
    doc.setFont(f, 'normal');
    doc.setFontSize(pt);
    return doc.getTextWidth(t);
  };
  const imagem = (id: string, x: number, y: number, w: number, h: number) => {
    const d = imagens[id];
    if (!d) return false;
    try {
      doc.addImage(d, d.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, y, w, h, id, 'FAST');
      return true;
    } catch {
      return false;
    }
  };
  /** Foto quadrada com os cantos arredondados (o recorte é em vetor: serve em qualquer fundo). */
  const foto = (id: string, x: number, y: number, l: number, r = 3.2) => {
    if (!imagens[id]) return false;
    doc.saveGraphicsState();
    doc.roundedRect(x, y, l, l, r, r, null as unknown as string);
    doc.clip();
    doc.discardPath();
    const ok = imagem(id, x, y, l, l);
    doc.restoreGraphicsState();
    return ok;
  };
  const etiqueta = (t: string, x: number, y: number, pt: number) => {
    const w = largura(t, 'media', pt) + pt * PT * 1.3;
    const h = pt * PT * 1.75;
    fill(destaque);
    doc.roundedRect(x, y, w, h, h / 2, h / 2, 'F');
    escrever([t], x + w / 2, y + (h - alt(1, pt)) / 2, 'media', pt, noDestaque, { al: 'center' });
    return w;
  };
  const desenharQr = (x: number, y: number, l: number) => {
    fill([255, 255, 255]);
    doc.roundedRect(x, y, l, l, 2.4, 2.4, 'F');
    const n = qr.quadros.length;
    if (!n) return;
    const q = (l * 0.86) / n;
    const m0 = l * 0.07;
    fill([20, 16, 13]);
    qr.quadros.forEach((r, i) => r.forEach((on, j) => on && doc.rect(x + m0 + j * q, y + m0 + i * q, q + 0.02, q + 0.02, 'F')));
  };
  const logo = (cx: number, cy: number, d: number) => {
    if (!imagens.logo) return false;
    // a logo mora num disco claro: aparece bem sobre qualquer cor de loja
    fill([255, 255, 255]);
    doc.circle(cx, cy, d / 2 + d * 0.035, 'F');
    doc.saveGraphicsState();
    doc.circle(cx, cy, d / 2, null as unknown as string);
    doc.clip();
    doc.discardPath();
    imagem('logo', cx - d / 2, cy - d / 2, d, d);
    doc.restoreGraphicsState();
    return true;
  };

  const linkZap = loja.whatsapp ? `https://wa.me/${loja.whatsapp}` : '';
  const linkCurto = op.link.replace(/&o=\w+/, '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const palavra = loja.estilo === 'restaurante' ? 'Cardápio' : 'Catálogo';

  // ------------------------------------------------ páginas e colunas
  const colW = (W - 2 * m - M.vao * (M.colunas - 1)) / M.colunas;
  let pagina = 0;
  let col = 0;
  let y = 0;
  let topoPag = m;
  const fim = H - m - M.rodape;
  const pintar = () => {
    fill(fundo);
    doc.rect(0, 0, W, H, 'F');
  };
  const novaPagina = () => {
    if (pagina) doc.addPage([W, H], 'portrait');
    pagina++;
    pintar();
    col = 0;
    topoPag = m + (cel ? 2 : 1);
    y = topoPag;
  };
  const x0 = () => m + col * (colW + M.vao);
  /** Garante espaço de `h` mm na coluna; senão passa para a próxima coluna ou página. */
  const espaco = (h: number) => {
    if (y + h <= fim) return;
    if (col + 1 < M.colunas) {
      col++;
      y = topoPag;
    } else novaPagina();
  };

  // ------------------------------------------------ capa
  const comFoto = op.fotos;
  const secoes = secoesDoCardapio(a, op.semCategorias);
  const estrela = secoes.flatMap((s) => s.itens).find((i) => imagens[i.id] && i.selo) ?? secoes.flatMap((s) => s.itens).find((i) => imagens[i.id]);
  if (cel) {
    pagina = 1;
    fill(marca);
    doc.rect(0, 0, W, H, 'F');
    const temEstrela = comFoto && !!estrela;
    let cy = temEstrela ? 17 : 44;
    if (imagens.logo) {
      const d = 36;
      logo(W / 2, cy + d / 2, d);
      cy += d + 9;
    }
    const n = quebrar(nomeLoja, 'titulo', 30, W - 2 * m, 3);
    cy += escrever(n, W / 2, cy, 'titulo', 30, naMarca, { al: 'center', lh: 1.05 }) + 2.5;
    if (loja.slogan) cy += escrever(quebrar(T(loja.slogan), 'regular', 11.5, W - 2 * m - 8, 2), W / 2, cy, 'regular', 11.5, naMarca, { al: 'center' }) + 2;
    // botão: abre o catálogo para pedir
    const bw = 66;
    const bh = 13;
    const by = temEstrela ? cy + 4 : H - 34;
    fill(destaque);
    doc.roundedRect((W - bw) / 2, by, bw, bh, bh / 2, bh / 2, 'F');
    escrever([`Pedir pelo ${palavra.toLowerCase()}`], W / 2, by + (bh - alt(1, 11.5)) / 2, 'media', 11.5, noDestaque, { al: 'center' });
    doc.link((W - bw) / 2, by, bw, bh, { url: op.link });
    if (temEstrela && estrela) {
      cy = by + bh + 5;
      // a foto do mais pedido sangra para fora da capa
      const l = Math.min(W - 6, (H - cy) / 0.72);
      const fx = (W - l) / 2;
      const fy = Math.max(cy, H - l * 0.86);
      foto(`capa:${estrela.id}`, fx, fy, l, l / 2) || foto(estrela.id, fx, fy, l, l / 2);
    }
    novaPagina();
  } else {
    novaPagina();
    const h = 58;
    fill(marca);
    doc.rect(0, 0, W, h, 'F');
    let tx = m;
    if (imagens.logo) {
      logo(m + 21, h / 2, 40);
      tx = m + 50;
    }
    const qx = W - m - 29;
    const larg = qx - tx - 7;
    const n = quebrar(nomeLoja, 'titulo', 29, larg, 2);
    const s = loja.slogan ? quebrar(T(loja.slogan), 'regular', 11, larg, 2) : [];
    let ty = (h - alt(n.length, 29, 1.05) - (s.length ? alt(s.length, 11) + 2 : 0)) / 2;
    ty += escrever(n, tx, ty, 'titulo', 29, naMarca, { lh: 1.05 }) + 2;
    escrever(s, tx, ty, 'regular', 11, naMarca);
    desenharQr(qx, h / 2 - 17.5, 29);
    doc.link(qx, h / 2 - 17.5, 29, 29, { url: op.link });
    escrever(['Aponte e peça'], qx + 14.5, h / 2 + 12.7, 'media', 8.5, naMarca, { al: 'center' });
    topoPag = h + 9;
    y = topoPag;
  }

  // ------------------------------------------------ blocos
  const tituloSecao = (t: string, precisa: number) => {
    const l = quebrar(t, 'titulo', M.secao, colW, 2);
    const h = alt(l.length, M.secao, 1.1) + (cel ? 4.5 : 3.6);
    if (y > topoPag) y += cel ? 6 : 5;
    espaco(h + precisa);
    escrever(l, x0(), y, 'titulo', M.secao, escuro ? legivel(destaque, fundo, 4.5) : legivel(marca, fundo, 4.5), { lh: 1.1 });
    y += h;
  };

  /** Mede o item antes de desenhar, para nunca cortar um produto entre duas páginas. */
  const medirItem = (i: LinhaPdf) => {
    const img = comFoto && !!imagens[i.id];
    const tx = img ? M.foto + 4 : 0;
    const larg = colW - tx;
    const pTxt = i.preco;
    const nome = quebrar(i.nome, 'media', M.nome, img ? larg : larg - largura(pTxt, 'forte', M.preco) - 5, 3);
    const desc = i.desc ? quebrar(i.desc, 'regular', M.desc, larg, img ? 3 : 2) : [];
    const selo = i.selo ? M.desc * 0.92 * PT * 1.75 + 1.2 : 0;
    const hTexto = selo + alt(nome.length, M.nome, 1.18) + (desc.length ? alt(desc.length, M.desc, 1.32) + 0.8 : 0) + (img || i.unidade || i.antes ? alt(1, M.preco, 1.2) + 0.6 : 0);
    return { img, tx, larg, nome, desc, selo, hTexto, h: Math.max(img ? M.foto : 0, hTexto) };
  };
  const vaoItem = cel ? 4.6 : 3.8;
  const item = (i: LinhaPdf, risco: boolean) => {
    const k = medirItem(i);
    const antesCol = `${pagina}/${col}`;
    if (risco) y += vaoItem;
    espaco(k.h);
    const x = x0();
    // o risco entre dois produtos só aparece quando os dois estão na mesma coluna
    if (risco && antesCol === `${pagina}/${col}`) {
      doc.setDrawColor(...linha);
      doc.setLineWidth(0.2);
      doc.line(x, y - vaoItem / 2, x + colW, y - vaoItem / 2);
    }
    if (k.img) foto(i.id, x, y, M.foto);
    // com foto, o texto fica centrado na altura dela
    let ty = y + (k.img ? Math.max(0, (M.foto - k.hTexto) / 2) : 0);
    const tx = x + k.tx;
    if (k.selo) {
      etiqueta(i.selo, tx, ty, M.desc * 0.92);
      ty += k.selo;
    }
    const preco = () => {
      const w = largura(i.preco, 'forte', M.preco);
      const complemento = i.unidade ? `/ ${i.unidade}` : '';
      return { w, complemento };
    };
    const p = preco();
    if (!k.img && !i.unidade && !i.antes) escrever([i.preco], x + colW, ty - (M.preco - M.nome) * PT * 0.5, 'forte', M.preco, corPreco, { al: 'right', lh: 1.18 });
    ty += escrever(k.nome, tx, ty, 'media', M.nome, tinta, { lh: 1.18 });
    if (k.desc.length) ty += 0.3 + escrever(k.desc, tx, ty + 0.3, 'regular', M.desc, suave, { lh: 1.32 }) + 0.5;
    if (k.img || i.unidade || i.antes) {
      ty += 0.6;
      let px = tx;
      if (i.antes) {
        const w = largura(i.antes, 'regular', M.desc);
        const oy = (M.preco - M.desc) * PT * 0.95;
        escrever([i.antes], px, ty + oy, 'regular', M.desc, suave);
        doc.setDrawColor(...suave);
        doc.setLineWidth(0.25);
        doc.line(px, ty + oy + M.desc * PT * 0.68, px + w, ty + oy + M.desc * PT * 0.68);
        px += w + 2;
      }
      escrever([i.preco], px, ty, 'forte', M.preco, corPreco, { lh: 1.2 });
      if (p.complemento) escrever([p.complemento], px + p.w + 1.4, ty + (M.preco - M.desc) * PT * 0.95, 'regular', M.desc, suave);
    }
    y += k.h;
  };

  // novidade da casa: um cartão de abertura
  const porId = new Map(a.categorias.flatMap((c) => c.itens).map((i) => [i.i, i]));
  const nov = a.nv?.i.map((id) => porId.get(id)).find((i) => i && !i.eg);
  if (a.nv && nov) {
    const l = linhaDe(nov);
    const img = comFoto && !!imagens[l.id];
    const pad = cel ? 5 : 4.5;
    const lf = cel ? 30 : 26;
    const larg = colW - 2 * pad - (img ? lf + 4 : 0);
    const tit = quebrar(T(a.nv.t), 'media', M.desc + 0.5, larg, 1);
    const nome = quebrar(l.nome, 'titulo', M.secao * 0.78, larg, 2);
    const tx = quebrar(T(a.nv.x) || l.desc, 'regular', M.desc, larg, 4);
    const hT = alt(1, M.desc + 0.5) + 1 + alt(nome.length, M.secao * 0.78, 1.08) + 1.2 + alt(tx.length, M.desc, 1.32) + 1.4 + alt(1, M.preco);
    const h = Math.max(hT, img ? lf : 0) + 2 * pad;
    espaco(h);
    const x = x0();
    fill(marca);
    doc.roundedRect(x, y, colW, h, 5, 5, 'F');
    if (img) foto(l.id, x + colW - pad - lf, y + (h - lf) / 2, lf, 4);
    let ty = y + (h - hT) / 2;
    ty += escrever(tit, x + pad, ty, 'media', M.desc + 0.5, naMarca) + 1;
    ty += escrever(nome, x + pad, ty, 'titulo', M.secao * 0.78, naMarca, { lh: 1.08 }) + 1.2;
    ty += escrever(tx, x + pad, ty, 'regular', M.desc, naMarca, { lh: 1.32 }) + 1.4;
    escrever([l.preco + (l.unidade ? ` / ${l.unidade}` : '')], x + pad, ty, 'forte', M.preco, naMarca);
    y += h + (cel ? 3 : 2);
  }

  // "Monte o seu": base, preço e o que dá para pôr
  const adPor = new Map((a.ad ?? []).map((x) => [x.i, x]));
  const monte = (mt: NonNullable<CardapioArquivo['ms']>[number], n: number) => {
    const base = porId.get(mt.b);
    if (!base || base.eg) return;
    const chave = imagens[`monte:${n}`] ? `monte:${n}` : base.i;
    const img = comFoto && !!imagens[chave];
    const pad = cel ? 5 : 4.5;
    const lf = cel ? 32 : 27;
    const larg = colW - 2 * pad - (img ? lf + 4 : 0);
    const nome = quebrar(T(mt.n), 'titulo', M.secao * 0.85, larg, 3);
    const frase = quebrar(T(mt.x) || linhaDe(base).desc, 'regular', M.desc, larg, 3);
    const extras = mt.a.map((id) => adPor.get(id)).filter((x) => !!x).map((x) => `${T(x!.n)} +${formatBRL(x!.p)}`.replace(/ /g, '\u00A0'));
    const lx = extras.length ? quebrar(extras.join('  •  '), 'regular', M.desc, colW - 2 * pad, 6) : [];
    const hTopo = Math.max(alt(nome.length, M.secao * 0.85, 1.08) + 1.2 + alt(frase.length, M.desc, 1.32) + 1.6 + alt(1, M.preco), img ? lf : 0);
    const h = hTopo + (lx.length ? 3 + alt(lx.length, M.desc, 1.4) : 0) + 2 * pad;
    y += cel ? 4 : 3.5;
    espaco(h);
    const x = x0();
    fill(caixa);
    doc.roundedRect(x, y, colW, h, 5, 5, 'F');
    if (img) foto(chave, x + colW - pad - lf, y + pad, lf, 4);
    let ty = y + pad;
    ty += escrever(nome, x + pad, ty, 'titulo', M.secao * 0.85, tinta, { lh: 1.08 }) + 1.2;
    ty += escrever(frase, x + pad, ty, 'regular', M.desc, suave, { lh: 1.32 }) + 1.6;
    escrever([`A partir de ${linhaDe(base).preco}`], x + pad, ty, 'forte', M.preco, legivel(escuro ? destaque : marca, caixa));
    if (lx.length) escrever(lx, x + pad, y + pad + hTopo + 3, 'regular', M.desc, tinta, { lh: 1.4 });
    y += h;
  };
  const catDoMonte = (b: string) => a.categorias.find((c) => c.itens.some((i) => i.i === b) && !['Ofertas', 'Mais vendidos', 'Chegou agora'].includes(c.nome));
  const montes = (a.ms ?? []).map((mt, n) => ({ mt, n, cat: T(catDoMonte(mt.b)?.nome ?? '') }));
  const feitos = new Set<number>();

  for (const s of secoes) {
    tituloSecao(s.nome, medirItem(s.itens[0]).h);
    s.itens.forEach((i, k) => item(i, k > 0));
    for (const x of montes) if (x.cat === s.nome) (monte(x.mt, x.n), feitos.add(x.n));
  }
  for (const x of montes) if (!feitos.has(x.n) && !(op.semCategorias ?? []).map(T).includes(x.cat)) monte(x.mt, x.n);

  // adicionais dos lanches
  const ads = (a.ad ?? []).filter((x) => x.p >= 0 && x.n.trim());
  const usados = a.categorias.some((c) => c.itens.some((i) => i.ua));
  if (ads.length && usados) {
    const lh = alt(1, M.nome - 1.5, 1.6);
    tituloSecao('Adicionais', lh * Math.min(ads.length, 4));
    for (const ad of ads) {
      espaco(lh);
      const x = x0();
      const p = `+ ${formatBRL(ad.p).replace(/\u00A0/g, ' ')}`;
      const w = largura(p, 'forte', M.nome - 1.5);
      const [n] = quebrar(T(ad.n), 'regular', M.nome - 1.5, colW - w - 6, 1);
      escrever([n], x, y, 'regular', M.nome - 1.5, tinta, { lh: 1.6 });
      escrever([p], x + colW, y, 'forte', M.nome - 1.5, corPreco, { al: 'right', lh: 1.6 });
      const wn = largura(n, 'regular', M.nome - 1.5);
      doc.setDrawColor(...linha);
      doc.setLineWidth(0.2);
      doc.line(x + wn + 2, y + lh * 0.62, x + colW - w - 2, y + lh * 0.62);
      y += lh;
    }
  }

  // ------------------------------------------------ como pedir (fecha o cardápio)
  {
    const pad = cel ? 6 : 5.5;
    const info = [...horariosEmLinhas(loja.horarios), ...condicoes(a), ...(loja.endereco ? [T(loja.endereco)] : []), ...(loja.fid ? [T(`Cartão fidelidade: a cada ${loja.fid.n} compras${loja.fid.m ? ` acima de ${formatBRL(loja.fid.m)}` : ''}, ganhe ${loja.fid.p}`)] : [])];
    const lq = cel ? 34 : 30;
    const linhas = info.map((t) => quebrar(t, 'regular', M.desc + 0.5, colW - 2 * pad, 4));
    const hInfo = linhas.reduce((s, l) => s + alt(l.length, M.desc + 0.5, 1.35) + 1.4, 0);
    const bh = cel ? 11.5 : 9.5;
    const botoes: [string, string][] = [[`Abrir o ${palavra.toLowerCase()}`, op.link], ...(linkZap ? [['Chamar no WhatsApp', linkZap] as [string, string]] : [])];
    const tit = quebrar('Faça o seu pedido', 'titulo', M.secao * 0.95, colW - 2 * pad - lq - 4, 3);
    const hTopo = Math.max(lq, alt(tit.length, M.secao * 0.95, 1.08) + 2 + alt(2, M.desc + 0.5, 1.3));
    const h = pad + hTopo + 4 + botoes.length * (bh + 2.4) + (info.length ? 2 + hInfo : 0) + pad - 1;
    y += cel ? 7 : 6;
    espaco(h);
    const x = x0();
    fill(marca);
    doc.roundedRect(x, y, colW, h, 6, 6, 'F');
    let ty = y + pad;
    const qx = x + colW - pad - lq;
    desenharQr(qx, ty, lq);
    doc.link(qx, ty, lq, lq, { url: op.link });
    const t1 = escrever(tit, x + pad, ty, 'titulo', M.secao * 0.95, naMarca, { lh: 1.08 });
    escrever(quebrar(cel ? 'Toque no botão ou aponte a câmera para o código.' : 'Aponte a câmera do celular para o código.', 'regular', M.desc + 0.5, colW - 2 * pad - lq - 4, 3), x + pad, ty + t1 + 1.6, 'regular', M.desc + 0.5, naMarca, { lh: 1.3 });
    ty += hTopo + 4;
    botoes.forEach(([t, u], i) => {
      const cor = i === 0 ? destaque : naMarca;
      fill(cor);
      doc.roundedRect(x + pad, ty, colW - 2 * pad, bh, bh / 2, bh / 2, 'F');
      const pt = M.nome - 1;
      escrever([t], x + colW / 2, ty + (bh - alt(1, pt)) / 2, 'media', pt, i === 0 ? noDestaque : sobre(naMarca), { al: 'center' });
      doc.link(x + pad, ty, colW - 2 * pad, bh, { url: u });
      ty += bh + 2.4;
    });
    ty += 2;
    for (const l of linhas) ty += escrever(l, x + pad, ty, 'regular', M.desc + 0.5, naMarca, { lh: 1.35 }) + 1.4;
    y += h;
  }

  // ------------------------------------------------ rodapé de todas as páginas (menos a capa do celular)
  const total = doc.getNumberOfPages();
  const data = quando.toLocaleDateString('pt-BR');
  for (let p = cel ? 2 : 1; p <= total; p++) {
    doc.setPage(p);
    const fy = H - m - (cel ? 2.5 : 3.5);
    const pt = cel ? 7.5 : 7.5;
    const pg = cel ? `${p - 1} de ${total - 1}` : `${p} de ${total}`;
    const esq = quebrar(p === total ? `Preços de ${data}, podem mudar.` : linkCurto, 'regular', pt, W - 2 * m - 20, 1);
    escrever(esq, m, fy, 'regular', pt, suave);
    if (p !== total) doc.link(m, fy - 1, largura(esq[0], 'regular', pt), 5, { url: op.link });
    escrever([pg], W - m, fy, 'regular', pt, suave, { al: 'right' });
  }
  return doc.output('arraybuffer');
}
