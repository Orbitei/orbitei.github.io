/**
 * Painel com a cara da loja (white-label): a porta {site}/{loja}/painel, a marca lida do catálogo público,
 * as cores do painel com contraste AA e o resumo do dia do Início. Tudo puro, para testar.
 */
import { temaDoPainelPronto } from './temasPainel';
import type { Colors, Product, Venda } from '../types';
import { RESERVADOS } from './lojas';
import { diaLocal } from './vendas';

const LINK = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

/** Loja indicada no endereço do painel (?loja=jottav, que o 404.html monta a partir de /jottav/painel). '' = nenhuma. */
export function lojaDaPorta(search: string): string {
  const m = /[?&]loja=([^&#]*)/.exec(search || '');
  if (!m) return '';
  let id = '';
  try {
    id = decodeURIComponent(m[1]).toLowerCase();
  } catch {
    return '';
  }
  return LINK.test(id) && !id.includes('--') && !RESERVADOS.includes(id) ? id : '';
}

/** Endereço sem o ?loja= (quando a pessoa troca para outra loja, o recarregar não volta para a da porta). */
export function semLojaNoEndereco(search: string): string {
  const resto = (search || '').replace(/^\?/, '').split('&').filter((x) => x && !/^loja=/.test(x));
  return resto.length ? `?${resto.join('&')}` : '';
}

export interface MarcaLoja {
  nome: string;
  logo: string | null;
  cores: Colors;
}

const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

/**
 * Marca da loja a partir do catálogo público (lojas/{loja}/publico/cardapio, campo json).
 * Só nome, logo e cores; o resto do catálogo é ignorado. null quando não há publicação válida.
 */
export function marcaDoCardapio(json: unknown): MarcaLoja | null {
  let d: unknown = json;
  if (typeof json === 'string') {
    try {
      d = JSON.parse(json);
    } catch {
      return null;
    }
  }
  const l = (d as { loja?: Record<string, unknown> } | null)?.loja;
  if (!l || typeof l !== 'object') return null;
  const nome = typeof l.nome === 'string' ? l.nome.trim().slice(0, 80) : '';
  if (!nome) return null;
  const c = (l.cores ?? {}) as Record<string, unknown>;
  const logo = typeof l.logo === 'string' && /^(data:image\/|https:\/\/)/.test(l.logo) ? l.logo : null;
  return {
    nome,
    logo,
    cores: { primaria: hex(c.p) ? c.p : '#24392C', destaque: hex(c.d) ? c.d : '#D2702F', fundo: hex(c.f) ? c.f : '#EFEBE1' },
  };
}

// ---------- contraste ----------
function rgb(h: string): [number, number, number] {
  const x = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as [number, number, number];
}
function misturar(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('');
}
function lum(h: string): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb(h);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contraste(a: string, b: string): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export const CLARO = '#FFFFFF';
export const ESCURO = '#17231A';

/**
 * Fundo e texto legíveis (AA, 4,5:1). O texto é branco ou tinta, o que contrastar mais;
 * se nenhum chegar a 4,5 (cores médias), o fundo escurece ou clareia um pouco até chegar.
 */
export function parLegivel(fundo: string): { fundo: string; texto: string } {
  let f = fundo;
  for (let i = 0; i <= 20; i++) {
    const texto = contraste(f, CLARO) >= contraste(f, ESCURO) ? CLARO : ESCURO;
    if (contraste(f, texto) >= 4.5) return { fundo: f, texto };
    f = misturar(fundo, texto === CLARO ? '#000000' : '#FFFFFF', (i + 1) * 0.05);
  }
  return { fundo: '#000000', texto: CLARO };
}

/** A cor escurece (ou clareia) só o necessário para ser lida como texto sobre `sobre` (AA). */
export function corDeTexto(cor: string, sobre: string, minimo = 4.5): string {
  if (contraste(cor, sobre) >= minimo) return cor;
  const alvo = lum(sobre) > 0.4 ? '#000000' : '#FFFFFF';
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = misturar(cor, alvo, t);
    if (contraste(c, sobre) >= minimo) return c;
  }
  return alvo;
}

/** O papel (fundo das telas) precisa ser claro: o texto do sistema é tinta. Fundo escuro vira claro. */
export function papelLegivel(fundo: string): string {
  return corDeTexto(fundo, ESCURO, 7);
}

/** Variáveis CSS do painel a partir das cores da loja, todas com contraste AA. */
export function temaDoPainel(c: Partial<Colors>): Record<string, string> {
  const prim = hex(c.primaria) ? c.primaria : '#24392C';
  const dest = hex(c.destaque) ? c.destaque : '#D2702F';
  const papel = papelLegivel(hex(c.fundo) ? c.fundo : '#EFEBE1');
  // principal como texto: legível sobre o tom suave dele mesmo (o mais escuro dos fundos claros)
  let primaria = prim;
  for (let i = 0; i < 10; i++) {
    const suave = misturar(primaria, '#FFFFFF', 0.88);
    const ok = corDeTexto(primaria, suave);
    if (ok === primaria) break;
    primaria = ok;
  }
  const botao = parLegivel(primaria);
  const escuro = parLegivel(misturar(prim, '#000000', 0.38));
  const destaque = parLegivel(dest);
  const pronto = temaDoPainelPronto(c);
  const destaqueSuave = misturar(dest, '#FFFFFF', 0.86);
  return {
    '--primary': botao.fundo,
    '--on-primary': pronto ? papel : botao.texto,
    // no tema pronto o menu é a própria cor dominante, com o texto na cor de base
    '--primary-dark': pronto ? prim : escuro.fundo,
    '--on-dark': pronto ? papel : escuro.texto,
    '--base': papel,
    '--primary-soft': misturar(botao.fundo, '#FFFFFF', 0.88),
    '--accent': destaque.fundo,
    '--on-accent': destaque.texto,
    '--accent-soft': destaqueSuave,
    '--accent-ink': corDeTexto(dest, destaqueSuave),
    '--paper': papel,
    '--bg': misturar(papel, '#FFFFFF', pronto ? 0.72 : 0.55),
    '--bg-2': misturar(papel, '#FFFFFF', 0.25),
  };
}

// ---------- Início da loja ----------
export interface ResumoDia {
  vendas: number;
  total: number;
  pedidosNovos: number;
  estoqueBaixo: { id: string; nome: string; estoque: number; minimo: number }[];
  produtos: number;
}

/** Resumo do dia para o Início: vendas de hoje (sem as canceladas), pedidos novos e produtos no estoque mínimo ou abaixo. */
export function resumoDoDia(vendas: Venda[] | undefined, produtos: Product[], pedidosNovos: number, hoje = diaLocal(new Date())): ResumoDia {
  const doDia = (vendas ?? []).filter((v) => !v.cancelada && diaLocal(v.quando) === hoje);
  const baixo = produtos
    .filter((p) => p.estoque != null && p.estoqueMinimo != null && p.estoqueMinimo > 0 && p.estoque <= p.estoqueMinimo)
    .map((p) => ({ id: p.id, nome: p.nome, estoque: p.estoque as number, minimo: p.estoqueMinimo as number }))
    .sort((a, b) => a.estoque / a.minimo - b.estoque / b.minimo || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { vendas: doDia.length, total: doDia.reduce((a, v) => a + v.total, 0), pedidosNovos, estoqueBaixo: baixo, produtos: produtos.length };
}

/** Saudação pela hora do dia. */
export function saudacao(hora: number): string {
  return hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}
