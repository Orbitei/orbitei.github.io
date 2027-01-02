/**
 * Cardápio em PDF → texto na ordem em que a pessoa lê. Diferente da nota fiscal (pdfTexto), o cardápio costuma ter
 * duas ou três colunas, título maior que o resto e a descrição em letra menor embaixo do nome.
 * Puro, para testar: recebe os pedaços de texto de uma página e devolve as linhas.
 */
export interface Pedaco {
  t: string;
  x: number;
  y: number;
  /** largura */
  w: number;
  /** tamanho da letra */
  h: number;
  fonte: string;
}
interface Linha {
  y: number;
  h: number;
  fonte: string;
  t: string;
  partes: Pedaco[];
}

const PRECO = /(?:R\$\s*)?\d{1,4}(?:\.\d{3})*,\d{2}(?!\d)|R\$\s*\d{1,4}(?:\.\d{2})?(?!\d)|\b\d{1,4}\.\d{2}(?!\d)/;
/** sobra algum nome, tirando o preço e o "a partir de"? */
const temNome = (t: string) => /\p{L}{3}/u.test(t.replace(new RegExp(PRECO.source, 'g'), '').replace(/a partir de|por apenas|R\$/gi, ''));

function emLinhas(ps: Pedaco[]): Linha[] {
  const ls: Linha[] = [];
  for (const p of ps) {
    const l = ls.find((k) => Math.abs(k.y - p.y) <= 2);
    if (l) l.partes.push(p);
    else ls.push({ y: p.y, h: p.h, fonte: p.fonte, t: '', partes: [p] });
  }
  for (const l of ls) {
    l.partes.sort((a, b) => a.x - b.x);
    l.fonte = l.partes[0].fonte;
    l.h = Math.max(...l.partes.map((p) => p.h));
    // pedaço colado no anterior é a mesma palavra
    l.t = l.partes.reduce((s, p, i) => {
      const a = l.partes[i - 1];
      return s + (a && p.x - (a.x + a.w) > p.h * 0.12 ? ' ' : '') + p.t;
    }, '').replace(/\s{2,}/g, ' ').trim();
  }
  return ls.filter((l) => l.t).sort((a, b) => b.y - a.y);
}

/** Onde a página se divide em duas colunas (null = não se divide). Cada lado precisa ter nomes e preços: nome à esquerda e preço à direita é uma coluna só. */
function corte(ps: Pedaco[]): number | null {
  if (ps.length < 8) return null;
  const ini = Math.min(...ps.map((p) => p.x));
  const fim = Math.max(...ps.map((p) => p.x + p.w));
  const serve = (lado: Pedaco[]) => {
    const ls = emLinhas(lado);
    const comPreco = ls.filter((l) => PRECO.test(l.t));
    return comPreco.length >= 2 && ls.filter((l) => temNome(l.t)).length >= comPreco.length * 0.6;
  };
  let melhor: { x: number; folga: number } | null = null;
  for (const c of [...new Set(ps.map((p) => Math.round(p.x)))].sort((a, b) => a - b)) {
    const x = c - 1;
    if (x < ini + (fim - ini) * 0.2 || x > ini + (fim - ini) * 0.85) continue;
    // título da página inteira pode atravessar; o resto não
    if (ps.filter((p) => p.x < x && p.x + p.w > x + 2).length > Math.max(1, ps.length * 0.04)) continue;
    const esq = ps.filter((p) => p.x + p.w / 2 < x);
    const dir = ps.filter((p) => p.x + p.w / 2 >= x);
    // começo de coluna: vários textos alinhados ali
    const alinhados = ps.filter((p) => Math.abs(p.x - c) <= 2).length;
    if (alinhados < 3 || !serve(esq) || !serve(dir)) continue;
    if (!melhor || alinhados > melhor.folga) melhor = { x, folga: alinhados };
  }
  return melhor?.x ?? null;
}

