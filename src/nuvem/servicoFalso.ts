/**
 * Nuvem de mentira, só para testes automáticos (build com VITE_NUVEM_FALSA=1).
 * Guarda os "documentos" no localStorage e avisa as outras abas, simulando dois aparelhos.
 * No build normal este arquivo nem entra no site.
 *
 * Imita as regras principais de firestore.rules (src/core/permissoes.ts): quem não é da loja não lê nem grava,
 * o caixa só grava o que o PDV precisa, e cada loja tem as suas chaves (catálogo, pedidos, histórico, cópias),
 * para os testes pegarem mistura de lojas.
 */
import type { Pedido, Product, Registro, StoreInfo, Venda } from '../types';
import { whatsLoja } from '../core/orcamentos';
import { pedidoDe } from '../core/clientes';
import { ehOminis, novoAcesso, papelDe, type Acesso, type Papel } from '../core/lojas';
import { pode, podeGravar } from '../core/permissoes';
import { LOJA_ID, COLECOES, COLECOES_GESTOR, DEL, INC, UNI, juntarCustos, juntarLista, type ItemColecao, type Op, type Raiz } from './modelo';
import type { Parte } from './servico';
import { codigosQueFaltam, errosDe, juntarErro, type CadastroLoja, type ErroLoja } from '../core/carteira';

const DB = 'falso.db';
const USU = 'falso.usuario';
type Docs = Record<string, Record<string, unknown>>;

const ler = (): Docs => JSON.parse(localStorage.getItem(DB) ?? '{}');
const ouvintes = new Set<() => void>();
window.addEventListener('storage', (e) => e.key === DB && ouvintes.forEach((f) => f()));
const avisar = () => setTimeout(() => ouvintes.forEach((f) => f()), 30);

let aoUsuario: ((u: { email: string; verificado: boolean; nome?: string } | null) => void) | null = null;
const CONTAS = 'falso.contas';
type Conta = { senha: string; nome: string; verificado: boolean };
const contas = (): Record<string, Conta> => JSON.parse(localStorage.getItem(CONTAS) ?? '{}');
const usuario = () => {
  const e = localStorage.getItem(USU);
  const c = e ? contas()[e] : undefined;
  return e ? { email: e, verificado: c ? c.verificado : true, nome: c?.nome || ((window as unknown as { nomeFalso?: string }).nomeFalso ?? '') } : null;
};
const erroAuth = (code: string) => Object.assign(new Error(code), { code });

export function aoMudarUsuario(cb: (u: { email: string; verificado: boolean; nome?: string } | null) => void) {
  aoUsuario = cb;
  setTimeout(() => cb(usuario()), 10);
  return () => {
    aoUsuario = null;
  };
}
export async function entrar() {
  localStorage.setItem(USU, (window as unknown as { emailFalso?: string }).emailFalso ?? 'j.victor.baros.live@gmail.com');
  aoUsuario?.(usuario());
}
export async function sair() {
  localStorage.removeItem(USU);
  aoUsuario?.(null);
}
export async function entrarComEmail(email: string, senha: string) {
  const e = email.trim().toLowerCase();
  const c = contas()[e];
  if (!c || c.senha !== senha) throw erroAuth('auth/invalid-credential');
  localStorage.setItem(USU, e);
  aoUsuario?.(usuario());
}
export async function criarConta(email: string, senha: string, nome: string) {
  const e = email.trim().toLowerCase();
  const t = contas();
  if (t[e]) throw erroAuth('auth/email-already-in-use');
  if (senha.length < 6) throw erroAuth('auth/weak-password');
  t[e] = { senha, nome: nome.trim(), verificado: false };
  localStorage.setItem(CONTAS, JSON.stringify(t));
  localStorage.setItem(USU, e);
  aoUsuario?.(usuario());
}
export const codigoDaSenha = async (codigo: string) => {
  if (codigo !== 'teste') throw erroAuth('auth/invalid-action-code');
  return Object.keys(contas())[0] ?? 'pessoa@teste.com';
};
export const gravarSenhaNova = async (codigo: string, senha: string) => {
  if (codigo !== 'teste') throw erroAuth('auth/invalid-action-code');
  if (senha.length < 8) throw erroAuth('auth/weak-password');
};
export const aplicarCodigo = async (codigo: string) => {
  if (codigo !== 'teste') throw erroAuth('auth/invalid-action-code');
};
export async function recuperarSenha(_email: string) {
  /* nos testes não há e-mail de verdade */
}
export async function reenviarConfirmacao() {
  /* nos testes não há e-mail de verdade */
}
/** Nos testes, "clicar no link do e-mail" é window.confirmarFalso() */
export async function conferirConfirmacao() {
  return usuario()?.verificado ?? false;
}
if (typeof window !== 'undefined')
  (window as unknown as { confirmarFalso: () => void }).confirmarFalso = () => {
    const e = localStorage.getItem(USU);
    const t = contas();
    if (e && t[e]) {
      t[e].verificado = true;
      localStorage.setItem(CONTAS, JSON.stringify(t));
    }
  };

