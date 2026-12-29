import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { acharTela, ondeFica, TAREFAS } from '../src/core/acharTela';
import { ehFamilia, familiaDe, menuDa } from '../src/core/menu';
import { pode } from '../src/core/permissoes';
import type { Papel } from '../src/core/lojas';
import { FUNCOES, funcoesLigadas } from '../src/core/segmentos';

const menu = (papel: Papel = 'dono', pecas = {}) => menuDa(papel, funcoesLigadas('hamburgueria', undefined, false, pecas), 'hamburgueria', true);
const acha = (t: string, papel: Papel = 'dono', pecas = {}) => acharTela(t, menu(papel, pecas), (a) => pode(papel, a), funcoesLigadas('hamburgueria', undefined, false, pecas));

describe('achar no sistema', () => {
  it('as palavras do dia a dia levam ao lugar certo', () => {
    const casos: [string, string][] = [['ifood', '/vendas?aba=apps'], ['taxa de entrega', '/pagina?aba=pedido'], ['horario', '/pagina?aba=pedido'], ['pix', '/loja?ir=pix'], ['fiado', '/contas'], ['maquininha', '/precificacao?aba=cartao'], ['backup', '/excel'], ['ordem', '/categorias'], ['cupom', '/kits'], ['bacon', '/adicionais'], ['aluguel', '/precificacao?aba=custos'], ['funcionario', '/equipe'], ['boleto', '/contas?aba=pagar'], ['fechar o caixa', '/vendas?aba=caixa'], ['cores', '/loja?ir=cores']];
    for (const [t, to] of casos) expect(acha(t).slice(0, 2).map((x) => x.to), t).toContain(to);
  });
  it('sem texto mostra as telas; palavra sem sentido não mostra nada', () => {
    expect(acha('').map((x) => x.to)).toEqual(menu().flatMap((x) => (ehFamilia(x) ? x.itens : [x])).map((n) => n.to));
    expect(acha('zzzz')).toEqual([]);
  });
  it('não leva a tela que o papel não abre nem a função desligada', () => {
    expect(acha('pix', 'caixa')).toEqual([]);
    expect(acha('custo', 'caixa')).toEqual([]);
    expect(acha('ifood', 'caixa')[0].to).toBe('/vendas?aba=apps');
    expect(acha('ifood', 'dono', { plataformas: false })).toEqual([]);
  });
  it('toda tarefa aponta para uma tela que existe', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const t of TAREFAS) expect(app, t.titulo).toContain(`path="${t.to.slice(1).split('?')[0]}"`);
  });
  it('Vendas: PDV a um toque, com orçamentos junto; os apps são uma aba dele; sozinho volta a ser Vendas (PDV)', () => {
    const m = menuDa('dono', new Set(FUNCOES.map((f) => f.id)), 'hamburgueria', true);
    const v = m.find((x) => ehFamilia(x) && x.id === 'vendas');
    expect(v && ehFamilia(v) && [v.principal, v.itens.map((i) => i.to)]).toEqual(['/vendas', ['/vendas', '/orcamento']]);
    expect(menu('dono', { plataformas: false })[2]).toMatchObject({ to: '/vendas', label: 'Vendas (PDV)' });
    expect(ondeFica(m, '/balanca')).toBe('Cardápio');
    for (const f of FUNCOES) expect(ondeFica(m, f.rota), f.nome).toBeTruthy();
    expect(familiaDe(m, '/trazer-cardapio')).toBe('cardapio');
  });
});
