/**
 * Amarra a descrição do produto ("pão brioche, blend 90 g, cheddar e maionese da casa") aos ingredientes
 * da Ficha técnica: o que bate liga, o que parece pergunta, o que não existe vira ingrediente novo.
 */
import type { Product } from '../types';
import type { FichasTecnicas, Insumo, ItemFicha, UnidadeFicha } from './ficha';
import { norm } from './normalize';

export interface ParteDescricao {
  /** como está escrito */
  texto: string;
  /** só o nome, sem quantidade ("blend") */
  nome: string;
  qtd?: number;
  unidade?: UnidadeFicha;
}

const UN: Record<string, UnidadeFicha> = { g: 'g', gr: 'g', grs: 'g', grama: 'g', gramas: 'g', kg: 'kg', ml: 'ml', l: 'L', litro: 'L', litros: 'L', un: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', fatia: 'un', fatias: 'un' };
// palavras que não são ingrediente
const VAZIAS = /^(com|de|do|da|e|no|na|mais|o|a|os|as|molho|acompanha|acompanhamento|servido|servida)$/;

/** Divide a descrição em partes, com a quantidade quando está escrita. */
export function lerDescricao(texto: string | undefined): ParteDescricao[] {
  if (!texto?.trim()) return [];
  const pedacos = texto
    .replace(/^[^:,]{1,40}:\s*/, '')
    .replace(/\(([^)]*)\)/g, ', $1')
    .split(/\s*(?:[,;+\n•·|/]|\s-\s|\s+e\s+|\s+com\s+)\s*/i)
    .map((x) => x.trim().replace(/[.!:]+$/, ''))
    .filter(Boolean);
  const out: ParteDescricao[] = [];
  const vistos = new Set<string>();
  for (const p of pedacos) {
    let resto = p;
    let qtd: number | undefined;
    let unidade: UnidadeFicha | undefined;
    const mq = /(\d+(?:[.,]\d+)?)\s*(kg|gr?s?|gramas?|ml|l|litros?|un|und|unid|unidades?|fatias?)\b\.?/i.exec(resto);
    if (mq) {
      qtd = Number(mq[1].replace(',', '.'));
      unidade = UN[mq[2].toLowerCase()];
      resto = (resto.slice(0, mq.index) + resto.slice(mq.index + mq[0].length)).trim();
      // "2 blends 90 g" = 180 g
      const vezes = /^(\d+)\s*x?\s+(?=\D)/i.exec(resto);
      if (vezes && unidade !== 'un') {
        qtd = qtd * Number(vezes[1]);
        resto = resto.slice(vezes[0].length).trim();
      }
    } else {
      const mx = /^(\d+)\s*x\s+|^(\d+)\s+(?=\D)/i.exec(resto);
      if (mx) {
        qtd = Number(mx[1] ?? mx[2]);
        unidade = 'un';
        resto = resto.slice(mx[0].length).trim();
      }
    }
    resto = resto.replace(/^(de|do|da|com)\s+/i, '').trim();
    const chave = norm(resto);
    if (!chave || chave.length < 2 || VAZIAS.test(chave) || /^\d+$/.test(chave) || vistos.has(chave)) continue;
    vistos.add(chave);
    out.push({ texto: p, nome: resto.charAt(0).toUpperCase() + resto.slice(1), ...(qtd && qtd > 0 && unidade ? { qtd, unidade } : {}) });
  }
  return out.slice(0, 20);
}

const singular = (s: string) => s.replace(/(oes|aes)$/, 'ao').replace(/(ns)$/, 'm').replace(/s$/, '');
const palavras = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !VAZIAS.test(w)).map(singular);

/** O que a parte da descrição é: um ingrediente da Ficha ou outro produto da loja (num combo: o lanche, a batata, o refri). */
export type Alvo = { tipo: 'insumo'; insumo: Insumo; nome: string } | { tipo: 'produto'; produto: Pick<Product, 'id' | 'nome'>; nome: string };
export type Casamento = { estado: 'ligado'; alvo: Alvo } | { estado: 'parecido'; alvo: Alvo } | { estado: 'novo' };

