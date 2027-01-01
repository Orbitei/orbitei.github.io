/**
 * Painel da Ominis: planos, pacotes (extras) e a ficha comercial de cada loja.
 * Tudo editável pela Ominis. Lógica pura, sem React nem Firebase, para poder testar.
 * Valores em centavos.
 */
import { CANAIS_PADRAO, canaisDe, canaisPublicos, type Canais } from './canais';
import { DIAS_PAUSA, DIAS_TESTE, diasDeTeste, INICIO_PLANOS, NOME_PACOTE, PLANOS, PLANOS_NA_TELA, ehPacote, type PlanosNaTela } from './plano';
import { newId } from './normalize';
import { RECEBE_PADRAO, recebeDe, recebePublico, pixDaAssinatura, type CartaoId, type Recebe } from './assinatura';

export interface PlanoComercial {
  id: string;
  nome: string;
  /** por mês, em centavos */
  preco: number;
  descricao: string;
  /** o que vem no plano, um por linha */
  itens: string[];
  ativo: boolean;
}

export interface PacoteExtra {
  id: string;
  nome: string;
  preco: number;
  /** mensal entra na mensalidade; único é cobrado uma vez */
  cobranca: 'mensal' | 'unico';
  descricao: string;
  ativo: boolean;
}

export interface CatalogoComercial {
  planos: PlanoComercial[];
  extras: PacoteExtra[];
  /** dias de teste grátis */
  diasTeste: number;
  /** preço de fundador: desconto (%) para as primeiras lojas, enquanto continuarem assinando */
  fundador: { desconto: number; vagas: number; /** preço fechado no Completo (centavos); com ele, os outros planos não têm desconto */ valor?: number };
  /** WhatsApp de vendas e de suporte, cada um com o seu interruptor */
  canais: Canais;
  /** Pix e links de cartão por onde as lojas pagam */
  recebe: Recebe;
  /** plano anual: paga este número de meses e leva 12 */
  anualMeses: number;
  /** atraso: lembrete e pausa (dias depois do vencimento), como nos Termos */
  lembreteDias: number;
  pausaDias: number;
  atualizado?: string;
}

export interface Pagamento {
  /** mês pago, AAAA-MM */
  mes: string;
  valor: number;
  /** dia em que pagou, AAAA-MM-DD */
  pagoEm: string;
  /** número da operação no extrato: o mesmo Pix não dá baixa duas vezes */
  ref?: string;
  /** vencimento que este pagamento quitou (o dia pode mudar depois) */
  vence?: string;
  /** como a ficha estava antes, para desfazer por inteiro; fica no último mês do pagamento */
  antes?: { meses: number; planoId: string; vencimento: number; inicio: string; pausas: number; ciclo?: 'anual'; saida?: string };
}

export interface FichaCliente {
  /** id da loja */
  loja: string;
  responsavel?: string;
  /** CPF ou CNPJ */
  documento?: string;
  telefone?: string;
  cidade?: string;
  planoId: string;
  extras: string[];
  /** valor combinado diferente (preço de fundador, desconto); vazio = soma do plano e extras */
  valorEspecial?: number;
  /** entrou com preço de fundador */
  fundador?: boolean;
  /** paga por mês (padrão) ou por ano */
  ciclo?: 'mensal' | 'anual';
  /** dia do mês em que vence (1 a 28) */
  vencimento: number;
  /** o sistema da loja avisa, entra no essencial e pausa sozinho pelo vencimento (ligado nas lojas novas) */
  automatico?: boolean;
  /** começo da assinatura (AAAA-MM-DD); antes disso é teste */
  inicio: string;
  pagamentos: Pagamento[];
  /** nomes de quem já pagou por esta loja (como aparecem no extrato) */
  pagadores?: string[];
  /** anotações só da Ominis */
  obs: string;
  /** atendimentos: problema, solução e quando (o mais novo primeiro) */
  atendimentos?: Atendimento[];
  /** dia em que a loja saiu (pausada por cancelamento ou atraso); vazio = segue cliente */
  saida?: string;
  /** períodos em que ficou parada e voltou: não geram mensalidade */
  pausas?: { de: string; ate: string }[];
  /** só na tela, nunca gravado: a loja ainda está "em teste" (não contratou) */
  emTeste?: boolean;
  atualizado?: string;
}

/** Cadastro do cliente, escrito pela equipe Orbitei (o que a loja preencheu em Minha loja fica com ela). */
export const CADASTRO = ['responsavel', 'documento', 'telefone', 'cidade'] as const;

export interface Atendimento {
  id: string;
  quando: string;
  problema: string;
  solucao: string;
  /** já resolvido */
  feito: boolean;
}

