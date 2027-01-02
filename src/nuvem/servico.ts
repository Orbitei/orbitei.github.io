import { emPartes } from '../core/copias';
import { ACAO_VISUAL } from '../core/historicoLoja';
import { VERSAO } from '../versao';
/**
 * Ligação com o Firebase (login Google + banco Firestore).
 * Este arquivo só é baixado quando alguém entra na nuvem: quem não usa não paga o peso dele.
 * A configuração abaixo é pública por natureza (vai para o navegador); quem protege os dados são as regras do Firestore.
 */
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  verifyPasswordResetCode,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  FieldPath,
  collection,
  deleteField,
  documentId,
  getCountFromServer,
  doc,
  increment,
  arrayUnion,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  getDoc,
  deleteDoc,
  getDocs,
  getDocsFromCache,
  orderBy,
  limit,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  waitForPendingWrites,
  terminate,
  clearIndexedDbPersistence,
  runTransaction,
} from 'firebase/firestore';
import type { Pedido, Product, Registro, StoreInfo, Venda } from '../types';
import type { Andamento } from '../core/andamento';
import { whatsLoja } from '../core/orcamentos';
import { pedidoDe } from '../core/clientes';
import { novoAcesso, type Acesso } from '../core/lojas';
import { codigosQueFaltam, errosDe, juntarErro, type CadastroLoja, type ErroLoja } from '../core/carteira';
import { ultimaVendaDe } from '../core/raioX';
import { horaCerta } from './horaCerta';
import { COLECOES, COLECOES_GESTOR, DEL, INC, UNI, juntarCustos, LOJA_ID, emLotes, type Colecao, type ItemColecao, type Op, type Raiz } from './modelo';

// Projeto Firebase do Orbitei: vem das variáveis VITE_FB_* (arquivo .env ou segredos do GitHub).
// Nunca usar o projeto da Temperei aqui: são dados de lojas diferentes.
const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FB_API_KEY,
  authDomain: env.VITE_FB_AUTH_DOMAIN,
  projectId: env.VITE_FB_PROJECT_ID,
  storageBucket: env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FB_SENDER_ID,
  appId: env.VITE_FB_APP_ID,
});

const auth = getAuth(app);
auth.languageCode = 'pt-BR';
const db = initializeFirestore(app, {
  // guarda uma cópia no aparelho: funciona sem internet e envia quando a conexão volta
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

export function aoMudarUsuario(cb: (u: { email: string; verificado: boolean; nome?: string } | null) => void): () => void {
  return onAuthStateChanged(auth, (u: User | null) => cb(u ? { email: (u.email ?? '').toLowerCase(), verificado: u.emailVerified, nome: u.displayName ?? '' } : null));
}

export async function entrar(): Promise<void> {
  const prov = new GoogleAuthProvider();
  prov.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, prov);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, prov);
    else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
  }
}

export const sair = () => signOut(auth);

/** Entrar com e-mail e senha. */
export async function entrarComEmail(email: string, senha: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), senha);
}

/** Cria a conta e manda o e-mail de confirmação (o banco só abre para e-mail confirmado). */
export async function criarConta(email: string, senha: string, nome: string): Promise<void> {
  const c = await createUserWithEmailAndPassword(auth, email.trim(), senha);
  if (nome.trim()) await updateProfile(c.user, { displayName: nome.trim() });
  await sendEmailVerification(c.user);
}

/** Endereço do sistema (para onde o link do e-mail leva de volta). */
const voltarPara = () => ({ url: `${location.origin}${location.pathname}` });

/** Manda o e-mail para criar uma senha nova (o link abre a tela "Criar senha nova" do próprio Orbitei). */
export async function recuperarSenha(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim(), voltarPara());
}

/** Link do e-mail: confere o código e devolve o e-mail da conta. */
export const codigoDaSenha = (codigo: string) => verifyPasswordResetCode(auth, codigo);
/** Link do e-mail: grava a senha nova. */
export const gravarSenhaNova = (codigo: string, senha: string) => confirmPasswordReset(auth, codigo, senha);
/** Link do e-mail de confirmação (ou de desfazer troca de e-mail). */
export const aplicarCodigo = (codigo: string) => applyActionCode(auth, codigo);

/** Manda de novo o e-mail de confirmação. */
export async function reenviarConfirmacao(): Promise<void> {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}

/** Depois de clicar no link do e-mail: confere de novo e renova o acesso. Devolve se já está confirmado. */
export async function conferirConfirmacao(): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) return false;
  await u.reload();
  if (!u.emailVerified) return false;
  await u.getIdToken(true);
  return true;
}

export type Parte =
  | { parte: 'raiz'; valor: Raiz | null }
  | { parte: 'loja'; valor: StoreInfo | null }
  | { parte: 'produtos'; valor: Map<string, Product> }
  | { parte: 'dias'; valor: Map<string, Record<string, Venda>> }
  | { parte: Colecao; valor: Map<string, ItemColecao> }
  | { parte: 'privCustos' | 'privConfig'; valor: Record<string, unknown> | null }
  | { parte: 'privVendas'; valor: Map<string, Record<string, (number | null)[]>> };

