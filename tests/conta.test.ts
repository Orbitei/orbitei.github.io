/** Conta OPCIONAL do comprador no catálogo: lógica pura (lib.js) e o carregamento do login só quando a pessoa toca em "Entrar". */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const mod = { exports: {} as Record<string, any> };
new Function('module', ler('../public/cardapio/lib.js'))(mod);
const L = mod.exports;

describe('carregamento do login', () => {
  const conta = ler('../public/cardapio/conta.js');
  const versao = JSON.parse(ler('../package.json')).dependencies.firebase.replace(/^[\^~]/, '');
  it('conta.js usa o SDK do CDN na mesma versão do package.json', () => {
    const urls = [...conta.matchAll(/from '(https:\/\/www\.gstatic\.com\/firebasejs\/[^']+)'/g)].map((m) => m[1]);
    expect(urls).toEqual([`https://www.gstatic.com/firebasejs/${versao}/firebase-app.js`, `https://www.gstatic.com/firebasejs/${versao}/firebase-auth.js`]);
  });
  it('tudo o que conta.js importa existe no SDK', () => {
    const exporta = (f: string) => new Set([...ler(`../node_modules/firebase/${f}`).matchAll(/export *\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(' as ').pop()!)));
    for (const [arq, bloco] of [...conta.matchAll(/import \{([^}]*)\} from '[^']*\/(firebase-[a-z]+\.js)'/g)].map((m) => [m[2], m[1]] as const)) {
      const tem = exporta(arq);
      for (const nome of bloco.split(',').map((x) => x.trim()).filter(Boolean)) expect(tem.has(nome), `${arq}: ${nome}`).toBe(true);
    }
  });
  it('o catálogo não baixa o Firebase de saída (só conta.js, sob demanda)', () => {
    expect(ler('../public/cardapio/index.html')).not.toMatch(/conta\.js|gstatic/);
    expect(ler('../public/cardapio/cardapio.js')).not.toMatch(/gstatic/);
    expect(ler('../public/cardapio/cardapio.js')).toContain("sc.type = 'module'; sc.src = './conta.js'");
  });
  it('login do comprador separado do login da equipe (app com nome próprio)', () => {
    expect(conta).toMatch(/initializeApp\([^;]*'comprador'\)/);
  });
  it('nuvem.js do build leva domínio e app (vite.config.ts)', () => {
    expect(ler('../vite.config.ts')).toContain("dominio: env.VITE_FB_AUTH_DOMAIN ?? '', app: env.VITE_FB_APP_ID ?? ''");
  });
});

describe('dados do comprador', () => {
  it('pedido com conta leva o uid; sem conta, igual a antes', () => {
    const base = { itens: [{ i: 'a', n: 'X', g: 1, total: 1000, ud: 'un' }], nome: 'Ana', telefone: '1', endereco: 'Rua', obs: '', modo: 'entrega' };
    expect(Object.keys(L.pedidoNuvem(base).fields)).not.toContain('uid');
    expect(L.pedidoNuvem({ ...base, uid: 'abcDEF123_-' }).fields.uid).toEqual({ stringValue: 'abcDEF123_-' });
    expect(Object.keys(L.pedidoNuvem({ ...base, uid: 'a/b' }).fields)).not.toContain('uid');
  });
  it('perfil: só nome, telefone, endereço e criado, com tamanho limitado', () => {
    const p = L.perfilComprador({ nome: ' Ana ', telefone: '86 9', endereco: 'x'.repeat(400), email: 'a@b.c', criado: '2026-12-10T10:00:00Z' });
    expect(Object.keys(p).sort()).toEqual(['criado', 'endereco', 'nome', 'telefone']);
    expect(p.nome).toBe('Ana');
    expect(p.endereco).toHaveLength(300);
    expect(Object.keys(L.perfilNuvem(p).fields).sort()).toEqual(['criado', 'endereco', 'nome', 'telefone']);
    expect(L.perfilComprador({}).criado).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
  it('lerFs desfaz campoFs (ida e volta)', () => {
    const o = { a: 'x', n: 3, d: 1.5, l: [1, 'b'], m: { k: 'v' } };
    const fs = L.pedidoNuvem({ itens: [{ n: 'Y', g: 2, total: 5 }], nome: 'N' }).fields;
    expect(L.docFs({ fields: fs }).itens).toEqual([{ n: 'Y', g: 2, t: 5 }]);
    expect(L.docFs({ fields: { a: { stringValue: 'x' }, n: { integerValue: '3' }, d: { doubleValue: 1.5 }, l: { arrayValue: { values: [{ integerValue: '1' }, { stringValue: 'b' }] } }, m: { mapValue: { fields: { k: { stringValue: 'v' } } } } } })).toEqual(o);
  });
  it('consulta dos pedidos: where uid == o próprio uid', () => {
    const q = L.consultaPedidos('u1').structuredQuery;
    expect(q.from).toEqual([{ collectionId: 'pedidos' }]);
    expect(q.where.fieldFilter).toEqual({ field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: 'u1' } });
    expect(L.nuvemDaLoja({ projeto: 'p', chave: 'k' }, 'jottav').consulta).toBe('https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/lojas/jottav:runQuery?key=k');
  });
  it('pedidos da consulta: mais novo primeiro, situação conhecida, itens vazios fora', () => {
    const doc = (id: string, criado: string, situacao: string, itens: unknown[]) => ({ document: { name: `projects/p/databases/(default)/documents/lojas/j/pedidos/${id}`, fields: L.pedidoNuvem({ itens: [], nome: '' }).fields && { criado: { stringValue: criado }, situacao: { stringValue: situacao }, total: { integerValue: '1500' }, itens: { arrayValue: { values: (itens as any[]).map((x) => ({ mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) } })) } } } } });
    const r = L.pedidosDaConsulta([{ readTime: 'x' }, doc('a', '2026-12-01T10:00:00Z', 'entregue', [{ i: 'p1', n: 'Pão', g: 2, t: 1500, u: 'un' }]), doc('b', '2026-12-05T10:00:00Z', 'hacker', [{ n: 'Café', g: 250, t: 900 }]), doc('c', '2026-12-06T10:00:00Z', 'novo', [])]);
    expect(r.map((x: any) => x.id)).toEqual(['b', 'a']);
    expect(r[0].situacao).toBe('novo');
    expect(r[1].itens).toEqual([{ i: 'p1', n: 'Pão', g: 2, t: 1500, u: 'un' }]);
    expect(L.pedidosDaConsulta(null)).toEqual([]);
  });
  it('resumo dos itens e data', () => {
    expect(L.resumoItens([{ n: 'Pão', g: 2, u: 'un' }, { n: 'Café', g: 250 }, { n: 'A', g: 1, u: 'x' }, { n: 'B', g: 1, u: 'x' }, { n: 'C', g: 1, u: 'x' }])).toBe('2 × Pão, Café 250 g, A e mais 2');
    expect(L.fmtDataHora('nada')).toBe('');
    expect(L.fmtDataHora('2026-12-10T12:05:00')).toBe('10/12/2026 às 12h05');
  });
});

