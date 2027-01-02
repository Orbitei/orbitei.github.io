/**
 * Plano de cada loja: 15 dias com tudo, depois Cardápio, Gestão ou Completo. Quem não escolhe fica com a loja pausada.
 * O que é de um plano maior fica guardado: nada é apagado, e volta inteiro.
 * Quem escolhe é o dono; quem registra é a equipe Orbitei (acessos/{loja}.pacote).
 */
import type { Acesso } from './lojas';
import type { ConfigFidelidade } from '../types';
import type { CardapioArquivo } from './vitrine';
import { CARTOES, linkCartao, pixServe, recebeDe } from './assinatura';

export type PacotePago = 'entrada' | 'plus' | 'completo';
/** parado = o teste grátis acabou (ou a assinatura parou): nada é apagado, o painel e o link esperam a escolha */
export type Pacote = 'parado' | PacotePago;
const NIVEL: Record<Pacote, number> = { parado: 0, entrada: 1, plus: 2, completo: 3 };
export const NOME_PACOTE: Record<Pacote, string> = { parado: 'Pausada', entrada: 'Cardápio', plus: 'Gestão', completo: 'Completo' };
export const ehPacote = (v: unknown): v is PacotePago => typeof v === 'string' && v in NIVEL && v !== 'parado';
/** O plano `tem` alcança o que é de `desde`? */
export const alcanca = (tem: Pacote, desde: Pacote) => NIVEL[tem] >= NIVEL[desde];

/** Loja criada antes disto entrou sem prazo de teste: continua com tudo, sem aviso nem bloqueio. */
export const INICIO_PLANOS = '2026-12-31';
export const DIAS_TESTE = 15;
/** quem aceitou os Termos até esta versão leu "30 dias": continua com 30 */
const TERMOS_30_DIAS = '2026-12-31';
export const diasDeTeste = (a: Pick<Acesso, 'termosVersao'> | null | undefined) => ((a?.termosVersao ?? '') <= TERMOS_30_DIAS ? 30 : DIAS_TESTE);
/** depois do teste, dias para pagar e o Pix ser conferido antes de a loja pausar */
export const DIAS_AVISO = 2;
export const PESSOAS: Record<Pacote, number> = { parado: 1, entrada: 2, plus: 3, completo: 10 };

export type SituacaoPlano =
  /** sem prazo nem bloqueio (lojas de antes dos planos, ou fora da nuvem) */
  | { fase: 'livre'; pacote: 'completo' }
  | { fase: 'teste'; pacote: 'completo'; faltam: number }
  /** o teste acabou e ninguém escolheu: continua com tudo, com aviso; `resta` = dias até a loja pausar */
  | { fase: 'escolher'; pacote: 'completo'; resta: number }
  /** `conta` = parou por mensalidade em aberto (sem ela: teste que acabou, ou a equipe pausou) */
  | { fase: 'parado'; pacote: 'parado'; conta?: Conta }
  /** `etapa` = mensalidade atrasada: o que fecha cresce aos poucos. `confianca` = o dono disse que pagou e está em conferência */
  | { fase: 'assinante'; pacote: PacotePago; conta?: Conta; etapa?: 'leve' | 'essencial'; confianca?: true };

/** dias = quanto passou do vencimento (negativo = ainda vai vencer) */
export interface Conta {
  vence: string;
  valor: number;
  dias: number;
}
/** antes do vencimento, quando o aviso começa */
export const DIAS_ANTES = 3;
/** atraso, em dias: fecham as vantagens; depois fica só o essencial; depois o link pausa */
export const DIAS_LEVE = 5;
export const DIAS_ESSENCIAL = 10;
export const DIAS_PAUSA = 15;
/** "Já paguei": a loja volta na hora por este tempo, uma vez por vencimento, enquanto o Pix é conferido */
export const HORAS_CONFIANCA = 48;
export interface Confianca {
  vence: string;
  em: string;
}
/** A confiança dura pelo menos 48h e acaba às 6h: nunca fecha a loja no meio da noite. */
export function fimDaConfianca(c: Confianca | undefined): number {
  const fim = Date.parse(c?.em ?? '') + HORAS_CONFIANCA * 36e5;
  return Number.isNaN(fim) ? 0 : as6(fim);
}
/** A primeira 6h da manhã (Brasília) a partir de um instante. */
function as6(t: number): number {
  const seis = new Date(t).setUTCHours(9, 0, 0, 0);
  return seis < t ? seis + 864e5 : seis;
}
export const podeConfiar = (s: SituacaoPlano, c?: Confianca) => (s.fase === 'parado' || (s.fase === 'assinante' && !!s.etapa)) && !!s.conta && c?.vence !== s.conta.vence;
/** Cada etapa começa às 6h (Brasília), nunca no meio da noite de vendas. */
function contaDe(m: Acesso['mensalidade'], agora: number): Conta | undefined {
  const seis = Date.parse(`${m?.vence ?? ''}T09:00:00Z`);
  // data que não existe (31/02) não pode fechar a loja de ninguém
  const existe = !Number.isNaN(seis) && new Date(seis).toISOString().slice(0, 10) === m?.vence;
  return !m || !existe || !(m.valor > 0) ? undefined : { vence: m.vence, valor: m.valor, dias: Math.floor((agora - seis) / 864e5) };
}

