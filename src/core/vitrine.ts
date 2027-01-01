import { comparador } from './ordemCardapio';
import { achadorDeBrinde, casaDe, casaParaCardapio, type DestaquePublicado } from './destaquesCasa';
import { linkZapTexto } from './zapLink';
import { divulgaDe, linkDivulgar } from './divulga';
import { ehNomeFotoG } from '../ui/foto';
import { temaDe } from './temas';
import { lerGrupos } from './combosCardapio';
import { LOJA_ID } from './lojaAtual';
import type { AjusteMix, BotaoCartao, ConfigFidelidade, VisualCardapio, EntregaCardapio, HorarioDia, ListState, Product, StoreInfo, TipoBotao, Vitrine, Venda, Lote, ExtrasRestaurante } from '../types';
import { norm } from './normalize';
import { MODELOS_IDEIA } from './postaai';
import { entradaDe } from './entrada';
import { comPromo } from './promo';
import { newId } from './normalize';
import { counterBasis, familyOf, rotuloUnidade } from './units';
import { LOGO_COLORS } from './defaults';
import { kitsDe, kitsParaCardapio, type KitPublicado } from './kits';
import { cuponsDe, cuponsParaCardapio, type CupomPublicado } from './cupons';

export const VITRINE_PADRAO: Vitrine = {
  slogan: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  abertura: 'Olá, {loja}! Gostaria de fazer este pedido pelo catálogo:',
  fechamento: 'Aguardo a confirmação do pedido e do valor da entrega. Obrigado!',
  minGramas: 50,
  ocultos: [],
  // desligado de fábrica: estoque zerado no sistema nem sempre é prateleira vazia (compra não lançada)
  ocultarSemEstoque: false,
};

export const ENTREGA_PADRAO: EntregaCardapio = { ativa: true, taxa: 'combinar', valor: 0, retirada: true };
export const PAGAMENTOS_PADRAO = { pix: true, cartao: true, dinheiro: true };
export const PESOS_PADRAO = [50, 100, 250, 500];
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const HORARIOS_PADRAO: HorarioDia[] = DIAS.map((_, i) => ({ aberto: i !== 0, abre: '08:00', fecha: i === 6 ? '13:00' : '18:00' }));

const hora = (v: unknown, d: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
function entregaDe(v: unknown): EntregaCardapio | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const e = v as Record<string, unknown>;
  const valor = typeof e.valor === 'number' && Number.isFinite(e.valor) && e.valor > 0 ? Math.min(Math.round(e.valor), 100000) : 0;
  const gratis = typeof e.gratisAcima === 'number' && Number.isFinite(e.gratisAcima) && e.gratisAcima > 0 ? Math.min(Math.round(e.gratisAcima), 10000000) : 0;
  const minimo = typeof e.minimo === 'number' && Number.isFinite(e.minimo) && e.minimo > 0 ? Math.min(Math.round(e.minimo), 10000000) : 0;
  const vistos = new Set<string>();
  const bairros = (Array.isArray(e.bairros) ? e.bairros : []).slice(0, 60).flatMap((x) => {
    const b = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const nome = typeof b.nome === 'string' ? b.nome.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    const chave = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (!nome || vistos.has(chave)) return [];
    vistos.add(chave);
    return [{ nome, taxa: typeof b.taxa === 'number' && Number.isFinite(b.taxa) && b.taxa > 0 ? Math.min(Math.round(b.taxa), 100000) : 0 }];
  });
  return { ativa: e.ativa !== false, taxa: e.taxa === 'fixa' ? 'fixa' : 'combinar', valor, retirada: e.retirada !== false, ...(gratis ? { gratisAcima: gratis } : {}), ...(minimo ? { minimo } : {}), ...(bairros.length ? { bairros } : {}) };
}
function horariosDe(v: unknown): HorarioDia[] | undefined {
  if (!Array.isArray(v) || v.length !== 7) return undefined;
  return v.map((d, i) => {
    const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
    return { aberto: o.aberto !== false, abre: hora(o.abre, HORARIOS_PADRAO[i].abre), fecha: hora(o.fecha, HORARIOS_PADRAO[i].fecha) };
  });
}
function pesosDe(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const p = [...new Set(v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 100000).map(Math.round))].sort((a, b) => a - b).slice(0, 6);
  return p.length ? p : undefined;
}

const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
/** Fechamento antigo de exemplo (com emoji de folha, de uma loja de temperos) vira o novo, neutro. */
const FECHAMENTO_ANTIGO = 'Aguardo a confirmação dos itens e o valor da entrega para fechar o pedido. Obrigado! 🌿';
const fechamentoDe = (v: unknown) => {
  const f = str(v, VITRINE_PADRAO.fechamento);
  return f === FECHAMENTO_ANTIGO ? VITRINE_PADRAO.fechamento : f;
};
const corHex = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : undefined);

/** Fundo claro e neutro do catálogo quando a loja não escolheu outro. */
export const FUNDO_CARDAPIO = '#FAFAF7';
export const LETRAS_CARDAPIO: { id: NonNullable<VisualCardapio['letra']>; nome: string }[] = [
  { id: 'slab', nome: 'Serifa quadrada (como a do selo)' },
  { id: 'classica', nome: 'Clássica elegante' },
  { id: 'simples', nome: 'Simples, sem serifa' },
];

function visualDe(v: unknown): VisualCardapio | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const out: VisualCardapio = {};
  for (const k of ['fundo', 'principal', 'destaque', 'papel', 'escuro'] as const) {
    const c = corHex(o[k]);
    if (c) out[k] = c;
  }
  if (o.letra === 'slab' || o.letra === 'classica' || o.letra === 'simples') out.letra = o.letra;
  if (o.estilo === 'restaurante' || o.estilo === 'emporio' || o.estilo === 'vitrine') out.estilo = o.estilo;
  if (o.tema === 'escuro' || o.tema === 'claro') out.tema = o.tema;
  if (temaDe(o.esquema)) out.esquema = o.esquema as string;
  if (o.topo === 'raios' || o.topo === 'rabiscos' || o.topo === 'papel' || o.topo === 'lanche') out.topo = o.topo;
  if (typeof o.topoProduto === 'string' && o.topoProduto) out.topoProduto = o.topoProduto.slice(0, 64);
  const web = webDe(o.web);
  if (web) out.web = web;
  return Object.keys(out).length ? out : undefined;
}