/** O servidor já tem isto: não veio só da cópia do aparelho nem há gravação daqui esperando. */
const confirmado = (m: { fromCache: boolean; hasPendingWrites: boolean }) => !m.fromCache && !m.hasPendingWrites;

/** Ouve as partes da loja em tempo real. `servidor` diz se a resposta veio da internet (e não só da cópia do aparelho). */
export function ouvir(inicioVendas: string, cb: (p: Parte, servidor: boolean) => void, erro: (e: Error) => void, gestor = true): () => void {
  const raiz = doc(db, 'lojas', LOJA_ID);
  const opt = { includeMetadataChanges: true };
  const mapa = <T>(docs: { id: string; data(): DocumentData }[], f: (d: DocumentData, id: string) => T) => new Map(docs.map((d) => [d.id, f(d.data(), d.id)]));
  const diasDe = (docs: { id: string; data(): DocumentData }[]) => new Map(docs.filter((d) => d.data().v && Object.keys(d.data().v).length).map((d) => [d.id, d.data().v as Record<string, Venda>]));
  const corte = corteVendasAoVivo(inicioVendas);
  let recentes: Map<string, Record<string, Venda>> | null = null;
  let arquivo: Map<string, Record<string, Venda>> | null = corte <= inicioVendas ? new Map() : null;
  let doServidor = false;
  let vivo = true;
  // a tela só recebe as vendas quando as duas partes chegaram (senão pareceria que vendas antigas sumiram)
  const emitirDias = () => {
    if (!vivo || !recentes || !arquivo) return;
    const todos = new Map(arquivo);
    for (const [k] of todos) if (k >= corte) todos.delete(k);
    for (const [k, v] of recentes) todos.set(k, v);
    cb({ parte: 'dias', valor: todos }, doServidor);
  };
  if (!arquivo)
    lerArquivoVendas(raiz, inicioVendas, corte, diasDe).then(
      (a) => {
        arquivo = a;
        emitirDias();
      },
      (e) => vivo && erro(e instanceof Error ? e : new Error(String(e))),
    );
  const subs = [
    onSnapshot(raiz, opt, (s) => cb({ parte: 'raiz', valor: s.exists() ? (s.data() as Raiz) : null }, !s.metadata.fromCache), erro),
    onSnapshot(doc(raiz, 'meta', 'loja'), opt, (s) => cb({ parte: 'loja', valor: s.exists() ? (s.data() as StoreInfo) : null }, !s.metadata.fromCache), erro),
    onSnapshot(collection(raiz, 'produtos'), opt, (s) => cb({ parte: 'produtos', valor: mapa(s.docs, (d, id) => ({ ...(d as Product), id })) }, !s.metadata.fromCache), erro),
    // vendas: os últimos dias ao vivo; os mais antigos (que quase não mudam) vêm da cópia do aparelho
    onSnapshot(
      query(collection(raiz, 'vendasDia'), where('dia', '>=', corte)),
      opt,
      (s) => {
        recentes = diasDe(s.docs);
        doServidor = !s.metadata.fromCache;
        emitirDias();
      },
      erro,
    ),
    // compras e orçamentos (têm custo) só para dono e gerente; o caixa recebe vazio
    ...COLECOES.map((c) =>
      !gestor && COLECOES_GESTOR.includes(c)
        ? (setTimeout(() => vivo && cb({ parte: c, valor: new Map() }, true), 0), () => undefined)
        : onSnapshot(collection(raiz, c), opt, (s) => cb({ parte: c, valor: mapa(s.docs, (d, id) => ({ ...d, id })) }, !s.metadata.fromCache), erro),
    ),
    // custos e margens: só dono e gerente
    ...(gestor
      ? [
          onSnapshot(doc(raiz, 'privado', 'custos'), opt, (s) => cb({ parte: 'privCustos', valor: s.exists() ? s.data() : null }, confirmado(s.metadata)), erro),
          onSnapshot(doc(raiz, 'privado', 'config'), opt, (s) => cb({ parte: 'privConfig', valor: s.exists() ? s.data() : null }, confirmado(s.metadata)), erro),
          onSnapshot(
            query(collection(raiz, 'custoVendas'), where('dia', '>=', inicioVendas)),
            opt,
            (s) => cb({ parte: 'privVendas', valor: new Map(s.docs.filter((d) => d.data().v).map((d) => [d.id, d.data().v as Record<string, (number | null)[]>])) }, confirmado(s.metadata)),
            erro,
          ),
        ]
      : []),
  ];
  return () => {
    vivo = false;
    subs.forEach((u) => u());
  };
}

/** Vendas de antes da janela que o painel acompanha (só quando um relatório pede): com o custo guardado à parte. */
export async function lerVendasAntigas(de: string, ate: string): Promise<Venda[]> {
  const raiz = doc(db, 'lojas', LOJA_ID);
  const faixa = (c: string) => getDocs(query(collection(raiz, c), where('dia', '>=', de), where('dia', '<=', ate)));
  const [vs, cs] = await Promise.all([faixa('vendasDia'), faixa('custoVendas')]);
  const custos = new Map(cs.docs.map((d) => [d.id, (d.data().v ?? {}) as Record<string, (number | null)[]>]));
  return vs.docs.flatMap((d) => juntarCustos(Object.values((d.data().v ?? {}) as Record<string, Venda>), custos.get(d.id)));
}

