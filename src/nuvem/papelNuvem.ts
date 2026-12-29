/**
 * O que cada papel pode mandar para a nuvem, antes de mandar (R1).
 * Tudo puro, para testar:
 *   - filtrarPorPapel: tira do lote o que o papel não pode gravar (a tela desfaz e avisa);
 *   - enviarSeparando: manda as vendas num lote próprio e, se a nuvem recusar um lote, manda uma a uma,
 *     separando só a recusada. Uma recusa nunca segura as vendas.
 *   - desfazerOps: volta, no retrato, as partes de gravações recusadas.
 */
import type { Papel } from '../core/lojas';
import type { Vitrine } from '../types';
import { vitrineDe } from '../core/vitrine';
import { CONFIG_CAIXA, podeGravar, TRAVA_LOJA_CONTATO, TRAVA_LOJA_VISUAL } from '../core/permissoes';
import { aplicarOps, del, igual, planejarEscritas, type Nuvem, type Op, type Raiz } from './modelo';

/** O documento como a nuvem tem agora (no formato que as regras enxergam). */
export function docDe(n: Nuvem, caminho: string[]): Record<string, unknown> | undefined {
  const [, , col, id] = caminho;
  // a nuvem de verdade ainda tem o custo antigo (legado) dentro dos documentos: as regras olham com ele
  if (caminho.length === 2) return (n.raiz ? { ...n.raiz, config: { ...n.legado.config, ...n.raiz.config } } : undefined) as Record<string, unknown> | undefined;
  if (col === 'meta') return (n.loja ?? undefined) as Record<string, unknown> | undefined;
  if (col === 'produtos') {
    const p = n.produtos.get(id);
    const c = n.legado.custos[id];
    return (p && c ? { ...p, custo: c.c, ...(c.a ? { custosAdicionais: c.a } : {}) } : p) as unknown as Record<string, unknown> | undefined;
  }
  if (col === 'vendasDia') {
    const d = n.dias.get(id);
    const leg = n.legado.vendas.get(id);
    if (!d) return undefined;
    if (!leg) return { dia: id, v: d };
    const v = Object.fromEntries(Object.entries(d).map(([vid, x]) => [vid, leg[vid] ? { ...x, itens: x.itens.map((i, k) => ({ ...i, custo: leg[vid][k] ?? null })) } : x]));
    return { dia: id, v };
  }
  return (n.col as Record<string, Map<string, unknown>>)[col]?.get(id) as Record<string, unknown> | undefined;
}

/** Que parte da tela a gravação mexe, em palavras do lojista. */
export function oQueE(op: Op): string {
  const [, , col] = op.caminho;
  if ((op as { trava?: boolean }).trava) return op.caminho.length === 2 ? 'a chave Pix' : 'o WhatsApp de vendas e o visual da loja';
  if (op.caminho.length === 2) return 'as configurações da loja';
  if (col === 'meta') return 'os dados e a página da loja';
  if (col === 'produtos') return 'produtos, preços e custos';
  if (col === 'vendasDia') return 'vendas já registradas';
  if (col === 'lotes') return 'lotes de compra';
  if (col === 'orcamentos') return 'orçamentos';
  if (col === 'clientes' || col === 'contas') return op.apagar ? 'apagar registros' : col;
  return 'esta parte do sistema';
}

/**
 * Prepara o lote para o papel: separa cada cancelamento de venda numa gravação própria (com `c`, como as regras pedem)
 * e tira o que o papel não pode gravar. Na raiz, guarda o que o caixa pode (vendas pausadas e lista de compras).
 * Devolve as gravações permitidas, as tiradas e o retrato que a nuvem terá (é o que a tela deve mostrar).
 */
export function filtrarPorPapel(papel: Papel | '', base: Nuvem, atual: Nuvem, suporte = false): { ops: Op[]; recusadas: Op[]; permitido: Nuvem } {
  if (papel === 'gerente') {
    // Pix, WhatsApp e visual ficam como o dono deixou; o resto do que o gerente mudou segue
    const t = manterTravados(base, atual, suporte);
    const ops = planejarEscritas(base, t.nuvem);
    return { ops, recusadas: t.mudou, permitido: ops.length ? aplicarOps(base, ops) : base };
  }
  const todas = planejarEscritas(base, atual);
  // o dono grava tudo; a base segue o que foi gravado (e mantém o legado até a limpeza)
  if (papel === 'dono') return { ops: todas, recusadas: [], permitido: todas.length ? aplicarOps(base, todas) : base };
  const ops: Op[] = [];
  const recusadas: Op[] = [];
  for (const op of todas) {
    for (const parte of separarCancelamentos(op, base)) {
      if (podeGravar(papel, parte, docDe(base, parte.caminho))) {
        ops.push(parte);
        continue;
      }
      // raiz: aproveita o que o caixa pode mudar dentro de config
      const so = parte.caminho.length === 2 ? soConfigDoCaixa(parte.caminho, base, atual) : null;
      if (so && podeGravar(papel, so, docDe(base, so.caminho))) ops.push(so);
      recusadas.push(parte);
    }
  }
  return { ops, recusadas, permitido: recusadas.length ? aplicarOps(base, ops) : atual };
}