function webDe(v: unknown): VisualCardapio['web'] {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const pct = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 100;
  const pontos = (Array.isArray(o.pontos) ? (o.pontos as Record<string, unknown>[]) : [])
    .filter((p) => p && typeof p.t === 'string' && p.t && pct(p.x) && pct(p.y))
    .slice(0, 4)
    .map((p) => ({ t: (p.t as string).slice(0, 60), x: Math.round((p.x as number) * 10) / 10, y: Math.round((p.y as number) * 10) / 10 }));
  return { ativo: o.ativo === true, ...(typeof o.produto === 'string' && o.produto ? { produto: o.produto.slice(0, 64) } : {}), ...(pontos.length ? { pontos } : {}) };
}

/** Lê a vitrine de uma loja de qualquer origem (Excel, backup, arquivo antigo) sem nunca lançar. */
export function vitrineDe(loja: Pick<StoreInfo, 'vitrine'> | null | undefined): Vitrine {
  const v = (loja?.vitrine ?? {}) as Partial<Record<keyof Vitrine, unknown>>;
  const min = typeof v.minGramas === 'number' && Number.isFinite(v.minGramas) && v.minGramas > 0 ? Math.min(Math.round(v.minGramas), 100000) : VITRINE_PADRAO.minGramas;
  return {
    slogan: str(v.slogan, ''),
    whatsapp: str(v.whatsapp, ''),
    instagram: str(v.instagram, ''),
    facebook: str(v.facebook, ''),
    ...(typeof v.linkCurto === 'string' && v.linkCurto.trim() ? { linkCurto: v.linkCurto.trim().slice(0, 80) } : {}),
    abertura: str(v.abertura, VITRINE_PADRAO.abertura) || VITRINE_PADRAO.abertura,
    fechamento: fechamentoDe(v.fechamento),
    minGramas: min,
    ocultos: Array.isArray(v.ocultos) ? v.ocultos.filter((x): x is string => typeof x === 'string') : [],
    ocultarSemEstoque: v.ocultarSemEstoque === true,
    ...(Array.isArray(v.ordem) && v.ordem.length ? { ordem: v.ordem.filter((x): x is string => typeof x === 'string') } : {}),
    ...(Array.isArray(v.mostrarSemEstoque) ? { mostrarSemEstoque: v.mostrarSemEstoque.filter((x): x is string => typeof x === 'string') } : {}),
    ...(lerGrupos(v.grupos).length ? { grupos: lerGrupos(v.grupos) } : {}),
    ...(v.sugestoes === false ? { sugestoes: false } : {}),
    ...(v.artes === 'recorte' || v.artes === 'mescla' || v.artes === 'cartao' ? { artes: v.artes } : {}),
    ...(v.destaques === false ? { destaques: false } : {}),
    ...(Array.isArray(v.botoes) ? { botoes: lerBotoes(v.botoes) } : {}),
    ...(entregaDe(v.entrega) ? { entrega: entregaDe(v.entrega) } : {}),
    ...(v.pagamentos && typeof v.pagamentos === 'object'
      ? { pagamentos: { pix: (v.pagamentos as Record<string, unknown>).pix !== false, cartao: (v.pagamentos as Record<string, unknown>).cartao !== false, dinheiro: (v.pagamentos as Record<string, unknown>).dinheiro !== false } }
      : {}),
    ...(horariosDe(v.horarios) ? { horarios: horariosDe(v.horarios) } : {}),
    ...(pesosDe(v.pesos) ? { pesos: pesosDe(v.pesos) } : {}),
    ...(conviteDe(v.convite) ? { convite: conviteDe(v.convite) } : {}),
    ...(casaDe(v.casa, novidadeDe(v.novidade)).length || Array.isArray(v.casa) ? { casa: casaDe(v.casa, novidadeDe(v.novidade)) } : {}),
    ...(divulgaDe(v.divulga) ? { divulga: divulgaDe(v.divulga) } : {}),
    ...(cartaoDe(v.cartao) ? { cartao: cartaoDe(v.cartao) } : {}),
    ...(v.mixes === false ? { mixes: false } : {}),
    ...(mixesCfgDe(v.mixesCfg) ? { mixesCfg: mixesCfgDe(v.mixesCfg) } : {}),
    ...(entradaDe(v.entrada) ? { entrada: entradaDe(v.entrada) } : {}),
    ...(visualDe(v.visual) ? { visual: visualDe(v.visual) } : {}),
    ...(kitsDe(v.kits).length ? { kits: kitsDe(v.kits) } : {}),
    ...(cuponsDe(v.cupons).length ? { cupons: cuponsDe(v.cupons) } : {}),
  };
}

/** Cartão de visitas que abre: só vale com uma foto guardada na nuvem. */
export function cartaoDe(raw: unknown): Vitrine['cartao'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!ehNomeFotoG(r.foto)) return undefined;
  const razao = typeof r.razao === 'number' && Number.isFinite(r.razao) ? Math.min(1.4, Math.max(0.4, r.razao)) : 1;
  const fundo = typeof r.fundo === 'string' && /^#[0-9a-f]{6}$/i.test(r.fundo) ? r.fundo.toUpperCase() : undefined;
  return { abre: r.abre === true, foto: r.foto, razao, ...(fundo ? { fundo } : {}), ...(r.icones === 'preto' ? { icones: 'preto' as const } : {}) };
}

/** Novidade da casa: título, texto, até 3 produtos e até quando fica no ar (AAAA-MM-DD, vazio = até desligar). */
export function novidadeDe(raw: unknown): Vitrine['novidade'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const produtos = Array.isArray(r.produtos) ? r.produtos.filter((x): x is string => typeof x === 'string').slice(0, 3) : [];
  const ate = typeof r.ate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.ate) ? r.ate : undefined;
  return { ativo: r.ativo === true, titulo: typeof r.titulo === 'string' ? r.titulo.slice(0, 60) : '', texto: typeof r.texto === 'string' ? r.texto.slice(0, 200) : '', produtos, ...(ate ? { ate } : {}) };
}

