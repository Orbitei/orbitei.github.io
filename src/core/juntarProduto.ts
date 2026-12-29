import type { Product } from '../types';

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Salvar o cadastro sem desfazer o que mudou enquanto a janela estava aberta (venda que baixou o estoque, preço trocado em outro aparelho).
 * `antes` = como o produto estava ao abrir; `depois` = o que saiu do formulário; `agora` = como ele está neste momento.
 * Só os campos que a pessoa mudou são trocados. Com `somar`, a diferença do estoque é somada no estoque de agora.
 */
export function juntarProduto(antes: Product, depois: Product, agora: Product, somar = false): Product {
  const a = antes as unknown as Record<string, unknown>;
  const d = depois as unknown as Record<string, unknown>;
  const out = { ...agora } as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) {
    if (igual(a[k], d[k])) continue;
    if (d[k] === undefined) delete out[k];
    else out[k] = d[k];
  }
  if (somar && depois.estoque != null) out.estoque = Math.round(((agora.estoque ?? 0) + depois.estoque - (antes.estoque ?? 0)) * 1000) / 1000;
  return out as unknown as Product;
}
