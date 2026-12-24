import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { desenharCardapio, horariosEmLinhas, limparTextoPdf, secoesDoCardapio } from '../src/export/cardapioPdf';
import type { CardapioArquivo } from '../src/core/vitrine';

const f = (n: string) => readFileSync(`public/fontes-pdf/${n}.ttf`).toString('base64');
const demo = () => JSON.parse(readFileSync('public/cardapio/demo/restaurante.json', 'utf8')) as CardapioArquivo;

describe('cardápio em PDF', () => {
  it('tira emoji e mantém acento', () => {
    expect(limparTextoPdf('Pão 🍔 de queijo')).toBe('Pão de queijo');
  });
  it('não repete produto, não mostra item em falta e marca no máximo 3 como mais pedidos', () => {
    const a = demo();
    const alvo = a.categorias.at(-1)!.itens[0];
    for (const c of a.categorias) for (const i of c.itens) if (i.i === alvo.i) i.eg = 1;
    const itens = secoesDoCardapio(a).flatMap((s) => s.itens);
    expect(new Set(itens.map((i) => i.id)).size).toBe(itens.length);
    expect(itens.some((i) => i.id === alvo.i)).toBe(false);
    expect(itens.filter((i) => i.selo === 'Mais pedido').length).toBeLessThanOrEqual(3);
  });
  it('categoria desmarcada fica de fora', () => {
    const a = demo();
    const nome = secoesDoCardapio(a)[0].nome;
    expect(secoesDoCardapio(a, [nome]).some((s) => s.nome === nome)).toBe(false);
  });
  it('junta dias com o mesmo horário', () => {
    const d: [string, string] = ['18:00', '23:00'];
    expect(horariosEmLinhas([d, null, d, d, d, d, d]).join('|')).toMatch(/fechado/);
  });
  it('gera arquivo PDF nos dois formatos', () => {
    const l = { regular: f('poppins-400'), media: f('poppins-600'), forte: f('poppins-700'), titulo: f('kanit-700') };
    for (const formato of ['celular', 'a4'] as const) {
      const r = desenharCardapio(demo(), l, {}, { quadros: [[true]] }, { formato, fundo: 'claro', fotos: false, link: 'https://x.com/' });
      expect(Buffer.from(r.slice(0, 5)).toString()).toBe('%PDF-');
    }
  });
});
