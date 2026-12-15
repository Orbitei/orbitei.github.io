import { describe, expect, it } from 'vitest';
import { filtrarPublico, modelosPara, montarMensagem, primeiroNome, whatsDoCliente, MODELOS } from '../src/core/campanhas';
import type { Cliente } from '../src/types';

const cli = (nome: string, telefone: string, extra: Partial<Cliente> = {}): Cliente => ({ id: nome, nome, telefone, endereco: '', obs: '', criado: '', ...extra });

describe('campanhas', () => {
  it('monta a mensagem com nome, loja, cupom e link', () => {
    const m = montarMensagem(MODELOS.find((x) => x.id === 'saudade')!.texto, { nome: 'MARIA DA SILVA', loja: 'JottaV Burguer', link: 'https://x/cardapio/?loja=j', cupom: { id: '1', codigo: 'VOLTEI', tipo: 'pct', valor: 10, minimo: 0, ativo: true } });
    expect(m).toContain('Oi, Maria!');
    expect(m).toContain('JottaV Burguer');
    expect(m).toContain('*VOLTEI*');
    expect(m).toContain('https://x/cardapio/?loja=j');
  });
  it('sem nome e sem cupom fica natural', () => {
    const m = montarMensagem('Oi, {nome}! Aqui é da {loja}.{cupom}\n{link}', { nome: '', loja: 'Temperei', link: 'L', cupom: null });
    expect(m).toBe('Oi! Aqui é da Temperei.\nL');
  });
  it('telefone e público', () => {
    expect(whatsDoCliente('(86) 99999-1234')).toBe('5586999991234');
    expect(whatsDoCliente('99999')).toBe('');
    const linhas = [
      { c: cli('A', '86999991234'), compras: 5, diasSemComprar: 2, aniversario: false, premio: false },
      { c: cli('B', '86999991235'), compras: 1, diasSemComprar: 90, aniversario: true, premio: false },
      { c: cli('C', ''), compras: 0, diasSemComprar: null, aniversario: false, premio: false },
      { c: cli('D', '86999991236', { semCampanha: true }), compras: 9, diasSemComprar: 1, aniversario: false, premio: false },
    ];
    expect(filtrarPublico('todos', linhas).map((l) => l.c.nome)).toEqual(['A', 'B']);
    expect(filtrarPublico('fieis', linhas).map((l) => l.c.nome)).toEqual(['A']);
    expect(filtrarPublico('sumidos', linhas).map((l) => l.c.nome)).toEqual(['B']);
    expect(filtrarPublico('aniversario', linhas).map((l) => l.c.nome)).toEqual(['B']);
    expect(primeiroNome('joão pedro')).toBe('João');
  });
  it('modelos por ramo', () => {
    expect(modelosPara(true).some((m) => m.id === 'fim-semana')).toBe(true);
    expect(modelosPara(false).some((m) => m.id === 'fim-semana')).toBe(false);
    expect(modelosPara(false).some((m) => m.id === 'chegou')).toBe(true);
  });
});