type Obj = Record<string, unknown>;
const ler = (o: unknown, c: string[]): unknown => c.reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Obj)[k] : undefined), o);
const nada = (x: unknown) => x == null || (typeof x === 'string' && !x.trim());
/** Copia de `de` para `o` o valor em `c` (sem valor lá, tira daqui). Não muda o original. */
function repor(o: Obj, de: unknown, c: string[]): Obj {
  const [k, ...resto] = c;
  const n = { ...o };
  if (resto.length) {
    if (n[k] && typeof n[k] === 'object') n[k] = repor(n[k] as Obj, (de as Obj | undefined)?.[k], resto);
    else if (ler(de, c) !== undefined) n[k] = repor({}, (de as Obj)[k], resto);
    return n;
  }
  const v = (de as Obj | undefined)?.[k];
  if (v === undefined) delete n[k];
  else n[k] = v;
  return n;
}

const PIX = ['pixTipo', 'pixChave', 'pixNome', 'pixCidade', 'pixOriginal'].map((k) => ['config', 'orcamentoCfg', k]);
const PIX_VAZIO: Obj = { pixTipo: 'cnpj', pixChave: '', pixNome: '', pixCidade: '' };

/** O retrato com Pix, WhatsApp e visual como a nuvem tem (o dono é quem muda; o suporte também muda o visual). */
export function manterTravados(base: Nuvem, atual: Nuvem, suporte: boolean): { nuvem: Nuvem; mudou: Op[] } {
  const mudou: Op[] = [];
  let { loja, raiz } = atual;
  const voltar = (o: Obj, de: Obj, travas: string[][]) => {
    let mexeu = false;
    let avisa = false;
    for (const c of travas) {
      const a = ler(o, c);
      const b = ler(de, c);
      if ((nada(a) && nada(b)) || igual(a, b)) continue;
      // o visual guardado por uma versão antiga pode só estar escrito de outro jeito: repõe sem avisar
      const v = c[0] === 'vitrine' ? (c[1] as 'visual') : null;
      if (!v || !igual(vitrineDe(o as { vitrine?: Vitrine })[v], vitrineDe(de as { vitrine?: Vitrine })[v])) avisa = true;
      o = repor(o, de, c);
      mexeu = true;
    }
    return { o, mexeu, avisa };
  };
  if (base.loja && loja) {
    const r = voltar(loja as unknown as Obj, base.loja as unknown as Obj, suporte ? TRAVA_LOJA_CONTATO : [...TRAVA_LOJA_CONTATO, ...TRAVA_LOJA_VISUAL]);
    if (r.mexeu) {
      loja = r.o as unknown as Nuvem['loja'];
      if (r.avisa) mudou.push({ caminho: ['lojas', '', 'meta', 'loja'], trava: true } as Op);
    }
  }
  if (base.raiz && raiz) {
    // nunca teve orçamento configurado: a chave continua vazia
    const de = (base.raiz.config.orcamentoCfg ? base.raiz : { config: { orcamentoCfg: PIX_VAZIO } }) as unknown as Obj;
    if (raiz.config.orcamentoCfg && !igual(ler(raiz, ['config', 'orcamentoCfg', 'pixChave']) || '', ler(de, ['config', 'orcamentoCfg', 'pixChave']) || '') || (base.raiz.config.orcamentoCfg && raiz.config.orcamentoCfg)) {
      const r = voltar(raiz as unknown as Obj, de, PIX);
      if (r.mexeu) {
        raiz = r.o as unknown as Raiz;
        mudou.push({ caminho: ['lojas', ''], trava: true } as Op);
      }
    }
  }
  return { nuvem: loja !== atual.loja || raiz !== atual.raiz ? { ...atual, loja, raiz } : atual, mudou };
}

