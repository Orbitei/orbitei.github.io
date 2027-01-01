import { lerDeclaracao } from './declaracao';
import { plataformasDe } from './plataformas';
import { lerInvestimentos } from './investimento';
import { ehRegime } from './regime';
import { lerFichas } from './ficha';
import type { FixedCost, InstallmentFee, ListaCompras, ListState, Lote, LoteItem, Product, Settings, StoreInfo, VariableCost, Venda, VendaItem, VendaPausada } from '../types';
import { edicoesDe } from '../export/modelos/edicao';
import { defaultSettings, defaultStore } from './defaults';
import { etiquetasDe, nutricaoDe } from './etiquetas';
import { estilosDe, fontesDe } from './estilosArte';
import { imagensDe } from './entrada';
import { cfgOrcamento, orcamentosDe } from './orcamentos';
import { clientesDe } from './clientes';
import { fidelidadeDe } from './fidelidade';
import { caixasDe } from './caixa';
import { contasDe } from './contas';
import { newId, newKey } from './normalize';
import { paymentOptions } from './pricing';
import { vitrineDe } from './vitrine';
import { balancaDe } from './balanca';
import { integracoesDe } from './eventos';
import { ajustesDe, segmentoDe } from './segmentos';

/**
 * Backup em texto (.txt): cabeçalho legível + os dados em JSON.
 * É só um arquivo no computador da pessoa: não usa servidor, banco nem navegador para guardar.
 */
export const BACKUP_MARK = 'temperei-backup';
export const BACKUP_VERSAO = 1;
const SEPARADOR = '-----DADOS (não edite daqui para baixo)-----';

export interface BackupLido {
  lista: ListState;
  loja: StoreInfo;
  config: Settings;
  geradoEm: string | null;
  /** produtos do arquivo que foram ignorados por estarem incompletos */
  ignorados: number;
}

export type ResultadoBackup = ({ ok: true } & BackupLido) | { ok: false; motivo: string };

export function criarBackup(lista: ListState, loja: StoreInfo, config: Settings, quando: Date = new Date()): string {
  const n = lista.produtos.length;
  const cab = [
    'BACKUP DO SISTEMA DE PRECIFICAÇÃO',
    `Lista: ${lista.nome}`,
    `Gerado em: ${quando.toLocaleString('pt-BR')}`,
    `Produtos: ${n} · Categorias: ${lista.categorias.length}`,
    '',
    'Este arquivo guarda produtos, categorias, dados da loja, custos, taxas e margens.',
    'Para voltar a este ponto: no sistema, abra "Salvar em Excel" e use "Restaurar backup".',
    SEPARADOR,
  ];
  const dados = { app: BACKUP_MARK, versao: BACKUP_VERSAO, geradoEm: quando.toISOString(), lista, loja, config };
  return cab.join('\n') + '\n' + JSON.stringify(dados, null, 1) + '\n';
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const numOr = (v: unknown, d: number): number => num(v) ?? d;
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);

