/**
 * Loja que acabou de nascer: menu curto e um passo de cada vez, até o primeiro pedido. Vale só para loja criada a partir de
 * NOVA_DESDE; as que já existiam (e quem tocou em "Mostrar tudo") continuam com o menu inteiro. Nada é apagado nem bloqueado:
 * a busca e os links abrem qualquer tela.
 */
import type { Papel } from './lojas';
import { ehFamilia, type Familia, type ItemNav } from './menu';
import type { Passo } from './primeirosPassos';

export const NOVA_DESDE = '2027-01-01T03:00:00';
/** com este tanto de vendas a loja já anda sozinha: menu inteiro */
export const VENDAS_MENU_INTEIRO = 5;

/** 0 = ainda não vendeu (só o essencial); 1 = já recebeu pedido ou vendeu (entram PDV e cardápio); 2 = menu inteiro */
export type Nivel = 0 | 1 | 2;
export function nivelDaLoja(o: { criado?: string; papel: Papel; mostrarTudo: boolean; pedidos: number; vendas: number }): Nivel {
  if (!o.criado || o.criado < NOVA_DESDE || o.mostrarTudo || (o.papel !== 'dono' && o.papel !== 'gerente')) return 2;
  if (o.vendas >= VENDAS_MENU_INTEIRO) return 2;
  return o.vendas > 0 || o.pedidos > 0 ? 1 : 0;
}

const SOLTOS = ['/', '/pedidos', '/vendas', '/produtos', '/pagina', '/loja', '/planos'];
/** O menu curto: as telas do essencial, soltas e na ordem do trabalho. No nível 1 a família do cardápio volta inteira. */
export function menuCurto(menu: (ItemNav | Familia)[], nivel: Nivel, comPlanos: boolean): (ItemNav | Familia)[] {
  if (nivel === 2) return menu;
  const telas = menu.flatMap((x) => (ehFamilia(x) ? x.itens : [x]));
  const cardapio = menu.find((x): x is Familia => ehFamilia(x) && x.id === 'cardapio');
  return SOLTOS.flatMap((to): (ItemNav | Familia)[] => {
    if ((to === '/vendas' && nivel === 0) || (to === '/planos' && !comPlanos)) return [];
    if (to === '/produtos' && nivel === 1 && cardapio) return [cardapio];
    const t = telas.find((x) => x.to === to);
    return t ? [to === '/vendas' ? { ...t, label: t.sozinho ?? t.label } : t] : [];
  });
}

/** Os quatro passos para vender pelo link, nesta ordem. O resto (logo, fotos, Pix) melhora a loja, mas não impede de vender. */
const PARA_VENDER: Passo['id'][] = ['produtos', 'whatsapp', 'horarios', 'compartilhar'];
export function passosParaVender(passos: Passo[]): { vender: Passo[]; depois: Passo[]; proximo: Passo | null; faltam: number } {
  const de = (ids: Passo['id'][]) => ids.flatMap((id) => passos.find((p) => p.id === id) ?? []);
  const vender = de(PARA_VENDER);
  return { vender, depois: de(['logo', 'fotos', 'pix']), proximo: vender.find((p) => !p.feito) ?? null, faltam: vender.filter((p) => !p.feito).length };
}
