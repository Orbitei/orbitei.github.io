/**
 * Identifica as mensalidades num extrato do banco (feito para o Mercado Pago; serve a planilhas parecidas).
 * O arquivo é lido só neste computador: nada dele é guardado, a não ser o número da operação e o nome de quem pagou
 * nas mensalidades confirmadas. Entradas que não parecem mensalidade são só contadas, nunca mostradas.
 */
import { contratar, encerrarPausa, mesAPagar, registrarPagamento, valorCobranca, type CatalogoComercial, type FichaCliente } from './comercial';
import { norm } from './normalize';
import { ehPacote } from './plano';

export interface Entrada {
  /** número da operação no banco (ou dia+valor+texto, quando não tem) */
  ref: string;
  dia: string;
  valor: number;
  /** quem pagou, tirado da descrição */
  nome: string;
  texto: string;
}

/** "1.234,56", "1234.56", "R$ 79,90" ou número → centavos (com sinal). */
function centavos(v: unknown): number {
  if (typeof v === 'number') return Math.round(v * 100);
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  const neg = s.startsWith('-') || s.endsWith('-');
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
  const s = String(v ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  return br ? `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}` : '';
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
  const partes = t.split(/\s+-\s+/);
  const bruto = partes.length > 1 && /recebid|pix/i.test(partes[0]) ? partes[1] : t.replace(/^.*?recebid[oa]\s*((via|por|pelo)?\s*pix)?\s*(de\s|do\s|da\s)?[\s:,-]*/i, '');
  return bruto.replace(/\bORB[A-Z0-9]{3,}\b/g, '').replace(/\d{6,}/g, '').trim().slice(0, 80);
}

/** Lê as linhas da planilha. null = não achei as colunas de data e valor (arquivo errado). Saídas de dinheiro ficam de fora. */
export function lerExtrato(linhas: unknown[][]): Entrada[] | null {
  const topo = linhas.slice(0, 40).findIndex((l) => achar(l, COLUNAS.dia) >= 0 && achar(l, COLUNAS.valor) >= 0);
  if (topo < 0) return null;
  const c = { dia: achar(linhas[topo], COLUNAS.dia), valor: achar(linhas[topo], COLUNAS.valor), texto: achar(linhas[topo], COLUNAS.texto), ref: achar(linhas[topo], COLUNAS.ref) };
  const vistos = new Set<string>();
  return linhas.slice(topo + 1).flatMap((l) => {
    const dia = diaDe(l[c.dia]);
    const valor = centavos(l[c.valor]);
    if (!dia || valor <= 0) return [];
    // o código do QR pode vir em qualquer coluna: a linha inteira entra na busca
    const texto = l.filter((x) => typeof x === 'string').join(' ').slice(0, 400);
    const desc = c.texto >= 0 ? String(l[c.texto] ?? '') : '';
    const ref = (c.ref >= 0 && String(l[c.ref] ?? '').trim()) || `${dia}|${valor}|${norm(desc)}`;
    if (vistos.has(ref)) return [];
    vistos.add(ref);
    return [{ ref: ref.slice(0, 80), dia, valor, nome: nomeDe(desc), texto }];
  });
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
}

/** O código que vai no Pix da loja (core/assinatura). */
const codigo = (id: string) => `orb${id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`.slice(0, 25);
const longe = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** O banco pode descontar a tarifa do Pix antes de mostrar (até 1,5%): R$ 79,11 quita R$ 79,90. */
export const quita = (entrou: number, devido: number) => devido > 0 && entrou <= devido && entrou >= Math.floor(devido * 0.985);

/** Planos (e o ano) que custam este valor: serve para a loja que ainda não tinha plano. */
export function planosDoValor(cat: CatalogoComercial, valor: number): { planoId: string; ciclo?: 'anual' }[] {
  return cat.planos.filter((p) => p.ativo && ehPacote(p.id)).flatMap((p) => (quita(valor, p.preco) ? [{ planoId: p.id }] : cat.anualMeses < 12 && quita(valor, p.preco * cat.anualMeses) ? [{ planoId: p.id, ciclo: 'anual' as const }] : []));
}
/** Loja em teste que pagou: o plano sai do valor pago. */
function comPlanoDoValor(f: FichaCliente, cat: CatalogoComercial, valor: number): FichaCliente {
  if (f.pagamentos.length || quita(valor, valorCobranca(f, cat))) return f;
  const p = planosDoValor(cat, valor);
  if (p.length !== 1) return f;
  const { ciclo: _c, ...r } = f;
  return { ...r, planoId: p[0].planoId, ...(p[0].ciclo ? { ciclo: p[0].ciclo } : {}) };
}

/** Dá baixa nesta entrada. O nome de quem pagou fica lembrado: no mês que vem a loja é reconhecida sozinha. */
export function darBaixa(f0: FichaCliente, e: Entrada, cat: CatalogoComercial): FichaCliente {
  const novo = !f0.pagamentos.length;
  const base = comPlanoDoValor(f0, cat, e.valor);
  const f = encerrarPausa(novo && base.emTeste ? contratar(base, e.dia) : base, e.dia);
  const mes = mesAPagar(f, e.dia, cat);
  // a tarifa do banco é custo nosso: a loja pagou a mensalidade inteira
  const devido = valorCobranca(f, cat);
  const pago = registrarPagamento(f, mes, quita(e.valor, devido) ? devido : e.valor, e.dia);
  const nome = norm(e.nome);
  return {
    ...pago,
    pagamentos: pago.pagamentos.map((p) => (p.mes === mes ? { ...p, ref: e.ref } : p)),
    ...(nome && !f.pagadores?.includes(nome) ? { pagadores: [...(f.pagadores ?? []), nome].slice(-6) } : {}),
  };
}

export function conferir(entradas: Entrada[], lojas: LojaDoExtrato[], cat: CatalogoComercial): Conferencia {
  const refs = new Set(lojas.flatMap((l) => l.ficha.pagamentos.flatMap((p) => (p.ref ? [p.ref] : []))));
  const precos = new Set([...lojas.map((l) => valorCobranca(l.ficha, cat)), ...cat.planos.filter((p) => p.ativo).flatMap((p) => [p.preco, p.preco * cat.anualMeses]), ...(cat.fundador.vagas > 0 && cat.fundador.valor ? [cat.fundador.valor] : [])].filter((v) => v > 0));
  const r: Conferencia = { achados: [], jaTinha: 0, outras: 0 };
  const jaUsada = new Set<string>();
  for (const e of [...entradas].sort((a, b) => a.dia.localeCompare(b.dia))) {
    if (refs.has(e.ref)) {
      r.jaTinha++;
      continue;
    }
    const t = norm(e.texto).replace(/[^a-z0-9 ]/g, '');
    const nome = norm(e.nome);
    // o código mais comprido vence: "orblanche" não pode ganhar de "orblanchedapraca"
    const porCodigo = lojas.filter((l) => t.includes(codigo(l.id))).sort((a, b) => codigo(b.id).length - codigo(a.id).length)[0];
    const porNome = nome ? lojas.filter((l) => l.ficha.pagadores?.includes(nome)) : [];
    const l = porCodigo ?? (porNome.length === 1 ? porNome[0] : undefined);
    // baixa feita à mão por estes dias, com o mesmo valor: é a mesma
    const aMao = (x: LojaDoExtrato) => x.ficha.pagamentos.some((p) => !p.ref && longe(p.pagoEm, e.dia) <= 3 && (quita(e.valor, p.valor) || x.ficha.ciclo === 'anual'));
    if (l && aMao(l)) {
      r.jaTinha++;
      continue;
    }
    if (l) {
      const devido = valorCobranca(l.ficha, cat);
      const bate = quita(e.valor, devido) || (!l.ficha.pagamentos.length && planosDoValor(cat, e.valor).length === 1);
      const repetida = jaUsada.has(l.id);
      jaUsada.add(l.id);
      r.achados.push({ e, loja: l.id, certa: bate && !repetida, motivo: repetida ? 'Segundo pagamento desta loja no arquivo' : !bate ? 'O valor é diferente da mensalidade' : porCodigo ? 'O código do Pix bateu' : 'Mesma pessoa que já pagou por esta loja' });
      continue;
    }
    if (![...precos].some((v) => quita(e.valor, v))) {
      r.outras++;
      continue;
    }
    // só o valor bate: sugere a loja quando é uma só, mas quem decide é a pessoa
    const pelaValor = lojas.filter((x) => quita(e.valor, valorCobranca(x.ficha, cat)) && !aMao(x));
    const feitas = lojas.some((x) => aMao(x) && quita(e.valor, valorCobranca(x.ficha, cat)));
    r.achados.push({ e, loja: pelaValor.length === 1 && !feitas ? pelaValor[0].id : '', certa: false, motivo: feitas ? 'Mesmo valor de uma baixa que você já fez' : 'Só o valor bateu' });
  }
  return r;
}
