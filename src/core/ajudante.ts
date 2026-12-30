/** Ajudante do dono: um aviso por vez, o mais urgente. Só contas com os dados da loja, sem IA. Puro, para testar. */
import type { HorarioDia, Pedido, Venda } from '../types';
import { filaDaCozinha } from './cozinha';
import { noPeriodo } from './relatorios';
import { andarDia } from './pdvTela';
import { diaLocal, resumoVendas } from './vendas';

/** A cozinha já avisa aos 25: aqui é o pedido que passou da conta e ninguém fechou. */
export const PARADO_MIN = 40;
/** O resumo fica na tela por 12 horas depois de fechar. */
const RESUMO_H = 12;
/** loja sem horário cadastrado: considera que fechou às 23h */
const SEM_HORARIO = '23:00';

export interface Parado {
  ids: string[];
  nome: string;
  min: number;
  /** a cozinha terminou e falta só marcar a entrega */
  pronto: boolean;
}
export function pedidosParados(pedidos: Pedido[], agora: number, horarios?: HorarioDia[]): Parado | null {
  const { fila, prontos } = filaDaCozinha(pedidos, agora, horarios);
  const l = [...fila.map((p) => ({ p, pronto: false })), ...prontos.map((p) => ({ p, pronto: true }))].filter((x) => x.p.min >= PARADO_MIN).sort((a, b) => b.p.min - a.p.min);
  return l.length ? { ids: l.map((x) => x.p.id), nome: l[0].p.nome, min: l[0].p.min, pronto: l[0].pronto } : null;
}
export const tempoTexto = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);

/** O dia que acabou de fechar, ou '' com a loja aberta ou fechada há muito tempo. */
export function diaFechado(agora: Date, horarios?: HorarioDia[]): string {
  const hoje = diaLocal(agora);
  for (const dia of [hoje, andarDia(hoje, -1)]) {
    const h = horarios?.length ? horarios[new Date(`${dia}T12:00:00`).getDay()] : { aberto: true, abre: '00:00', fecha: SEM_HORARIO };
    if (!h?.aberto) continue;
    const fim = new Date(`${dia}T${h.fecha}:00`);
    if (h.fecha <= h.abre) fim.setDate(fim.getDate() + 1);
    const passou = agora.getTime() - fim.getTime();
    if (passou >= 0) return passou < RESUMO_H * 36e5 ? dia : '';
    // ontem ainda pode estar aberto (fecha de madrugada): continua procurando
  }
  return '';
}

export interface Fechamento {
  dia: string;
  total: number;
  vendas: number;
  lucro: number;
  semCusto: number;
  /** o mesmo dia da semana passada, em centavos (0 = sem venda) */
  antes: number;
}
export function fechamento(vendas: Venda[], agora: Date, horarios?: HorarioDia[]): Fechamento | null {
  const dia = diaFechado(agora, horarios);
  if (!dia) return null;
  const do_ = (d: string) => resumoVendas(noPeriodo(vendas, { de: d, ate: d }).filter((v) => !v.cancelada));
  const r = do_(dia);
  if (!r.vendas) return null;
  return { dia, total: r.total, vendas: r.vendas, lucro: r.lucroBruto, semCusto: r.semCusto, antes: do_(andarDia(dia, -7)).total };
}
