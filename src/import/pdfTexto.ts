/**
 * Texto de um PDF (nota fiscal / DANFE), lido no próprio navegador com o pdf.js.
 * A biblioteca só é baixada quando alguém escolhe um PDF, então não pesa no resto do sistema.
 * PDF escaneado (foto) não tem texto: aí a função devolve '' e a tela pede o XML.
 */

import { textoDaPagina } from './cardapioPdf';

interface ItemTexto {
  str: string;
  transform: number[];
  width?: number;
  fontName?: string;
}

/** Junta os pedaços de texto de uma página em linhas, de cima para baixo e da esquerda para a direita. */
export function montarLinhas(itens: ItemTexto[]): string {
  const linhas: { y: number; partes: { x: number; t: string }[] }[] = [];
  for (const it of itens) {
    const t = it.str;
    if (!t || !t.trim()) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    let linha = linhas.find((l) => Math.abs(l.y - y) <= 2);
    if (!linha) {
      linha = { y, partes: [] };
      linhas.push(linha);
    }
    linha.partes.push({ x, t: t.trim() });
  }
  return linhas
    .sort((a, b) => b.y - a.y)
    .map((l) => l.partes.sort((a, b) => a.x - b.x).map((p) => p.t).join(' '))
    .join('\n');
}

/** Cardápio em PDF: respeita as colunas e separa título, produto e descrição (import/cardapioPdf). Letra girada é enfeite. */
export const textoDoCardapioPdf = (dados: ArrayBuffer) =>
  lerPaginas(dados, (itens) => textoDaPagina(itens.filter((i) => Math.abs(i.transform[1]) < 0.01).map((i) => ({ t: i.str, x: i.transform[4], y: i.transform[5], w: i.width ?? 0, h: Math.hypot(i.transform[2], i.transform[3]), fonte: i.fontName ?? '' }))));

export const textoDoPdf = (dados: ArrayBuffer) => lerPaginas(dados, montarLinhas);

async function lerPaginas(dados: ArrayBuffer, montar: (itens: ItemTexto[]) => string): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(dados), isEvalSupported: false }).promise;
  const paginas: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pagina = await doc.getPage(i);
    const c = await pagina.getTextContent();
    paginas.push(montar(c.items.flatMap((x) => ('str' in x ? [{ str: x.str, transform: x.transform as number[], width: x.width, fontName: x.fontName }] : []))));
  }
  await doc.destroy();
  return paginas.join('\n');
}