export const CATALOGO_PADRAO: CatalogoComercial = {
  planos: [
    // o que vem em cada um: src/core/plano.ts (é o que o sistema libera)
    ...PLANOS.map((p) => ({ id: p.id as string, nome: NOME_PACOTE[p.id], preco: PLANOS_NA_TELA[p.id], descricao: p.frase, itens: [...(p.soma ? [p.soma] : []), ...p.itens], ativo: true })),
    // fora de venda: só para fichas antigas não perderem o valor
    { id: 'basico', nome: 'Básico', preco: 4900, descricao: 'Para quem está começando a vender pelo link.', itens: ['Catálogo com link e as cores da loja', 'Pedidos no WhatsApp e no painel', 'Produtos e estoque', '1 pessoa na equipe'], ativo: false },
    { id: 'medio', nome: 'Médio', preco: 8900, descricao: 'Para quem vende todo dia, no balcão e no link.', itens: ['Tudo do Básico', 'PDV e caixa do dia', 'Posta Aí (artes prontas)', 'Cupons, fidelidade e relatórios', 'Até 3 pessoas na equipe'], ativo: false },
  ],
  extras: [
    { id: 'loja', nome: 'Mais uma loja', preco: 3900, cobranca: 'mensal', descricao: 'Outra loja na mesma conta.', ativo: true },
    { id: 'fotos', nome: 'Pacote de fotos (20)', preco: 9700, cobranca: 'unico', descricao: '20 fotos de produto tratadas.', ativo: false },
    { id: 'implantacao', nome: 'Cardápio montado', preco: 14700, cobranca: 'unico', descricao: 'Até 40 itens, ajuste básico das fotos e 1 rodada de correção.', ativo: true },
    { id: 'dominio', nome: 'Domínio próprio', preco: 0, cobranca: 'mensal', descricao: 'Endereço com o nome da loja (valor a combinar).', ativo: true },
  ],
  diasTeste: DIAS_TESTE,
  // sem oferta de lançamento: o Completo custa o mesmo para todos. Para abrir uma, ponha vagas em Administração
  fundador: { desconto: 30, vagas: 0, valor: 7990 },
  canais: CANAIS_PADRAO, recebe: RECEBE_PADRAO, anualMeses: 10,
  lembreteDias: 5,
  pausaDias: 10,
};

/** `termosVersao`: quem aceitou os Termos de 30 dias de teste começa a pagar depois dos 30. */
export function fichaNova(loja: string, criado: string, cat: CatalogoComercial, termosVersao?: string): FichaCliente {
  const plano = cat.planos.find((p) => p.ativo && p.id === 'completo') ?? cat.planos.find((p) => p.ativo) ?? cat.planos[0];
  const inicio = somaDias((criado || new Date().toISOString()).slice(0, 10), termosVersao && criado >= INICIO_PLANOS ? diasDeTeste({ termosVersao }) : cat.diasTeste);
  return { loja, planoId: plano?.id ?? '', extras: [], vencimento: Math.min(28, Number(inicio.slice(8, 10)) || 10), inicio, pagamentos: [], obs: '', ...(criado >= INICIO_PLANOS ? { automatico: true } : {}) };
}

/** O que está gravado na loja não bate com a ficha (a internet caiu no meio de um salvamento)? Só nas lojas com cobrança automática. */
export function lojaDesatualizada(l: { plano: string; pacote?: string; mensalidade?: { vence: string; valor: number } }, f: FichaCliente, cat: CatalogoComercial): boolean {
  if (!f.automatico) return false;
  if (l.plano === 'teste') return f.pagamentos.length > 0;
  if (l.plano === 'pausado') return f.pagamentos.length > 0 && !f.saida;
  const m = mensalidadeDaLoja(f, cat);
  return (!f.saida && l.pacote !== f.planoId && ehPacote(f.planoId)) || m?.vence !== l.mensalidade?.vence || m?.valor !== l.mensalidade?.valor;
}
/** O vencimento em aberto mais antigo (ou o próximo) e o valor, para o sistema da loja avisar. null = sem cobrança automática. */
export function mensalidadeDaLoja(f: FichaCliente, cat: CatalogoComercial): { vence: string; valor: number } | null {
  const valor = valorCobranca(f, cat);
  if (!f.automatico || semContrato(f) || f.saida || valor <= 0) return null;
  const pagos = new Set(f.pagamentos.map((p) => p.mes));
  let mes = f.inicio.slice(0, 7);
  for (let i = 0; i < 480; i++, mes = proximoMes(mes)) {
    const vence = venceEm(mes, f.vencimento);
    if (vence >= f.inicio && !pagos.has(mes) && !parada(f, vence)) return { vence, valor };
  }
  return null;
}
/**
 * Pagou depois de o link pausar sozinho. O mês tem 15 dias já usados: o que falta conta do dia em que pagou,
 * e o vencimento passa para esse dia. Assim o tempo parado não é cobrado e ninguém paga duas vezes seguidas.
 */
