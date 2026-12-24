/** Nada de uma loja chega na outra; dois aparelhos não se apagam; restaurar não perde venda. */
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { aplicarOps, definirLoja, dividir, igual, juntar, limparLegado, nuvemVazia, planejarEscritas, receberParte, type Estado, type Nuvem, type Raiz } from '../src/nuvem/modelo';
import { podeGravar } from '../src/core/permissoes';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import { criarBackup, juntarRestaurado, lerBackup, semImagens } from '../src/core/backup';
import { apagarRascunhos, criarRascunho, rascunhosDaLoja } from '../src/state/rascunhos';
import type { Caixa, Conta, Product, Settings, Venda } from '../src/types';

const CFG = defaultSettings();
const raiz = (config: object = {}): Raiz => ({ nome: 'B', categorias: [], ordem: [], config: { ...(CFG as unknown as Raiz['config']), ...config } as Raiz['config'] });
const telaDeA: Estado = {
  lista: { nome: 'A', categorias: ['X'], produtos: [] },
  loja: { ...defaultStore(), nomeFantasia: 'Loja A', cnpj: '11222333000181', telefone: '89999990000' },
  config: { ...CFG, segmento: 'hamburgueria', prazoFiado: 7, vendasPausadas: [{ id: 'p', quando: '', cliente: 'Ana', linhas: [] }] } as Settings,
};
beforeEach(() => definirLoja('b'));

describe('abrir B com a tela ainda em A', () => {
  it('sem os dados da loja B, não usa os de A', () => {
    const e = juntar({ ...nuvemVazia(), raiz: raiz() }, telaDeA);
    expect(e.loja).toEqual(defaultStore());
    expect(e.config.segmento).toBeUndefined();
    expect(e.config.vendasPausadas).toBeUndefined();
  });
  it('raiz de B sem config: também não herda de A', () => {
    const e = juntar({ ...nuvemVazia(), raiz: { nome: 'B', categorias: [], ordem: [] } as unknown as Raiz }, telaDeA);
    expect(e.config.segmento).toBeUndefined();
    expect(e.config.prazoFiado).toBeUndefined();
    expect(e.config.taxas.parcelado.length).toBe(CFG.taxas.parcelado.length);
  });
});

describe('rascunhos por loja', () => {
  it('cada loja tem o seu; voltar encontra; sair apaga', () => {
    const r = criarRascunho<{ c: string }>();
    rascunhosDaLoja('a');
    r.gravar({ c: 'Ana' });
    rascunhosDaLoja('b');
    expect(r.ler()).toBeNull();
    r.gravar({ c: 'Bia' });
    rascunhosDaLoja('a');
    expect(r.ler()).toEqual({ c: 'Ana' });
    apagarRascunhos();
    expect(r.ler()).toBeNull();
    rascunhosDaLoja('b');
    expect(r.ler()).toBeNull();
  });
});

describe('dois aparelhos ao mesmo tempo', () => {
  const com = (o: Partial<Settings>): Nuvem => dividir({ ...telaDeA, config: { ...CFG, ...o } as Settings });
  const cx = (movimentos: Caixa['movimentos']): Caixa => ({ id: 'c1', dia: '2026-12-24', abertoEm: '', abertoPor: '', trocoInicial: 0, movimentos });
  const mov = (id: string, tipo: 'sangria' | 'reforco') => ({ id, tipo, valor: 100, quando: '', por: '', motivo: '' }) as unknown as Caixa['movimentos'][number];
  it('sangria num e reforço no outro: ficam os dois', () => {
    const base = com({ caixas: [cx([])] });
    const a = planejarEscritas(base, com({ caixas: [cx([mov('m1', 'sangria')])] }));
    const b = planejarEscritas(base, com({ caixas: [cx([mov('m2', 'reforco')])] }));
    const fim = aplicarOps(aplicarOps(base, a), b);
    expect((fim.col.caixas.get('c1') as Caixa).movimentos.map((m) => m.id)).toEqual(['m1', 'm2']);
  });
  it('dois recebimentos do mesmo fiado: ficam os dois, e o caixa pode gravar', () => {
    const conta = (ids: string[]): Conta => ({ id: 'k', tipo: 'receber', descricao: '', valor: 1000, vencimento: '', criado: '', pagamentos: ids.map((id) => ({ id, quando: '', valor: 100, forma: 'pix', por: '' })) });
    const base = com({ contas: [conta([])] });
    const a = planejarEscritas(base, com({ contas: [conta(['1'])] }));
    const b = planejarEscritas(base, com({ contas: [conta(['2'])] }));
    expect(podeGravar('caixa', a[0], conta([]) as unknown as Record<string, unknown>)).toBe(true);
    expect((aplicarOps(aplicarOps(base, a), b).col.contas.get('k') as Conta).pagamentos.map((p) => p.id)).toEqual(['1', '2']);
  });
  it('um muda a taxa do débito, o outro o prazo do fiado: ficam os dois', () => {
    const base = com({ prazoFiado: 30 });
    const a = planejarEscritas(base, com({ prazoFiado: 30, taxas: { ...CFG.taxas, debito: 1.99 } }));
    const b = planejarEscritas(base, com({ prazoFiado: 15 }));
    const c = aplicarOps(aplicarOps(base, a), b).raiz!.config as unknown as Settings;
    expect([c.taxas.debito, c.prazoFiado]).toEqual([1.99, 15]);
  });
  it('tirar uma configuração apaga só ela', () => {
    const base = com({ prazoFiado: 30, segmento: 'emporio' });
    const ops = planejarEscritas(base, com({ segmento: 'emporio' }));
    expect(ops[0].campos).toEqual([['config', 'prazoFiado']]);
    expect(igual(aplicarOps(base, ops), com({ segmento: 'emporio' }))).toBe(true);
  });
});