const alvoInsumo = (i: Insumo): Alvo => ({ tipo: 'insumo', insumo: i, nome: i.nome });
const alvoProduto = (p: Pick<Product, 'id' | 'nome'>): Alvo => ({ tipo: 'produto', produto: p, nome: p.nome });

function nota(parte: string, nome: string): number {
  const n = singular(norm(parte));
  const pw = palavras(parte);
  const iw = palavras(nome);
  if (!iw.length || !pw.length) return 0;
  const comum = pw.filter((w) => iw.includes(w)).length;
  const comeca = norm(nome).startsWith(n) || n.startsWith(norm(nome));
  return comum || comeca ? comum / Math.max(pw.length, iw.length) + (comeca ? 0.5 : 0) : 0;
}

/**
 * Procura o que é: nome igual = ligado; palavras em comum = parecido; nada = novo.
 * Combo (ou quando a parte é o nome de outro produto): procura primeiro nos produtos da loja.
 */
export function casar(parte: ParteDescricao, insumos: Insumo[], produtos: Pick<Product, 'id' | 'nome'>[] = [], ehCombo = false): Casamento {
  const n = singular(norm(parte.nome));
  const comida = insumos.filter((i) => !i.embalagem);
  const prodIgual = produtos.find((p) => singular(norm(p.nome)) === n);
  const insIgual = comida.find((i) => singular(norm(i.nome)) === n);
  if (ehCombo && prodIgual) return { estado: 'ligado', alvo: alvoProduto(prodIgual) };
  if (insIgual) return { estado: 'ligado', alvo: alvoInsumo(insIgual) };
  if (prodIgual) return { estado: 'ligado', alvo: alvoProduto(prodIgual) };
  let melhor: { a: Alvo; nota: number } | null = null;
  for (const i of comida) {
    const x = nota(parte.nome, i.nome);
    if (x > 0 && (!melhor || x > melhor.nota)) melhor = { a: alvoInsumo(i), nota: x };
  }
  for (const p of produtos) {
    const x = nota(parte.nome, p.nome) + (ehCombo ? 0.2 : 0);
    if (x > 0.2 && (!melhor || x > melhor.nota)) melhor = { a: alvoProduto(p), nota: x };
  }
  return melhor && melhor.nota >= 0.34 ? { estado: 'parecido', alvo: melhor.a } : { estado: 'novo' };
}

/** Item da receita para o alvo (produto = 1 un, ou a quantidade escrita, ex.: "2 Smash"). */
export function itemDoAlvo(alvo: Alvo, parte: ParteDescricao, ft: FichasTecnicas): ItemFicha {
  if (alvo.tipo === 'produto') return { tipo: 'produto', id: alvo.produto.id, qtd: parte.qtd && parte.unidade === 'un' ? parte.qtd : 1, unidade: 'un' };
  return itemPara(alvo.insumo, parte, ft);
}

/** Quanto pôr na receita: o que está escrito; senão o que já se usa desse ingrediente em outro produto; senão um padrão. */
export function itemPara(insumo: Insumo, parte: ParteDescricao, ft: FichasTecnicas): ItemFicha {
  const base = insumo.unidade === 'kg' ? 'g' : insumo.unidade === 'L' ? 'ml' : insumo.unidade;
  const compativel = (u?: UnidadeFicha) => !!u && (u === 'un' ? base === 'un' : u === 'g' || u === 'kg' ? base === 'g' : base === 'ml');
  if (parte.qtd && compativel(parte.unidade)) return { tipo: 'insumo', id: insumo.id, qtd: parte.qtd, unidade: parte.unidade! };
  for (const f of ft.fichas) {
    const ja = f.itens.find((x) => x.tipo === 'insumo' && x.id === insumo.id);
    if (ja) return { ...ja };
  }
  // molho, maionese, óleo: dividir a compra é mais fácil do que pesar
  if (base !== 'un') return { tipo: 'insumo', id: insumo.id, qtd: 100, unidade: base, rende: 40 };
  return { tipo: 'insumo', id: insumo.id, qtd: parte.qtd && parte.unidade === 'un' ? parte.qtd : 1, unidade: 'un' };
}

export interface LeituraProduto {
  parte: ParteDescricao;
  casa: Casamento;
  /** já está na receita */
  naReceita: boolean;
  /** a pessoa disse que não entra */
  ignorado?: boolean;
}

