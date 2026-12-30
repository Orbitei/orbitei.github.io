import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MENU, TELAS, ehFamilia, familiaDe, menuDa, telaProibida } from '../src/core/menu';
import { FUNCOES, funcoesLigadas } from '../src/core/segmentos';
import { criarBackup, lerBackup } from '../src/core/backup';
import { defaultSettings, defaultStore } from '../src/core/defaults';

const rotas = (m: ReturnType<typeof menuDa>) => m.flatMap((x) => (ehFamilia(x) ? x.itens.map((n) => n.to) : [x.to]));
// as telas do menu antigo: nenhuma pode sumir na arrumação
const ANTES = ['/', '/vendas', '/pedidos', '/orcamento', '/clientes', '/campanhas', '/contas', '/produtos', '/adicionais', '/ficha', '/lotes', '/compras', '/etiquetas', '/balanca', '/categorias', '/loja', '/equipe', '/pagina', '/kits', '/posta-ai', '/precificacao', '/automacao', '/relatorios', '/pdf', '/importar', '/excel'];

describe('menu em famílias', () => {
  it('todas as telas de antes continuam no menu, sem repetir, e todas abrem', () => {
    const r = TELAS.map((t) => t.to);
    expect(new Set(r).size).toBe(r.length);
    expect(ANTES.filter((x) => !r.includes(x))).toEqual([]);
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const t of r.filter((x) => x !== '/')) expect(app, t).toContain(`path="${t.slice(1)}`);
    for (const f of FUNCOES) expect(r).toContain(f.rota.split('?')[0]);
    expect(MENU.length).toBeLessThanOrEqual(9);
  });
  it('quem não mexeu em nada vê as mesmas funções de antes (hamburgueria, empório e sem ramo)', () => {
    const antigas = { hamburgueria: ['/ficha', '/adicionais', '/lotes', '/kits', '/precificacao', '/compras', '/automacao'], emporio: ['/balanca', '/lotes', '/etiquetas', '/kits', '/orcamento', '/precificacao', '/compras', '/automacao'] };
    const semFuncao = ['/', '/vendas', '/pedidos', '/clientes', '/contas', '/campanhas', '/posta-ai', '/produtos', '/categorias', '/loja', '/equipe', '/pagina', '/relatorios', '/pdf', '/importar', '/excel'];
    for (const [seg, fs] of Object.entries(antigas)) expect(rotas(menuDa('dono', funcoesLigadas(seg, undefined, false), seg, false)).filter((x) => x !== '/funcoes' && x !== '/planos').sort()).toEqual([...semFuncao, ...fs].sort());
    expect(rotas(menuDa('dono', funcoesLigadas(undefined, undefined, false), undefined, false)).filter((x) => x !== '/funcoes' && x !== '/planos').sort()).toEqual([...ANTES].sort());
  });
  it('a loja desliga e liga; a equipe Orbitei vale por cima', () => {
    const l = funcoesLigadas('hamburgueria', { lotes: true }, true, { contas: false, lotes: false, balanca: true });
    expect([l.has('contas'), l.has('lotes'), l.has('balanca')]).toEqual([false, true, true]);
    expect(rotas(menuDa('dono', l, 'hamburgueria', true))).not.toContain('/contas');
  });
  it('família com uma tela só vira a tela', () => {
    const l = funcoesLigadas('hamburgueria', undefined, false, { contas: false });
    const m = menuDa('dono', l, 'hamburgueria', true);
    expect(m.some((x) => !ehFamilia(x) && x.to === '/relatorios')).toBe(true);
    expect(m.find((x) => ehFamilia(x) && x.id === 'cardapio')).toMatchObject({ titulo: 'Cardápio' });
    expect(familiaDe(m, '/produtos/novo')).toBe('cardapio');
    expect(familiaDe(m, '/')).toBe('');
  });
  it('caixa não vê custo, ajustes nem página; e não abre pelo endereço', () => {
    const r = rotas(menuDa('caixa', funcoesLigadas(undefined, undefined, false), undefined, false));
    for (const x of ['/ficha', '/precificacao', '/funcoes', '/equipe', '/pagina', '/excel', '/relatorios', '/lotes']) {
      expect(r).not.toContain(x);
      expect(telaProibida('caixa', x)).toBe(true);
    }
    expect(r).toEqual(expect.arrayContaining(['/pedidos', '/vendas', '/produtos', '/clientes', '/contas']));
  });
  it('a escolha vai na cópia de segurança', () => {
    const r = lerBackup(criarBackup({ nome: 'L', categorias: [], produtos: [] }, defaultStore(), { ...defaultSettings(), pecas: { contas: false } }));
    expect(r.ok && r.config.pecas).toEqual({ contas: false });
  });
});
