/**
 * Segmentos: o sistema já vem arrumado para o tipo de negócio da loja.
 * O segmento só esconde do menu o que não faz sentido (nada é apagado) e troca algumas palavras.
 * A loja liga e desliga as peças em Ajustes → Funções da loja (config.pecas), e a equipe Orbitei pode ligar ou desligar
 * funções de uma loja (pedido do cliente), por cima do segmento.
 */

export type FuncaoId = 'balanca' | 'lotes' | 'etiquetas' | 'ficha' | 'adicionais' | 'kits' | 'orcamento' | 'precificacao' | 'compras' | 'automacao' | 'contas' | 'campanhas' | 'plataformas' | 'posta';

/** Funções que mudam por segmento (as outras aparecem para todos). */
export const FUNCOES: { id: FuncaoId; nome: string; rota: string; texto: string }[] = [
  { id: 'balanca', nome: 'Balança', rota: '/balanca', texto: 'Venda por peso e códigos da balança' },
  { id: 'lotes', nome: 'Compras e notas', rota: '/lotes', texto: 'O que a loja comprou, com a foto da nota, o estoque e o custo' },
  { id: 'etiquetas', nome: 'Etiquetas', rota: '/etiquetas', texto: 'Etiquetas de preço, peso e código de barras' },
  { id: 'ficha', nome: 'Ficha técnica', rota: '/ficha', texto: 'Ingredientes e custo de cada item' },
  { id: 'adicionais', nome: 'Adicionais', rota: '/adicionais', texto: 'Bacon, cheddar e outros extras do lanche' },
  { id: 'kits', nome: 'Kits e ofertas', rota: '/kits', texto: 'Combos, kits, cupons e ofertas' },
  { id: 'orcamento', nome: 'Orçamentos', rota: '/orcamento', texto: 'Orçamentos e encomendas' },
  { id: 'precificacao', nome: 'Precificação', rota: '/precificacao', texto: 'Custos, taxas e margem' },
  { id: 'compras', nome: 'Lista de compras', rota: '/compras', texto: 'O que comprar para repor' },
  { id: 'automacao', nome: 'Automação', rota: '/automacao', texto: 'Avisos para outros sistemas' },
  { id: 'contas', nome: 'Contas e fiado', rota: '/contas', texto: 'O que pagar, o que receber e o fiado' },
  { id: 'campanhas', nome: 'Campanhas', rota: '/campanhas', texto: 'Mensagens para trazer o cliente de volta' },
  { id: 'plataformas', nome: 'iFood e outros', rota: '/vendas?aba=apps', texto: 'Uma aba no PDV para somar as vendas dos apps ao dia' },
  { id: 'posta', nome: 'Posta Aí', rota: '/posta-ai', texto: 'Ideias e artes para o Instagram' },
];

export type EstiloCatalogo = 'restaurante' | 'vitrine' | 'emporio';

export interface Segmento {
  id: string;
  nome: string;
  grupo: 'Comida' | 'Peso e frescos' | 'Loja' | 'Entrega' | 'Outro';
  /** funções ligadas (as que não estão aqui ficam escondidas) */
  funcoes: FuncaoId[];
  /** nome de "Kits e ofertas" no menu */
  kits: string;
  /** estilo de catálogo sugerido */
  catalogo: EstiloCatalogo;
  /** o que vem depois, só deste segmento (para mostrar na escolha) */
  dica: string;
}

const BASE: FuncaoId[] = ['precificacao', 'compras', 'automacao', 'contas', 'campanhas', 'plataformas', 'posta'];
const s = (id: string, nome: string, grupo: Segmento['grupo'], funcoes: FuncaoId[], kits: string, catalogo: EstiloCatalogo, dica: string): Segmento => ({ id, nome, grupo, funcoes: [...funcoes, ...BASE], kits, catalogo, dica });

