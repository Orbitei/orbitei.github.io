/**
 * Lojas do Orbitei: cada loja tem um link próprio (orbitei.com.br/nomedaloja) e uma equipe.
 * Tudo aqui é puro para poder ser testado. As mesmas regras valem no Firestore (firestore.rules).
 */

/** Papéis dentro de uma loja. */
export type Papel = 'dono' | 'gerente' | 'caixa';

/** Quem pode entrar numa loja (documento acessos/{idDaLoja}). */
export interface Acesso {
  /** id da loja = o que vem depois de orbitei.com.br/ */
  id: string;
  nome: string;
  dono: string;
  /** e-mails que podem entrar (inclui o dono) */
  equipe: string[];
  papeis: Record<string, Papel>;
  plano: 'teste' | 'ativo' | 'atrasado' | 'pausado';
  criado: string;
  /** plano escolhido (src/core/plano.ts); vazio = tudo liberado. Só a equipe Orbitei grava */
  pacote?: 'gratis' | 'entrada' | 'plus' | 'completo';
  /** quando o dono aceitou os Termos de uso e a Política de privacidade, e qual versão */
  termos?: string;
  termosVersao?: string;
  /** o dono pode desligar o acesso do suporte da Ominis (false = desligado; vazio = ligado) */
  suporte?: boolean;
  /** funções que a equipe Orbitei ligou ou desligou nesta loja (por cima do segmento) */
  funcoes?: Partial<Record<import('./segmentos').FuncaoId, boolean>>;
}

/** A Ominis entra nesta loja? (o dono pode desligar o suporte em Equipe) */
export const suporteLigado = (a: Pick<Acesso, 'suporte'> | null | undefined) => a?.suporte !== false;

/** Equipe da Ominis: vê e entra em todas as lojas. A mesma lista está nas regras do Firestore. */
export const OMINIS = ['j.victor.baros.live@gmail.com'];
export const ehOminis = (email: string) => OMINIS.includes(email.toLowerCase());

/** Endereços que são do próprio sistema e não podem virar link de loja. */
export const RESERVADOS = [
  'admin', 'api', 'app', 'assets', 'cardapio', 'catalogo', 'contato', 'entrar', 'icones', 'inicio', 'loja', 'lojas',
  'ominis', 'orbitei', 'painel', 'planos', 'privacidade', 'sair', 'sistema', 'suporte', 'termos', 'www',
];

const LINK = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

/** "Empório Dona Zica!" → "emporio-dona-zica" */
export function linkDe(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
}

/** O link serve? Devolve o motivo quando não serve. */
export function problemaNoLink(link: string): string {
  if (!link) return 'Escolha o link da loja.';
  if (link.length < 3) return 'O link precisa ter pelo menos 3 letras.';
  if (link.length > 30) return 'O link pode ter no máximo 30 letras.';
  if (!LINK.test(link)) return 'Use só letras sem acento, números e hífen (sem hífen no começo ou no fim).';
  if (link.includes('--')) return 'Não use dois hífens seguidos.';
  if (RESERVADOS.includes(link)) return 'Esse endereço é do sistema. Escolha outro.';
  return '';
}

/** Outras opções quando o link já está em uso: "jottav" → "jottav-burguer", "jottav2"… */
export function sugestoes(link: string, extra = ''): string[] {
  const base = link.slice(0, 26);
  const ex = linkDe(extra);
  const lista = [ex && !base.includes(ex) && `${base}-${ex}`.slice(0, 30), `${base}-oficial`, `${base}2`, `${base}-loja`, `loja-${base}`.slice(0, 30)];
  return [...new Set(lista.filter((l): l is string => !!l && !problemaNoLink(l) && l !== link))].slice(0, 3);
}

/** Versão dos Termos de uso e da Política de privacidade (public/termos e public/privacidade). Mudou o texto, mude a data. */
export const TERMOS_VERSAO = '2026-12-15';

/** Acesso de uma loja nova: quem cadastra vira o dono, em teste, e fica registrado que aceitou os termos (versão e quando). */
export function novoAcesso(_link: string, nome: string, email: string, agora = new Date()): Omit<Acesso, 'id'> {
  const e = email.toLowerCase();
  const quando = agora.toISOString();
  return { nome: nome.trim().slice(0, 60), dono: e, equipe: [e], papeis: { [e]: 'dono' }, plano: 'teste', criado: quando, termos: quando, termosVersao: TERMOS_VERSAO };
}

/** Papel de alguém numa loja ('' se não tem acesso). A Ominis entra como gerente nas lojas dos clientes. */
export function papelDe(a: Pick<Acesso, 'equipe' | 'papeis' | 'suporte'>, email: string): Papel | '' {
  const e = email.toLowerCase();
  if (a.equipe.includes(e)) return a.papeis[e] ?? 'caixa';
  return ehOminis(e) && suporteLigado(a) ? 'gerente' : '';
}

/** Endereço público da loja. `site` é a raiz do site (ex.: https://orbitei.com.br/). */
export const linkPublico = (site: string, id: string) => `${site.replace(/\/?$/, '/')}${id}`;
