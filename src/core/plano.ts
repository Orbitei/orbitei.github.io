/**
 * Plano de cada loja: 14 dias com tudo, depois Entrada, Plus ou Completo. Quem não escolhe segue no Grátis.
 * O que é de um plano maior fica guardado: nada é apagado, e volta inteiro.
 * Quem escolhe é o dono; quem registra é a equipe Orbitei (acessos/{loja}.pacote).
 */
import type { Acesso } from './lojas';
import type { ConfigFidelidade, ExtrasRestaurante, StoreInfo } from '../types';
import type { CardapioArquivo } from './vitrine';

export type PacotePago = 'entrada' | 'plus' | 'completo';
export type Pacote = 'gratis' | PacotePago;
const NIVEL: Record<Pacote, number> = { gratis: 0, entrada: 1, plus: 2, completo: 3 };
export const NOME_PACOTE: Record<Pacote, string> = { gratis: 'Grátis', entrada: 'Entrada', plus: 'Plus', completo: 'Completo' };
export const ehPacote = (v: unknown): v is Pacote => typeof v === 'string' && v in NIVEL;
/** O plano `tem` alcança o que é de `desde`? */
export const alcanca = (tem: Pacote, desde: Pacote) => NIVEL[tem] >= NIVEL[desde];

/** Loja criada antes disto entrou sem prazo de teste: continua com tudo, sem aviso nem bloqueio. */
export const INICIO_PLANOS = '2026-12-31';
export const DIAS_TESTE = 14;
/** depois do teste, dias de aviso antes de a loja passar para o Grátis */
export const DIAS_AVISO = 5;
export const PESSOAS: Record<Pacote, number> = { gratis: 1, entrada: 2, plus: 4, completo: 30 };
export const ITENS_GRATIS = 15;
/** lojas no Grátis ao mesmo tempo (a Administração mostra quantas já são) */
export const VAGAS_GRATIS = 20;

export type SituacaoPlano =
  /** sem prazo nem bloqueio (lojas de antes dos planos, ou fora da nuvem) */
  | { fase: 'livre'; pacote: 'completo' }
  | { fase: 'teste'; pacote: 'completo'; faltam: number }
  /** o teste acabou e ninguém escolheu: continua com tudo, com aviso; `resta` = dias até passar para o Grátis */
  | { fase: 'escolher'; pacote: 'completo'; resta: number }
  | { fase: 'gratis'; pacote: 'gratis' }
  | { fase: 'assinante'; pacote: PacotePago };

export function situacaoDoPlano(a: Pick<Acesso, 'plano' | 'criado' | 'pacote'> | null | undefined, agora = Date.now(), diasTeste = DIAS_TESTE): SituacaoPlano {
  if (!a) return { fase: 'livre', pacote: 'completo' };
  if (a.plano !== 'teste') return a.pacote === 'gratis' ? { fase: 'gratis', pacote: 'gratis' } : ehPacote(a.pacote) ? { fase: 'assinante', pacote: a.pacote } : { fase: 'livre', pacote: 'completo' };
  const criado = Date.parse(a.criado ?? '');
  if (Number.isNaN(criado) || a.criado < INICIO_PLANOS) return { fase: 'livre', pacote: 'completo' };
  const faltam = Math.ceil((criado + diasTeste * 864e5 - agora) / 864e5);
  if (faltam > 0) return { fase: 'teste', pacote: 'completo', faltam };
  const resta = DIAS_AVISO + faltam;
  return resta > 0 ? { fase: 'escolher', pacote: 'completo', resta } : { fase: 'gratis', pacote: 'gratis' };
}

