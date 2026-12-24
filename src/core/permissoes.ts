/**
 * O que cada papel pode fazer numa loja. Tudo puro, para testar.
 * As mesmas regras valem no Firestore (firestore.rules) e na nuvem falsa (src/nuvem/servicoFalso.ts).
 *
 *   dono     tudo da loja, e só ele cuida da equipe e do nome da loja
 *   gerente  tudo da loja, menos a equipe
 *   caixa    vende (PDV), pausa e cancela vendas, mexe no estoque só pela venda, cuida de clientes,
 *            contas a receber, abre e fecha o caixa, muda a situação dos pedidos e marca produto que acabou/chegou.
 *            Nunca: catálogo público, configurações, página da loja, lotes, custos, cópias, produtos.
 */
import type { Papel } from './lojas';

export type Acao =
  | 'vender' // registrar, pausar, retomar e cancelar vendas no PDV
  | 'caixa' // abrir e fechar o caixa, sangria e reforço
  | 'clientes' // cadastrar e editar clientes (apagar: 'apagar')
  | 'contas' // contas a receber (fiado) e recebimentos
  | 'pedidos' // mudar a situação dos pedidos do catálogo
  | 'listaCompras' // pôr produtos na lista de compras
  | 'disponivel' // marcar produto que acabou ou chegou (fica no catálogo como "Em reposição")
  | 'produtos' // cadastrar, editar e apagar produtos, preços e custos
  | 'custos' // ver custo, lucro e margem
  | 'lotes' // compras e lotes
  | 'orcamentos'
  | 'loja' // dados e página da loja, vitrine, Posta Aí
  | 'publicar' // catálogo e página pública
  | 'config' // configurações gerais (taxas, maquininhas, fidelidade, balança…)
  | 'importar' // importar e restaurar backup
  | 'copias' // cópias automáticas na nuvem
  | 'relatorios'
  | 'apagar' // apagar clientes, contas, vendas e outros registros
  | 'equipe' // convidar, trocar papel, remover
  | 'nomeLoja';

export const ACOES_CAIXA: readonly Acao[] = ['vender', 'caixa', 'clientes', 'contas', 'pedidos', 'listaCompras', 'disponivel'];

/** Pode fazer? `papel` vem de papelDe (a Ominis entra como gerente; '' = sem acesso). */
export function pode(papel: Papel | '', acao: Acao): boolean {
  if (papel === 'dono') return true;
  if (papel === 'gerente') return acao !== 'equipe' && acao !== 'nomeLoja';
  if (papel === 'caixa') return ACOES_CAIXA.includes(acao);
  return false;
}

// ---------- gravações na nuvem (o mesmo que firestore.rules confere) ----------

/** Uma gravação, no formato de src/nuvem/modelo.ts (Op). */
export interface Gravacao {
  caminho: string[];
  dados?: Record<string, unknown>;
  campos?: string[][];
  apagar?: true;
}

/** Coleções em que o caixa cria e altera documentos (nunca apaga). */
export const COLECOES_CAIXA = ['clientes', 'contas', 'caixas'] as const;
/** Partes de config que o caixa pode mudar (vendas pausadas no PDV e lista de compras). */
export const CONFIG_CAIXA = ['vendasPausadas', 'compras'] as const;
/** Campos do pedido que a equipe muda. */
export const CAMPOS_PEDIDO = ['situacao', 'vendaPausada'] as const;
export const SITUACOES = ['novo', 'separando', 'pronto', 'entregue', 'cancelado'] as const;

const ehDel = (v: unknown) => !!v && typeof v === 'object' && '__del' in (v as object);
const so = (lista: string[], permitidos: readonly string[]) => lista.every((x) => permitidos.includes(x));
const mesmo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A regra deixa gravar? `atual` é o documento como está agora (undefined se não existe).
 * Caminho: ['lojas', loja, ...]. Dono e gerente gravam tudo da loja; o caixa, só o que está acima.
 */
export function podeGravar(papel: Papel | '', g: Gravacao, atual?: Record<string, unknown>): boolean {
  const [base, , col, id, ...resto] = g.caminho;
  if (base !== 'lojas' || !papel) return false;
  if (papel === 'dono' || papel === 'gerente') return true;
  if (resto.length) return false;

  // raiz da loja: só vendas pausadas e lista de compras, dentro de config
  if (g.caminho.length === 2) {
    if (g.apagar || !atual || !g.campos) return false;
    if (!g.campos.length || !g.campos.every((c) => c.length <= 2 && c[0] === 'config')) return false;
    // só algumas chaves de config (['config', chave]): basta conferir quais são
    if (g.campos.every((c) => c.length === 2)) return so(g.campos.map((c) => c[1]), CONFIG_CAIXA);
    const antes = (atual.config ?? {}) as Record<string, unknown>;
    const depois = (g.dados?.config ?? {}) as Record<string, unknown>;
    const mudou = [...new Set([...Object.keys(antes), ...Object.keys(depois)])].filter((k) => !mesmo(antes[k], depois[k]));
    return so(mudou, CONFIG_CAIXA);
  }
  if (g.caminho.length !== 4) return false;

  // produto: o estoque (pela venda) e "acabou/chegou"
  if (col === 'produtos') return !g.apagar && !!atual && !!g.campos && g.campos.every((c) => c.length === 1 && (c[0] === 'estoque' || c[0] === 'esgotado'));
  if (col === 'vendasDia') {
    if (g.apagar || !g.dados || !so(Object.keys(g.dados), ['dia', 'v', 'c']) || g.dados.dia !== id) return false;
    const novas = (g.dados.v ?? {}) as Record<string, unknown>;
    // o caixa não some com vendas (cancelar marca `cancelada`)
    if (!Object.values(novas).every((v) => !ehDel(v))) return false;
    // só acrescenta vendas; a única já existente que muda é a indicada em `c`, e só ganha `cancelada`
    const antes = ((atual?.v ?? {}) as Record<string, Record<string, unknown>>);
    const mudadas = Object.keys(novas).filter((k) => k in antes && !mesmo(antes[k], novas[k]));
    if (!mudadas.length) return true;
    const c = g.dados.c;
    if (typeof c !== 'string' || mudadas.some((k) => k !== c)) return false;
    const depois = novas[c] as Record<string, unknown>;
    const chaves = [...new Set([...Object.keys(antes[c]), ...Object.keys(depois)])].filter((k) => !mesmo(antes[c][k], depois[k]));
    return so(chaves, ['cancelada']) && typeof depois.cancelada === 'string';
  }
  // contas: o caixa só mexe no fiado (a receber); contas a pagar da loja são do dono e do gerente
  if (col === 'contas') {
    if (g.apagar) return false;
    const tipo = (g.dados?.tipo ?? atual?.tipo) as unknown;
    return tipo === 'receber';
  }
  if ((COLECOES_CAIXA as readonly string[]).includes(col)) return !g.apagar;
  if (col === 'historico') return !g.apagar && !atual;
  if (col === 'pedidos') {
    if (g.apagar || !atual || !g.dados) return false;
    const s = g.dados.situacao;
    return so(Object.keys(g.dados), CAMPOS_PEDIDO) && (s === undefined || (SITUACOES as readonly unknown[]).includes(s));
  }
  return false;
}