/** Dias de venda que ficam ao vivo no painel (o resto vem da cópia guardada no aparelho). */
export const DIAS_AO_VIVO = 45;
export function corteVendasAoVivo(inicioVendas: string, hoje = new Date()): string {
  const d = new Date(hoje);
  d.setDate(d.getDate() - DIAS_AO_VIVO);
  const c = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return c > inicioVendas ? c : inicioVendas;
}

/**
 * Vendas antigas: primeiro da cópia do aparelho (sem custo). Busca na nuvem só na primeira vez neste aparelho
 * ou uma vez por semana, para trazer alguma mudança feita em outro aparelho (ex.: venda antiga cancelada).
 */
async function lerArquivoVendas(
  raiz: ReturnType<typeof doc>,
  desde: string,
  ate: string,
  diasDe: (docs: { id: string; data(): DocumentData }[]) => Map<string, Record<string, Venda>>,
): Promise<Map<string, Record<string, Venda>>> {
  const q = query(collection(raiz, 'vendasDia'), where('dia', '>=', desde), where('dia', '<', ate));
  const chave = `orbitei-arquivo-vendas:${LOJA_ID}`;
  let ultima = 0;
  try {
    ultima = Number(localStorage.getItem(chave) || 0);
  } catch {
    /* sem armazenamento: busca na nuvem */
  }
  const semana = 7 * 864e5;
  if (ultima && Date.now() - ultima < semana) {
    try {
      const c = await getDocsFromCache(q);
      if (!c.empty) return diasDe(c.docs);
    } catch {
      /* cópia indisponível: busca na nuvem */
    }
  }
  try {
    const s = await getDocs(q);
    try {
      localStorage.setItem(chave, String(Date.now()));
    } catch {
      /* ignora */
    }
    return diasDe(s.docs);
  } catch (e) {
    // sem internet: usa o que tiver no aparelho
    const c = await getDocsFromCache(q).catch(() => null);
    if (c) return diasDe(c.docs);
    throw e;
  }
}

/** Troca os marcadores do modelo pelos do Firestore (incremento e apagar campo). */
function converter(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(converter);
  if (v && typeof v === 'object') {
    if (INC in v) return increment((v as Record<string, number>)[INC]);
    if (DEL in v) return deleteField();
    if (UNI in v) return arrayUnion(...((v as Record<string, unknown[]>)[UNI].map(converter)));
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = converter(x);
    return o;
  }
  return v;
}

/** Grava as alterações. Sem internet, ficam guardadas no aparelho e seguem quando a conexão voltar. */
export async function gravar(ops: Op[]): Promise<void> {
  const envios: Promise<void>[] = [];
  for (const grupo of emLotes(ops)) {
    const b = writeBatch(db);
    for (const op of grupo) {
      const ref = doc(db, op.caminho.join('/'));
      if (op.apagar) b.delete(ref);
      else if (op.campos) b.set(ref, converter(op.dados) as DocumentData, { mergeFields: op.campos.map((c) => new FieldPath(...c)) });
      else b.set(ref, converter(op.dados) as DocumentData);
    }
    // todos os grupos entram na fila do aparelho já; a promessa só termina quando a internet confirmar
    envios.push(b.commit());
  }
  await Promise.all(envios);
}

/** Pedidos feitos no catálogo desde a data (ISO), ao vivo. */
export function ouvirPedidos(desde: string, cb: (lista: Pedido[]) => void, erro: (e: Error) => void): () => void {
  return onSnapshot(
    query(collection(db, 'lojas', LOJA_ID, 'pedidos'), where('criado', '>=', desde)),
    (s) => cb(s.docs.flatMap((d) => {
      const p = pedidoDe(d.id, d.data());
      return p ? [p] : [];
    })),
    erro,
  );
}

/** Pedidos do catálogo entre duas datas (ISO), uma leitura só. Para períodos além do que `ouvirPedidos` acompanha. */
export async function pedidosEntre(desde: string, ate: string): Promise<Pedido[]> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'pedidos'), where('criado', '>=', desde), where('criado', '<', ate)));
  return s.docs.flatMap((d) => {
    const p = pedidoDe(d.id, d.data());
    return p ? [p] : [];
  });
}
/** Visitas do catálogo da loja aberta, por dia (AAAA-MM-DD) e origem. */
export async function visitasEntre(de: string, ate: string): Promise<Record<string, Record<string, number>>> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'visitas'), where(documentId(), '>=', de), where(documentId(), '<=', ate)));
  return Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Record<string, number>]));
}

/** Foto da nota de uma compra: documento próprio em `privado` (só dono e gerente), lido só quando alguém abre. */
export const guardarNota = async (id: string, foto: string): Promise<void> => setDoc(doc(db, 'lojas', LOJA_ID, 'privado', `nota-${id}`), { foto });
export const verNota = async (id: string): Promise<string | null> => ((await getDoc(doc(db, 'lojas', LOJA_ID, 'privado', `nota-${id}`))).data()?.foto as string | undefined) ?? null;
export const apagarNota = async (id: string): Promise<void> => deleteDoc(doc(db, 'lojas', LOJA_ID, 'privado', `nota-${id}`));

