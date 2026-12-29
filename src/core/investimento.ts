/**
 * Investimento do dia: as compras da loja, com ou sem foto da nota. A pessoa diz quanto foi para vender,
 * quanto foi para usar na loja e quanto era pessoal (fica fora). "Ficou do dia" é dinheiro, não é lucro:
 * o lucro continua contando só o custo do que foi vendido.
 */
import type { Caixa, Lote, Venda } from '../types';
import { calcularLote } from './lote';
import { newId } from './normalize';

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
      return c(q.valor) ? [{ nome: s(q.nome, 80), valor: c(q.valor), destino: q.destino === 'loja' || q.destino === 'pessoal' ? q.destino : 'vender' } as LinhaCompra] : [];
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
  return { faturou, taxas, fiado, investiu, ficou: faturou - taxas - fiado - investiu };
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
export type LinhaLida = LinhaCompra & { duvida?: true };
export interface CupomLido {
  total: number | null;
  itens: LinhaLida[];
}
/** Quanto dá para confiar numa leitura: a soma bater com o total vale mais que tudo; depois, chegar perto e ter mais itens. */
export function notaDaLeitura({ total, itens }: CupomLido): number {
  if (!itens.length) return total ? 1 : 0;
  const soma = itens.reduce((a, i) => a + i.valor, 0);
  if (!total) return 10 + itens.length;
  const erro = Math.abs(soma - total) / total;
  return Math.abs(soma - total) <= 2 ? 1000 + itens.length : 20 + 400 * Math.max(0, 1 - erro) + itens.length;
}

/** Fim da linha do item: quantidade, unidade, "x", preço e o que vier depois. Aceita as trocas comuns da foto (5 por S, 1 por J, KG por K6). */
const QTD_PRECO = /(?:^|\s)([\dSJIlOo]{1,4}(?:[.,]\s?[\dSOo]{1,4})?|(?=UN\b))\s?(UN[DI]?|UM|KG|K6G?|PCT?|PT|CX|LT?|G|FD|BD|DZ|EM)?\s?(?:[xXyY*×]|«<?«?)\s?(?:R\$)?\s?(\d{1,4})\s?[.,\s]\s?(\d{2})\d?(?=\s|$)(.*)$/;
const numero = (t: string) => Number(t.replace(/S/g, '5').replace(/[JIl]/g, '1').replace(/[Oo]/g, '0').replace(/\s/g, '').replace(',', '.'));

/** Tira o número do item e o código do começo, mesmo com letra trocada por número. */
function semCodigo(l: string): string {
  const codigo = (t = '') => t.length >= 4 && t.replace(/\D/g, '').length / t.length >= 0.5 && !/^\d+(ML|KG|GR?|LT?|UN)$/i.test(t);
  const p = l.split(' ');
  if (codigo(p[1]) && p[0].length <= 5 && /\d/.test(p[0])) return p.slice(2).join(' ');
  if (codigo(p[0])) return p.slice(1).join(' ');
  return l.replace(/^\d{1,3}\s+(?=\S)/, '');
}

/** Muda só um algarismo (3,97 por 8,97)? */
const umAlgarismo = (a: number, b: number) => {
  const [x, y] = [String(a), String(b)];
  return x.length === y.length && [...x].filter((d, i) => d !== y[i]).length === 1;
};

/**
 * Cada item tem o valor lido e, às vezes, outro (quantidade x preço). Acha a combinação que fecha com o total.
 * Com poucas dúvidas, aceita trocar um algarismo de um item. Com muitas, qualquer soma fecha por acaso: não conserta.
 */
