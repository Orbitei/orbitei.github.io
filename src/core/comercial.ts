/**
 * Painel da Ominis: planos, pacotes (extras) e a ficha comercial de cada loja.
 * Tudo editável pela Ominis. Lógica pura, sem React nem Firebase, para poder testar.
 * Valores em centavos.
 */
import { newId } from './normalize';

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
  fundador: { desconto: number; vagas: number };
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
}

export interface FichaCliente {
  /** id da loja */
  loja: string;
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
  /** começo da assinatura (AAAA-MM-DD); antes disso é teste */
  inicio: string;
  pagamentos: Pagamento[];
  /** anotações só da Ominis */
  obs: string;
  /** atendimentos: problema, solução e quando (o mais novo primeiro) */
  atendimentos?: Atendimento[];
  /** dia em que a loja saiu (pausada por cancelamento ou atraso); vazio = segue cliente */
  saida?: string;
  atualizado?: string;
}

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
    { id: 'basico', nome: 'Básico', preco: 4900, descricao: 'Para quem está começando a vender pelo link.', itens: ['Catálogo com link e as cores da loja', 'Pedidos no WhatsApp e no painel', 'Produtos e estoque', '1 pessoa na equipe'], ativo: true },
    { id: 'medio', nome: 'Médio', preco: 8900, descricao: 'Para quem vende todo dia, no balcão e no link.', itens: ['Tudo do Básico', 'PDV e caixa do dia', 'Posta Aí (artes prontas)', 'Cupons, fidelidade e relatórios', 'Até 3 pessoas na equipe'], ativo: true },
    { id: 'completo', nome: 'Completo', preco: 14900, descricao: 'A loja inteira no Orbitei.', itens: ['Tudo do Médio', 'Ficha técnica e precificação', 'Lotes, validade e etiquetas', 'Automação (avisos para outros sistemas)', 'Equipe sem limite', 'Suporte prioritário'], ativo: true },
  ],
  extras: [
    { id: 'loja', nome: 'Mais uma loja', preco: 3900, cobranca: 'mensal', descricao: 'Outra loja na mesma conta.', ativo: true },
    { id: 'fotos', nome: 'Pacote de fotos (20)', preco: 9700, cobranca: 'unico', descricao: '20 fotos de produto tratadas.', ativo: true },
    { id: 'implantacao', nome: 'Implantação', preco: 14700, cobranca: 'unico', descricao: 'A equipe Orbitei cadastra tudo para a loja.', ativo: true },
    { id: 'dominio', nome: 'Domínio próprio', preco: 0, cobranca: 'mensal', descricao: 'Endereço com o nome da loja (valor a combinar).', ativo: true },
  ],
  diasTeste: 14,
  fundador: { desconto: 30, vagas: 20 },
  anualMeses: 10,
  lembreteDias: 5,
  pausaDias: 10,
};

export function fichaNova(loja: string, criado: string, cat: CatalogoComercial): FichaCliente {
  const plano = cat.planos.find((p) => p.ativo && p.id === 'medio') ?? cat.planos.find((p) => p.ativo) ?? cat.planos[0];
  const inicio = somaDias((criado || new Date().toISOString()).slice(0, 10), cat.diasTeste);
  return { loja, planoId: plano?.id ?? '', extras: [], vencimento: Math.min(28, Number(inicio.slice(8, 10)) || 10), inicio, pagamentos: [], obs: '' };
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
  let v = plano + extras;
  if (f.fundador) v = Math.round((v * (100 - cat.fundador.desconto)) / 100);
  // anual: o valor por mês equivalente (paga anualMeses e leva 12)
  if (f.ciclo === 'anual') v = Math.round((v * cat.anualMeses) / 12);
  return v;
}

/** Quanto cobrar de uma vez: a mensalidade, ou o ano inteiro no plano anual. */
export const valorCobranca = (f: FichaCliente, cat: CatalogoComercial) => (f.ciclo === 'anual' ? mensalidade(f, cat) * 12 : mensalidade(f, cat));

/** Quantas lojas já usam o preço de fundador. */
export const fundadoresUsados = (fichas: FichaCliente[]) => fichas.filter((f) => f.fundador).length;

/** Cobranças únicas da ficha (fotos, implantação). */
export const cobrancasUnicas = (f: FichaCliente, cat: CatalogoComercial) => f.extras.reduce((s, id) => s + (cat.extras.find((e) => e.id === id && e.cobranca === 'unico')?.preco ?? 0), 0);

/** Vencimento do mês (AAAA-MM-DD). */
export const venceEm = (mes: string, dia: number) => `${mes}-${String(Math.min(28, Math.max(1, dia))).padStart(2, '0')}`;
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};