function lerProduto(v: unknown): Product | null {
  if (!isObj(v)) return null;
  const nome = str(v.nome).trim();
  if (!nome) return null;
  const p: Product = {
    id: str(v.id) || newId(),
    nome,
    categoria: str(v.categoria),
    unidade: str(v.unidade) || 'un',
    custo: num(v.custo),
    custosAdicionais: numOr(v.custosAdicionais, 0),
    venda: num(v.venda),
    propQtd: num(v.propQtd),
    propUnidade: typeof v.propUnidade === 'string' ? v.propUnidade : null,
    observacoes: str(v.observacoes),
  };
  if (v.estoque !== undefined) p.estoque = num(v.estoque);
  if (num(v.estoqueMinimo) != null) p.estoqueMinimo = num(v.estoqueMinimo);
  if (/^\d{8,14}$/.test(str(v.ean))) p.ean = str(v.ean);
  if (v.conteudoQtd !== undefined) p.conteudoQtd = num(v.conteudoQtd);
  if (v.conteudoUnidade !== undefined) p.conteudoUnidade = typeof v.conteudoUnidade === 'string' ? v.conteudoUnidade : null;
  if (typeof v.plu === 'number' && Number.isInteger(v.plu) && v.plu > 0 && v.plu <= 999999) p.plu = v.plu;
  if (str(v.nomeBalanca).trim()) p.nomeBalanca = str(v.nomeBalanca).trim().slice(0, 25);
  if (typeof v.ingredientes === 'string' && v.ingredientes.trim()) p.ingredientes = v.ingredientes;
  const nutri = nutricaoDe(v.nutricao);
  if (nutri) p.nutricao = nutri;
  if (v.gluten === 'contem' || v.gluten === 'nao-contem') p.gluten = v.gluten;
  if (str(v.alergenicos).trim()) p.alergenicos = str(v.alergenicos);
  if (str(v.modoUso).trim()) p.modoUso = str(v.modoUso);
  if (v.especiariaPura === true) p.especiariaPura = true;
  if (v.esgotado === true) p.esgotado = true;
  if (str(v.chamada).trim()) p.chamada = str(v.chamada).slice(0, 200);
  if (typeof v.foto === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v.foto) && v.foto.length < 60000) p.foto = v.foto;
  if (typeof v.cor === 'string' && /^#[0-9a-f]{6}$/i.test(v.cor)) p.cor = v.cor;
  if (typeof v.fotoG === 'string' && /^foto-[a-z0-9]{6,40}$/.test(v.fotoG)) p.fotoG = v.fotoG;
  if (typeof v.fotoD === 'string' && /^foto-[a-z0-9]{6,40}$/.test(v.fotoD)) p.fotoD = v.fotoD;
  if (v.arteD === 'recorte' || v.arteD === 'mescla' || v.arteD === 'cartao') p.arteD = v.arteD;
  if (num(v.precoIfood) != null && (v.precoIfood as number) > 0) p.precoIfood = Math.round(v.precoIfood as number);
  if (isObj(v.precosApps)) {
    const pa = Object.fromEntries(Object.entries(v.precosApps).filter(([k, x]) => /^[a-z0-9-]{1,40}$/i.test(k) && typeof x === 'number' && x > 0).map(([k, x]) => [k, Math.round(x as number)]));
    if (Object.keys(pa).length) p.precosApps = pa;
  }
  if (isObj(v.promo) && num(v.promo.preco) != null && (v.promo.preco as number) > 0)
    p.promo = { preco: v.promo.preco as number, ate: /^\d{4}-\d{2}-\d{2}$/.test(str(v.promo.ate)) ? str(v.promo.ate) : '', selo: str(v.promo.selo).slice(0, 24) };
  return p;
}

function lerVariavel(c: Record<string, unknown>): VariableCost {
  const v: VariableCost = { id: str(c.id) || newKey(), descricao: str(c.descricao), tipo: c.tipo as VariableCost['tipo'], valor: c.valor as number };
  if (c.tipo === 'valor' && isObj(c.lote) && num(c.lote.total) != null && num(c.lote.qtd) != null && (c.lote.qtd as number) > 0) {
    v.lote = { total: c.lote.total as number, qtd: c.lote.qtd as number };
  }
  return v;
}

const cent = (v: unknown): number => {
  const n = num(v);
  return n != null && n >= 0 ? Math.round(n) : 0;
};

