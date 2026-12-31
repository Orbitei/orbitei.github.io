/**
 * Créditos do atendente no WhatsApp: 1 crédito = 1 pedido fechado na conversa.
 * Dúvida respondida, link enviado e conversa que não vira pedido não descontam.
 */
export const PACOTES_CREDITO: { qtd: number; preco: number }[] = [
  { qtd: 25, preco: 1990 },
  { qtd: 50, preco: 3490 },
  { qtd: 100, preco: 5990 },
];
export const MIN_CREDITOS = 25;
export const MAX_CREDITOS = 10_000;

/** Quantidade digitada → dentro do permitido (inteira, de 25 a 10.000). */
export const ajustarCreditos = (n: number) => Math.min(MAX_CREDITOS, Math.max(MIN_CREDITOS, Math.round(Number.isFinite(n) ? n : MIN_CREDITOS)));

/**
 * Preço em centavos. Entre dois pacotes, cresce na proporção entre eles; acima do maior, segue o valor por crédito dele.
 * Assim, comprar mais nunca custa menos no total, e o crédito nunca sai mais caro que no pacote de baixo.
 */
export function precoCreditos(qtd: number): number {
  const q = ajustarCreditos(qtd);
  const maior = PACOTES_CREDITO[PACOTES_CREDITO.length - 1];
  if (q >= maior.qtd) return Math.round((q * maior.preco) / maior.qtd);
  const k = PACOTES_CREDITO.findIndex((p) => q <= p.qtd);
  const ate = PACOTES_CREDITO[k];
  if (q === ate.qtd) return ate.preco;
  const de = PACOTES_CREDITO[k - 1];
  return Math.round(de.preco + ((ate.preco - de.preco) * (q - de.qtd)) / (ate.qtd - de.qtd));
}
/** Quanto a loja deixa de gastar em vez de comprar a mesma quantidade no pacote menor. */
export const economia = (qtd: number) => Math.max(0, Math.round((qtd / PACOTES_CREDITO[0].qtd) * PACOTES_CREDITO[0].preco) - precoCreditos(qtd));
/** O mesmo em %, sempre arredondado para baixo: nunca anuncia mais do que o desconto de verdade. */
export const descontoPct = (qtd: number) => Math.floor((economia(qtd) / (economia(qtd) + precoCreditos(qtd))) * 100);
/** Quanto sai cada pedido, em centavos. */
export const porCredito = (qtd: number) => Math.round(precoCreditos(qtd) / ajustarCreditos(qtd));

/** Uso previsto no mês: pedidos da loja × quantos pedem escrevendo × dias em que a automação fica ligada. */
export const creditosNoMes = (pedidosMes: number, pctConversa: number, diasSemana = 7) =>
  Math.max(0, Math.round(pedidosMes * (pctConversa / 100) * (Math.min(7, Math.max(0, diasSemana)) / 7)));
/** Por quantos dias corridos a recarga dura nesse ritmo; null = não gasta. */
export const duracaoDias = (qtd: number, noMes: number) => (noMes > 0 ? Math.max(1, Math.round((qtd / noMes) * 30)) : null);

export const pedidoDeCreditos = (loja: string, qtd: number, preco: string) => `Oi! Quero ${qtd} créditos de automação (${preco}) para a loja ${loja}.`;
