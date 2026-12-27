/** Movimento do catálogo: visitas (só números, por dia e origem) e os pedidos que chegaram por ele. Puro, para testar. */
import type { Pedido } from '../types';
import { diaLocal } from './vendas';
import { periodoAnterior, type Periodo } from './relatorios';
import { normalizarWhatsapp } from './vitrine';
import { norm } from './normalize';

/** v = total do dia; o resto = de onde a pessoa veio */
export type VisitaDia = Partial<Record<'v' | OrigemVisita, number>>;
export type OrigemVisita = 'bio' | 'zap' | 'qr' | 'busca' | 'exp' | 'dir' | 'out';

export const NOME_ORIGEM: Record<OrigemVisita, string> = { bio: 'Instagram e Facebook', zap: 'WhatsApp', qr: 'QR code e panfleto', busca: 'Google', exp: 'Página do Orbitei', dir: 'Link direto', out: 'Outros sites' };
/** origem gravada no pedido → origem da visita */
const DO_PEDIDO: Record<string, OrigemVisita> = { instagram: 'bio', facebook: 'bio', whatsapp: 'zap', panfleto: 'qr', placa: 'qr' };

/** O contador começou neste dia: antes dele não há visita guardada. */
export const INICIO_VISITAS = '2026-12-15';
/** Com menos que isto, a porcentagem engana: a tela mostra os números, mas não dá conselho. */
export const MIN_VISITAS = 50;
const MIN_PEDIDOS = 5;

export interface QuemPediu {
  chave: string;
  nome: string;
  telefone: string;
  pedidos: number;
  total: number;
  ultimo: string;
  diasSemPedir: number;
}
export interface Movimento {
  visitas: number;
  pedidos: number;
  valor: number;
  /** % das visitas que viraram pedido; null sem visita (ou quando há mais pedidos que visitas contadas) */
  conversao: number | null;
  /** visitas do período igual de antes; null quando ele começa antes de o contador existir */
  visitasAntes: number | null;
  origens: { id: OrigemVisita; nome: string; visitas: number; pedidos: number }[];
  quem: QuemPediu[];
  dica: string;
}

export const pct = (a: number, b: number): number | null => (b > 0 && a <= b ? Math.round((a / b) * 1000) / 10 : null);
export const pctTexto = (n: number) => `${String(n).replace('.', ',')}%`;

const noDia = (p: Periodo, d: string) => d >= p.de && d <= p.ate;
export const somaVisitas = (dias: Record<string, VisitaDia>, p: Periodo) => Object.entries(dias).reduce((a, [d, x]) => a + (noDia(p, d) ? x.v ?? 0 : 0), 0);
/** Pedido cancelado não conta (é onde ficam os testes). */
export const pedidosValidos = (pedidos: Pedido[], p: Periodo) => pedidos.filter((x) => x.situacao !== 'cancelado' && noDia(p, diaLocal(x.criado)));

export function movimento(dias: Record<string, VisitaDia>, pedidos: Pedido[], p: Periodo, hoje = diaLocal(new Date())): Movimento {
  const visitas = somaVisitas(dias, p);
  const ok = pedidosValidos(pedidos, p);
  const antes = periodoAnterior(p);
  const porOrigem = new Map<OrigemVisita, { visitas: number; pedidos: number }>();
  const de = (o: OrigemVisita) => porOrigem.get(o) ?? porOrigem.set(o, { visitas: 0, pedidos: 0 }).get(o)!;
  for (const [d, x] of Object.entries(dias)) if (noDia(p, d)) for (const o of Object.keys(NOME_ORIGEM) as OrigemVisita[]) if (x[o]) de(o).visitas += x[o]!;
  for (const x of ok) de(DO_PEDIDO[x.origem] ?? 'dir').pedidos++;
  const origens = [...porOrigem].map(([id, x]) => ({ id, nome: NOME_ORIGEM[id], ...x })).sort((a, b) => b.visitas - a.visitas || b.pedidos - a.pedidos);
  const base = { visitas, pedidos: ok.length, valor: ok.reduce((a, x) => a + x.total, 0), conversao: pct(ok.length, visitas), visitasAntes: antes.de >= INICIO_VISITAS ? somaVisitas(dias, antes) : null, origens, quem: quemPediu(ok, hoje) };
  return { ...base, dica: dica(base) };
}

