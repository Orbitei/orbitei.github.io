import { describe, expect, it } from 'vitest';
import { diaFechado, fechamento, pedidosParados, tempoTexto } from '../src/core/ajudante';
import type { HorarioDia, Pedido, Venda } from '../src/types';

const T = new Date(2026, 11, 30, 20, 0).getTime();
const ped = (id: string, min: number, o: Partial<Pedido> = {}): Pedido => ({ id, criado: new Date(T - min * 6e4).toISOString(), nome: id, telefone: id, endereco: 'Rua A', obs: '', itens: [], total: 100, origem: '', situacao: 'novo', ...o });
const sem = (o: Partial<HorarioDia> = {}): HorarioDia[] => Array.from({ length: 7 }, () => ({ aberto: true, abre: '18:00', fecha: '23:00', ...o }));
const venda = (quando: Date, total: number, o: Partial<Venda> = {}) => ({ id: String(+quando) + total, quando: quando.toISOString(), itens: [], desconto: 0, total, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '', ...o }) as Venda;

describe('ajudante do dono', () => {
  it('avisa o pedido parado, do mais antigo, e ignora entregue e recente', () => {
    expect(pedidosParados([ped('Ana', 39), ped('Lia', 90, { situacao: 'entregue' })], T)).toBeNull();
    expect(pedidosParados([ped('Ana', 41), ped('Bia', 72, { pronto: true })], T)).toEqual({ ids: ['Bia', 'Ana'], nome: 'Bia', min: 72, pronto: true });
    // feito com a loja fechada: conta desde as 18h, e às 20h são 120 min
    expect(pedidosParados([ped('Ana', 600)], T, sem())!.min).toBe(120);
    expect(tempoTexto(41) + tempoTexto(72) + tempoTexto(120) + tempoTexto(65)).toBe('41 min1h122h1h05');
  });
  it('sabe que dia fechou, também quando fecha de madrugada', () => {
    const d = (dia: number, h: number, m = 0) => new Date(2026, 11, dia, h, m);
    expect(diaFechado(d(30, 22), sem())).toBe('');
    expect(diaFechado(d(30, 23), sem())).toBe('2026-12-30');
    expect(diaFechado(d(31, 9), sem())).toBe('2026-12-30');
    expect(diaFechado(d(31, 12), sem())).toBe('');
    const tarde = sem({ fecha: '02:00' });
    expect(diaFechado(d(31, 1), tarde)).toBe('');
    expect(diaFechado(d(31, 3), tarde)).toBe('2026-12-30');
    expect(diaFechado(d(30, 23, 30), sem({ aberto: false }))).toBe('');
    expect(diaFechado(d(30, 23, 30))).toBe('2026-12-30');
  });
  it('resume o dia e compara com a semana passada; sem venda não aparece', () => {
    const v = [venda(new Date(2026, 11, 30, 19), 5000), venda(new Date(2026, 11, 30, 20), 3000), venda(new Date(2026, 11, 30, 21), 900, { cancelada: 'x' }), venda(new Date(2026, 11, 23, 20), 4000)];
    expect(fechamento(v, new Date(2026, 11, 30, 23, 10), sem())).toMatchObject({ dia: '2026-12-30', total: 8000, vendas: 2, antes: 4000 });
    expect(fechamento(v, new Date(2026, 11, 29, 23, 10), sem())).toBeNull();
  });
});
