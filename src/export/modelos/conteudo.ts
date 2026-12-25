/**
 * Conteúdo dos modelos do cardápio em PDF. Regra da casa: nome, descrição e preço saem IGUAIS ao catálogo.
 * Nada é encurtado; se não couber, quem se ajusta é o desenho. O que puder virar tabela só vira se der para
 * remontar cada produto exatamente como estava (senão volta a ser lista).
 */
import { formatBRL } from '../../core/money';
import type { CardapioArquivo, ItemCardapio } from '../../core/vitrine';
import { limparTextoPdf } from '../cardapioPdf';

const T = limparTextoPdf;
export const valor = (c: number): string => formatBRL(c).replace(/^R\$\s*/, '').trim();

export interface ItemPdf {
  id: string;
  nome: string;
  desc: string;
  preco: string;
  /** "100 g", "litro"… vazio quando é por unidade */
  un: string;
  antes: string;
  selo: string;
}
export interface Coluna {
  nome: string;
  /** o que muda nesta coluna, ex.: "2 lanches + refrigerante 1L" */
  sub: string;
}
export type Bloco =
  | { tipo: 'lista'; titulo: string; itens: ItemPdf[] }
  | { tipo: 'tabela'; titulo: string; nota: string; colunas: Coluna[]; linhas: { nome: string; sub: string; precos: string[]; ids: string[] }[] }
  | { tipo: 'adicionais'; titulo: string; itens: ItemPdf[] };

export function itemPdf(it: ItemCardapio): ItemPdf {
  const peso = it.pk != null;
  const v = (c: number) => valor(peso ? Math.round(c / 10) : c);
  return {
    id: it.i,
    nome: T(it.n),
    desc: T(it.ig || it.u || it.ch || ''),
    preco: v(it.pk ?? it.pu ?? 0),
    un: peso ? '100 g' : it.ud && !/^(un|unidade)$/i.test(it.ud) ? T(it.ud) : '',
    antes: it.pa ? v(it.pa) : '',
    selo: T(it.s ?? ''),
  };
}

const TAMANHOS = /^(individual|solo|casal|dupla|duplo|fam[ií]lia|pequen[oa]|m[eé]di[oa]|grande|gigante|mini|broto|p|m|g|gg|\d+([.,]\d+)?\s?(ml|l|g|kg|cm|un|fatias|peda[cç]os))$/i;

type Tabela = Extract<Bloco, { tipo: 'tabela' }>;

/** Volta da tabela para nome e descrição de cada produto. É a prova de que nada se perdeu. */
export function remontar(t: Tabela, prefixo: string): Map<string, { nome: string; partes: string[]; preco: string }> {
  const m = new Map<string, { nome: string; partes: string[]; preco: string }>();
  for (const l of t.linhas)
    t.colunas.forEach((c, k) => {
      const comum = t.nota ? t.nota.replace(/^Todos com /, '').split(' + ') : [];
      const col = c.sub ? c.sub.split(' + ') : [];
      const qtd = /^(\d+) (lanches?|unidades?)$/.exec(col[0] ?? '');
      const partes = [qtd ? `${qtd[1]} ${l.sub}` : l.sub, ...comum, ...(qtd ? col.slice(1) : col)].filter(Boolean);
      m.set(l.ids[k], { nome: [prefixo, l.nome, c.nome].filter(Boolean).join(' '), partes, preco: l.precos[k] });
    });
  return m;
}
const pedacos = (d: string) => d.replace(/\.$/, '').split(' + ').map((x) => x.trim()).filter(Boolean);
const mesmas = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');

