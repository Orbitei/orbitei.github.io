/**
 * Histórico do que muda na loja (fora dos produtos): Pix, telefone, horário, entrega, visual…
 * Quem escreve um telefone manda várias versões para a nuvem; aqui elas se juntam numa linha só, "antes → depois".
 */
import type { HorarioDia, Registro, StoreInfo, Vitrine } from '../types';
import type { Nuvem } from '../nuvem/modelo';
import { formatBRL } from './money';
import { newId } from './normalize';
import { FUNCOES } from './segmentos';
import { temaDe } from './temas';
import { DIAS } from './vitrine';

export const ACAO_VISUAL = 'Visual mudou';
export const ACAO_PIX = 'Chave Pix mudou';
const ACAO_PECAS = 'Funções da loja mudaram';

export interface Mudanca {
  acao: string;
  antes: unknown;
  agora: unknown;
}
export type Pendentes = Map<string, Mudanca>;

/** O que forma o visual do catálogo (é isto que "voltar" devolve; textos, preços e fotos ficam como estão). */
export interface RetratoVisual {
  visual: Vitrine['visual'] | null;
  artes: Vitrine['artes'] | null;
  cores: StoreInfo['cores'] | null;
}
export const retratoVisual = (l: Partial<StoreInfo>): RetratoVisual => ({ visual: l.vitrine?.visual ?? null, artes: l.vitrine?.artes ?? null, cores: l.cores ?? null });

/** Mesma escrita para a mesma coisa, sem depender da ordem dos campos nem do código interno de cada linha. */
const chave = (v: unknown): string =>
  JSON.stringify(v ?? null, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).filter(([k, y]) => y !== undefined && k !== 'id').sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const igual = (a: unknown, b: unknown) => chave(a) === chave(b);

function campos(n: Nuvem): Record<string, unknown> {
  const l = n.loja!;
  const v: Partial<Vitrine> = l.vitrine ?? {};
  const c = (n.raiz?.config ?? {}) as unknown as { orcamentoCfg?: { pixTipo?: string; pixChave?: string; pixNome?: string }; taxas?: unknown };
  const o = c.orcamentoCfg;
  return {
    [ACAO_PIX]: { chave: o?.pixChave ?? '', nome: o?.pixNome ?? '' },
    'WhatsApp dos pedidos mudou': v.whatsapp ?? '',
    'Telefone mudou': l.telefone ?? '',
    'Nome da loja mudou': l.nomeFantasia ?? '',
    'Endereço mudou': l.endereco ?? '',
    'Horário mudou': v.horarios ?? null,
    'Entrega mudou': v.entrega ?? null,
    'Formas de pagamento mudaram': v.pagamentos ?? null,
    'Taxas do cartão mudaram': c.taxas ?? null,
    [ACAO_PECAS]: (c as { pecas?: unknown }).pecas ?? {},
    'Logo mudou': l.logo ?? null,
    [ACAO_VISUAL]: retratoVisual(l),
    'Cartão de visita mudou': { c: v.cartao ?? null, b: v.botoes ?? null },
    'Cupons mudaram': (v.cupons ?? []).map((x) => ({ codigo: x.codigo, tipo: x.tipo, valor: x.valor, ativo: x.ativo })),
  };
}

/** O que este envio mudou na loja. */
export function mudancasDaLoja(antes: Nuvem, agora: Nuvem): Mudanca[] {
  if (!antes.raiz || !antes.loja || !agora.loja) return []; // primeira subida: não é alteração
  const a = campos(antes);
  const b = campos(agora);
  return Object.keys(b).flatMap((acao) => (igual(a[acao], b[acao]) ? [] : [{ acao, antes: a[acao], agora: b[acao] }]));
}

/** Junta com o que já esperava: vale o primeiro "antes" e o último "agora". Quem desfez no meio não vira registro. */
export function juntarMudancas(p: Pendentes, novas: Mudanca[]): Pendentes {
  for (const m of novas) {
    const antes = p.has(m.acao) ? p.get(m.acao)!.antes : m.antes;
    if (igual(antes, m.agora)) p.delete(m.acao);
    else p.set(m.acao, { ...m, antes });
  }
  return p;
}

const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : 'vazio');
/** A chave pode ser um CPF: o histórico só mostra o final. */
const fimDaChave = (c: string) => (!c ? 'vazia' : c.length < 6 ? 'chave curta' : `final ${c.slice(-4)}`);
const horario = (h: HorarioDia | undefined) => (h?.aberto ? `${h.abre} às ${h.fecha}` : 'fechado');
const pct = (n: unknown) => `${String(n ?? 0).replace('.', ',')}%`;

function nomeDoVisual(r: RetratoVisual): string {
  const v = r.visual;
  return temaDe(v?.esquema)?.nome ?? (v?.principal || v?.destaque || v?.fundo || v?.papel ? 'Cores próprias' : 'Cores da loja');
}

