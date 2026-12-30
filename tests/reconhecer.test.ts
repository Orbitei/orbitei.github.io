import { describe, expect, it } from 'vitest';
import { reconhecer } from '../src/core/reconhecer';
import { acerto, lerInvestimentos, type Investimento, type LinhaLida } from '../src/core/investimento';

const li = (nome: string): LinhaLida => ({ nome, valor: 1000, destino: 'vender' });
const compra = (linhas: Investimento['linhas']): Investimento => ({ id: 'c', dia: '2026-12-29', lancado: '2026-12-29T20:00:00.000Z', onde: '', total: 1000, loja: 0, pessoal: 0, pago: 'pix', linhas });

describe('entender o nome do cupom', () => {
  it('conserta as palavras que a foto leu torto', () => {
    const n = ['Refrigguaranh antarctica 1l', 'Queijo mussárela carinho kg', 'Carns moioa boverac kg', '0leo s0ja sinha 900ml', 'Mg aiface amerícana hidrofolhas'].map((x) => reconhecer([li(x)], [], [])[0].nome);
    expect(n).toEqual(['Refrigguaranh antarctica 1l', 'Queijo mussarela carinho kg', 'Carne moida boverac kg', 'Oleo soja sinha 900ml', 'Mg alface americana hidrofolhas']);
  });
  it('não mexe no que não conhece nem em medida', () => {
    expect(reconhecer([li('Xyzwk trembolho 350ml')], [], [])[0].nome).toBe('Xyzwk trembolho 350ml');
    expect(reconhecer([li('789ogoogi5s838s bacon fatiado sadia')], [], [])[0].nome).toBe('Bacon fatiado sadia');
  });
  it('aprende: o que foi corrigido uma vez volta certo, com o destino', () => {
    const antes = compra([{ nome: 'Guaraná 1L', valor: 959, destino: 'loja', lido: 'Refrigguarana antarctica 1ltc2' }]);
    expect(reconhecer([li('Refrigeuarana antarctica iltc2')], [antes], [])[0]).toMatchObject({ nome: 'Guaraná 1L', destino: 'loja', lido: 'Refrigeuarana antarctica iltc2' });
  });
  it('produtos diferentes do mesmo tipo não se misturam', () => {
    const antes = compra([{ nome: 'Queijo cheddar fatiado', valor: 1, destino: 'vender', lido: 'Queijo cheddar fatiado kg' }]);
    expect(reconhecer([li('Queijo coalho barra kg')], [antes], [])[0].nome).toBe('Queijo coalho barra kg');
  });
  it('o que foi lido sobrevive ao backup', () => {
    expect(lerInvestimentos([compra([{ nome: 'A', valor: 5, destino: 'vender', lido: 'aa' }])])[0].linhas![0].lido).toBe('aa');
  });
  it('diz quanto falta e, com uma dúvida só, qual é o valor', () => {
    expect(acerto([{ valor: 959 }, { valor: 738, duvida: true }], 1758)).toEqual({ falta: 61, linha: 1, valor: 799 });
    expect(acerto([{ valor: 959, duvida: true }, { valor: 738, duvida: true }], 1758)).toMatchObject({ falta: 61, linha: -1 });
    expect(acerto([{ valor: 959 }], 959).falta).toBe(0);
  });
});