/** Uma linha por pessoa, pelo WhatsApp (sem ele, pelo nome). Quem pediu por último vem primeiro. */
export function quemPediu(pedidos: Pedido[], hoje: string): QuemPediu[] {
  const m = new Map<string, QuemPediu>();
  for (const x of [...pedidos].sort((a, b) => a.criado.localeCompare(b.criado))) {
    const tel = normalizarWhatsapp(x.telefone);
    const chave = tel || `n:${norm(x.nome)}`;
    const q = m.get(chave) ?? { chave, nome: '', telefone: tel, pedidos: 0, total: 0, ultimo: '', diasSemPedir: 0 };
    q.nome = x.nome.trim() || q.nome || 'Sem nome';
    q.pedidos++;
    q.total += x.total;
    q.ultimo = x.criado;
    m.set(chave, q);
  }
  const ms = (d: string) => new Date(`${d}T12:00:00`).getTime();
  return [...m.values()].map((q) => ({ ...q, diasSemPedir: Math.max(0, Math.round((ms(hoje) - ms(diaLocal(q.ultimo))) / 864e5)) })).sort((a, b) => b.ultimo.localeCompare(a.ultimo));
}

/** Uma frase que explica o número. Só aconselha com visitas e pedidos bastantes. */
function dica(m: Omit<Movimento, 'dica'>): string {
  if (!m.visitas) return '';
  if (m.visitas < MIN_VISITAS || m.pedidos < MIN_PEDIDOS || m.conversao == null) return `Ainda é pouco movimento para tirar conclusão. A partir de ${MIN_VISITAS} visitas e ${MIN_PEDIDOS} pedidos no período, aparece aqui uma dica.`;
  // compara só origens com gente bastante; o "link direto" não é um lugar onde dá para divulgar
  const boas = m.origens.filter((o) => o.id !== 'dir' && o.id !== 'out' && o.visitas >= 20 && o.pedidos >= 3 && o.pedidos <= o.visitas).sort((a, b) => b.pedidos / b.visitas - a.pedidos / a.visitas);
  const campeao = [...m.origens].filter((o) => o.id !== 'dir' && o.id !== 'out')[0];
  const cem = (o: { pedidos: number; visitas: number }) => Math.round((o.pedidos / o.visitas) * 100);
  if (boas[0] && campeao && boas[0].id !== campeao.id) return `${campeao.nome}: traz mais gente. ${boas[0].nome}: vende mais, ${cem(boas[0])} pedidos a cada 100 visitas. Vale divulgar mais por ali.`;
  if (boas[0]) return `${boas[0].nome}: é de onde sai mais pedido, ${cem(boas[0])} a cada 100 visitas. Continue divulgando por ali.`;
  return `De cada 100 visitas, ${Math.round(m.conversao)} viraram pedido.`;
}

/** Linha para o resumo da semana e do mês no WhatsApp. */
export function linhaVisitas(visitas: number, pedidos: number | null): string {
  if (!visitas) return '';
  const v = `${visitas} ${visitas === 1 ? 'visita' : 'visitas'}`;
  if (pedidos == null) return `- Cardápio: *${v}*`;
  const c = pct(pedidos, visitas);
  return `- Cardápio: *${v}*, ${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}${c != null ? ` (${pctTexto(c)})` : ''}`;
}

export function mensagemQuemPediu(q: Pick<QuemPediu, 'nome' | 'diasSemPedir'>, loja: string, link: string): { rotulo: string; texto: string } {
  const primeiro = q.nome === 'Sem nome' ? '' : q.nome.split(/\s+/)[0];
  const oi = `Oi${primeiro ? `, ${primeiro}` : ''}! Aqui é da ${loja || 'loja'}.`;
  return q.diasSemPedir >= 7
    ? { rotulo: 'Chamar de volta', texto: `${oi} Faz um tempinho que você não pede com a gente. Quer ver o que tem hoje?\n${link}` }
    : { rotulo: 'Agradecer', texto: `${oi} Obrigado pelo seu pedido! Deu tudo certo com ele?` };
}
