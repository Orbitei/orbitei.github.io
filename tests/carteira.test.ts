import { describe, expect, it } from 'vitest';
import { ultimaVendaDe } from '../src/core/raioX';
import { atencao, buscarClientes, codigoBR, codigosQueFaltam, documentoBR, documentoCerto, erroEmPortugues, errosDe, juntarErro, precisa, type Cliente, type ErroLoja } from '../src/core/carteira';
import { CATALOGO_PADRAO as C, fichaDe, fichaNova, situacao } from '../src/core/comercial';
import type { Acesso } from '../src/core/lojas';

const loja = (id: string, nome: string, o: Partial<Acesso> = {}): Acesso => ({ id, nome, dono: `${id}@x.com`, equipe: [`${id}@x.com`], papeis: {}, plano: 'ativo', criado: '2026-12-01T10:00:00Z', ...o });
const cli = (l: Acesso, o: Partial<Cliente['ficha']> = {}, cadastro?: Cliente['cadastro']): Cliente => ({ loja: l, ficha: { ...fichaNova(l.id, l.criado, C), ...o }, cadastro });
const lista = [
  cli(loja('ze', 'Zé do Lanche', { codigo: 482913 }), { documento: '11.222.333/0001-81', telefone: '(86) 99999-0007' }),
  cli(loja('bar', 'Bar da Praça', { codigo: 120345 }), { responsavel: 'Zélia Nunes', cidade: 'Parnaíba' }, { documento: '529.982.247-25', telefone: '', razao: '' }),
  cli(loja('pizza12', 'Pizza Boa', { codigo: 777888 })),
];
const acha = (b: string) => buscarClientes(lista, b).map((c) => c.loja.id);

