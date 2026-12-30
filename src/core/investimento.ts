/**
 * Investimento do dia: as compras da loja, com ou sem foto da nota. A pessoa diz quanto foi para vender,
 * quanto foi para usar na loja e quanto era pessoal (fica fora). "Ficou do dia" é dinheiro, não é lucro:
 * o lucro continua contando só o custo do que foi vendido.
 */
import type { Caixa, Lote, Venda } from '../types';
import { calcularLote } from './lote';
import { newId } from './normalize';
import { parecido } from './reconhecer';

export type Destino = 'vender' | 'loja' | 'pessoal';
export type PagoCom = 'pix' | 'cartao' | 'caixa' | 'dinheiro';
export const DESTINOS: { id: Destino; nome: string; dica: string }[] = [
  { id: 'vender', nome: 'Vender', dica: 'Carne, pão, bebida' },
  { id: 'loja', nome: 'Usar na loja', dica: 'Embalagem, gás, limpeza' },
  { id: 'pessoal', nome: 'Pessoal', dica: 'Não é da loja: fica fora' },
];
export const PAGO_COM: { id: PagoCom; nome: string }[] = [
  { id: 'pix', nome: 'Pix' },
  { id: 'cartao', nome: 'Cartão' },
  { id: 'caixa', nome: 'Dinheiro do caixa' },
  { id: 'dinheiro', nome: 'Outro dinheiro' },
];
export interface LinhaCompra {
  nome: string;
  valor: number;
  destino: Destino;
  /** como a foto leu no cupom: na próxima compra o sistema reconhece e já põe o nome certo */
  lido?: string;
}
export interface Investimento {
  id: string;
  /** AAAA-MM-DD */
  dia: string;
  /** ISO de quando foi lançado */
  lancado: string;
  por?: string;
  /** onde comprou */
  onde: string;
  total: number;
  /** partes do total, em centavos; o resto é para vender */
  loja: number;
  pessoal: number;
  /** escrito item por item */
  linhas?: LinhaCompra[];
  pago: PagoCom;
  /** tem foto da nota guardada */
  foto?: true;
}

export const paraVender = (i: Pick<Investimento, 'total' | 'loja' | 'pessoal'>) => i.total - i.loja - i.pessoal;
/** Os totais de uma compra escrita item por item. */
export function somaLinhas(l: LinhaCompra[]): { total: number; loja: number; pessoal: number } {
  const de = (d?: Destino) => l.reduce((a, x) => a + (!d || x.destino === d ? x.valor : 0), 0);
  return { total: de(), loja: de('loja'), pessoal: de('pessoal') };
}

export function lerInvestimentos(raw: unknown): Investimento[] {
  if (!Array.isArray(raw)) return [];
  const c = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  return raw.flatMap((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const total = c(o.total);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s(o.dia, 10)) || !total) return [];
    const loja = Math.min(total, c(o.loja));
    const linhas = (Array.isArray(o.linhas) ? o.linhas : []).flatMap((l) => {
      const q = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
      return c(q.valor) ? [{ nome: s(q.nome, 80), valor: c(q.valor), destino: q.destino === 'loja' || q.destino === 'pessoal' ? q.destino : 'vender', ...(s(q.lido, 80) ? { lido: s(q.lido, 80) } : {}) } as LinhaCompra] : [];
    });
    const i: Investimento = { id: s(o.id, 40) || newId(), dia: s(o.dia, 10), lancado: s(o.lancado, 40), onde: s(o.onde, 60), total, loja, pessoal: Math.min(total - loja, c(o.pessoal)), pago: PAGO_COM.find((p) => p.id === o.pago)?.id ?? 'pix' };
    if (linhas.length) i.linhas = linhas;
    if (s(o.por, 60)) i.por = s(o.por, 60);
    if (o.foto === true) i.foto = true;
    return [i];
  });
}

