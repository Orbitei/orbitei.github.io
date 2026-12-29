/**
 * Prepara a foto de um cupom para a leitura: acha o papel, endireita e tira a sombra.
 * Tudo em tons de cinza (0 a 255), sem depender do navegador, para testar.
 */
export interface Cinza {
  w: number;
  h: number;
  d: Uint8Array | Uint8ClampedArray;
}
export type Ponto = [number, number];

/** O tom que melhor separa o claro (papel) do escuro (mesa). */
export function corte(d: ArrayLike<number>): number {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < d.length; i++) hist[d[i]]++;
  let soma = 0;
  hist.forEach((n, v) => (soma += n * v));
  let antes = 0;
  let somaAntes = 0;
  let melhor = 0;
  let t = 127;
  for (let v = 0; v < 256; v++) {
    antes += hist[v];
    if (!antes || antes === d.length) continue;
    somaAntes += v * hist[v];
    const dif = somaAntes / antes - (soma - somaAntes) / (d.length - antes);
    const entre = antes * (d.length - antes) * dif * dif;
    if (entre > melhor) {
      melhor = entre;
      t = v;
    }
  }
  return t;
}

/** Média de cada ponto com os vizinhos (raio r). */
export function borrar({ w, h, d }: Cinza, r: number): Float32Array {
  const s = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let linha = 0;
    for (let x = 0; x < w; x++) {
      linha += d[y * w + x];
      s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + linha;
    }
  }
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      o[y * w + x] = (s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
    }
  }
  return o;
}

const areaDe = (q: Ponto[]) => Math.abs(q.reduce((a, [x, y], i) => a + x * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * y, 0)) / 2;

/**
 * Os quatro cantos do papel numa foto pequena (de cima à esquerda, no sentido do relógio).
 * null = não deu para separar o papel do fundo (mesa clara, ou o cupom ocupa a foto toda).
 */
export function cantosDoPapel(img: Cinza): Ponto[] | null {
  const { w, h } = img;
  const suave = borrar(img, Math.max(1, Math.round(w / 90)));
  const t = corte(Uint8Array.from(suave));
  const dono = new Int32Array(w * h).fill(-1);
  let maior: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (dono[i] >= 0 || suave[i] <= t) continue;
    const grupo = [i];
    dono[i] = i;
    for (let k = 0; k < grupo.length; k++) {
      const p = grupo[k];
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && dono[q] < 0 && suave[q] > t) {
          dono[q] = i;
          grupo.push(q);
        }
    }
    if (grupo.length > maior.length) maior = grupo;
  }
  if (maior.length < w * h * 0.06) return null;
  const canto = (f: (x: number, y: number) => number): Ponto => {
    let m = Infinity;
    let c: Ponto = [0, 0];
    for (const p of maior) {
      const v = f(p % w, Math.floor(p / w));
      if (v < m) {
        m = v;
        c = [p % w, Math.floor(p / w)];
      }
    }
    return c;
  };
  const q = [canto((x, y) => x + y), canto((x, y) => y - x), canto((x, y) => -x - y), canto((x, y) => x - y)];
  const area = areaDe(q);
  // o papel tem quatro lados retos: a área dos cantos é parecida com a da mancha clara
  if (area < w * h * 0.06 || maior.length < area * 0.82 || maior.length > area * 1.2) return null;
  return q;
}

/** Estica o papel (quatro cantos) num retângulo de L por A. `ler` devolve o tom num ponto da foto grande. */
export function endireitar(img: Cinza, q: Ponto[], L: number, A: number): Cinza {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  // quadrado de lado 1 para os quatro cantos (projeção)
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const hh = (dx1 * sy - sx * dy1) / det;
  const [a, b, c] = [x1 - x0 + g * x1, x3 - x0 + hh * x3, x0];
  const [d, e, f] = [y1 - y0 + g * y1, y3 - y0 + hh * y3, y0];
  const o = new Uint8ClampedArray(L * A);
  for (let y = 0; y < A; y++) {
    const v = (y + 0.5) / A;
    for (let x = 0; x < L; x++) {
      const u = (x + 0.5) / L;
      const k = g * u + hh * v + 1;
      const px = Math.min(img.w - 1.001, Math.max(0, (a * u + b * v + c) / k));
      const py = Math.min(img.h - 1.001, Math.max(0, (d * u + e * v + f) / k));
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      const fx = px - ix;
      const fy = py - iy;
      const p = iy * img.w + ix;
      o[y * L + x] = (img.d[p] * (1 - fx) + img.d[p + 1] * fx) * (1 - fy) + (img.d[p + img.w] * (1 - fx) + img.d[p + img.w + 1] * fx) * fy;
    }
  }
  return { w: L, h: A, d: o };
}

/** Tira a sombra e a cor do papel: o fundo fica branco e a letra, escura. */
export function tirarSombra(img: Cinza): Cinza {
  const { w, h } = img;
  const leve = borrar(img, 1);
  const fundo = borrar(img, Math.max(8, Math.round(w / 32)));
  const razao = new Float32Array(w * h);
  const amostra: number[] = [];
  for (let i = 0; i < w * h; i++) {
    razao[i] = leve[i] / Math.max(1, fundo[i]);
    if (i % 97 === 0) amostra.push(razao[i]);
  }
  amostra.sort((x, y) => x - y);
  // a letra mais escura vira preto e o papel vira branco, mesmo em impressão apagada
  const escuro = Math.min(0.85, amostra[Math.floor(amostra.length * 0.015)] ?? 0.5);
  const claro = Math.max(escuro + 0.08, 0.985);
  const o = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) o[i] = ((razao[i] - escuro) / (claro - escuro)) * 255;
  return { w, h, d: o };
}
