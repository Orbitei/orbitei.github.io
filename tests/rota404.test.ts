import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RESERVADOS } from '../src/core/lojas';

// A regra do 404.html fica dentro do próprio arquivo (o GitHub Pages serve ele em qualquer caminho).
// O teste tira o <script> da página e roda a função pura.
const html = readFileSync('public/404.html', 'utf8');
const codigo = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
const m: { exports: Record<string, unknown> } = { exports: {} };
new Function('module', codigo)(m);
const R = m.exports as { rota404: (p: string, s: string, h: string, host: string) => string; raizDo: (p: string, host: string) => string; RESERVADOS: string[] };
const ir = (p: string, s = '', h = '', host = 'orbitei.com.br') => R.rota404(p, s, h, host);

describe('404.html: link curto da loja', () => {
  it('leva ao catálogo e à página da loja, com parâmetros e #', () => {
    expect(ir('/jottav')).toBe('/cardapio/?loja=jottav');
    expect(ir('/jottav/')).toBe('/cardapio/?loja=jottav');
    expect(ir('/JottaV/loja', '?o=instagram', '#/p/x')).toBe('/cardapio/?loja=jottav&o=instagram#/loja');
    expect(ir('/JottaV/entrada', '?o=instagram')).toBe('/cardapio/?loja=jottav&o=instagram#/loja');
    expect(ir('/jottav', '?c=VIZ7&loja=outra')).toBe('/cardapio/?loja=jottav&c=VIZ7');
  });
  it('porta do painel da loja: /loja/painel abre o sistema com a loja indicada', () => {
    expect(ir('/jottav/painel')).toBe('/?loja=jottav');
    expect(ir('/JottaV/painel/', '?x=1&loja=outra', '#/pedidos')).toBe('/?loja=jottav&x=1#/pedidos');
    expect(ir('/orbitei/temperei/painel', '', '', 'dono.github.io')).toBe('/orbitei/?loja=temperei');
    expect(ir('/painel')).toBe('');
    expect(ir('/ominis/painel')).toBe('');
    expect(ir('/jottav/painel/x')).toBe('');
    expect(ir('/a--b/painel')).toBe('');
  });
  it('2 partes (que não sejam /loja) ou mais: página não encontrada, sem laço', () => {
    expect(ir('/jottav/qualquer')).toBe('');
    expect(ir('/assets/x')).toBe('');
    expect(ir('/jottav/cardapio/')).toBe('');
    expect(ir('/jottav/loja/x')).toBe('');
    // o destino nunca cai de novo no 404 gerando outro destino
    for (const p of ['/cardapio/', '/loja/', '/cardapio/cardapio/']) expect(ir(p)).toBe('');
  });
  it('links reservados e inválidos não abrem catálogo', () => {
    for (const r of ['ominis', 'admin', 'inicio', 'cardapio', 'loja', 'assets']) {
      expect(ir('/' + r)).toBe('');
      expect(ir('/' + r + '/loja')).toBe('');
    }
    expect(ir('/a--b')).toBe('');
    expect(ir('/ab')).toBe('');
    expect(ir('/-abc')).toBe('');
    expect(ir('/%E0%A4%A')).toBe('');
    expect(ir('/')).toBe('');
  });
  it('a lista de reservados é a mesma de src/core/lojas.ts', () => {
    expect(R.RESERVADOS).toEqual(RESERVADOS);
  });
  it('no GitHub Pages de projeto, a raiz é o nome do repositório', () => {
    expect(R.raizDo('/orbitei/jottav', 'dono.github.io')).toBe('/orbitei/');
    expect(ir('/orbitei/jottav', '', '', 'dono.github.io')).toBe('/orbitei/cardapio/?loja=jottav');
    expect(ir('/orbitei/jottav/loja', '', '', 'dono.github.io')).toBe('/orbitei/cardapio/?loja=jottav#/loja');
    expect(ir('/orbitei/jottav/x', '', '', 'dono.github.io')).toBe('');
    expect(R.raizDo('/jottav', 'orbitei.com.br')).toBe('/');
  });
});

describe('páginas públicas: o que mostrar', () => {
  const L = (() => {
    const x: { exports: Record<string, unknown> } = { exports: {} };
    new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(x);
    return x.exports as { situacaoCatalogo: (l: string, s: number, d: unknown) => string; comLoja: (m: string, n: string) => string };
  })();
  const cat = (itens: unknown[]) => ({ v: 1, loja: { nome: 'X' }, categorias: [{ nome: 'A', itens }] });
  it('sem loja no link, loja inexistente ou não publicada: loja não encontrada', () => {
    expect(L.situacaoCatalogo('', 200, cat([{ n: 'a' }]))).toBe('sem-loja');
    expect(L.situacaoCatalogo('naoexiste', 404, null)).toBe('sem-loja');
    expect(L.situacaoCatalogo('x', 403, null)).toBe('sem-loja');
    expect(L.situacaoCatalogo('x', -1, null)).toBe('sem-loja');
  });
  it('sem conexão ou arquivo estragado: tentar de novo', () => {
    expect(L.situacaoCatalogo('x', 0, null)).toBe('erro');
    expect(L.situacaoCatalogo('x', 500, null)).toBe('erro');
    expect(L.situacaoCatalogo('x', 200, { v: 2 })).toBe('erro');
  });
  it('publicado sem produtos tem mensagem própria', () => {
    expect(L.situacaoCatalogo('x', 200, cat([]))).toBe('vazio');
    expect(L.situacaoCatalogo('x', 200, cat([{ n: 'a' }]))).toBe('ok');
  });
  it('mês grátis terminado: o link avisa que está pausado', () => {
    const c = (ate: number) => ({ ...cat([{ n: 'a' }]), loja: { nome: 'L', ate } });
    expect(L.situacaoCatalogo('x', 200, c(Date.now() - 1))).toBe('parada');
    expect(L.situacaoCatalogo('x', 200, c(Date.now() + 60000))).toBe('ok');
  });
  it('nome da loja com pontuação não dobra o "!"', () => {
    expect(L.comLoja('Olá, {loja}! Quero:', 'Empório Dona Zica!')).toBe('Olá, Empório Dona Zica! Quero:');
    expect(L.comLoja('Olá, {loja}! Quero:', 'JottaV')).toBe('Olá, JottaV! Quero:');
    expect(L.comLoja('Pedido para {loja}.', 'Bar do Zé.')).toBe('Pedido para Bar do Zé.');
    expect(L.comLoja('{loja}, oi', 'Uau!')).toBe('Uau!, oi');
  });
  it('nenhuma página pública lê um cardapio.json comum a todas as lojas', () => {
    for (const f of ['public/cardapio/cardapio.js']) expect(readFileSync(f, 'utf8')).not.toMatch(/cardapio\.json/);
  });
});

describe('site na raiz da organização orbitei', () => {
  it('orbitei.github.io/jottav vai para o catálogo da raiz', () => {
    expect(R.raizDo('/jottav', 'orbitei.github.io')).toBe('/');
    expect(R.rota404('/jottav', '?o=insta', '', 'orbitei.github.io')).toBe('/cardapio/?loja=jottav&o=insta');
  });
});
