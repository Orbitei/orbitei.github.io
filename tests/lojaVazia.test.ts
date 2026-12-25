import { describe, expect, it } from 'vitest';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import { lojaEmBranco } from '../src/core/lojaVazia';
import { dividir, planejarEscritas } from '../src/nuvem/modelo';

const config = defaultSettings();
const estado = (loja = defaultStore()) => ({ lista: { nome: 'L', produtos: [], categorias: [] }, loja, config });
const cheia = { ...defaultStore(), nomeFantasia: 'Loja Teste', telefone: '86999990000' };
const mexeNaLoja = (ops: { caminho: string[] }[]) => ops.some((o) => o.caminho[2] === 'meta' && o.caminho[3] === 'loja');

describe('cadastro em branco', () => {
  it('reconhece o cadastro que ninguém preencheu', () => {
    expect(lojaEmBranco(defaultStore())).toBe(true);
    expect(lojaEmBranco(cheia)).toBe(false);
    expect(lojaEmBranco({ ...defaultStore(), logo: 'data:image/png;base64,x' })).toBe(false);
  });
  it('nunca vai por cima do cadastro certo na nuvem', () => {
    const antes = dividir(estado(cheia));
    expect(mexeNaLoja(planejarEscritas(antes, dividir(estado())))).toBe(false);
    // também quando o documento da loja não chegou
    expect(mexeNaLoja(planejarEscritas({ ...antes, loja: null }, dividir(estado())))).toBe(false);
  });
  it('voltar o cadastro sobe só a loja', () => {
    const ops = planejarEscritas(dividir(estado()), dividir(estado(cheia)));
    expect(ops).toHaveLength(1);
    expect(mexeNaLoja(ops)).toBe(true);
  });
});
