/**
 * Entende o nome que a foto do cupom leu torto. Primeiro procura nas compras passadas (o mercado imprime sempre
 * igual, e o que a pessoa corrigiu uma vez fica aprendido); depois conserta palavra por palavra.
 */
import type { Investimento, LinhaLida } from './investimento';

/** Letras e números que a foto troca viram a mesma coisa. */
const casca = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[0q]/g, 'o')
    .replace(/[1l|!]/g, 'i')
    .replace(/[5$]/g, 's')
    .replace(/8/g, 'b')
    .replace(/6/g, 'g')
    .replace(/[^a-z\d]+/g, ' ')
    .trim();

/** Quantas letras é preciso trocar para um virar o outro. */
export function distancia(a: string, b: string): number {
  let antes = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const linha = [i];
    for (let j = 1; j <= b.length; j++) linha.push(Math.min(antes[j] + 1, linha[j - 1] + 1, antes[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    antes = linha;
  }
  return antes[b.length];
}
const perto = (a: string, b: string) => 1 - distancia(a, b) / Math.max(a.length, b.length, 1);
/** De 0 a 1, quanto dois nomes lidos se parecem. */
export const parecido = (a: string, b: string) => perto(casca(a), casca(b));

const PALAVRAS =
  'absorvente acem acucar adesivo agua alcatra alcool alface alho aluminio amaciante ameixa amendoim americana antarctica arroz artesanal atum azeite azeitona bacon bacalhau baguete balde banana barbecue batata bebida beterraba biscoito bisnaga bovina branca branco branco brasa brioche brocolis brahma cafe calabresa caldo camarao canela canudo carne carvao catupiry cebola cebolinha cenoura cereal cerveja cheddar chocolate cheiro coalho coca cola coco coentro cogumelo colorau condensado congelada congelado copo costela couve coxa coxinha creme cristal crespa cupim descartavel desinfetante detergente doce embalagem empanado erva ervilha esponja extrato fanta farinha farofa fatiado fatiada feijao fermento file filme fosforo frango fralda fresco frita fritas fruta fuba gelo gergelim goiabada granulado guarana guardanapo hamburguer heinz hellmanns iogurte italiana italiano jalapeno ketchup kitano lagarto laranja lata legume leite leitinho lenco limao limpeza lingua linguica liquido lixo longa lustra macarrao maca maionese maminha mandioca manga manjericao manteiga maracuja margarina marmita massa melancia melao mexerica milho moida molho morango mortadela mostarda mussarela nata nescau ninho oleo oregano ovos paio palito palmito panceta papel parmesao patinho peito pepino pepsi peixe pernil perdigao picanha picles pimenta pimentao pizza plastico pomarola porco prato presunto queijo quitute rabanete refrigerante refresco repolho requeijao ricota rucula roxa sabao sabonete saco sacola sadia sal salada salame salgadinho salsa salsicha sanitaria sardinha seara sinha skol soja sorvete sprite suco suina tempero toalha tomate torrada trigo triturado uva vinagre verde vassoura vermelha vermelho'.split(' ');

/** As palavras certas: as do dia a dia e as da própria loja (produtos, ingredientes, compras passadas). */
export function dicionario(nomes: string[]): Map<string, string> {
  const d = new Map<string, string>();
  for (const p of [...PALAVRAS, ...nomes.flatMap((n) => n.toLowerCase().split(/[^\p{L}]+/u))]) if (p.length >= 4) d.set(casca(p), p);
  return d;
}

function palavraCerta(p: string, d: Map<string, string>): string {
  const c = casca(p).replace(/ /g, '');
  // número com medida (900ml, 1,5l, 2kg) fica como está
  if (c.length < 4 || /^\d+([.,]\d+)?(ml|kg|g|l|lt|un|cm)$/i.test(p)) return p;
  if (d.has(c)) return d.get(c)!;
  const pode = c.length >= 10 ? 3 : c.length >= 6 ? 2 : 1;
  let melhor: { p: string; n: number } | null = null;
  let empate = false;
  for (const [k, certa] of d) {
    if (Math.abs(k.length - c.length) > pode) continue;
    const n = distancia(c, k);
    if (n > pode || (n === pode && c[0] !== k[0] && c.length < 9)) continue;
    if (!melhor || n < melhor.n) [melhor, empate] = [{ p: certa, n }, false];
    else if (n === melhor.n && certa !== melhor.p) empate = true;
  }
  return melhor && !empate ? melhor.p : p;
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Tira o código que a foto leu com letras no meio (789ogoogi5s838s). */
const semResto = (t: string) => {
  const p = t.split(' ');
  return p.length > 2 && p[0].length >= 8 && p[0].replace(/\D/g, '').length >= 3 ? p.slice(1).join(' ') : t;
};

/** Os itens lidos, com o nome que a loja usa e o destino da última vez. `lido` guarda o que estava no cupom, para aprender. */
export function reconhecer(itens: LinhaLida[], compras: Investimento[] | undefined, nomes: string[]): LinhaLida[] {
  const vistas = [...(compras ?? [])].sort((a, b) => b.lancado.localeCompare(a.lancado)).flatMap((c) => c.linhas ?? []).filter((l) => l.nome.trim().length >= 4);
  const d = dicionario([...nomes, ...vistas.map((l) => l.nome)]);
  return itens.map((i) => {
    const cru = casca(i.nome);
    let igual: { l: (typeof vistas)[number]; n: number } | null = null;
    for (const l of vistas)
      for (const t of [l.lido, l.nome]) {
        if (!t) continue;
        const n = perto(cru, casca(t));
        if (n >= 0.78 && (!igual || n > igual.n + 0.001)) igual = { l, n };
      }
    const lido = i.nome;
    if (igual) return { ...i, nome: igual.l.nome, destino: igual.l.destino, lido };
    const nome = maiuscula(semResto(i.nome).split(' ').map((p) => palavraCerta(p, d)).join(' '));
    return { ...i, nome, lido };
  });
}