/** Telas que não são de todo plano, com o que cada uma faz (aparece quando um plano menor abre a tela). */
export const TELAS_PLANO: { rota: string; nome: string; texto: string; desde: Pacote }[] = [
  { rota: '/pedidos', nome: 'Pedidos no painel', texto: 'Junta os pedidos do cardápio em uma lista, com aviso sonoro. No Grátis eles chegam só no seu WhatsApp.', desde: 'entrada' },
  { rota: '/cozinha', nome: 'Tela da cozinha', texto: 'Mostra o que preparar, na ordem em que os pedidos chegaram.', desde: 'entrada' },
  { rota: '/vendas', nome: 'PDV e caixa', texto: 'Registra as vendas, recebe no Pix e fecha o caixa do dia.', desde: 'entrada' },
  { rota: '/clientes', nome: 'Clientes', texto: 'Guarda quem comprou e quanto cada um já gastou.', desde: 'entrada' },
  { rota: '/contas', nome: 'Contas e fiado', texto: 'Avisa o que pagar e quem está devendo.', desde: 'entrada' },
  { rota: '/adicionais', nome: 'Adicionais', texto: 'Deixa o cliente pôr bacon, queijo e outros extras no pedido.', desde: 'entrada' },
  { rota: '/kits', nome: 'Combos e ofertas', texto: 'Monta combos com preço próprio no cardápio.', desde: 'entrada' },
  { rota: '/balanca', nome: 'Balança', texto: 'Venda por peso e códigos da balança.', desde: 'entrada' },
  { rota: '/etiquetas', nome: 'Etiquetas', texto: 'Etiquetas de preço, peso e código de barras.', desde: 'entrada' },
  { rota: '/ficha', nome: 'Ficha técnica', texto: 'Mostra o custo de cada item e avisa quando o preço está baixo.', desde: 'completo' },
  { rota: '/precificacao', nome: 'Precificação', texto: 'Sugere o preço certo, com custos, taxas e imposto já na conta.', desde: 'completo' },
  { rota: '/lotes', nome: 'Compras e notas', texto: 'Junta o que a loja comprou e mostra quanto sobrou no dia.', desde: 'completo' },
  { rota: '/compras', nome: 'Lista de compras', texto: 'Diz o que repor e manda a lista para o fornecedor.', desde: 'plus' },
  { rota: '/campanhas', nome: 'Campanhas e fidelidade', texto: 'Deixa pronta a mensagem para chamar o cliente de volta.', desde: 'completo' },
  { rota: '/posta-ai', nome: 'Posta Aí', texto: 'Faz a arte e o texto para o Instagram com os seus produtos.', desde: 'completo' },
  { rota: '/pdf', nome: 'Cardápio em PDF', texto: 'Monta o cardápio bonito para imprimir ou mandar no WhatsApp.', desde: 'plus' },
  { rota: '/relatorios', nome: 'Relatórios completos', texto: 'Mostra lucro, estoque, mais vendidos e o resumo do ano para o MEI.', desde: 'completo' },
  { rota: '/orcamento', nome: 'Orçamentos', texto: 'Faz orçamento e encomenda para mandar ao cliente.', desde: 'plus' },
  { rota: '/automacao', nome: 'Automação', texto: 'Avisa outros sistemas quando chega um pedido.', desde: 'completo' },
];
export function telaTrancada(caminho: string, pacote: Pacote) {
  const t = TELAS_PLANO.find((x) => caminho.split('?')[0] === x.rota || caminho.startsWith(`${x.rota}/`));
  return t && !alcanca(pacote, t.desde) ? t : null;
}

/** Fora do Completo o cardápio sai sem o que é do Completo: cupons, destaques da casa e fidelidade. */
export function lojaNoPlano(loja: StoreInfo, pacote: Pacote): StoreInfo {
  if (pacote === 'completo' || !loja.vitrine) return loja;
  const { cupons: _c, casa: _d, ...v } = loja.vitrine;
  const { grupos: _g, kits: _k, ...semCombos } = v;
  const resto = pacote === 'gratis' ? semCombos : v;
  return { ...loja, vitrine: resto as StoreInfo['vitrine'] };
}
/** No Grátis: sem adicionais, combos nem cartão de visita, até 15 itens, e com o link do Orbitei no rodapé. */
export const restauranteNoPlano = (r: ExtrasRestaurante | undefined, pacote: Pacote): ExtrasRestaurante | undefined => (pacote === 'gratis' && r ? { ...r, adicionais: [], opcoes: [], combos: [], monteSeu: [] } : r);
export function cardapioNoPlano(a: CardapioArquivo, pacote: Pacote): CardapioArquivo {
  if (pacote !== 'gratis') return a;
  let resta = ITENS_GRATIS;
  const categorias = a.categorias.flatMap((c) => {
    const itens = c.itens.slice(0, resta);
    resta -= itens.length;
    return itens.length ? [{ ...c, itens }] : [];
  });
  const { cv: _cartao, wb: _abertura, ...loja } = a.loja;
  return { v: a.v, gerado: a.gerado, loja: { ...loja, gt: 1 }, categorias };
}
export const fidelidadeNoPlano = (f: ConfigFidelidade | undefined, pacote: Pacote) => (pacote === 'completo' ? f : undefined);

// ---------- o que a loja vê na tela Planos (avisos/planos: a equipe Orbitei publica, quem entrou lê) ----------

