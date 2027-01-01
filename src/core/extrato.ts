/**
 * Identifica as mensalidades num extrato do banco (feito para o Mercado Pago; serve a planilhas parecidas).
 * O arquivo é lido só neste computador: nada dele é guardado, a não ser o número da operação e o nome de quem pagou
 * nas mensalidades confirmadas. Entradas que não parecem mensalidade são só contadas, nunca mostradas.
 */
import { mesAPagar, prontaParaPagar, receber, valorCobranca, venceEm, type CatalogoComercial, type FichaCliente } from './comercial';
import { codigoPix } from './assinatura';
import { norm } from './normalize';
import { ehPacote, NOME_PACOTE } from './plano';

export interface Entrada {
  /** número da operação no banco (ou dia+valor+texto, quando não tem) */
  ref: string;
  dia: string;
  valor: number;
  /** quem pagou, tirado da descrição */
  nome: string;
  texto: string;
  /** o dinheiro (ou parte) voltou para quem pagou */
  devolvida?: true;
  /** a linha é a devolução de um Pix que não está neste arquivo */
  soDevolucao?: true;
}

/** "1.234,56", "1234.56", "R$ 79,90" ou número → centavos (com sinal). */
function centavos(v: unknown): number {
  if (typeof v === 'number') return Math.round(v * 100);
  // saída aparece como "-79,90", "−79,90", "(79,90)" ou "79,90 D", conforme o banco
  const t = String(v ?? '').trim().replace(/[−–—]/g, '-');
  let s = t.replace(/[^\d.,-]/g, '');
  const neg = s.startsWith('-') || s.endsWith('-') || /^\(.*\)$/.test(t) || /\d\s*D(B|[ée]bito)?\.?$/i.test(t);
  s = s.replace(/-/g, '');
  const dec = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  // separador com duas casas (ou uma) no fim é decimal; senão é de milhar
  const casas = dec >= 0 ? s.length - dec - 1 : 0;
  const n = dec >= 0 && casas <= 2 ? Number(`${s.slice(0, dec).replace(/[.,]/g, '')}.${s.slice(dec + 1)}`) : Number(s.replace(/[.,]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) : 0;
}
/** Data em qualquer formato comum → AAAA-MM-DD (dia antes do mês, como no Brasil). */
function diaDe(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  // número de dia do Excel (célula de data que veio sem formato)
  if (typeof v === 'number' && v > 36526 && v < 73051) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  return br ? `${br[3].length === 2 ? `20${br[3]}` : br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}` : '';
}

const COLUNAS = {
  dia: ['release_date', 'date', 'data', 'data da liberacao', 'data de liberacao', 'data do lancamento', 'settlement_date', 'transaction_date'],
  valor: ['transaction_net_amount', 'net_credit_amount', 'valor', 'valor liquido', 'valor liquido creditado', 'valor liquido da transacao', 'credito', 'entrada', 'settlement_net_amount'],
  texto: ['transaction_type', 'description', 'descricao', 'tipo de transacao', 'tipo da transacao', 'detalhe', 'historico', 'lancamento'],
  ref: ['reference_id', 'source_id', 'id da operacao', 'id da operacao no mercado pago', 'id de referencia', 'identificador', 'numero da transacao', 'documento'],
};
const achar = (linha: unknown[], nomes: string[]) => {
  const h = linha.map(norm);
  for (const n of nomes) {
    const i = h.indexOf(n);
    if (i >= 0) return i;
  }
  return -1;
};
/** Quem pagou. Mercado Pago: "Transferência Pix recebida Maria"; Nubank: "Transferência recebida pelo Pix - MARIA - •••.123… - BANCO". */
function nomeDe(t: string): string {
  const n = nomeNaDescricao(t);
  return ehNome(n) ? n : '';
}
/** Palavras que o banco usa para dizer o que foi, e não quem foi: "Liquidação de dinheiro" não é o nome de ninguém. */
const DO_BANCO = new Set('pix qr code qrcode via por pelo pela de do da dos das com em no na e o a um uma transferencia transferencias transf recebida recebido recebidas recebimento entrada credito creditado pagamento pagamentos pago paga payment payments release money transfer received cobranca cobrancas venda vendas dinheiro liquidacao liberacao saldo conta contas codigo estatico dinamico mercado livre pagbank nubank banco outros operacao lancamento rendimentos rendimento deposito boleto link ted doc enviada enviado devolucao estorno reembolso refund'.split(' '));
const ehNome = (n: string) => norm(n).replace(/[^a-z ]/g, ' ').split(' ').some((p) => p.length > 1 && !DO_BANCO.has(p));
function nomeNaDescricao(t: string): string {
  const partes = t.split(/\s+-\s+/);
  const bruto = partes.length > 1 && /recebid|pix/i.test(partes[0]) ? partes[1] : t.replace(/^.*?recebid[oa]\s*((via|por|pelo)?\s*pix)?\s*(de\s|do\s|da\s)?[\s:,-]*/i, '');
  return bruto.replace(/\bORB[A-Z0-9]{3,}\b/g, '').replace(/\d{6,}/g, '').trim().slice(0, 80);
}

/** Lê as linhas da planilha. null = não achei as colunas de data e valor (arquivo errado). Saídas de dinheiro ficam de fora. */
export function lerExtrato(linhas: unknown[][]): Entrada[] | null {
  const topo = linhas.slice(0, 40).findIndex((l) => achar(l, COLUNAS.dia) >= 0 && achar(l, COLUNAS.valor) >= 0);
  if (topo < 0) return null;
  const c = { dia: achar(linhas[topo], COLUNAS.dia), valor: achar(linhas[topo], COLUNAS.valor), texto: achar(linhas[topo], COLUNAS.texto), ref: achar(linhas[topo], COLUNAS.ref) };
  const vistos = new Map<string, Entrada>();
  const repete = new Map<string, number>();
  const voltou: { ref: string; valor: number; dia: string; desc: string; texto: string }[] = [];
  const entradas = linhas.slice(topo + 1).flatMap((l): Entrada[] => {
    const dia = diaDe(l[c.dia]);
    const valor = centavos(l[c.valor]);
    if (!dia || !valor) return [];
    // o código do QR pode vir em qualquer coluna: a linha inteira entra na busca
    const texto = l.filter((x) => typeof x === 'string').join(' ').slice(0, 400);
    const desc = c.texto >= 0 ? String(l[c.texto] ?? '') : '';
    const doBanco = c.ref >= 0 ? String(l[c.ref] ?? '').trim().slice(0, 80) : '';
    if (valor < 0) {
      voltou.push({ ref: doBanco, valor: -valor, dia, desc, texto });
      return [];
    }
    let ref = doBanco;
    if (!ref) {
      // sem número da operação: duas linhas iguais no mesmo dia são dois pagamentos
      const igual = `${dia}|${valor}|${norm(desc)}`.slice(0, 74);
      const n = (repete.get(igual) ?? 0) + 1;
      repete.set(igual, n);
      ref = n > 1 ? `${igual}#${n}` : igual;
    }
    if (vistos.has(ref)) return [];
    const e: Entrada = { ref, dia, valor, nome: nomeDe(desc), texto };
    vistos.set(ref, e);
    return [e];
  });
  // o que voltou: pelo número da operação; sem ele, pelo valor de uma devolução
  const soltas: Entrada[] = [];
  for (const v of voltou) {
    const ehDevolucao = /devol|estorn|reembols|refund|chargeback|contesta/i.test(v.desc);
    const par = v.ref ? vistos.get(v.ref) : undefined;
    // tarifa do banco usa o mesmo número e é pequena
    if (par && (ehDevolucao || v.valor >= par.valor * 0.05)) par.devolvida = true;
    else if (!par && ehDevolucao) {
      // sem o número: só quando não há dúvida de qual Pix voltou (o único deste valor, ou o da mesma pessoa)
      const quem = norm(nomeDe(v.desc));
      const doValor = entradas.filter((e) => e.valor === v.valor && e.dia <= v.dia);
      const daPessoa = quem ? doValor.filter((e) => norm(e.nome) === quem) : [];
      const qual = daPessoa.length === 1 ? daPessoa[0] : doValor.length === 1 ? doValor[0] : undefined;
      if (qual) qual.devolvida = true;
      else soltas.push({ ref: v.ref || `devolucao|${v.dia}|${v.valor}|${norm(v.desc)}`.slice(0, 80), dia: v.dia, valor: v.valor, nome: nomeDe(v.desc), texto: v.texto, soDevolucao: true });
    }
  }
  return [...entradas, ...soltas];
}

export interface LojaDoExtrato {
  id: string;
  nome: string;
  ficha: FichaCliente;
}
export interface Achado {
  e: Entrada;
  /** loja sugerida ('' = escolher) */
  loja: string;
  /** certa = pode dar baixa sem olhar */
  certa: boolean;
  motivo: string;
}
export interface Conferencia {
  achados: Achado[];
  /** mensalidades deste arquivo que já tinham baixa */
  jaTinha: number;
  /** entradas que não parecem mensalidade */
  outras: number;
  /** devoluções que podem ser de uma mensalidade que já tem baixa */
  devolvidas: Entrada[];
}

/** O código que vai no Pix da loja (core/assinatura). */
const codigo = (id: string) => codigoPix(id).toLowerCase();
/** quem paga com mais dias de antecedência do que isto é conferido por você */
const DIAS_ADIANTADO = 12;
const longe = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** O banco pode descontar a tarifa do Pix antes de mostrar (até 1,5%): R$ 79,11 quita R$ 79,90. */
export const quita = (entrou: number, devido: number) => devido > 0 && entrou <= devido && entrou >= Math.floor(devido * 0.985);

/** Planos (e o ano) que custam este valor: serve para a loja que ainda não tinha plano. */
export function planosDoValor(cat: CatalogoComercial, valor: number): { planoId: string; ciclo?: 'anual' }[] {
  // preço dos primeiros clientes: com vaga aberta, este valor também pode ser do Completo
  const primeiros = cat.fundador.vagas > 0 && cat.fundador.valor && quita(valor, cat.fundador.valor) ? [{ planoId: 'completo' }] : [];
  return [...primeiros, ...cat.planos.filter((p) => p.ativo && ehPacote(p.id)).flatMap((p) => (quita(valor, p.preco) ? [{ planoId: p.id }] : cat.anualMeses < 12 && quita(valor, p.preco * cat.anualMeses) ? [{ planoId: p.id, ciclo: 'anual' as const }] : []))];
}
/** O valor pago é o de outro plano (ou do ano): é para ele que a loja vai. Valor combinado não muda sozinho. */
function comPlanoDoValor(f: FichaCliente, cat: CatalogoComercial, valor: number): FichaCliente {
  if (f.valorEspecial != null || quita(valor, valorCobranca(f, cat))) return f;
  const p = planosDoValor(cat, valor);
  if (p.length !== 1) return f;
  const { ciclo: _c, ...r } = f;
  return { ...r, planoId: p[0].planoId, ...(p[0].ciclo ? { ciclo: p[0].ciclo } : {}) };
}

/** Este valor paga a mensalidade? Menos do que ela não quita o mês: acerta-se na ficha. */
export const paga = (f: FichaCliente, valor: number, cat: CatalogoComercial) => {
  const devido = valorCobranca(comPlanoDoValor(f, cat, valor), cat);
  return valor > devido || quita(valor, devido);
};

/** Dá baixa nesta entrada. O nome de quem pagou fica lembrado: no mês que vem a loja é reconhecida sozinha. */
export function darBaixa(f0: FichaCliente, e: Entrada, cat: CatalogoComercial): FichaCliente {
  const f = comPlanoDoValor(f0, cat, e.valor);
  // a tarifa do banco é custo nosso: a loja pagou a mensalidade inteira
  const devido = valorCobranca(f, cat);
  const pago = receber(f, cat, e.dia, quita(e.valor, devido) ? devido : e.valor);
  const antes = new Set(f.pagamentos.map((p) => p.mes));
  // desfazer volta ao plano de antes deste Pix, e não ao que ele comprou
  const planoDeAntes = { planoId: f0.planoId, ciclo: f0.ciclo === 'anual' ? ('anual' as const) : undefined };
  const nome = norm(e.nome);
  return {
    ...pago,
    pagamentos: pago.pagamentos.map((p) => (antes.has(p.mes) ? p : { ...p, ref: e.ref, ...(p.antes ? { antes: { ...p.antes, ...planoDeAntes } } : {}) })),
    ...(nome && !f.pagadores?.includes(nome) ? { pagadores: [...(f.pagadores ?? []), nome].slice(-6) } : {}),
  };
}

export function conferir(entradas: Entrada[], lojas: LojaDoExtrato[], cat: CatalogoComercial): Conferencia {
  const refs = new Set(lojas.flatMap((l) => l.ficha.pagamentos.flatMap((p) => (p.ref ? [p.ref] : []))));
  const precos = new Set([...lojas.map((l) => valorCobranca(l.ficha, cat)), ...cat.planos.filter((p) => p.ativo).flatMap((p) => [p.preco, p.preco * cat.anualMeses]), ...(cat.fundador.vagas > 0 && cat.fundador.valor ? [cat.fundador.valor] : [])].filter((v) => v > 0));
  const r: Conferencia = { achados: [], jaTinha: 0, outras: 0, devolvidas: [] };
  const jaUsada = new Set<string>();
  for (const e of [...entradas].sort((a, b) => a.dia.localeCompare(b.dia))) {
    if (refs.has(e.ref)) {
      if (e.devolvida || e.soDevolucao) r.devolvidas.push(e);
      else r.jaTinha++;
      continue;
    }
    if (e.soDevolucao) {
      if ([...precos].some((v) => quita(e.valor, v))) r.devolvidas.push(e);
      continue;
    }
    const t = norm(e.texto).replace(/[^a-z0-9 ]/g, '');
    const nome = norm(e.nome);
    const doCodigo = lojas.filter((l) => t.includes(codigo(l.id)));
    const porCodigo = doCodigo.length === 1 ? doCodigo[0] : undefined;
    const porNome = nome && !doCodigo.length ? lojas.filter((l) => l.ficha.pagadores?.includes(nome)) : [];
    const l = porCodigo ?? (porNome.length === 1 ? porNome[0] : undefined);
    // baixa feita à mão por estes dias, com o mesmo valor: é a mesma
    const aMao = (x: LojaDoExtrato) => x.ficha.pagamentos.some((p) => !p.ref && longe(p.pagoEm, e.dia) <= 3 && (quita(e.valor, p.valor) || x.ficha.ciclo === 'anual'));
    if (l && aMao(l)) {
      r.jaTinha++;
      continue;
    }
    if (l) {
      const devido = valorCobranca(l.ficha, cat);
      const outro = quita(e.valor, devido) || l.ficha.valorEspecial != null ? [] : planosDoValor(cat, e.valor);
      const bate = quita(e.valor, devido) || (!l.ficha.pagamentos.length && outro.length === 1);
      const muda = !bate && outro.length === 1 ? `É o valor do ${NOME_PACOTE[outro[0].planoId as 'completo']}${outro[0].ciclo ? ' por um ano' : ''}. Ao confirmar, a loja muda de plano` : '';
      // a mensalidade deste mês já está paga: pode ser o mesmo Pix que você registrou à mão
      const pronta = prontaParaPagar(l.ficha, e.dia);
      const vence = venceEm(mesAPagar(pronta, e.dia, cat), pronta.vencimento);
      const saiu = l.ficha.saida ? (e.dia <= l.ficha.saida ? 'Este cliente já saiu, e o Pix é de antes da saída' : 'Este cliente está pausado. Ao confirmar, ele volta') : '';
      const emDia = !!l.ficha.pagamentos.length && vence > e.dia && longe(vence, e.dia) > DIAS_ADIANTADO;
      const repetida = jaUsada.has(l.id);
      jaUsada.add(l.id);
      r.achados.push({ e, loja: l.id, certa: !!porCodigo && bate && !repetida && !emDia && !e.devolvida && !saiu, motivo: e.devolvida ? 'Este Pix foi devolvido, inteiro ou em parte' : repetida ? 'Segundo pagamento desta loja no arquivo' : saiu ? saiu : muda ? muda : !bate ? 'O valor é diferente da mensalidade' : emDia ? 'Esta loja já está em dia. Veja se não é o mesmo Pix' : porCodigo ? 'O código do Pix bateu' : 'Mesma pessoa que já pagou por esta loja. Confirme' });
      continue;
    }
    if (![...precos].some((v) => quita(e.valor, v))) {
      r.outras++;
      continue;
    }
    // só o valor bate: sugere a loja quando é uma só, mas quem decide é a pessoa
    const pelaValor = lojas.filter((x) => quita(e.valor, valorCobranca(x.ficha, cat)) && !aMao(x));
    const feitas = lojas.some((x) => aMao(x) && quita(e.valor, valorCobranca(x.ficha, cat)));
    r.achados.push({ e, loja: pelaValor.length === 1 && !feitas ? pelaValor[0].id : '', certa: false, motivo: e.devolvida ? 'Este Pix foi devolvido, inteiro ou em parte' : doCodigo.length > 1 ? 'O código serve para mais de uma loja' : feitas ? 'Mesmo valor de uma baixa que você já fez' : 'Só o valor bateu' });
  }
  return r;
}