/** Apaga pedidos de vez (só dono e gerente; as regras recusam o caixa). */
export const apagarPedidos = async (ids: string[]): Promise<void> => {
  await Promise.all(ids.map((id) => deleteDoc(doc(db, 'lojas', LOJA_ID, 'pedidos', id))));
  void Promise.all(ids.map((id) => deleteDoc(doc(db, 'lojas', LOJA_ID, 'andamento', id)))).catch(() => undefined);
};
/** O que o cliente vê do pedido dele: v = a loja viu, s = etapa, em = quando. Nada pessoal. */
export const marcarAndamento = (id: string, a: Andamento): Promise<void> => setDoc(doc(db, 'lojas', LOJA_ID, 'andamento', id), a, { merge: true });
export const mudarPedido = (id: string, patch: Partial<Pick<Pedido, 'situacao' | 'vendaPausada'>>) => updateDoc(doc(db, 'lojas', LOJA_ID, 'pedidos', id), patch);

/** Grava o histórico de alterações (quem mudou o quê). */
export async function registrar(regs: Registro[]): Promise<void> {
  const b = writeBatch(db);
  for (const r of regs.slice(0, 450)) b.set(doc(db, 'lojas', LOJA_ID, 'historico', r.id), r);
  await b.commit();
}

/** Últimas alterações, da mais nova para a mais antiga. */
export async function lerHistorico(max = 300): Promise<Registro[]> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'historico'), orderBy('quando', 'desc'), limit(max)));
  return s.docs.map((d) => d.data() as Registro);
}

/** Mudanças de visual, da mais nova para a mais antiga (cada uma guarda como era antes). */
export async function lerVisuais(): Promise<Registro[]> {
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'historico'), where('acao', '==', ACAO_VISUAL)));
  return s.docs.map((d) => d.data() as Registro).sort((a, b) => b.quando.localeCompare(a.quando));
}

export interface CopiaInfo {
  id: string;
  quando: string;
  produtos: number;
  tamanho: number;
  /** quantos pedaços a cópia ocupa (sem isto: um) */
  partes?: number;
}

/** Cópia automática do backup (compactada), guardada na própria nuvem. */
export async function salvarCopia(c: CopiaInfo & { gz: string }): Promise<void> {
  const antes = await listarCopias();
  const partes = emPartes(c.gz);
  // as partes primeiro: a cópia só aparece na lista quando está inteira
  for (let i = 1; i < partes.length; i++) await setDoc(copiaDoc(`${c.id}-p${i + 1}`), { gz: partes[i] });
  await setDoc(copiaDoc(c.id), { ...c, gz: partes[0], ...(partes.length > 1 ? { partes: partes.length } : {}) });
  const { gz: _g, ...info } = c;
  void _g;
  await setDoc(copiaDoc('indice'), { lista: [{ ...info, ...(partes.length > 1 ? { partes: partes.length } : {}) }, ...antes.filter((x) => x.id !== c.id)] });
}
const copiaDoc = (id: string) => doc(db, 'lojas', LOJA_ID, 'copias', id);
/** Lista as cópias pelo índice (sem baixar as cópias inteiras). Loja que ainda não tem índice: lê uma a uma. */
export async function listarCopias(): Promise<CopiaInfo[]> {
  const ind = await getDoc(copiaDoc('indice'));
  if (ind.exists()) return (ind.data() as { lista: CopiaInfo[] }).lista;
  const s = await getDocs(query(collection(db, 'lojas', LOJA_ID, 'copias'), orderBy('quando', 'desc')));
  return s.docs.map((d) => {
    const { gz: _g, ...info } = d.data() as CopiaInfo & { gz: string };
    return info;
  });
}
export async function lerCopia(id: string): Promise<string | null> {
  const s = await getDoc(doc(db, 'lojas', LOJA_ID, 'copias', id));
  if (!s.exists()) return null;
  const { gz, partes = 1 } = s.data() as { gz: string; partes?: number };
  let tudo = gz ?? '';
  for (let i = 2; i <= partes; i++) {
    const p = await getDoc(copiaDoc(`${id}-p${i}`));
    if (!p.exists()) return null; // cópia incompleta não é restaurada
    tudo += (p.data() as { gz: string }).gz;
  }
  return tudo || null;
}
export async function apagarCopias(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const lista = await listarCopias();
  await setDoc(copiaDoc('indice'), { lista: lista.filter((c) => !ids.includes(c.id)) });
  for (const c of lista.filter((x) => ids.includes(x.id))) {
    await deleteDoc(copiaDoc(c.id));
    for (let i = 2; i <= (c.partes ?? 1); i++) await deleteDoc(copiaDoc(`${c.id}-p${i}`));
  }
}

