import { describe, expect, it } from 'vitest';
import { contraste, corDeTexto, lojaDaPorta, marcaDoCardapio, papelLegivel, parLegivel, resumoDoDia, saudacao, semLojaNoEndereco, temaDoPainel, ESCURO } from '../src/core/marcaLoja';
import type { Product, Venda } from '../src/types';

describe('porta do painel da loja (?loja=)', () => {
  it('lê a loja do endereço e recusa reservados e inválidos', () => {
    expect(lojaDaPorta('?loja=jottav')).toBe('jottav');
    expect(lojaDaPorta('?x=1&loja=Temperei')).toBe('temperei');
    expect(lojaDaPorta('')).toBe('');
    expect(lojaDaPorta('?loja=ominis')).toBe('');
    expect(lojaDaPorta('?loja=a--b')).toBe('');
    expect(lojaDaPorta('?loja=ab')).toBe('');
    expect(lojaDaPorta('?loja=%E0%A4%A')).toBe('');
    expect(lojaDaPorta('?loja=<script>')).toBe('');
  });
  it('tira o ?loja= do endereço sem perder o resto', () => {
    expect(semLojaNoEndereco('?loja=jottav')).toBe('');
    expect(semLojaNoEndereco('?a=1&loja=jottav&b=2')).toBe('?a=1&b=2');
  });
});

describe('marca lida do catálogo público', () => {
  const cat = { v: 1, loja: { nome: 'JottaV', logo: 'data:image/png;base64,xx', cores: { p: '#C8231C', d: '#F3B229', f: '#FFF8EC' } }, categorias: [{ nome: 'A', itens: [{ n: 'x', c: 999 }] }] };
  it('pega só nome, logo e cores', () => {
    expect(marcaDoCardapio(JSON.stringify(cat))).toEqual({ nome: 'JottaV', logo: 'data:image/png;base64,xx', cores: { primaria: '#C8231C', destaque: '#F3B229', fundo: '#FFF8EC' } });
  });
  it('sem publicação, estragado ou sem nome: null (fica o visual Orbitei)', () => {
    expect(marcaDoCardapio('')).toBeNull();
    expect(marcaDoCardapio('{x')).toBeNull();
    expect(marcaDoCardapio({ loja: { nome: '  ' } })).toBeNull();
  });
  it('cor inválida volta à do Orbitei; logo só data:image ou https', () => {
    const m = marcaDoCardapio({ loja: { nome: 'X', logo: 'javascript:alert(1)', cores: { p: 'red', d: '#12', f: null } } })!;
    expect(m.logo).toBeNull();
    expect(m.cores).toEqual({ primaria: '#24392C', destaque: '#D2702F', fundo: '#EFEBE1' });
  });
});

describe('contraste AA com qualquer cor de loja', () => {
  // uma amostra larga: cinzas médios, amarelos, vermelhos, cores claras e escuras
  const cores: string[] = [];
  for (let r = 0; r <= 255; r += 51) for (let g = 0; g <= 255; g += 51) for (let b = 0; b <= 255; b += 51) cores.push('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
  cores.push('#777777', '#808080', '#F3B229', '#C8231C', '#3F6B3A', '#B5643C', '#FFFF00', '#00FFFF');
  it('parLegivel sempre dá 4,5:1 ou mais', () => {
    for (const c of cores) {
      const p = parLegivel(c);
      expect(contraste(p.fundo, p.texto), c).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('cor que já passa não muda; mostarda como texto escurece', () => {
    expect(corDeTexto('#24392C', '#FFFFFF')).toBe('#24392C');
    const m = corDeTexto('#F3B229', '#FFFFFF');
    expect(m).not.toBe('#F3B229');
    expect(contraste(m, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });
  it('fundo escuro da loja vira papel claro (o texto do sistema é tinta)', () => {
    expect(contraste(papelLegivel('#111111'), ESCURO)).toBeGreaterThanOrEqual(7);
    expect(papelLegivel('#EFEBE1')).toBe('#EFEBE1');
  });
  it('tema do painel: todos os pares de texto e fundo passam AA', () => {
    for (const p of cores) {
      for (const d of ['#F3B229', '#D2702F', '#FFFFFF', '#000000', '#777777']) {
        const t = temaDoPainel({ primaria: p, destaque: d, fundo: p });
        const par = (a: string, b: string) => contraste(t[a], t[b]);
        expect(par('--primary', '--on-primary'), p).toBeGreaterThanOrEqual(4.5);
        expect(par('--primary-dark', '--on-dark'), p).toBeGreaterThanOrEqual(4.5);
        expect(par('--accent', '--on-accent'), d).toBeGreaterThanOrEqual(4.5);
        expect(par('--accent-ink', '--accent-soft'), d).toBeGreaterThanOrEqual(4.5);
        expect(par('--primary', '--primary-soft'), p).toBeGreaterThanOrEqual(4.5);
        expect(contraste(t['--primary'], '#FFFCF5'), p).toBeGreaterThanOrEqual(4.5);
        expect(contraste(t['--paper'], ESCURO), p).toBeGreaterThanOrEqual(7);
      }
    }
  });
  it('as cores do Orbitei ficam como estão', () => {
    const t = temaDoPainel({ primaria: '#24392C', destaque: '#D2702F', fundo: '#EFEBE1' });
    expect(t['--primary']).toBe('#24392C');
    expect(t['--accent']).toBe('#D2702F');
    expect(t['--paper']).toBe('#EFEBE1');
  });
});

describe('resumo do dia do Início', () => {
  const p = (id: string, estoque: number | null, min: number | null) => ({ id, nome: id, estoque, estoqueMinimo: min }) as unknown as Product;
  const v = (quando: string, total: number, cancelada = false) => ({ quando, total, cancelada, itens: [] }) as unknown as Venda;
  it('soma só as vendas de hoje que não foram canceladas', () => {
    const hoje = '2026-12-10';
    const r = resumoDoDia([v('2026-12-10T10:00:00', 1500), v('2026-12-10T11:00:00', 500, true), v('2026-12-09T11:00:00', 900)], [], 2, hoje);
    expect(r).toMatchObject({ vendas: 1, total: 1500, pedidosNovos: 2 });
  });
  it('estoque baixo: só quem tem estoque e mínimo, no mínimo ou abaixo, o mais crítico primeiro', () => {
    const r = resumoDoDia(undefined, [p('a', 5, 10), p('b', 0, 4), p('c', 11, 10), p('d', null, 3), p('e', 2, null), p('f', 3, 0)], 0, '2026-12-10');
    expect(r.estoqueBaixo.map((x) => x.id)).toEqual(['b', 'a']);
    expect(r.produtos).toBe(6);
  });
  it('saudação pela hora', () => {
    expect(saudacao(8)).toBe('Bom dia');
    expect(saudacao(14)).toBe('Boa tarde');
    expect(saudacao(20)).toBe('Boa noite');
    expect(saudacao(2)).toBe('Boa noite');
  });
});
