/** Administração: o que falta para a loja de um cliente estar pronta, olhando só o cardápio público dela. */
import type { CardapioArquivo } from './vitrine';

export interface ItemPronta {
  id: string;
  titulo: string;
  nota: string;
  feito: boolean;
  /** como pedir ao dono, em linguagem simples */
  pedir: string;
}

export function lojaPronta(json: string, ultimoUso?: string): ItemPronta[] {
  let a: Partial<CardapioArquivo> = {};
  try {
    a = (JSON.parse(json || '{}') as Partial<CardapioArquivo>) ?? {};
  } catch {
    /* cardápio ilegível: conta como não publicado */
  }
  const l = a.loja;
  const itens = (a.categorias ?? []).flatMap((c) => c.itens ?? []);
  const comFoto = itens.filter((i) => !!i.f).length;
  const e = l?.entrega;
  return [
    { id: 'itens', titulo: 'Itens no cardápio', nota: itens.length ? `${itens.length} no ar` : 'cardápio vazio', feito: itens.length >= 5, pedir: 'a lista dos seus produtos com os preços (pode ser foto do cardápio)' },
    { id: 'fotos', titulo: 'Fotos dos itens', nota: itens.length ? `${comFoto} de ${itens.length} com foto` : 'sem itens ainda', feito: itens.length > 0 && comFoto * 2 >= itens.length, pedir: 'fotos dos produtos, começando pelos que mais vendem' },
    { id: 'logo', titulo: 'Logo', nota: l?.logo ? 'enviada' : 'falta enviar', feito: !!l?.logo, pedir: 'a sua logo' },
    { id: 'whats', titulo: 'WhatsApp dos pedidos', nota: l?.whatsapp ? 'cadastrado' : 'sem ele o pedido não chega', feito: !!l?.whatsapp, pedir: 'o número de WhatsApp que recebe os pedidos' },
    { id: 'horario', titulo: 'Horário', nota: l?.horarios?.some(Boolean) ? 'cadastrado' : 'falta dizer quando abre', feito: !!l?.horarios?.some(Boolean), pedir: 'os dias e horários de funcionamento' },
    { id: 'entrega', titulo: 'Entrega ou retirada', nota: e?.ativa && e.retirada ? 'entrega e retirada' : e?.ativa ? 'só entrega' : e?.retirada ? 'só retirada' : 'nenhuma ligada', feito: !!(e && (e.ativa || e.retirada)), pedir: 'como você entrega, com as taxas por bairro' },
    { id: 'pix', titulo: 'Pix', nota: l?.pix ? 'cadastrado' : 'o cliente não vê a chave no pedido', feito: !!l?.pix, pedir: 'cadastrar a chave Pix em Minha loja (só você digita)' },
    { id: 'uso', titulo: 'Já usou o sistema', nota: ultimoUso ? 'sim' : 'ainda não', feito: !!ultimoUso, pedir: 'fazer um pedido de teste comigo' },
  ];
}

export function mensagemPronta(nome: string, itens: ItemPronta[]): string {
  const f = itens.filter((i) => !i.feito);
  if (!f.length) return `Oi! Aqui é do Orbitei. A ${nome} está pronta para vender. Já pode divulgar o link!`;
  return `Oi! Aqui é do Orbitei. Falta pouco para a ${nome} ficar pronta. Preciso de:\n\n${f.map((i, k) => `${k + 1}. ${i.pedir.charAt(0).toUpperCase()}${i.pedir.slice(1)}`).join('\n')}\n\nPode mandar por aqui, no seu tempo.`;
}
