/**
 * Carteira de clientes do Orbitei (Administração): código de cada cliente, busca, o que precisa de atenção e os erros
 * que o sistema da loja avisou. Lógica pura, sem React nem Firebase. Nenhum dado de cliente final passa por aqui.
 */
import type { FichaCliente, Situacao } from './comercial';
import type { Acesso } from './lojas';
import { norm } from './normalize';
import { lojaLivre } from './plano';
import type { Saude } from './raioX';

// ----------------------------------------------------------------------- código

export const codigoBR = (n: number | undefined) => (n ? String(n) : '');

/** 6 números sorteados (100000 a 999999): não dá para adivinhar o de outro cliente nem saber quantos existem. */
const sorteia = () => 100_000 + Math.floor(Math.random() * 900_000);
/** Quem ainda não tem código ganha um sorteado. `usados` traz também os de lojas excluídas: número usado nunca volta. */
export function codigosQueFaltam(lojas: Pick<Acesso, 'id' | 'codigo'>[], usados: number[], sorteio: () => number = sorteia): { id: string; codigo: number }[] {
  const tem = new Set([...usados, ...lojas.map((l) => l.codigo ?? 0)]);
  return lojas
    .filter((l) => !l.codigo)
    .map((l) => {
      let codigo = sorteio();
      while (tem.has(codigo)) codigo = sorteio();
      tem.add(codigo);
      return { id: l.id, codigo };
    });
}

// ----------------------------------------------------------------------- cadastro

const so = (t: string) => t.replace(/\D/g, '');
/** CNPJ novo tem letras: 12.ABC.345/01DE-35. */
const letrasENumeros = (t: string) => t.replace(/[^a-z0-9]/gi, '').toUpperCase();
/** Telefone sem o 55 do Brasil. */
const semPais = (d: string) => (d.length >= 12 && d.startsWith('55') ? d.slice(2) : d);
/** CPF ou CNPJ com os pontos. Incompleto: devolve como foi escrito. */
export function documentoBR(v: string): string {
  const d = letrasENumeros(v);
  if (/^\d{11}$/.test(d)) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (/^[A-Z0-9]{12}\d{2}$/.test(d)) return d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, '$1.$2.$3/$4-$5');
  return v.trim();
}
/** Os números finais conferem? Pega o erro de digitação na hora. */
export function documentoCerto(v: string): boolean {
  const d = letrasENumeros(v);
  if (!/^(\d{11}|[A-Z0-9]{12}\d{2})$/.test(d) || /^(.)\1+$/.test(d)) return false;
  const dig = (n: number) => {
    let s = 0;
    for (let i = n - 1, p = 2; i >= 0; i--, p = d.length === 14 && p === 9 ? 2 : p + 1) s += (d.charCodeAt(i) - 48) * p;
    return s % 11 < 2 ? 0 : 11 - (s % 11);
  };
  const n = d.length - 2;
  return dig(n) === Number(d[n]) && dig(n + 1) === Number(d[n + 1]);
}

/** O que a própria loja preencheu em Minha loja (só com o acesso do suporte ligado). */
export interface CadastroLoja {
  documento: string;
  telefone: string;
  razao: string;
}
export interface Cliente {
  loja: Acesso;
  ficha: FichaCliente;
  cadastro?: CadastroLoja;
}
/** O que você escreveu na ficha vale primeiro; sem isso, o que a loja preencheu. */
export const documentoDe = (c: Cliente) => c.ficha.documento || c.cadastro?.documento || '';
export const telefoneDe = (c: Cliente) => c.ficha.telefone || c.cadastro?.telefone || '';

// ----------------------------------------------------------------------- busca