function fechar(opcoes: number[][], alvo: number): number[] | null {
  const duvidosos = opcoes.map((o, i) => (o.length > 1 ? i : -1)).filter((i) => i >= 0);
  const base = opcoes.map((o) => o[0]);
  if (duvidosos.length > 5) return null;
  for (const trocar of duvidosos.length > 2 ? [false] : [false, true])
    for (let k = 0; k < 1 << duvidosos.length; k++) {
      const v = [...base];
      duvidosos.forEach((i, b) => (v[i] = opcoes[i][(k >> b) & 1]));
      const falta = alvo - v.reduce((a, x) => a + x, 0);
      if (Math.abs(falta) <= (duvidosos.length > 2 ? 0 : 2)) return v;
      if (!trocar) continue;
      const i = duvidosos.find((j) => v[j] + falta > 0 && opcoes[j].some((x) => umAlgarismo(x, v[j] + falta)));
      if (i != null) {
        v[i] += falta;
        return v;
      }
    }
  return null;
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
  let comecou = false;
  for (const bruta of ls) {
    const l = limparLinha(bruta);
    const L = semAcento(l).toUpperCase();
    if (!L) continue;
    // daqui para baixo é pagamento, tributo e propaganda
    if (comecou && /^(QTD|QTDE|QUANT)\w*\.? ?(TOTAL|DE ITENS)|SUB ?-?TOTAL|VALOR (TOTAL|A PAGAR)|^TOTAL|FORMA (DE )?PAG/.test(L)) {
      for (const d of ls.map(limparLinha)) if (/^(TOTAL )?DESCONTO/i.test(semAcento(d)) && !desconto) desconto = cents(d.match(new RegExp(`${VALOR}\\D*$`)));
      break;
    }
    if (/CNPJ|CPF|\bIE\b|INSCR|ENDERECO|\bCEP\b|DOCUMENTO|CUPOM|NFC|DANFE|EXTRATO|CODIGO|DESCRICAO|^ITEM\b|\bUN ?VL|WWW|TEL/.test(L) && !/\d[,.]\d{2}\D*$/.test(L)) continue;
    const conta = l.match(QTD_PRECO);
    // o valor da linha é o último número; numa linha com conta, só o que vem depois do preço
    const fim = (conta ? conta[5] : l).match(new RegExp(`(?:^|\\s)(?:R\\$\\s?)?${VALOR}\\d?\\s*[A-Z*]{0,3}\\s*$`)) ?? (conta ? conta[5] : '').match(/(?:^|\s)(\d+)\s?[,.]\s?(\d{2})\d\s*$/);
    const feita = conta?.[1] ? Math.round(numero(conta[1]) * (Number(conta[3]) * 100 + Number(conta[4]))) : 0;
    const limpo = semCodigo((conta ? l.slice(0, conta.index) : l).trim())
      .replace(/\s+\d+(?:[.,]\d+)?\s?(?:UN|UND|KG|PC|PCT|CX|LT|FD|BD|DZ)\s+\d+[.,]\d{2}.*$/i, '')
      .replace(new RegExp(`\\s+(?:R\\$\\s?)?${VALOR}\\s*[A-Z*]{0,3}\\s*$`), '')
      .trim();
    const temNome = (semAcento(limpo).match(/[A-Za-z]/g) ?? []).length >= 3;
    if (!fim && !(conta && feita)) {
      if (temNome) nome = limpo;
      continue;
    }
    const lido = cents(fim);
    const v = lido || feita;
    const n = temNome ? limpo : nome;
    if (!v || !n) continue;
    comecou = true;
    nome = '';
    const bonito = n.replace(/\s+/g, ' ').replace(/ [a-z]$/i, '').slice(0, 80);
    const bate = !feita || (lido ? Math.abs(lido - feita) <= 1 : !conta![5].trim());
    itens.push({ nome: bonito.charAt(0).toUpperCase() + bonito.slice(1).toLowerCase(), valor: v, destino: PARA_A_LOJA.test(`${semAcento(n).toUpperCase()} `) ? 'loja' : 'vender', ...(bate ? {} : { duvida: true as const }) });
    opcoes.push(bate ? [v] : [v, feita]);
  }
  // confere a soma com o total e, se o total saiu errado, com o que foi pago
  if (itens.length) {
    const pagos = ls.map((l) => semAcento(l).toUpperCase()).filter((l) => /\b(PIX|CARTAO|CREDITO|DEBITO)\b/.test(l)).map((l) => cents(l.match(new RegExp(`${VALOR}\\s*$`))));
    for (const [alvo, t] of [[total, total], [total && desconto ? total + desconto : 0, total], ...pagos.map((p) => [p, p])] as [number | null, number | null][]) {
      const v = alvo ? fechar(opcoes, alvo) : null;
      if (!v) continue;
      itens.forEach((i, k) => {
        i.valor = v[k];
        delete i.duvida;
      });
      total = t;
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
  return { total, itens };
}