export interface ResumoInvestido {
  /** da loja: vender + usar na loja */
  total: number;
  vender: number;
  loja: number;
  pessoal: number;
  compras: Investimento[];
  /** notas lançadas item por item em Compras e notas, que não vieram de uma compra do dia */
  notas: { id: string; onde: string; total: number }[];
}
/** O que a loja investiu no período. A nota que atualizou o estoque entra também, sem contar duas vezes. */
export function investido(inv: Investimento[] | undefined, lotes: Lote[] | undefined, de: string, ate: string): ResumoInvestido {
  const compras = (inv ?? []).filter((i) => i.dia >= de && i.dia <= ate);
  const ids = new Set((inv ?? []).map((i) => i.id));
  const notas = (lotes ?? []).filter((l) => l.aplicadoEm && l.data >= de && l.data <= ate && !(l.compra && ids.has(l.compra))).map((l) => ({ id: l.id, onde: l.fornecedor, total: calcularLote(l).totais.total })).filter((n) => n.total > 0);
  const vender = compras.reduce((a, i) => a + paraVender(i), 0) + notas.reduce((a, n) => a + n.total, 0);
  const loja = compras.reduce((a, i) => a + i.loja, 0);
  return { total: vender + loja, vender, loja, pessoal: compras.reduce((a, i) => a + i.pessoal, 0), compras, notas };
}

export interface ContaDoDia {
  faturou: number;
  /** maquininhas e apps */
  taxas: number;
  /** taxas de entrega: vão para o entregador */
  entregas: number;
  /** vendido no fiado: ainda não entrou */
  fiado: number;
  investiu: number;
  ficou: number;
}
/** O dinheiro do dia: o que entrou menos o que saiu. Não é o lucro. */
export function contaDoDia(vendas: Venda[], investiu: number): ContaDoDia {
  const ok = vendas.filter((v) => !v.cancelada);
  const faturou = ok.reduce((a, v) => a + v.total, 0);
  const taxas = ok.reduce((a, v) => a + v.taxa, 0);
  const fiado = ok.reduce((a, v) => a + (v.pagamentos?.length ? v.pagamentos.filter((p) => p.forma === 'fiado').reduce((b, p) => b + p.valor, 0) : v.pagamento === 'fiado' ? v.total : 0), 0);
  const entregas = ok.reduce((a, v) => a + (v.entrega ?? 0), 0);
  return { faturou, taxas, entregas, fiado, investiu, ficou: faturou - taxas - entregas - fiado - investiu };
}

/** A compra paga com o dinheiro do caixa vira uma retirada no caixa aberto. Caixa já fechado não muda. */
export function noCaixa(caixas: Caixa[] | undefined, id: string, depois: Investimento | null, por: string): Caixa[] {
  const mov = `inv-${id}`;
  const l = caixas ?? [];
  const jaFechado = l.some((c) => c.fechadoEm && c.movimentos.some((m) => m.id === mov));
  let posto = jaFechado || depois?.pago !== 'caixa';
  return l.map((c) => {
    if (c.fechadoEm) return c;
    const antes = c.movimentos.find((m) => m.id === mov);
    const outros = c.movimentos.filter((m) => m.id !== mov);
    if (!posto && depois) {
      posto = true;
      return { ...c, movimentos: [...outros, { id: mov, quando: antes?.quando ?? new Date().toISOString(), tipo: 'sangria' as const, valor: depois.total, motivo: `Compra${depois.onde ? `: ${depois.onde}` : ''}`, por }] };
    }
    return antes ? { ...c, movimentos: outros } : c;
  });
}

/** O total escrito num cupom ou nota lidos por foto. null = não achei com segurança. */
export function lerTotalNota(texto: string): number | null {
  const valor = /(\d{1,3}(?:\.\d{3})+|\d+)\s?[,.]\s?(\d{2})(?!\d)/g;
  const candidatos: { peso: number; v: number }[] = [];
  const ls = texto.split('\n').map((l) => l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());
  ls.forEach((l, i) => {
    if (/SUB ?-?TOTAL/.test(l)) return;
    const peso = /\bA PAGAR\b/.test(l) ? 4 : /VALOR (A PAGAR|TOTAL)|TOTAL (R\$|A PAGAR|DA NOTA|GERAL)|VL\.? ?TOTAL/.test(l) ? 3 : /\bTOTAL\b/.test(l) && !/ITENS|TRIBUT|IMPOST|DESCON|SUB ?TOTAL|QTD/.test(l) ? 2 : 0;
    if (!peso) return;
    const m = [...l.matchAll(valor)].at(-1) ?? [...(ls[i + 1] ?? '').matchAll(valor)].at(-1);
    if (m) candidatos.push({ peso, v: Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]) });
  });
  const melhor = candidatos.filter((c) => c.v > 0).sort((a, b) => b.peso - a.peso || b.v - a.v)[0];
  return melhor?.v ?? null;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** O que costuma ser para usar na loja, e não para vender. A pessoa confere e troca. */
