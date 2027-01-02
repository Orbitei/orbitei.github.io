/**
 * Lê um cardápio, catálogo ou lista de preços em texto (copiado, .txt, PDF ou foto lida no aparelho)
 * e tira dele categorias, produtos, preços e descrições. A loja confere tudo antes de importar.
 * Puro, para testar.
 */
import { newId } from './normalize';
import type { ImportRecord, Product } from '../types';

export interface ItemLido {
  id: string;
  nome: string;
  categoria: string;
  /** centavos; null = sem preço no texto */
  preco: number | null;
  descricao: string;
  /** vai para o catálogo (a pessoa desmarca o que não quer) */
  usar: boolean;
}

const PRECO = /(?:R\$\s*)?(\d{1,4}(?:\.\d{3})*,\d{2}|\d{1,4}\.\d{2})(?!\d)/g;
const paraCentavos = (t: string) => {
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
const limpar = (t: string) =>
  t
    .replace(/[.·•_…]{2,}/g, ' ')
    .replace(/\s*[-–—|:]\s*$/, '')
    .replace(/^[\s\-–—•*·>\d]+[.)]\s+/, '')
    .replace(/^[\s\-–—•*·>]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
const capitular = (t: string) => (t === t.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(t) ? t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : t);

/** Linha que parece título de categoria: curta, sem preço, sem ponto final. */
function pareceCategoria(l: string, proxTemPreco: boolean): boolean {
  if (l.length < 3 || l.length > 40 || /[.!?;]$/.test(l)) return false;
  const palavras = l.split(/\s+/).length;
  if (palavras > 5) return false;
  const maiusculas = l === l.toUpperCase() && /[A-ZÀ-Ú]/.test(l);
  return maiusculas || proxTemPreco || /^(lanches|bebidas|combos|porções|pizzas|sobremesas|açaí|temperos|massas|pratos|entradas|sucos|doces|salgados|carnes|peixes|ofertas)\b/i.test(l);
}

export function lerCardapioTexto(texto: string): ItemLido[] {
  const linhas = texto
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/\t/g, ' ').trim())
    .filter((l) => l && !/^(p[aá]gina|whats|instagram|@|www\.|https?:)/i.test(l) && !/^(mais (pedido|vendido)s?|novidade( da casa)?|novo|destaque)$/i.test(l));
  const out: ItemLido[] = [];
  let categoria = '';
  const temPreco = (l: string | undefined) => !!l && new RegExp(PRECO.source).test(l);
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const precos = [...l.matchAll(PRECO)];
    if (precos.length) {
      const antes = limpar(l.slice(0, precos[0].index));
      const depois = limpar(l.slice((precos.at(-1)!.index ?? 0) + precos.at(-1)![0].length));
      let nome = antes || depois;
      // "Nome" numa linha e o preço sozinho na seguinte
      if (!nome && out.length && out.at(-1)!.preco == null) {
        out.at(-1)!.preco = paraCentavos(precos[0][1]);
        continue;
      }
      if (!nome) continue;
      let descricao = antes && depois ? depois : '';
      // vários preços (P/M/G, 300/500 ml): o primeiro vira o preço; os outros ficam escritos na descrição
      if (precos.length > 1) descricao = [descricao, `Outros tamanhos: ${precos.slice(1).map((p) => `R$ ${p[1]}`).join(', ')}`].filter(Boolean).join('. ');
      // descrição depois de " - " no nome
      const m = /^(.{3,60}?)\s[-–—]\s(.{8,})$/.exec(nome);
      if (m) {
        nome = m[1];
        descricao = [m[2], descricao].filter(Boolean).join('. ');
      }
      // "a partir de" não é nome: vira aviso na descrição, para ninguém prometer um preço que não é o final
      const aPartir = /\s+a partir de:?$/i;
      if (aPartir.test(nome)) {
        nome = nome.replace(aPartir, '');
        descricao = ['Preço a partir deste valor', descricao].filter(Boolean).join('. ');
      }
      out.push({ id: newId(), nome: capitular(nome).slice(0, 80), categoria, preco: paraCentavos(precos[0][1]), descricao: descricao.slice(0, 300), usar: true });
      continue;
    }
    const lc = limpar(l);
    if (!lc) continue;
    // logo abaixo de um produto com preço, uma linha com vírgula, número ou começando em minúscula é a descrição dele
    // (ex.: "Pão, carne 150g e queijo"), mesmo que a linha seguinte tenha preço
    const ult = out.at(-1);
    const titulo = lc === lc.toUpperCase() && /[A-ZÀ-Ú]/.test(lc);
    const palavraDeCategoria = /^(lanches|bebidas|combos|porções|pizzas|sobremesas|açaí|temperos|massas|pratos|entradas|sucos|doces|salgados|carnes|peixes|ofertas|acompanhamentos|hambúrgueres|burgers)\b/i.test(lc);
    if (ult && ult.preco != null && temPreco(linhas[i - 1]) && !titulo && !palavraDeCategoria && (/,|\d/.test(lc) || /^[a-zà-ú(]/.test(lc)) && ult.descricao.length < 300) {
      ult.descricao = [ult.descricao, lc].filter(Boolean).join(' ').slice(0, 300);
      continue;
    }
    if (pareceCategoria(lc, temPreco(linhas[i + 1]) && !temPreco(lc))) {
      // título seguido de produto: categoria. Mas se o próximo é só um preço, é um produto sem preço na linha
      const prox = linhas[i + 1] ?? '';
      if (temPreco(prox) && !limpar(prox.replace(new RegExp(PRECO.source, 'g'), ''))) {
        out.push({ id: newId(), nome: capitular(lc).slice(0, 80), categoria, preco: null, descricao: '', usar: true });
      } else categoria = capitular(lc).slice(0, 40);
      continue;
    }
    // texto comprido ou em minúsculas logo depois de um produto: é a descrição dele
    const ultimo = out.at(-1);
    if (ultimo && (lc.length > 25 || /^[a-zà-ú(]/.test(lc)) && ultimo.descricao.length < 300) {
      ultimo.descricao = [ultimo.descricao, lc].filter(Boolean).join(' ').slice(0, 300);
      continue;
    }
    // nome sem preço (a pessoa preenche)
    if (lc.length <= 60) out.push({ id: newId(), nome: capitular(lc), categoria, preco: null, descricao: '', usar: true });
  }
  // nomes repetidos na mesma categoria: fica o primeiro
  const vistos = new Set<string>();
  return out.filter((x) => {
    const k = `${x.categoria}|${x.nome.toLowerCase()}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Junta os itens conferidos à lista da loja (produtos novos, por unidade). Desfazível como as outras importações. */
export function importarItens(itens: ItemLido[], produtos: Product[], categorias: string[]): { produtos: Product[]; categorias: string[]; registro: ImportRecord } {
  const usar = itens.filter((i) => i.usar && i.nome.trim());
  const novos: Product[] = usar.map((i) => ({
    id: newId(),
    nome: i.nome.trim(),
    categoria: i.categoria.trim(),
    unidade: 'un',
    custo: null,
    custosAdicionais: 0,
    venda: i.preco,
    propQtd: null,
    propUnidade: null,
    observacoes: '',
    ...(i.descricao.trim() ? { ingredientes: i.descricao.trim().slice(0, 300) } : {}),
  }));
  const cats = [...categorias];
  const catsNovas: string[] = [];
  for (const p of novos) if (p.categoria && !cats.includes(p.categoria)) (cats.push(p.categoria), catsNovas.push(p.categoria));
  return {
    produtos: [...produtos, ...novos],
    categorias: cats,
    registro: { adicionados: novos.map((p) => p.id), atualizados: [], categoriasAdicionadas: catsNovas, quando: Date.now(), resumo: `${novos.length} produtos trazidos do cardápio` },
  };
}
