import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIAS_AVISO, DIAS_TESTE, EMAIL_ORBITEI, PLANOS_NA_TELA } from '../src/core/plano';
import { TELAS } from '../src/core/menu';

interface Item { q: string; k?: string; r: string; l?: string; t?: string; p?: number }
interface Base { itens: Item[]; chips: string[]; assunto: string }
const ler = (f: string) => readFileSync(new URL(`../public/orbi/${f}`, import.meta.url), 'utf8');
const base = (f: string): Base => { const w: { ORBI_BASE?: Base } = {}; new Function('window', ler(f))(w); return w.ORBI_BASE!; };
const m = { exports: {} as { achar: (t: string, i: Item[]) => { certo: Item | null; perto: Item[] }; regra: (t: string, m: string) => { r: string; p?: number } | null } };
new Function('module', ler('orbi.js'))(m);
const { achar, regra } = m.exports;
const V = base('vendas.js'), S = base('suporte.js');

describe('Orbi: vendas e suporte são canais separados', () => {
  it('acha a resposta certa com as palavras da pessoa', () => {
    const v = (t: string) => achar(t, V.itens).certo?.q;
    expect(v('qual o valor da mensalidade')).toBe('Quanto custa?');
    expect(v('tem comissão?')).toBe('Tem taxa por pedido?');
    expect(v('vocês emitem nota fiscal?')).toBe('Emite nota fiscal?');
    expect(v('da pra testar de graça sem cartao')).toBe('Como funciona o teste grátis?');
    expect(v('funciona no celular?')).toBe('Preciso de computador?');
    const s = (t: string) => achar(t, S.itens).certo?.q;
    expect(s('acabou o refrigerante')).toBe('Um produto acabou. Como aviso no cardápio?');
    expect(s('mudar taxa de entrega do bairro')).toBe('Como mudo a taxa de entrega e os horários?');
    expect(s('esqueci minha senha')).toBe('Esqueci a senha');
    expect(s('impressora não imprime')).toBe('Como imprimo os pedidos sozinho?');
    for (const b of [V, S]) for (const c of b.chips) expect(achar(c, b.itens).certo?.q).toBe(c);
  });
  it('não sabe, não inventa', () => {
    expect(achar('qual a capital da França', V.itens)).toEqual({ certo: null, perto: [] });
    expect(achar('oi bom dia', V.itens).certo).toBeNull();
  });
  it('regras: segurança, valores, pessoa e pedido de comida', () => {
    expect(regra('minha senha é 1234', 'painel')?.r).toContain('não escreva senha');
    expect(regra('4111 1111 1111 1111', 'site')?.r).toContain('não escreva senha');
    expect(regra('faz um desconto?', 'site')).toMatchObject({ p: 1 });
    expect(regra('desconto no anual', 'site')).toBeNull();
    expect(regra('quero falar com uma pessoa', 'site')).toMatchObject({ p: 1 });
    expect(regra('cadê meu pedido', 'site')?.r).toContain('loja');
    expect(regra('esqueci a senha', 'painel')).toBeNull();
  });
  it('preços, prazos e e-mail iguais aos do sistema', () => {
    const t = V.itens.map((x) => x.r).join(' ');
    for (const p of [PLANOS_NA_TELA.entrada, PLANOS_NA_TELA.plus, PLANOS_NA_TELA.completo]) expect(t).toContain(`R$ ${(p / 100).toFixed(2).replace('.', ',')}`);
    expect(t).toContain(`${DIAS_TESTE} dias com tudo liberado`);
    expect(t).toContain(`mais ${DIAS_AVISO} dias`);
    expect(t).toContain(`paga ${PLANOS_NA_TELA.anual} meses`);
    expect(ler('orbi.js')).toContain(EMAIL_ORBITEI);
  });
  it('cada botão do suporte abre uma tela que existe; vendas não cita concorrente', () => {
    const rotas = [...TELAS.map((n) => n.to), '/cozinha'];
    for (const x of S.itens) if (x.l) expect(rotas).toContain(x.l.replace('#', '').split('?')[0]);
    expect(JSON.stringify(V)).not.toMatch(/ifood|brendi|goomer|anota ?ai|saipos/i);
    expect(V.assunto).toMatch(/^Venda/);
    expect(S.assunto).toMatch(/^Suporte/);
  });
});

describe('do site para a conta nova', () => {
  it('os botões de teste abrem direto em Criar conta, com o prazo certo', () => {
    const site = readFileSync(new URL('../public/inicio/index.html', import.meta.url), 'utf8');
    expect(site.match(/href="\.\.\/\?conta=nova" data-ev="testar"/g)?.length).toBe(7);
    expect(site).not.toMatch(/href="\.\.\/" data-ev="testar"/);
    expect(site).toContain(`Testar ${DIAS_TESTE} dias grátis`);
    const entrar = readFileSync(new URL('../src/nuvem/Entrar.tsx', import.meta.url), 'utf8');
    expect(entrar).toContain(`${DIAS_TESTE} dias grátis`);
    expect(entrar).toContain("get('conta') === 'nova'");
  });
});
