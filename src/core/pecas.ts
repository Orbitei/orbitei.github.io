import type { Product, Settings, StoreInfo } from '../types';
import { saldo } from './contas';
import { plural } from './plural';
import type { FuncaoId } from './segmentos';

/** O que a loja já tem em cada função (para avisar antes de desligar). Sem nada: não aparece. */
export function emUso(produtos: Product[], c: Settings, loja?: StoreInfo): Partial<Record<FuncaoId, string>> {
  const r: Partial<Record<FuncaoId, string>> = {};
  const por = (id: FuncaoId, n: number, um: string, varios: string) => { if (n > 0) r[id] = `${n} ${plural(n, um, varios)}`; };
  por('adicionais', c.restaurante?.adicionais.length ?? 0, 'adicional', 'adicionais');
  por('kits', (c.restaurante?.combos.length ?? 0) + (loja?.vitrine?.kits?.length ?? 0) + (loja?.vitrine?.cupons?.length ?? 0), 'combo, kit ou cupom', 'combos, kits e cupons');
  por('campanhas', c.fidelidade?.ativo ? 1 : 0, 'cartão fidelidade ativo', '');
  por('plataformas', c.plataformas?.length ?? 0, 'plataforma', 'plataformas');
  por('orcamento', c.orcamentos?.length ?? 0, 'orçamento', 'orçamentos');
  por('ficha', c.fichas?.fichas.length ?? 0, 'receita', 'receitas');
  por('contas', (c.contas ?? []).filter((x) => saldo(x) > 0).length, 'conta em aberto', 'contas em aberto');
  por('lotes', c.lotes?.length ?? 0, 'compra registrada', 'compras registradas');
  por('balanca', produtos.filter((p) => p.plu).length, 'produto com código', 'produtos com código');
  por('etiquetas', c.etiquetas?.length ?? 0, 'modelo', 'modelos');
  if (c.integracoes?.ativo) r.automacao = 'avisos ligados';
  return r;
}
