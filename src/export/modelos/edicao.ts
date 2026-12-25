/** Ajustes que a loja faz em cada modelo do cardápio em PDF (fundo, cor, textos, partes). Guardados com a loja, na nuvem. */
import type { ModeloId } from './desenho';

export type Textura = 'lisa' | 'papel' | 'desenhos' | 'madeira';
export type Parte = 'logo' | 'slogan' | 'capa' | 'fotos' | 'carimbo' | 'descricoes' | 'adicionais' | 'info' | 'contatos';
export interface Edicao {
  /** cor do fundo (#RRGGBB); sem isto, a do modelo */
  cor?: string;
  textura?: Textura;
  /** cor dos títulos, tarjas e botões */
  destaque?: string;
  titulo?: string;
  slogan?: string;
  botao?: string;
  esconder?: Parte[];
  /** nomes das seções, na ordem escolhida */
  ordem?: string[];
}
export type Edicoes = Partial<Record<ModeloId, Edicao>>;

export const TEXTURAS: { id: Textura; nome: string }[] = [
  { id: 'lisa', nome: 'Liso' },
  { id: 'papel', nome: 'Papel' },
  { id: 'desenhos', nome: 'Desenhos' },
  { id: 'madeira', nome: 'Madeira' },
];
export const PARTES: { id: Parte; nome: string; so?: ModeloId }[] = [
  { id: 'logo', nome: 'Logo' },
  { id: 'slogan', nome: 'Frase da loja' },
  { id: 'capa', nome: 'Produto em destaque' },
  { id: 'fotos', nome: 'Fotos menores' },
  { id: 'carimbo', nome: 'Carimbo redondo', so: 'kraft' },
  { id: 'descricoes', nome: 'Descrição dos produtos' },
  { id: 'info', nome: 'Horário, pagamento e endereço' },
  { id: 'contatos', nome: 'Telefone e Instagram' },
];
export const FUNDOS_PRONTOS: Record<Exclude<ModeloId, 'lousa'>, [string, string][]> = {
  kraft: [['Kraft', ''], ['Branco', '#F6F1E7'], ['Mostarda', '#E9B33A'], ['Preto', '#1B1816'], ['Verde', '#23382B'], ['Azul', '#1F3347']],
  pincelada: [['Preto', ''], ['Grafite', '#2A2C30'], ['Vinho', '#3A0F12'], ['Verde', '#14261D'], ['Azul', '#111C2E'], ['Claro', '#F7F3EA']],
  faroeste: [['Palha', ''], ['Claro', '#F3ECDD'], ['Areia', '#D9B98A'], ['Couro', '#4A2E1C'], ['Preto', '#1D1815'], ['Verde', '#22352A']],
};
export const DESTAQUES: [string, string][] = [['Do modelo', ''], ['Vermelho', '#C62320'], ['Amarelo', '#FFB81C'], ['Laranja', '#F26A21'], ['Verde', '#2E7D4F'], ['Azul', '#2563A8'], ['Rosa', '#CF3A6C'], ['Preto', '#1A1A1A']];

const cor = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : undefined);
const texto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);

export function edicaoDe(raw: unknown): Edicao {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const e: Edicao = {
    cor: cor(r.cor),
    textura: TEXTURAS.find((t) => t.id === r.textura)?.id,
    destaque: cor(r.destaque),
    titulo: texto(r.titulo, 18),
    slogan: texto(r.slogan, 70),
    botao: texto(r.botao, 22),
    esconder: Array.isArray(r.esconder) ? [...PARTES.map((p) => p.id), 'adicionais' as const].filter((p) => (r.esconder as unknown[]).includes(p)) : undefined,
    ordem: Array.isArray(r.ordem) ? r.ordem.filter((x): x is string => typeof x === 'string').slice(0, 60) : undefined,
  };
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as Edicao;
}
export function edicoesDe(raw: unknown): Edicoes | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o: Edicoes = {};
  for (const m of ['lousa', 'kraft', 'pincelada', 'faroeste'] as const) {
    const e = edicaoDe((raw as Record<string, unknown>)[m]);
    if (Object.keys(e).length) o[m] = e;
  }
  return Object.keys(o).length ? o : undefined;
}
/** Põe na ordem escolhida; o que a loja criou depois fica no fim, na ordem do catálogo. */
export function ordenar<X>(l: X[], nome: (x: X) => string, ordem?: string[]): X[] {
  if (!ordem?.length) return l;
  const pos = (x: X) => {
    const i = ordem.indexOf(nome(x));
    return i < 0 ? ordem.length : i;
  };
  return l.map((x, i) => ({ x, i })).sort((a, b) => pos(a.x) - pos(b.x) || a.i - b.i).map((k) => k.x);
}