function lerLote(raw: unknown): Lote | null {
  if (!isObj(raw) || !Array.isArray(raw.itens)) return null;
  const itens: LoteItem[] = raw.itens.flatMap((i) => {
    if (!isObj(i)) return [];
    const nome = str(i.nome).trim();
    const produtoId = typeof i.produtoId === 'string' && i.produtoId ? i.produtoId : null;
    if (!nome && !produtoId) return [];
    return [{
      id: str(i.id) || newKey(),
      nome,
      produtoId,
      categoria: str(i.categoria),
      ncm: str(i.ncm),
      unidade: str(i.unidade) || 'kg',
      qtd: Math.max(0, numOr(i.qtd, 0)),
      valor: cent(i.valor),
      desconto: cent(i.desconto),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(str(i.validade)) ? { validade: str(i.validade) } : {}),
      ...(numOr(i.conteudoQtd, 0) > 0 && ['g', 'kg', 'ml', 'L'].includes(str(i.conteudoUnidade)) ? { conteudoQtd: numOr(i.conteudoQtd, 0), conteudoUnidade: str(i.conteudoUnidade) } : {}),
    }];
  });
  const l: Lote = {
    id: str(raw.id) || newKey(),
    data: str(raw.data),
    fornecedor: str(raw.fornecedor),
    numero: str(raw.numero),
    frete: cent(raw.frete),
    juros: cent(raw.juros),
    outras: cent(raw.outras),
    desconto: cent(raw.desconto),
    rateio: raw.rateio === 'valor' ? 'valor' : 'peso',
    custo: raw.custo === 'ultimo' ? 'ultimo' : 'medio',
    itens,
  };
  if (typeof raw.aplicadoEm === 'string') l.aplicadoEm = raw.aplicadoEm;
  if (typeof raw.compra === 'string') l.compra = raw.compra;
  if (isObj(raw.preco)) {
    const r = raw.preco;
    l.preco = {
      modo: r.modo === 'multiplicador' || r.modo === 'sugerido' ? r.modo : 'manter',
      fator: num(r.fator) != null && (r.fator as number) > 0 ? (r.fator as number) : 2,
      passo: [1, 10, 50, 100].includes(r.passo as number) ? (r.passo as number) : 50,
    };
  }
  return l;
}

export function lerVenda(raw: unknown): Venda | null {
  if (!isObj(raw) || !Array.isArray(raw.itens) || typeof raw.quando !== 'string') return null;
  const itens: VendaItem[] = raw.itens.flatMap((i) =>
    isObj(i) && typeof i.produtoId === 'string' && num(i.qtd) != null && num(i.total) != null
      ? [{ produtoId: i.produtoId, nome: str(i.nome), qtd: i.qtd as number, unidade: str(i.unidade) || 'un', total: i.total as number, custo: num(i.custo), ...(cent(i.desconto) > 0 ? { desconto: cent(i.desconto) } : {}) }]
      : [],
  );
  if (itens.length === 0) return null;
  const v: Venda = {
    id: str(raw.id) || newKey(),
    quando: raw.quando,
    itens,
    desconto: cent(raw.desconto),
    total: cent(raw.total),
    pagamento: str(raw.pagamento) || 'pix',
    pagamentoLabel: str(raw.pagamentoLabel) || 'Dinheiro ou Pix',
    taxa: cent(raw.taxa),
    cliente: str(raw.cliente),
    ...(str(raw.clienteId) ? { clienteId: str(raw.clienteId) } : {}),
    ...(str(raw.por) ? { por: str(raw.por) } : {}),
  };
  if (Array.isArray(raw.pagamentos)) {
    const pags = raw.pagamentos.flatMap((pg) => (isObj(pg) && typeof pg.forma === 'string' ? [{ forma: pg.forma, label: str(pg.label) || pg.forma, valor: cent(pg.valor), taxa: cent(pg.taxa) }] : []));
    if (pags.length) v.pagamentos = pags;
  }
  if (cent(raw.troco) > 0) v.troco = cent(raw.troco);
  if (typeof raw.cancelada === 'string') v.cancelada = raw.cancelada;
  if (typeof raw.lancadaEm === 'string') v.lancadaEm = raw.lancadaEm;
  if (typeof raw.editada === 'string') v.editada = raw.editada;
  if (typeof raw.cupom === 'string' && /^[A-Z0-9]{1,20}$/.test(raw.cupom)) v.cupom = raw.cupom;
  if (typeof raw.canal === 'string' && /^[a-z0-9-]{1,40}$/i.test(raw.canal)) v.canal = raw.canal;
  if (v.canal && raw.taxaAInformar === true) v.taxaAInformar = true;
  if (typeof raw.entrega === 'number' && raw.entrega > 0) v.entrega = Math.round(raw.entrega);
  if (Array.isArray(raw.baixa)) {
    const l = raw.baixa.slice(0, 100).flatMap((b) => (isObj(b) && str(b.produtoId) && (num(b.qtd) ?? 0) > 0 ? [{ produtoId: str(b.produtoId), qtd: b.qtd as number, unidade: str(b.unidade) || 'un' }] : []));
    if (l.length) v.baixa = l;
  }
  return v;
}

