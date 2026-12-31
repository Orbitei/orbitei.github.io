/**
 * Canais de contato do Orbitei. Vendas (site, quem ainda não é cliente) e suporte (sistema, só o lojista) não se misturam:
 * cada um tem o seu WhatsApp e o seu interruptor. Desligado, o botão não aparece e fica só o e-mail.
 */
export type CanalId = 'vendas' | 'suporte';
export interface Canal {
  zap: string;
  ligado: boolean;
}
export type Canais = Record<CanalId, Canal>;
/** O que é publicado: só o número de quem está ligado. Um número desligado nunca sai da Administração. */
export type CanaisPublicos = Record<CanalId, string>;

export const CANAIS_PADRAO: Canais = { vendas: { zap: '', ligado: false }, suporte: { zap: '', ligado: false } };

/** Só números, com o 55 na frente. Vazio = número que não serve para o WhatsApp. */
export function zapCompleto(v: string): string {
  const n = v.replace(/\D/g, '').replace(/^0+/, '');
  const local = n.length > 11 && n.startsWith('55') ? n.slice(2) : n;
  return /^[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(local) ? `55${local}` : '';
}

const canal = (v: unknown): Canal => {
  const c = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const zap = typeof c.zap === 'string' ? c.zap.slice(0, 20) : '';
  return { zap, ligado: c.ligado === true && !!zapCompleto(zap) };
};
export function canaisDe(raw: unknown): Canais {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return { vendas: canal(r.vendas), suporte: canal(r.suporte) };
}
export const canaisPublicos = (c: Canais): CanaisPublicos => ({ vendas: c.vendas.ligado ? zapCompleto(c.vendas.zap) : '', suporte: c.suporte.ligado ? zapCompleto(c.suporte.zap) : '' });
export function canaisPublicosDe(raw: unknown): CanaisPublicos {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'string' ? zapCompleto(v) : '');
  return { vendas: n(r.vendas), suporte: n(r.suporte) };
}