/** Convite para criar conta: só guarda quando há texto próprio ou quando está desligado. */
export function conviteDe(raw: unknown): Vitrine['convite'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const titulo = typeof r.titulo === 'string' ? r.titulo.slice(0, 60) : '';
  const texto = typeof r.texto === 'string' ? r.texto.slice(0, 240) : '';
  const desligado = r.desligado === true;
  if (!titulo.trim() && !texto.trim() && !desligado) return undefined;
  return { titulo, texto, ...(desligado ? { desligado: true } : {}) };
}

/** Só dígitos, com 55 na frente quando o número vier sem o código do Brasil. Número curto demais = ''. */
export function normalizarWhatsapp(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length < 10) return '';
  if (d.length <= 11) return '55' + d;
  return d.length <= 15 ? d : '';
}

function soHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^(https?:\/\/)?(www\.|m\.)?(instagram|facebook|fb)\.(com|me)\/+/i, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '')
    .trim();
}

/** "@temperei", "temperei" ou o endereço completo -> https://instagram.com/temperei. Vazio se não der. */
/** "facebook.com/..." ou "www.instagram.com/..." sem o https:// vira endereço completo (mantém ?id= e o resto). */
function comProtocolo(raw: string): string {
  const t = raw.trim();
  return /^(www\.|m\.)?(instagram|facebook|fb)\.(com|me)\//i.test(t) ? `https://${t}` : t;
}

export function normalizarInstagram(raw: string): string {
  const t = comProtocolo(raw);
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return /^https:\/\/([a-z0-9-]+\.)?instagram\.com\//i.test(t) ? t : '';
  const h = soHandle(t);
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? `https://instagram.com/${h}` : '';
}

/** Nome da página ou endereço completo -> https://facebook.com/... Vazio se não der. */
export function normalizarFacebook(raw: string): string {
  const t = comProtocolo(raw);
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return /^https:\/\/([a-z0-9-]+\.)?(facebook|fb)\.com\//i.test(t) ? t : '';
  const h = soHandle(t);
  return /^[A-Za-z0-9._-]{3,80}$/.test(h) ? `https://facebook.com/${h}` : '';
}

export type Origem = 'instagram' | 'facebook' | 'whatsapp';
export const ORIGENS: { id: Origem; label: string }[] = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'whatsapp', label: 'WhatsApp' },
];

/** Endereço do catálogo publicado, a partir do endereço do sistema. ex.: .../temperei_sistem/ -> .../temperei_sistem/cardapio/ */
export function linkCardapio(baseDoSistema: string, origem?: Origem): string {
  const base = baseDoSistema.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  const busca = [LOJA_ID && `loja=${LOJA_ID}`, origem && `o=${origem}`].filter(Boolean).join('&');
  return `${base}cardapio/${busca ? `?${busca}` : ''}`;
}

/**
 * O mesmo cardápio, no link que vai em mensagem: o curto, com a foto e a frase da loja na prévia do WhatsApp.
 * Loja sem página fixa usa o completo.
 */
export const linkParaMandar = (baseDoSistema: string, origem?: Origem) => linkDivulgar(baseDoSistema, LOJA_ID, linkCardapio(baseDoSistema, origem), false, origem);

export interface ItemCardapio {
  /** id do produto (para o pedido chegar certo no sistema) */
  i: string;
  n: string;
  /** preço por quilo, em centavos (o de hoje: com a promoção, se houver). Só nos vendidos por peso. */
  pk?: number;
  /** vendido por unidade (frasco, litro, pacote…): preço de cada, em centavos */
  pu?: number;
  /** vendido por unidade: o que é cada um, ex.: "frasco 500 ml", "litro", "unidade" */
  ud?: string;
  /** preço antes da promoção (por quilo, ou de cada unidade) */
  pa?: number;
  /** selo da promoção, ex.: "Oferta da semana" */
  s?: string;
  /** foto pequena (data URL) */
  f?: string;
  /** nome da foto grande (publico/{fg}); o catálogo troca a pequena por ela quando aparece */
  fg?: string;
  /** produto sem fundo para a arte do destaque (publico/{fd}) */
  fd?: string;
  /** modo de usar / combina com */
  u?: string;
  /** ingredientes */
  ig?: string;
  /** glúten: c = contém, n = não contém */
  gl?: 'c' | 'n';
  /** alérgicos */
  al?: string;
  /** está entre os mais vendidos */
  mv?: 1;
  /** quem levou também levou (ids) */
  j?: string[];
  /** cor da bolinha escolhida pela loja (hex) */
  c?: string;
  /** frase curta que chama o cliente */
  ch?: string;
  /** restaurante: aceita os adicionais da loja */
  ua?: 1 | string[];
  /** arte só deste produto no destaque (sem isto: a da loja) */
  ha?: 'recorte' | 'mescla' | 'cartao';
  /** faz parte do grupo (aparece só dentro do cartão do grupo) */
  gi?: string;
  /** em reposição: aparece, mas não entra no pedido */
  eg?: 1;
}

/** Cartão com escolha: o cliente escolhe um dos produtos (ids em o). */
export interface GrupoPublicado {
  id: string;
  n: string;
  d: string;
  q: string;
  s?: string;
  o: { i: string; r: string }[];
  /** 1 = modelo com sabores; f = foto do modelo, fg = a grande */
  sb?: 1;
  f?: string;
  fg?: string;
}

/** Adicional do lanche (restaurante): i = id, n = nome, p = preço em centavos, m = máximo por lanche. */
export interface AdicionalPublicado {
  i: string;
  n: string;
  p: number;
  m: number;
}

export interface MixCardapio {
  n: string;
  d: string;
  /** nomes dos temperos, na ordem (para o cliente entender o que leva) */
  t?: string[];
  /** ids dos produtos */
  i: string[];
  /** gramas de cada um */
  g: number;
}

/** Dados extras para os destaques do catálogo (opcionais). */
export interface ExtrasCardapio {
  vendas?: Venda[];
  lotes?: Lote[];
  /** dados do Pix (do orçamento) para o cliente pagar pelo catálogo */
  pix?: { chave: string; nome: string; cidade: string } | null;
  /** cartão fidelidade da loja (só a regra vai para o site) */
  fidelidade?: ConfigFidelidade | null;
  /** restaurante: adicionais e quais produtos aceitam */
  restaurante?: ExtrasRestaurante | null;
}

/** Fotos no catálogo público até este tamanho somado (o documento da nuvem aceita 1 MB). */
export const LIMITE_FOTOS = 600_000;