function detalhe(m: Mudanca): string {
  switch (m.acao) {
    case ACAO_PIX: {
      const a = m.antes as { chave: string; nome: string };
      const b = m.agora as { chave: string; nome: string };
      return a.chave === b.chave ? `Nome de quem recebe: ${txt(a.nome)} → ${txt(b.nome)}` : `${fimDaChave(a.chave)} → ${fimDaChave(b.chave)}`;
    }
    case 'Horário mudou': {
      const a = m.antes as HorarioDia[] | null;
      const b = m.agora as HorarioDia[] | null;
      if (!a) return 'Horários preenchidos';
      if (!b) return 'Horários apagados';
      const dias = DIAS.flatMap((d, i) => (igual(a[i], b[i]) ? [] : [`${d}: ${horario(a[i])} → ${horario(b[i])}`]));
      return dias.length > 3 ? `${dias.length} dias (ex.: ${dias[0]})` : dias.join(' · ');
    }
    case 'Entrega mudou': {
      const t = (x: Vitrine['entrega'] | null) =>
        !x ? 'padrão' : [x.ativa ? (x.taxa === 'fixa' ? `taxa ${formatBRL(x.valor)}` : 'taxa a combinar') : 'sem entrega', x.minimo ? `mínimo ${formatBRL(x.minimo)}` : '', x.gratisAcima ? `grátis acima de ${formatBRL(x.gratisAcima)}` : '', x.bairros?.length ? `bairros: ${x.bairros.map((b) => `${b.nome} ${b.taxa ? formatBRL(b.taxa) : 'grátis'}`).join(' e ')}` : '', x.retirada ? 'com retirada' : 'sem retirada'].filter(Boolean).join(', ');
      return `${t(m.antes as Vitrine['entrega'])} → ${t(m.agora as Vitrine['entrega'])}`;
    }
    case 'Formas de pagamento mudaram': {
      const t = (x: unknown) => (x ? Object.entries(x as Record<string, boolean>).filter(([, s]) => s).map(([k]) => (k === 'cartao' ? 'cartão' : k)).join(', ') || 'nenhuma' : 'todas');
      return `${t(m.antes)} → ${t(m.agora)}`;
    }
    case 'Taxas do cartão mudaram': {
      const t = (x: unknown) => { const y = x as { debito?: number; creditoVista?: number } | null; return `débito ${pct(y?.debito)}, crédito ${pct(y?.creditoVista)}`; };
      const [a, b] = [t(m.antes), t(m.agora)];
      return a === b ? 'Taxas do parcelado' : `${a} → ${b}`;
    }
    case ACAO_PECAS: {
      const [a, b] = [m.antes, m.agora] as Record<string, boolean>[];
      return FUNCOES.flatMap((f) => (b[f.id] === undefined || a[f.id] === b[f.id] ? [] : [`${b[f.id] ? 'Ligou' : 'Desligou'} ${f.nome}`])).join(' · ') || 'Voltou ao padrão';
    }
    case 'Logo mudou':
      return m.agora ? (m.antes ? 'Trocou a imagem' : 'Enviou a imagem') : 'Tirou a imagem';
    case ACAO_VISUAL: {
      const [a, b] = [nomeDoVisual(m.antes as RetratoVisual), nomeDoVisual(m.agora as RetratoVisual)];
      return a === b ? `Ajustes em ${b}` : `${a} → ${b}`;
    }
    case 'Cartão de visita mudou':
      return 'Fundo, foto ou botões';
    case 'Cupons mudaram': {
      const l = (x: unknown) => (x as { codigo: string; ativo: boolean }[]).filter((c) => c.ativo).map((c) => c.codigo).join(', ').slice(0, 80) || 'nenhum ativo';
      return `Ativos: ${l(m.antes)} → ${l(m.agora)}`;
    }
    default:
      return `${txt(m.antes)} → ${txt(m.agora)}`;
  }
}

export function registrosDasMudancas(p: Pendentes, por: string, quando = new Date().toISOString()): Registro[] {
  return [...p.values()].map((m) => ({ id: newId(), quando, por, acao: m.acao, detalhe: detalhe(m), ...(m.acao === ACAO_VISUAL ? { antes: JSON.stringify(m.antes) } : {}) }));
}

/** Lê o visual guardado num registro; null = registro estragado (não volta nada). */
export function lerVisual(r: Registro): RetratoVisual | null {
  try {
    const o = JSON.parse(r.antes ?? '') as RetratoVisual;
    return o && typeof o === 'object' && 'visual' in o ? { visual: o.visual ?? null, artes: o.artes ?? null, cores: o.cores ?? null } : null;
  } catch {
    return null;
  }
}
/** Dados da loja com o visual de antes. Só o visual: horário, WhatsApp, promoções e o resto ficam como estão agora. */
export function comVisual(loja: StoreInfo, r: RetratoVisual): Partial<StoreInfo> {
  const v = { ...(loja.vitrine as Vitrine) };
  if (r.visual) v.visual = r.visual;
  else delete v.visual;
  if (r.artes) v.artes = r.artes;
  else delete v.artes;
  return { vitrine: v, ...(r.cores ? { cores: r.cores } : {}) };
}
export const nomeDoRetrato = nomeDoVisual;
