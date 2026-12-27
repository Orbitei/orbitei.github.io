/**
 * Destaques da casa: novidade, promoção, combo e recado no topo do catálogo.
 * A loja escolhe o tipo e o produto; o catálogo monta a arte (letra grande, foto, preço de verdade e botão).
 */
import { newId } from './normalize';

export type TipoDestaque = 'novidade' | 'promocao' | 'combo' | 'recado';
export type LetraArte = 'lisa' | 'gorda' | 'pincel' | 'spray' | 'cartaz' | 'corte' | 'rabisco';
export type FundoArte = 'raios' | 'liso' | 'muro';
export const LETRAS_ARTE: { id: LetraArte | ''; nome: string }[] = [
  { id: '', nome: 'Gasta' },
  { id: 'lisa', nome: 'Lisa' },
  { id: 'gorda', nome: 'Gorda' },
  { id: 'pincel', nome: 'Pincel' },
  { id: 'spray', nome: 'Spray' },
  { id: 'cartaz', nome: 'Cartaz' },
  { id: 'corte', nome: 'Corte' },
  { id: 'rabisco', nome: 'Rabisco' },
];
export const FUNDOS_ARTE: { id: FundoArte | ''; nome: string }[] = [
  { id: '', nome: 'Papel rasgado' },
  { id: 'raios', nome: 'Raios' },
  { id: 'liso', nome: 'Liso' },
  { id: 'muro', nome: 'Muro' },
];
/** dominante (fundo), base (faixa de baixo) e contraste (título e preço) */
export type TresCores = [string, string, string];
export const COMBINACOES: { nome: string; cores: TresCores }[] = [
  { nome: 'Brasa', cores: ['#B3170F', '#1A0E0C', '#FFB81C'] },
  { nome: 'Cheddar', cores: ['#FFB81C', '#B3170F', '#1A0E0C'] },
  { nome: 'Noite', cores: ['#141210', '#C8201A', '#FFB81C'] },
  { nome: 'Picles', cores: ['#1F4D2B', '#F4E3BD', '#F2B632'] },
  { nome: 'Creme', cores: ['#F4E3BD', '#1A0E0C', '#C8201A'] },
  { nome: 'Azul elétrico', cores: ['#1437C9', '#0B1033', '#FFD21F'] },
  { nome: 'Uva', cores: ['#4A1A6B', '#1C0B2B', '#FF8A1F'] },
  { nome: 'Rosa choque', cores: ['#E5276F', '#2A0A18', '#FFE14D'] },
];
export const tresCoresDe = (v: unknown): TresCores | undefined => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)) ? (v as TresCores) : undefined);
export interface DestaqueCasa {
  id: string;
  tipo: TipoDestaque;
  ativo: boolean;
  /** obrigatório, menos no recado (nele é só a foto) */
  produto?: string;
  linha1: string;
  linha2: string;
  /** vazio = a frase ou a descrição do produto */
  texto: string;
  /** vazio = o botão padrão do tipo */
  botao: string;
  /** AAAA-MM-DD, vazio = até desligar */
  ate?: string;
  /** troca o fundo escuro pelo da cor da loja (e vice-versa) */
  inverter?: boolean;
  /** sem isto: a letra gasta */
  /** linha pequena em cima do título: “Hoje vamos de” */
  chamada?: string;
  /** sem isto: escuro ou a cor da loja (inverter) */
  cores?: TresCores;
  letra?: LetraArte;
  /** sem isto: papel rasgado */
  fundo?: FundoArte;
}
export interface DestaquePublicado {
  t: 'n' | 'p' | 'c' | 'r';
  i?: string;
  a: string;
  b?: string;
  x?: string;
  k?: string;
  u?: string;
  f?: 1;
  /** letra e fundo da arte */
  z?: string;
  co?: TresCores;
  l?: LetraArte;
  g?: FundoArte;
}

/** mais que isso, um ofusca o outro */
export const MAX_NO_AR = 3;
const MAX_GUARDADOS = 12;
export const LINHA_MAX = 16;
export const TIPOS_DESTAQUE: { id: TipoDestaque; nome: string; dica: string; botao: string }[] = [
  { id: 'novidade', nome: 'Novidade', dica: 'Lançou um lanche. Preço normal, sem nada riscado, com o selo “Novo na casa”.', botao: 'Quero provar' },
  { id: 'promocao', nome: 'Promoção', dica: 'Mostra o preço de antes e o selo com a % de desconto.', botao: 'Aproveitar' },
  { id: 'combo', nome: 'Combo', dica: 'Um combo do cardápio, com o preço dele.', botao: 'Quero esse combo' },
  { id: 'recado', nome: 'Recado', dica: 'Um aviso: horário especial, feriado, evento. Sem preço.', botao: 'Pedir agora' },
];
const LETRA = { novidade: 'n', promocao: 'p', combo: 'c', recado: 'r' } as const;
const txt = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').slice(0, n) : '');
const dia = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** "Combo do Chef Individual" → ["Combo do", "Chef Individual"]: duas linhas com tamanho parecido. */
export function dividirTitulo(nome: string): [string, string] {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return [(p[0] ?? '').slice(0, LINHA_MAX), ''];
  let melhor = 1;
  let dif = Infinity;
  for (let i = 1; i < p.length; i++) {
    const d = Math.abs(p.slice(0, i).join(' ').length - p.slice(i).join(' ').length);
    if (d < dif) {
      dif = d;
      melhor = i;
    }
  }
  return [p.slice(0, melhor).join(' ').slice(0, LINHA_MAX), p.slice(melhor).join(' ').slice(0, LINHA_MAX)];
}

