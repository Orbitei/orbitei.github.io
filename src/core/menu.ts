/**
 * Menu do painel. Poucas linhas: o que se usa toda hora fica solto (Visão geral, Pedidos, Vendas) e o resto em famílias
 * que abrem ao tocar. Família que sobra com uma tela só vira a própria tela. Tudo puro, para testar.
 */
import type { Acao } from './permissoes';
import { pode } from './permissoes';
import type { Papel } from './lojas';
import { rotaVisivel, segmentoDe, type FuncaoId } from './segmentos';

export interface ItemNav {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** o que o papel precisa poder para ver (sem: todos veem) */
  acao?: Acao;
}
export interface Familia {
  id: string;
  titulo: string;
  icon: string;
  itens: ItemNav[];
}

export const MENU: (ItemNav | Familia)[] = [
  { to: '/', label: 'Visão geral', icon: 'home', end: true },
  { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
  { to: '/vendas', label: 'Vendas (PDV)', icon: 'cart' },
  {
    id: 'cardapio',
    titulo: 'Produtos e ofertas',
    icon: 'box',
    itens: [
      { to: '/produtos', label: 'Produtos', icon: 'box' },
      { to: '/categorias', label: 'Categorias e ordem', icon: 'tag', acao: 'produtos' },
      { to: '/adicionais', label: 'Adicionais', icon: 'plus', acao: 'produtos' },
      { to: '/kits', label: 'Kits e ofertas', icon: 'tag', acao: 'loja' },
      { to: '/etiquetas', label: 'Etiquetas', icon: 'label', acao: 'produtos' },
    ],
  },
  {
    id: 'clientes',
    titulo: 'Clientes',
    icon: 'user',
    itens: [
      { to: '/clientes', label: 'Clientes', icon: 'user' },
      { to: '/campanhas', label: 'Campanhas', icon: 'send', acao: 'clientes' },
      { to: '/orcamento', label: 'Orçamento', icon: 'file', acao: 'orcamentos' },
    ],
  },
  {
    id: 'custos',
    titulo: 'Custos e estoque',
    icon: 'calc',
    itens: [
      { to: '/ficha', label: 'Ficha técnica', icon: 'calc', acao: 'custos' },
      { to: '/precificacao', label: 'Precificação', icon: 'calc', acao: 'custos' },
      { to: '/compras', label: 'Lista de compras', icon: 'list' },
      { to: '/lotes', label: 'Lotes de compra', icon: 'truck', acao: 'lotes' },
    ],
  },
  {
    id: 'dinheiro',
    titulo: 'Dinheiro e números',
    icon: 'chart',
    itens: [
      { to: '/contas', label: 'Contas e fiado', icon: 'calc' },
      { to: '/relatorios', label: 'Relatórios', icon: 'chart', acao: 'relatorios' },
    ],
  },
  {
    id: 'divulgar',
    titulo: 'Divulgar',
    icon: 'send',
    itens: [
      { to: '/pagina', label: 'Página da loja', icon: 'pagina', acao: 'loja' },
      { to: '/pdf', label: 'Cardápio em PDF', icon: 'pdf', acao: 'loja' },
      { to: '/posta-ai', label: 'Posta Aí', icon: 'sparkle', acao: 'loja' },
      { to: '/plataformas', label: 'Outras plataformas', icon: 'truck', acao: 'vender' },
    ],
  },
  {
    id: 'ajustes',
    titulo: 'Ajustes',
    icon: 'store',
    itens: [
      { to: '/loja', label: 'Minha loja', icon: 'store', acao: 'loja' },
      { to: '/funcoes', label: 'Funções da loja', icon: 'columns', acao: 'config' },
      { to: '/equipe', label: 'Equipe', icon: 'user', acao: 'loja' },
      { to: '/balanca', label: 'Balança', icon: 'scale', acao: 'config' },
      { to: '/automacao', label: 'Automação', icon: 'send', acao: 'config' },
      { to: '/importar', label: 'Importar arquivo', icon: 'upload', acao: 'importar' },
      { to: '/excel', label: 'Excel e cópias', icon: 'sheet', acao: 'custos' },
    ],
  },
];

export const ehFamilia = (x: ItemNav | Familia): x is Familia => 'itens' in x;
export const TELAS: ItemNav[] = MENU.flatMap((x) => (ehFamilia(x) ? x.itens : [x]));

/** O menu desta pessoa, nesta loja. */
export function menuDa(papel: Papel, ligadas: Set<FuncaoId>, segmento: string | undefined, comida: boolean): (ItemNav | Familia)[] {
  const kits = segmentoDe(segmento)?.kits;
  const vale = (n: ItemNav) => (!n.acao || pode(papel, n.acao)) && rotaVisivel(n.to, ligadas);
  return MENU.flatMap((x): (ItemNav | Familia)[] => {
    if (!ehFamilia(x)) return vale(x) ? [x] : [];
    const itens = x.itens.filter(vale).map((n) => (n.to === '/kits' && kits ? { ...n, label: kits } : n));
    if (!itens.length) return [];
    if (itens.length === 1) return itens;
    return [{ ...x, titulo: x.id === 'cardapio' && comida ? 'Cardápio' : x.titulo, itens }];
  });
}
/** Telas que o papel não abre (o menu já as esconde; o endereço digitado também não abre). */
export function telaProibida(papel: Papel, caminho: string): boolean {
  const item = TELAS.find((n) => n.to !== '/' && (caminho === n.to || caminho.startsWith(`${n.to}/`)));
  return !!item?.acao && !pode(papel, item.acao);
}
export const familiaDe = (menu: (ItemNav | Familia)[], caminho: string): string => menu.find((x): x is Familia => ehFamilia(x) && x.itens.some((n) => caminho === n.to || caminho.startsWith(`${n.to}/`)))?.id ?? '';