export function encerrarPausa(f: FichaCliente, hoje: string): FichaCliente {
  const aberto = f.automatico ? mesesEmAberto(f, hoje)[0] : undefined;
  if (!aberto || somaDias(venceEm(aberto, f.vencimento), DIAS_PAUSA) >= hoje) return f;
  const comeco = somaDias(hoje, -DIAS_PAUSA);
  const vencimento = Math.min(28, Number(comeco.slice(8, 10)));
  return { ...f, vencimento, pausas: [...(f.pausas ?? []), { de: somaDias(`${aberto}-01`, -1), ate: venceEm(comeco.slice(0, 7), vencimento) }].slice(-24) };
}
/** A ficha pronta para receber hoje: quem saiu volta, quem estava em teste começa hoje e o tempo pausado fica de fora. */
export function prontaParaPagar(f0: FichaCliente, hoje: string): FichaCliente {
  // dinheiro de antes da saída não traz o cliente de volta
  if (f0.saida && hoje <= f0.saida) return f0;
  if (!f0.pagamentos.length && (f0.emTeste || f0.saida)) return { ...contratar(voltar(f0, hoje), hoje), emTeste: true };
  if (!f0.saida) return encerrarPausa(f0, hoje);
  const { saida: _s, ...f } = f0;
  // saiu devendo um mês: é ele que paga primeiro
  if (mesesEmAberto(f0, hoje).length) return f0.automatico ? encerrarPausa(f, hoje) : voltar(f0, hoje);
  // voltou com dias já pagos pela frente: eles continuam valendo, e este pagamento é o do mês seguinte
  const ultimo = f.pagamentos.at(-1);
  if (ultimo && venceEm(proximoMes(ultimo.mes), f.vencimento) > hoje) return f;
  // voltou sem dever nada: o mês novo começa hoje, sem sobrar nem faltar dia
  const vencimento = Math.min(28, Number(hoje.slice(8, 10)));
  return { ...f, vencimento, pausas: [...(f.pausas ?? []), { de: somaDias(`${f0.saida.slice(0, 7)}-01`, -1), ate: venceEm(hoje.slice(0, 7), vencimento) }].slice(-24) };
}
/** A loja pagou. É o único caminho: o botão da lista, a ficha e o extrato passam por aqui. */
export function receber(f0: FichaCliente, cat: CatalogoComercial, hoje: string, valor?: number): FichaCliente {
  const f = prontaParaPagar(f0, hoje);
  const r = registrarPagamento(f, mesAPagar(f, hoje, cat), valor ?? valorCobranca(f, cat), hoje);
  const meses = r.pagamentos.length - f0.pagamentos.length;
  const antes = { meses, planoId: f0.planoId, vencimento: f0.vencimento, inicio: f0.inicio, pausas: f0.pausas?.length ?? 0, ...(f0.ciclo === 'anual' ? { ciclo: 'anual' as const } : {}), ...(f0.saida ? { saida: f0.saida } : {}) };
  return { ...r, pagamentos: r.pagamentos.map((p, i) => (i === r.pagamentos.length - 1 ? { ...p, antes } : p)) };
}

// ----------------------------------------------------------------------- contas

export function somaDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
const entreDias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);

/** Mensalidade: valor especial ou plano + extras mensais. */
export function mensalidade(f: FichaCliente, cat: CatalogoComercial): number {
  if (f.valorEspecial != null && f.valorEspecial >= 0) return f.valorEspecial;
  const plano = cat.planos.find((p) => p.id === f.planoId)?.preco ?? 0;
  const extras = f.extras.reduce((s, id) => s + (cat.extras.find((e) => e.id === id && e.cobranca === 'mensal')?.preco ?? 0), 0);
  // ficha com plano antigo segue no desconto em %
  const fechado = f.fundador && cat.fundador.valor != null && ehPacote(f.planoId);
  let v = (fechado && f.planoId === 'completo' ? Math.min(plano, cat.fundador.valor!) : plano) + extras;
  if (f.fundador && !fechado) v = Math.round((v * (100 - cat.fundador.desconto)) / 100);
  // anual: o valor por mês equivalente (paga anualMeses e leva 12)
  if (f.ciclo === 'anual') v = Math.round((v * cat.anualMeses) / 12);
  return v;
}

/** Quanto cobrar de uma vez: a mensalidade, ou o ano inteiro no plano anual. */
export function valorCobranca(f: FichaCliente, cat: CatalogoComercial): number {
  if (f.ciclo !== 'anual') return mensalidade(f, cat);
  // o ano sai do preço cheio do mês, igual ao que a loja vê em Planos (sem centavos perdidos na divisão por 12)
  return f.valorEspecial != null && f.valorEspecial >= 0 ? f.valorEspecial * 12 : mensalidade({ ...f, ciclo: undefined }, cat) * cat.anualMeses;
}