export function novoDestaque(tipo: TipoDestaque, produto?: { id: string; nome: string }): DestaqueCasa {
  const [linha1, linha2] = produto ? dividirTitulo(produto.nome) : ['', ''];
  return { id: newId(), tipo, ativo: true, ...(produto ? { produto: produto.id } : {}), linha1, linha2, texto: '', botao: '' };
}

/** Lê o que está guardado. Quem usava a "Novidade da casa" antiga continua com ela, no formato novo. */
export function casaDe(raw: unknown, antiga?: { ativo: boolean; titulo: string; texto: string; produtos: string[]; ate?: string }): DestaqueCasa[] {
  if (!Array.isArray(raw))
    return (antiga?.produtos ?? []).slice(0, MAX_NO_AR).map((produto, k) => {
      const [linha1, linha2] = k === 0 && antiga!.titulo.trim() ? dividirTitulo(antiga!.titulo) : ['Novo na', 'casa'];
      return { id: `nov-${produto}`, tipo: 'novidade' as const, ativo: antiga!.ativo, produto, linha1, linha2, texto: k === 0 ? txt(antiga!.texto, 90) : '', botao: '', ...(antiga!.ate ? { ate: antiga!.ate } : {}) };
    });
  return raw.slice(0, MAX_GUARDADOS).flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const r = x as Record<string, unknown>;
    if (!TIPOS_DESTAQUE.some((t) => t.id === r.tipo) || typeof r.id !== 'string') return [];
    const ate = dia(r.ate);
    return [{ id: r.id.slice(0, 64), tipo: r.tipo as TipoDestaque, ativo: r.ativo === true, ...(typeof r.produto === 'string' && r.produto ? { produto: r.produto.slice(0, 64) } : {}), linha1: txt(r.linha1, LINHA_MAX), linha2: txt(r.linha2, LINHA_MAX), texto: txt(r.texto, 90), botao: txt(r.botao, 24), ...(ate ? { ate } : {}), ...(r.inverter === true ? { inverter: true } : {}), ...(txt(r.chamada, LINHA_MAX).trim() ? { chamada: txt(r.chamada, LINHA_MAX) } : {}), ...(tresCoresDe(r.cores) ? { cores: tresCoresDe(r.cores) } : {}), ...(LETRAS_ARTE.some((l) => l.id && l.id === r.letra) ? { letra: r.letra as LetraArte } : {}), ...(FUNDOS_ARTE.some((l) => l.id && l.id === r.fundo) ? { fundo: r.fundo as FundoArte } : {}) }];
  });
}

export type Situacao = 'no-ar' | 'desligado' | 'venceu' | 'sem-produto' | 'sem-titulo' | 'fila';
/** Por que cada cartão está ou não no ar, na ordem da lista (só os 3 primeiros que valem aparecem). */
export function situacoes(lista: DestaqueCasa[], noCatalogo: Set<string>, hoje: string): Situacao[] {
  let n = 0;
  return lista.map((d) => {
    if (!d.ativo) return 'desligado';
    if (d.ate && d.ate < hoje) return 'venceu';
    if (!d.linha1.trim() && !d.linha2.trim()) return 'sem-titulo';
    if (d.tipo !== 'recado' && (!d.produto || !noCatalogo.has(d.produto))) return 'sem-produto';
    return ++n > MAX_NO_AR ? 'fila' : 'no-ar';
  });
}

export function casaParaCardapio(lista: DestaqueCasa[], noCatalogo: Set<string>, hoje: string): DestaquePublicado[] {
  const s = situacoes(lista, noCatalogo, hoje);
  return lista.filter((_, k) => s[k] === 'no-ar').map((d) => {
    const [a, b] = [d.linha1.trim(), d.linha2.trim()].filter(Boolean);
    return { t: LETRA[d.tipo], ...(d.produto && noCatalogo.has(d.produto) ? { i: d.produto } : {}), a, ...(b ? { b } : {}), ...(d.texto.trim() ? { x: d.texto.trim() } : {}), ...(d.botao.trim() ? { k: d.botao.trim() } : {}), ...(d.ate ? { u: d.ate } : {}), ...(d.inverter ? { f: 1 as const } : {}), ...(d.chamada?.trim() ? { z: d.chamada.trim() } : {}), ...(d.cores ? { co: d.cores } : {}), ...(d.letra ? { l: d.letra } : {}), ...(d.fundo ? { g: d.fundo } : {}) };
  });
}