export type Situacao =
  | { tipo: 'teste'; faltam: number }
  | { tipo: 'em-dia'; proximo: string }
  | { tipo: 'vence-logo'; vence: string; faltam: number }
  | { tipo: 'atrasado'; vence: string; dias: number; acao: 'aguardar' | 'lembrar' | 'pausar' };

/**
 * Situação do pagamento hoje. Olha o último vencimento que já passou (ou o deste mês):
 * se esse mês está pago, está em dia; senão conta os dias de atraso.
 */
export function situacao(f: FichaCliente, hoje: string, cat: Pick<CatalogoComercial, 'lembreteDias' | 'pausaDias'>): Situacao {
  if (hoje < f.inicio) return { tipo: 'teste', faltam: entreDias(hoje, f.inicio) };
  const pago = (mes: string) => f.pagamentos.some((p) => p.mes === mes);
  const mes = hoje.slice(0, 7);
  const venceMes = venceEm(mes, f.vencimento);
  // vencimento que vale agora: o deste mês se já chegou, senão o do mês passado (se a assinatura já tinha começado)
  const mesConta = hoje >= venceMes ? mes : mesAnterior(mes);
  const vence = venceEm(mesConta, f.vencimento);
  if (vence >= f.inicio && !pago(mesConta)) {
    const dias = entreDias(vence, hoje);
    return { tipo: 'atrasado', vence, dias, acao: dias >= cat.pausaDias ? 'pausar' : dias >= cat.lembreteDias ? 'lembrar' : 'aguardar' };
  }
  const proxMes = mesConta === mes ? proximoMes(mes) : mes;
  const proximo = venceEm(proxMes, f.vencimento);
  const faltam = entreDias(hoje, proximo);
  if (faltam <= 3 && !pago(proxMes)) return { tipo: 'vence-logo', vence: proximo, faltam };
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
  return f.inicio.slice(0, 7);
}

/** Registra o pagamento do mês; no plano anual, marca os 12 meses a partir dele (o valor fica dividido por mês). */
export function registrarPagamento(f: FichaCliente, mes: string, valor: number, hoje: string): FichaCliente {
  const meses = f.ciclo === 'anual' ? Array.from({ length: 12 }, (_, i) => somaMeses(mes, i)) : [mes];
  const porMes = f.ciclo === 'anual' ? Math.round(valor / 12) : valor;
  const resto = f.pagamentos.filter((p) => !meses.includes(p.mes));
  return { ...f, pagamentos: [...resto, ...meses.map((m) => ({ mes: m, valor: porMes, pagoEm: hoje }))].sort((a, b) => a.mes.localeCompare(b.mes)) };
}
function somaMeses(mes: string, n: number) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export const desfazerPagamento = (f: FichaCliente, mes: string): FichaCliente => ({ ...f, pagamentos: f.pagamentos.filter((p) => p.mes !== mes) });

/** Pontualidade: quantos pagamentos caíram até o dia do vencimento. */
export function pontualidade(f: FichaCliente): { total: number; emDia: number } {
  const emDia = f.pagamentos.filter((p) => p.pagoEm <= venceEm(p.mes, f.vencimento)).length;
  return { total: f.pagamentos.length, emDia };
}

