import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { desenharModelo, LETRAS, type ModeloId } from '../src/export/modelos/desenho';
import { blocosDoCardapio, valor } from '../src/export/modelos/conteudo';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { qrMatriz } from '../src/core/qr';
import type { CardapioArquivo } from '../src/core/vitrine';

const ler = (n: string) => JSON.parse(readFileSync(`public/cardapio/demo/${n}.json`, 'utf8')) as CardapioArquivo;
const letras = (m: ModeloId) => Object.fromEntries(Object.entries(LETRAS[m]).map(([k, f]) => [k, readFileSync(`public/fontes-pdf/${f}.ttf`).toString('base64')])) as never;
const link = 'https://orbitei.github.io/cardapio/?loja=demo';
const qr = qrMatriz(link);
/** Lê o texto de dentro do PDF pronto: prova independente do que o motor diz que escreveu. */
async function textoDoPdf(b: ArrayBuffer): Promise<string> {
  const d = await getDocument({ data: new Uint8Array(b), verbosity: 0 }).promise;
  let t = '';
  for (let p = 1; p <= d.numPages; p++) for (const x of (await (await d.getPage(p)).getTextContent()).items) t += 'str' in x ? x.str : '';
  await d.destroy();
  return t;
}
const semEspaco = (s: string) => s.replace(/\s+/g, '').toLocaleUpperCase('pt-BR');
const MODELOS: ModeloId[] = ['lousa', 'kraft', 'pincelada', 'faroeste'];

function grande(): CardapioArquivo {
  const a = ler('restaurante');
  const molde = a.categorias.flatMap((c) => c.itens)[0];
  a.categorias = Array.from({ length: 12 }, (_, c) => ({
    nome: `Seção número ${c + 1}`,
    itens: Array.from({ length: 11 }, (_, i) => ({ ...molde, i: `g${c}-${i}`, n: `Produto ${c + 1}.${i + 1} com um nome bem comprido para a coluna`, pu: 1000 + c * 100 + i, ig: 'Pão brioche, carne de 150 g, queijo, alface, tomate, cebola roxa, picles, molho da casa e uma descrição longa que não pode ser cortada no meio, final.' })),
  })) as never;
  return a;
}
function pequeno(): CardapioArquivo {
  const a = ler('restaurante');
  a.categorias = [{ ...a.categorias[0], nome: 'Tudo', itens: a.categorias[0].itens.slice(0, 1) }] as never;
  a.ad = [];
  return a;
}

describe('modelos de cardápio em PDF', () => {
  for (const [nome, a] of [['restaurante', ler('restaurante')], ['empório por peso', ler('emporio')], ['grande', grande()], ['um item só', pequeno()]] as const) {
    for (const modelo of MODELOS) {
      for (const formato of ['a4', 'celular'] as const) {
        it(`${nome} · ${modelo} · ${formato}`, async () => {
          const r = desenharModelo(a, letras(modelo), {}, qr, { modelo, formato, fundo: 'marca', fotos: false, umaFolha: false, link, frase: '' }, new Date('2026-12-25T12:00:00-03:00'));
          expect(r.paginas).toBeGreaterThan(0);
          expect(r.semDescricao).toEqual([]);
          const tudo = semEspaco(await textoDoPdf(r.pdf));
          expect(tudo).not.toContain('…');
          const tabelas = new Set(blocosDoCardapio(a).filter((b) => b.tipo === 'tabela').map((b) => ('titulo' in b ? b.titulo : '')));
          const topo = ['Mais vendidos', 'Ofertas', 'Chegou agora'];
          for (const c of a.categorias.filter((x) => !topo.includes(x.nome))) for (const i of c.itens) {
            if (i.pk) expect(tudo).toContain(semEspaco(`${valor(Math.round(i.pk / 10))}/ 100 g`));
            else if (i.pu) expect(tudo, `${i.n} ${i.pu}`).toContain(semEspaco(valor(i.pu)));
            // combos viram tabela por tamanho; a montagem dela é provada em modelosConteudo.test.ts
            if (tabelas.has(c.nome)) continue;
            expect(tudo).toContain(semEspaco(i.n));
            if (i.ig) expect(tudo).toContain(semEspaco(i.ig));
          }
        }, 60000);
      }
    }
  }
});