export interface CardapioArquivo {
  v: 1;
  gerado: string;
  loja: {
    nome: string;
    slogan: string;
    logo: string | null;
    /** p = principal, d = destaque, f = papel, b = fundo da página, k = escuro */
    cores: { p: string; d: string; f: string; k?: string; b?: string; /** tema pronto: s = a cor forte; u = 1, ou 2 com a faixa do topo escura */ s?: string; u?: 1 | 2 };
    /** letra dos títulos */
    letra?: VisualCardapio['letra'];
    /** visual de cartões: restaurante (palavras de cardápio) ou vitrine (catálogo); sem isto: lista do empório */
    estilo?: 'restaurante' | 'vitrine';
    /** modo restaurante: tema da página */
    tema?: 'escuro' | 'claro';
    /** regra do cartão fidelidade: n compras, p prêmio, m compra mínima (centavos) */
    fid?: { n: number; p: string; m: number };
    whatsapp: string;
    instagram: string;
    facebook: string;
    min: number;
    abertura: string;
    fechamento: string;
    /** botões do cartão, na ordem: t = tipo, r = texto, u = link */
    botoes: { t: TipoBotao; r: string; u: string }[];
    /** contatos que a loja desmarcou: o catálogo não os põe de volta sozinho */
    oc?: TipoBotao[];
    entrega?: EntregaCardapio;
    pag?: { pix: boolean; cartao: boolean; dinheiro: boolean };
    /** domingo = 0: [abre, fecha] ou null quando fechado */
    horarios?: ([string, string] | null)[];
    pesos?: number[];
    /** chave já formatada, nome e cidade (o cliente monta o copia e cola com o valor) */
    pix?: { k: string; n: string; c: string };
    endereco?: string;
    /** cupons valendo hoje */
    cup?: CupomPublicado[];
    /** convite para criar conta: t = título, x = texto ({premio} e {compras} trocados no cardápio); 0 = desligado */
    conv?: { t: string; x: string } | 0;
    /** 0 = não sugerir acompanhamentos ao adicionar (restaurante) */
    sg?: 0;
    /** arte do destaque (sem isto: variado) */
    ha?: 'recorte' | 'mescla' | 'cartao';
    /** desenho do topo (sem isto: raios); tpf = foto sem fundo do topo "lanche" */
    tp?: 'rabiscos' | 'papel' | 'lanche';
    tpf?: string;
    /** quando o link pausa (ms): fim do teste grátis sem plano escolhido, ou loja pausada */
    ate?: number;
    /** abertura grande no computador: i = lanche, m = setinhas [ingrediente, x%, y%] */
    wb?: { i?: string; m?: [string, number, number][] };
    /** cartão de visitas que abre: f = foto (nome na nuvem), r = altura ÷ largura; b = cor do fundo; i = 1: logos das redes em preto; d = a própria foto (só na prévia do sistema) */
    cv?: { f: string; r: number; b?: string; i?: 1; d?: string };
  };
  categorias: { nome: string; itens: ItemCardapio[] }[];
  mixes?: MixCardapio[];
  kits?: KitPublicado[];
  /** restaurante: cartões com escolha (combos por tamanho…) */
  gr?: GrupoPublicado[];
  /** restaurante: adicionais do lanche */
  ad?: AdicionalPublicado[];
  /** "Monte o seu" (ex.: Monte sua fritas): n = nome, x = frase, b = produto base, a = adicionais (ids), p = versões prontas */
  ms?: { n: string; x: string; b: string; a: string[]; p: string[]; f?: string }[];
  /** novidade da casa: t = título, x = texto, i = produtos (ids) */
  nv?: { t: string; x: string; i: string[] };
  /** Destaques da casa: t = tipo, i = produto, a/b = linhas do título, x = texto, k = botão, u = até o dia, f = 1: troca o fundo */
  dc?: DestaquePublicado[];
  /** combos prontos (produto com preço próprio) e o que vem neles: i = produto do combo, p = [produto, qtd] */
  cb?: { i: string; p: [string, number][] }[];
}

export type MotivoFora = 'oculto' | 'sem-estoque' | 'sem-preco' | 'nao-peso';

export interface ResultadoCardapio {
  arquivo: CardapioArquivo;
  /** produtos que ficaram de fora e por quê (os ocultos por você não contam como problema) */
  fora: { produto: Product; motivo: MotivoFora }[];
  total: number;
  /** produtos com foto que ficaram sem ela no catálogo (passou do limite de tamanho) */
  semFoto: number;
}

/** Preço por quilo em centavos de um produto vendido por peso; null = não dá para vender por grama. */
export function precoPorQuilo(p: Product): number | null {
  if (familyOf(p.unidade) !== 'massa') return null;
  const b = counterBasis(p);
  if (!b) return null;
  if (b.base !== 'g') return null;
  return Math.round(b.perBase.times(1000).toNumber());
}

