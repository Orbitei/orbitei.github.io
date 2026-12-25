import { describe, expect, it } from 'vitest';
import { divulgaDe, mensagemPronta } from '../src/core/divulga';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';

const L = 'https://x.test/cardapio/?loja=a';
describe('divulgar com arte', () => {
  it('monta a mensagem e nunca esquece o link', () => {
    expect(mensagemPronta('Oi, {loja}: {link}', 'Zé', L, true)).toBe(`Oi, Zé: ${L}`);
    expect(mensagemPronta('Vai um aí?', 'Zé', L, true)).toBe(`Vai um aí?\n${L}`);
    expect(mensagemPronta('  ', 'Zé', L, true)).toContain('cardápio da Zé');
    expect(mensagemPronta(undefined, 'Zé', L, false)).toContain('catálogo da Zé');
  });
  it('só aceita nome de foto da nuvem e sobrevive ao backup', () => {
    expect(divulgaDe({ foto: 'javascript:x' })).toBeUndefined();
    const d = { foto: 'foto-my3709r9qm67x0', texto: 'Oi' };
    expect(vitrineDe({ vitrine: { divulga: d } } as never).divulga).toEqual(d);
  });
  it('não vai para o catálogo público', () => {
    const loja = { nomeFantasia: 'X', informacoes: '', telefone: '', endereco: '', vitrine: { ...vitrineDe(null), divulga: { texto: 'segredo-zq' } } } as never;
    expect(JSON.stringify(montarCardapio({ produtos: [], categorias: [] } as never, loja, null).arquivo)).not.toContain('segredo-zq');
  });
});
