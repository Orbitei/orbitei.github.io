import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENTRADA_PADRAO, entradaDe } from '../src/core/entrada';
import { vitrineDe } from '../src/core/vitrine';
import { criarBackup, lerBackup } from '../src/core/backup';
import { defaultSettings, defaultStore } from '../src/core/defaults';

const foto = (n: number) => 'data:image/jpeg;base64,' + 'A'.repeat(n);

describe('dados guardados da antiga página de entrada', () => {
  it('texto de exemplo antigo (de loja de temperos) vira o neutro; texto próprio fica', () => {
    const antigo = { frase: 'Do nosso pote para a sua panela.', texto: 'Temperos selecionados e produtos naturais, pesados na hora. Peça pelo celular e retire ou receba em casa.', capitulos: [
      { nome: 'Páprica', sub: 'cor de brasa, cheiro de churrasco', texto: 'x' }, { nome: 'Cúrcuma', sub: 'o sol do arroz amarelinho' }, { nome: 'Ervas', sub: 'o perfume do fim da receita' }] };
    const e = entradaDe(antigo)!;
    expect(e.frase).toBe(ENTRADA_PADRAO.frase);
    expect(e.texto).toBe(ENTRADA_PADRAO.texto);
    expect(e.capitulos).toEqual([]);
    const proprio = entradaDe({ ...antigo, frase: 'O melhor smash da cidade', capitulos: [...antigo.capitulos, { nome: 'Nosso pão' }] })!;
    expect(proprio.frase).toBe('O melhor smash da cidade');
    expect(proprio.capitulos).toHaveLength(4);
  });
  it('limpa o que vem errado', () => {
    const e = entradaDe({ frase: 9, escuro: 'azul', capitulos: [{ nome: '', tom: '#123' }, 'x', { nome: 'Canela', combina: ['a', 2, ' b '] }], fotos: ['f1', 3] })!;
    expect(e.frase).toBe(ENTRADA_PADRAO.frase);
    expect(e.escuro).toBe('#2B1D17');
    expect(e.capitulos).toHaveLength(2);
    expect(e.capitulos[0].nome).toBe('Capítulo');
    expect(e.capitulos[1].combina).toEqual(['a', 'b']);
    expect(e.fotos).toEqual(['f1']);
  });
  it('configuração e fotos voltam do backup', () => {
    const loja = { ...defaultStore(), vitrine: { ...vitrineDe(defaultStore()), entrada: { ...ENTRADA_PADRAO, frase: 'Oi', fotos: ['a'] } } };
    const cfg = { ...defaultSettings(), imagens: [{ id: 'a', nome: 'fachada', dados: foto(10) }] };
    const r = lerBackup(criarBackup({ nome: 'L', categorias: [], produtos: [] }, loja, cfg));
    if (!r.ok) throw new Error('backup');
    expect(r.loja.vitrine?.entrada?.frase).toBe('Oi');
    expect(r.config.imagens).toEqual(cfg.imagens);
  });
  it('link antigo leva ao cartão da loja', () => {
    const js = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('public/loja/index.html', 'utf8'))![1];
    const ir = (search: string) => { let para = ''; new Function('location', js)({ search, replace: (u: string) => { para = u; } }); return para; };
    expect(ir('?loja=jottav-burguer&o=instagram')).toBe('../cardapio/?loja=jottav-burguer&o=instagram#/loja');
    expect(ir('')).toBe('../');
  });
});