/** Linhas na ordem de leitura: uma coluna inteira, depois a outra. Título que atravessa as colunas separa as partes. */
function naOrdem(ps: Pedaco[], fundo = 0): Linha[] {
  const x = fundo < 3 ? corte(ps) : null;
  if (x === null) return emLinhas(ps);
  const atravessa = ps.filter((p) => p.x < x && p.x + p.w > x + 2).sort((a, b) => b.y - a.y);
  const resto = ps.filter((p) => !atravessa.includes(p));
  const out: Linha[] = [];
  let teto = Infinity;
  for (const a of [...atravessa, null]) {
    const piso = a ? a.y + 1 : -Infinity;
    const faixa = resto.filter((p) => p.y < teto && p.y >= piso);
    out.push(...naOrdem(faixa.filter((p) => p.x < x), fundo + 1), ...naOrdem(faixa.filter((p) => p.x >= x), fundo + 1));
    if (a) out.push(...emLinhas([a]));
    teto = piso;
  }
  return out;
}

const junta = (a: string, b: string) => (/\p{L}-$/u.test(a) ? a + b : `${a} ${b}`);

const maiuscula = (t: string) => t === t.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(t);

interface Aberto {
  nome: string;
  preco: string;
  desc: string;
  /** a linha do nome: a letra dela diz o que é nome e o que é descrição */
  l: Linha;
  /** altura da última linha que entrou */
  y: number;
  /** o preço veio na linha do nome (e não embaixo) */
  aoLado: boolean;
  /** a descrição está vindo depois do preço */
  depois?: true;
}