/** Monta o arquivo que vai para o site. Só nome, categoria e preço: custos, margens e estoque nunca entram. */
export function montarCardapio(lista: ListState, loja: StoreInfo, logo: string | null, quando: Date = new Date(), extras: ExtrasCardapio = {}): ResultadoCardapio {
  const v = vitrineDe(loja);
  const ocultos = new Set(v.ocultos);
  const mostrarMesmoAssim = new Set(v.mostrarSemEstoque ?? []);
  const fora: ResultadoCardapio['fora'] = [];
  const porCat = new Map<string, ItemCardapio[]>();
  const hoje = `${quando.getFullYear()}-${String(quando.getMonth() + 1).padStart(2, '0')}-${String(quando.getDate()).padStart(2, '0')}`;
  let fotos = 0;
  let semFoto = 0;
  const porId = new Map<string, ItemCardapio>();
  const rest = extras.restaurante;
  const adPub: AdicionalPublicado[] = (rest?.adicionais ?? []).filter((a) => a.ativo && a.disponivel && a.preco >= 0 && a.nome.trim()).map((a) => ({ i: a.id, n: a.nome.trim().slice(0, 40), p: a.preco, m: Math.max(1, Math.min(10, a.max || 1)) }));
  // produto → 1 (todos os adicionais) ou a lista dos que ele aceita
  const usaAdicionais = new Map<string, 1 | string[]>();
  if (adPub.length)
    for (const o of rest?.opcoes ?? []) {
      if (!o.usaAdicionais) continue;
      const ids = o.adicionais?.filter((id) => adPub.some((a) => a.i === id));
      if (!o.adicionais) usaAdicionais.set(o.produtoId, 1);
      else if (ids?.length) usaAdicionais.set(o.produtoId, ids);
    }
  for (const produto of lista.produtos) {
    const p = comPromo(produto, hoje);
    if (ocultos.has(p.id)) {
      fora.push({ produto: p, motivo: 'oculto' });
      continue;
    }
    if (v.ocultarSemEstoque && p.estoque != null && p.estoque <= 0 && !mostrarMesmoAssim.has(p.id)) {
      fora.push({ produto: p, motivo: 'sem-estoque' });
      continue;
    }
    if (p.venda == null || p.venda <= 0) {
      fora.push({ produto: p, motivo: 'sem-preco' });
      continue;
    }
    const pk = precoPorQuilo(p);
    const ud = pk == null ? rotuloUnidade(p) : '';
    if ((pk == null || pk <= 0) && !ud) {
      fora.push({ produto: p, motivo: 'nao-peso' });
      continue;
    }
    const cat = p.categoria.trim() || 'Outros';
    if (!porCat.has(cat)) porCat.set(cat, []);
    const item: ItemCardapio = pk ? { i: p.id, n: p.nome.trim(), pk } : { i: p.id, n: p.nome.trim(), pu: p.venda, ud };
    if (p.venda !== produto.venda) {
      const antes = pk ? precoPorQuilo(produto) : produto.venda;
      const agora = pk ?? p.venda;
      if (antes && antes > agora) Object.assign(item, { pa: antes, s: produto.promo?.selo.trim() || 'Promoção' });
    }
    if (p.modoUso?.trim()) item.u = p.modoUso.trim().slice(0, 300);
    if (p.ingredientes?.trim()) item.ig = p.ingredientes.trim().slice(0, 300);
    if (p.gluten) item.gl = p.gluten === 'contem' ? 'c' : 'n';
    if (p.alergenicos?.trim()) item.al = p.alergenicos.trim().slice(0, 200);
    if (corHex(p.cor)) item.c = corHex(p.cor);
    if (p.chamada?.trim()) item.ch = p.chamada.trim().slice(0, 80);
    const ua = usaAdicionais.get(p.id);
    if (ua) item.ua = ua;
    if (produto.esgotado) item.eg = 1;
    if (ehNomeFotoG(produto.fotoD)) item.fd = produto.fotoD;
    // solto só com a foto sem fundo; sem ela vale o jeito da loja
    if (produto.arteD === 'mescla' || produto.arteD === 'cartao' || (produto.arteD === 'recorte' && item.fd)) item.ha = produto.arteD;
    if (produto.foto) {
      if (fotos + produto.foto.length <= LIMITE_FOTOS) {
        item.f = produto.foto;
        fotos += produto.foto.length;
        if (ehNomeFotoG(produto.fotoG)) item.fg = produto.fotoG;
      } else semFoto++;
    }
    porCat.get(cat)!.push(item);
    porId.set(p.id, item);
  }
  const ordem = [...lista.categorias.filter((c) => porCat.has(c)), ...[...porCat.keys()].filter((c) => !lista.categorias.includes(c) && c !== 'Outros'), ...(porCat.has('Outros') ? ['Outros'] : [])];
  const unicas = [...new Set(ordem)];
  const cmp = comparador(v.ordem);
  const categorias = unicas.map((nome) => ({ nome, itens: porCat.get(nome)!.sort((a, b) => cmp({ id: a.i, nome: a.n }, { id: b.i, nome: b.n })) }));
  // cartões com escolha: só os produtos que estão no catálogo; com menos de 2, o grupo não aparece
  const grPub: GrupoPublicado[] = [];
  for (const g of v.grupos ?? []) {
    if (g.rascunho) continue;
    const o = g.itens.filter((x) => porId.has(x.produtoId) && !porId.get(x.produtoId)!.gi && (!g.sabores || porId.get(x.produtoId)!.pu)).map((x) => ({ i: x.produtoId, r: (x.rotulo.trim() || porId.get(x.produtoId)!.n).slice(0, 60) }));
    if (o.length < (g.sabores ? 1 : 2)) continue;
    const comFoto = !!g.foto && fotos + g.foto.length <= LIMITE_FOTOS;
    if (comFoto) fotos += g.foto!.length;
    for (const x of o) porId.get(x.i)!.gi = g.id;
    grPub.push({ id: g.id, n: g.nome, d: g.desc, q: g.pergunta, ...(g.selo ? { s: g.selo } : {}), o, ...(g.sabores ? { sb: 1 as const } : {}), ...(comFoto ? { f: g.foto, ...(ehNomeFotoG(g.fotoG) ? { fg: g.fotoG } : {}) } : {}) });
  }
  // destaques no topo: ofertas, mais vendidos (30 dias) e o que chegou nos últimos 15 dias
  if (v.destaques !== false) {
    const dia = (iso: string, d: number) => {
      const x = new Date(quando);
      x.setDate(x.getDate() + d);
      return x.toISOString().slice(0, 10) <= iso.slice(0, 10);
    };
    const ofertas = [...porId.values()].filter((i) => i.pa);
    const vendido = new Map<string, number>();
    for (const vd of extras.vendas ?? []) if (!vd.cancelada && dia(vd.quando, -30)) for (const it of vd.itens) vendido.set(it.produtoId, (vendido.get(it.produtoId) ?? 0) + it.total);
    const mais = [...vendido.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => porId.get(id)).filter((x): x is ItemCardapio => !!x).slice(0, 6);
    for (const m of mais) m.mv = 1;
    const chegou = new Set<string>();
    for (const l of extras.lotes ?? []) if (l.aplicadoEm && dia(l.aplicadoEm, -15)) for (const it of l.itens) if (it.produtoId) chegou.add(it.produtoId);
    const novos = [...chegou].map((id) => porId.get(id)).filter((x): x is ItemCardapio => !!x).slice(0, 8);
    const topo = [
      { nome: 'Ofertas', itens: ofertas },
      { nome: 'Mais vendidos', itens: mais },
      { nome: 'Chegou agora', itens: novos },
    ].filter((c) => c.itens.length && !porCat.has(c.nome));
    categorias.unshift(...topo);
  }
  // quem levou também levou: produtos que mais saíram juntos nos últimos 120 dias
  const juntos = new Map<string, Map<string, number>>();
  const limite = new Date(quando);
  limite.setDate(limite.getDate() - 120);
  for (const vd of extras.vendas ?? []) {
    if (vd.cancelada || new Date(vd.quando) < limite) continue;
    const ids = [...new Set(vd.itens.map((x) => x.produtoId).filter((id): id is string => !!id && porId.has(id)))];
    for (const a of ids) for (const b of ids) if (a !== b) {
      if (!juntos.has(a)) juntos.set(a, new Map());
      juntos.get(a)!.set(b, (juntos.get(a)!.get(b) ?? 0) + 1);
    }
  }
  for (const [id, m] of juntos) porId.get(id)!.j = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([x]) => x);

  // mixes prontos: receitas da biblioteca do Posta Aí em que a loja tem todos os temperos (com os ajustes da loja)
  const mixes: MixCardapio[] = [];
  if (v.mixes !== false) {
    for (const m of mixesPossiveis(lista.produtos.filter((p) => porId.get(p.id)?.pk), v)) {
      if (!m.ativo) continue;
      mixes.push({ n: m.nome, d: m.desc, t: m.temperos, i: m.ids, g: m.g });
      if (mixes.length >= 4) break;
    }
  }

  // kits e combos são montados em gramas: só com o que é vendido por peso
  // "Monte o seu": base no catálogo e pelo menos um adicional à venda
  const msPub = (rest?.monteSeu ?? [])
    .filter((m) => m.ativo && m.baseId && porId.get(m.baseId)?.pu)
    .map((m) => ({ n: (m.nome.trim() || 'Monte o seu').slice(0, 40), x: (m.texto ?? '').trim().slice(0, 80), b: m.baseId!, a: m.adicionais.filter((id) => adPub.some((a) => a.i === id)), p: (m.prontos ?? []).filter((id) => id !== m.baseId && porId.get(id)?.pu).slice(0, 6), ...(m.foto && /^data:image\/(jpeg|png|webp);base64,/.test(m.foto) && m.foto.length < 160_000 ? { f: m.foto } : {}) }))
    .filter((m) => m.a.length)
    .slice(0, 3);
  // "Monte" desligado: o cartão dele não vai para o catálogo, mas a foto continua sendo a do produto base
  for (const m of rest?.monteSeu ?? []) {
    const base = m.baseId ? porId.get(m.baseId) : undefined;
    if (!m.foto || !base || base.f || msPub.some((x) => x.b === m.baseId) || fotos + m.foto.length > LIMITE_FOTOS) continue;
    base.f = m.foto;
    fotos += m.foto.length;
  }
  // destaques da casa: ligados, dentro do prazo e com produto que está no catálogo
  const casaPub = casaParaCardapio(v.casa ?? [], new Set(porId.keys()), hoje, achadorDeBrinde(lista.produtos, rest?.adicionais ?? []));
  // combos prontos com tudo o que vem neles no catálogo: o cliente pode "virar combo" no pedido
  const cbPub = (rest?.combos ?? [])
    .filter((c) => porId.get(c.produtoId)?.pu && c.partes.length >= 2 && c.partes.every((x) => x.produtoId && x.produtoId !== c.produtoId && porId.get(x.produtoId)?.pu))
    .map((c) => ({ i: c.produtoId, p: c.partes.map((x) => [x.produtoId!, Math.max(1, Math.round(x.qtd || 1))] as [string, number]) }))
    .slice(0, 40);
  const kitsPub = kitsParaCardapio(v.kits ?? [], lista.produtos, new Set([...porId.values()].filter((x) => x.pk).map((x) => x.i)), hoje);
  const cupPub = cuponsParaCardapio(v.cupons ?? [], hoje);
  const cores = loja.cores ?? LOGO_COLORS;
  const vis = v.visual ?? {};
  const restaurante = vis.estilo === 'restaurante';
  const cartoes = restaurante || vis.estilo === 'vitrine';
  const hs = v.horarios;
  const fid = extras.fidelidade;
  const pronto = cartoes ? temaDe(vis.esquema) : undefined;
  // só produto que está mesmo no catálogo
  const fotoTopo = vis.topoProduto ? porId.get(vis.topoProduto)?.fd : undefined;
  return {
    arquivo: {
      v: 1,
      gerado: quando.toISOString(),
      loja: {
        nome: loja.nomeFantasia || 'Loja',
        slogan: v.slogan.trim() || loja.informacoes.trim(),
        logo,
        cores: { p: vis.principal ?? cores.primaria, d: vis.destaque ?? cores.destaque, f: vis.papel ?? cores.fundo, b: vis.fundo ?? FUNDO_CARDAPIO, ...(cartoes && vis.escuro ? { k: vis.escuro } : v.entrada?.escuro ? { k: v.entrada.escuro } : {}), ...(pronto ? { s: pronto.cor, u: pronto.faixaEscura ? (2 as const) : (1 as const) } : {}) },
        letra: vis.letra ?? 'slab',
        ...(restaurante ? { estilo: 'restaurante' as const, tema: vis.tema ?? 'escuro' } : vis.estilo === 'vitrine' ? { estilo: 'vitrine' as const, tema: vis.tema ?? 'claro' } : {}),
        ...(fid?.ativo && fid.compras > 0 && fid.premio.trim() ? { fid: { n: fid.compras, p: fid.premio.trim().slice(0, 80), m: fid.minimo } } : {}),
        whatsapp: normalizarWhatsapp(v.whatsapp) || normalizarWhatsapp(loja.telefone),
        instagram: normalizarInstagram(v.instagram),
        facebook: normalizarFacebook(v.facebook),
        min: v.minGramas,
        abertura: v.abertura,
        // texto padrão fala do "valor da entrega": com taxa fixa (ou sem entrega) não faz sentido
        fechamento: v.fechamento === VITRINE_PADRAO.fechamento && !!v.entrega && (!v.entrega.ativa || v.entrega.taxa === 'fixa') ? 'Aguardo a confirmação do pedido. Obrigado!' : v.fechamento,
        botoes: (v.botoes ?? botoesPadrao())
          .filter((b) => b.ativo)
          .map((b) => ({ t: b.tipo, r: b.rotulo.trim() || TIPOS_BOTAO.find((x) => x.tipo === b.tipo)!.rotulo, u: linkBotao(b, v, loja) }))
          .filter((b) => b.u),
        ...(botoesOcultos(v.botoes).length ? { oc: botoesOcultos(v.botoes) } : {}),
        entrega: v.entrega ?? ENTREGA_PADRAO,
        pag: v.pagamentos ?? PAGAMENTOS_PADRAO,
        ...(hs ? { horarios: hs.map((d) => (d.aberto ? ([d.abre, d.fecha] as [string, string]) : null)) } : {}),
        pesos: v.pesos ?? PESOS_PADRAO,
        ...(extras.pix ? { pix: { k: extras.pix.chave, n: extras.pix.nome, c: extras.pix.cidade } } : {}),
        ...(loja.endereco?.trim() ? { endereco: loja.endereco.trim().slice(0, 200) } : {}),
        ...(cupPub.length ? { cup: cupPub } : {}),
        ...(v.convite?.desligado ? { conv: 0 as const } : v.convite && (v.convite.titulo.trim() || v.convite.texto.trim()) ? { conv: { t: v.convite.titulo.trim(), x: v.convite.texto.trim() } } : {}),
        ...(restaurante && v.sugestoes === false ? { sg: 0 as const } : {}),
        ...(pronto && v.artes ? { ha: v.artes } : {}),
        ...(restaurante && vis.topo && vis.topo !== 'raios' ? { tp: vis.topo } : {}),
        ...(restaurante && vis.topo === 'lanche' && fotoTopo ? { tpf: fotoTopo } : {}),
        ...(restaurante && vis.web?.ativo ? { wb: { ...(vis.web.produto && porId.get(vis.web.produto)?.fd ? { i: vis.web.produto, ...(vis.web.pontos?.length ? { m: vis.web.pontos.map((p) => [p.t, p.x, p.y] as [string, number, number]) } : {}) } : {}) } } : {}),
        ...(cartaoDe(v.cartao)?.abre ? { cv: { f: v.cartao!.foto, r: v.cartao!.razao, ...(cartaoDe(v.cartao)!.fundo ? { b: cartaoDe(v.cartao)!.fundo } : {}), ...(v.cartao!.icones === 'preto' ? { i: 1 as const } : {}) } } : {}),
      },
      categorias,
      ...(mixes.length ? { mixes } : {}),
      ...(kitsPub.length ? { kits: kitsPub } : {}),
      ...(cartoes && grPub.length ? { gr: grPub } : {}),
      // adicionais valem em qualquer visual (o cliente escolhe ao abrir o produto)
      ...(adPub.length && (usaAdicionais.size || (rest?.monteSeu ?? []).some((m) => m.ativo)) ? { ad: adPub } : {}),
      ...(cbPub.length ? { cb: cbPub } : {}),
      ...(casaPub.length ? { dc: casaPub } : {}),
      ...(msPub.length ? { ms: msPub } : {}),
    },
    fora,
    total: porId.size,
    semFoto,
  };
}

