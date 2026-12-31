/**
 * Catálogo de restaurante: combos com escolha (um cartão por tamanho, o cliente escolhe o lanche)
 * e a frase curta que chama o cliente em cada produto.
 */
import { newId, norm } from './normalize';
import type { Product } from '../types';

export interface OpcaoGrupo {
  produtoId: string;
  /** como aparece na escolha, ex.: "Smash Duplo" */
  rotulo: string;
}

/** Vários produtos que aparecem como um cartão só; o cliente escolhe um deles. */
export interface GrupoVitrine {
  id: string;
  nome: string;
  /** o que vem, ex.: "1 lanche + batata frita + refrigerante lata" */
  desc: string;
  /** pergunta da escolha, ex.: "Escolha o lanche" */
  pergunta: string;
  /** selo opcional, ex.: "Mais pedido" */
  selo?: string;
  itens: OpcaoGrupo[];
  /** modelo com sabores (pote de doce, pizza, açaí): foto do modelo, e o cliente põe quantos quiser de cada sabor */
  sabores?: true;
  /** ainda sendo montado: não vai para o cardápio até a loja pôr no ar */
  rascunho?: true;
  foto?: string;
  /** a mesma foto, grande, guardada à parte */
  fotoG?: string;
}

export const MAX_SABORES = 30;
export const MAX_MODELOS = 12;
/** "Brigadeiro, Ninho\nLimão" -> os sabores, um por linha ou por vírgula, sem repetir nem trazer os que já existem. */
export function lerSabores(texto: string, ja: string[] = []): string[] {
  const vistos = new Set(ja.map(norm));
  return texto.split(/[\n,;]+/).flatMap((x) => {
    const s = x.replace(/^[\s•*-]+/, '').trim().slice(0, 40);
    if (!s || vistos.has(norm(s))) return [];
    vistos.add(norm(s));
    return [s];
  }).slice(0, Math.max(0, MAX_SABORES - ja.length));
}
/** Cada sabor é um produto de verdade: tem preço, custo, estoque e sai no PDV com o nome completo. */
export function produtosDosSabores(modelo: string, sabores: string[], preco: number, categoria: string): Product[] {
  return sabores.map((s) => ({ id: newId(), nome: `${modelo.trim()} ${s}`, categoria: categoria.trim() || 'Doces', unidade: 'un', custo: null, custosAdicionais: 0, venda: preco, propQtd: null, propUnidade: null, observacoes: '' }));
}

const TAMANHOS: { re: RegExp; nome: string; qtd: string }[] = [
  { re: /\bindividual\b/i, nome: 'Individual', qtd: '1 lanche' },
  { re: /\bcasal\b|\bdupla\b|\bpra dois\b/i, nome: 'Casal', qtd: '2 lanches' },
  { re: /\bfam[ií]lia\b|\bgalera\b/i, nome: 'Família', qtd: '4 lanches' },
];

/** "2 Smash Original + batata frita + refrigerante 1L." -> "Smash Original" */
function lancheDaDescricao(desc: string): string {
  const primeiro = (desc || '').split('+')[0]?.trim() ?? '';
  return primeiro.replace(/^\d+\s*x?\s*/i, '').replace(/[.;]$/, '').trim();
}

/** "2 Smash Original + batata frita + refrigerante 1L." -> "2 lanches + batata frita + refrigerante 1L" */
function oQueVem(desc: string, qtd: string): string {
  const partes = (desc || '').replace(/[.;]\s*$/, '').split('+').map((x) => x.trim()).filter(Boolean);
  return [qtd, ...partes.slice(1)].join(' + ');
}

/**
 * Combos com o mesmo tamanho no nome ("Combo do Chef Casal", "Combo Premium Casal"…) viram um cartão por tamanho.
 * Só sugere quando há pelo menos 2 combos no mesmo tamanho.
 */