export const ehComboNome = (p: Pick<Product, 'nome' | 'categoria'>) => /combo|kit|promo/i.test(`${p.categoria} ${p.nome}`);

export function lerProduto(p: Pick<Product, 'id' | 'ingredientes' | 'nome' | 'categoria'>, ft: FichasTecnicas, produtos: Pick<Product, 'id' | 'nome'>[] = []): LeituraProduto[] {
  const ficha = ft.fichas.find((f) => f.produtoId === p.id);
  const ids = new Set((ficha?.itens ?? []).map((i) => `${i.tipo}:${i.id}`));
  const outros = produtos.filter((x) => x.id !== p.id);
  const ignorar = new Set(ficha?.ignorar ?? []);
  return lerDescricao(p.ingredientes).map((parte) => {
    const casa = casar(parte, ft.insumos, outros, ehComboNome(p));
    const chave = casa.estado === 'novo' ? '' : casa.alvo.tipo === 'insumo' ? `insumo:${casa.alvo.insumo.id}` : `produto:${casa.alvo.produto.id}`;
    return { parte, casa, naReceita: !!chave && ids.has(chave), ignorado: ignorar.has(norm(parte.nome)) };
  });
}

/** Quantas coisas da descrição ainda não estão na receita (nem foram marcadas "não entra"). Só conta se já há receita. */
export function pendentesDaDescricao(p: Pick<Product, 'id' | 'ingredientes' | 'nome' | 'categoria'>, ft: FichasTecnicas, produtos: Pick<Product, 'id' | 'nome'>[] = []): number {
  const ficha = ft.fichas.find((f) => f.produtoId === p.id);
  if (!ficha?.itens.length || !p.ingredientes?.trim()) return 0;
  return lerProduto(p, ft, produtos).filter((l) => !l.naReceita && !l.ignorado).length;
}

/** Marca partes da descrição como "não entra na receita" (fica guardado na ficha). */
export function ignorarNaReceita(ft: FichasTecnicas, produtoId: string, nomes: string[]): FichasTecnicas {
  if (!nomes.length) return ft;
  const atual = ft.fichas.find((f) => f.produtoId === produtoId) ?? { produtoId, itens: [] };
  const ign = [...new Set([...(atual.ignorar ?? []), ...nomes.map((n) => norm(n))])].slice(0, 30);
  return { ...ft, fichas: [...ft.fichas.filter((f) => f.produtoId !== produtoId), { ...atual, ignorar: ign }] };
}

/** Põe na receita os ingredientes dados (sem repetir). */
export function porNaReceita(ft: FichasTecnicas, produtoId: string, itens: ItemFicha[]): FichasTecnicas {
  const atual = ft.fichas.find((f) => f.produtoId === produtoId) ?? { produtoId, itens: [] };
  const ja = new Set(atual.itens.map((i) => `${i.tipo}:${i.id}`));
  const novos = itens.filter((i) => !ja.has(`${i.tipo}:${i.id}`) && (ja.add(`${i.tipo}:${i.id}`), true));
  if (!novos.length) return ft;
  return { ...ft, fichas: [...ft.fichas.filter((f) => f.produtoId !== produtoId), { ...atual, itens: [...atual.itens, ...novos] }] };
}

/** Em todos os produtos com descrição: liga só o que bate certinho com um ingrediente. Devolve quantos itens pôs. */
export function ligarCertinhos(ft: FichasTecnicas, produtos: Pick<Product, 'id' | 'ingredientes' | 'nome' | 'categoria'>[]): { ft: FichasTecnicas; itens: number; produtos: number } {
  let out = ft;
  let itens = 0;
  let prods = 0;
  for (const p of produtos) {
    const novos = lerProduto(p, out, produtos)
      .filter((l) => l.casa.estado === 'ligado' && !l.naReceita)
      .map((l) => itemDoAlvo((l.casa as { alvo: Alvo }).alvo, l.parte, out));
    if (!novos.length) continue;
    out = porNaReceita(out, p.id, novos);
    itens += novos.length;
    prods++;
  }
  return { ft: out, itens, produtos: prods };
}