/** O que a tela Planos das lojas mostra, tirado dos planos à venda. null = falta algum dos três. */
export function planosParaLojas(cat: CatalogoComercial, fichas: FichaCliente[]): PlanosNaTela | null {
  const de = (id: string) => cat.planos.find((p) => p.id === id && p.ativo && p.preco > 0)?.preco;
  const entrada = de('entrada'), plus = de('plus'), completo = de('completo');
  if (!entrada || !plus || !completo) return null;
  const vagas = Math.max(0, cat.fundador.vagas - fundadoresUsados(fichas));
  const primeiros = cat.fundador.valor;
  const pagar = recebePublico(cat.recebe, precosDoCartao(cat));
  return { entrada, plus, completo, ...(primeiros && primeiros < completo && vagas ? { primeiros, vagas } : {}), ...(cat.anualMeses < 12 ? { anual: cat.anualMeses } : {}), ...(canaisPublicos(cat.canais).suporte ? { zap: canaisPublicos(cat.canais).suporte } : {}), ...pagar };
}
/** O preço por mês que cada link de cartão tem que cobrar. */
export function precosDoCartao(cat: CatalogoComercial): Partial<Record<CartaoId, number>> {
  const de = (id: string) => cat.planos.find((p) => p.id === id && p.ativo && p.preco > 0)?.preco;
  return { entrada: de('entrada'), plus: de('plus'), completo: de('completo'), ...(cat.fundador.vagas > 0 && cat.fundador.valor && cat.fundador.valor < (de('completo') ?? 0) ? { primeiros: cat.fundador.valor } : {}) };
}
/** Mensagem de cobrança com o valor desta loja e o Pix copia e cola. null = o Pix do Orbitei ainda não está pronto. */
export function textoCobranca(f: FichaCliente, cat: CatalogoComercial, vence: string): string | null {
  const valor = valorCobranca(f, cat);
  const pix = pixDaAssinatura(cat.recebe.pix, valor, f.loja);
  if (!pix) return null;
  const v = `R$ ${(valor / 100).toFixed(2).replace('.', ',')}`;
  return `Oi! ${f.ciclo === 'anual' ? 'O plano anual' : 'A mensalidade'} do Orbitei é ${v}, com vencimento em ${vence.slice(8, 10)}/${vence.slice(5, 7)}.\n\nPix copia e cola:\n${pix}\n\nSe já pagou, desconsidere. Obrigado!`;
}
/** Os três planos novos num catálogo salvo antes deles; os antigos saem de venda. */
export const comPlanosNovos = (c: CatalogoComercial): CatalogoComercial => ({
  ...c,
  planos: [...CATALOGO_PADRAO.planos.filter((p) => p.ativo), ...c.planos.filter((p) => !ehPacote(p.id)).map((p) => ({ ...p, ativo: false }))],
  fundador: { ...CATALOGO_PADRAO.fundador },
  diasTeste: CATALOGO_PADRAO.diasTeste,
});

/** Quantas lojas já usam o preço de fundador. */
export const fundadoresUsados = (fichas: FichaCliente[]) => fichas.filter((f) => f.fundador).length;

/** Cobranças únicas da ficha (fotos, implantação). */
export const cobrancasUnicas = (f: FichaCliente, cat: CatalogoComercial) => f.extras.reduce((s, id) => s + (cat.extras.find((e) => e.id === id && e.cobranca === 'unico')?.preco ?? 0), 0);

/** Vencimento do mês (AAAA-MM-DD). */
export const venceEm = (mes: string, dia: number) => `${mes}-${String(Math.min(28, Math.max(1, dia))).padStart(2, '0')}`;

export type Situacao =
  | { tipo: 'teste'; faltam: number }
  | { tipo: 'decidir'; dias: number }
  | { tipo: 'em-dia'; proximo: string }
  | { tipo: 'vence-logo'; vence: string; faltam: number }
  | { tipo: 'atrasado'; vence: string; dias: number; /** mensalidades em aberto */ meses: number; acao: 'aguardar' | 'lembrar' | 'pausar' };

/** O vencimento caiu num período em que a loja estava parada (ou depois de sair)? */
const parada = (f: FichaCliente, v: string) => (!!f.saida && v > f.saida) || !!f.pausas?.some((p) => v > p.de && v < p.ate);
/** Teste que ninguém contratou: não vira receita nem atraso. */
export const semContrato = (f: FichaCliente) => !!f.emTeste && !f.pagamentos.length;
/** A loja voltou depois de parada: o período fica guardado e não é cobrado. */
export function voltar(f: FichaCliente, hoje: string): FichaCliente {
  if (!f.saida) return f;
  const { saida, ...resto } = f;
  return { ...resto, pausas: [...(f.pausas ?? []), { de: saida, ate: hoje }].slice(-24) };
}
/** Contratou depois de o teste acabar: a assinatura começa no dia em que decidiu. */
export const contratar = (f: FichaCliente, hoje: string): FichaCliente =>
  f.pagamentos.length || hoje <= f.inicio ? f : { ...f, inicio: hoje, vencimento: Math.min(28, Number(hoje.slice(8, 10)) || 10) };

/**
 * Quanto vence neste mês: a mensalidade, ou o ano inteiro no mês em que o plano anual renova
 * (os outros 11 meses não têm nada a receber).
 */