function lerPausada(raw: unknown): VendaPausada | null {
  if (!isObj(raw) || !Array.isArray(raw.linhas)) return null;
  const linhas = raw.linhas.flatMap((l) =>
    isObj(l) && typeof l.produtoId === 'string' && num(l.qtd) != null && (l.qtd as number) > 0
      ? [{ produtoId: l.produtoId, qtd: l.qtd as number, unidade: str(l.unidade) || 'un', ...(num(l.total) != null ? { total: l.total as number } : {}), ...(str(l.desconto) ? { desconto: str(l.desconto) } : {}), ...(str(l.extra) ? { extra: str(l.extra) } : {}), ...(cent(l.adCusto) > 0 ? { adCusto: cent(l.adCusto) } : {}) }]
      : [],
  );
  if (!linhas.length) return null;
  return { id: str(raw.id) || newKey(), quando: str(raw.quando), cliente: str(raw.cliente), ...(str(raw.clienteId) ? { clienteId: str(raw.clienteId) } : {}), linhas, ...(num(raw.desconto) != null && (raw.desconto as number) > 0 ? { desconto: Math.round(raw.desconto as number) } : {}), ...(num(raw.descontoPct) != null && (raw.descontoPct as number) > 0 ? { descontoPct: raw.descontoPct as number } : {}), ...(str(raw.cupom) ? { cupom: str(raw.cupom).slice(0, 20) } : {}), ...(cent(raw.entrega) > 0 ? { entrega: cent(raw.entrega) } : {}), ...(str(raw.forma) ? { forma: str(raw.forma) } : {}), ...(str(raw.pedido) ? { pedido: str(raw.pedido) } : {}) };
}

function lerCompras(raw: unknown): ListaCompras | null {
  if (!isObj(raw)) return null;
  const itens = (Array.isArray(raw.itens) ? raw.itens : []).flatMap((i) =>
    isObj(i) && typeof i.produtoId === 'string' && num(i.qtd) != null && (i.qtd as number) > 0 ? [{ produtoId: i.produtoId, qtd: i.qtd as number, unidade: str(i.unidade) || 'kg' }] : [],
  );
  return { fornecedor: str(raw.fornecedor), telefone: str(raw.telefone), obs: str(raw.obs), itens };
}

