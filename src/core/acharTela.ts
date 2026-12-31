/**
 * Busca do sistema: a pessoa escreve o que quer fazer ("taxa de entrega", "ifood", "pix") e chega na tela certa.
 * Só aparece o que ela pode abrir e o que a loja tem ligado. Puro, para testar.
 */
import { ehFamilia, type Familia, type ItemNav } from './menu';
import type { FuncaoId } from './segmentos';
import type { Acao } from './permissoes';
import { norm } from './normalize';

export interface Destino {
  titulo: string;
  /** endereço, com a aba ou a parte da tela */
  to: string;
  /** outras palavras que a pessoa pode usar */
  chaves: string;
  acao?: Acao;
  /** só aparece com esta função ligada */
  funcao?: FuncaoId;
}
/** Tarefas dentro das telas. As telas do menu entram sozinhas. */
export const TAREFAS: Destino[] = [
  { titulo: 'Registrar venda no balcão', to: '/vendas', chaves: 'vender receber caixa pdv dinheiro troco cupom desconto' },
  { titulo: 'Vendas do dia e resumo no WhatsApp', to: '/vendas?aba=dia', chaves: 'fechamento quanto vendi hoje corrigir cancelar venda errada recibo' },
  { titulo: 'Resumo para a declaração anual do MEI', to: '/relatorios?aba=declaracao', chaves: 'imposto renda dasn simei receita bruta contador faturamento ano', acao: 'relatorios' },
  { titulo: 'Tela da cozinha', to: '/cozinha', chaves: 'preparo preparar pedidos chapa pronto tempo kds tela grande', acao: 'pedidos' },
  { titulo: 'Abrir ou fechar o caixa', to: '/vendas?aba=caixa', chaves: 'sangria reforço troco inicial fechamento' },
  { titulo: 'Lançar venda do iFood, 99Food e outros', to: '/vendas?aba=apps', chaves: 'plataforma aplicativo comissão rappi keeta lançar', funcao: 'plataformas' },
  { titulo: 'Mudar preço, foto ou estoque de um produto', to: '/produtos', chaves: 'cadastrar item novo acabou esgotado imagem', acao: 'produtos' },
  { titulo: 'Mudar a ordem do cardápio', to: '/categorias', chaves: 'posição arrastar subir descer categoria seção', acao: 'produtos' },
  { titulo: 'Escolher onde cada adicional entra', to: '/adicionais', chaves: 'bacon extra turbinar batata monte o seu', acao: 'produtos' },
  { titulo: 'Modelos com sabores (milk-shake, pote de doce, açaí)', to: '/kits', chaves: 'milkshake combinação lançamento doce sabor escolher opções tamanho foto', acao: 'loja' },
  { titulo: 'Criar cupom de desconto', to: '/kits', chaves: 'promoção oferta código panfleto', acao: 'loja' },
  { titulo: 'Criar promoção ou novidade no topo do cardápio', to: '/pagina?ir=destaques', chaves: 'destaque banner arte brinde grátis lançamento', acao: 'loja' },
  { titulo: 'Taxa de entrega, horários e formas de pagamento', to: '/pagina?aba=pedido', chaves: 'motoboy frete retirada abre fecha aberto fechado funcionamento cartão', acao: 'loja' },
  { titulo: 'WhatsApp que recebe os pedidos', to: '/pagina?aba=contato', chaves: 'número telefone instagram facebook link botões cartão de visita', acao: 'loja' },
  { titulo: 'Esconder ou mostrar produto no cardápio', to: '/pagina?aba=itens', chaves: 'ocultar tirar aparecer catálogo sem estoque', acao: 'loja' },
  { titulo: 'Tema e visual do cardápio', to: '/pagina', chaves: 'cor aparência catálogo estilo arte', acao: 'loja' },
  { titulo: 'Chave Pix da loja', to: '/loja?ir=pix', chaves: 'qr code receber banco copia e cola', acao: 'loja' },
  { titulo: 'Cores do painel', to: '/loja?ir=cores', chaves: 'tema aparência sistema verde manga', acao: 'loja' },
  { titulo: 'Logo, nome e CNPJ da loja', to: '/loja', chaves: 'logomarca endereço dados razão social ramo tipo de negócio', acao: 'loja' },
  { titulo: 'Cartão fidelidade', to: '/clientes', chaves: 'prêmio pontos recompensa', acao: 'config' },
  { titulo: 'Fiado: quem está devendo', to: '/contas', chaves: 'cobrar dívida pagar depois' },
  { titulo: 'Contas a pagar', to: '/contas?aba=pagar', chaves: 'boleto fornecedor aluguel luz vencimento', acao: 'custos' },
  { titulo: 'Aluguel, luz e despesas fixas', to: '/precificacao?aba=custos', chaves: 'custo fixo imposto das embalagem', acao: 'custos' },
  { titulo: 'Taxas da maquininha', to: '/precificacao?aba=cartao', chaves: 'cartão crédito débito parcelado juros', acao: 'custos' },
  { titulo: 'Pôr a compra do dia', to: '/vendas?aba=dia&compra=nova', chaves: 'investimento investi gastei nota foto cupom mercado atacado', acao: 'lotes' },
  { titulo: 'Lançar nota no estoque, item por item', to: '/lotes', chaves: 'chegou entrada compra fornecedor xml custo mercadoria', acao: 'lotes' },
  { titulo: 'Trazer cardápio de foto, PDF ou texto', to: '/trazer-cardapio', chaves: 'importar subir lista antigo txt', acao: 'produtos' },
  { titulo: 'Convidar alguém para a equipe', to: '/equipe', chaves: 'funcionário caixa gerente senha acesso', acao: 'loja' },
  { titulo: 'Ligar ou desligar funções do menu', to: '/funcoes', chaves: 'sumiu não acho esconder aparecer', acao: 'config' },
  { titulo: 'Cópia de segurança', to: '/excel', chaves: 'backup baixar restaurar voltar perdi', acao: 'custos' },
];

