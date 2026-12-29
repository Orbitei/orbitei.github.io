import { describe, expect, it } from 'vitest';
import type { Settings, StoreInfo, Vitrine } from '../src/types';
import { ACAO_VISUAL, comVisual, juntarMudancas, lerVisual, mudancasDaLoja, registrosDasMudancas, retratoVisual, type Pendentes } from '../src/core/historicoLoja';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import { TEMAS, visualDoTema } from '../src/core/temas';
import { HORARIOS_PADRAO, VITRINE_PADRAO } from '../src/core/vitrine';
import { dividir } from '../src/nuvem/modelo';

const loja = (v: Partial<Vitrine> = {}, l: Partial<StoreInfo> = {}): StoreInfo => ({ ...defaultStore(), nomeFantasia: 'Loja', ...l, vitrine: { ...VITRINE_PADRAO, ...v } });
const pix = (pixChave: string, pixNome = 'Ana') => ({ orcamentoCfg: { pixTipo: 'celular', pixChave, pixNome } }) as unknown as Partial<Settings>;
const est = (l: StoreInfo, c: Partial<Settings> = {}) => dividir({ lista: { nome: 'L', categorias: [], produtos: [] }, loja: l, config: { ...defaultSettings(), ...c } as Settings });
const regs = (a: ReturnType<typeof est>, b: ReturnType<typeof est>) => registrosDasMudancas(juntarMudancas(new Map(), mudancasDaLoja(a, b)), 'Ana').map((r) => [r.acao, r.detalhe.replace(/\u00a0/g, ' ')]);

describe('histórico da loja', () => {
  it('chave Pix trocada fica registrada, sem mostrar a chave inteira', () => {
    const r = regs(est(loja(), pix('86999991234')), est(loja(), pix('12345678909')));
    expect(r).toEqual([['Chave Pix mudou', 'final 1234 → final 8909']]);
    expect(JSON.stringify(registrosDasMudancas(juntarMudancas(new Map(), mudancasDaLoja(est(loja(), pix('86999991234')), est(loja(), pix('12345678909')))), 'A'))).not.toContain('12345678909');
    expect(regs(est(loja(), pix('86999991234')), est(loja(), pix('86999991234', 'Beto')))).toEqual([['Chave Pix mudou', 'Nome de quem recebe: Ana → Beto']]);
  });
  it('telefone, horário e entrega: antes e depois', () => {
    const h = HORARIOS_PADRAO.map((x) => ({ ...x }));
    const h2 = h.map((x, i) => (i === 1 ? { aberto: true, abre: '18:00', fecha: '23:00' } : x));
    const e = { ativa: true, taxa: 'fixa' as const, valor: 500, retirada: true };
    const r = regs(est(loja({ horarios: h, entrega: e, whatsapp: '86 1' })), est(loja({ horarios: h2, entrega: { ...e, valor: 700 }, whatsapp: '86 2' })));
    expect(r.map((x) => x[0]).sort()).toEqual(['Entrega mudou', 'Horário mudou', 'WhatsApp dos pedidos mudou']);
    expect(r.find((x) => x[0] === 'Entrega mudou')![1]).toContain('taxa R$ 5,00');
    expect(r.find((x) => x[0] === 'Horário mudou')![1]).toContain('18:00 às 23:00');
  });
  it('escrever letra por letra vira uma linha; desfazer no meio não vira nenhuma', () => {
    const p: Pendentes = new Map();
    const t = ['8', '86', '869', '8699'];
    for (let i = 1; i < t.length; i++) juntarMudancas(p, mudancasDaLoja(est(loja({}, { telefone: t[i - 1] })), est(loja({}, { telefone: t[i] }))));
    expect(registrosDasMudancas(p, 'Ana').map((r) => r.detalhe)).toEqual(['8 → 8699']);
    juntarMudancas(p, mudancasDaLoja(est(loja({}, { telefone: '8699' })), est(loja({}, { telefone: '8' }))));
    expect(p.size).toBe(0);
  });
  it('venda, promoção ou nada mudando não gera registro da loja; primeira subida também não', () => {
    expect(regs(est(loja()), est(loja()))).toEqual([]);
    expect(mudancasDaLoja({ ...est(loja()), raiz: null }, est(loja({}, { telefone: '1' })))).toEqual([]);
  });
  it('voltar o visual devolve igual e não mexe em mais nada', () => {
    const antes = loja({ visual: { estilo: 'restaurante', ...visualDoTema(TEMAS[0]) }, artes: 'mescla' });
    const depois = loja({ visual: { estilo: 'restaurante', ...visualDoTema(TEMAS[1]) }, whatsapp: '86999990000', slogan: 'Novo' });
    const [r] = registrosDasMudancas(juntarMudancas(new Map(), mudancasDaLoja(est(antes), est(depois)).filter((m) => m.acao === ACAO_VISUAL)), 'Ana');
    expect(r.detalhe).toBe(`${TEMAS[0].nome} → ${TEMAS[1].nome}`);
    const volta = { ...depois, ...comVisual(depois, lerVisual(r)!) };
    expect(retratoVisual(volta)).toEqual(retratoVisual(antes));
    expect(volta.vitrine!.whatsapp).toBe('86999990000');
    expect(volta.vitrine!.slogan).toBe('Novo');
  });
  it('registro estragado não muda nada', () => {
    expect(lerVisual({ id: 'x', quando: '', por: '', acao: ACAO_VISUAL, detalhe: '', antes: '{' })).toBeNull();
    expect(lerVisual({ id: 'x', quando: '', por: '', acao: ACAO_VISUAL, detalhe: '' })).toBeNull();
  });
});