/** Publica o catálogo que o cliente vê (só nome, categoria e preço; nunca custos). */
/** Guarda a foto grande de um produto à parte (o catálogo lê quando a foto aparece). Devolve o nome. */
export async function salvarFotoGrande(dados: string): Promise<string> {
  const nome = `foto-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'lojas', LOJA_ID, 'publico', nome), { d: dados, atualizado: new Date().toISOString() });
  return nome;
}

/** Foto grande de um produto (para o cardápio em PDF). '' = não achou. */
export async function lerFotoGrande(nome: string): Promise<string> {
  const s = await getDoc(doc(db, 'lojas', LOJA_ID, 'publico', nome));
  return s.exists() ? String((s.data() as { d?: string }).d ?? '') : '';
}

/** Erro de quando este aparelho está com uma versão velha e outro já publicou com uma mais nova. */
export class VersaoVelha extends Error {
  constructor() {
    super('versao-velha');
  }
}
/**
 * Publica sem deixar versão velha (aba aberta há dias) apagar o que uma versão nova publicou:
 * se o documento foi gravado por uma versão mais nova, não grava e avisa para atualizar.
 */
async function publicarPublico(nome: 'cardapio' | 'marca', json: string): Promise<void> {
  const ref = doc(db, 'lojas', LOJA_ID, 'publico', nome);
  if (VERSAO !== 'dev') {
    const atual = await getDoc(ref).catch(() => null);
    const ver = atual?.exists() ? (atual.data().ver as unknown) : undefined;
    if (typeof ver === 'string' && ver > VERSAO) throw new VersaoVelha();
  }
  await setDoc(ref, { json, atualizado: new Date().toISOString(), ver: VERSAO });
}

export function publicarCardapio(json: string): Promise<void> {
  return publicarPublico('cardapio', json);
}

/** Marca pequena da loja (nome, logo e cores) para a escolha de loja e a Administração: evita baixar o catálogo inteiro. */
export function publicarMarca(json: string): Promise<void> {
  return publicarPublico('marca', json);
}

/** Lojas em que a pessoa pode entrar. A Ominis vê todas. */
export async function minhasLojas(email: string, ominis: boolean): Promise<Acesso[]> {
  const col = collection(db, 'acessos');
  const s = await getDocs(ominis ? col : query(col, where('equipe', 'array-contains', email)));
  return s.docs.map((d) => ({ ...(d.data() as Omit<Acesso, 'id'>), id: d.id })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Cadastra uma loja nova com quem está entrando como dono.
 * Se o link já existir, as regras do banco recusam (não dá para pegar a loja de outra pessoa): devolve false.
 */
export async function criarLoja(link: string, nome: string, email: string): Promise<boolean> {
  try {
    await setDoc(doc(db, 'acessos', link), novoAcesso(link, nome, email, await horaCerta()));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return false;
    throw e;
  }
}

/** Acesso de uma loja (nome, dono, equipe, papéis, plano), lido na hora. null se a loja não existe ou a pessoa não está nela. */
export async function lerAcesso(loja: string): Promise<Acesso | null> {
  const s = await getDoc(doc(db, 'acessos', loja));
  return s.exists() ? { ...(s.data() as Omit<Acesso, 'id'>), id: s.id } : null;
}

/** Grava a equipe da loja. Só o dono e a Ominis conseguem (firestore.rules); dono, plano e criado não mudam. */
export async function salvarEquipe(loja: string, equipe: string[], papeis: Acesso['papeis']): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { equipe, papeis });
}

/** Ominis: muda o plano de uma loja (as regras só deixam a Ominis mexer no plano). */
export async function mudarPlano(loja: string, plano: Acesso['plano']): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { plano });
}

/** Partes de cada loja no banco (para a cópia e para excluir a loja inteira). */
export const PARTES_DA_LOJA = ['meta', 'produtos', 'vendasDia', 'historico', 'publico', 'visitas', 'pedidos', 'andamento', 'compradores', 'copias', 'privado', 'custoVendas', 'sinal', ...COLECOES] as const;
export type DocDaLoja = { caminho: string; dados: Record<string, unknown> };

/** Lê tudo da loja (Ominis, com o suporte ligado pela loja): vira o arquivo de cópia antes de excluir. */
export async function copiaDaLoja(loja: string): Promise<DocDaLoja[]> {
  const docs: DocDaLoja[] = [];
  const acesso = await getDoc(doc(db, 'acessos', loja));
  if (acesso.exists()) docs.push({ caminho: `acessos/${loja}`, dados: acesso.data() });
  const raizLoja = await getDoc(doc(db, 'lojas', loja));
  if (raizLoja.exists()) docs.push({ caminho: `lojas/${loja}`, dados: raizLoja.data() });
  for (const parte of PARTES_DA_LOJA) {
    const s = await getDocs(collection(db, 'lojas', loja, parte));
    s.forEach((d) => docs.push({ caminho: `lojas/${loja}/${parte}/${d.id}`, dados: d.data() }));
  }
  const ficha = await getDoc(doc(db, 'ominisFichas', loja));
  if (ficha.exists()) docs.push({ caminho: `ominisFichas/${loja}`, dados: ficha.data() });
  return docs;
}

/**
 * Exclui a loja inteira: as partes primeiro, a raiz e a ficha depois, e o acesso por último
 * (se algo falhar no meio, a loja continua aparecendo e dá para tentar de novo).
 */
export async function excluirLoja(loja: string, docs: DocDaLoja[], progresso?: (feitos: number, total: number) => void): Promise<void> {
  const ordem = [
    ...docs.filter((d) => d.caminho.split('/').length > 2),
    ...docs.filter((d) => d.caminho === `lojas/${loja}` || d.caminho === `ominisFichas/${loja}`),
  ];
  let feitos = 0;
  for (let i = 0; i < ordem.length; i += 400) {
    const parte = ordem.slice(i, i + 400);
    try {
      const b = writeBatch(db);
      for (const d of parte) b.delete(doc(db, d.caminho));
      await b.commit();
    } catch {
      // lote recusado (limite das regras): apaga um por um
      for (const d of parte) await deleteDoc(doc(db, d.caminho));
    }
    feitos += Math.min(400, ordem.length - i);
    progresso?.(feitos, ordem.length + 1);
  }
  await deleteDoc(doc(db, 'erros', loja)).catch(() => undefined);
  await deleteDoc(doc(db, 'acessos', loja));
  progresso?.(ordem.length + 1, ordem.length + 1);
}

/** Muda o nome da loja em acessos (as regras só deixam o dono e a Ominis; até 60 letras). */
export async function renomearLoja(loja: string, nome: string): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { nome: nome.trim().slice(0, 60) });
}

// ----------------------------------------------------------------------- painel da Ominis (só a Ominis lê e grava: firestore.rules)

const limpo = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Lembretes da administração (quadro em três camadas). Só a equipe Orbitei lê e grava. */
export async function lerLembretes(): Promise<unknown> {
  const s = await getDoc(doc(db, 'ominis', 'lembretes'));
  return s.exists() ? s.data() : null;
}
export function salvarLembretes(itens: object[]): Promise<void> {
  return setDoc(doc(db, 'ominis', 'lembretes'), limpo({ itens, atualizado: new Date().toISOString() }));
}
export async function lerCatalogoComercial(): Promise<unknown> {
  const s = await getDoc(doc(db, 'ominis', 'planos'));
  return s.exists() ? s.data() : null;
}
export function salvarCatalogoComercial(c: object): Promise<void> {
  return setDoc(doc(db, 'ominis', 'planos'), limpo({ ...c, atualizado: new Date().toISOString() }));
}
/** Registro do que foi feito na Administração (ominis/registro-AAAA-MM: só a equipe Orbitei). */
export function anotarAdmin(mes: string, r: object): Promise<void> {
  return setDoc(doc(db, 'ominis', mes), { r: arrayUnion(limpo(r)) }, { merge: true });
}
export async function lerRegistroAdmin(meses: string[]): Promise<unknown[]> {
  return Promise.all(meses.map(async (m) => (await getDoc(doc(db, 'ominis', m))).data() ?? null));
}
export async function lerFichas(): Promise<Record<string, unknown>> {
  const s = await getDocs(collection(db, 'ominisFichas'));
  return Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
}
export function salvarFicha(loja: string, f: object): Promise<void> {
  return setDoc(doc(db, 'ominisFichas', loja), limpo({ ...f, atualizado: new Date().toISOString() }));
}
/** Visitas do catálogo de uma loja num mês (AAAA-MM): soma dos dias. */
export async function visitasDoMes(loja: string, mes: string): Promise<number> {
  const s = await getDocs(query(collection(db, 'lojas', loja, 'visitas'), where(documentId(), '>=', `${mes}-01`), where(documentId(), '<=', `${mes}-31`)));
  return s.docs.reduce((a, d) => a + (Number((d.data() as { v?: number }).v) || 0), 0);
}

/** Raio-X (Ominis): vendas da loja desde um dia (AAAA-MM-DD), por dia. */
export async function vendasDesde(loja: string, dia: string): Promise<Record<string, Record<string, Venda>>> {
  const s = await getDocs(query(collection(db, 'lojas', loja, 'vendasDia'), where('dia', '>=', dia)));
  return Object.fromEntries(s.docs.map((d) => [d.id, ((d.data() as { v?: Record<string, Venda> }).v ?? {})]));
}
/** Raio-X: pedidos do catálogo desde uma data (só data, valor e situação; nada do cliente). */
export async function pedidosDesde(loja: string, desde: string): Promise<{ criado: string; total: number; situacao: string }[]> {
  const s = await getDocs(query(collection(db, 'lojas', loja, 'pedidos'), where('criado', '>=', desde)));
  return s.docs.map((d) => {
    const x = d.data() as { criado?: string; total?: number; situacao?: string };
    return { criado: String(x.criado ?? ''), total: Number(x.total) || 0, situacao: String(x.situacao ?? '') };
  });
}
/** Raio-X: visitas por dia desde um dia. */
export async function visitasDesde(loja: string, dia: string): Promise<Record<string, number>> {
  const s = await getDocs(query(collection(db, 'lojas', loja, 'visitas'), where(documentId(), '>=', dia)));
  return Object.fromEntries(s.docs.map((d) => [d.id, Number((d.data() as { v?: number }).v) || 0]));
}
/** Avisa que a loja usou o sistema (venda também conta). Só a hora: nada do que foi feito. */
export function sinalDeUso(quando: string): Promise<void> {
  return setDoc(doc(db, 'lojas', LOJA_ID, 'sinal', 'uso'), { quando });
}
/** Raio-X: quando a loja mexeu no sistema pela última vez ('' se nunca) e quantos produtos tem. */
export async function usoDaLoja(loja: string): Promise<{ ultimo: string; produtos: number }> {
  const [h, p, u, v] = await Promise.all([
    getDocs(query(collection(db, 'lojas', loja, 'historico'), orderBy('quando', 'desc'), limit(1))).catch(() => null),
    getCountFromServer(collection(db, 'lojas', loja, 'produtos')).catch(() => null),
    getDoc(doc(db, 'lojas', loja, 'sinal', 'uso')).catch(() => null),
    // venda de antes de existir o sinal de uso também conta
    getDocs(query(collection(db, 'lojas', loja, 'vendasDia'), orderBy('dia', 'desc'), limit(1))).catch(() => null),
  ]);
  const mudou = h?.docs[0] ? String((h.docs[0].data() as { quando?: string }).quando ?? '') : '';
  const usou = u?.exists() ? String((u.data() as { quando?: string }).quando ?? '') : '';
  const vendeu = ultimaVendaDe(v?.docs[0]?.data() as { dia?: string; v?: Record<string, Venda> } | undefined);
  return { ultimo: [mudou, usou, vendeu].sort().at(-1)!, produtos: p?.data().count ?? 0 };
}

/** Contato do dono para a cobrança (WhatsApp ou telefone da Minha loja). */
export async function contatoDaLoja(loja: string): Promise<string> {
  const s = await getDoc(doc(db, 'lojas', loja, 'meta', 'loja'));
  return s.exists() ? whatsLoja(s.data() as StoreInfo) : '';
}

/** Preços e contato que a tela Planos mostra (a mesma regra dos avisos: quem entrou lê, só a Ominis grava). */
export async function lerPlanosNaTela(): Promise<unknown> {
  const s = await getDoc(doc(db, 'avisos', 'planos'));
  return s.exists() ? s.data() : null;
}
export function salvarPlanosNaTela(p: object): Promise<void> {
  return setDoc(doc(db, 'avisos', 'planos'), limpo(p));
}
/** Ominis: registra o plano que o dono escolheu. */
export async function mudarPacote(loja: string, pacote: 'entrada' | 'plus' | 'completo'): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { pacote });
}

/** Ominis: vencimento e valor da mensalidade, para o sistema da loja avisar sozinho (null = desliga). */
export async function mudarMensalidade(loja: string, m: Acesso['mensalidade'] | null): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { mensalidade: m ?? deleteField() });
}

/** O dono avisou que pagou este vencimento: libera por 2 dias. As regras aceitam uma vez por vencimento. */
export async function confiar(loja: string, vence: string): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { confianca: { vence, em: (await horaCerta()).toISOString() } });
}
/**
 * Ominis: até quando o link do cliente recebe pedidos (null = sem data). Vale com o painel fechado e com o suporte
 * desligado: é um número num documento só dele, sem tocar no cardápio. O link lê quando a data antiga passa.
 */
export async function prazoDoLink(loja: string, ate: number | null): Promise<void> {
  await setDoc(doc(db, 'lojas', loja, 'publico', 'prazo'), { ate: ate ?? 0 });
  // pausar agora: o link publicado ainda não sabe (só dá com o suporte ligado; sem ele, pausa quando o painel abrir)
  if (ate === null || ate > Date.now()) return;
  const json = await lerCardapioPublico(loja);
  const c = json ? (JSON.parse(json) as { loja?: object }) : null;
  if (c?.loja) await updateDoc(doc(db, 'lojas', loja, 'publico', 'cardapio'), { json: JSON.stringify({ ...c, loja: { ...c.loja, ate } }), atualizado: new Date().toISOString() }).catch(() => undefined);
}

/** A loja guarda o aviso de um erro (o mesmo erro soma). Falhou? Segue: erro ao avisar não pode virar outro erro. */
export async function anotarErro(loja: string, e: ErroLoja): Promise<void> {
  const ref = doc(db, 'erros', loja);
  await runTransaction(db, async (t) => {
    const s = await t.get(ref);
    t.set(ref, { l: juntarErro(errosDe(s.data()), e) });
  });
}
/** Ominis: os erros de todas as lojas (só existe documento de quem teve erro). */
export async function lerErros(): Promise<Record<string, ErroLoja[]>> {
  const s = await getDocs(collection(db, 'erros'));
  return Object.fromEntries(s.docs.map((d) => [d.id, errosDe(d.data())]));
}
/** Ominis: resolveu, sai da lista. Se acontecer de novo, volta. */
export async function salvarErros(loja: string, l: ErroLoja[]): Promise<void> {
  await (l.length ? setDoc(doc(db, 'erros', loja), { l }) : deleteDoc(doc(db, 'erros', loja)));
}
/** Ominis: dá o código de cliente a quem não tem, sem repetir mesmo com duas telas abertas. */
export async function darCodigos(lojas: Pick<Acesso, 'id' | 'criado' | 'codigo'>[]): Promise<Record<string, number>> {
  if (lojas.every((l) => l.codigo)) return {};
  const conta = doc(db, 'ominis', 'codigos');
  return runTransaction(db, async (t) => {
    const lidos: unknown = (await t.get(conta)).data()?.usados;
    const usados = Array.isArray(lidos) ? lidos.map(Number) : [];
    const faltam = codigosQueFaltam(lojas, usados).slice(0, 200);
    const atuais = await Promise.all(faltam.map((f) => t.get(doc(db, 'acessos', f.id))));
    const novos: Record<string, number> = {};
    faltam.forEach((f, i) => {
      if (!atuais[i].exists()) return;
      // outra tela pode ter acabado de dar o código: vale o que já está lá
      const tem = Number(atuais[i].data()?.codigo ?? 0);
      novos[f.id] = tem || f.codigo;
      if (!tem) t.update(doc(db, 'acessos', f.id), { codigo: f.codigo });
    });
    t.set(conta, { usados: [...new Set([...usados, ...lojas.flatMap((l) => (l.codigo ? [l.codigo] : [])), ...Object.values(novos)])] });
    return novos;
  });
}
/** Ominis: CNPJ, telefone e razão social que a loja preencheu em Minha loja. */
export async function cadastroDaLoja(loja: string): Promise<CadastroLoja> {
  const s = await getDoc(doc(db, 'lojas', loja, 'meta', 'loja'));
  const d = s.exists() ? (s.data() as StoreInfo) : null;
  return { documento: d?.cnpj ?? '', telefone: d ? whatsLoja(d) : '', razao: d?.razaoSocial ?? '' };
}

/** Aviso da Ominis para todas as lojas (qualquer pessoa que entrou lê; só a Ominis grava). */
export async function lerAviso(): Promise<unknown> {
  const s = await getDoc(doc(db, 'avisos', 'geral'));
  return s.exists() ? s.data() : null;
}
export function salvarAviso(a: object | null): Promise<void> {
  return a ? setDoc(doc(db, 'avisos', 'geral'), limpo(a)) : deleteDoc(doc(db, 'avisos', 'geral'));
}

/** O dono liga ou desliga o acesso do suporte da Ominis à loja. */
export async function mudarSuporte(loja: string, ligado: boolean): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { suporte: ligado });
}

/** Administração: tipo de negócio da loja (fica nas configurações da loja). */
export async function segmentoDaLoja(loja: string): Promise<string> {
  const s = await getDoc(doc(db, 'lojas', loja));
  return s.exists() ? String(((s.data() as { config?: { segmento?: string } }).config ?? {}).segmento ?? '') : '';
}
export async function mudarSegmento(loja: string, segmento: string): Promise<void> {
  await updateDoc(doc(db, 'lojas', loja), { 'config.segmento': segmento || deleteField() });
}
/** Administração: funções ligadas ou desligadas nesta loja, por cima do segmento (só a equipe Orbitei grava). */
export async function ajustarFuncoes(loja: string, funcoes: Record<string, boolean>): Promise<void> {
  await updateDoc(doc(db, 'acessos', loja), { funcoes: Object.keys(funcoes).length ? funcoes : deleteField() });
}

/** Administração: cores do Orbitei (leitura pública; só a equipe Orbitei grava). */
export function salvarMarcaOrbitei(m: object): Promise<void> {
  return setDoc(doc(db, 'orbitei', 'marca'), limpo(m));
}

/** Canais de contato ligados (leitura pública: o site de vendas também lê; só a equipe Orbitei grava). */
export async function lerCanais(): Promise<unknown> {
  const s = await getDoc(doc(db, 'orbitei', 'canais'));
  return s.exists() ? s.data() : null;
}
export function salvarCanais(c: object): Promise<void> {
  return setDoc(doc(db, 'orbitei', 'canais'), limpo(c));
}

/** Espera todas as gravações deste aparelho chegarem ao servidor (sem internet, fica esperando). */
export const esperarEnvios = () => waitForPendingWrites(db);

/**
 * "Sair mesmo assim" (aparelho emprestado, sem internet): desliga o banco e apaga a cópia guardada no aparelho,
 * com as gravações que não chegaram. Depois disso a página precisa recarregar.
 */
export async function descartarFila(): Promise<void> {
  await terminate(db);
  await clearIndexedDbPersistence(db);
}

/** Catálogo publicado de uma loja (leitura pública): a porta {loja}/painel tira dele o nome, a logo e as cores. '' = sem publicação. */
export async function lerMarcaPublica(loja: string): Promise<string> {
  const s = await getDoc(doc(db, 'lojas', loja, 'publico', 'marca'));
  return s.exists() ? String((s.data() as { json?: string }).json ?? '') : '';
}

export async function lerCardapioPublico(loja: string): Promise<string> {
  const s = await getDoc(doc(db, 'lojas', loja, 'publico', 'cardapio'));
  return s.exists() ? String((s.data() as { json?: string }).json ?? '') : '';
}
