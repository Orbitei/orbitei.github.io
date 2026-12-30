/** Pedido entregue → venda registrada, já com o pagamento e a entrega que o cliente escolheu no catálogo. */
import type { Pedido, Product, Settings, Venda, VendaItem } from '../types';
import { custoDoTexto, extraDoNome } from './adicionais';
import { norm } from './normalize';
import { diaLocal, fecharPdv, formasPdv, itemVenda } from './vendas';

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

/** A venda deste pedido: a que está ligada nele ou, no "Mudar no PDV", a que foi recebida lá. Venda valendo vem antes da cancelada. */
export function vendaLigada(p: Pick<Pedido, 'id' | 'vendaPausada'>, vendas: Venda[]): Venda | undefined {
  const dele = vendas.filter((v) => v.id === p.vendaPausada || v.id === `ped-${p.id}` || v.id.startsWith(`ped-${p.id}-`));
  return dele.find((v) => !v.cancelada) ?? dele.find((v) => v.id === p.vendaPausada) ?? dele[0];
}

/** Monta a venda com os valores exatos do pedido (o que o cliente viu), nunca com o preço de agora. */
export function vendaDoPedido(p: Pedido, produtos: Product[], s: Settings, o: { id: string; forma: string; entrega: number; clienteId: string | null; por: string; agora?: Date; dia?: Date }): Venda {
  const itens: VendaItem[] = p.itens.map((i) => {
    const prod = (i.i && produtos.find((x) => x.id === i.i)) || produtos.find((x) => norm(x.nome) === norm(i.n));
    const unidade = i.u ? prod?.unidade ?? 'un' : 'g';
    const base = prod ? itemVenda(prod, i.g, unidade)?.custo ?? null : null;
    // os adicionais também custam: sem eles o lucro do pedido sairia maior que o real
    const custo = base == null || !prod ? base : Math.round(base + custoDoTexto(extraDoNome(i.n, prod.nome), s) * (i.u ? i.g : 1));
    // produto que saiu da lista entra só com nome e valor: a venda fecha com o total do pedido
    return { produtoId: prod?.id ?? '', nome: i.n, qtd: i.g, unidade, total: i.t, custo };
  });
  const f = fecharPdv(itens, { tipo: 'valor', valor: p.desconto ?? 0 }, [], s, o.entrega);
  const pago = fecharPdv(itens, { tipo: 'valor', valor: p.desconto ?? 0 }, [{ forma: o.forma, valor: f.total }], s, o.entrega);
  return {
    id: o.id,
    quando: (o.dia ?? o.agora ?? new Date()).toISOString(),
    ...(o.dia ? { lancadaEm: (o.agora ?? new Date()).toISOString() } : {}),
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

/** Vendas que entraram num dia, mas são de pedidos feitos antes (marcados como entregues depois). */
export function vendasDeOutroDia(vendas: Venda[], pedidos: Pick<Pedido, 'id' | 'criado' | 'vendaPausada'>[]): { venda: Venda; criado: string }[] {
  return vendas.flatMap((v) => {
    // com `lancadaEm`, alguém já escolheu o dia desta venda
    if (v.cancelada || v.lancadaEm || v.canal) return [];
    const p = pedidos.find((x) => x.vendaPausada === v.id || v.id === `ped-${x.id}` || v.id.startsWith(`ped-${x.id}-`));
    return p && !Number.isNaN(Date.parse(p.criado)) && diaLocal(p.criado) < diaLocal(v.quando) ? [{ venda: v, criado: p.criado }] : [];
  });
}

/** Como o catálogo avisa que o cliente mudou um pedido já enviado (mesmo texto em public/cardapio/cardapio.js). */
export const NO_LUGAR = 'Mudei o pedido: vale este';

/** O pedido que o cliente mandou no lugar deste: mesmo WhatsApp, até 2 horas depois, com o aviso escrito. */
export function pedidoNoLugar(p: Pedido, todos: Pedido[]): Pedido | undefined {
  const fone = (t: string) => t.replace(/\D/g, '').slice(-8);
  if (fone(p.telefone).length < 8) return undefined;
  const t0 = Date.parse(p.criado);
  return todos.find((x) => x.id !== p.id && x.situacao !== 'cancelado' && x.criado > p.criado && Date.parse(x.criado) - t0 <= 2 * 36e5 && fone(x.telefone) === fone(p.telefone) && x.obs.includes(NO_LUGAR));
}