describe('carteira de clientes', () => {
  it('código de 6 números sorteado, sem repetir o de ninguém, nem de loja excluída', () => {
    const l = [loja('a', 'A'), loja('b', 'B', { codigo: 200002 }), loja('c', 'C')];
    const fila = [200001, 200002, 300000, 300000, 400000];
    // 200001 era de uma loja excluída; 200002 é da B; o segundo 300000 acabou de sair
    expect(codigosQueFaltam(l, [200001], () => fila.shift()!)).toEqual([{ id: 'a', codigo: 300000 }, { id: 'c', codigo: 400000 }]);
    const muitos = codigosQueFaltam(Array.from({ length: 3000 }, (_, i) => loja(`l${i}`, 'L')), []).map((x) => x.codigo);
    expect(new Set(muitos).size).toBe(3000);
    expect(muitos.every((n) => /^\d{6}$/.test(codigoBR(n)))).toBe(true);
    expect(codigoBR(undefined)).toBe('');
  });
  it('busca: nome, depois CNPJ ou CPF, depois código, depois o resto', () => {
    expect(acha('ze')).toEqual(['ze', 'bar']); // nome antes do responsável
    expect(acha('LANCHE')).toEqual(['ze']);
    expect(acha('11222333')).toEqual(['ze']);
    expect(acha('529.982')).toEqual(['bar']);
    for (const b of ['482913', '#482913', 'código 482913', '4829']) expect(acha(b)[0]).toBe('ze');
    expect(acha('120')).toEqual(['bar']);
    expect(acha('parnaiba')).toEqual(['bar']);
    expect(acha('99999-0007')).toEqual(['ze']);
    expect(acha('+55 86 99999-0007')).toEqual(['ze']);
    expect(buscarClientes([cli(loja('x', 'X', { codigo: 112220 })), ...lista], '112').map((c) => c.loja.id)).toEqual(['ze', 'x']); // CNPJ antes do código
    expect(acha('orbitei.com.br/pizza12')).toEqual(['pizza12']);
    expect(acha('')).toHaveLength(3);
    expect(acha('nada disso')).toEqual([]);
  });
  it('CPF e CNPJ: pega número errado e põe os pontos', () => {
    expect(documentoCerto('529.982.247-25')).toBe(true);
    expect(documentoCerto('529.982.247-26')).toBe(false);
    expect(documentoCerto('11222333000181')).toBe(true);
    expect(documentoCerto('11111111111')).toBe(false);
    // CNPJ novo, com letras (exemplo da Receita)
    expect(documentoCerto('12.ABC.345/01DE-35')).toBe(true);
    expect(documentoCerto('12.ABC.345/01DE-36')).toBe(false);
    expect(documentoBR('12abc34501de35')).toBe('12.ABC.345/01DE-35');
    expect(documentoBR('11222333000181')).toBe('11.222.333/0001-81');
  });
  it('o cadastro vai e volta da nuvem', () => {
    expect(fichaDe('a', { responsavel: ' Ana ', documento: '1', telefone: 2, cidade: '' })).toMatchObject({ responsavel: 'Ana', documento: '1' });
    expect(fichaDe('a', { cidade: '' })).not.toHaveProperty('cidade');
  });
  it('o mesmo erro soma; a lista não cresce para sempre', () => {
    const e = (m: string, q: string): ErroLoja => ({ m, q, o: 'recusa', v: '1', n: 1 });
    let l: ErroLoja[] = [];
    for (let i = 0; i < 30; i++) l = juntarErro(l, e(`x${i % 25}`, `2027-01-01T10:${String(i).padStart(2, '0')}:00Z`));
    expect(l).toHaveLength(20);
    expect(l.find((x) => x.m === 'x4')).toMatchObject({ q: '2027-01-01T10:29:00Z' });
    expect(juntarErro([e('a', '1')], e('a', '2'))).toEqual([{ ...e('a', '2'), n: 2 }]);
    expect(errosDe({ l: [null, { q: 1 }, { q: 'a', m: 'b' }] })).toHaveLength(1);
    expect(errosDe(undefined)).toEqual([]);
    expect(erroEmPortugues(e('', ''))).toBe('A nuvem recusou salvar');
    expect(erroEmPortugues({ ...e('', ''), o: '#/vendas' })).toBe('Erro na tela PDV');
  });
  it('avisa o que precisa de você, e não acusa quem só não liberou o acesso', () => {
    const agora = Date.parse('2027-01-20T12:00:00Z');
    const c = cli(loja('a', 'A', { plano: 'teste', criado: '2027-01-02T12:00:00Z' }), { emTeste: true, documento: '1' });
    const d = { cliente: c, pagamento: situacao(c.ficha, '2027-01-20', C), parada: true, erros: [], irmas: [], agora };
    expect(atencao(d).map((x) => x.id)).toEqual(['decidir']);
    // loja de antes dos planos: nada a decidir com pressa, e nunca pausa
    const antiga = { ...d, parada: false, cliente: { ...c, loja: { ...c.loja, criado: '2026-12-14T12:00:00Z' } } };
    expect(atencao(antiga)).toEqual([{ id: 'livre', tom: 'info', texto: 'Loja liberada, sem cobrança', parte: 'ficha' }]);
    expect(ultimaVendaDe({ dia: '2026-12-25', v: { a: { quando: '2026-12-25T15:00:00Z' }, b: { quando: '2026-12-25T18:00:00Z' } } as never })).toBe('2026-12-25T18:00:00Z');
    expect(ultimaVendaDe(undefined)).toBe('');
    const ok = { ...d, pagamento: { tipo: 'em-dia' as const, proximo: '2027-02-10' }, parada: false };
    expect(atencao(ok)).toEqual([]);
    expect(atencao({ ...ok, uso: { saude: 'parada' as const, dias: 20, produtos: 3 } })[0]).toMatchObject({ tom: 'bad', texto: 'Sem usar o sistema há 20 dias' });
    const velha = { ...c, ficha: { ...c.ficha, automatico: undefined } };
    const atraso = { tipo: 'atrasado' as const, vence: '2026-12-20', dias: 31, meses: 2, acao: 'pausar' as const };
    expect(atencao({ ...ok, cliente: velha, pagamento: atraso })).toEqual([expect.objectContaining({ tom: 'info', texto: 'Sem cobrança ligada' })]);
    expect(atencao({ ...ok, pagamento: atraso })[0].tom).toBe('bad');
    const so = atencao({ ...ok, irmas: ['B'] });
    expect([so.length, precisa(so)]).toEqual([1, false]);
    const er = atencao({ ...ok, erros: [{ q: '2027-01-19T00:00:00Z', m: '', o: 'recusa', v: '', n: 1 }, { q: '2026-12-01T00:00:00Z', m: '', o: 'x', v: '', n: 1 }] });
    expect(er[0]).toMatchObject({ tom: 'bad', texto: '1 erro nos últimos 7 dias' });
  });
});