/** Vendas de um dia: as novas num lote; cada venda já existente que mudou (cancelamento) numa gravação própria com `c`. */
function separarCancelamentos(op: Op, base: Nuvem): Op[] {
  const [, , col, dia] = op.caminho;
  if (col !== 'vendasDia' || op.apagar || !op.dados) return [op];
  const v = (op.dados.v ?? {}) as Record<string, unknown>;
  const antes = base.dias.get(dia) ?? {};
  const novas = Object.keys(v).filter((id) => !(id in antes));
  const mudadas = Object.keys(v).filter((id) => id in antes);
  if (!mudadas.length) return [op];
  const r: Op[] = [];
  if (novas.length) r.push({ caminho: op.caminho, dados: { dia, v: Object.fromEntries(novas.map((id) => [id, v[id]])) }, campos: [['dia'], ...novas.map((id) => ['v', id])] });
  for (const id of mudadas) r.push({ caminho: op.caminho, dados: { dia, v: { [id]: v[id] }, c: id }, campos: [['dia'], ['v', id], ['c']] });
  return r;
}

function soConfigDoCaixa(caminho: string[], base: Nuvem, atual: Nuvem): Op | null {
  if (!base.raiz || !atual.raiz) return null;
  const antes = base.raiz.config as Record<string, unknown>;
  const depois = atual.raiz.config as Record<string, unknown>;
  const config: Record<string, unknown> = {};
  for (const k of CONFIG_CAIXA) if (!igual(antes[k], depois[k])) config[k] = depois[k] === undefined ? del() : depois[k];
  const chaves = Object.keys(config);
  return chaves.length ? { caminho, dados: { config }, campos: chaves.map((k) => ['config', k]) } : null;
}

/** Recusa de permissão (Firestore e nuvem falsa). */
export const ehRecusa = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

/**
 * Manda as gravações: vendas (e o estoque que elas movem) num lote, o resto em outro.
 * Cancelamentos (com `c`) vão um por vez. Se a nuvem recusar um lote, manda cada gravação sozinha;
 * as recusadas voltam na lista, as outras chegam. Outros erros (sem internet etc.) sobem.
 */
export async function enviarSeparando(gravar: (ops: Op[]) => Promise<void>, ops: Op[]): Promise<{ recusadas: Op[] }> {
  const ehVenda = (o: Op) => o.caminho[2] === 'vendasDia' || o.caminho[2] === 'caixas';
  const sozinhas = ops.filter((o) => o.dados && 'c' in o.dados);
  const resto = ops.filter((o) => !sozinhas.includes(o));
  const lotes = [resto.filter(ehVenda), resto.filter((o) => !ehVenda(o)), ...sozinhas.map((o) => [o])].filter((l) => l.length);
  const recusadas: Op[] = [];
  await Promise.all(
    lotes.map(async (lote) => {
      try {
        await gravar(lote);
      } catch (e) {
        if (!ehRecusa(e) || lote.length === 1) {
          if (ehRecusa(e)) recusadas.push(...lote);
          else throw e;
          return;
        }
        for (const op of lote) {
          try {
            await gravar([op]);
          } catch (e2) {
            if (!ehRecusa(e2)) throw e2;
            recusadas.push(op);
          }
        }
      }
    }),
  );
  return { recusadas };
}

/** Volta, no retrato `n`, as partes mexidas pelas gravações recusadas, como estavam em `antes`. */
export function desfazerOps(n: Nuvem, antes: Nuvem, ops: Op[]): Nuvem {
  const r: Nuvem = { ...n, produtos: new Map(n.produtos), dias: new Map(n.dias), col: { ...n.col } };
  for (const op of ops) {
    const [, , col, id] = op.caminho;
    if (op.caminho.length === 2) {
      if (!antes.raiz || !op.campos || !r.raiz) r.raiz = antes.raiz;
      else {
        const x = { ...r.raiz } as Record<string, unknown>;
        for (const [k] of op.campos) x[k] = (antes.raiz as unknown as Record<string, unknown>)[k];
        r.raiz = x as unknown as Raiz;
      }
    } else if (col === 'meta') r.loja = antes.loja;
    else if (col === 'produtos') {
      const p = antes.produtos.get(id);
      if (p) r.produtos.set(id, p);
      else r.produtos.delete(id);
    } else if (col === 'vendasDia') {
      const dia = { ...(r.dias.get(id) ?? {}) };
      const velho = antes.dias.get(id) ?? {};
      for (const vid of Object.keys((op.dados?.v ?? {}) as object)) {
        if (velho[vid]) dia[vid] = velho[vid];
        else delete dia[vid];
      }
      if (Object.keys(dia).length) r.dias.set(id, dia);
      else r.dias.delete(id);
    } else if (col in r.col) {
      const k = col as keyof Nuvem['col'];
      const m = new Map(r.col[k]);
      const x = antes.col[k].get(id);
      if (x) m.set(id, x);
      else m.delete(id);
      r.col = { ...r.col, [k]: m };
    }
  }
  return r;
}