const negado = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const acessoDe = (d: Docs, loja: string) => d[`acessos/${loja}`] as unknown as Acesso | undefined;
/** Papel de quem está entrando na loja aberta ('' = sem acesso), como as regras calculam. */
function papelAqui(d: Docs = ler()): Papel | '' {
  const quem = usuario()?.email ?? '';
  if (!quem || !LOJA_ID) return '';
  const a = acessoDe(d, LOJA_ID);
  if (a) return papelDe(a, quem);
  return ehOminis(quem) ? 'gerente' : '';
}
/** É da equipe Orbitei, de fora da equipe da loja? */
function suporteAqui(d: Docs = ler()): boolean {
  const quem = usuario()?.email ?? '';
  return ehOminis(quem) && !acessoDe(d, LOJA_ID)?.equipe.includes(quem);
}
/** Chave de uma parte da loja aberta no localStorage (cada loja separada). */
const chave = (parte: string) => `falso.${parte}.${LOJA_ID}`;
const lerJson = <T,>(k: string, vazio: T): T => JSON.parse(localStorage.getItem(k) ?? 'null') ?? vazio;

export function ouvir(inicio: string, cb: (p: Parte, servidor: boolean) => void, erro?: (e: Error) => void, gestor = true) {
  const emitir = () => {
    const d = ler();
    if (!papelAqui(d)) return erro?.(negado());
    const col = (c: string) => Object.entries(d).filter(([k]) => k.startsWith(`lojas/${LOJA_ID}/${c}/`)).map(([k, v]) => [k.split('/').at(-1)!, v] as const);
    cb({ parte: 'raiz', valor: (d[`lojas/${LOJA_ID}`] as unknown as Raiz) ?? null }, true);
    cb({ parte: 'loja', valor: (d[`lojas/${LOJA_ID}/meta/loja`] as unknown as StoreInfo) ?? null }, true);
    cb({ parte: 'produtos', valor: new Map(col('produtos').map(([id, v]) => [id, { ...(v as unknown as Product), id }])) }, true);
    cb({ parte: 'dias', valor: new Map(col('vendasDia').filter(([id, v]) => id >= inicio && v.v && Object.keys(v.v).length).map(([id, v]) => [id, v.v as Record<string, Venda>])) }, true);
    // como as regras: compras, orçamentos e custos só para dono e gerente
    const podeLerTudo = pode(papelAqui(d), 'custos');
    if (gestor && !podeLerTudo) return erro?.(negado());
    for (const c of COLECOES) cb({ parte: c, valor: !gestor && COLECOES_GESTOR.includes(c) ? new Map() : new Map(col(c).map(([id, v]) => [id, { ...v, id } as ItemColecao])) }, true);
    if (gestor) {
      cb({ parte: 'privCustos', valor: (d[`lojas/${LOJA_ID}/privado/custos`] as Record<string, unknown>) ?? null }, true);
      cb({ parte: 'privConfig', valor: (d[`lojas/${LOJA_ID}/privado/config`] as Record<string, unknown>) ?? null }, true);
      cb({ parte: 'privVendas', valor: new Map(col('custoVendas').filter(([id, v]) => id >= inicio && v.v).map(([id, v]) => [id, v.v as Record<string, (number | null)[]>])) }, true);
    }
  };
  ouvintes.add(emitir);
  setTimeout(emitir, 20);
  return () => {
    ouvintes.delete(emitir);
  };
}