export function aReceber(f: FichaCliente, cat: CatalogoComercial, mes: string): number {
  const v = venceEm(mes, f.vencimento);
  if (semContrato(f) || v < f.inicio || parada(f, v)) return 0;
  if (f.ciclo !== 'anual') return mensalidade(f, cat);
  const pago = f.pagamentos.find((p) => p.mes === mes);
  const antes = f.pagamentos.find((p) => p.mes === somaMeses(mes, -1));
  if (pago) return antes?.pagoEm === pago.pagoEm ? 0 : f.pagamentos.filter((p) => p.pagoEm === pago.pagoEm).reduce((a, p) => a + p.valor, 0);
  return antes || venceEm(somaMeses(mes, -1), f.vencimento) < f.inicio ? valorCobranca(f, cat) : 0;
}
/** Dinheiro que entrou no mês, pela data em que foi pago. */
export const entrou = (f: FichaCliente, mes: string) => f.pagamentos.filter((p) => p.pagoEm.slice(0, 7) === mes).reduce((a, p) => a + p.valor, 0);

/** Meses com vencimento já passado (desde o começo da assinatura) que não foram pagos, do mais antigo ao mais novo. */
export function mesesEmAberto(f: FichaCliente, hoje: string): string[] {
  const pagos = new Set(f.pagamentos.map((p) => p.mes));
  const abertos: string[] = [];
  if (semContrato(f)) return abertos;
  let mes = f.inicio.slice(0, 7);
  for (let i = 0; i < 240 && venceEm(mes, f.vencimento) < hoje; i++, mes = proximoMes(mes)) {
    const v = venceEm(mes, f.vencimento);
    // loja que saiu ou ficou parada não acumula dívida desse tempo
    if (v >= f.inicio && !pagos.has(mes) && !parada(f, v)) abertos.push(mes);
    // no automático o link pausa antes do mês seguinte: só um mês fica em aberto
    if (f.automatico && abertos.length) break;
  }
  return abertos;
}

/**
 * Situação do pagamento hoje. O atraso conta do vencimento em aberto MAIS ANTIGO: pagar só o mês novo
 * não esconde os que ficaram para trás.
 */
