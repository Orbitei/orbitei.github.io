/**
 * Teste "de mesa" das regras do Firestore (sem emulador: a rede está bloqueada).
 * Confere a estrutura do arquivo e as frases das regras críticas. Mudou a regra? Atualize aqui de propósito.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RESERVADOS } from '../src/core/lojas';

const R = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
/** só o código (sem comentários) e com espaços normalizados */
const codigo = R.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
const plano = codigo.replace(/\s+/g, ' ');
/** do `{` em `de` até a chave que fecha (ignora chaves dentro de 'textos', como em regex {4}) */
function ate(de: number): string {
  let n = 0;
  let aspas = false;
  for (let j = de; j < plano.length; j++) {
    const c = plano[j];
    if (c === "'") aspas = !aspas;
    else if (!aspas && c === '{') n++;
    else if (!aspas && c === '}' && --n === 0) return plano.slice(de + 1, j);
  }
  throw new Error('bloco sem fim');
}
/** trecho de um `match` (do `match X {` até a chave que fecha) */
function bloco(cab: string): string {
  const i = plano.indexOf(`match ${cab} {`);
  expect(i, `match ${cab}`).toBeGreaterThanOrEqual(0);
  return ate(i + `match ${cab} `.length);
}
/** corpo de uma função */
const funcao = (nome: string) => {
  const m = new RegExp(`function ${nome}\\([^)]*\\) \\{`).exec(plano);
  expect(m, `function ${nome}`).not.toBeNull();
  return ate(m!.index + m![0].length - 1);
};
const funcoes = () => [...plano.matchAll(/function (\w+)\(/g)].map((m) => [m[1], funcao(m[1])] as const);

describe('firestore.rules: sintaxe básica', () => {
  it('versão 2, chaves, parênteses e colchetes fechando', () => {
    expect(R.startsWith("rules_version = '2';")).toBe(true);
    for (const [a, b] of [['{', '}'], ['(', ')'], ['[', ']']]) expect(codigo.split(a).length, a).toBe(codigo.split(b).length);
  });
  it('aspas simples fechando em toda linha', () => {
    for (const l of codigo.split('\n')) expect((l.match(/'/g) ?? []).length % 2, l).toBe(0);
  });
  it('toda função tem return e termina em ;', () => {
    const fs = funcoes();
    expect(fs.length).toBeGreaterThan(10);
    for (const [nome, corpo] of fs) expect(corpo.trim(), nome).toMatch(/^(let \w+ = [^;]+; )*return [^;]+;$/);
  });
  it('toda regra allow termina em ; e não usa = solto', () => {
    const allows = plano.match(/allow [^;]+;/g) ?? [];
    expect(allows.length).toBeGreaterThan(12);
    for (const a of allows) {
      expect(a, a).toMatch(/^allow (read|write|create|update|delete)(, (read|write|create|update|delete))*: if /);
      expect(a.replace(/[=!<>]=/g, ''), a).not.toMatch(/[^=!<>]=[^=]/);
    }
  });
  it('nada aberto para todos além de ler o público (catálogo e cores do Orbitei)', () => {
    expect(plano.match(/if true/g)).toHaveLength(2);
    expect(bloco('/publico/{doc}')).toContain('allow read: if true;');
    expect(bloco('/orbitei/{doc}')).toContain('allow read: if true;');
  });
});

describe('F8: papéis', () => {
  it('gestor = Ominis ou equipe com papel dono/gerente (sem papel = caixa)', () => {
    expect(funcao('gestor')).toContain("acesso(loja).papeis.get(email(), 'caixa') in ['dono', 'gerente']");
  });
  it('tudo da loja: a equipe lê, só gestor grava (cópias só gestor lê)', () => {
    const b = bloco('/{col}/{resto=**}');
    expect(b).toContain("allow read: if suporte(loja) || (membro(loja) && (!(col in ['copias', 'privado', 'custoVendas', 'lotes', 'orcamentos', 'historico', 'quase', 'interesse', 'buscas']) || gestor(loja)));");
    expect(b).toContain('allow write: if gestor(loja);');
    expect(plano).not.toMatch(/allow (read, )?write: if membro\(loja\)/);
  });
  it('raiz: caixa só muda config.vendasPausadas e config.compras', () => {
    expect(plano).toContain('allow update: if gestor(loja) || (membro(loja) && raizDoCaixa());');
    expect(funcao('raizDoCaixa')).toContain("affectedKeys().hasOnly(['config'])");
    expect(funcao('raizDoCaixa')).toContain("config.diff(resource.data.config).affectedKeys().hasOnly(['vendasPausadas', 'compras'])");
  });
  it('produtos: caixa só o estoque', () => {
    expect(bloco('/produtos/{id}')).toContain('allow update: if membro(loja) && soEstoque();');
    expect(funcao('soEstoque')).toContain("affectedKeys().hasOnly(['estoque', 'esgotado'])");
    expect(funcao('soEstoque')).toContain("get('esgotado', false) is bool");
  });
  it('vendasDia: formato do dia e sem apagar vendas', () => {
    const b = bloco('/vendasDia/{dia}');
    expect(b).toContain('allow create: if membro(loja) && diaDeVendas(dia);');
    expect(b).toContain('removedKeys().size() == 0');
    expect(funcao('diaDeVendas')).toContain("keys().hasOnly(['dia', 'v', 'c'])");
    expect(b).toContain('&& soAcrescentaOuCancela();');
    expect(funcao('soAcrescentaOuCancela')).toContain('changedKeys()');
    expect(funcao('soAcrescentaOuCancela')).toContain("affectedKeys().hasOnly(['cancelada'])");
  });
  it('caixa cria e altera só clientes, caixas e contas a receber; histórico só acrescenta', () => {
    expect(bloco('/{col}/{id}')).toContain("allow create, update: if membro(loja) && (col in ['clientes', 'caixas']");
    expect(bloco('/{col}/{id}')).toContain("col == 'contas' && request.resource.data.get('tipo', '') == 'receber'");
    expect(bloco('/{col}/{id}')).toContain("resource == null || resource.data.get('tipo', '') == 'receber'");
    expect(bloco('/historico/{id}')).toContain('allow create: if membro(loja);');
  });
  it('pedidos: equipe muda só situação e venda pausada', () => {
    expect(bloco('/pedidos/{id}')).toContain('allow update: if membro(loja) && situacaoDoPedido();');
    expect(funcao('situacaoDoPedido')).toContain("affectedKeys().hasOnly(['situacao', 'vendaPausada'])");
  });
  it('público, meta, lotes e cópias não aparecem em nenhuma regra do caixa', () => {
    for (const c of ['publico', 'meta', 'lotes', 'copias', 'orcamentos']) expect(bloco('/{col}/{id}')).not.toContain(`'${c}'`);
  });
});

describe('F9: pedidos', () => {
  const b = () => bloco('/pedidos/{id}');
  it('loja existe e não está pausada', () => {
    expect(b()).toContain("allow create: if existe(loja) && acesso(loja).plano != 'pausado'");
  });
  it('criado perto de request.time (até 2 h)', () => {
    expect(b()).toContain('criadoAgora(request.resource.data.criado)');
    expect(funcao('criadoAgora')).toContain('criadoMs(c) > request.time.toMillis() - 7200000');
    expect(funcao('criadoAgora')).toContain('criadoMs(c) < request.time.toMillis() + 7200000');
    expect(funcao('criadoMs')).toContain('timestamp.date(int(d[0]), int(d[1]), int(d[2])).toMillis()');
  });
  it('itens: lista de 1 a 40, cada um conferido', () => {
    expect(b()).toContain('itensOk(request.resource.data.itens)');
    const f = funcao('itensOk');
    expect(f).toContain('l is list && l.size() > 0 && l.size() <= 40');
    for (let i = 0; i < 40; i++) expect(f).toContain(`(l.size() <= ${i} || itemOk(l[${i}]))`);
    const it = funcao('itemOk');
    expect(it).toContain("x.keys().hasOnly(['i', 'n', 'g', 't', 'u'])");
    for (const s of ['x.n.size() <= 120', 'x.g is int', 'x.t is int', "x.get('i', '').size() <= 64", "x.get('u', '').size() <= 40"]) expect(it).toContain(s);
  });
  it('o pedido que o catálogo gera passa no formato (campos e tamanhos)', () => {
    const mod = { exports: {} as { pedidoNuvem: (d: unknown) => { fields: Record<string, unknown> } } };
    new Function('module', readFileSync(new URL('../public/cardapio/lib.js', import.meta.url), 'utf8'))(mod);
    const L = mod.exports;
    const p = L.pedidoNuvem({ itens: [{ i: 'abc', n: 'X-Burguer', g: 2, total: 3000, ud: 'un' }], nome: 'Ana', telefone: '1', endereco: 'Rua', obs: '', modo: 'entrega' });
    expect(Object.keys(p.fields).sort()).toEqual(['criado', 'endereco', 'itens', 'nome', 'obs', 'origem', 'situacao', 'telefone', 'total']);
    // com conta: só o campo uid a mais (as regras aceitam 'uid' na lista de campos)
    const pc = L.pedidoNuvem({ itens: [{ n: 'X', g: 1, total: 1 }], nome: 'Ana', uid: 'u1' } as unknown);
    expect(Object.keys(pc.fields).sort()).toEqual(['criado', 'endereco', 'itens', 'nome', 'obs', 'origem', 'situacao', 'telefone', 'total', 'uid']);
    const criado = (p.fields.criado as { stringValue: string }).stringValue;
    expect(criado).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,9})?Z$/);
    const item = (p.fields.itens as { arrayValue: { values: { mapValue: { fields: Record<string, Record<string, string>> } }[] } }).arrayValue.values[0].mapValue.fields;
    expect(Object.keys(item).every((k) => ['i', 'n', 'g', 't', 'u'].includes(k))).toBe(true);
    expect(item.g.integerValue).toBe('2');
    expect(item.t.integerValue).toBe('3000');
  });
});

describe('F10 e F11: acessos', () => {
  const b = () => bloco('/acessos/{loja}');
  it('não cadastra link com dados de loja antiga', () => {
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja))');
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja)/meta/loja)');
    expect(b()).toContain('!exists(/databases/$(database)/documents/lojas/$(loja)/publico/cardapio)');
  });
  it('links reservados iguais aos do sistema', () => {
    const m = /!\(loja in \[([^\]]+)\]\)/.exec(b());
    expect(m![1].split(',').map((x) => x.trim().replace(/'/g, ''))).toEqual(RESERVADOS);
  });
  it('dono muda nome (1 a 60), equipe e papéis; dono, plano e criado só a Ominis', () => {
    expect(b()).toContain("affectedKeys().hasOnly(['equipe', 'papeis', 'nome', 'suporte'])");
    expect(b()).toContain('request.resource.data.nome.size() > 0 && request.resource.data.nome.size() <= 60');
    expect(b()).toContain('allow update: if ominis() || (logado() && resource.data.dono == email()');
    expect(b()).toContain('allow delete: if ominis();');
  });
});