export async function lerVendasAntigas(de: string, ate: string): Promise<Venda[]> {
  const d = ler();
  if (!papelAqui(d)) throw negado();
  const pre = `lojas/${LOJA_ID}/vendasDia/`;
  return Object.entries(d).filter(([k]) => k.startsWith(pre) && k.slice(pre.length) >= de && k.slice(pre.length) <= ate).flatMap(([k, v]) => juntarCustos(Object.values((v.v ?? {}) as Record<string, Venda>), (d[`lojas/${LOJA_ID}/custoVendas/${k.slice(pre.length)}`]?.v ?? undefined) as Record<string, (number | null)[]> | undefined));
}

function resolver(atual: unknown, v: unknown): unknown {
  if (v && typeof v === 'object' && INC in v) return (typeof atual === 'number' ? atual : 0) + (v as Record<string, number>)[INC];
  if (v && typeof v === 'object' && DEL in v) return undefined;
  if (v && typeof v === 'object' && UNI in v) return juntarLista(atual, (v as Record<string, unknown[]>)[UNI]);
  return v;
}

export async function gravar(ops: Op[]) {
  if (!navigator.onLine) presoSemInternet = true;
  // como o servidor de verdade: uma gravação de cada vez, mesmo com várias abas
  await navigator.locks.request('falso.db', async () => aplicarNoBanco(ops));
  avisar();
  // como o Firestore: sem internet, a gravação fica no aparelho e a promessa só termina quando a conexão volta
  if (navigator.onLine === false) await new Promise<void>((r) => window.addEventListener('online', () => r(), { once: true }));
}

function aplicarNoBanco(ops: Op[]) {
  const d = ler();
  // como as regras: o lote inteiro é recusado se uma gravação não puder (nada é gravado)
  const papel = papelAqui(d);
  for (const op of ops) if (op.caminho[1] !== LOJA_ID || !podeGravar(papel, op, d[op.caminho.join('/')], suporteAqui(d))) throw negado();
  for (const op of ops) {
    const k = op.caminho.join('/');
    if (op.apagar) delete d[k];
    else if (!op.campos) d[k] = JSON.parse(JSON.stringify(op.dados));
    else {
      const doc = (d[k] ??= {});
      for (const campo of op.campos) {
        let alvo: Record<string, unknown> = doc;
        let fonte: unknown = op.dados;
        for (const p of campo.slice(0, -1)) {
          alvo = (alvo[p] ??= {}) as Record<string, unknown>;
          fonte = (fonte as Record<string, unknown>)[p];
        }
        const ult = campo.at(-1)!;
        const val = resolver(alvo[ult], (fonte as Record<string, unknown>)[ult]);
        if (val === undefined) delete alvo[ult];
        else alvo[ult] = JSON.parse(JSON.stringify(val));
      }
    }
  }
  localStorage.setItem(DB, JSON.stringify(d));
}

/** Catálogo e página públicos: só dono e gerente publicam. */
export class VersaoVelha extends Error {
  constructor() {
    super('versao-velha');
  }
}