/** Quando a loja em teste pausa: sempre às 6h da manhã (horário de Brasília), nunca no meio da noite de vendas. null = não pausa. */
export function pausaEm(a: Pick<Acesso, 'plano' | 'criado' | 'termosVersao'> | null | undefined): number | null {
  if (!a || a.plano !== 'teste' || a.criado < INICIO_PLANOS) return null;
  const fim = Date.parse(a.criado ?? '') + (diasDeTeste(a) + DIAS_AVISO) * 864e5;
  if (Number.isNaN(fim)) return null;
  return as6(fim);
}
/** Quando o link do cliente para sozinho, mesmo que ninguém abra o painel: fim do teste ou 15 dias de atraso. null = sem data. */
export function linkPausaEm(a: Parameters<typeof situacaoDoPlano>[0]): number | null {
  if (!a || a.plano === 'teste') return pausaEm(a);
  // pausada pela equipe: o link avisa na hora, também nas lojas de antes dos planos (o painel delas continua abrindo)
  if (a.plano === 'pausado') return 1;
  const conta = ehPacote(a.pacote) ? contaDe(a.mensalidade, Date.now()) : undefined;
  if (!conta) return null;
  const pausa = Date.parse(`${conta.vence}T09:00:00Z`) + DIAS_PAUSA * 864e5;
  return a.confianca?.vence === conta.vence ? Math.max(pausa, fimDaConfianca(a.confianca)) : pausa;
}

/** Loja de antes dos planos que ainda não contratou: tudo liberado, sem cobrança e sem data para pausar. */
export const lojaLivre = (a: Pick<Acesso, 'plano' | 'criado'>) => a.plano === 'teste' && a.criado < INICIO_PLANOS;

/** Trocar o link cadastra a loja de novo: só nos primeiros 3 dias do teste, antes de ter plano, cobrança e link divulgado. */
export const podeTrocarLink = (a: Pick<Acesso, 'plano' | 'criado'>, agora = Date.now()) => a.plano === 'teste' && a.criado >= INICIO_PLANOS && agora - Date.parse(a.criado) < 3 * 864e5;

export function situacaoDoPlano(a: Pick<Acesso, 'plano' | 'criado' | 'pacote' | 'termosVersao' | 'mensalidade' | 'confianca'> | null | undefined, agora = Date.now(), confianca: Confianca | undefined = a?.confianca): SituacaoPlano {
  if (!a) return { fase: 'livre', pacote: 'completo' };
  // a equipe Orbitei pausou (atraso ou saída). Loja de antes dos planos segue como estava
  if (a.plano === 'pausado' && (ehPacote(a.pacote) || a.criado >= INICIO_PLANOS)) return { fase: 'parado', pacote: 'parado' };
  if (a.plano !== 'teste') {
    if (!ehPacote(a.pacote)) return { fase: 'livre', pacote: 'completo' };
    const conta = contaDe(a.mensalidade, agora);
    if (!conta) return { fase: 'assinante', pacote: a.pacote };
    const desde = agora - Date.parse(confianca?.em ?? '');
    // o relógio do aparelho pode estar até 2h atrasado
    if (conta.dias >= DIAS_LEVE && confianca?.vence === conta.vence && desde >= -2 * 36e5 && agora < fimDaConfianca(confianca)) return { fase: 'assinante', pacote: a.pacote, conta, confianca: true };
    if (conta.dias >= DIAS_PAUSA) return { fase: 'parado', pacote: 'parado', conta };
    return { fase: 'assinante', pacote: a.pacote, conta, ...(conta.dias >= DIAS_ESSENCIAL ? { etapa: 'essencial' as const } : conta.dias >= DIAS_LEVE ? { etapa: 'leve' as const } : {}) };
  }
  const pausa = pausaEm(a);
  if (pausa === null) return { fase: 'livre', pacote: 'completo' };
  const faltam = Math.ceil((Date.parse(a.criado) + diasDeTeste(a) * 864e5 - agora) / 864e5);
  if (faltam > 0) return { fase: 'teste', pacote: 'completo', faltam };
  return agora < pausa ? { fase: 'escolher', pacote: 'completo', resta: Math.ceil((pausa - agora) / 864e5) } : { fase: 'parado', pacote: 'parado' };
}