function lerConfig(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const fixos: FixedCost[] = (Array.isArray(raw.custosFixos) ? raw.custosFixos : []).flatMap((c) =>
    isObj(c) && num(c.valor) != null ? [{ id: str(c.id) || newKey(), descricao: str(c.descricao), valor: c.valor as number }] : [],
  );
  const variaveis: VariableCost[] = (Array.isArray(raw.custosVariaveis) ? raw.custosVariaveis : []).flatMap((c) =>
    isObj(c) && num(c.valor) != null && (c.tipo === 'percentual' || c.tipo === 'valor' || c.tipo === 'percentualCusto')
      ? [lerVariavel(c)]
      : [],
  );
  const t = isObj(raw.taxas) ? raw.taxas : {};
  const parcelado: InstallmentFee[] = Array.isArray(t.parcelado)
    ? t.parcelado.flatMap((p) => (isObj(p) && num(p.parcelas) != null && num(p.taxa) != null ? [{ id: str(p.id) || newKey(), parcelas: p.parcelas as number, taxa: p.taxa as number }] : []))
    : d.taxas.parcelado;
  const m = isObj(raw.margem) ? raw.margem : {};
  const r = isObj(raw.rateio) ? raw.rateio : {};
  const cfg: Settings = {
    custosFixos: fixos,
    custosVariaveis: variaveis,
    perdaPct: numOr(raw.perdaPct, 0),
    taxas: { debito: numOr(t.debito, 0), creditoVista: numOr(t.creditoVista, 0), parcelado },
    pagamentoBase: str(raw.pagamentoBase) || 'credito_vista',
    margem: { modo: m.modo === 'markup' ? 'markup' : 'margem', valor: numOr(m.valor, d.margem.valor) },
    rateio: {
      metodo: r.metodo === 'quantidade' ? 'quantidade' : 'faturamento',
      faturamentoPrevisto: numOr(r.faturamentoPrevisto, 0),
      quantidadePrevista: numOr(r.quantidadePrevista, 0),
    },
  };
  if (Array.isArray(raw.lotes)) cfg.lotes = raw.lotes.flatMap((l) => {
    const x = lerLote(l);
    return x ? [x] : [];
  });
  const inv = lerInvestimentos(raw.investimentos);
  if (inv.length) cfg.investimentos = inv;
  if (Array.isArray(raw.vendas)) cfg.vendas = raw.vendas.flatMap((v) => {
    const x = lerVenda(v);
    return x ? [x] : [];
  });
  if (isObj(raw.balanca)) cfg.balanca = balancaDe(raw.balanca);
  if (typeof raw.segmento === 'string' && segmentoDe(raw.segmento)) cfg.segmento = raw.segmento;
  if (raw.mostrarTudo === true) cfg.mostrarTudo = true;
  if (raw.menuInteiro === true) cfg.menuInteiro = true;
  const pecas = ajustesDe(raw.pecas);
  if (pecas) cfg.pecas = pecas;
  const integ = integracoesDe(raw.integracoes);
  if (integ) cfg.integracoes = integ;
  if (num(raw.proLabore) != null && (raw.proLabore as number) >= 0) cfg.proLabore = raw.proLabore as number;
  const contas = contasDe(raw.contas);
  if (contas?.length) cfg.contas = contas;
  if (num(raw.prazoFiado) != null) cfg.prazoFiado = Math.max(1, Math.round(raw.prazoFiado as number));
  const fid = fidelidadeDe(raw.fidelidade);
  if (fid) cfg.fidelidade = fid;
  if (ehRegime(raw.regime)) cfg.regime = raw.regime;
  if (/^\d{4}-\d{2}$/.test(str(raw.meiAbertura))) cfg.meiAbertura = str(raw.meiAbertura);
  const decl = lerDeclaracao(raw.declaracao);
  if (decl) cfg.declaracao = decl;
  if (Array.isArray(raw.meiOutras)) cfg.meiOutras = raw.meiOutras.filter((x): x is string => typeof x === 'string' && /^[a-z0-9-]{1,60}$/.test(x)).slice(0, 20);
  const plats = plataformasDe(raw.plataformas);
  if (plats) cfg.plataformas = plats;
  else if (isObj(raw.ifood)) cfg.ifood = raw.ifood;
  const caixas = caixasDe(raw.caixas);
  if (caixas?.length) cfg.caixas = caixas;
  const clientes = clientesDe(raw.clientes);
  if (clientes?.length) cfg.clientes = clientes;
  const orcamentos = orcamentosDe(raw.orcamentos);
  if (orcamentos?.length) cfg.orcamentos = orcamentos;
  if (isObj(raw.orcamentoCfg)) cfg.orcamentoCfg = cfgOrcamento(raw.orcamentoCfg);
  const etiquetas = etiquetasDe(raw.etiquetas);
  if (etiquetas?.length) cfg.etiquetas = etiquetas;
  if (Array.isArray(raw.vendasPausadas)) cfg.vendasPausadas = raw.vendasPausadas.flatMap((x) => {
    const y = lerPausada(x);
    return y ? [y] : [];
  });
  if (isObj(raw.postaAi)) {
    const pa = raw.postaAi;
    const estilos = estilosDe(pa.estilos);
    const postados = isObj(pa.postados) ? Object.fromEntries(Object.entries(pa.postados).filter(([, v]) => typeof v === 'string')) as Record<string, string> : undefined;
    cfg.postaAi = {
      ...(estilos?.length ? { estilos } : {}),
      ...(postados && Object.keys(postados).length ? { postados } : {}),
      ...(typeof pa.cidade === 'string' && pa.cidade.trim() ? { cidade: pa.cidade.slice(0, 60) } : {}),
    };
  }
  const pdf = edicoesDe(raw.cardapioPdf);
  if (pdf) cfg.cardapioPdf = pdf;
  const fontes = fontesDe(raw.fontes);
  if (fontes?.length) cfg.fontes = fontes;
  const imagens = imagensDe(raw.imagens);
  if (imagens?.length) cfg.imagens = imagens;
  const compras = lerCompras(raw.compras);
  if (compras) cfg.compras = compras;
  const fichas = lerFichas(raw.fichas);
  if (fichas && (fichas.insumos.length || fichas.fichas.length)) cfg.fichas = fichas;
  if (isObj(raw.noCombo)) {
    const m = Object.entries(raw.noCombo).flatMap(([k, l]) => {
      const itens = Array.isArray(l) ? l.slice(0, 30).flatMap((i) => (isObj(i) && str(i.id) && (num(i.qtd) ?? 0) > 0 ? [{ id: str(i.id), qtd: i.qtd as number }] : [])) : [];
      return itens.length ? [[k, itens] as const] : [];
    });
    if (m.length) cfg.noCombo = Object.fromEntries(m);
  }
  // extras de restaurante da importação do JottaV (gravados por este sistema)
  if (isObj(raw.restaurante) && (raw.restaurante.origem === 'jottav' || raw.restaurante.origem === 'orbitei')) cfg.restaurante = raw.restaurante as unknown as Settings['restaurante'];
  // forma de pagamento que não existe mais (ex.: parcela removida) volta para o crédito à vista
  if (!paymentOptions(cfg).some((p) => p.id === cfg.pagamentoBase)) cfg.pagamentoBase = 'credito_vista';
  return cfg;
}