// ---------- botões do cartão (link na bio) ----------

export const TIPOS_BOTAO: { tipo: TipoBotao; nome: string; rotulo: string; campo: string; dica: string }[] = [
  { tipo: 'cardapio', nome: 'Catálogo', rotulo: 'Catálogo', campo: '', dica: 'Abre o catálogo de pedidos.' },
  { tipo: 'whatsapp', nome: 'WhatsApp', rotulo: 'WhatsApp', campo: 'Número com DDD', dica: 'Vazio = usa o WhatsApp de vendas.' },
  { tipo: 'instagram', nome: 'Instagram', rotulo: 'Instagram', campo: '@usuario ou endereço', dica: 'Vazio = usa o Instagram da loja.' },
  { tipo: 'facebook', nome: 'Facebook', rotulo: 'Facebook', campo: 'Nome da página ou endereço', dica: 'Vazio = usa o Facebook da loja.' },
  { tipo: 'maps', nome: 'Como chegar (Google Maps)', rotulo: 'Como chegar', campo: 'Endereço da loja ou link do Maps', dica: 'Pode ser o endereço escrito.' },
  { tipo: 'ifood', nome: 'iFood', rotulo: 'Peça no iFood', campo: 'Link da loja no iFood', dica: 'Endereço que começa com ifood.com.br.' },
  { tipo: 'site', nome: 'Site ou outro link', rotulo: 'Nosso site', campo: 'Endereço (https://…)', dica: 'Qualquer site: catálogo, Linktree, Shopee…' },
  { tipo: 'telefone', nome: 'Ligar', rotulo: 'Ligar para a loja', campo: 'Telefone com DDD', dica: 'Abre a ligação no celular.' },
];

