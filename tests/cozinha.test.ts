import { describe, expect, it } from 'vitest';
import { comecouEm, fazerAgora, filaDaCozinha, itemCozinha, recadoCozinha } from '../src/core/cozinha';
import { pedidoDe } from '../src/core/clientes';
import type { HorarioDia, Pedido } from '../src/types';

const T = new Date(2026, 11, 30, 20, 0).getTime();
const ha = (min: number) => new Date(T - min * 6e4).toISOString();
const ped = (o: Partial<Pedido>): Pedido => ({ id: 'a', criado: ha(5), nome: 'Ana', telefone: '86999990000', endereco: 'Rua A, 10', obs: 'Entrega (grátis) · Pagamento: Pix', itens: [{ n: 'Duplo Brutão + Bacon, Cheddar', g: 2, t: 100, u: 'un' }], total: 100, origem: '', situacao: 'novo', ...o });
const dia = (o: Partial<HorarioDia> = {}): HorarioDia => ({ aberto: true, abre: '18:00', fecha: '23:00', ...o });

describe('tela da cozinha', () => {
  it('separa o lanche dos adicionais e mostra peso quando é por peso', () => {
    expect(itemCozinha({ n: 'Duplo Brutão + Bacon, Cheddar', g: 2, t: 1, u: 'un' })).toEqual({ qtd: '2', n: 2, nome: 'Duplo Brutão', mais: 'Bacon, Cheddar' });
    expect(itemCozinha({ n: 'Queijo', g: 1500, t: 1 })).toMatchObject({ qtd: '1,5 kg', n: 0 });
  });
  it('mostra só o recado do cliente, sem pagamento', () => {
    expect(recadoCozinha('Entrega (grátis) · Pagamento: Pix\nSem cebola')).toBe('Sem cebola');
    expect(recadoCozinha('Entrega (grátis) · Pagamento: Pix')).toBe('');
    expect(recadoCozinha('Sem cebola')).toBe('Sem cebola');
  });
  it('mais antigo primeiro, com os avisos de tempo', () => {
    const r = filaDaCozinha([ped({ id: 'c', criado: ha(3), telefone: '1' }), ped({ id: 'a', criado: ha(25), telefone: '2' }), ped({ id: 'b', criado: ha(15), telefone: '3', endereco: 'Retirada na loja' })], T);
    expect(r.fila.map((p) => [p.id, p.min, p.tempo, p.tipo])).toEqual([['a', 25, 'atraso', 'Entrega'], ['b', 15, 'atencao', 'Retirada'], ['c', 3, 'ok', 'Entrega']]);
  });
  it('pronto sai da fila; entregue, cancelado e trocado não aparecem; esquecido só é contado', () => {
    const r = filaDaCozinha([
      ped({ id: 'p', pronto: true, telefone: '1' }),
      ped({ id: 'e', situacao: 'entregue', telefone: '2' }),
      ped({ id: 'x', situacao: 'cancelado', telefone: '3' }),
      ped({ id: 'velho', criado: ha(20), telefone: '86988887777' }),
      ped({ id: 'vale', criado: ha(10), telefone: '86988887777', obs: 'Entrega (grátis) · Pagamento: Pix\nMudei o pedido: vale este no lugar do que mandei às 19h40.' }),
      ped({ id: 'ontem', criado: ha(60 * 24), telefone: '4' }),
    ], T);
    expect(r.fila.map((p) => p.id)).toEqual(['vale']);
    expect(r.prontos.map((p) => p.id)).toEqual(['p']);
    expect(r.esquecidos).toBe(1);
  });
  it('pedido feito com a loja fechada conta a partir da abertura', () => {
    const h = Array.from({ length: 7 }, () => dia());
    expect(filaDaCozinha([ped({ criado: ha(300) })], T, h).fila[0].min).toBe(120);
    const madruga = new Date(2026, 11, 30, 0, 30).toISOString();
    expect(comecouEm(madruga, Array.from({ length: 7 }, () => dia({ fecha: '02:00' })))).toBe(Date.parse(madruga));
    expect(comecouEm(madruga, undefined)).toBe(Date.parse(madruga));
  });
  it('soma o que falta fazer e tira o que já foi riscado', () => {
    const f = filaDaCozinha([ped({ id: 'a', telefone: '1' }), ped({ id: 'b', telefone: '2', itens: [{ n: 'Duplo Brutão', g: 1, t: 1, u: 'un' }, { n: 'Batata', g: 1, t: 1, u: 'un' }] })], T).fila;
    expect(fazerAgora(f, new Set())).toEqual([{ nome: 'Duplo Brutão', n: 3 }, { nome: 'Batata', n: 1 }]);
    expect(fazerAgora(f, new Set(['a:0']))).toEqual([{ nome: 'Batata', n: 1 }, { nome: 'Duplo Brutão', n: 1 }]);
  });
  it('"pronto" na nuvem continua em Novos no painel', () => {
    const p = pedidoDe('z', { criado: ha(1), nome: 'A', itens: [{ n: 'X', g: 1, t: 10, u: 'un' }], situacao: 'pronto' })!;
    expect([p.situacao, p.pronto]).toEqual(['novo', true]);
    expect(pedidoDe('z', { criado: ha(1), nome: 'A', itens: [{ n: 'X', g: 1, t: 10, u: 'un' }], situacao: 'separando' })!.pronto).toBeUndefined();
  });
});