/** Telas que não são de todo plano, com o que cada uma faz (aparece quando um plano menor abre a tela). */
export const TELAS_PLANO: { rota: string; nome: string; texto: string; desde: Pacote }[] = [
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
/** Com a loja pausada abrem só estas: escolher o plano, ver a loja e a equipe, e terminar os pedidos que já tinham chegado. */
const ABRE_PARADA = ['/', '/planos', '/equipe', '/excel', '/pedidos'];
/** Mensalidade atrasada: receber pedido, cuidar do cardápio e guardar os dados. O resto espera, guardado. */
const ABRE_ESSENCIAL = [...ABRE_PARADA, '/produtos', '/categorias', '/adicionais', '/pagina', '/loja'];
/** Primeiro fecham as vantagens: o dia a dia (pedidos, cozinha, PDV, clientes, contas) segue igual. */
const FECHA_LEVE = ['/relatorios', '/posta-ai', '/campanhas', '/ficha', '/precificacao', '/lotes', '/automacao', '/kits', '/pdf', '/etiquetas', '/orcamento', '/importar', '/trazer-cardapio'];
const ESPERA: (typeof TELAS_PLANO)[number] = { rota: '', nome: 'Esta tela volta com o pagamento', texto: 'A mensalidade está em aberto. Pedidos, produtos e o link continuam. O que você tem aqui está guardado.', desde: 'parado' };
const PARADA: (typeof TELAS_PLANO)[number] = { rota: '', nome: 'Sua loja está pausada', texto: 'Escolha um plano para voltar a usar. Nada foi apagado: produtos, vendas e clientes voltam como estavam.', desde: 'entrada' };
export function telaTrancada(caminho: string, pacote: Pacote, etapa?: 'leve' | 'essencial') {
  // o endereço vale escrito de qualquer jeito: /Relatorios e /planos/ são as mesmas telas
  const r = caminho.split('?')[0].toLowerCase().replace(/(.)\/+$/, '$1');
  if (etapa === 'leve' && FECHA_LEVE.some((x) => r === x || r.startsWith(`${x}/`))) return ESPERA;
  if (etapa === 'essencial' && pacote !== 'parado') {
    return r.startsWith('/admin') || r.startsWith('/ominis') || ABRE_ESSENCIAL.some((x) => r === x || (x !== '/' && r.startsWith(`${x}/`))) ? null : ESPERA;
  }
  if (pacote === 'parado') return ABRE_PARADA.includes(r) || r.startsWith('/admin') || r.startsWith('/ominis') ? null : PARADA;
  const t = TELAS_PLANO.find((x) => r === x.rota || r.startsWith(`${x.rota}/`));
  return t && !alcanca(pacote, t.desde) ? t : null;
}

/**
 * O link do cliente. Loja pausada: a data já passada faz a página mostrar só o nome e o aviso; quando a equipe
 * confirma o pagamento (publico/prazo), ele volta na hora, sem ninguém abrir o painel.
 * Em teste, `ate` diz quando o link pausa, para valer mesmo se ninguém abrir o painel.
 */
export function cardapioNoPlano(a: CardapioArquivo, pacote: Pacote, pausa: number | null = null): CardapioArquivo {
  if (pacote === 'parado') return { ...a, loja: { ...a.loja, ate: pausa && pausa <= Date.now() ? pausa : 1 } };
  return pausa ? { ...a, loja: { ...a.loja, ate: pausa } } : a;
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
  /** no anual, paga quantos meses e usa 12 (vazio ou 12 = sem desconto) */
  anual?: number;
  /** WhatsApp do Orbitei (só números) */
  zap?: string;
  /** para onde a loja paga (core/assinatura): Pix do Orbitei e o link do cartão de cada preço */
  pix?: import('./assinatura').PixOrbitei;
  cartao?: Partial<Record<import('./assinatura').CartaoId, string>>;
}
export const PLANOS_NA_TELA: PlanosNaTela = { entrada: 4990, plus: 7990, completo: 11990, anual: 10 };
export const EMAIL_ORBITEI = 'suporteorbitei.19@gmail.com';

/** Pix e cartão publicados, conferidos de novo antes de mostrar. */
function pagarDe(r: Record<string, unknown>): Pick<PlanosNaTela, 'pix' | 'cartao'> {
  const { pix } = recebeDe({ pix: r.pix });
  const c = (r.cartao ?? {}) as Record<string, unknown>;
  const cartao: NonNullable<PlanosNaTela['cartao']> = {};
  for (const id of CARTOES) {
    const l = typeof c[id] === 'string' ? linkCartao(c[id]) : '';
    if (l) cartao[id] = l;
  }
  return { ...(pixServe(pix) ? { pix } : {}), ...(Object.keys(cartao).length ? { cartao } : {}) };
}

export function planosNaTela(raw: unknown): PlanosNaTela {
  if (!raw || typeof raw !== 'object') return PLANOS_NA_TELA;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  if (!n(r.entrada) || !n(r.plus) || !n(r.completo)) return PLANOS_NA_TELA;
  const zap = typeof r.zap === 'string' ? r.zap.replace(/\D/g, '').slice(0, 15) : '';
  return { entrada: n(r.entrada), plus: n(r.plus), completo: n(r.completo), ...(n(r.primeiros) && n(r.vagas) ? { primeiros: n(r.primeiros), vagas: n(r.vagas) } : {}), ...(n(r.anual) && n(r.anual) < 12 ? { anual: n(r.anual) } : {}), ...(zap.length >= 10 ? { zap } : {}), ...pagarDe(r) };
}

/** O que vem em cada plano: cada um soma com o anterior. */
/** O do meio vai em destaque. É recomendação nossa: não dizer "mais vendido" enquanto não for verdade. */
export const RECOMENDADO: PacotePago = 'plus';
export const PLANOS: {
  id: PacotePago;
  /** o resultado, em uma linha */
  ganho: string;
  frase: string;
  soma: string;
  /** o principal, no cartão: a lista cresce de plano em plano; o resto está em "Comparar tudo" */
  destaque: string[];
  itens: string[];
}[] = [
  {
    id: 'entrada',
    ganho: 'Receba pedidos',
    frase: 'Para vender pelo link e receber os pedidos.',
    soma: '',
    destaque: ['Cardápio com link, QR e a sua marca', 'Itens sem limite, com adicionais', 'Pedidos no WhatsApp e no painel', `${PESSOAS.entrada} pessoas na equipe`],
    itens: ['Cardápio com link e QR', 'Sua logo e suas cores', 'Itens sem limite', 'Adicionais, combos e sabores', 'Pedidos no WhatsApp e no painel, com som', 'O cliente acompanha o pedido', 'Cupons, promoções e lançamentos', 'Taxa de entrega por bairro', 'Cardápio em PDF', `${PESSOAS.entrada} pessoas na equipe`],
  },
  {
    id: 'plus',
    ganho: 'Organize a loja inteira',
    frase: 'Para organizar a cozinha, o balcão e o caixa.',
    soma: 'Tudo do Cardápio, mais:',
    destaque: ['Tela da cozinha, com impressão automática', 'PDV, Pix e caixa do dia', 'Clientes, contas e fiado', 'Lista de compras e orçamentos', `${PESSOAS.plus} pessoas na equipe`],
    itens: ['Tela da cozinha, com impressão automática', 'PDV, Pix e caixa do dia', 'Clientes, contas e fiado', 'Organização de vendas de outras plataformas', 'Lista de compras e orçamentos', 'Balança e etiquetas', `${PESSOAS.plus} pessoas na equipe`],
  },
  {
    id: 'completo',
    ganho: 'Saiba quanto sobra',
    frase: 'Para saber o lucro e fazer o cliente voltar.',
    soma: 'Tudo do Gestão, mais:',
    destaque: ['Lucro e preço certo de cada item', 'Compras do dia e quanto sobrou', 'Relatórios e resumo do MEI', 'Artes prontas para o Instagram', 'Fidelidade e cliente que sumiu', `${PESSOAS.completo} pessoas na equipe`],
    itens: ['Lucro de cada item', 'Preço sugerido com todos os custos', 'Compras do dia e quanto sobrou', 'Relatórios completos', 'Resumo do ano para o MEI', 'Artes prontas para o Instagram', 'Cartão fidelidade', 'Mensagem para o cliente que sumiu', `${PESSOAS.completo} pessoas na equipe`],
  },
];

/** Linhas de "Comparar tudo": cada recurso e em quais planos ele vem. */
export const COMPARAR = PLANOS.flatMap((p, k) => p.itens.filter((i) => !/pessoas? na equipe/.test(i)).map((nome) => ({ nome, em: PLANOS.map((_, j) => j >= k) })));

/** Desconto do plano anual em %, arredondado para baixo. */
export const descontoAnual = (meses?: number) => (meses && meses < 12 ? Math.floor(((12 - meses) / 12) * 100) : 0);

/** Quanto custa a mais por dia que o plano de baixo (mês de 30 dias), em centavos. */
export const porDia = (preco: number, base = 0) => Math.max(0, Math.round((preco - base) / 30));

export const mensagemEscolha = (loja: string, pacote: Pacote) => `Oi! Quero o plano ${NOME_PACOTE[pacote]} do Orbitei para a loja ${loja}.`;

export const mensagemPaguei = (loja: string, pacote: Pacote, valor: string, forma: 'pix' | 'cartao', ano: boolean) =>
  `Oi! Paguei o plano ${NOME_PACOTE[pacote]} do Orbitei para a loja ${loja}: ${valor} no ${forma === 'pix' ? 'Pix' : 'cartão'}${ano ? ', por 12 meses' : ''}.`;

const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const maisDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** O aviso da mensalidade para o dono. null = nada a dizer. */
export function avisoDaConta(s: SituacaoPlano): { titulo: string; texto: string } | null {
  const c = s.fase === 'assinante' || s.fase === 'parado' ? s.conta : undefined;
  if (!c || c.dias < -DIAS_ANTES) return null;
  if (s.fase === 'parado') return { titulo: 'Sua loja está pausada', texto: 'O link não recebe pedidos. Nada foi apagado: pague e tudo volta como estava.' };
  const dia = (n: number) => diaMes(maisDias(c.vence, n));
  if (s.fase !== 'assinante') return null;
  if (s.confianca) return { titulo: 'Estamos conferindo o seu Pix', texto: 'Tudo voltou por 2 dias, enquanto a gente dá baixa.' };
  if (s.etapa === 'leve') return { titulo: 'Algumas telas fecharam', texto: s.pacote === 'entrada' ? `Combos, cupons e PDF voltam com o pagamento. Sem ele, o link pausa dia ${dia(DIAS_PAUSA)}.` : `${s.pacote === 'completo' ? 'Relatórios, artes e ofertas' : 'Ofertas, orçamentos e PDF'} voltam com o pagamento. Dia ${dia(DIAS_ESSENCIAL)} fica só o essencial.` };
  if (c.dias >= DIAS_ESSENCIAL) return { titulo: 'Seu Orbitei está no essencial', texto: `Pedidos, produtos e o link continuam. O resto volta com o pagamento. Sem ele, o link pausa dia ${diaMes(maisDias(c.vence, DIAS_PAUSA))}.` };
  if (c.dias >= 1) return { titulo: `Sua mensalidade venceu dia ${diaMes(c.vence)}`, texto: `Tudo continua funcionando até dia ${dia(DIAS_LEVE - 1)}.` };
  return { titulo: c.dias === 0 ? 'Sua mensalidade vence hoje' : `Sua mensalidade vence dia ${diaMes(c.vence)}`, texto: 'Pague no Pix, sem sair daqui.' };
}
export const mensagemPagueiMes = (loja: string, valor: string, vence: string) => `Oi! Paguei a mensalidade do Orbitei da loja ${loja}: ${valor} no Pix, vencimento ${diaMes(vence)}.`;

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

/** No Cardápio os convites falam do que falta para organizar a loja. */
export const CONVITES_CARDAPIO: Convite[] = [
  { id: 'g-cozinha', texto: 'No Gestão a cozinha vê os pedidos na ordem, em uma tela só dela.' },
  { id: 'g-caixa', texto: 'No Gestão você vende no balcão e fecha o caixa do dia.' },
  { id: 'g-clientes', texto: 'No Gestão você sabe quem comprou e quanto cada um já gastou.' },
];
/** Um convite por dia: no mesmo dia aparece sempre o mesmo, e quem tocou em "Agora não" só vê outro no dia seguinte. */
export function conviteDoDia(dia: string, fechadoEm: string | null, lista: Convite[] = CONVITES): Convite | null {
  if (fechadoEm === dia) return null;
  return lista[Math.floor(Date.parse(`${dia}T12:00:00Z`) / 864e5) % lista.length];
}