describe('cartão fidelidade (só leitura)', () => {
  const ped = (situacao: string, total = 2000) => ({ situacao, total });
  it('conta só os entregues; sem cartão = null', () => {
    expect(L.carimbos([ped('entregue')], null)).toBeNull();
    expect(L.carimbos([ped('entregue')], { n: 0 })).toBeNull();
    const c = L.carimbos([ped('entregue'), ped('entregue'), ped('novo'), ped('cancelado'), ped('pronto')], { n: 5, p: 'café' });
    expect(c).toEqual({ conta: 2, n: 5, marcados: 2, ganhos: 0, faltam: 3 });
  });
  it('respeita o mínimo da compra e vira cartão completo', () => {
    const lista = Array.from({ length: 7 }, () => ped('entregue', 3000)).concat([ped('entregue', 500)]);
    expect(L.carimbos(lista, { n: 3, m: 1000, p: 'x' })).toEqual({ conta: 7, n: 3, marcados: 1, ganhos: 2, faltam: 2 });
  });
});

describe('pedir de novo', () => {
  const hoje: Record<string, { chave: string; porUn: boolean; min: number }> = {
    a: { chave: 'i:a', porUn: true, min: 50 },
    b: { chave: 'i:b', porUn: false, min: 50 },
  };
  const achar = (id: string) => hoje[id] ?? null;
  it('monta o carrinho com o que ainda existe; o resto vai em faltaram', () => {
    const r = L.pedirDeNovo([{ i: 'a', n: 'Pão', g: 2, u: 'un' }, { i: 'b', n: 'Café', g: 250 }, { i: 'b', n: 'Café (Kit)', g: 100 }, { i: 'z', n: 'Sumiu', g: 1 }, { n: 'Sem id', g: 1 }], achar);
    expect(r.carrinho).toEqual({ 'i:a': 2, 'i:b': 350 });
    expect(r.faltaram).toEqual(['Sumiu', 'Sem id']);
  });
  it('mudou de jeito de vender (peso x unidade): não adivinha', () => {
    expect(L.pedirDeNovo([{ i: 'a', n: 'Pão', g: 300 }], achar)).toEqual({ carrinho: {}, faltaram: ['Pão'] });
  });
  it('unidade até 99', () => {
    expect(L.pedirDeNovo([{ i: 'a', n: 'Pão', g: 80, u: 'un' }, { i: 'a', n: 'Pão', g: 80, u: 'un' }], achar).carrinho).toEqual({ 'i:a': 99 });
  });
});

describe('login: mensagens e conferência', () => {
  it('erros em português; fechar o Google não mostra erro', () => {
    expect(L.erroLogin('auth/invalid-credential')).toMatch(/não conferem/);
    expect(L.erroLogin('auth/popup-closed-by-user')).toBe('');
    expect(L.erroLogin('carregar')).toMatch(/internet/);
    expect(L.erroLogin('qualquer')).toMatch(/Tente de novo/);
  });
  it('confere e-mail e senha antes de enviar', () => {
    expect(L.conferirLogin('', '', 'entrar')).toEqual({ email: 'Escreva o seu e-mail.', senha: 'Escreva a sua senha.' });
    expect(L.conferirLogin('a@b.com', '1234567', 'criar').senha).toMatch(/8 caracteres/);
    expect(L.conferirLogin('a@b.com', '1234567', 'entrar')).toEqual({ email: '', senha: '' });
    expect(L.conferirLogin('a@b.com', '', 'esqueci')).toEqual({ email: '', senha: '' });
    expect(L.conferirLogin('ab.com', 'x', 'entrar').email).toMatch(/não parece certo/);
  });
});