export const SEGMENTOS: Segmento[] = [
  s('hamburgueria', 'Hamburgueria e lanches', 'Comida', ['ficha', 'adicionais', 'lotes', 'kits'], 'Combos e ofertas', 'restaurante', 'Adicionais, combos e "turbine o pedido".'),
  s('pizzaria', 'Pizzaria', 'Comida', ['ficha', 'adicionais', 'lotes', 'kits'], 'Combos e ofertas', 'restaurante', 'Sabores divididos e borda.'),
  s('sushi', 'Japonês e sushi', 'Comida', ['ficha', 'adicionais', 'kits', 'lotes', 'orcamento'], 'Combinados e ofertas', 'restaurante', 'Peças por item e combinados.'),
  s('acai', 'Açaí e sorveteria', 'Comida', ['ficha', 'adicionais', 'lotes', 'kits'], 'Combos e ofertas', 'restaurante', 'Monte o seu, com adicionais.'),
  s('marmitaria', 'Marmitaria e restaurante', 'Comida', ['ficha', 'adicionais', 'lotes', 'kits', 'orcamento'], 'Combos e ofertas', 'restaurante', 'Cardápio do dia e encomendas para eventos.'),
  s('padaria', 'Padaria e confeitaria', 'Comida', ['balanca', 'lotes', 'etiquetas', 'ficha', 'adicionais', 'kits', 'orcamento'], 'Kits e ofertas', 'vitrine', 'Encomendas com data de retirada e sinal no Pix.'),
  s('carnes', 'Casa de carnes', 'Peso e frescos', ['balanca', 'lotes', 'etiquetas', 'kits', 'orcamento'], 'Kits e ofertas', 'vitrine', 'Corte e preparo, e aviso de que o peso pode variar.'),
  s('peixaria', 'Peixaria e frutos do mar', 'Peso e frescos', ['balanca', 'lotes', 'etiquetas', 'kits', 'orcamento'], 'Kits e ofertas', 'vitrine', 'Limpeza e corte, e encomendas.'),
  s('hortifruti', 'Hortifrúti', 'Peso e frescos', ['balanca', 'lotes', 'etiquetas', 'kits'], 'Cestas e ofertas', 'vitrine', 'Cestas da semana.'),
  s('emporio', 'Empório, granel e temperos', 'Peso e frescos', ['balanca', 'lotes', 'etiquetas', 'kits', 'orcamento'], 'Kits e ofertas', 'vitrine', 'Venda por peso, lotes e validade.'),
  s('agua-gas', 'Água e gás', 'Entrega', [], 'Ofertas', 'emporio', 'Lembrete de reposição e troca de vasilhame.'),
  s('adega', 'Adega e bebidas', 'Loja', ['etiquetas', 'kits', 'lotes'], 'Combos e ofertas', 'vitrine', 'Combos, gelada ou natural, e aviso de maioridade.'),
  s('moda', 'Moda e acessórios', 'Loja', ['etiquetas', 'kits'], 'Kits e ofertas', 'vitrine', 'Grade de tamanho e cor.'),
  s('cosmeticos', 'Cosméticos e perfumaria', 'Loja', ['etiquetas', 'kits', 'lotes'], 'Kits e ofertas', 'vitrine', 'Kits de presente e validade.'),
  s('petshop', 'Pet shop', 'Loja', ['etiquetas', 'kits', 'lotes', 'balanca'], 'Kits e ofertas', 'vitrine', 'Ração por peso e lembrete de reposição.'),
  s('farmacia', 'Farmácia e drogaria', 'Loja', ['etiquetas', 'lotes', 'orcamento'], 'Ofertas', 'vitrine', 'Só produtos de venda livre no catálogo.'),
  s('geral', 'Outro tipo de negócio', 'Outro', ['balanca', 'lotes', 'etiquetas', 'ficha', 'adicionais', 'kits', 'orcamento'], 'Kits e ofertas', 'vitrine', 'Tudo ligado; esconda o que não usar.'),
];

