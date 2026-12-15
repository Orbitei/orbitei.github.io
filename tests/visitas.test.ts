import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const m: { exports: any } = { exports: {} };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports;
const regras = readFileSync('firestore.rules', 'utf8').replace(/\s+/g, ' ');

describe('contador de visitas do catálogo', () => {
  it('descobre de onde a pessoa veio', () => {
    expect(L.origemDaVisita('?loja=x&de=qr', '')).toBe('qr');
    expect(L.origemDaVisita('?loja=x&de=hack', '')).toBe('dir');
    expect(L.origemDaVisita('?loja=x', 'https://l.instagram.com/?u=1')).toBe('bio');
    expect(L.origemDaVisita('?loja=x', 'https://web.whatsapp.com/')).toBe('zap');
    expect(L.origemDaVisita('?loja=x', 'https://www.google.com/')).toBe('busca');
    expect(L.origemDaVisita('?loja=x', 'https://victor30011991.github.io/orbitei/explorar/')).toBe('exp');
    expect(L.origemDaVisita('?loja=x', 'https://exemplo.com/')).toBe('out');
    expect(L.origemDaVisita('?loja=x', '')).toBe('dir');
  });
  it('dia no horário de Brasília', () => {
    expect(L.diaBrasilia(Date.parse('2026-12-15T02:30:00Z'))).toBe('2026-12-14');
    expect(L.diaBrasilia(Date.parse('2026-12-15T03:30:00Z'))).toBe('2026-12-15');
  });
  it('soma 1 no total e 1 na origem, sem dados da pessoa', () => {
    const e = L.escritaVisita('orbitei', 'temperei', '2026-12-15', 'bio');
    const t = e.writes[0].transform;
    expect(t.document).toBe('projects/orbitei/databases/(default)/documents/lojas/temperei/visitas/2026-12-15');
    expect(t.fieldTransforms).toEqual([
      { fieldPath: 'v', increment: { integerValue: '1' } },
      { fieldPath: 'bio', increment: { integerValue: '1' } },
    ]);
    for (const o of L.ORIGENS) expect(regras).toContain(`'${o}'`);
  });
  it('a regra só deixa somar 1 por vez', () => {
    expect(regras).toContain('match /visitas/{dia}');
    expect(regras).toContain('request.resource.data.v == resource.data.v + 1');
    expect(regras).toContain('affectedKeys().size() == 2');
  });
});