describe('comprador: conta opcional no catálogo', () => {
  const ped = () => bloco('/pedidos/{id}');
  const comp = () => bloco('/compradores/{uid}');
  it('comprador = login com e-mail confirmado (Google já vem confirmado; senha só depois do link)', () => {
    expect(funcao('comprador')).toBe(' return request.auth != null && request.auth.token.email_verified == true; ');
  });
  it('pedido: toda a validação de antes continua, e uid só se for o do login', () => {
    const b = ped();
    for (const s of ["allow create: if existe(loja) && acesso(loja).plano != 'pausado'", 'criadoAgora(request.resource.data.criado)', 'itensOk(request.resource.data.itens)', "request.resource.data.situacao == 'novo'", 'request.resource.data.total <= 100000000'])
      expect(b).toContain(s);
    expect(b).toContain("keys().hasOnly(['criado', 'nome', 'telefone', 'endereco', 'obs', 'itens', 'total', 'origem', 'situacao', 'uid']) && uidDoPedido()");
    expect(funcao('uidDoPedido')).toContain("!request.resource.data.keys().hasAny(['uid']) || (comprador() && request.resource.data.uid == request.auth.uid)");
  });
  it('pedido: comprador lê só os dele e, ao apagar a conta, só pode tirar o uid', () => {
    const b = ped();
    expect(b).toContain('allow read: if comprador() && resource.data.uid == request.auth.uid;');
    expect(b).toContain("allow update: if comprador() && resource.data.uid == request.auth.uid && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['uid']) && !request.resource.data.keys().hasAny(['uid']);");
    expect(b).toContain('allow update: if membro(loja) && situacaoDoPedido();');
  });
  it('perfil: só o dono do uid lê, grava e apaga; criado não muda; loja precisa existir', () => {
    const b = comp();
    expect(b).toContain('allow read, delete: if comprador() && request.auth.uid == uid;');
    expect(b).toContain('allow create: if comprador() && request.auth.uid == uid && existe(loja) && perfilOk();');
    expect(b).toContain('allow update: if comprador() && request.auth.uid == uid && perfilOk() && request.resource.data.criado == resource.data.criado;');
    expect(funcao('perfilOk')).toContain("keys().hasOnly(['nome', 'telefone', 'endereco', 'criado'])");
    for (const s of ['nome.size() <= 80', 'telefone.size() <= 30', 'endereco.size() <= 300', 'criado.size() <= 40']) expect(funcao('perfilOk')).toContain(s);
  });
  it('compradores ficam dentro de lojas/{loja}: a equipe da loja lê pela regra geral; nenhuma outra loja vê', () => {
    const loja = bloco('/lojas/{loja}');
    expect(loja).toContain('match /compradores/{uid} {');
    expect(plano.match(/match \/compradores\//g)).toHaveLength(1);
    expect(bloco('/{col}/{resto=**}')).toContain("allow read: if suporte(loja) || (membro(loja) && (!(col in ['copias', 'privado', 'custoVendas', 'lotes', 'orcamentos', 'historico', 'quase', 'interesse', 'buscas']) || gestor(loja)));");
    expect(bloco('/{col}/{id}')).not.toContain("'compradores'");
  });
  it('as regras do comprador nunca usam membro() nem abrem para todos', () => {
    expect(comp()).not.toMatch(/membro|if true/);
    expect(funcao('comprador')).not.toContain('email()');
  });
});

describe('suporte e avisos', () => {
  const txt = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  it('o dono pode desligar o suporte da Ominis; sem acesso gravado, a Ominis segue', () => {
    expect(txt).toContain("function suporte(loja) {");
    expect(txt).toContain("acesso(loja).get('suporte', true) != false");
    expect(txt).toContain('return suporte(loja) || (membro(loja)');
    expect(txt).toContain("request.resource.data.get('suporte', true) is bool");
  });
  it('aviso geral: quem entrou lê, só a Ominis escreve', () => {
    const i = txt.indexOf('match /avisos/{id} {');
    expect(i).toBeGreaterThan(0);
    expect(txt.slice(i, i + 120)).toContain('allow read: if logado();');
    expect(txt.slice(i, i + 120)).toContain('allow write: if ominis();');
  });
});

describe('parte 2: interesse, buscas e quase pediram', () => {
  it('contadores só somam 1 e não crescem sem fim', () => {
    expect(funcao('somaUm')).toContain('== antes.get(request.resource.data.k, 0) + 1');
    for (const m of ['/interesse/{dia}', '/buscas/{dia}']) {
      expect(bloco(m)).toContain('existe(loja)');
      expect(bloco(m)).not.toMatch(/allow (read|delete|write)/);
    }
    for (let h = 0; h < 24; h++) expect(bloco('/visitas/{dia}')).toContain(`umAMais('h${String(h).padStart(2, '0')}')`);
  });
  it('quase pediram: só com aceite, ninguém de fora lê nem troca o telefone', () => {
    const q = bloco('/quase/{id}');
    expect(q).not.toMatch(/allow (read|delete|write)/);
    expect(q).toContain('request.resource.data.aceite == request.resource.data.criado');
    expect(q).toContain('request.resource.data.telefone == resource.data.telefone');
  });
});
