import { describe, expect, it } from 'vitest';
import { gerarIdeias } from '../src/core/postaai';
import { ESTILOS_PRONTOS, ESTILO_PANFLETO, comFotoDeFundo, estilosDe } from '../src/core/estilosArte';
import { preencher, type DadosArte } from '../src/core/arteLoja';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Product, StoreInfo } from '../src/types';

const prod = (id: string, nome: string, extra: Partial<Product> = {}) => ({ id, nome, venda: 2500, unidade: 'un', ...extra }) as Product;
const restaurante = (): StoreInfo => ({ ...defaultStore(), nomeFantasia: 'JottaV', vitrine: { ...(defaultStore().vitrine ?? {}), visual: { estilo: 'restaurante' } } }) as StoreInfo;

describe('Posta Aí v2', () => {
  it('foto de fundo usa a foto que já existe (sem duplicar) e deixa os textos legíveis', () => {
    const e = comFotoDeFundo(ESTILO_PANFLETO);
    const fotos = e.camadas.filter((c) => c.tipo === 'foto');
    expect(fotos).toHaveLength(1);
    expect(fotos[0]).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
    expect(fotos[0].esmaecer).toBeUndefined();
    expect(e.camadas[0].tipo).toBe('foto');
    // texto solto sobre a foto vira branco; texto dentro da caixa branca do QR continua escuro
    expect(e.camadas.find((c) => c.texto === '{frase}')?.cor).toBe('branco');
    expect(e.camadas.find((c) => c.texto === 'Catálogo, WhatsApp e Pix')?.cor).toBe('escuro');
    // aplicar de novo não cria outra foto
    expect(comFotoDeFundo(e).camadas.filter((c) => c.tipo === 'foto')).toHaveLength(1);
  });

  it('frase do cupom some inteira quando a loja não tem cupom', () => {
    const d = { cupom: '', cupomDesconto: '', loja: 'X', frase: 'Feito na hora', entrega: '' } as unknown as DadosArte;
    expect(preencher('{cupom_desconto} na 1ª compra\ncom o cupom:', d)).toBe('');
    expect(preencher('{frase}', d)).toBe('Feito na hora');
    expect(preencher('{cupom_desconto} na 1ª compra', { ...d, cupomDesconto: '10%' })).toBe('10% na 1ª compra');
  });

  it('panfleto não traz texto fixo de tempero', () => {
    expect(JSON.stringify(ESTILO_PANFLETO)).not.toMatch(/tempero|granel|100 g/i);
  });

  it('loja de comida não recebe ideias de tempero e ganha ideias com os produtos', () => {
    const produtos = [prod('a', 'X-Bacon', { foto: 'data:x' }), prod('b', 'X-Salada'), prod('c', 'Batata')];
    const ideias = gerarIdeias({ produtos, loja: restaurante(), config: defaultSettings(), hoje: '2026-12-15' });
    const txt = JSON.stringify(ideias);
    expect(txt).not.toMatch(/tempero/i);
    expect(ideias.some((i) => i.id === 'destaque-a')).toBe(true);
    expect(ideias.some((i) => i.id.startsWith('cardapio-'))).toBe(true);
    expect(ideias.find((i) => i.id.startsWith('data-natal'))?.titulo).toBe('Natal com sabor');
  });

  it('produto que acabou não vira ideia', () => {
    const ideias = gerarIdeias({ produtos: [prod('a', 'X-Bacon', { esgotado: true })], loja: restaurante(), config: defaultSettings(), hoje: '2026-12-15' });
    expect(ideias.some((i) => i.produtoId === 'a')).toBe(false);
  });

  it('estilos novos existem, são válidos e a pílula passa na validação', () => {
    for (const id of ['degrade', 'vitrine', 'preco', 'dividido']) expect(ESTILOS_PRONTOS.some((e) => e.id === id)).toBe(true);
    const ok = estilosDe([ESTILOS_PRONTOS.find((e) => e.id === 'degrade')]);
    expect(ok?.[0].camadas.find((c) => c.tipo === 'selo')?.formaSelo).toBe('pilula');
  });
});