const PARA_A_LOJA = /DETERG|SABAO|SABONETE|AGUA SANIT|DESINFET|ALCOOL|ESPONJA|PALHA DE ACO|PANO|VASSOURA|RODO|LIXO|LUVA|TOUCA|GUARDANAPO|PAPEL (TOALHA|HIG|ALUM|MANT|ACOPL)|EMBALAG|MARMIT|SACOLA|SACO |COPO DESC|CANUDO|TALHER|FILME PVC|BOBINA|GAS |BOTIJ|CARVAO|LIMPA/;
const VALOR = String.raw`(\d{1,3}(?:\.\d{3})+|\d+)\s?[,.]\s?(\d{2})(?!\d)`;
const cents = (m: RegExpMatchArray | null) => (m ? Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]) : 0);

/** Tira a sujeira das bordas da foto: traços, e letra ou sinal solto antes do texto e depois do último número. */
const limparLinha = (t: string) =>
  t
    .replace(/[|_~`´"“”'‘’=—–:;!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[^\dA-Za-zÀ-ÿ#]+/, '')
    .replace(/^[A-Za-zÀ-ÿ&]{1,2}[.,]? (?=\d)/, '')
    .replace(/(\d)\s+[^\d\s]{1,2}(?:\s+[^\d\s])?$/, '$1')
    .replace(/([A-Za-zÀ-ÿ\d]{2})\s+[-+.*íÍéÉêÊáÁàÀúÚóÓ&]$/, '$1')
    .trim();

/** `duvida`: a foto falhou nesta linha (quantidade x preço não bate com o valor) e a pessoa precisa conferir. */
export type LinhaLida = LinhaCompra & { duvida?: true; /** a linha tinha código de produto: é item com certeza */ codigo?: true };
export interface CupomLido {
  total: number | null;
  itens: LinhaLida[];
  /** os valores possíveis de cada item e os totais vistos no cupom, para comparar uma leitura com a outra */
  opcoes?: number[][];
  totais?: number[];
  /** "Qtde. total de itens" do cupom */
  quantos?: number;
}
/** Quanto dá para confiar numa leitura: a soma bater com o total vale mais que tudo; depois, chegar perto e ter mais itens. */
export function notaDaLeitura({ total, itens }: CupomLido): number {
  if (!itens.length) return total ? 1 : 0;
  // um item só, igual ao total, costuma ser a linha do pagamento: vale tentar ler de outro jeito
  if (itens.length === 1) return 8;
  const soma = itens.reduce((a, i) => a + i.valor, 0);
  if (!total) return 150 + 10 * itens.length;
  const erro = Math.abs(soma - total) / total;
  return Math.abs(soma - total) <= 2 ? 1000 + itens.length : 20 + 400 * Math.max(0, 1 - erro) + itens.length;
}

/** Fim da linha do item: quantidade, unidade, "x", preço e o que vier depois. Aceita as trocas comuns da foto (5 por S, 1 por J, KG por K6). */
const QTD_PRECO = /(?:^|\s)([\dSJIlOo]{1,4}(?:[.,]\s?[\dSOo]{1,4})?|(?=UN\b))\s?(UN[DI]?|UM|KG|K6G?|PCT?|PT|CX|LT?|G|FD|BD|DZ|EM)?\s?(?:[xXyY*×]|«<?«?)\s?(?:R\$)?\s?(\d{1,4})\s?[.,\s]\s?(\d{2})\d?(?=\s|$)(.*)$/;
const COLUNAS = /(?:^|\s)(?:((?:[\dSJIl]{1,3}|[OUQ](?=[.,]))(?:[.,]\s?[\dSOo]{3})?)?\s?([KHR][GSB\d]\S?|[UIOJ1l]{0,2}[UIO]?[NMH]|U[NP]|PC|CX|LT|PCT|FD|BD|DZ)[.,]?|([\dOUQ][.,][\dSOo]{3})\S{0,4}(?=\s+\d{1,4}\s?[.,]\s?\d{2}\s+\S))\s+(\d{1,4})\s?[.,]\s?(\d{2})\d?(?=\s|$)((?:\s+\S{1,3})?\s+\d{1,4}\s?[.,]\s?\d{2}\s*[A-Z*]{0,2}|(?:\s+\S{1,3}){0,2})$/;
const numero = (t: string) => Number(t.replace(/S/g, '5').replace(/[JIl]/g, '1').replace(/[OoUQ]/g, '0').replace(/\s/g, '').replace(',', '.'));

/** Tira o número do item e o código do começo, mesmo com letra trocada por número. */
function semCodigo(l: string): string {
  const codigo = (t = '') => t.length >= 4 && t.replace(/\D/g, '').length / t.length >= 0.5 && !/^\d+(ML|KG|GR?|LT?|UN)$/i.test(t);
  const p = l.split(' ');
  const sobra = (n: number) => p.slice(/^\d{2,3}[a-z]?$/i.test(p[n] ?? '') && p.length > n + 2 ? n + 1 : n).join(' ');
  if (p[0].length <= 9 && ((codigo(p[1]) && /\d/.test(p[0])) || /^\d{5,}$/.test(p[1] ?? ''))) return sobra(2);
  if (codigo(p[0])) return sobra(1);
  return l.replace(/^\d{1,3}\s+(?=\S)/, '');
}

const arrumar = (n: string) => {
  const t = n.replace(/\s+/g, ' ').replace(/ V?U[NM]I?D?S?\.?$/i, '').replace(/ [a-z]$/i, '').slice(0, 80);
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
};
const destinoDe = (n: string): Destino => (PARA_A_LOJA.test(`${semAcento(n).toUpperCase()} `) ? 'loja' : 'vender');

/** Muda só um algarismo (3,97 por 8,97)? */
const umAlgarismo = (a: number, b: number) => {
  const [x, y] = [String(a), String(b)];
  return x.length === y.length && [...x].filter((d, i) => d !== y[i]).length === 1;
};

/**
 * Cada item tem o valor lido e, às vezes, outro (quantidade x preço). Acha a combinação que fecha com o total.
 * Com poucas dúvidas, aceita trocar um algarismo de um item. Com muitas, qualquer soma fecha por acaso: não conserta.
 */
function fechar(opcoes: number[][], alvo: number): { v: number[]; trocado?: number } | null {
  const duvidosos = opcoes.map((o, i) => (o.length > 1 ? i : -1)).filter((i) => i >= 0);
  // só um item sem valor: é o que falta para o total
  if (duvidosos.length === 1 && !opcoes[duvidosos[0]].some((x) => x)) {
    const v = opcoes.map((o) => o[0]);
    v[duvidosos[0]] = alvo - v.reduce((a, x) => a + x, 0);
    return v[duvidosos[0]] > 0 ? { v, trocado: duvidosos[0] } : null;
  }
  const jeitos = duvidosos.reduce((a, i) => a * opcoes[i].length, 1);
  // com muitas dúvidas, alguma combinação fecha por acaso
  if (jeitos > 32) return null;
  for (const trocar of duvidosos.length > 2 ? [false] : [false, true])
    for (let k = 0; k < jeitos; k++) {
      const v = opcoes.map((o) => o[0]);
      let r = k;
      for (const i of duvidosos) {
        v[i] = opcoes[i][r % opcoes[i].length];
        r = Math.floor(r / opcoes[i].length);
      }
      const falta = alvo - v.reduce((a, x) => a + x, 0);
      if (Math.abs(falta) <= (duvidosos.length > 2 ? 0 : 2)) return { v };
      if (!trocar) continue;
      const i = duvidosos.find((j) => v[j] + falta > 0 && opcoes[j].some((x) => umAlgarismo(x, v[j] + falta)));
      if (i != null) {
        v[i] += falta;
        return { v, trocado: i };
      }
    }
  return null;
}

/** Duas leituras da mesma foto erram em lugares diferentes: com os mesmos itens, usa os valores das duas para fechar o total. */
export function juntarLeituras(lidas: CupomLido[]): CupomLido | null {
  const n = Math.max(0, ...lidas.map((l) => l.itens.length));
  const iguais = lidas.filter((l) => l.itens.length === n && l.opcoes);
  if (iguais.length < 2) return null;
  const opcoes = Array.from({ length: n }, (_, i) => {
    const todos = iguais.flatMap((l) => l.opcoes![i]);
    const vezes = (x: number) => todos.filter((y) => y === x).length;
    const u = [...new Set(todos)].sort((a, b) => vezes(b) - vezes(a));
    // duas leituras iguais, mas em dúvida: continua em dúvida
    return u.length === 1 && iguais.every((l) => l.opcoes![i].length > 1) ? [u[0], u[0]] : u;
  });
  const totais = lidas.flatMap((l) => l.totais ?? []);
  const vezes = (x: number) => totais.filter((y) => y === x).length;
  for (const t of [...new Set(totais)].sort((a, b) => vezes(b) - vezes(a))) {
    const f = fechar(opcoes, t);
    if (f) return { total: t, itens: iguais[0].itens.map(({ duvida: _, ...i }, k) => ({ ...i, valor: f.v[k], ...(f.trocado === k ? { duvida: true as const } : {}) })).filter((i) => i.valor) };
  }
  return null;
}

/** Junta as leituras pelo nome dos itens: o que uma pulou, a outra pode ter visto. Vale o valor mais repetido. */
export function somarLeituras(lidas: CupomLido[]): CupomLido | null {
  type Item = { l: LinhaLida; vistos: number; valores: number[] };
  const boas = lidas.filter((l) => l.itens.length && l.opcoes).sort((a, b) => b.itens.length - a.itens.length);
  if (boas.length < 2) return null;
  const novo = (l: LinhaLida, o: number[]): Item => ({ l, vistos: 1, valores: l.duvida ? [...new Set(o)] : [...o, ...o] }); // sem dúvida vale por dois
  let juntos = boas[0].itens.map((l, i) => novo(l, boas[0].opcoes![i]));
  for (const outra of boas.slice(1)) {
    const B = outra.itens;
    const [n, m] = [juntos.length, B.length];
    // alinha as duas listas na ordem do cupom
    const p = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    const s = (i: number, j: number) => parecido(juntos[i].l.nome, B[j].nome) - 0.55;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) p[i][j] = Math.max(p[i + 1][j], p[i][j + 1], p[i + 1][j + 1] + s(i, j));
    const saida: Item[] = [];
    let [i, j] = [0, 0];
    while (i < n || j < m) {
      if (i < n && j < m && s(i, j) > 0 && p[i][j] === p[i + 1][j + 1] + s(i, j)) {
        const a = juntos[i++];
        const b = novo(B[j], outra.opcoes![j++]);
        saida.push({ l: a.l.codigo || !b.l.codigo ? a.l : b.l, vistos: a.vistos + 1, valores: [...a.valores, ...b.valores] });
      } else if (i < n && (j >= m || p[i][j] === p[i + 1][j])) saida.push(juntos[i++]);
      else {
        saida.push(novo(B[j], outra.opcoes![j]));
        j++;
      }
    }
    juntos = saida;
  }
  // em branco só se mais de uma leitura viu o nome
  juntos = juntos.filter((x) => x.vistos > 1 || (x.l.codigo && x.valores.some((v) => v)));
  // passou da quantidade impressa: sai o que menos apareceu
  const contas = lidas.flatMap((l) => (l.quantos ? [l.quantos] : []));
  const quantos = contas.find((q, i) => contas.indexOf(q) !== i) ?? 0;
  while (quantos > 1 && juntos.length > quantos) {
    const peso = (x: Item) => x.vistos + (x.l.codigo ? 0.5 : 0) + (x.valores.some((v) => v) ? 1 : 0);
    const fraco = juntos.reduce((a, x) => (peso(x) < peso(a) ? x : a));
    juntos = juntos.filter((x) => x !== fraco);
  }
  if (juntos.length < 2) return null;
  const opcoes = juntos.map(({ valores }) => {
    const v = valores.filter((x) => x);
    if (!v.length) return [0, 0];
    const vezes = (x: number) => v.filter((y) => y === x).length;
    const u = [...new Set(v)].sort((a, b) => vezes(b) - vezes(a));
    // visto pelo menos três vezes a mais que o segundo: está certo
    return u.length > 1 && vezes(u[0]) >= vezes(u[1]) + 3 ? [u[0]] : u.length === 1 && v.length < 2 ? [u[0], u[0]] : u.slice(0, 3);
  });
  const totais = lidas.flatMap((l) => [...new Set(l.totais ?? [])]);
  const vezes = (x: number) => totais.filter((y) => y === x).length;
  const ordem = [...new Set(totais)].sort((a, b) => vezes(b) - vezes(a));
  const itens = (v: number[], duvida: (k: number) => boolean) => juntos.map(({ l: { duvida: _, ...l } }, k) => ({ ...l, valor: v[k], ...(duvida(k) ? { duvida: true as const } : {}) }));
  for (const t of ordem) {
    const f = fechar(opcoes, t);
    if (f) return { total: t, itens: itens(f.v, (k) => k === f.trocado).filter((i) => i.valor) };
  }
  return { total: ordem[0] && vezes(ordem[0]) > 1 ? ordem[0] : null, itens: itens(opcoes.map((o) => o[0]), (k) => opcoes[k].length > 1) };
}

/** Falta ou sobra para bater com o cupom. Se só uma linha está em dúvida, diz quanto ela deve ser. */
export function acerto(linhas: { valor: number | null; duvida?: true }[], total: number): { falta: number; linha: number; valor: number } {
  const falta = total - linhas.reduce((a, l) => a + (l.valor ?? 0), 0);
  const d = linhas.flatMap((l, i) => (l.duvida ? [i] : []));
  const valor = d.length === 1 ? (linhas[d[0]].valor ?? 0) + falta : 0;
  return { falta, linha: falta && valor > 0 ? d[0] : -1, valor };
}

/**
 * Lê os itens de um cupom de mercado (texto de foto). Aceita o item numa linha só ou com a quantidade e o valor
 * na linha de baixo. Confere quantidade x preço com o valor e a soma com o total; o que não fecha vai marcado.
 */
export function lerCupom(texto: string): CupomLido {
  // "399,9]" é "399,91"
  const ls = texto.split('\n').map((l) => l.replace(/([,.]\d)[\])|](?=\s|$)/g, '$11'));
  let total = lerTotalNota(ls.join('\n'));
  const itens: LinhaLida[] = [];
  const opcoes: number[][] = [];
  let nome = '';
  let desconto = 0;
  let porItem = false;
  let comecou = false;
  let resto: string[] = [];
  // nome com código e sem valor legível: entra em branco, para ninguém esquecer dele
  let pendente = false;
  const semValor = () => {
    if (pendente && nome) {
      itens.push({ nome: arrumar(nome), valor: 0, destino: destinoDe(nome), duvida: true, codigo: true });
      opcoes.push([0, 0]);
    }
    pendente = false;
  };
  for (const [n0, bruta] of ls.entries()) {
    const l = limparLinha(bruta);
    const L = semAcento(l).toUpperCase();
    if (!L) continue;
    // daqui para baixo é pagamento, tributo e propaganda
    if ((comecou || pendente) && /^(QTD|QTDE|QUANT)\w*\.? ?(TOTAL|DE ITENS)|DE \W?ITE[NM]S|SUB ?-?TOTAL|VALOR (TOTAL|A PAGAR|PAG)|^TOTAL|FORMA (DE )?PAG|^CARTAO|^TROCO|INCENT|CONTO PO|OMPROV|PROV.{0,16}VALOR|VALOR ?:|\bDEBITO\b|\bVISA\b|\bREDE\b|P\w{2,4}R R\$/.test(L)) {
      // se já saiu de cada item, o desconto do rodapé é só o resumo
      if (!porItem) for (const d of ls.map(limparLinha)) if (/^(TOTAL )?DESCONTO/i.test(semAcento(d)) && !desconto) desconto = cents(d.match(new RegExp(`${VALOR}\\D*$`)));
      semValor();
      resto = ls.slice(n0);
      break;
    }
    if (/CNPJ|CPF|\bIE\b|INSCR|ENDERECO|\bCEP\b|DOCUMENTO|CUPOM|NFC|DANFE|EXTRATO|CODIGO|DESCRICAO|^ITEM\b|\bUN ?VL|WWW|TEL/.test(L) && !/\d[,.]\d{2}\D*$/.test(L)) continue;
    // cabeçalho da lista: o que veio antes (endereço, telefone) não é item
    if (/DESCRI[CG]|QT?I?DE? UN/.test(L)) {
      itens.length = opcoes.length = 0;
      nome = '';
      pendente = false;
      continue;
    }
    // desconto dentro da lista: "DESCONTO R$ -0,70 7,99". Sai do item de cima, que passa a valer o último número
    if (itens.length && /^\W*\w{0,3}(ESC|SCO|CONT)\w*\b.*\d|R\$ ?-/.test(L) && !/\b\d{12,}/.test(L)) {
      porItem = true;
      const k = itens.length - 1;
      const era = opcoes[k];
      const tira = L.match(/(?:R\$ ?-? ?|-\s?)([\dO]{1,4})[,.]\s?([\d/]{2,3})(?!\d)/);
      const menos = tira ? Number(tira[1].replace(/O/g, '0')) * 100 + Number(tira[2].replace(/(\d)\/|\/(\d)/, '7$2').slice(0, 2)) : 0;
      const novo = cents(L.match(new RegExp(`\\s${VALOR}\\s*$`)));
      const tirado = era.map((x) => x - menos).filter((x) => menos && x > 0);
      const certo = tirado.find((x) => Math.abs(x - novo) <= 1);
      const op = certo ? [novo] : [...new Set([...tirado, ...(novo && novo < Math.max(...era) ? [novo] : [])])];
      if (op.length) {
        opcoes[k] = op.length === 1 && !certo ? [op[0], op[0]] : op;
        itens[k].valor = op[0];
        if (certo) delete itens[k].duvida;
        else itens[k].duvida = true;
      }
      nome = '';
      continue;
    }
    // sem o "x": quantidade, unidade, preço e valor em colunas
    const comX = l.match(QTD_PRECO);
    const colunas = comX ? null : l.match(COLUNAS);
    const conta = comX ?? colunas;
    // a unidade às vezes some e ficam só o preço e o valor: um item só
    const dois = comX || colunas ? null : l.match(/^(\d{1,4})\s?[.,]\s?(\d{2})\s+\d{1,4}\s?[.,]\s?\d{2}$/);
    const [qtd, preco, centavos, sobra] = comX ? [comX[1], comX[3], comX[4], comX[5]] : colunas ? [colunas[1] ?? colunas[3] ?? '1', colunas[4], colunas[5], colunas[6]] : dois ? ['1', dois[1], dois[2], ''] : ['', '', '', ''];
    // o valor da linha é o último número; numa linha com conta, só o que vem depois do preço
    const fim = (conta ? sobra : l).match(new RegExp(`(?:^|\\s)(?:R\\$\\s?)?${VALOR}\\d?\\s*[A-Z*]{0,3}\\s*$`)) ?? sobra.match(/(?:^|\s)(\d+)\s?[,.]\s?(\d{2})\d\s*$/);
    const feita = qtd ? Math.round(numero(qtd) * (Number(preco) * 100 + Number(centavos))) : 0;
    const cheio = (conta ? l.slice(0, conta.index) : l).trim();
    const comCodigo = /^\W*\w{0,3}\d{4}/.test(cheio) && semCodigo(cheio) !== cheio;
    const limpo = semCodigo(cheio)
      .replace(/\s+\d+(?:[.,]\d+)?\s?(?:UN|UND|KG|PC|PCT|CX|LT|FD|BD|DZ)\s+\d+[.,]\d{2}.*$/i, '')
      .replace(new RegExp(`\\s+(?:R\\$\\s?)?${VALOR}\\s*[A-Z*]{0,3}\\s*$`), '')
      .trim();
    const temNome = (semAcento(limpo).match(/[A-Za-z]/g) ?? []).length >= 3;
    if (!fim && !(conta && feita)) {
      if (temNome) {
        semValor();
        nome = limpo;
        pendente = comCodigo;
      }
      continue;
    }
    const lido = cents(fim);
    const v = lido || feita;
    const n = temNome ? limpo : nome;
    if (!v || !n) continue;
    const codigo = temNome ? comCodigo : pendente;
    if (temNome) semValor();
    comecou = true;
    nome = '';
    pendente = false;
    const bate = colunas && !lido ? false : !feita || (lido ? Math.abs(lido - feita) <= 1 : !sobra.trim());
    itens.push({ nome: arrumar(n), valor: v, destino: destinoDe(n), ...(codigo ? { codigo: true as const } : {}), ...(bate ? {} : { duvida: true as const }) });
    opcoes.push(bate ? [v] : [v, feita || v]);
  }
  // confere a soma com o total e, se o total saiu errado, com os valores do fim do cupom (o que foi pago)
  const totais: number[] = [];
  if (itens.length) {
    const pagos = resto.map((l) => cents(l.match(new RegExp(`${VALOR}\\s*$`)))).filter((p) => p > 0);
    if (total) totais.push(total);
    totais.push(...pagos.filter((p) => p >= Math.max(...itens.map((i) => i.valor))));
    for (const [alvo, t] of [[total, total], [total && desconto ? total + desconto : 0, total], ...(desconto ? [] : totais.map((p) => [p, p]))] as [number | null, number | null][]) {
      const f = alvo ? fechar(opcoes, alvo) : null;
      if (!f) continue;
      itens.forEach((i, k) => {
        i.valor = f.v[k];
        delete i.duvida;
        if (k === f.trocado) i.duvida = true;
      });
      total = t;
      for (let k = itens.length - 1; k >= 0; k--) if (!itens[k].valor) [itens, opcoes].forEach((x) => x.splice(k, 1));
      break;
    }
  }
  // desconto do cupom inteiro: dividido entre os itens, para a soma bater com o que foi pago
  const soma = itens.reduce((a, i) => a + i.valor, 0);
  if (total && desconto > 0 && Math.abs(soma - desconto - total) <= 2 && soma > desconto) {
    let resta = total;
    itens.forEach((i, k) => {
      i.valor = k === itens.length - 1 ? resta : Math.round((i.valor * total) / soma);
      resta -= i.valor;
    });
  }
  const quantos = Number(resto.map((l) => semAcento(l).toUpperCase().match(/IT[EF][NM]S\W{0,30}(\d{1,3})\s*$/)?.[1]).find(Boolean) ?? 0);
  return { total, itens, opcoes, totais, ...(quantos ? { quantos } : {}) };
}

export interface LinhaControle {
  nome: string;
  total: number;
  vezes: number;
  ultimo: { valor: number; dia: string };
}
/** O controle do período: quanto foi em cada coisa e em cada lugar. O pessoal fica fora. */
export function controle(compras: Investimento[]): { coisas: LinhaControle[]; lugares: LinhaControle[]; semDetalhe: number } {
  const chave = (t: string) => semAcento(t).toLowerCase().replace(/\s+/g, ' ').trim();
  const grupos = () => new Map<string, LinhaControle>();
  const [coisas, lugares] = [grupos(), grupos()];
  const por = (g: Map<string, LinhaControle>, nome: string, valor: number, dia: string) => {
    const k = chave(nome);
    const a = g.get(k);
    if (!a) g.set(k, { nome: nome.trim(), total: valor, vezes: 1, ultimo: { valor, dia } });
    else Object.assign(a, { total: a.total + valor, vezes: a.vezes + 1 });
  };
  let semDetalhe = 0;
  // da mais nova para a mais velha: o último valor é o da primeira que aparece
  for (const c of [...compras].sort((a, b) => b.dia.localeCompare(a.dia) || b.lancado.localeCompare(a.lancado))) {
    const daLoja = c.total - c.pessoal;
    if (daLoja > 0 && c.onde.trim()) por(lugares, c.onde, daLoja, c.dia);
    const ls = (c.linhas ?? []).filter((l) => l.destino !== 'pessoal');
    for (const l of ls) if (l.nome.trim()) por(coisas, l.nome, l.valor, c.dia);
    semDetalhe += Math.max(0, daLoja - ls.filter((l) => l.nome.trim()).reduce((a, l) => a + l.valor, 0));
  }
  const ordem = (g: Map<string, LinhaControle>) => [...g.values()].sort((a, b) => b.total - a.total);
  return { coisas: ordem(coisas), lugares: ordem(lugares), semDetalhe };
}