/** Quanto menor, mais em cima: nome, depois CNPJ/CPF, depois código, depois o resto. null = não é este. */
export function achou(c: Cliente, busca: string): number | null {
  const b = norm(busca).replace(/^(https?:\/\/)?(www\.)?orbitei\.com\.br\/?/, '');
  if (!b) return 9;
  const nome = norm(c.loja.nome);
  if (nome.startsWith(b)) return 0;
  if (nome.includes(b)) return 1;
  // "#482913" e "código 482913" são o mesmo cliente; digitando o começo já aparece
  const cod = b.match(/^(?:#|cod(?:igo)?\.?\s*)?0*(\d{1,6})$/);
  const exato = !!cod && !!c.loja.codigo && c.loja.codigo === Number(cod[1]);
  const d = so(b);
  // número com letras no meio ("rua 15") não é documento
  const numero = d.length >= 3 && !/[a-z]/.test(b);
  const doc = letrasENumeros(documentoDe(c));
  const bDoc = letrasENumeros(b);
  if ((numero || (bDoc.length >= 6 && /\d/.test(bDoc))) && (doc.startsWith(bDoc) || (bDoc.length > 4 && doc.includes(bDoc)))) return 2;
  if (exato || (numero && d.length <= 6 && codigoBR(c.loja.codigo).startsWith(d))) return 3;
  if (numero && doc.includes(d)) return 4;
  const resto = [c.loja.id, c.loja.dono, ...(c.loja.equipe ?? []), c.ficha.responsavel ?? '', c.ficha.cidade ?? '', c.cadastro?.razao ?? ''];
  if (resto.some((t) => norm(t).includes(b))) return 5;
  if (numero && so(telefoneDe(c)).includes(semPais(d))) return 6;
  return null;
}
export function buscarClientes<T extends Cliente>(lista: T[], busca: string): T[] {
  return lista
    .flatMap((c) => {
      const k = achou(c, busca);
      return k === null ? [] : [{ c, k }];
    })
    .sort((a, b) => a.k - b.k || a.c.loja.nome.localeCompare(b.c.loja.nome, 'pt-BR') || a.c.loja.id.localeCompare(b.c.loja.id))
    .map((x) => x.c);
}

// ----------------------------------------------------------------------- erros da loja

export interface ErroLoja {
  /** última vez */
  q: string;
  /** o que o sistema disse (já sem e-mail, telefone e documentos) */
  m: string;
  /** em que parte ou tela */
  o: string;
  /** versão do sistema */
  v: string;
  /** quantas vezes */
  n: number;
}
export const MAX_ERROS = 20;
const mesmo = (a: ErroLoja, b: ErroLoja) => a.m === b.m && a.o === b.o;
/** O mesmo erro soma, em vez de encher a lista. Ficam os 20 mais novos. */
export const juntarErro = (lista: ErroLoja[], e: ErroLoja): ErroLoja[] => {
  const antes = lista.find((x) => mesmo(x, e));
  return [{ ...e, n: (antes?.n ?? 0) + 1 }, ...lista.filter((x) => !mesmo(x, e))].sort((a, b) => b.q.localeCompare(a.q)).slice(0, MAX_ERROS);
};
export function errosDe(raw: unknown): ErroLoja[] {
  const l = raw && typeof raw === 'object' ? (raw as { l?: unknown }).l : null;
  if (!Array.isArray(l)) return [];
  return l
    .flatMap((x: Partial<ErroLoja> | null) => (x && typeof x.q === 'string' && typeof x.m === 'string' ? [{ q: x.q.slice(0, 30), m: x.m.slice(0, 200), o: String(x.o ?? '').slice(0, 80), v: String(x.v ?? '').slice(0, 30), n: Number(x.n) > 0 ? Math.round(Number(x.n)) : 1 }] : []))
    .sort((a, b) => b.q.localeCompare(a.q))
    .slice(0, MAX_ERROS);
}
const ONDE: Record<string, string> = {
  nuvem: 'Não conseguiu falar com a nuvem',
  recusa: 'A nuvem recusou salvar',
  'nuvem-outra-loja': 'Não salvou ao trocar de loja',
  copia: 'A cópia de segurança do dia falhou',
  catalogo: 'O cardápio do link não atualizou',
  'entrar-google': 'Não conseguiu entrar com o Google',
};
const TELA: Record<string, string> = { '': 'Início', pedidos: 'Pedidos', vendas: 'PDV', cozinha: 'Cozinha', produtos: 'Produtos', clientes: 'Clientes', contas: 'Contas', relatorios: 'Relatórios', pagina: 'Minha página', loja: 'Minha loja', planos: 'Planos', 'posta-ai': 'Posta Aí', lotes: 'Compras e notas', ficha: 'Ficha técnica', equipe: 'Equipe', excel: 'Excel e cópias' };
/** O erro em português: o que a loja sentiu. */
export function erroEmPortugues(e: ErroLoja): string {
  if (ONDE[e.o]) return ONDE[e.o];
  const t = e.o.replace(/^#?\//, '').split(/[/?]/)[0];
  return `Erro na tela ${TELA[t] ?? t}`;
}

// ----------------------------------------------------------------------- o que precisa de atenção

export type ParteCliente = 'resumo' | 'erros' | 'cadastro' | 'ficha' | 'atend' | 'pronta' | 'seg';
export interface Atencao {
  id: string;
  tom: 'bad' | 'warn' | 'info';
  texto: string;
  /** aba onde se resolve */
  parte: ParteCliente;
}
export interface DadosAtencao {
  cliente: Cliente;
  pagamento: Situacao;
  /** o que o plano dela diz agora */
  parada: boolean;
  /** vazio = ainda lendo, ou a loja não liberou o acesso */
  uso?: { saude: Saude; dias: number | null; produtos: number };
  erros: ErroLoja[];
  /** outras lojas do mesmo dono */
  irmas: string[];
  agora: number;
}
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
/** Erros dos últimos 7 dias. */
export const errosRecentes = (l: ErroLoja[], agora: number) => l.filter((e) => agora - Date.parse(e.q) < 7 * 864e5);

/** Pausada, sem cobrança ligada e que nunca pagou: não deve nada, então não aparece como atrasada. */
export const pausadaSemDever = (l: Pick<Acesso, 'plano'>, f: FichaCliente) => l.plano === 'pausado' && !f.automatico && !f.pagamentos.length;

/** Da mais urgente para a menos. `info` é só para saber: não entra em "Precisam de você". */
export function atencao({ cliente: c, pagamento: p, parada, uso, erros, irmas, agora }: DadosAtencao): Atencao[] {
  const r: Atencao[] = [];
  const idade = (agora - Date.parse(c.loja.criado)) / 864e5;
  if (c.loja.plano === 'pausado') r.push({ id: 'pausada', tom: 'info', texto: 'Loja pausada pela equipe', parte: 'ficha' });
  else {
    // loja de antes dos planos, sem cobrança ligada e que nunca pagou: não deve nada
    const combinou = !!c.ficha.automatico || c.ficha.pagamentos.length > 0;
    if (p.tipo === 'atrasado' && !combinou) r.push({ id: 'atraso', tom: 'info', texto: 'Sem cobrança ligada', parte: 'ficha' });
    else if (p.tipo === 'atrasado') r.push({ id: 'atraso', tom: p.dias >= 5 ? 'bad' : 'warn', texto: `Mensalidade atrasada há ${dias(p.dias)}`, parte: 'ficha' });
    if (p.tipo === 'decidir' && lojaLivre(c.loja)) r.push({ id: 'livre', tom: 'info', texto: 'Loja liberada, sem cobrança', parte: 'ficha' });
    else if (p.tipo === 'decidir') r.push({ id: 'decidir', tom: 'warn', texto: parada ? 'O teste acabou e o link está pausado' : 'O teste acabou e falta escolher o plano', parte: 'ficha' });
    if (p.tipo === 'teste' && p.faltam <= 3) r.push({ id: 'teste', tom: 'warn', texto: `O teste acaba em ${dias(p.faltam)}`, parte: 'ficha' });
    if (uso?.saude === 'parada') r.push({ id: 'uso', tom: 'bad', texto: `Sem usar o sistema há ${dias(uso.dias ?? 0)}`, parte: 'resumo' });
    if (uso?.saude === 'esfriando' && (uso.dias ?? 0) >= 7) r.push({ id: 'uso', tom: 'warn', texto: `Sem usar o sistema há ${dias(uso.dias ?? 0)}`, parte: 'resumo' });
    if (uso?.saude === 'nova' && idade > 1) r.push({ id: 'uso', tom: 'warn', texto: 'Ainda não começou a usar', parte: 'pronta' });
    else if (uso && !uso.produtos && idade > 1) r.push({ id: 'vazia', tom: 'warn', texto: 'Nenhum produto cadastrado', parte: 'pronta' });
  }
  const novos = errosRecentes(erros, agora);
  if (novos.length) r.push({ id: 'erros', tom: novos.some((e) => e.o === 'recusa' || e.o === 'catalogo') ? 'bad' : 'warn', texto: `${novos.length} ${novos.length === 1 ? 'erro' : 'erros'} nos últimos 7 dias`, parte: 'erros' });
  const abertos = c.ficha.atendimentos?.filter((a) => !a.feito).length ?? 0;
  if (abertos) r.push({ id: 'atend', tom: 'warn', texto: `${abertos} ${abertos === 1 ? 'atendimento em aberto' : 'atendimentos em aberto'}`, parte: 'atend' });
  if (!documentoDe(c)) r.push({ id: 'doc', tom: 'info', texto: 'Falta o CPF ou CNPJ', parte: 'cadastro' });
  if (irmas.length) r.push({ id: 'irmas', tom: 'info', texto: `Mesmo dono de ${irmas.slice(0, 3).join(', ')}`, parte: 'cadastro' });
  const peso = { bad: 0, warn: 1, info: 2 };
  return r.sort((a, b) => peso[a.tom] - peso[b.tom]);
}
export const precisa = (a: Atencao[]) => a.some((x) => x.tom !== 'info');