export interface Achado {
  titulo: string;
  to: string;
  /** família do menu onde a tela fica ('' = solta) */
  onde: string;
}
const rota = (to: string) => to.split('?')[0];

/** Em que parte do menu a tela fica, nas palavras desta loja. */
export function ondeFica(menu: (ItemNav | Familia)[], to: string): string | null {
  const r = rota(to) === '/trazer-cardapio' ? '/importar' : rota(to);
  for (const x of menu) {
    if (!ehFamilia(x)) {
      if (x.to === r) return '';
    } else {
      const n = x.itens.find((i) => i.to === r);
      if (n) return x.titulo;
    }
  }
  return null;
}

/** O que combina com o texto, do mais certo ao menos. Sem texto: as telas do menu. */
export function acharTela(texto: string, menu: (ItemNav | Familia)[], podeFazer: (a: Acao) => boolean, ligadas?: Set<FuncaoId>): Achado[] {
  const telas: Destino[] = menu.flatMap((x) => (ehFamilia(x) ? x.itens : [x])).map((n) => ({ titulo: n.label, to: n.to, chaves: '' }));
  const todas = [...telas, ...TAREFAS.filter((t) => (!t.acao || podeFazer(t.acao)) && (!t.funcao || !ligadas || ligadas.has(t.funcao)))].flatMap((d) => {
    const onde = ondeFica(menu, d.to);
    return onde == null ? [] : [{ ...d, onde }];
  });
  const limpo = ({ titulo, to, onde }: Destino & { onde: string }): Achado => ({ titulo, to, onde });
  const ps = norm(texto).split(/\s+/).filter((p) => p.length > 1 && !/^(de|do|da|o|a|os|as|no|na|em|para|pra|como|um|uma|meu|minha|que)$/.test(p));
  if (!ps.length) return todas.slice(0, telas.length).map(limpo);
  return todas
    .map((d, i) => {
      const t = norm(d.titulo);
      const resto = norm(`${d.chaves} ${d.onde}`);
      let nota = 0;
      for (const p of ps) {
        if (t.split(/\s+/).some((w) => w.startsWith(p))) nota += 3;
        else if (t.includes(p)) nota += 2;
        else if (resto.split(/\s+/).some((w) => w.startsWith(p))) nota += 1.5;
        else return { d, i, nota: 0 };
      }
      return { d, i, nota };
    })
    .filter((x) => x.nota > 0)
    .sort((a, b) => b.nota - a.nota || a.i - b.i)
    .slice(0, 8)
    .map((x) => limpo(x.d));
}