export function situacao(f: FichaCliente, hoje: string, cat: Pick<CatalogoComercial, 'lembreteDias' | 'pausaDias'>): Situacao {
  if (hoje < f.inicio) return { tipo: 'teste', faltam: entreDias(hoje, f.inicio) };
  if (semContrato(f)) return { tipo: 'decidir', dias: entreDias(f.inicio, hoje) };
  const abertos = mesesEmAberto(f, hoje);
  if (abertos.length) {
    const vence = venceEm(abertos[0], f.vencimento);
    const dias = entreDias(vence, hoje);
    return { tipo: 'atrasado', vence, dias, meses: abertos.length, acao: dias >= cat.pausaDias ? 'pausar' : dias >= cat.lembreteDias ? 'lembrar' : 'aguardar' };
  }
  const mes = hoje.slice(0, 7);
  // no próprio dia ainda é "vence hoje"; mês já pago (ou o ano inteiro) passa para o próximo em aberto
  let proxMes = hoje > venceEm(mes, f.vencimento) ? proximoMes(mes) : mes;
  const pagos = new Set(f.pagamentos.map((p) => p.mes));
  while (pagos.has(proxMes)) proxMes = proximoMes(proxMes);
  const proximo = venceEm(proxMes, f.vencimento);
  const faltam = entreDias(hoje, proximo);
  if (faltam <= 3) return { tipo: 'vence-logo', vence: proximo, faltam };
  return { tipo: 'em-dia', proximo };
}
function proximoMes(mes: string) {
  const [a, m] = mes.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

/** Mês que o botão "Registrar pagamento" marca: o atrasado, senão o próximo vencimento. */
export function mesAPagar(f: FichaCliente, hoje: string, cat: Pick<CatalogoComercial, 'lembreteDias' | 'pausaDias'>): string {
  const s = situacao(f, hoje, cat);
  if (s.tipo === 'atrasado') return s.vence.slice(0, 7);
  if (s.tipo === 'vence-logo') return s.vence.slice(0, 7);
  if (s.tipo === 'em-dia') return s.proximo.slice(0, 7);
  // teste que acabou: o primeiro mês é o de hoje
  if (s.tipo === 'decidir') return hoje.slice(0, 7);
  // pagou ainda no teste: conta do fim do teste em diante, sem repetir mês
  let mes = f.inicio.slice(0, 7);
  const pagos = new Set(f.pagamentos.map((p) => p.mes));
  while (pagos.has(mes)) mes = proximoMes(mes);
  return mes;
}

/** Registra o pagamento do mês; no plano anual, marca os 12 meses a partir dele (o valor fica dividido por mês). */
export function registrarPagamento(f: FichaCliente, mes: string, valor: number, hoje: string): FichaCliente {
  const meses = f.ciclo === 'anual' ? Array.from({ length: 12 }, (_, i) => somaMeses(mes, i)) : [mes];
  // os centavos que sobram da divisão ficam nos primeiros meses: a soma é o que entrou
  const porMes = Math.floor(valor / meses.length);
  const sobra = valor - porMes * meses.length;
  const resto = f.pagamentos.filter((p) => !meses.includes(p.mes));
  return { ...f, pagamentos: [...resto, ...meses.map((m, k) => ({ mes: m, valor: k < sobra ? porMes + 1 : porMes, pagoEm: hoje, vence: venceEm(m, f.vencimento) }))].sort((a, b) => a.mes.localeCompare(b.mes)) };
}
function somaMeses(mes: string, n: number) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** Desfaz o último pagamento registrado (no anual, os 12 meses dele). */
export function desfazerUltimo(f: FichaCliente): FichaCliente {
  const u = f.pagamentos.at(-1);
  if (!u) return f;
  if (u.antes) {
    // volta tudo o que o pagamento mudou: plano, vencimento, pausa e saída
    const a = u.antes;
    const { ciclo: _c, saida: _s, pausas, ...resto } = f;
    const p = pausas?.slice(0, a.pausas);
    return { ...resto, planoId: a.planoId, vencimento: a.vencimento, inicio: a.inicio, ...(a.ciclo ? { ciclo: a.ciclo } : {}), ...(a.saida ? { saida: a.saida } : {}), ...(p?.length ? { pausas: p } : {}), pagamentos: f.pagamentos.slice(0, -a.meses) };
  }
  const so = f.pagamentos.filter((p) => p.pagoEm === u.pagoEm && p.ref === u.ref);
  const tira = new Set((f.ciclo === 'anual' ? so.slice(-12) : [u]).map((p) => p.mes));
  return { ...f, pagamentos: f.pagamentos.filter((p) => !tira.has(p.mes)) };
}
export const desfazerPagamento = (f: FichaCliente, mes: string): FichaCliente => ({ ...f, pagamentos: f.pagamentos.filter((p) => p.mes !== mes) });

/** Pontualidade: quantos pagamentos caíram até o dia do vencimento. */
export function pontualidade(f: FichaCliente): { total: number; emDia: number } {
  const emDia = f.pagamentos.filter((p) => p.pagoEm <= (p.vence ?? venceEm(p.mes, f.vencimento))).length;
  return { total: f.pagamentos.length, emDia };
}

/** Números do topo: o que vence e o que entrou no mês (as mesmas contas do gráfico), e quantas lojas em cada situação. */
export function resumoMes(fichas: FichaCliente[], cat: CatalogoComercial, hoje: string) {
  const mes = hoje.slice(0, 7);
  let previsto = 0, recebido = 0;
  const conta = { teste: 0, decidir: 0, 'em-dia': 0, 'vence-logo': 0, atrasado: 0 };
  for (const f of fichas) {
    const s = situacao(f, hoje, cat);
    conta[s.tipo]++;
    previsto += aReceber(f, cat, mes);
    recebido += entrou(f, mes);
  }
  return { previsto, recebido, conta };
}

// ----------------------------------------------------------------------- validação (vindo da nuvem)

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const txt = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const cents = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(Math.min(v, 100_000_00)) : d);
const dataOk = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

export function catalogoDe(raw: unknown): CatalogoComercial {
  if (!isObj(raw)) return CATALOGO_PADRAO;
  const planos = Array.isArray(raw.planos)
    ? raw.planos.filter(isObj).slice(0, 12).map((p) => ({ id: txt(p.id, 40) || newId(), nome: txt(p.nome, 40) || 'Plano', preco: cents(p.preco), descricao: txt(p.descricao, 160), itens: Array.isArray(p.itens) ? p.itens.filter((x): x is string => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 80)) : [], ativo: p.ativo !== false }))
    : CATALOGO_PADRAO.planos;
  const extras = Array.isArray(raw.extras)
    ? raw.extras.filter(isObj).slice(0, 30).map((e) => ({ id: txt(e.id, 40) || newId(), nome: txt(e.nome, 50) || 'Pacote', preco: cents(e.preco), cobranca: e.cobranca === 'unico' ? ('unico' as const) : ('mensal' as const), descricao: txt(e.descricao, 160), ativo: e.ativo !== false }))
    : CATALOGO_PADRAO.extras;
  const dia = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 90 ? Math.round(v) : d);
  const fu = isObj(raw.fundador) ? raw.fundador : {};
  const fundador = { desconto: typeof fu.desconto === 'number' && fu.desconto >= 0 && fu.desconto <= 90 ? Math.round(fu.desconto) : 30, vagas: typeof fu.vagas === 'number' && fu.vagas >= 0 && fu.vagas <= 1000 ? Math.round(fu.vagas) : 20, ...(typeof fu.valor === 'number' && fu.valor > 0 ? { valor: cents(fu.valor) } : {}) };
  const anualMeses = typeof raw.anualMeses === 'number' && raw.anualMeses >= 1 && raw.anualMeses <= 12 ? Math.round(raw.anualMeses) : 10;
  return { planos, extras, fundador, anualMeses, diasTeste: dia(raw.diasTeste, 14), lembreteDias: dia(raw.lembreteDias, 5), pausaDias: dia(raw.pausaDias, 10), recebe: recebeDe(raw.recebe), canais: raw.canais ? canaisDe(raw.canais) : canaisDe({ suporte: { zap: txt(raw.zap, 20), ligado: !!txt(raw.zap, 20) } }), ...(typeof raw.atualizado === 'string' ? { atualizado: raw.atualizado } : {}) };
}