/** Produtos que só mudam de tamanho (Combo X Individual/Casal/Família) viram uma tabela. null = não dá sem perder algo. */
export function tabelaDeTamanhos(titulo: string, itens: ItemPdf[], restaurante = true): Tabela | null {
  if (itens.length < 4 || itens.some((i) => i.un || i.antes || i.selo)) return null;
  const partes = itens.map((i) => {
    const m = /^(.*\S)\s+(\S+(?:\s?(?:ml|l|g|kg|cm))?)$/i.exec(i.nome);
    return m && TAMANHOS.test(m[2]) ? { i, base: m[1], tam: m[2] } : null;
  });
  if (partes.some((p) => !p)) return null;
  const ps = partes as { i: ItemPdf; base: string; tam: string }[];
  const bases = [...new Set(ps.map((p) => p.base))];
  const tams = [...new Set(ps.map((p) => p.tam))];
  if (bases.length < 2 || tams.length < 2 || tams.length > 4 || ps.length !== bases.length * tams.length) return null;
  const acha = (b: string, t: string) => ps.find((p) => p.base === b && p.tam === t)?.i;
  if (bases.some((b) => tams.some((t) => !acha(b, t)))) return null;
  const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
  const soma = (t: string) => bases.reduce((s, b) => s + num(acha(b, t)!.preco), 0);
  tams.sort((a, b) => soma(a) - soma(b));
  bases.sort((a, b) => num(acha(a, tams[0])!.preco) - num(acha(b, tams[0])!.preco));

  // palavra que abre todos os nomes ("Combo") sai das linhas e vai para o cabeçalho
  const primeira = bases[0].split(' ')[0];
  const prefixo = bases.every((b) => b.startsWith(`${primeira} `)) ? primeira : '';

  // descrição: o que é de todos vai na nota; o que é da coluna, no cabeçalho; o que é da linha, embaixo do nome
  const d = bases.map((b) => tams.map((t) => pedacos(acha(b, t)!.desc)));
  const todas = d.flat();
  const comum = todas[0].filter((x) => todas.every((l) => l.includes(x)));
  const colSub: string[] = [];
  const linSub: string[] = bases.map(() => '');
  const resto = d.map((l) => l.map((x) => x.filter((y) => !comum.includes(y))));
  for (let c = 0; c < tams.length; c++) {
    const daCol = resto[0][c].filter((x) => resto.every((l) => l[c].includes(x)));
    const sobra = resto.map((l) => l[c].filter((x) => !daCol.includes(x)));
    if (sobra.some((s) => s.length > 1)) return null;
    // "2 Jotta Classic": a quantidade é da coluna, o lanche é da linha
    const q = sobra.map((s) => /^(\d+) (.+)$/.exec(s[0] ?? ''));
    const qs = new Set(q.map((m) => m?.[1] ?? ''));
    let abre = '';
    sobra.forEach((s, l) => {
      const nome = qs.size === 1 && q[l] ? q[l]![2] : (s[0] ?? '');
      if (c === 0) linSub[l] = nome;
      else if (linSub[l] !== nome) linSub[l] = '\u0000';
    });
    if (qs.size === 1 && q[0]) abre = `${q[0][1]} ${restaurante ? (q[0][1] === '1' ? 'lanche' : 'lanches') : q[0][1] === '1' ? 'unidade' : 'unidades'}`;
    colSub.push([abre, ...daCol].filter(Boolean).join(' + '));
  }
  if (linSub.includes('\u0000')) return null;
  const t: Tabela = {
    tipo: 'tabela',
    titulo,
    nota: comum.length ? `Todos com ${comum.join(' + ')}` : '',
    colunas: tams.map((nome, c) => ({ nome, sub: colSub[c] })),
    linhas: bases.map((b, l) => ({
      nome: prefixo ? b.slice(prefixo.length + 1) : b,
      sub: linSub[l],
      precos: tams.map((x) => acha(b, x)!.preco),
      ids: tams.map((x) => acha(b, x)!.id),
    })),
  };
  // prova real: remonta tudo e compara com o original
  const volta = remontar(t, prefixo);
  for (const i of itens) {
    const r = volta.get(i.id);
    if (!r || r.nome !== i.nome || r.preco !== i.preco || !mesmas(r.partes, pedacos(i.desc))) return null;
  }
  return t;
}

/** Todos os blocos do cardápio, na ordem do catálogo. Produto em falta fica de fora; o resto entra uma vez só. */
export function blocosDoCardapio(a: CardapioArquivo, sem: string[] = []): Bloco[] {
  const topo = new Set(['Ofertas', 'Mais vendidos', 'Chegou agora']);
  const reais = a.categorias.filter((c, i) => !(topo.has(c.nome) && c.itens.every((x) => a.categorias.some((d, j) => j !== i && !topo.has(d.nome) && d.itens.some((y) => y.i === x.i)))));
  const vistos = new Set<string>();
  const blocos: Bloco[] = [];
  for (const c of reais) {
    if (sem.includes(c.nome)) continue;
    const itens = c.itens.filter((i) => !i.eg && !vistos.has(i.i) && (vistos.add(i.i), true)).map(itemPdf);
    if (!itens.length) continue;
    blocos.push(tabelaDeTamanhos(T(c.nome), itens, a.loja.estilo === 'restaurante') ?? { tipo: 'lista', titulo: T(c.nome), itens });
  }
  const usados = a.categorias.some((c) => c.itens.some((i) => i.ua)) || !!a.ms?.length;
  const ads = (a.ad ?? []).filter((x) => x.n.trim());
  if (ads.length && usados) blocos.push({ tipo: 'adicionais', titulo: 'Adicionais', itens: ads.map((x) => ({ id: `ad:${x.i}`, nome: T(x.n), desc: '', preco: `+${valor(x.p)}`, un: '', antes: '', selo: '' })) });
  return blocos;
}

/** Marca do que está escrito no cardápio: mudou nome, preço, descrição ou saiu item, muda a marca. */
export function marcaDoCardapio(a: CardapioArquivo): string {
  let h = 5381;
  const s = JSON.stringify(blocosDoCardapio(a));
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