const TIPOS = new Set(TIPOS_BOTAO.map((t) => t.tipo));

export function botoesPadrao(): BotaoCartao[] {
  return (['cardapio', 'instagram', 'facebook', 'whatsapp'] as TipoBotao[]).map((tipo) => novoBotao(tipo));
}

/** Tipos que a loja desmarcou (nenhum botão desse tipo ligado). */
export function botoesOcultos(b: BotaoCartao[] | undefined): TipoBotao[] {
  const l = b ?? [];
  return [...new Set(l.filter((x) => !x.ativo && !l.some((y) => y.tipo === x.tipo && y.ativo)).map((x) => x.tipo))];
}

/** Mostra ou esconde um tipo de botão; se ele ainda não está na lista, entra nela. */
export function mostrarBotao(b: BotaoCartao[], tipo: TipoBotao, ativo: boolean): BotaoCartao[] {
  return b.some((x) => x.tipo === tipo) ? b.map((x) => (x.tipo === tipo ? { ...x, ativo } : x)) : [...b, { ...novoBotao(tipo), ativo }];
}

export function novoBotao(tipo: TipoBotao): BotaoCartao {
  return { id: newId(), tipo, rotulo: TIPOS_BOTAO.find((t) => t.tipo === tipo)!.rotulo, valor: '', ativo: true };
}

