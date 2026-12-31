/**
 * Plano de cada loja: 30 dias com tudo, depois Cardápio, Gestão ou Completo. Quem não escolhe fica com a loja pausada.
 * O que é de um plano maior fica guardado: nada é apagado, e volta inteiro.
 * Quem escolhe é o dono; quem registra é a equipe Orbitei (acessos/{loja}.pacote).
 */
import type { Acesso } from './lojas';
import type { ConfigFidelidade, StoreInfo } from '../types';
import type { CardapioArquivo } from './vitrine';

export type PacotePago = 'entrada' | 'plus' | 'completo';
/** parado = o mês grátis acabou (ou a assinatura parou): nada é apagado, o painel e o link esperam a escolha */
export type Pacote = 'parado' | PacotePago;
const NIVEL: Record<Pacote, number> = { parado: 0, entrada: 1, plus: 2, completo: 3 };
export const NOME_PACOTE: Record<Pacote, string> = { parado: 'Pausada', entrada: 'Cardápio', plus: 'Gestão', completo: 'Completo' };
export const ehPacote = (v: unknown): v is PacotePago => typeof v === 'string' && v in NIVEL && v !== 'parado';
/** O plano `tem` alcança o que é de `desde`? */
export const alcanca = (tem: Pacote, desde: Pacote) => NIVEL[tem] >= NIVEL[desde];

/** Loja criada antes disto entrou sem prazo de teste: continua com tudo, sem aviso nem bloqueio. */
export const INICIO_PLANOS = '2026-12-31';
export const DIAS_TESTE = 30;
/** depois do mês grátis, dias para pagar e o Pix ser conferido antes de a loja pausar */
export const DIAS_AVISO = 2;
export const PESSOAS: Record<Pacote, number> = { parado: 1, entrada: 1, plus: 3, completo: 10 };
/** itens no link do plano Cardápio; nos outros não há limite */
export const ITENS_CARDAPIO = 40;

export type SituacaoPlano =
  /** sem prazo nem bloqueio (lojas de antes dos planos, ou fora da nuvem) */
  | { fase: 'livre'; pacote: 'completo' }
  | { fase: 'teste'; pacote: 'completo'; faltam: number }
  /** o teste acabou e ninguém escolheu: continua com tudo, com aviso; `resta` = dias até a loja pausar */
  | { fase: 'escolher'; pacote: 'completo'; resta: number }
  | { fase: 'parado'; pacote: 'parado' }
  | { fase: 'assinante'; pacote: PacotePago };

/** Quando a loja em teste pausa: sempre às 6h da manhã (horário de Brasília), nunca no meio da noite de vendas. null = não pausa. */
export function pausaEm(a: Pick<Acesso, 'plano' | 'criado'> | null | undefined, diasTeste = DIAS_TESTE): number | null {
  if (!a || a.plano !== 'teste' || a.criado < INICIO_PLANOS) return null;
  const fim = Date.parse(a.criado ?? '') + (diasTeste + DIAS_AVISO) * 864e5;
  if (Number.isNaN(fim)) return null;
  const seis = new Date(fim).setUTCHours(9, 0, 0, 0);
  return seis < fim ? seis + 864e5 : seis;
}

export function situacaoDoPlano(a: Pick<Acesso, 'plano' | 'criado' | 'pacote'> | null | undefined, agora = Date.now(), diasTeste = DIAS_TESTE): SituacaoPlano {
  if (!a) return { fase: 'livre', pacote: 'completo' };
  // a equipe Orbitei pausou (atraso ou saída). Loja de antes dos planos segue como estava
  if (a.plano === 'pausado' && (ehPacote(a.pacote) || a.criado >= INICIO_PLANOS)) return { fase: 'parado', pacote: 'parado' };
  if (a.plano !== 'teste') return ehPacote(a.pacote) ? { fase: 'assinante', pacote: a.pacote } : { fase: 'livre', pacote: 'completo' };
  const pausa = pausaEm(a, diasTeste);
  if (pausa === null) return { fase: 'livre', pacote: 'completo' };
  const faltam = Math.ceil((Date.parse(a.criado) + diasTeste * 864e5 - agora) / 864e5);
  if (faltam > 0) return { fase: 'teste', pacote: 'completo', faltam };
  return agora < pausa ? { fase: 'escolher', pacote: 'completo', resta: Math.ceil((pausa - agora) / 864e5) } : { fase: 'parado', pacote: 'parado' };
}

