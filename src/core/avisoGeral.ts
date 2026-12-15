/** Aviso da Ominis que aparece no topo do sistema de todas as lojas. */
export type TipoAviso = 'novidade' | 'aviso' | 'manutencao';
export interface AvisoGeral {
  id: string;
  tipo: TipoAviso;
  texto: string;
  /** link opcional (https) para saber mais */
  link?: string;
  /** some sozinho depois deste dia (AAAA-MM-DD) */
  ate?: string;
  criado: string;
}
export const TIPOS_AVISO: Record<TipoAviso, string> = { novidade: 'Novidade', aviso: 'Aviso', manutencao: 'Manutenção' };

export function avisoDe(raw: unknown): AvisoGeral | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const texto = typeof r.texto === 'string' ? r.texto.trim().slice(0, 240) : '';
  if (!texto) return null;
  const tipo = (['novidade', 'aviso', 'manutencao'] as const).find((t) => t === r.tipo) ?? 'aviso';
  const link = typeof r.link === 'string' && /^https:\/\/[^\s]{3,300}$/.test(r.link) ? r.link : undefined;
  const ate = typeof r.ate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.ate) ? r.ate : undefined;
  return { id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : 'aviso', tipo, texto, ...(link ? { link } : {}), ...(ate ? { ate } : {}), criado: typeof r.criado === 'string' ? r.criado : '' };
}

/** Mostra? Some depois de `ate` e depois que a pessoa fechou (guardado por id no aparelho). */
export const avisoAtivo = (a: AvisoGeral | null, hoje: string, fechados: string[]): a is AvisoGeral => !!a && (!a.ate || a.ate >= hoje) && !fechados.includes(a.id);
