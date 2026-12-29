import { beforeEach, describe, expect, it } from 'vitest';
import { podeGravar } from '../src/core/permissoes';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import { definirLoja, dividir, type Estado } from '../src/nuvem/modelo';
import { docDe, filtrarPorPapel, oQueE } from '../src/nuvem/papelNuvem';
import { cfgOrcamento } from '../src/core/orcamentos';
import { vitrineDe } from '../src/core/vitrine';

const CFG = { ...defaultSettings(), orcamentoCfg: { ...cfgOrcamento(undefined), pixChave: 'loja@pix.com', pixNome: 'LOJA' } };
const LOJA = { ...defaultStore(), telefone: '86 1111', vitrine: { ...vitrineDe(null), whatsapp: '86999990000', visual: { estilo: 'restaurante' as const } } };
const est = (loja: object = {}, config: object = {}): Estado => ({ lista: { nome: 'L', categorias: ['A'], produtos: [] }, loja: { ...LOJA, ...loja }, config: { ...CFG, ...config } });
const pix = (n: ReturnType<typeof dividir>) => (n.raiz!.config as unknown as typeof CFG).orcamentoCfg.pixChave;

describe('trava: Pix, WhatsApp e visual', () => {
  beforeEach(() => definirLoja('loja'));
  const mudado = () =>
    est({ telefone: '99', cores: { ...LOJA.cores, primaria: '#FF0000' }, vitrine: { ...LOJA.vitrine, whatsapp: '11888887777', slogan: 'Novo', visual: { estilo: 'vitrine' as const } } }, { orcamentoCfg: { ...CFG.orcamentoCfg, pixChave: 'outro@pix.com', mensagem: 'Oi' } });

  it('gerente: o resto passa, os travados voltam, e tudo que sai as regras aceitam', () => {
    const base = dividir(est());
    const r = filtrarPorPapel('gerente', base, dividir(mudado()));
    expect(r.permitido.loja!.vitrine).toMatchObject({ whatsapp: '86999990000', slogan: 'Novo', visual: { estilo: 'restaurante' } });
    expect([r.permitido.loja!.telefone, r.permitido.loja!.cores.primaria]).toEqual(['86 1111', LOJA.cores.primaria]);
    expect(pix(r.permitido)).toBe('loja@pix.com');
    expect((r.permitido.raiz!.config as unknown as typeof CFG).orcamentoCfg.mensagem).toBe('Oi');
    expect(r.recusadas.map(oQueE)).toEqual(['o WhatsApp de vendas e o visual da loja', 'a chave Pix']);
    expect(r.ops.length).toBeGreaterThan(0);
    for (const op of r.ops) expect(podeGravar('gerente', op, docDe(base, op.caminho))).toBe(true);
  });
  it('as regras recusam o gerente que tenta direto, e aceitam o dono', () => {
    const base = dividir(est());
    const dono = filtrarPorPapel('dono', base, dividir(mudado()));
    expect(pix(dono.permitido)).toBe('outro@pix.com');
    for (const op of dono.ops) {
      expect(podeGravar('dono', op, docDe(base, op.caminho))).toBe(true);
      expect(podeGravar('gerente', op, docDe(base, op.caminho))).toBe(false);
    }
  });
  it('suporte Orbitei muda o visual, nunca o Pix nem o WhatsApp', () => {
    const base = dividir(est());
    const r = filtrarPorPapel('gerente', base, dividir(mudado()), true);
    expect(r.permitido.loja!.vitrine).toMatchObject({ whatsapp: '86999990000', visual: { estilo: 'vitrine' } });
    expect(pix(r.permitido)).toBe('loja@pix.com');
    for (const op of r.ops) expect(podeGravar('gerente', op, docDe(base, op.caminho), true)).toBe(true);
  });
  it('loja sem Pix nem WhatsApp: o gerente mexe em outra coisa sem aviso nenhum', () => {
    const loja = { ...defaultStore() };
    delete loja.vitrine;
    const vazia: Estado = { lista: { nome: 'L', categorias: [], produtos: [] }, loja, config: defaultSettings() };
    const base = dividir(vazia);
    const r = filtrarPorPapel('gerente', base, dividir({ ...vazia, loja: { ...loja, vitrine: { ...vitrineDe(null), slogan: 'Oi' } }, config: { ...vazia.config, orcamentoCfg: { ...cfgOrcamento(undefined), mensagem: 'x' } } }));
    expect(r.recusadas).toEqual([]);
    expect(r.permitido.loja!.vitrine!.slogan).toBe('Oi');
    for (const op of r.ops) expect(podeGravar('gerente', op, docDe(base, op.caminho))).toBe(true);
  });
  it('visual guardado com os campos em outra ordem não vira recusa', () => {
    const a = { ...LOJA, vitrine: { visual: { tema: 'escuro', estilo: 'restaurante' } } };
    const b = { ...LOJA, vitrine: { visual: { estilo: 'restaurante', tema: 'escuro' }, slogan: 'x' } };
    expect(podeGravar('gerente', { caminho: ['lojas', 'loja', 'meta', 'loja'], dados: b as never }, a as never)).toBe(true);
  });
  it('histórico: ninguém reescreve nem apaga', () => {
    const c = ['lojas', 'loja', 'historico', 'h1'];
    expect(podeGravar('gerente', { caminho: c, dados: { a: 1 } })).toBe(true);
    expect(podeGravar('gerente', { caminho: c, dados: { a: 2 } }, { a: 1 })).toBe(false);
    expect(podeGravar('gerente', { caminho: c, apagar: true }, { a: 1 })).toBe(false);
  });
});