/** Telas que não são de todo plano, com o que cada uma faz (aparece quando um plano menor abre a tela). */
export const TELAS_PLANO: { rota: string; nome: string; texto: string; desde: Pacote }[] = [
  { rota: '/pedidos', nome: 'Pedidos no painel', texto: 'Junta os pedidos do cardápio em uma lista, com aviso sonoro. No Cardápio eles chegam só no seu WhatsApp.', desde: 'plus' },
  { rota: '/cozinha', nome: 'Tela da cozinha', texto: 'Mostra o que preparar, na ordem em que os pedidos chegaram.', desde: 'plus' },
  { rota: '/vendas', nome: 'PDV e caixa', texto: 'Registra as vendas, recebe no Pix e fecha o caixa do dia.', desde: 'plus' },
  { rota: '/clientes', nome: 'Clientes', texto: 'Guarda quem comprou e quanto cada um já gastou.', desde: 'plus' },
  { rota: '/contas', nome: 'Contas e fiado', texto: 'Avisa o que pagar e quem está devendo.', desde: 'plus' },
  { rota: '/balanca', nome: 'Balança', texto: 'Venda por peso e códigos da balança.', desde: 'plus' },
  { rota: '/etiquetas', nome: 'Etiquetas', texto: 'Etiquetas de preço, peso e código de barras.', desde: 'plus' },
  { rota: '/ficha', nome: 'Ficha técnica', texto: 'Mostra o custo de cada item e avisa quando o preço está baixo.', desde: 'completo' },
  { rota: '/precificacao', nome: 'Precificação', texto: 'Sugere o preço certo, com custos, taxas e imposto já na conta.', desde: 'completo' },
  { rota: '/lotes', nome: 'Compras e notas', texto: 'Junta o que a loja comprou e mostra quanto sobrou no dia.', desde: 'completo' },
  { rota: '/compras', nome: 'Lista de compras', texto: 'Diz o que repor e manda a lista para o fornecedor.', desde: 'plus' },
  { rota: '/campanhas', nome: 'Campanhas', texto: 'Deixa pronta a mensagem para chamar o cliente de volta.', desde: 'completo' },
  { rota: '/posta-ai', nome: 'Posta Aí', texto: 'Faz a arte e o texto para o Instagram com os seus produtos.', desde: 'completo' },
  { rota: '/relatorios', nome: 'Relatórios completos', texto: 'Mostra lucro, estoque, mais vendidos e o resumo do ano para o MEI.', desde: 'completo' },
  { rota: '/orcamento', nome: 'Orçamentos', texto: 'Faz orçamento e encomenda para mandar ao cliente.', desde: 'plus' },
  { rota: '/automacao', nome: 'Automação', texto: 'Avisa outros sistemas quando chega um pedido.', desde: 'completo' },
];
/** Com a loja pausada abrem só estas: escolher o plano, ver a loja e a equipe. */
const ABRE_PARADA = ['/', '/planos', '/equipe'];
const PARADA: (typeof TELAS_PLANO)[number] = { rota: '', nome: 'Sua loja está pausada', texto: 'Escolha um plano para voltar a usar. Nada foi apagado: produtos, vendas e clientes voltam como estavam.', desde: 'entrada' };
export function telaTrancada(caminho: string, pacote: Pacote) {
  if (pacote === 'parado') return ABRE_PARADA.includes(caminho.split('?')[0]) || caminho.startsWith('/admin') || caminho.startsWith('/ominis') ? null : PARADA;
  const t = TELAS_PLANO.find((x) => caminho.split('?')[0] === x.rota || caminho.startsWith(`${x.rota}/`));
  return t && !alcanca(pacote, t.desde) ? t : null;
}

/** No plano Cardápio o link sai sem cupons nem destaques da casa (são do Gestão para cima). */
export function lojaNoPlano(loja: StoreInfo, pacote: Pacote): StoreInfo {
  if (alcanca(pacote, 'plus') || !loja.vitrine) return loja;
  const { cupons: _c, casa: _d, ...v } = loja.vitrine;
  return { ...loja, vitrine: v as StoreInfo['vitrine'] };
}
/** O cliente vê um cartão: combo ou modelo com sabores conta como 1, e o que se repete em Ofertas também. */
const cartao = (x: { i: string; gi?: string }) => (x.gi ? `g:${x.gi}` : x.i);
/** Quantos itens ficam de fora do link neste plano. */
export const itensDeFora = (a: CardapioArquivo, pacote: Pacote) => (pacote === 'entrada' ? Math.max(0, new Set(a.categorias.flatMap((c) => c.itens.map(cartao))).size - ITENS_CARDAPIO) : 0);
/**
 * O link do cliente em cada plano. Cardápio: até 40 itens. Loja pausada: só o nome e o aviso.
 * Em teste, `ate` diz quando o link pausa, para valer mesmo se ninguém abrir o painel.
 */