export interface PlanosNaTela {
  /** centavos por mês */
  entrada: number;
  plus: number;
  completo: number;
  /** preço dos primeiros clientes no Completo; vazio = acabaram as vagas */
  primeiros?: number;
  vagas?: number;
  /** WhatsApp do Orbitei (só números) */
  zap?: string;
}
export const PLANOS_NA_TELA: PlanosNaTela = { entrada: 5990, plus: 8990, completo: 9990, primeiros: 6990, vagas: 10 };
export const EMAIL_ORBITEI = 'suporteorbitei.19@gmail.com';

export function planosNaTela(raw: unknown): PlanosNaTela {
  if (!raw || typeof raw !== 'object') return PLANOS_NA_TELA;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  if (!n(r.entrada) || !n(r.plus) || !n(r.completo)) return PLANOS_NA_TELA;
  const zap = typeof r.zap === 'string' ? r.zap.replace(/\D/g, '').slice(0, 15) : '';
  return { entrada: n(r.entrada), plus: n(r.plus), completo: n(r.completo), ...(n(r.primeiros) && n(r.vagas) ? { primeiros: n(r.primeiros), vagas: n(r.vagas) } : {}), ...(zap.length >= 10 ? { zap } : {}) };
}

/** O que vem em cada plano: cada um soma com o anterior. */
export const PLANOS: { id: PacotePago; frase: string; soma: string; itens: string[] }[] = [
  {
    id: 'entrada',
    frase: 'Para vender pelo link e organizar os pedidos.',
    soma: '',
    itens: ['Cardápio com seu link e suas cores', 'Adicionais e combos', 'Pedidos no WhatsApp e no painel', 'Tela da cozinha', 'PDV, Pix e caixa do dia', 'Taxa de entrega por bairro', 'Clientes, contas e fiado', 'Resumo das vendas do dia', `${PESSOAS.entrada} pessoas na equipe`],
  },
  {
    id: 'plus',
    frase: 'Para quem vende em mais de um lugar.',
    soma: 'Tudo do Entrada, mais:',
    itens: ['Organização de vendas de outras plataformas', 'Cardápio em PDF', 'Lista de compras', 'Orçamentos e encomendas', `${PESSOAS.plus} pessoas na equipe`],
  },
  {
    id: 'completo',
    frase: 'Para saber o lucro e fazer o cliente voltar.',
    soma: 'Tudo do Plus, mais:',
    itens: ['Lucro de cada item, com ficha técnica', 'Preço sugerido com todos os custos', 'Compras do dia e quanto sobrou', 'Cupons, promoções e novidades no cardápio', 'Artes prontas para o Instagram', 'Mensagem pronta para o cliente que sumiu', 'Cartão fidelidade', 'Relatórios completos e resumo do MEI', `Até ${PESSOAS.completo} pessoas na equipe`],
  },
];

export const mensagemEscolha = (loja: string, pacote: Pacote) => `Oi! Quero o plano ${NOME_PACOTE[pacote]} do Orbitei para a loja ${loja}.`;

// ---------- convites leves (para quem não está no Completo) ----------

export interface Convite {
  id: string;
  texto: string;
}
export const CONVITES: Convite[] = [
  { id: 'lucro', texto: 'Quer saber quanto do que você vendeu foi lucro?' },
  { id: 'cupom', texto: 'No Completo você cria cupom e promoção que já entram no cardápio.' },
  { id: 'arte', texto: 'No Completo a arte do seu produto para o Instagram sai pronta.' },
  { id: 'preco', texto: 'O Completo avisa quando o preço de um item está baixo demais.' },
];

/** Um convite por dia: no mesmo dia aparece sempre o mesmo, e quem tocou em "Agora não" só vê outro no dia seguinte. */
/** No Grátis os convites falam do que falta para receber e organizar pedidos. */
export const CONVITES_GRATIS: Convite[] = [
  { id: 'g-pedidos', texto: 'No Entrada os pedidos ficam em uma lista, com aviso sonoro e tela da cozinha.' },
  { id: 'g-adicionais', texto: 'No Entrada o cliente põe adicionais e monta combos no pedido.' },
  { id: 'g-itens', texto: `No Entrada o cardápio não tem limite de ${ITENS_GRATIS} itens.` },
];
export function conviteDoDia(dia: string, fechadoEm: string | null, lista: Convite[] = CONVITES): Convite | null {
  if (fechadoEm === dia) return null;
  return lista[Math.floor(Date.parse(`${dia}T12:00:00Z`) / 864e5) % lista.length];
}