export function sugerirGruposCombos(produtos: Product[]): GrupoVitrine[] {
  const combos = produtos.filter((p) => /combo/i.test(p.nome) || /combo/i.test(p.categoria));
  const grupos: GrupoVitrine[] = [];
  for (const t of TAMANHOS) {
    const doTamanho = combos.filter((p) => t.re.test(p.nome) && p.venda != null && p.venda > 0).sort((a, b) => (a.venda ?? 0) - (b.venda ?? 0));
    if (doTamanho.length < 2) continue;
    const desc0 = doTamanho[0].ingredientes || doTamanho[0].observacoes || '';
    grupos.push({
      id: newId(),
      nome: `Combo ${t.nome}`,
      desc: oQueVem(desc0, t.qtd),
      pergunta: 'Escolha o lanche',
      ...(t.nome === 'Casal' ? { selo: 'Mais pedido' } : {}),
      itens: doTamanho.map((p) => ({ produtoId: p.id, rotulo: lancheDaDescricao(p.ingredientes || p.observacoes || '') || p.nome.replace(/combo/i, '').replace(t.re, '').trim() })),
    });
  }
  return grupos;
}

/** Lê os grupos gravados, descartando o que não serve. */
export function lerGrupos(raw: unknown): GrupoVitrine[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const g = x as Record<string, unknown>;
    if (typeof g.id !== 'string' || typeof g.nome !== 'string' || !Array.isArray(g.itens)) return [];
    const itens = g.itens.flatMap((y) => {
      const o = y as Record<string, unknown>;
      return o && typeof o.produtoId === 'string' ? [{ produtoId: o.produtoId, rotulo: typeof o.rotulo === 'string' ? o.rotulo.slice(0, 60) : '' }] : [];
    });
    const sab = g.sabores === true;
    if (itens.length < (sab ? 1 : 2)) return [];
    return [{ id: g.id, nome: g.nome.slice(0, 60), desc: typeof g.desc === 'string' ? g.desc.slice(0, 160) : '', pergunta: typeof g.pergunta === 'string' && g.pergunta.trim() ? g.pergunta.slice(0, 60) : 'Escolha uma opção', ...(typeof g.selo === 'string' && g.selo.trim() ? { selo: g.selo.slice(0, 24) } : {}), itens, ...(sab ? { sabores: true as const } : {}), ...(sab && g.rascunho === true ? { rascunho: true as const } : {}), ...(sab && typeof g.foto === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(g.foto) && g.foto.length < 120_000 ? { foto: g.foto } : {}), ...(sab && typeof g.fotoG === 'string' && /^foto-[a-z0-9]{6,40}$/.test(g.fotoG) ? { fotoG: g.fotoG } : {}) }];
  });
}

// ---------- frase de chamada ----------

const CHAMADAS: { re: RegExp; frases: string[] }[] = [
  { re: /fam[ií]lia|galera/, frases: ['Pra reunir a galera toda.', 'Todo mundo satisfeito num pedido só.'] },
  { re: /casal|dupla|dois/, frases: ['Pra dividir a dois.', 'O jantar a dois resolvido.'] },
  { re: /combo|individual/, frases: ['Lanche, batata e bebida: o pedido completo.', 'Tudo o que você precisa num pedido só.'] },
  { re: /duplo|brut|monstro|mega|triplo/, frases: ['Pra quem chega com fome de verdade.', 'Dose dupla de sabor.'] },
  { re: /batata|fritas|porc/, frases: ['Crocante por fora, macia por dentro.', 'Perfeita pra acompanhar.'] },
  { re: /bacon/, frases: ['Com bacon crocante, do jeito que tem que ser.'] },
  { re: /calabresa/, frases: ['Sabor marcante da calabresa.'] },
  { re: /frango|chicken/, frases: ['Frango suculento e bem temperado.'] },
  { re: /refri|coca|guaran|pepsi|fanta|lata|suco|agua|bebida/, frases: ['Geladinho pra acompanhar.', 'Pra matar a sede.'] },
  { re: /requeij|cheddar|queijo|mucarela|mussarela/, frases: ['Mais cremoso, mais gostoso.'] },
  { re: /smash|burg|hamb|lanche|x-|classic/, frases: ['Feito na hora, quentinho.', 'O clássico que não erra.', 'Suculento do primeiro ao último pedaço.'] },
  { re: /doce|sobremesa|brownie|pudim|sorvete|milk/, frases: ['Pra fechar com chave de ouro.'] },
];

/** Uma frase curta e simples para chamar o cliente, pelo nome e pela categoria do produto. */
export function sugerirChamada(p: Pick<Product, 'nome' | 'categoria'>, variar = 0): string {
  const alvo = norm(`${p.nome} ${p.categoria}`);
  for (const c of CHAMADAS) {
    if (c.re.test(alvo)) {
      let h = variar;
      for (const ch of p.nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return c.frases[h % c.frases.length];
    }
  }
  return 'Feito com carinho pra você.';
}