function lerLoja(raw: unknown): StoreInfo {
  const d = defaultStore();
  if (!isObj(raw)) return d;
  const c = isObj(raw.cores) ? raw.cores : {};
  const cor = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : def);
  return {
    nomeFantasia: str(raw.nomeFantasia, d.nomeFantasia),
    razaoSocial: str(raw.razaoSocial),
    cnpj: str(raw.cnpj),
    endereco: str(raw.endereco),
    telefone: str(raw.telefone),
    informacoes: str(raw.informacoes),
    logo: typeof raw.logo === 'string' && raw.logo.startsWith('data:image/') ? raw.logo : null,
    cores: { primaria: cor(c.primaria, d.cores.primaria), destaque: cor(c.destaque, d.cores.destaque), fundo: cor(c.fundo, d.cores.fundo) },
    ...(isObj(raw.vitrine) ? { vitrine: vitrineDe({ vitrine: raw.vitrine as unknown as StoreInfo['vitrine'] }) } : {}),
  };
}

const FOTO_FORA = '__foto-fora';
/** Tira as imagens pesadas (cópia da nuvem de loja com muita foto); no lugar fica uma marca para repor ao restaurar. */
export function semImagens<T>(v: T): T {
  if (typeof v === 'string') return (/^data:(image|font|application)\//.test(v) && v.length > 400 ? FOTO_FORA : v) as T;
  if (Array.isArray(v)) return v.map(semImagens) as T;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, semImagens(x)])) as T;
  return v;
}
/** Põe de volta, onde a cópia ficou sem imagem, a imagem que a loja tem hoje (mesmo item, mesmo campo). */
export function reporImagens(v: unknown, atual: unknown): unknown {
  if (v === FOTO_FORA) return typeof atual === 'string' && atual.startsWith('data:') ? atual : '';
  if (Array.isArray(v)) {
    const l = Array.isArray(atual) ? atual : [];
    return v.map((x, i) => reporImagens(x, isObj(x) && 'id' in x ? l.find((y) => isObj(y) && y.id === x.id) : l[i]));
  }
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, reporImagens(x, isObj(atual) ? atual[k] : undefined)]));
  return v;
}

