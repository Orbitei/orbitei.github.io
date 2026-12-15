/**
 * Automação (beta): o sistema avisa um endereço (webhook) quando algo acontece na loja,
 * para ligar com Make, n8n, Zapier, planilhas ou um WhatsApp automático.
 *
 * Como funciona hoje (grátis, sem servidor): quem está com o painel aberto manda o aviso.
 * Com o painel fechado, nada sai; quando houver um servidor (Cloud Functions ou outro banco),
 * ele manda os mesmos eventos, no mesmo formato (docs/MIGRACAO.md).
 * Cada evento tem um id: quem recebe ignora repetidos (dois aparelhos abertos mandam o mesmo).
 */
import type { Pedido } from '../types';

export type TipoEvento = 'pedido.novo' | 'pedido.situacao' | 'teste';
export const EVENTOS: { id: Exclude<TipoEvento, 'teste'>; nome: string; texto: string }[] = [
  { id: 'pedido.novo', nome: 'Pedido novo pelo catálogo', texto: 'Quando um cliente manda um pedido.' },
  { id: 'pedido.situacao', nome: 'Pedido mudou de situação', texto: 'Separando, pronto, entregue ou cancelado.' },
];

export interface Integracoes {
  ativo: boolean;
  /** endereço https que recebe os avisos */
  webhook: string;
  /** senha da assinatura (o receptor confere que o aviso veio do Orbitei) */
  segredo: string;
  eventos: Exclude<TipoEvento, 'teste'>[];
}

export interface Evento {
  id: string;
  tipo: TipoEvento;
  quando: string;
  loja: string;
  dados: Record<string, unknown>;
}

export const webhookOk = (u: string) => /^https:\/\/[^\s/]+\.[^\s]{2,}$/.test(u.trim()) && u.length <= 500;

export function integracoesDe(raw: unknown): Integracoes | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const webhook = typeof r.webhook === 'string' ? r.webhook.trim().slice(0, 500) : '';
  const segredo = typeof r.segredo === 'string' ? r.segredo.slice(0, 100) : '';
  const eventos = Array.isArray(r.eventos) ? r.eventos.filter((e): e is Integracoes['eventos'][number] => EVENTOS.some((x) => x.id === e)) : [];
  return { ativo: r.ativo === true && webhookOk(webhook), webhook, segredo, eventos };
}

export const quer = (cfg: Integracoes | undefined, tipo: TipoEvento): cfg is Integracoes => !!cfg && cfg.ativo && webhookOk(cfg.webhook) && (tipo === 'teste' || cfg.eventos.includes(tipo as Integracoes['eventos'][number]));

/** Evento de pedido: tudo que a automação precisa para responder o cliente. */
export function eventoPedido(tipo: 'pedido.novo' | 'pedido.situacao', loja: string, p: Pedido, quando = new Date().toISOString()): Evento {
  return {
    id: `${tipo}:${p.id}:${tipo === 'pedido.situacao' ? p.situacao : ''}`,
    tipo,
    quando,
    loja,
    dados: {
      pedido: p.id,
      criado: p.criado,
      situacao: p.situacao,
      cliente: { nome: p.nome, telefone: p.telefone, endereco: p.endereco },
      itens: p.itens.map((i) => ({ produto: i.n, quantidade: i.g, unidade: i.u ?? 'g', valor: i.t })),
      total: p.total,
      cupom: p.cupom ?? '',
      desconto: p.desconto ?? 0,
      origem: p.origem,
      obs: p.obs,
    },
  };
}

export function segredoNovo(): string {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Assinatura HMAC-SHA256 (hex) do texto do evento com o segredo da loja. */
export async function assinar(segredo: string, texto: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(s), (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Manda o evento como formulário (campos `evento` = JSON e `assinatura`), que qualquer webhook aceita
 * sem configuração de CORS. A resposta não é lida (o navegador não deixa); erros não travam a tela.
 */
export async function enviarEvento(cfg: Integracoes, ev: Evento, enviar: typeof fetch = fetch): Promise<void> {
  const texto = JSON.stringify(ev);
  const corpo = new URLSearchParams({ evento: texto, assinatura: cfg.segredo ? await assinar(cfg.segredo, texto) : '' });
  await enviar(cfg.webhook, { method: 'POST', mode: 'no-cors', keepalive: true, body: corpo });
}