/** Uma página do cardápio em texto: categoria em maiúsculas, e cada produto numa linha com preço e descrição. */
export function textoDaPagina(ps: Pedaco[]): string {
  // endereço do site, número da página e etiqueta ("Mais pedido") não são produto
  const ls = naOrdem(ps.filter((p) => p.t.trim()).map((p) => ({ ...p, t: p.t.trim() }))).filter((l) => !/^(https?:\/\/|www\.)?[\w-]+(\.[\w-]+)*\.(com|br|io|app|net|site)\b\S*(\s+\d+ de \d+)?$|^(p[áa]g(ina|\.)?\s*)?\d+\s*(de|\/)\s*\d+$|^(mais (pedido|vendido)s?|novidade( da casa)?|novo|destaque)$/i.test(l.t));
  const nomes = ls.filter((l) => PRECO.test(l.t) && temNome(l.t));
  const alturas = (nomes.length ? nomes : ls).map((l) => l.h).sort((a, b) => a - b);
  const nomeH = alturas[Math.floor(alturas.length / 2)] ?? 0;
  const out: string[] = [];
  let item: Aberto | null = null;
  /** linhas ainda sem preço: se o preço vier sozinho embaixo, a primeira é o nome e as outras a descrição */
  let soltas: Linha[] = [];
  const fecha = () => {
    if (item) out.push([item.nome, item.preco, item.desc].filter(Boolean).join(' '));
    out.push(...soltas.map((l) => l.t));
    item = null;
    soltas = [];
  };
  const grande = (l: Linha) => nomeH > 0 && l.h >= nomeH * 1.15 && l.t.length <= 40 && !PRECO.test(l.t);
  /** nome do produto em letra grande, com o preço na linha da descrição: devolve até onde ele vai (0 = é categoria) */
  const nomeGrande = (i: number) => {
    let f = i + 1;
    while (f < ls.length && f - i <= 5 && !grande(ls[f]) && ls[f - 1].y - ls[f].y <= Math.max(ls[f].h, ls[f - 1].h) * 2.6 && ls[f].y < ls[f - 1].y) f++;
    const bloco = ls.slice(i + 1, f);
    const comPreco = bloco.filter((l) => PRECO.test(l.t));
    const frase = (t: string) => /,|\.(\s|$)/.test(t.replace(new RegExp(PRECO.source, 'g'), ''));
    if (comPreco.length !== 1) return 0;
    if (temNome(comPreco[0].t)) return frase(comPreco[0].t) ? f : 0;
    // preço sozinho: se as linhas têm letras diferentes, a primeira é um produto e a de cima é mesmo a categoria
    const texto = bloco.filter((l) => l !== comPreco[0]);
    return texto.length && texto.every((l) => l.fonte === texto[0].fonte && Math.abs(l.h - texto[0].h) < 0.3) && frase(texto.map((l) => l.t).join(' ')) ? f : 0;
  };
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const ate = grande(l) ? nomeGrande(i) : 0;
    if (ate) {
      fecha();
      const bloco = ls.slice(i + 1, ate).map((x) => x.t);
      const preco = (bloco.find((t) => PRECO.test(t))!.match(new RegExp(PRECO.source, 'g')) ?? []).join(' ');
      out.push(`${l.t} ${preco} ${bloco.map((t) => t.replace(new RegExp(PRECO.source, 'g'), '').replace(/\s{2,}/g, ' ').trim()).filter(Boolean).reduce((s, t) => (s ? junta(s, t) : t), '')}`);
      i = ate - 1;
      continue;
    }
    const m = PRECO.exec(l.t);
    if (m) {
      const antes = l.t.slice(0, m.index).trim();
      const nome = antes.replace(/(^|\s+)a partir de:?\s*$/i, '');
      const preco = `${nome === antes ? '' : 'a partir de '}${m[0]}`;
      const acaba = l.t.slice(m.index + m[0].length).trim() === '';
      if (acaba && !nome && soltas.length && soltas.at(-1)!.y - l.y <= Math.max(l.h, soltas.at(-1)!.h) * 2.4) {
        const [n, ...d] = soltas;
        soltas = [];
        fecha();
        item = { nome: n.t, preco, desc: d.reduce((s, x) => (s ? junta(s, x.t) : x.t), ''), l: n, y: l.y, aoLado: false };
        continue;
      }
      fecha();
      if (temNome(nome) && acaba) item = { nome, preco, desc: '', l, y: l.y, aoLado: true };
      else out.push(l.t);
      continue;
    }
    // categoria: letra maior que a dos nomes, ou curta e toda em maiúsculas com a letra diferente da do nome
    const titulo = l.t.length <= 40 && ((nomeH > 0 && l.h >= nomeH * 1.15) || (maiuscula(l.t) && !(item && maiuscula(item.nome) && l.fonte === item.l.fonte)));
    if (titulo) {
      fecha();
      out.push(l.t.toUpperCase());
      continue;
    }
    const a: Aberto | null = item;
    if (a && a.y > l.y && !soltas.length) {
      const vao = a.y - l.y;
      const h = Math.max(l.h, a.l.h);
      const igual = l.fonte === a.l.fonte && Math.abs(l.h - a.l.h) < 0.3;
      // mesma letra do nome e colada nele: o nome continuou na linha de baixo (com vírgula é lista de ingredientes)
      if (igual && a.aoLado && !a.desc && vao <= h * 1.5 && l.t.length <= 20 && !/,/.test(l.t)) a.nome = junta(a.nome, l.t);
      else if (igual ? a.aoLado && vao <= h * 1.5 : vao <= h * 2.2 && (a.aoLado || a.depois || !a.desc)) {
        a.desc = a.desc ? junta(a.desc, l.t) : l.t;
        a.depois = true;
      }
      else {
        fecha();
        soltas = [l];
        continue;
      }
      a.y = l.y;
      continue;
    }
    // longe da linha de cima: é outro assunto
    if (soltas.length && soltas.at(-1)!.y - l.y > Math.max(l.h, soltas.at(-1)!.h) * 2.2) fecha();
    if (item) fecha();
    soltas.push(l);
  }
  fecha();
  return out.join('\n');
}