function antesDe(a: unknown): Pick<Pagamento, 'antes'> {
  if (!isObj(a) || typeof a.meses !== 'number' || a.meses < 1 || a.meses > 12 || typeof a.vencimento !== 'number' || !dataOk(a.inicio)) return {};
  return { antes: { meses: a.meses, planoId: txt(a.planoId, 40), vencimento: a.vencimento, inicio: dataOk(a.inicio), pausas: typeof a.pausas === 'number' ? a.pausas : 0, ...(a.ciclo === 'anual' ? { ciclo: 'anual' as const } : {}), ...(dataOk(a.saida) ? { saida: dataOk(a.saida) } : {}) } };
}
export function fichaDe(loja: string, raw: unknown): FichaCliente | null {
  if (!isObj(raw)) return null;
  const venc = typeof raw.vencimento === 'number' ? Math.min(28, Math.max(1, Math.round(raw.vencimento))) : 10;
  const pagamentos = Array.isArray(raw.pagamentos)
    ? raw.pagamentos.filter(isObj).flatMap((p) => (typeof p.mes === 'string' && /^\d{4}-\d{2}$/.test(p.mes) && dataOk(p.pagoEm) ? [{ mes: p.mes, valor: cents(p.valor), pagoEm: dataOk(p.pagoEm), ...(typeof p.ref === 'string' && p.ref ? { ref: p.ref.slice(0, 80) } : {}), ...(dataOk(p.vence) ? { vence: dataOk(p.vence) } : {}), ...antesDe(p.antes) }] : [])).slice(-120)
    : [];
  return {
    loja,
    planoId: txt(raw.planoId, 40),
    extras: Array.isArray(raw.extras) ? raw.extras.filter((x): x is string => typeof x === 'string').slice(0, 30) : [],
    ...(typeof raw.valorEspecial === 'number' && raw.valorEspecial >= 0 ? { valorEspecial: cents(raw.valorEspecial) } : {}),
    vencimento: venc,
    ...(raw.fundador === true ? { fundador: true } : {}),
    ...(raw.automatico === true ? { automatico: true } : {}),
    ...(raw.ciclo === 'anual' ? { ciclo: 'anual' as const } : {}),
    inicio: dataOk(raw.inicio) || '2026-01-01',
    pagamentos,
    ...(Array.isArray(raw.pagadores) && raw.pagadores.length ? { pagadores: raw.pagadores.filter((x): x is string => typeof x === 'string').slice(-6).map((x) => x.slice(0, 80)) } : {}),
    ...Object.fromEntries(CADASTRO.flatMap((k) => (txt(raw[k], 80).trim() ? [[k, txt(raw[k], 80).trim()]] : []))),
    obs: txt(raw.obs, 2000),
    ...(Array.isArray(raw.atendimentos)
      ? {
          atendimentos: raw.atendimentos
            .filter(isObj)
            .slice(0, 200)
            .map((a) => ({ id: txt(a.id, 40) || newId(), quando: dataOk(a.quando) || '2026-01-01', problema: txt(a.problema, 500), solucao: txt(a.solucao, 1000), feito: a.feito === true })),
        }
      : {}),
    ...(Array.isArray(raw.pausas) && raw.pausas.length ? { pausas: raw.pausas.filter(isObj).flatMap((p) => (dataOk(p.de) && dataOk(p.ate) ? [{ de: dataOk(p.de), ate: dataOk(p.ate) }] : [])).slice(-24) } : {}),
    ...(dataOk(raw.saida) ? { saida: dataOk(raw.saida) } : {}),
    ...(typeof raw.atualizado === 'string' ? { atualizado: raw.atualizado } : {}),
  };
}

// ----------------------------------------------------------------------- séries para o painel

