/**
 * O pedido chega do celular do cliente, com os preços que ele viu. Aqui a loja confere se o valor não ficou abaixo do cardápio
 * e se o cupom é dela. Só avisa: quem decide é a loja (o preço pode ter mudado depois do pedido).
 */
import type { CupomCardapio, Pedido, Product, Settings } from '../types';
import { extraDoNome, precoDoTexto } from './adicionais';
import { avaliarCupom, cuponsParaCardapio } from './cupons';
import { norm } from './normalize';
import { diaLocal, itemVenda } from './vendas';
import { comPromo } from './promo';

export interface Conferencia {
  /** quanto os itens somariam pelo cardápio (centavos), quando o pedido veio menor; senão null */
  itens: number | null;
  /** o cupom não é da loja, não vale no dia ou deu desconto a mais */
  cupom: boolean;
}

export function conferirPedido(p: Pedido, produtos: Product[], s: Pick<Settings, 'restaurante'>, cupons: CupomCardapio[], kits: { nome: string }[] = []): Conferencia {
  const dia = Number.isNaN(Date.parse(p.criado)) ? undefined : diaLocal(p.criado);
  let deu = 0;
  let certo = 0;
  let menor = false;
  for (const i of p.itens) {
    const prod = (i.i && produtos.find((x) => x.id === i.i)) || produtos.find((x) => norm(x.nome) === norm(i.n));
    deu += i.t;
    // brinde e parte de kit têm preço próprio
    const especial = !prod || /\(grátis/i.test(i.n) || kits.some((k) => i.n.endsWith(`(${k.nome})`));
    const base = especial ? null : itemVenda(comPromo(prod!, dia), i.g, i.u ? prod!.unidade : 'g')?.total;
    if (base == null) {
      certo += i.t;
      continue;
    }
    const esperado = Math.round(base + precoDoTexto(extraDoNome(i.n, prod!.nome), s) * (i.u ? i.g : 1));
    certo += Math.max(i.t, esperado);
    // peso arredonda centavo
    if (i.t < esperado - Math.max(2, esperado * 0.005)) menor = true;
  }
  let cupom = false;
  if (p.cupom && p.desconto) {
    const lote = cupons.some((c) => c.lote?.codigos.includes(p.cupom!));
    // o de panfleto fica marcado como usado por este mesmo pedido: a repetição tem aviso próprio
    const vale = cuponsParaCardapio(lote ? cupons.map((c) => (c.lote ? { ...c, lote: { ...c.lote, usados: [] } } : c)) : cupons, dia);
    const r = avaliarCupom(vale, p.cupom, deu, dia);
    cupom = !r.ok || p.desconto > r.desconto + 1;
  }
  return { itens: menor ? certo : null, cupom };
}