export async function salvarFotoGrande(dados: string): Promise<string> {
  const nome = `foto-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const d = ler();
  d[`lojas/${LOJA_ID}/publico/${nome}`] = { d: dados, atualizado: new Date().toISOString() };
  localStorage.setItem(DB, JSON.stringify(d));
  return nome;
}

export async function lerFotoGrande(nome: string): Promise<string> {
  return String((ler()[`lojas/${LOJA_ID}/publico/${nome}`] as { d?: string } | undefined)?.d ?? '');
}

export async function publicarCardapio(json: string) {
  if (!pode(papelAqui(), 'publicar')) throw negado();
  localStorage.setItem(chave('publico.cardapio'), json);
}
export async function publicarMarca(json: string) {
  if (!pode(papelAqui(), 'publicar')) throw negado();
  localStorage.setItem(chave('publico.marca'), json);
}
// pedidos: guardados em falso.pedidos.{loja} (id -> dados), como a coleção pública de cada loja
const lerPedidos = (): Record<string, unknown> => lerJson(chave('pedidos'), {});
export async function pedidosEntre(desde: string, ate: string): Promise<Pedido[]> {
  if (!papelAqui()) throw negado();
  return Object.entries(lerJson<Record<string, unknown>>(chave('pedidos'), {})).flatMap(([id, v]) => {
    const p = pedidoDe(id, v);
    return p && p.criado >= desde && p.criado < ate ? [p] : [];
  });
}
const notas = () => lerJson<Record<string, string>>(chave('notas'), {});
const gestorAqui = () => {
  const p = papelAqui();
  if (p !== 'dono' && p !== 'gerente') throw negado();
};
export async function guardarNota(id: string, foto: string): Promise<void> {
  gestorAqui();
  localStorage.setItem(chave('notas'), JSON.stringify({ ...notas(), [id]: foto }));
}
export async function verNota(id: string): Promise<string | null> {
  gestorAqui();
  return notas()[id] ?? null;
}
export async function apagarNota(id: string): Promise<void> {
  gestorAqui();
  const { [id]: _x, ...resto } = notas();
  void _x;
  localStorage.setItem(chave('notas'), JSON.stringify(resto));
}
export async function visitasEntre(de: string, ate: string): Promise<Record<string, Record<string, number>>> {
  if (!papelAqui()) throw negado();
  return Object.fromEntries(Object.entries(lerJson<Record<string, Record<string, number>>>(chave('visitasOrigem'), {})).filter(([d]) => d >= de && d <= ate));
}
export function ouvirPedidos(desde: string, cb: (lista: Pedido[]) => void, erro?: (e: Error) => void) {
  const k = chave('pedidos');
  const emitir = () => {
    if (!papelAqui()) return erro?.(negado());
    cb(Object.entries(lerJson<Record<string, unknown>>(k, {})).flatMap(([id, v]) => {
      const p = pedidoDe(id, v);
      return p && p.criado >= desde ? [p] : [];
    }));
  };
  const ao = (e: StorageEvent) => e.key === k && emitir();
  window.addEventListener('storage', ao);
  setTimeout(emitir, 20);
  return () => window.removeEventListener('storage', ao);
}
export async function apagarPedidos(ids: string[]) {
  if (papelAqui() === 'caixa') throw negado();
  const t = lerPedidos();
  for (const id of ids) delete t[id];
  localStorage.setItem(chave('pedidos'), JSON.stringify(t));
  window.dispatchEvent(new StorageEvent('storage', { key: chave('pedidos') }));
}
export async function marcarAndamento(id: string, a: object) {
  const t = JSON.parse(localStorage.getItem(chave('andamento')) ?? '{}');
  t[id] = { ...t[id], ...a };
  localStorage.setItem(chave('andamento'), JSON.stringify(t));
}
export async function mudarPedido(id: string, patch: Partial<Pedido>) {
  const t = lerPedidos();
  const op = { caminho: ['lojas', LOJA_ID, 'pedidos', id], dados: patch as Record<string, unknown>, campos: Object.keys(patch).map((c) => [c]) };
  if (!podeGravar(papelAqui(), op, t[id] as Record<string, unknown> | undefined, suporteAqui())) throw negado();
  t[id] = { ...(t[id] as object), ...patch };
  localStorage.setItem(chave('pedidos'), JSON.stringify(t));
  window.dispatchEvent(new StorageEvent('storage', { key: chave('pedidos') }));
}

export async function registrar(regs: Registro[]) {
  if (!papelAqui()) throw negado();
  const l: Registro[] = lerJson(chave('historico'), []);
  localStorage.setItem(chave('historico'), JSON.stringify([...l, ...regs]));
}
export async function lerHistorico(max = 300): Promise<Registro[]> {
  if (!papelAqui()) throw negado();
  const l: Registro[] = lerJson(chave('historico'), []);
  return l.sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, max);
}

export async function lerVisuais(): Promise<Registro[]> {
  return (await lerHistorico(9999)).filter((r) => r.acao === 'Visual mudou');
}

// cópias: só dono e gerente (são um backup completo, com custos)
type Copia = { id: string; quando: string; produtos: number; tamanho: number; gz: string };
const lerCopias = (): Copia[] => {
  if (!pode(papelAqui(), 'copias')) throw negado();
  return lerJson(chave('copias'), []);
};
export async function salvarCopia(c: Copia) {
  localStorage.setItem(chave('copias'), JSON.stringify([...lerCopias().filter((x) => x.id !== c.id), c]));
}
export async function listarCopias() {
  return lerCopias()
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .map(({ gz: _g, ...i }) => i);
}
export async function lerCopia(id: string) {
  return lerCopias().find((c) => c.id === id)?.gz ?? null;
}
export async function apagarCopias(ids: string[]) {
  localStorage.setItem(chave('copias'), JSON.stringify(lerCopias().filter((c) => !ids.includes(c.id))));
}

export async function minhasLojas(email: string, ominis: boolean): Promise<Acesso[]> {
  const d = ler();
  return Object.entries(d)
    .filter(([k, v]) => k.startsWith('acessos/') && (ominis || ((v.equipe as string[]) ?? []).includes(email)))
    .map(([k, v]) => ({ ...(v as unknown as Omit<Acesso, 'id'>), id: k.slice(8) }));
}
/** Como as regras: link livre e sem dados de uma loja que já existiu (F10). */
export async function criarLoja(link: string, nome: string, email: string): Promise<boolean> {
  const d = ler();
  const sobrou = Object.keys(d).some((k) => k === `lojas/${link}` || k.startsWith(`lojas/${link}/`)) || localStorage.getItem(`falso.publico.cardapio.${link}`) != null;
  if (d[`acessos/${link}`] || sobrou) return false;
  d[`acessos/${link}`] = novoAcesso(link, nome, email) as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
  return true;
}

export async function lerAcesso(loja: string): Promise<Acesso | null> {
  const a = ler()[`acessos/${loja}`];
  return a ? { ...(a as unknown as Omit<Acesso, 'id'>), id: loja } : null;
}
export async function salvarEquipe(loja: string, equipe: string[], papeis: Acesso['papeis']) {
  // como as regras: só o dono (ou a Ominis) muda, e o dono continua na equipe
  const d = ler();
  const a = acessoDe(d, loja);
  const quem = usuario()?.email ?? '';
  if (!a || (a.dono !== quem && !ehOminis(quem)) || !equipe.includes(a.dono) || equipe.length > 30) throw negado();
  d[`acessos/${loja}`] = { ...a, equipe, papeis } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

export async function mudarPlano(loja: string, plano: Acesso['plano']): Promise<void> {
  const d = ler();
  if (!ehOminis(usuario()?.email ?? '')) throw negado();
  if (!d[`acessos/${loja}`]) throw Object.assign(new Error('loja não existe'), { code: 'not-found' });
  d[`acessos/${loja}`] = { ...d[`acessos/${loja}`], plano };
  localStorage.setItem(DB, JSON.stringify(d));
}

export const PARTES_DA_LOJA = ['meta', 'produtos', 'vendasDia', 'historico', 'publico', 'visitas', 'pedidos', 'andamento', 'compradores', 'copias', 'privado', 'custoVendas', 'sinal', ...COLECOES] as const;
export type DocDaLoja = { caminho: string; dados: Record<string, unknown> };
export async function copiaDaLoja(loja: string): Promise<DocDaLoja[]> {
  if (!ehOminis(usuario()?.email ?? '')) throw negado();
  const d = ler();
  return Object.entries(d)
    .filter(([k]) => k === `acessos/${loja}` || k === `lojas/${loja}` || k.startsWith(`lojas/${loja}/`) || k === `ominisFichas/${loja}`)
    .map(([caminho, dados]) => ({ caminho, dados }));
}
export async function excluirLoja(loja: string, docs: DocDaLoja[], progresso?: (feitos: number, total: number) => void): Promise<void> {
  if (!ehOminis(usuario()?.email ?? '')) throw negado();
  const d = ler();
  for (const x of docs) delete d[x.caminho];
  delete d[`acessos/${loja}`];
  localStorage.setItem(DB, JSON.stringify(d));
  progresso?.(docs.length, docs.length);
  avisar();
}

/** Muda o nome da loja em acessos (só o dono ou a Ominis; até 60 letras). */
export async function renomearLoja(loja: string, nome: string): Promise<void> {
  const d = ler();
  const a = acessoDe(d, loja);
  const quem = usuario()?.email ?? '';
  const n = nome.trim();
  if (!a || (a.dono !== quem && !ehOminis(quem)) || !n || n.length > 60) throw negado();
  d[`acessos/${loja}`] = { ...a, nome: n } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

// painel da Ominis (só a Ominis, como as regras)
const soOminis = () => {
  if (!ehOminis(usuario()?.email ?? '')) throw negado();
};
export async function lerLembretes(): Promise<unknown> {
  soOminis();
  return JSON.parse(localStorage.getItem('falso.ominis.lembretes') ?? 'null');
}
export async function salvarLembretes(itens: object[]): Promise<void> {
  soOminis();
  localStorage.setItem('falso.ominis.lembretes', JSON.stringify({ itens, atualizado: new Date().toISOString() }));
}
export async function lerCatalogoComercial(): Promise<unknown> {
  soOminis();
  return JSON.parse(localStorage.getItem('falso.ominis.planos') ?? 'null');
}
export async function salvarCatalogoComercial(c: object): Promise<void> {
  soOminis();
  localStorage.setItem('falso.ominis.planos', JSON.stringify({ ...c, atualizado: new Date().toISOString() }));
}
export async function anotarAdmin(mes: string, r: object): Promise<void> {
  soOminis();
  const d = JSON.parse(localStorage.getItem(`falso.${mes}`) ?? '{"r":[]}');
  localStorage.setItem(`falso.${mes}`, JSON.stringify({ r: [...d.r, r] }));
}
export async function lerRegistroAdmin(meses: string[]): Promise<unknown[]> {
  soOminis();
  return meses.map((m) => JSON.parse(localStorage.getItem(`falso.${m}`) ?? 'null'));
}
export async function lerFichas(): Promise<Record<string, unknown>> {
  soOminis();
  return JSON.parse(localStorage.getItem('falso.ominis.fichas') ?? '{}');
}
export async function salvarFicha(loja: string, f: object): Promise<void> {
  soOminis();
  const t = JSON.parse(localStorage.getItem('falso.ominis.fichas') ?? '{}');
  t[loja] = JSON.parse(JSON.stringify({ ...f, atualizado: new Date().toISOString() }));
  localStorage.setItem('falso.ominis.fichas', JSON.stringify(t));
}
export async function visitasDoMes(loja: string, mes: string): Promise<number> {
  return Number(localStorage.getItem(`falso.visitas.${loja}.${mes}`) ?? 0);
}

// raio-x (Ominis): lê o banco de teste pelos caminhos
const colDe = (loja: string, c: string) => Object.entries(ler()).filter(([k]) => k.startsWith(`lojas/${loja}/${c}/`)).map(([k, v]) => [k.split('/').at(-1)!, v] as const);
const suporteDe = (loja: string) => {
  soOminis();
  if (acessoDe(ler(), loja)?.suporte === false) throw negado();
};
export async function vendasDesde(loja: string, dia: string): Promise<Record<string, Record<string, Venda>>> {
  // como nas regras: a equipe da própria loja lê as vendas dela; a Ominis, só com o suporte ligado
  if (!((acessoDe(ler(), loja)?.equipe as string[] | undefined) ?? []).includes(localStorage.getItem('falso.usuario') ?? '')) suporteDe(loja);
  const extra = JSON.parse(localStorage.getItem(`falso.vendas.${loja}`) ?? '{}') as Record<string, Record<string, Venda>>;
  return { ...Object.fromEntries(colDe(loja, 'vendasDia').filter(([id]) => id >= dia).map(([id, v]) => [id, (v.v ?? {}) as Record<string, Venda>])), ...Object.fromEntries(Object.entries(extra).filter(([d]) => d >= dia)) };
}
export async function pedidosDesde(loja: string, desde: string): Promise<{ criado: string; total: number; situacao: string }[]> {
  suporteDe(loja);
  const t = JSON.parse(localStorage.getItem(`falso.pedidos.${loja}`) ?? '{}') as Record<string, { criado: string; total: number; situacao: string }>;
  return Object.values(t).filter((p) => p.criado >= desde).map((p) => ({ criado: p.criado, total: p.total, situacao: p.situacao }));
}
export async function visitasDesde(loja: string, dia: string): Promise<Record<string, number>> {
  const t = JSON.parse(localStorage.getItem(`falso.visitasDia.${loja}`) ?? '{}') as Record<string, number>;
  return Object.fromEntries(Object.entries(t).filter(([d]) => d >= dia));
}
export async function sinalDeUso(quando: string): Promise<void> {
  localStorage.setItem(chave('sinal'), quando);
}
export async function usoDaLoja(loja: string): Promise<{ ultimo: string; produtos: number }> {
  const h = (JSON.parse(localStorage.getItem(`falso.historico.${loja}`) ?? '[]') as Registro[]).sort((a, b) => b.quando.localeCompare(a.quando));
  const usou = localStorage.getItem(`falso.sinal.${loja}`) ?? '';
  if (usou > (h[0]?.quando ?? '')) return { ultimo: usou, produtos: colDe(loja, 'produtos').length };
  return { ultimo: h[0]?.quando ?? localStorage.getItem(`falso.uso.${loja}`) ?? '', produtos: colDe(loja, 'produtos').length || Number(localStorage.getItem(`falso.produtos.${loja}`) ?? 0) };
}

export async function contatoDaLoja(loja: string): Promise<string> {
  const l = ler()[`lojas/${loja}/meta/loja`] as unknown as StoreInfo | undefined;
  return (l ? whatsLoja(l) : '') || localStorage.getItem(`falso.zap.${loja}`) || '';
}
export async function lerPlanosNaTela(): Promise<unknown> {
  if (!usuario()) throw negado();
  return JSON.parse(localStorage.getItem('falso.planos') ?? 'null');
}
export async function salvarPlanosNaTela(p: object): Promise<void> {
  soOminis();
  localStorage.setItem('falso.planos', JSON.stringify(p));
}
export async function lerCanais(): Promise<unknown> {
  return JSON.parse(localStorage.getItem('falso.canais') ?? 'null');
}
export async function salvarCanais(c: object): Promise<void> {
  soOminis();
  localStorage.setItem('falso.canais', JSON.stringify(c));
}
export async function mudarPacote(loja: string, pacote: 'entrada' | 'plus' | 'completo'): Promise<void> {
  soOminis();
  const d = ler();
  d[`acessos/${loja}`] = { ...d[`acessos/${loja}`], pacote };
  localStorage.setItem(DB, JSON.stringify(d));
}
export async function mudarMensalidade(loja: string, m: Acesso['mensalidade'] | null): Promise<void> {
  soOminis();
  const d = ler();
  const { mensalidade: _m, ...a } = d[`acessos/${loja}`] as Record<string, unknown>;
  d[`acessos/${loja}`] = m ? { ...a, mensalidade: m } : a;
  localStorage.setItem(DB, JSON.stringify(d));
}
export async function confiar(loja: string, vence: string): Promise<void> {
  // como as regras: só o dono, e uma vez por vencimento
  const d = ler();
  const a = d[`acessos/${loja}`] as unknown as Acesso;
  if (a.dono !== usuario()?.email || a.mensalidade?.vence !== vence || a.confianca?.vence === vence) throw negado();
  d[`acessos/${loja}`] = { ...a, confianca: { vence, em: new Date().toISOString() } } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}
export async function prazoDoLink(loja: string, ate: number | null): Promise<void> {
  soOminis();
  const k = `falso.publico.cardapio.${loja}`;
  const c = JSON.parse(localStorage.getItem(k) ?? 'null');
  if (!c?.loja || !c.categorias?.length) return;
  const { ate: _a, ...resto } = c.loja;
  localStorage.setItem(k, JSON.stringify({ ...c, loja: ate ? { ...resto, ate } : resto }));
}
const ERROS = 'falso.erros';
const erros = (): Record<string, ErroLoja[]> => JSON.parse(localStorage.getItem(ERROS) ?? '{}');
export async function anotarErro(loja: string, e: ErroLoja): Promise<void> {
  const t = erros();
  localStorage.setItem(ERROS, JSON.stringify({ ...t, [loja]: juntarErro(t[loja] ?? [], e) }));
}
export async function lerErros(): Promise<Record<string, ErroLoja[]>> {
  soOminis();
  return Object.fromEntries(Object.entries(erros()).map(([k, l]) => [k, errosDe({ l })]));
}
export async function salvarErros(loja: string, l: ErroLoja[]): Promise<void> {
  soOminis();
  localStorage.setItem(ERROS, JSON.stringify({ ...erros(), [loja]: l }));
}
export async function darCodigos(lojas: Pick<Acesso, 'id' | 'criado' | 'codigo'>[]): Promise<Record<string, number>> {
  soOminis();
  const novos = Object.fromEntries(codigosQueFaltam(lojas, JSON.parse(localStorage.getItem('falso.codigos') ?? '[]')).map((x) => [x.id, x.codigo]));
  const d = ler();
  for (const [id, codigo] of Object.entries(novos)) d[`acessos/${id}`] = { ...d[`acessos/${id}`], codigo };
  localStorage.setItem(DB, JSON.stringify(d));
  localStorage.setItem('falso.codigos', JSON.stringify([...JSON.parse(localStorage.getItem('falso.codigos') ?? '[]'), ...Object.values(novos)]));
  return novos;
}
export async function cadastroDaLoja(loja: string): Promise<CadastroLoja> {
  const l = ler()[`lojas/${loja}/meta/loja`] as unknown as StoreInfo | undefined;
  return { documento: l?.cnpj ?? '', telefone: await contatoDaLoja(loja), razao: l?.razaoSocial ?? '' };
}
export async function lerAviso(): Promise<unknown> {
  if (!usuario()) throw negado();
  return JSON.parse(localStorage.getItem('falso.aviso') ?? 'null');
}
export async function salvarAviso(a: object | null): Promise<void> {
  soOminis();
  if (a) localStorage.setItem('falso.aviso', JSON.stringify(a));
  else localStorage.removeItem('falso.aviso');
}
export async function mudarSuporte(loja: string, ligado: boolean): Promise<void> {
  const d = ler();
  const a = acessoDe(d, loja);
  if (!a || a.dono !== (usuario()?.email ?? '')) throw negado();
  d[`acessos/${loja}`] = { ...a, suporte: ligado } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

export async function segmentoDaLoja(loja: string): Promise<string> {
  const r = ler()[`lojas/${loja}`] as { config?: { segmento?: string } } | undefined;
  return r?.config?.segmento ?? '';
}
export async function mudarSegmento(loja: string, segmento: string): Promise<void> {
  soOminis();
  const d = ler();
  const r = (d[`lojas/${loja}`] ?? {}) as { config?: Record<string, unknown> };
  const config = { ...(r.config ?? {}) };
  if (segmento) config.segmento = segmento;
  else delete config.segmento;
  d[`lojas/${loja}`] = { ...r, config } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
  avisar();
}
export async function ajustarFuncoes(loja: string, funcoes: Record<string, boolean>): Promise<void> {
  soOminis();
  const d = ler();
  const a = acessoDe(d, loja);
  if (!a) throw negado();
  d[`acessos/${loja}`] = { ...a, funcoes } as unknown as Record<string, unknown>;
  localStorage.setItem(DB, JSON.stringify(d));
}

export async function salvarMarcaOrbitei(m: object): Promise<void> {
  soOminis();
  localStorage.setItem('falso.marca', JSON.stringify(m));
}

/** Como o Firestore: gravações feitas sem internet ficam "pendentes" até a conexão voltar. */
let presoSemInternet = false;
if (typeof window !== 'undefined')
  window.addEventListener('online', () => {
    presoSemInternet = false;
  });
export const esperarEnvios = (): Promise<void> => (presoSemInternet ? new Promise(() => undefined) : Promise.resolve());

/** "Sair mesmo assim": esquece a fila que não chegou (no Firestore, apaga a cópia guardada no aparelho). */
export async function descartarFila(): Promise<void> {
  presoSemInternet = false;
}

/** Catálogo publicado de uma loja (leitura pública, sem entrar). '' = sem publicação. */
export async function lerMarcaPublica(loja: string): Promise<string> {
  return localStorage.getItem(`falso.publico.marca.${loja}`) ?? '';
}
export async function lerCardapioPublico(loja: string): Promise<string> {
  return localStorage.getItem(`falso.publico.cardapio.${loja}`) ?? '';
}

/** Igual ao serviço real (o teste não divide as vendas: tudo fica ao vivo). */
export const DIAS_AO_VIVO = 45;
export function corteVendasAoVivo(inicioVendas: string): string {
  return inicioVendas;
}