describe('custo antigo só sai depois do servidor confirmar', () => {
  it('custo só na fila deste aparelho não libera a limpeza', () => {
    let n = nuvemVazia(true);
    n = receberParte(n, 'raiz', raiz());
    n = receberParte(n, 'produtos', new Map([['p', { id: 'p', nome: 'P', custo: 500, custosAdicionais: 0 } as unknown as Product]]));
    n = receberParte(n, 'privCustos', { p: { p: { c: 500 } } });
    expect(limparLegado(n, { custos: {}, config: {}, vendas: new Map() })).toEqual([]);
    expect(limparLegado(n, { custos: { p: { c: 500 } }, config: {}, vendas: new Map() }).map((o) => o.caminho.at(-1))).toEqual(['p']);
  });
});

describe('cópia e restauração', () => {
  const v = (id: string, total = 100): Venda => ({ id, quando: `2026-12-2${id}T10:00:00Z`, itens: [{ produtoId: 'p', nome: 'P', qtd: 1, unidade: 'un', total, custo: null }], desconto: 0, total, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '' });
  it('vendas feitas depois da cópia continuam; a de agora vale mais', () => {
    const r = juntarRestaurado({ ...CFG, vendas: [v('2'), { ...v('1'), cancelada: 'x' }] }, { ...CFG, vendas: [v('1'), v('0')], perdaPct: 5 });
    expect(r.vendas!.map((x) => x.id)).toEqual(['2', '1', '0']);
    expect(r.vendas![1].cancelada).toBe('x');
    expect(r.perdaPct).toBe(5);
  });
  it('cópia sem imagens repõe as fotos que a loja tem hoje; esgotado e chamada voltam', () => {
    const foto = `data:image/webp;base64,${'A'.repeat(900)}`;
    const p = { id: 'p', nome: 'P', categoria: '', unidade: 'un', custo: 1, custosAdicionais: 0, venda: 2, propQtd: null, propUnidade: null, observacoes: '', foto, esgotado: true, chamada: 'Oi' } as Product;
    const st = { lista: { nome: 'L', categorias: [], produtos: [p] }, loja: { ...defaultStore(), logo: foto }, config: CFG };
    const txt = criarBackup(semImagens(st.lista), semImagens(st.loja), semImagens(st.config));
    expect(txt).not.toContain('AAAA');
    const r = lerBackup(txt, st);
    expect(r.ok && [r.lista.produtos[0].foto, r.loja.logo, r.lista.produtos[0].esgotado, r.lista.produtos[0].chamada]).toEqual([foto, foto, true, 'Oi']);
    const semAtual = lerBackup(txt);
    expect(semAtual.ok && [semAtual.lista.produtos[0].foto, semAtual.loja.logo]).toEqual([undefined, null]);
  });
});

describe('links do catálogo', () => {
  for (const arq of ['public/cardapio/cardapio.js', 'public/loja/loja.js'])
    it(`${arq}: javascript: não vira link`, () => {
      const fonte = readFileSync(arq, 'utf8');
      const f = /function linkSeguro\(u\) \{[\s\S]*?\n {2}\}/.exec(fonte)![0];
      const seguro = new Function(`${f}; return linkSeguro;`)() as (u: string) => boolean;
      for (const u of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'vbscript:x']) expect(seguro(u), u).toBe(false);
      for (const u of ['https://instagram.com/x', '#/p/1', '../logo.jpg', 'tel:+55', 'data:image/png;base64,AA', 'foto-abc', '?loja=x']) expect(seguro(u), u).toBe(true);
    });
});
