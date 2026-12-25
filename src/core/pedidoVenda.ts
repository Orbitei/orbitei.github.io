/** Pedido entregue → venda registrada, já com o pagamento e a entrega que o cliente escolheu no catálogo. */
import type { Pedido, Product, Settings, Venda, VendaItem } from '../types';
import { norm } from './normalize';
import { fecharPdv, formasPdv, itemVenda } from './vendas';

/** Centavos de um valor escrito ("R$ 1.234,50", "5,00", "100"). null = não entendi. */
function centavos(t: string): number | null {
  const m = /(\d[\d.]*)(?:,(\d{1,2}))?/.exec(t);
  if (!m) return null;
  return Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
}

export interface EscolhaDoPedido {
  /** id da forma de pagamento no PDV; '' = o cliente não disse */
  forma: string;
  /** taxa de entrega em centavos; null = a combinar (a loja escreve) */
  entrega: number | null;
  /** retirada na loja (não tem taxa) */
  retirada: boolean;
  /** "100", quando o cliente pediu troco */
  troco: string;
  /** só o recado do cliente, sem o resumo de entrega e pagamento */
  recado: string;
}

/** Lê o resumo que o catálogo escreve na primeira linha das observações (resumoEntrega em public/cardapio/lib.js). */
export function escolhaDoPedido(p: Pick<Pedido, 'obs' | 'endereco'>, s: Settings): EscolhaDoPedido {
  const [primeira = '', ...resto] = (p.obs ?? '').split('\n');
  const ehResumo = /^(Retirada na loja|Entrega \(|Pagamento: |Cupom )/.test(primeira);
  const r = ehResumo ? primeira : '';
  const pg = /Pagamento: (Pix|Cartão|Dinheiro)/.exec(r)?.[1];
  const formas = formasPdv(s);
  // o catálogo só diz "cartão": débito primeiro; a loja troca no próprio pedido se for crédito
  const cartao = (formas.find((f) => f.id === 'debito') ?? formas.find((f) => /^credito/.test(f.id)))?.id ?? '';
  const taxa = /Entrega \(taxa (?!a combinar)([^)]*)\)/.exec(r)?.[1];
  const retirada = /^Retirada na loja/.test(r) || p.endereco === 'Retirada na loja';
  return {
    forma: pg === 'Pix' ? 'pix' : pg === 'Dinheiro' ? 'dinheiro' : pg === 'Cartão' ? cartao : '',
    entrega: retirada || /Entrega \(grátis\)/.test(r) ? 0 : taxa ? centavos(taxa) : null,
    retirada,
    troco: /troco para ([^)]*)\)/.exec(r)?.[1]?.trim() ?? '',
    recado: (ehResumo ? resto.join('\n') : p.obs ?? '').trim(),
  };
}

/** Id da venda deste pedido: sempre o mesmo, para dois aparelhos não registrarem duas vezes. Entrega desfeita ganha outro. */
export function idDaVenda(pedido: string, vendas: Pick<Venda, 'id' | 'cancelada'>[]): { id: string; jaFeita: boolean } {
  for (let n = 1; ; n++) {
    const id = `ped-${pedido}${n > 1 ? `-${n}` : ''}`;
    const v = vendas.find((x) => x.id === id);
    if (!v) return { id, jaFeita: false };
    if (!v.cancelada) return { id, jaFeita: true };
  }
}

/** Monta a venda com os valores exatos do pedido (o que o cliente viu), nunca com o preço de agora. */
export function vendaDoPedido(p: Pedido, produtos: Product[], s: Settings, o: { id: string; forma: string; entrega: number; clienteId: string | null; por: string; agora?: Date }): Venda {
  const itens: VendaItem[] = p.itens.map((i) => {
    const prod = (i.i && produtos.find((x) => x.id === i.i)) || produtos.find((x) => norm(x.nome) === norm(i.n));
    const unidade = i.u ? prod?.unidade ?? 'un' : 'g';
    const custo = prod ? itemVenda(prod, i.g, unidade)?.custo ?? null : null;
    // produto que saiu da lista entra só com nome e valor: a venda fecha com o total do pedido
    return { produtoId: prod?.id ?? '', nome: i.n, qtd: i.g, unidade, total: i.t, custo };
  });
  const f = fecharPdv(itens, { tipo: 'valor', valor: p.desconto ?? 0 }, [], s, o.entrega);
  const pago = fecharPdv(itens, { tipo: 'valor', valor: p.desconto ?? 0 }, [{ forma: o.forma, valor: f.total }], s, o.entrega);
  return {
    id: o.id,
    quando: (o.agora ?? new Date()).toISOString(),
    itens,
    desconto: pago.desconto,
    total: pago.total,
    ...(o.entrega > 0 ? { entrega: o.entrega } : {}),
    pagamento: o.forma,
    pagamentoLabel: pago.pagamentos[0]?.label ?? formasPdv(s).find((x) => x.id === o.forma)?.label ?? o.forma,
    taxa: pago.taxa,
    cliente: p.nome || 'Cliente do catálogo',
    ...(o.clienteId ? { clienteId: o.clienteId } : {}),
    ...(o.por ? { por: o.por } : {}),
    pagamentos: pago.pagamentos,
  };
}