/** Últimos `n` meses (AAAA-MM), do mais antigo ao atual. */
export function ultimosMeses(hoje: string, n: number): string[] {
  const [a, m] = hoje.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/**
 * A receber x entrou, por mês. A receber: o que vencia naquele mês. Entrou: o dinheiro pela data do pagamento.
 */
export function serieMeses(fichas: FichaCliente[], cat: CatalogoComercial, hoje: string, n = 6): { mes: string; previsto: number; recebido: number }[] {
  return ultimosMeses(hoje, n).map((mes) => {
    let previsto = 0, recebido = 0;
    for (const f of fichas) {
      // loja que saiu conta até o mês da saída; o que ela pagou continua no que entrou
      previsto += aReceber(f, cat, mes);
      recebido += entrou(f, mes);
    }
    return { mes, previsto, recebido };
  });
}

/** Variação em % (null quando não dá para comparar). */
export const variacao = (agora: number, antes: number): number | null => (antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null);

/** Lojas que vencem nos próximos `dias` dias (sem pagamento daquele mês), em ordem de data. */
export function vencendo(fichas: FichaCliente[], hoje: string, cat: Pick<CatalogoComercial, 'lembreteDias' | 'pausaDias'>, dias = 7): { ficha: FichaCliente; vence: string; faltam: number }[] {
  return fichas
    .flatMap((f) => {
      const s = situacao(f, hoje, cat);
      const vence = s.tipo === 'em-dia' ? s.proximo : s.tipo === 'vence-logo' ? s.vence : '';
      if (!vence) return [];
      const faltam = Math.round((Date.parse(vence) - Date.parse(hoje)) / 86400000);
      return faltam <= dias && !f.pagamentos.some((p) => p.mes === vence.slice(0, 7)) ? [{ ficha: f, vence, faltam }] : [];
    })
    .sort((a, b) => a.vence.localeCompare(b.vence));
}

// ----------------------------------------------------------------------- crescimento

/**
 * Crescimento do mês: lojas que entraram (criadas no mês), que fizeram o primeiro pagamento no mês,
 * que saíram (só as que pagavam) e a receita mensal dividida em antigas, novas e perdidas.
 * Teste que desistiu não é cancelamento nem receita perdida.
 */
export function crescimento(lojas: { id: string; criado: string }[], fichas: Record<string, FichaCliente>, cat: CatalogoComercial, hoje: string) {
  const mes = hoje.slice(0, 7);
  const ficha = (l: { id: string; criado: string }) => fichas[l.id] ?? fichaNova(l.id, l.criado, cat);
  let entraram = 0, viraramClientes = 0, sairam = 0, mrrNovo = 0, mrrAntigo = 0, mrrPerdido = 0, ativasInicio = 0;
  for (const l of lojas) {
    const f = ficha(l);
    if ((l.criado ?? '').slice(0, 7) === mes) entraram++;
    if (!f.pagamentos.length) continue;
    const primeiro = f.pagamentos.reduce((a, p) => (p.pagoEm < a ? p.pagoEm : a), f.pagamentos[0].pagoEm);
    const v = mensalidade(f, cat);
    const segue = !f.saida || f.saida > hoje;
    if (primeiro.slice(0, 7) === mes) {
      viraramClientes++;
      if (segue) mrrNovo += v;
    } else if (segue) mrrAntigo += v;
    if (f.saida?.slice(0, 7) === mes) {
      sairam++;
      mrrPerdido += v;
    }
    if (primeiro < `${mes}-01` && (!f.saida || f.saida >= `${mes}-01`)) ativasInicio++;
  }
  // quem começou a pagar e saiu no mesmo mês também conta na base, senão passaria de 100%
  const base = Math.max(ativasInicio, sairam);
  return { entraram, viraramClientes, sairam, mrrNovo, mrrAntigo, mrrPerdido, churn: base ? Math.round((sairam / base) * 1000) / 10 : null };
}

/** Lista de lojas em CSV (abre no Excel e no Google Planilhas; separador ; e acentos certos). */
export function csvLojas(linhas: Record<string, string | number>[]): string {
  if (!linhas.length) return '';
  const cab = Object.keys(linhas[0]);
  const cel = (v: string | number) => {
    const t = String(v ?? '');
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + [cab.join(';'), ...linhas.map((l) => cab.map((c) => cel(l[c])).join(';'))].join('\r\n');
}

/** Mensagem de cobrança para o WhatsApp do dono da loja. `meses` > 1: há mais de uma mensalidade em aberto. */
export function mensagemCobranca(nomeLoja: string, valor: number, vence: string, dias: number, opc: { anual?: boolean; meses?: number } = {}): string {
  const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const d = vence.split('-').reverse().join('/');
  const meses = opc.anual ? 1 : Math.max(1, opc.meses ?? 1);
  const oQue = opc.anual ? 'anuidade' : 'mensalidade';
  if (dias > 0 && meses > 1) return `Oi! Aqui é do Orbitei. A ${nomeLoja} tem ${meses} mensalidades em aberto, a primeira de ${d}: total de ${brl(valor * meses)}. Consegue acertar hoje? Se já pagou, me manda o comprovante, por favor.`;
  return dias > 0
    ? `Oi! Aqui é do Orbitei. A ${oQue} da ${nomeLoja} (${brl(valor)}) venceu em ${d}. Consegue acertar hoje? Se já pagou, me manda o comprovante, por favor.`
    : `Oi! Aqui é do Orbitei. Passando para lembrar que a ${oQue} da ${nomeLoja} (${brl(valor)}) vence em ${d}.`;
}