/** Números do topo: previsto e recebido no mês, e quantas lojas em cada situação. */
export function resumoMes(fichas: FichaCliente[], cat: CatalogoComercial, hoje: string) {
  const mes = hoje.slice(0, 7);
  let previsto = 0, recebido = 0;
  const conta = { teste: 0, 'em-dia': 0, 'vence-logo': 0, atrasado: 0 };
  for (const f of fichas) {
    const s = situacao(f, hoje, cat);
    conta[s.tipo]++;
    if (s.tipo !== 'teste') previsto += mensalidade(f, cat);
    recebido += f.pagamentos.filter((p) => p.pagoEm.slice(0, 7) === mes).reduce((a, p) => a + p.valor, 0);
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
  const fundador = { desconto: typeof fu.desconto === 'number' && fu.desconto >= 0 && fu.desconto <= 90 ? Math.round(fu.desconto) : 30, vagas: typeof fu.vagas === 'number' && fu.vagas >= 0 && fu.vagas <= 1000 ? Math.round(fu.vagas) : 20 };
  const anualMeses = typeof raw.anualMeses === 'number' && raw.anualMeses >= 1 && raw.anualMeses <= 12 ? Math.round(raw.anualMeses) : 10;
  return { planos, extras, fundador, anualMeses, diasTeste: dia(raw.diasTeste, 14), lembreteDias: dia(raw.lembreteDias, 5), pausaDias: dia(raw.pausaDias, 10), ...(typeof raw.atualizado === 'string' ? { atualizado: raw.atualizado } : {}) };
}

export function fichaDe(loja: string, raw: unknown): FichaCliente | null {
  if (!isObj(raw)) return null;
  const venc = typeof raw.vencimento === 'number' ? Math.min(28, Math.max(1, Math.round(raw.vencimento))) : 10;
  const pagamentos = Array.isArray(raw.pagamentos)
    ? raw.pagamentos.filter(isObj).flatMap((p) => (typeof p.mes === 'string' && /^\d{4}-\d{2}$/.test(p.mes) && dataOk(p.pagoEm) ? [{ mes: p.mes, valor: cents(p.valor), pagoEm: dataOk(p.pagoEm) }] : [])).slice(-120)
    : [];
  return {
    loja,
    planoId: txt(raw.planoId, 40),
    extras: Array.isArray(raw.extras) ? raw.extras.filter((x): x is string => typeof x === 'string').slice(0, 30) : [],
    ...(typeof raw.valorEspecial === 'number' && raw.valorEspecial >= 0 ? { valorEspecial: cents(raw.valorEspecial) } : {}),
    vencimento: venc,
    ...(raw.fundador === true ? { fundador: true } : {}),
    ...(raw.ciclo === 'anual' ? { ciclo: 'anual' as const } : {}),
    inicio: dataOk(raw.inicio) || '2026-01-01',
    pagamentos,
    obs: txt(raw.obs, 2000),
    ...(Array.isArray(raw.atendimentos)
      ? {
          atendimentos: raw.atendimentos
            .filter(isObj)
            .slice(0, 200)
            .map((a) => ({ id: txt(a.id, 40) || newId(), quando: dataOk(a.quando) || '2026-01-01', problema: txt(a.problema, 500), solucao: txt(a.solucao, 1000), feito: a.feito === true })),
        }
      : {}),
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
 * Previsto x recebido por mês (competência). Previsto: mensalidade de hoje de cada loja
 * que já tinha passado do teste naquele vencimento. Recebido: pagamentos daquele mês.
 */
export function serieMeses(fichas: FichaCliente[], cat: CatalogoComercial, hoje: string, n = 6): { mes: string; previsto: number; recebido: number }[] {
  return ultimosMeses(hoje, n).map((mes) => {
    let previsto = 0, recebido = 0;
    for (const f of fichas) {
      if (venceEm(mes, f.vencimento) >= f.inicio) previsto += mensalidade(f, cat);
      recebido += f.pagamentos.filter((p) => p.mes === mes).reduce((s, p) => s + p.valor, 0);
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
 * Crescimento do mês: lojas que entraram (criadas no mês), que começaram a pagar (fim do teste no mês),
 * que saíram (saída no mês) e a receita mensal dividida em antigas, novas e perdidas.
 */
export function crescimento(lojas: { id: string; criado: string }[], fichas: Record<string, FichaCliente>, cat: CatalogoComercial, hoje: string) {
  const mes = hoje.slice(0, 7);
  const ficha = (l: { id: string; criado: string }) => fichas[l.id] ?? fichaNova(l.id, l.criado, cat);
  let entraram = 0, viraramClientes = 0, sairam = 0, mrrNovo = 0, mrrAntigo = 0, mrrPerdido = 0, ativasInicio = 0;
  for (const l of lojas) {
    const f = ficha(l);
    if ((l.criado ?? '').slice(0, 7) === mes) entraram++;
    const v = mensalidade(f, cat);
    const saiuNoMes = f.saida?.slice(0, 7) === mes;
    const pagante = f.inicio <= hoje && (!f.saida || f.saida > hoje);
    if (f.inicio.slice(0, 7) === mes && pagante) {
      viraramClientes++;
      mrrNovo += v;
    } else if (pagante) mrrAntigo += v;
    if (saiuNoMes) {
      sairam++;
      mrrPerdido += v;
    }
    if (f.inicio < `${mes}-01` && (!f.saida || f.saida >= `${mes}-01`)) ativasInicio++;
  }
  return { entraram, viraramClientes, sairam, mrrNovo, mrrAntigo, mrrPerdido, churn: ativasInicio ? Math.round((sairam / ativasInicio) * 1000) / 10 : null };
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

/** Mensagem de cobrança para o WhatsApp do dono da loja. */
export function mensagemCobranca(nomeLoja: string, valor: number, vence: string, dias: number): string {
  const v = (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const d = vence.split('-').reverse().join('/');
  return dias > 0
    ? `Oi! Aqui é do Orbitei. A mensalidade da ${nomeLoja} (${v}) venceu em ${d}. Consegue acertar hoje? Se já pagou, me manda o comprovante, por favor.`
    : `Oi! Aqui é do Orbitei. Passando para lembrar que a mensalidade da ${nomeLoja} (${v}) vence em ${d}.`;
}