export const segmentoDe = (id: string | undefined): Segmento | null => SEGMENTOS.find((x) => x.id === id) ?? null;
/** Vende por peso? (decide se aparecem gramas, mixes e exemplos de granel) Sem ramo escolhido, continua como sempre. */
export const vendePorPeso = (id: string | undefined) => {
  const g = segmentoDe(id)?.grupo;
  return !g || g === 'Peso e frescos' || g === 'Outro' || id === 'petshop' || id === 'padaria';
};
/** Unidade com que um produto novo começa: lanche, roupa e bebida são por unidade; empório e carnes, por quilo. */
export const unidadePadrao = (id: string | undefined) => (segmentoDe(id) && segmentoDe(id)!.grupo !== 'Peso e frescos' ? 'un' : 'kg');
const EXEMPLOS: Record<string, string> = { hamburgueria: 'X-Burguer', pizzaria: 'Pizza calabresa', sushi: 'Hot roll (8 peças)', acai: 'Açaí 500 ml', marmitaria: 'Marmita média', padaria: 'Pão francês', carnes: 'Picanha', peixaria: 'Filé de tilápia', hortifruti: 'Banana prata', 'agua-gas': 'Galão de água 20 L', adega: 'Vinho tinto 750 ml', moda: 'Camiseta básica', cosmeticos: 'Creme hidratante', petshop: 'Ração para gatos', farmacia: 'Protetor solar' };
/** Exemplo de nome de produto do ramo. */
export const exemploDeProduto = (id: string | undefined) => EXEMPLOS[id ?? ''] ?? 'Castanha-do-pará';
/** Prêmio do cartão fidelidade que faz sentido no ramo (a loja troca quando quiser). */
export const premioPadrao = (id: string | undefined) => {
  const g = segmentoDe(id)?.grupo;
  return g === 'Comida' ? 'Um item do cardápio à escolha' : !g || id === 'emporio' ? '100 g de tempero à escolha' : 'Um brinde da loja';
};
export const GRUPOS_SEGMENTO = ['Comida', 'Peso e frescos', 'Loja', 'Entrega', 'Outro'] as const;

/** Funções ligadas para a loja: o segmento; "mostrar tudo" liga todas; depois a escolha da loja; por cima de tudo, a da equipe Orbitei. */
export function funcoesLigadas(segmento: string | undefined, ajustes: Partial<Record<FuncaoId, boolean>> | undefined, mostrarTudo: boolean, pecas?: Partial<Record<FuncaoId, boolean>>): Set<FuncaoId> {
  const seg = segmentoDe(segmento);
  // sem segmento escolhido: tudo aparece (lojas antigas continuam como estavam)
  const base = new Set<FuncaoId>(mostrarTudo || !seg ? FUNCOES.map((f) => f.id) : seg.funcoes);
  for (const [k, v] of Object.entries({ ...pecas, ...ajustes })) {
    if (!FUNCOES.some((f) => f.id === k)) continue;
    if (v) base.add(k as FuncaoId);
    else base.delete(k as FuncaoId);
  }
  return base;
}

/** A rota aparece no menu? (rotas que não são de função aparecem sempre) */
export function rotaVisivel(rota: string, ligadas: Set<FuncaoId>): boolean {
  const f = FUNCOES.find((x) => x.rota === rota);
  return !f || ligadas.has(f.id);
}

/** Ajustes da equipe Orbitei vindos da nuvem (só as funções conhecidas, só sim/não). */
export function ajustesDe(raw: unknown): Partial<Record<FuncaoId, boolean>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o: Partial<Record<FuncaoId, boolean>> = {};
  for (const f of FUNCOES) {
    const v = (raw as Record<string, unknown>)[f.id];
    if (typeof v === 'boolean') o[f.id] = v;
  }
  return Object.keys(o).length ? o : undefined;
}
