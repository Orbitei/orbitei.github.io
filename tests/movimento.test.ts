import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { linhaVisitas, mensagemQuemPediu, movimento } from '../src/core/movimento';
import type { Pedido } from '../src/types';

let k = 0;
const ped = (dia: string, tel: string, nome: string, total: number, origem = '', situacao = 'entregue') => ({ id: String(++k), criado: `${dia}T15:00:00.000Z`, telefone: tel, nome, total, origem, situacao, itens: [], endereco: '', obs: '' }) as unknown as Pedido;
const P = { de: '2026-12-22', ate: '2026-12-28' };

describe('movimento do cardápio', () => {
  it('soma visitas, pedidos, origens e junta a mesma pessoa pelo WhatsApp', () => {
    const m = movimento(
      { '2026-12-28': { v: 60, bio: 40, zap: 20 }, '2026-12-22': { v: 10, dir: 10 }, '2026-12-21': { v: 35, dir: 35 } },
      [ped('2026-12-22', '(86) 99999-0000', 'Maria', 2000, 'whatsapp'), ped('2026-12-28', '5586999990000', 'Maria S', 3000, 'instagram'), ped('2026-12-28', '', 'Zé', 1000), ped('2026-12-28', '86988880000', 'Teste', 9999, '', 'cancelado'), ped('2026-12-10', '86977770000', 'Velho', 1)],
      P, '2026-12-28',
    );
    expect(m).toMatchObject({ visitas: 70, pedidos: 3, valor: 6000, conversao: 4.3, visitasAntes: 35 });
    expect(m.quem.map((q) => [q.nome, q.pedidos, q.total])).toEqual(expect.arrayContaining([['Maria S', 2, 5000], ['Zé', 1, 1000]]));
    expect(m.quem).toHaveLength(2);
    expect(m.origens).toEqual([{ id: 'bio', nome: 'Instagram e Facebook', visitas: 40, pedidos: 1 }, { id: 'zap', nome: 'WhatsApp', visitas: 20, pedidos: 1 }, { id: 'dir', nome: 'Link direto', visitas: 10, pedidos: 1 }]);
    expect(m.dica).toContain('pouco movimento');
  });
  it('não compara com antes do contador nem mostra mais de 100%', () => {
    const m = movimento({ '2026-12-20': { v: 1, dir: 1 } }, [ped('2026-12-20', '', 'A', 1), ped('2026-12-20', '', 'B', 1)], { de: '2026-12-16', ate: '2026-12-22' }, '2026-12-22');
    expect(m.visitasAntes).toBeNull();
    expect(m.conversao).toBeNull();
    expect(movimento({}, [], P).dica).toBe('');
  });
  it('dica só com movimento bastante', () => {
    const l = [...Array(4)].map((_, i) => ped('2026-12-28', '', `i${i}`, 1, 'instagram')).concat([...Array(9)].map((_, i) => ped('2026-12-28', '', `w${i}`, 1, 'whatsapp')));
    const m = movimento({ '2026-12-28': { v: 200, bio: 130, zap: 70 } }, l, P, '2026-12-28');
    expect(m.dica).toBe('Instagram e Facebook: traz mais gente. WhatsApp: vende mais, 13 pedidos a cada 100 visitas. Vale divulgar mais por ali.');
  });
  it('linha do resumo e mensagens', () => {
    expect(linhaVisitas(240, 18)).toBe('- Cardápio: *240 visitas*, 18 pedidos (7,5%)');
    expect(linhaVisitas(1, null)).toBe('- Cardápio: *1 visita*');
    expect(linhaVisitas(0, 3)).toBe('');
    expect(mensagemQuemPediu({ nome: 'Ana Lima', diasSemPedir: 9 }, 'JottaV', 'http://x').texto).toContain('Oi, Ana! Aqui é da JottaV.');
    expect(mensagemQuemPediu({ nome: 'Ana', diasSemPedir: 1 }, 'JottaV', 'x').rotulo).toBe('Agradecer');
  });
  it('a origem dos links prontos da loja (?o=) conta certo', () => {
    const m = { exports: {} as { origemDaVisita: (b: string, r: string) => string } };
    new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
    const o = m.exports.origemDaVisita;
    expect([o('?loja=x&o=whatsapp', ''), o('?o=instagram', ''), o('?loja=x&o=placa', ''), o('?loja=x&o=constructor', ''), o('?loja=orbitei', '')]).toEqual(['zap', 'bio', 'qr', 'dir', 'dir']);
  });
});
