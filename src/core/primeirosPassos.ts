/**
 * Primeiros passos de uma loja nova: o que falta para começar a vender pelo link.
 * Lógica pura (para testar). A tela mostra só para quem cuida da loja.
 */
import type { Product, Settings, StoreInfo } from '../types';
import { cfgOrcamento, whatsLoja } from './orcamentos';
import { vitrineDe } from './vitrine';

export interface Passo {
  id: 'segmento' | 'logo' | 'produtos' | 'fotos' | 'whatsapp' | 'horarios' | 'pix' | 'compartilhar';
  titulo: string;
  texto: string;
  /** tela que resolve */
  to: string;
  feito: boolean;
}

export function primeirosPassos(loja: StoreInfo, produtos: Product[], config: Settings, compartilhou: boolean): Passo[] {
  const v = vitrineDe(loja);
  const comPreco = produtos.filter((p) => (p.venda ?? 0) > 0);
  const comFoto = produtos.filter((p) => !!p.foto);
  const pix = cfgOrcamento(config.orcamentoCfg).pixChave.trim();
  return [
    { id: 'segmento', titulo: 'Escolha o tipo de negócio', texto: 'O menu se arruma para o seu ramo.', to: '/loja', feito: !!config.segmento },
    { id: 'logo', titulo: 'Envie a logo', texto: 'As cores do catálogo saem dela.', to: '/loja', feito: !!loja.logo },
    { id: 'produtos', titulo: 'Cadastre 5 produtos com preço', texto: comPreco.length ? `${Math.min(comPreco.length, 5)} de 5.` : 'Ou traga o cardápio que você já tem.', to: comPreco.length ? '/produtos' : '/trazer-cardapio', feito: comPreco.length >= 5 },
    { id: 'fotos', titulo: 'Coloque foto em 3 produtos', texto: 'Produto com foto vende mais.', to: '/produtos', feito: comFoto.length >= 3 },
    { id: 'whatsapp', titulo: 'Informe o WhatsApp dos pedidos', texto: 'É para onde o pedido vai.', to: '/pagina?aba=contato', feito: !!whatsLoja(loja) },
    { id: 'horarios', titulo: 'Diga os horários', texto: 'O catálogo avisa quando está fechado.', to: '/pagina?aba=pedido', feito: !!v.horarios?.length },
    { id: 'pix', titulo: 'Cadastre a chave Pix', texto: 'Para a placa do caixa e o orçamento.', to: '/orcamento', feito: !!pix },
    { id: 'compartilhar', titulo: 'Compartilhe o link da loja', texto: 'Na bio do Instagram e no WhatsApp.', to: '', feito: compartilhou },
  ];
}