export function cardapioNoPlano(a: CardapioArquivo, pacote: Pacote, pausa: number | null = null): CardapioArquivo {
  if (pacote === 'parado') return { v: a.v, gerado: a.gerado, loja: { ...a.loja, ate: pausa ?? 1 }, categorias: [] };
  const loja = pausa ? { ...a.loja, ate: pausa } : a.loja;
  if (!itensDeFora(a, pacote)) return pausa ? { ...a, loja } : a;
  const ficam = new Set([...new Set(a.categorias.flatMap((c) => c.itens.map(cartao)))].slice(0, ITENS_CARDAPIO));
  const categorias = a.categorias.map((c) => ({ ...c, itens: c.itens.filter((x) => ficam.has(cartao(x))) })).filter((c) => c.itens.length);
  return { ...a, loja, categorias };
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
export const PLANOS_NA_TELA: PlanosNaTela = { entrada: 3990, plus: 7990, completo: 11990, primeiros: 7990, vagas: 10 };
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
    frase: 'Para vender pelo link, com o pedido no seu WhatsApp.',
    soma: '',
    itens: ['Cardápio com link e QR', 'Sua logo e suas cores', `Até ${ITENS_CARDAPIO} itens`, 'Adicionais e combos', 'Pedido pronto no WhatsApp', 'Taxa de entrega por bairro', 'Cardápio em PDF', '1 pessoa na equipe'],
  },
  {
    id: 'plus',
    frase: 'Para organizar pedidos, cozinha e caixa.',
    soma: 'Tudo do Cardápio, mais:',
    itens: ['Itens sem limite', 'Painel de pedidos com som', 'O cliente acompanha o pedido', 'Tela da cozinha e impressão', 'PDV, Pix e caixa do dia', 'Clientes, contas e fiado', 'Organização de vendas de outras plataformas', 'Cupons e promoções', 'Lista de compras e orçamentos', 'Balança e etiquetas', `${PESSOAS.plus} pessoas na equipe`],
  },
  {
    id: 'completo',
    frase: 'Para saber o lucro e fazer o cliente voltar.',
    soma: 'Tudo do Gestão, mais:',
    itens: ['Lucro de cada item', 'Preço sugerido com todos os custos', 'Compras do dia e quanto sobrou', 'Relatórios completos', 'Resumo do ano para o MEI', 'Artes prontas para o Instagram', 'Cartão fidelidade', 'Mensagem para o cliente que sumiu', `${PESSOAS.completo} pessoas na equipe`],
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
  { id: 'fiel', texto: 'No Completo o cliente junta pontos no cartão fidelidade e volta mais.' },
  { id: 'arte', texto: 'No Completo a arte do seu produto para o Instagram sai pronta.' },
  { id: 'preco', texto: 'O Completo avisa quando o preço de um item está baixo demais.' },
];

/** No Cardápio os convites falam do que falta para receber e organizar pedidos. */
export const CONVITES_CARDAPIO: Convite[] = [
  { id: 'g-pedidos', texto: 'No Gestão os pedidos ficam em uma lista, com aviso sonoro e tela da cozinha.' },
  { id: 'g-caixa', texto: 'No Gestão você vende no balcão e fecha o caixa do dia.' },
  { id: 'g-itens', texto: `No Gestão o cardápio não tem limite de ${ITENS_CARDAPIO} itens.` },
];
/** Um convite por dia: no mesmo dia aparece sempre o mesmo, e quem tocou em "Agora não" só vê outro no dia seguinte. */
export function conviteDoDia(dia: string, fechadoEm: string | null, lista: Convite[] = CONVITES): Convite | null {
  if (fechadoEm === dia) return null;
  return lista[Math.floor(Date.parse(`${dia}T12:00:00Z`) / 864e5) % lista.length];
}
