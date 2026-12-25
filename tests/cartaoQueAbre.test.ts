import { describe, expect, it } from 'vitest';
import { botoesPadrao, cartaoDe, montarCardapio, mostrarBotao, vitrineDe } from '../src/core/vitrine';
import { caixaVisivel } from '../src/ui/adesivo';

const foto = 'foto-my3709r9qm67x0';
const publicado = (cartao: unknown) => {
  const loja = { nomeFantasia: 'X', informacoes: '', telefone: '', endereco: '', vitrine: { ...vitrineDe(null), cartao } } as never;
  return montarCardapio({ produtos: [], categorias: [] } as never, loja, null).arquivo.loja.cv;
};
describe('cartão que abre', () => {
  it('só publica ligado e com foto guardada', () => {
    expect(publicado(undefined)).toBeUndefined();
    expect(publicado({ abre: false, foto, razao: 0.8 })).toBeUndefined();
    expect(publicado({ abre: true, foto: 'javascript:x', razao: 1 })).toBeUndefined();
    expect(publicado({ abre: true, foto, razao: 0.8 })).toEqual({ f: foto, r: 0.8 });
  });
  it('publica a cor do fundo só quando é uma cor de verdade', () => {
    expect(publicado({ abre: true, foto, razao: 1, fundo: '#f3f0e9' })).toEqual({ f: foto, r: 1, b: '#F3F0E9' });
    expect(publicado({ abre: true, foto, razao: 1, fundo: 'url(x)' })).toEqual({ f: foto, r: 1 });
  });
  it('logos pretas só quando a loja escolhe', () => {
    expect(publicado({ abre: true, foto, razao: 1, icones: 'preto' })).toEqual({ f: foto, r: 1, i: 1 });
    expect(publicado({ abre: true, foto, razao: 1, icones: 'rosa' })).toEqual({ f: foto, r: 1 });
  });
  it('sobrevive ao backup e corrige proporção absurda', () => {
    expect(vitrineDe({ vitrine: { cartao: { abre: true, foto, razao: 99 } } } as never).cartao).toEqual({ abre: true, foto, razao: 1.4 });
    expect(cartaoDe({ abre: true, foto, razao: 'x' })!.razao).toBe(1);
  });
  it('sabe quando a foto já vem sem fundo', () => {
    const px = (cheio: (x: number, y: number) => boolean) => {
      const d = new Uint8ClampedArray(100 * 4);
      for (let i = 0; i < 100; i++) d[i * 4 + 3] = cheio(i % 10, Math.floor(i / 10)) ? 255 : 0;
      return caixaVisivel(d, 10, 10);
    };
    expect(px((x, y) => x > 1 && x < 8 && y > 2 && y < 7)).toEqual({ x: 2, y: 3, w: 6, h: 4, recortada: true });
    expect(px(() => true)!.recortada).toBe(false);
    expect(px(() => false)).toBeNull();
  });
  it('contato desmarcado sai do cartão e volta quando marca de novo', () => {
    const pub = (botoes: unknown) => montarCardapio({ produtos: [], categorias: [] } as never, { nomeFantasia: 'X', informacoes: '', telefone: '', endereco: 'Rua A', vitrine: { ...vitrineDe(null), whatsapp: '86999990000', botoes } } as never, null).arquivo.loja;
    expect(pub(undefined).oc).toBeUndefined();
    const sem = mostrarBotao(botoesPadrao(), 'maps', false);
    expect(pub(sem).oc).toEqual(['maps']);
    const semZap = mostrarBotao(sem, 'whatsapp', false);
    expect(pub(semZap).oc).toEqual(['whatsapp', 'maps']);
    expect(pub(semZap).botoes.some((b) => b.t === 'whatsapp')).toBe(false);
    expect(pub(mostrarBotao(sem, 'maps', true)).oc).toBeUndefined();
  });
});
