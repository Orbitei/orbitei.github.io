/**
 * Campanhas no WhatsApp sem custo: a loja escolhe um modelo pronto, o público sai dos clientes
 * e das vendas, e o sistema abre o WhatsApp de um cliente por vez com a mensagem já personalizada.
 * Nada é enviado sozinho (sem API paga, sem risco de bloqueio do número). Puro, para testar.
 */
import type { Cliente, CupomCardapio } from '../types';
import { textoCupom } from './cupons';

export type Publico = 'todos' | 'sumidos' | 'nunca' | 'aniversario' | 'premio' | 'fieis';

export const PUBLICOS: { id: Publico; nome: string; texto: string }[] = [
  { id: 'todos', nome: 'Todos os clientes', texto: 'Quem tem WhatsApp cadastrado' },
  { id: 'fieis', nome: 'Clientes fiéis', texto: '3 compras ou mais' },
  { id: 'sumidos', nome: 'Sumidos', texto: 'Não compram há 45 dias ou mais' },
  { id: 'nunca', nome: 'Ainda não compraram', texto: 'Cadastrados sem nenhuma compra' },
  { id: 'aniversario', nome: 'Aniversário esta semana', texto: 'Precisa da data no cadastro' },
  { id: 'premio', nome: 'Prêmio do cartão liberado', texto: 'Cartão fidelidade completo' },
];

export interface Modelo {
  id: string;
  titulo: string;
  /** quando usar, em uma linha */
  quando: string;
  publico: Publico;
  /** com {nome}, {loja}, {link}, {cupom} */
  texto: string;
  /** só para quem vende comida, só para loja, ou para todos */
  para?: 'comida' | 'loja';
}

export const MODELOS: Modelo[] = [
  { id: 'dia-fraco', titulo: 'Promoção do dia fraco', quando: 'Segunda a quarta, para encher o dia parado', publico: 'todos', para: 'comida', texto: 'Oi, {nome}! Hoje na {loja} tem promoção só para quem é cliente 😋{cupom}\nPeça por aqui: {link}' },
  { id: 'fim-semana', titulo: 'Combo do fim de semana', quando: 'Quinta ou sexta, antes do movimento', publico: 'todos', para: 'comida', texto: 'Oi, {nome}! O fim de semana chegou e o combo da {loja} está te esperando 🍔🍟{cupom}\nMonte seu pedido: {link}' },
  { id: 'chegou', titulo: 'Chegou novidade', quando: 'Quando chegar produto novo ou reposição', publico: 'todos', para: 'loja', texto: 'Oi, {nome}! Chegou novidade aqui na {loja} ✨ Separei o catálogo atualizado para você dar uma olhada:{cupom}\n{link}' },
  { id: 'oferta-semana', titulo: 'Ofertas da semana', quando: 'Começo da semana', publico: 'todos', texto: 'Oi, {nome}! Saíram as ofertas da semana da {loja}. Corre que é por pouco tempo:{cupom}\n{link}' },
  { id: 'saudade', titulo: 'Sentimos sua falta', quando: 'Para trazer de volta quem sumiu', publico: 'sumidos', texto: 'Oi, {nome}! Aqui é da {loja}. Faz um tempinho que você não aparece e a gente sentiu sua falta 💛{cupom}\nDá uma olhada no que tem hoje: {link}' },
  { id: 'primeira', titulo: 'Primeira compra', quando: 'Para quem se cadastrou e ainda não comprou', publico: 'nunca', texto: 'Oi, {nome}! Que bom ter você com a gente na {loja}. Para a sua primeira compra:{cupom}\nNosso catálogo: {link}' },
  { id: 'vip', titulo: 'Obrigado, cliente fiel', quando: 'Para agradecer quem sempre compra', publico: 'fieis', texto: 'Oi, {nome}! Você é um dos clientes mais especiais da {loja} e a gente quis agradecer 🙏{cupom}\nQuando quiser: {link}' },
  { id: 'aniversario', titulo: 'Feliz aniversário', quando: 'Na semana do aniversário', publico: 'aniversario', texto: 'Feliz aniversário, {nome}! 🎉 Toda a equipe da {loja} deseja um dia muito especial.{cupom}\n{link}' },
  { id: 'premio', titulo: 'Seu prêmio está liberado', quando: 'Cartão fidelidade completo', publico: 'premio', texto: 'Oi, {nome}! Seu cartão fidelidade da {loja} está completo 🎁 Na próxima compra o prêmio é seu.\n{link}' },
];

export function modelosPara(comida: boolean): Modelo[] {
  return MODELOS.filter((m) => !m.para || m.para === (comida ? 'comida' : 'loja'));
}

/** Primeiro nome, com a primeira letra maiúscula ("MARIA DA SILVA" → "Maria"). */
export function primeiroNome(nome: string): string {
  const p = nome.trim().split(/\s+/)[0] ?? '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}

/** Monta a mensagem de um cliente. Sem nome, "Oi, {nome}!" vira "Oi!". */
export function montarMensagem(texto: string, d: { nome: string; loja: string; link: string; cupom: CupomCardapio | null }): string {
  const nome = primeiroNome(d.nome);
  const cupom = d.cupom ? `\nUse o cupom *${d.cupom.codigo}* e ganhe ${textoCupom(d.cupom)}.` : '';
  return texto
    .replace(/,\s*\{nome\}/g, nome ? `, ${nome}` : '')
    .replace(/\{nome\}/g, nome)
    .replace(/\{loja\}/g, d.loja.trim() || 'nossa loja')
    .replace(/\{cupom\}/g, cupom)
    .replace(/\{link\}/g, d.link)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Telefone do cliente em formato do WhatsApp (55 + DDD + número), ou '' se não der para usar. */
export function whatsDoCliente(tel: string): string {
  let d = tel.replace(/\D/g, '');
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 && d.length <= 13 ? d : '';
}

export interface LinhaPublico {
  c: Cliente;
  compras: number;
  diasSemComprar: number | null;
  aniversario: boolean;
  premio: boolean;
}

/** Quem recebe a campanha: só quem tem WhatsApp válido e não pediu para sair da lista. */
export function filtrarPublico(p: Publico, linhas: LinhaPublico[]): LinhaPublico[] {
  return linhas.filter((l) => {
    if (!whatsDoCliente(l.c.telefone) || l.c.semCampanha) return false;
    switch (p) {
      case 'fieis':
        return l.compras >= 3;
      case 'sumidos':
        return l.diasSemComprar != null && l.diasSemComprar >= 45;
      case 'nunca':
        return l.compras === 0;
      case 'aniversario':
        return l.aniversario;
      case 'premio':
        return l.premio;
      default:
        return true;
    }
  });
}
