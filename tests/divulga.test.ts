import { describe, expect, it } from 'vitest';
import { divulgaDe, linkDivulgar, MENSAGEM_CARTAO, MENSAGEM_PADRAO, MENSAGEM_PADRAO_LOJA, mensagemPronta } from '../src/core/divulga';
import { paginaLoja } from '../scripts/paginas-lojas.mjs';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';

const L = 'https://x.test/cardapio/?loja=a';
describe('divulgar com arte', () => {
  it('monta a mensagem e nunca esquece o link', () => {
    expect(mensagemPronta('Oi, {loja}: {link}', 'Zé', L, MENSAGEM_PADRAO)).toBe(`Oi, Zé: ${L}`);
    expect(mensagemPronta('Vai um aí?', 'Zé', L, MENSAGEM_PADRAO)).toBe(`Vai um aí?\n${L}`);
    expect(mensagemPronta('  ', 'Zé', L, MENSAGEM_PADRAO)).toContain('cardápio da Zé');
    expect(mensagemPronta(undefined, 'Zé', L, MENSAGEM_PADRAO_LOJA)).toContain('catálogo da Zé');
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
  it('link curto só para a loja que tem página fixa', () => {
    const b = 'https://orbitei.github.io/?r=1#/pagina';
    expect(linkDivulgar(b, 'jottav-burguer', L, true, 'whatsapp')).toBe('https://orbitei.github.io/jottav-burguer/loja/?o=whatsapp');
    expect(linkDivulgar(b, 'jottav-burguer', L, false)).toBe('https://orbitei.github.io/jottav-burguer/');
    expect(linkDivulgar(b, 'outra', L, true)).toBe(`${L}#/loja`);
    expect(mensagemPronta('', 'Zé', L, MENSAGEM_CARTAO)).toContain('cartão da Zé');
  });
  it('a página fixa traz a arte com endereço completo e não deixa passar HTML', () => {
    const h = paginaLoja('https://s.test/', 'zé'.replace('é', 'e'), { titulo: 'A "B" <x>', cartao: 'Frase do cartão', catalogo: 'Frase do catálogo', arte: 'a.jpg' }, true);
    expect(h).toContain('property="og:image" content="https://s.test/a.jpg"');
    expect(h).toContain('Frase do cartão');
    expect(h).not.toContain('<x>');
    expect(h).toContain("'../../cardapio/?loja=ze'");
  });
});
