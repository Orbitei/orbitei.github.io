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

/** Distância entre as linhas de texto, pela repetição do perfil de tinta. 0 = não achou. */
export function passoDasLinhas(perfil: Float32Array, min = 16, max = 90): number {
  const n = perfil.length;
  if (n < max * 3) return 0;
  const q = new Float32Array(n);
  const s = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) s[i + 1] = s[i] + perfil[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 60);
    const b = Math.min(n, i + 61);
    q[i] = perfil[i] - (s[b] - s[a]) / (b - a);
  }
  const ac: number[] = [];
  for (let k = min; k < max; k++) {
    let t = 0;
    for (let i = 0; i + k < n; i++) t += q[i] * q[i + k];
    ac.push(t / (n - k));
  }
  const maior = Math.max(...ac);
  if (maior <= 0) return 0;
  // o primeiro pico que se destaca: o dobro do passo também dá pico, às vezes maior
  for (let i = 1; i < ac.length - 1; i++) if (ac[i] >= ac[i - 1] && ac[i] >= ac[i + 1] && ac[i] > 0.5 * maior) return i + min;
  return 0;
}

/**
 * Impressora de mercado gruda uma linha na outra e a leitura mistura as duas. Corta entre as linhas por um
 * caminho que desvia das letras (acompanha papel torto ou amassado) e afasta umas das outras.
 * `coladas`: a medida viu uma linha onde há duas; o número acerta o passo (perto de 1).
 * `solto`: o corte pode subir e descer mais, para papel ondulado.
 */
export function separarLinhas(img: Cinza, coladas = 0, solto = false): Cinza | null {
  const { w, h, d } = img;
  const tinta = new Float32Array(w * h);
  const bruto = new Float32Array(h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = (255 - d[y * w + x]) / 255;
      if (t < 0.25) continue;
      tinta[y * w + x] = t;
      if (x > w * 0.01 && x < w * 0.99) bruto[y] += t;
    }
  const p = new Float32Array(h);
  for (let y = 0; y < h; y++) for (let k = -2; k <= 2; k++) p[y] += (bruto[y + k] ?? 0) / 5;
  const medido = passoDasLinhas(p);
  const passo = coladas && medido >= 40 ? Math.round((medido / 2) * coladas) : medido;
  if (!passo || (coladas && passo === medido)) return null;
  // os cortes: um a cada passo, mais ou menos, no ponto com menos tinta
  let pico = 1;
  for (const v of p) pico = Math.max(pico, v);
  const custo = new Float64Array(h).fill(Infinity);
  const antes = new Int32Array(h).fill(-1);
  const [curto, longo] = [Math.floor(passo * 0.7), Math.floor(passo * 1.45)];
  for (let y = 0; y < h; y++) {
    if (y < passo * 1.6) custo[y] = p[y] / pico;
    for (let k = curto; k <= Math.min(longo, y); k++) {
      const c = custo[y - k] + (3 * p[y]) / pico + 0.6 * ((k - passo) / passo) ** 2;
      if (c < custo[y]) {
        custo[y] = c;
        antes[y] = y - k;
      }
    }
  }
  let y = h - 1;
  for (let k = h - passo; k < h; k++) if (custo[k] < custo[y]) y = k;
  const cortes: number[] = [];
  for (; y >= 0; y = antes[y]) cortes.unshift(y);
  // cada corte anda pela largura fugindo da tinta
  const R = Math.floor(passo * (solto ? 0.6 : 0.45));
  const N = 2 * R + 1;
  const W = Math.floor(w / 4);
  const costuras = cortes.map((y0) => {
    const linha = (j: number) => Math.min(h - 1, Math.max(0, y0 - R + j));
    const c = (j: number, X: number) => {
      let t = 0;
      for (let k = 0; k < 4; k++) t += tinta[linha(j) * w + X * 4 + k];
      return t / 4 + ((solto ? 0.01 : 0.12) * Math.abs(j - R)) / R;
    };
    let ac = Float64Array.from({ length: N }, (_, j) => c(j, 0));
    const volta = new Int8Array(N * W);
    for (let X = 1; X < W; X++) {
      const novo = new Float64Array(N);
      for (let j = 0; j < N; j++) {
        let m = ac[j];
        let de = 0;
        if (j > 0 && ac[j - 1] + 0.08 < m) [m, de] = [ac[j - 1] + 0.08, -1];
        if (j < N - 1 && ac[j + 1] + 0.08 < m) [m, de] = [ac[j + 1] + 0.08, 1];
        novo[j] = m + c(j, X);
        volta[X * N + j] = de;
      }
      ac = novo;
    }
    let j = ac.indexOf(Math.min(...ac));
    const o = new Int32Array(W);
    for (let X = W - 1; X >= 0; X--) {
      o[X] = linha(j);
      j += volta[X * N + j];
    }
    return o;
  });
  const bordas = [new Int32Array(W), ...costuras, new Int32Array(W).fill(h)];
  const faixas: Uint8ClampedArray[] = [];
  const vao = passo;
  for (let i = 0; i + 1 < bordas.length; i++) {
    const [a, b] = [bordas[i], bordas[i + 1]];
    const y0 = Math.min(...a);
    const y1 = Math.max(...b);
    if (y1 - y0 < 8) continue;
    const f = new Uint8ClampedArray(w * (y1 - y0 + vao)).fill(255);
    let soma = 0;
    for (let yy = y0; yy < y1; yy++)
      for (let x = 0; x < w; x++) {
        const X = Math.min(W - 1, x >> 2);
        if (yy < a[X] || yy >= b[X]) continue;
        f[(yy - y0) * w + x] = d[yy * w + x];
        soma += tinta[yy * w + x];
      }
    if (soma > w * 0.12) faixas.push(f);
  }
  if (faixas.length < 5) return null;
  const o = new Uint8ClampedArray(faixas.reduce((t, f) => t + f.length, w * vao)).fill(255);
  let em = w * vao;
  for (const f of faixas) {
    o.set(f, em);
    em += f.length;
  }
  return { w, h: o.length / w, d: o };
}

/** Só a parte de cima, até a altura `ate`. */
export const ateAltura = ({ w, h, d }: Cinza, ate: number): Cinza => (ate >= h ? { w, h, d } : { w, h: Math.round(ate), d: d.slice(0, w * Math.round(ate)) });