function lerBotoes(raw: unknown[]): BotaoCartao[] {
  return raw.flatMap((b) => {
    if (!b || typeof b !== 'object') return [];
    const x = b as Record<string, unknown>;
    if (!TIPOS.has(x.tipo as TipoBotao)) return [];
    return [{ id: typeof x.id === 'string' && x.id ? x.id : newId(), tipo: x.tipo as TipoBotao, rotulo: str(x.rotulo, ''), valor: str(x.valor, ''), ativo: x.ativo !== false }];
  });
}

/** Para o PDF: o produto base do "Monte o seu" leva a foto do Monte (no catálogo ela vai uma vez só, para não pesar). */
export function comFotosDoMonte<T extends { categorias: { itens: { i?: string; f?: string }[] }[]; ms?: { b: string; f?: string }[] }>(a: T): T {
  const m = new Map((a.ms ?? []).flatMap((x) => (x.f ? [[x.b, x.f] as const] : [])));
  if (!m.size) return a;
  return { ...a, categorias: a.categorias.map((c) => ({ ...c, itens: c.itens.map((i) => (i.i && !i.f && m.has(i.i) ? { ...i, f: m.get(i.i) } : i)) })) };
}

/** Só endereços http(s); "site.com.br/x" ganha https://. Qualquer outro esquema (javascript:, data:…) é recusado. */
function urlSegura(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  const comProt = /^https?:\/\//i.test(t) ? t : /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(t) ? `https://${t}` : '';
  if (!comProt) return '';
  try {
    const u = new URL(comProt);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

/** Link final de um botão. '' = falta informação ou está inválido (o botão não aparece). */
export function linkBotao(b: BotaoCartao, v: Vitrine, loja: Pick<StoreInfo, 'telefone' | 'nomeFantasia'>): string {
  switch (b.tipo) {
    case 'cardapio':
      return '#cardapio';
    case 'whatsapp': {
      const n = normalizarWhatsapp(b.valor) || normalizarWhatsapp(v.whatsapp) || normalizarWhatsapp(loja.telefone);
      return n ? linkZapTexto(n, `Olá, ${loja.nomeFantasia || 'tudo bem'}! Vim pelo cartão da loja.`) : '';
    }
    case 'instagram':
      return normalizarInstagram(b.valor) || normalizarInstagram(v.instagram);
    case 'facebook':
      return normalizarFacebook(b.valor) || normalizarFacebook(v.facebook);
    case 'maps': {
      const t = b.valor.trim();
      if (!t) return '';
      const u = urlSegura(t);
      if (u && /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(u)) return u;
      // algo com "esquema:" (https:, javascript:…) que não é do Maps não vira busca de endereço
      return /^[a-z][a-z0-9+.-]*:/i.test(t) ? '' : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t)}`;
    }
    case 'ifood': {
      const u = urlSegura(b.valor);
      return /^https:\/\/(www\.)?ifood\.com\.br\//i.test(u) ? u : '';
    }
    case 'site':
      return urlSegura(b.valor);
    case 'telefone': {
      const n = normalizarWhatsapp(b.valor);
      return n ? `tel:+${n}` : '';
    }
  }
}

// ---------------------------------------------------------------- mixes de temperos

export interface MixPossivel {
  id: string;
  receita: string;
  nome: string;
  desc: string;
  temperos: string[];
  ids: string[];
  g: number;
  ativo: boolean;
}

/** Nome padrão que deixa claro que é tempero: "Temperos para batata rústica crocante". */
export function nomeMixPadrao(titulo: string): string {
  const t = titulo.trim();
  if (/^(mix|tempero|temperos|kit)\b/i.test(t)) return t;
  return `Temperos para ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

/** Todas as receitas em que a loja tem todos os temperos, com os ajustes de nome, descrição, gramas e se aparece. */
export function mixesPossiveis(produtos: Product[], v: Vitrine): MixPossivel[] {
  const nomes = produtos.map((p) => ({ id: p.id, n: norm(p.nome), nome: p.nome.trim() }));
  const pesoPadrao = Math.max(v.minGramas, 50);
  const cfg = mixesCfgDe(v.mixesCfg) ?? {};
  const out: MixPossivel[] = [];
  for (const m of MODELOS_IDEIA) {
    if ((m.tipo !== 'mix' && m.tipo !== 'receita') || !m.precisa || m.precisa.length < 2) continue;
    const achados = m.precisa.map((k) => nomes.find((x) => k.split('|').some((a) => x.n.startsWith(a))));
    if (achados.some((x) => !x)) continue;
    const unicos = [...new Map(achados.map((x) => [x!.id, x!])).values()];
    if (unicos.length < 2) continue;
    const c = cfg[m.id] ?? {};
    out.push({
      id: m.id,
      receita: m.titulo,
      nome: c.nome?.trim() || nomeMixPadrao(m.titulo),
      desc: c.desc !== undefined ? c.desc.trim() : m.subtitulo,
      temperos: unicos.map((x) => x.nome),
      ids: unicos.map((x) => x.id),
      g: c.g ?? pesoPadrao,
      ativo: c.ativo !== false,
    });
  }
  return out;
}

export function mixesCfgDe(raw: unknown): Record<string, AjusteMix> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, AjusteMix> = {};
  for (const [id, x] of Object.entries(raw as Record<string, unknown>).slice(0, 60)) {
    if (!x || typeof x !== 'object' || !/^[a-z0-9-]{1,60}$/.test(id)) continue;
    const o = x as Record<string, unknown>;
    const a: AjusteMix = {};
    if (o.ativo === false) a.ativo = false;
    if (typeof o.nome === 'string') a.nome = o.nome.slice(0, 60);
    if (typeof o.desc === 'string') a.desc = o.desc.slice(0, 90);
    if (typeof o.g === 'number' && Number.isFinite(o.g) && o.g >= 10 && o.g <= 1000) a.g = Math.round(o.g);
    if (Object.keys(a).length) out[id] = a;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Produtos que ficam fora do catálogo só porque o estoque está zerado no sistema (para o aviso no início da loja). */
export function foraPorEstoque(lista: { produtos: Product[] }, loja: StoreInfo): Product[] {
  const v = vitrineDe(loja);
  if (!v.ocultarSemEstoque) return [];
  const ocultos = new Set(v.ocultos);
  const mostrar = new Set(v.mostrarSemEstoque ?? []);
  return lista.produtos.filter((p) => !ocultos.has(p.id) && !mostrar.has(p.id) && p.estoque != null && p.estoque <= 0 && (p.venda ?? 0) > 0);
}