/** Registros do dia a dia que nunca somem ao restaurar. */
const REGISTROS = ['vendas', 'clientes', 'contas', 'caixas', 'orcamentos', 'lotes', 'investimentos'] as const;
/**
 * Restaurar volta produtos, preços, custos e configurações ao que eram na cópia, mas vendas, clientes, contas,
 * caixas, orçamentos e compras feitos depois continuam. No que existe dos dois lados vale o de agora (mais novo).
 */
export function juntarRestaurado(atual: Settings, copia: Settings): Settings {
  const r = { ...copia } as Settings;
  for (const k of REGISTROS) {
    const a = (atual[k] ?? []) as { id: string }[];
    if (!a.length) continue;
    const ids = new Set(a.map((x) => x.id));
    const todos = [...a, ...((copia[k] ?? []) as { id: string }[]).filter((x) => !ids.has(x.id))];
    if (k === 'vendas') (todos as unknown as Venda[]).sort((x, y) => y.quando.localeCompare(x.quando));
    (r as unknown as Record<string, unknown>)[k] = todos;
  }
  if (atual.ultimaCopia) r.ultimaCopia = atual.ultimaCopia;
  if (atual.ultimoDownload) r.ultimoDownload = atual.ultimoDownload;
  return r;
}

/** Lê e valida o texto de um backup. Nunca lança: devolve o motivo em português quando não serve. */
export function lerBackup(texto: string, atual?: { lista: ListState; loja: StoreInfo; config: Settings }): ResultadoBackup {
  const corte = texto.indexOf(SEPARADOR);
  const json = (corte >= 0 ? texto.slice(corte + SEPARADOR.length) : texto).trim();
  let dados: unknown;
  try {
    dados = JSON.parse(json);
    if (json.includes(FOTO_FORA)) dados = reporImagens(dados, atual);
  } catch {
    return { ok: false, motivo: 'Este arquivo não parece ser um backup deste sistema, ou foi editado e ficou incompleto.' };
  }
  if (!isObj(dados) || dados.app !== BACKUP_MARK) return { ok: false, motivo: 'Este arquivo não é um backup deste sistema.' };
  if (typeof dados.versao !== 'number' || dados.versao > BACKUP_VERSAO) return { ok: false, motivo: 'Este backup foi feito por uma versão mais nova do sistema e não pode ser aberto aqui.' };
  const l = dados.lista;
  if (!isObj(l) || !Array.isArray(l.produtos)) return { ok: false, motivo: 'O backup está sem a lista de produtos.' };

  const produtos: Product[] = [];
  let ignorados = 0;
  const ids = new Set<string>();
  for (const bruto of l.produtos) {
    const p = lerProduto(bruto);
    if (!p) {
      ignorados++;
      continue;
    }
    if (ids.has(p.id)) p.id = newId(); // id repetido: mantém os dois produtos
    ids.add(p.id);
    if (p.plu && produtos.some((x) => x.plu === p.plu)) delete p.plu; // código de balança repetido
    produtos.push(p);
  }
  const cats = (Array.isArray(l.categorias) ? l.categorias : []).filter((c): c is string => typeof c === 'string' && c.trim() !== '');
  for (const p of produtos) if (p.categoria && !cats.includes(p.categoria)) cats.push(p.categoria);

  return {
    ok: true,
    lista: { nome: str(l.nome) || 'Minha lista de preços', produtos, categorias: [...new Set(cats)] },
    loja: lerLoja(dados.loja),
    config: lerConfig(dados.config),
    geradoEm: typeof dados.geradoEm === 'string' ? dados.geradoEm : null,
    ignorados,
  };
}
