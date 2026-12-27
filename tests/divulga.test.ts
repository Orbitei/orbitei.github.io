import { describe, expect, it } from 'vitest';
import { MENSAGEM_CARTAO, MENSAGEM_PADRAO, MENSAGEM_PADRAO_LOJA, divulgaDe, linkDivulgar, mensagemPronta, trocarLinkAntigo } from '../src/core/divulga';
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
  it('link curto só para a loja que tem página fixa, sem ?o= no fim', () => {
    const b = 'https://orbitei.github.io/?x=1#/pagina';
    expect(linkDivulgar(b, 'jottav-burguer', 'completo', true, 'whatsapp')).toBe('https://orbitei.github.io/jottav');
    expect(linkDivulgar(b, 'jottav-burguer', 'completo', false)).toBe('https://orbitei.github.io/jottav/cardapio');
    expect(linkDivulgar(b, 'outra', 'completo', true)).toBe('completo#/loja');
    expect(mensagemPronta('', 'Zé', 'completo', MENSAGEM_CARTAO)).toContain('cartão da Zé');
  });
  it('mensagem com o link antigo escrito à mão passa a usar o curto, uma vez só', () => {
    const b = 'https://orbitei.github.io/#/pagina';
    const t = trocarLinkAntigo('Oi! Abra:\nhttps://orbitei.github.io/jottav-burguer/loja/?o=whatsapp', b, 'jottav-burguer');
    expect(mensagemPronta(t, 'JottaV', 'https://orbitei.github.io/jottav', '')).toBe('Oi! Abra:\nhttps://orbitei.github.io/jottav');
    expect(trocarLinkAntigo('https://orbitei.github.io/jottavinho', b, 'jottav-burguer')).toBe('https://orbitei.github.io/jottavinho');
  });
  it('a página fixa traz a arte com endereço completo e não deixa passar HTML', () => {
    const h = paginaLoja('https://s.test/', 'zé'.replace('é', 'e'), { titulo: 'A "B" <x>', cartao: 'Frase do cartão', catalogo: 'Frase do catálogo', arte: 'a.jpg' }, true);
    expect(h).toContain('property="og:image" content="https://s.test/a.jpg"');
    expect(h).toContain('Frase do cartão');
    expect(h).not.toContain('<x>');
    expect(h).toContain("'../../cardapio/?loja=ze'");
  });
});
