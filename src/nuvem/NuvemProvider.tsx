import { cardapioNoPlano, fidelidadeNoPlano, linkPausaEm, EMAIL_ORBITEI, podeTrocarLink, situacaoDoPlano } from '../core/plano';
import { ouvirErros, reportar } from '../monitor/erros';
import { VERSAO } from '../versao';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp, type AppState } from '../state/store';
import { montarCardapio } from '../core/vitrine';
import { cfgOrcamento, dadosPix } from '../core/orcamentos';
import { registrosDe } from '../core/historico';
import { juntarMudancas, mudancasDaLoja, registrosDasMudancas, type Pendentes } from '../core/historicoLoja';
import { criarBackup, semImagens } from '../core/backup';
import { compactar } from '../core/compactar';
import { Button, Modal } from '../ui/ui';
import { defaultSettings, defaultStore } from '../core/defaults';
import { lojaEmBranco } from '../core/lojaVazia';
import { copiasParaApagar, MAX_COPIA, PEDACO } from '../core/copias';
import { caberNaNuvem } from '../core/tamanhoCatalogo';
import { logoLeve } from '../ui/logoLeve';
import { ehOminis, faltaDesligarSuporte, linkDe, papelDe, problemaNoLink, sugestoes, suporteLigado, type Acesso } from '../core/lojas';
import { pode, type Acao } from '../core/permissoes';
import type { Papel } from '../core/lojas';
import { desfazerOps, ehRecusa, enviarSeparando, filtrarPorPapel, oQueE } from './papelNuvem';
import { EscolherLoja } from './EscolherLoja';
import { apagarRascunhos, rascunhosDaLoja } from '../state/rascunhos';
import { mensagemLogin } from '../core/errosLogin';
import { Entrar } from './Entrar';
import { OrbiteiCarregando } from '../components/OrbiteiCarregando';
import { COLECOES, PARTES_PRIVADAS, aplicarOps, definirLoja, dividir, inicioJanela, juntar, limparLegado, mesmoRetrato, nuvemVazia, receberParte, semLegadoLimpo, type Estado, type Nuvem, type Op, type Privado } from './modelo';
import type { Parte } from './servico';
import { lojaDaPorta, semLojaNoEndereco } from '../core/marcaLoja';

type Servico = typeof import('./servico');

/** Nome curto de quem está usando, para gravar em vendas, caixa e histórico: o primeiro nome da conta Google, ou o começo do e-mail. */
export const nomeDe = (email: string, nome = '') => {
  const n = nome.trim().split(/\s+/)[0];
  if (n) return n;
  // sem nome na conta: a parte do e-mail que parece nome ("j.victor.baros" vira "Victor")
  const partes = (email.split('@')[0] ?? '').split(/[._\-\d]+/).filter(Boolean);
  const p = partes.find((x) => x.length > 2) ?? partes[0] ?? '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : '';
};
/** A nuvem existe neste site (Firebase configurado ou nuvem de teste). Sem ela, o sistema abre direto, só neste aparelho. */
const NUVEM_LIGADA = !!(import.meta.env.VITE_NUVEM_FALSA || import.meta.env.VITE_FB_PROJECT_ID);
const MARCA = 'orbitei.nuvem';
/** Loja cujos dados estão guardados neste aparelho. */
const LOJA_AQUI = 'orbitei.loja';

export type Fase = 'desligado' | 'carregando' | 'confirmar' | 'lojas' | 'cadastro' | 'sincronizando' | 'escolher' | 'conectado' | 'negado' | 'erro';

interface NuvemCtx {
  fase: Fase;
  email: string;
  /** nome da conta Google de quem entrou (pode vir vazio) */
  nome: string;
  online: boolean;
  /** gravações esperando a confirmação da internet */
  enviando: boolean;
  erro: string;
  /** ligação com o Firebase (null até alguém entrar) */
  servico: Servico | null;
  /** loja aberta (null até escolher) */
  loja: Acesso | null;
  /** lojas em que esta pessoa pode entrar */
  lojas: Acesso[];
  /** grava já no histórico as mudanças da loja que esperavam a pessoa terminar de escrever */
  registrarJa: () => Promise<void>;
  /** abre a lista de lojas para trocar de loja */
  trocarLoja: () => void;
  /** abre outra loja direto (painel da Ominis) */
  abrirLoja: (a: Acesso) => void;
  /** troca o link da loja aberta, levando tudo para o link novo; devolve o problema ('' = deu certo) */
  mudarLink: (link: string) => Promise<string>;
  entrar: () => void;
  sair: () => void;
  tentarDeNovo: () => void;
  /** lê de novo as lojas (e a loja aberta) depois de mudar a equipe */
  recarregarLojas: () => Promise<void>;
  /** lê de novo o plano e a mensalidade (depois de pagar) */
  verPlano: () => Promise<void>;
  /** saindo: esperando as últimas alterações chegarem à nuvem */
  saindo: boolean;
  /** papel de quem está usando na loja aberta (fora da nuvem: dono) */
  papel: Papel;
  /** situação do catálogo público (não interfere nas vendas) */
  catalogo: { parado: boolean; semFoto: number };
}

const Ctx = createContext<NuvemCtx | null>(null);

const lerMarca = () => {
  try {
    return localStorage.getItem(MARCA) === '1';
  } catch {
    return false;
  }
};
const lerLojaAqui = () => {
  try {
    return localStorage.getItem(LOJA_AQUI) ?? '';
  } catch {
    return '';
  }
};
const guardarLojaAqui = (id: string) => {
  try {
    localStorage.setItem(LOJA_AQUI, id);
  } catch {
    /* sem armazenamento: pergunta de novo da próxima vez */
  }
};
const marcar = (v: boolean) => {
  try {
    if (v) localStorage.setItem(MARCA, '1');
    else localStorage.removeItem(MARCA);
  } catch {
    /* navegador sem armazenamento: só não entra sozinho da próxima vez */
  }
};

type Recebido = Record<string, boolean>;
const plural = (n: number) => `${n} produto${n === 1 ? '' : 's'}`;
// o caixa não ouve as partes de custo: elas já contam como recebidas
const nadaRecebido = (gestor = true): Recebido => Object.fromEntries([...['raiz', 'loja', 'produtos', 'dias', ...COLECOES].map((k) => [k, false]), ...PARTES_PRIVADAS.map((k) => [k, !gestor])]);

export function NuvemProvider({ children }: { children: ReactNode }) {
  const { state, act } = useApp();
  const [fase, setFase] = useState<Fase>(() => (lerMarca() ? 'carregando' : 'desligado'));
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const nomeRef = useRef('');
  nomeRef.current = nome;
  const [saindo, setSaindo] = useState(false);
  /** quis sair, mas ainda há alterações que não chegaram à nuvem */
  const [avisoSair, setAvisoSair] = useState(false);
  const [erro, setErro] = useState('');
  const [pendentes, setPendentes] = useState(0);
  /** gravações mandadas que a nuvem ainda não confirmou (para dizer quantas se perdem ao sair sem internet) */
  const noAr = useRef(new Set<Op>());
  /** a nuvem não aceitou algo deste papel: o que foi desfeito na tela */
  const [recusa, setRecusa] = useState<{ papel: string; partes: string[]; vendas: number; nuvem?: boolean } | null>(null);
  const recarregarRef = useRef<(() => Promise<void>) | null>(null);
  /** voltando depois de um erro, na mesma loja: junta o que ficou aqui com o que está na nuvem, sem perguntar */
  const retomar = useRef<Nuvem | null>(null);
  /** confirmação de "Sair mesmo assim" (quantas alterações se perdem) */
  const [perder, setPerder] = useState(0);
  const [loja, setLoja] = useState<Acesso | null>(null);
  const [lojas, setLojas] = useState<Acesso[]>([]);
  /** loja da porta {site}/{loja}/painel (?loja=): abre sozinha depois de entrar, se a conta tiver acesso */
  const porta = useRef(typeof location === 'undefined' ? '' : lojaDaPorta(location.search));
  const [avisoPorta, setAvisoPorta] = useState('');
  /** a loja aberta é outra que não a guardada neste aparelho: o que está na tela não é dela */
  const trocou = useRef(false);
  /** dados que vão para o link novo da loja (trocar o link) */
  const levar = useRef<{ lista: AppState['lista']; loja: AppState['loja']; config: AppState['config'] } | null>(null);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const svc = useRef<Servico | null>(null);
  const [servico, setServico] = useState<Servico | null>(null);
  const base = useRef<Nuvem>(nuvemVazia());
  const recebido = useRef<Recebido>(nadaRecebido());
  const raizDoServidor = useRef(false);
  /** custos e margens que o SERVIDOR confirmou ter (só com isto o custo antigo pode ser limpo) */
  const confirmado = useRef<Privado>({ custos: {}, config: {}, vendas: new Map() });
  /** loja cujos dados estão na tela (enquanto outra abre, o sistema fica coberto: ninguém vende na loja errada) */
  const [naTela, setNaTela] = useState('');
  const pararOuvir = useRef<(() => void) | null>(null);
  const pararLogin = useRef<(() => void) | null>(null);
  const ultimoCardapio = useRef('');
  const ultimaMarca = useRef('');
  /** o catálogo público: parado = a nuvem não aceitou a última versão; semFoto = fotos tiradas para caber */
  const [catalogo, setCatalogo] = useState({ parado: false, semFoto: 0 });
  const [tentarCatalogo, setTentarCatalogo] = useState(0);
  const falhasCatalogo = useRef(0);
  /** já contou ao painel de erros que este catálogo passou do tamanho (uma vez basta) */
  const avisouTamanho = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const faseRef = useRef(fase);
  const lojaRef = useRef<Acesso | null>(null);
  lojaRef.current = loja;
  const emailRef = useRef('');
  emailRef.current = email;

  const [rotaOminis, setRotaOminis] = useState(() => typeof window !== 'undefined' && /^#\/(admin|ominis)/.test(window.location.hash));
  useEffect(() => {
    const h = () => setRotaOminis(/^#\/(admin|ominis)/.test(window.location.hash));
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  const ir = useCallback((f: Fase) => {
    faseRef.current = f;
    setFase(f);
  }, []);

  const falhar = useCallback(
    (e: unknown) => {
      const code = (e as { code?: string }).code ?? '';
      // sem internet não é defeito; o resto vai para o painel de erros (sem dados da loja)
      if (code !== 'unavailable') reportar(e, { onde: 'nuvem', code: code || 'sem-codigo' });
      setErro(
        code === 'permission-denied'
          ? 'Sua conta não tem permissão para abrir esta loja agora. Peça ao dono da loja para conferir a equipe. Os dados continuam neste aparelho.'
          : 'Não foi possível falar com a nuvem. Os dados continuam neste aparelho.',
      );
      ir('erro');
    },
    [ir],
  );

  /** Papel de quem está usando a loja aberta (sem loja: dono, o sistema é todo dele). */
  /** é da equipe Orbitei, de fora da equipe da loja (muda o visual, nunca o Pix nem o WhatsApp) */
  const suporteAgora = useCallback(() => ehOminis(emailRef.current) && !!lojaRef.current && !lojaRef.current.equipe.includes(emailRef.current.toLowerCase()), []);
  const papelAgora = useCallback((): Papel | '' => (lojaRef.current ? papelDe(lojaRef.current, emailRef.current) : 'dono'), []);
  /** Dono e gerente leem e gravam custos; o caixa não. */
  const gestorAgora = useCallback(() => pode(papelAgora(), 'custos'), [papelAgora]);
  /** O estado do sistema no formato da nuvem, para o papel de agora. */
  const dividirAgora = useCallback((st: Estado) => dividir(st, gestorAgora()), [gestorAgora]);

  /** Põe na tela um retrato (só as partes da nuvem; o resto do estado fica). */
  const mostrar = useCallback(
    (n: Nuvem) => {
      const novo = juntar(n, stateRef.current);
      stateRef.current = { ...stateRef.current, ...novo, sujo: false, intacto: false };
      act.nuvem(novo);
    },
    [act],
  );

  /**
   * A nuvem recusou gravações (o papel mudou, por exemplo). Nada trava:
   * vendas novas continuam aqui e serão mandadas de novo; o resto volta ao que estava na tela.
   */
  const recusou = useCallback(
    (antes: Nuvem, ops: Op[]) => {
      const ehVendaNova = (o: Op) => o.caminho[2] === 'vendasDia' && !(o.dados && 'c' in o.dados);
      const vendas = ops.filter(ehVendaNova);
      const outras = ops.filter((o) => !ehVendaNova(o));
      if (outras.length) {
        base.current = desfazerOps(base.current, antes, outras);
        mostrar(desfazerOps(dividirAgora(stateRef.current), antes, outras));
      }
      // a venda nunca some da tela: a base volta a não ter a venda, e ela sobe de novo na próxima vez
      if (vendas.length) base.current = desfazerOps(base.current, antes, vendas);
      setRecusa({ papel: '', nuvem: true, partes: [...new Set(outras.map(oQueE))], vendas: vendas.reduce((n, o) => n + Object.keys((o.dados?.v ?? {}) as object).length, 0) });
      // o papel pode ter mudado com a tela aberta: lê de novo (o menu e as telas passam a seguir o papel novo)
      recarregarRef.current?.().catch(() => undefined);
    },
    [mostrar, dividirAgora],
  );

  // mudanças da loja (Pix, telefone, visual…) esperam a pessoa terminar: uma linha por mudança, não uma por letra
  const mudou = useRef<{ loja: string; por: string; lista: Pendentes; t: number }>({ loja: '', por: '', lista: new Map(), t: 0 });
  const registrarJa = useCallback(async () => {
    const m = mudou.current;
    window.clearTimeout(m.t);
    const regs = registrosDasMudancas(m.lista, m.por);
    m.lista = new Map();
    // o registro é da loja em que a mudança foi feita, nunca da que abriu depois
    if (regs.length && svc.current && lojaRef.current?.id === m.loja) await svc.current.registrar(regs).catch(() => undefined);
  }, []);

  const sinal = useRef<Record<string, number>>({});
  /** Envia o que mudou neste aparelho desde a última vez. */
  const enviar = useCallback(() => {
    const s = svc.current;
    // só com a loja aberta: durante a troca, a tela e o endereço podem ser de lojas diferentes
    if (!s || faseRef.current !== 'conectado') return;
    const lojaDeste = lojaRef.current?.id ?? '';
    const papel = papelAgora();
    // o que o papel não pode mudar nem sai daqui: a tela volta e avisa
    const f = filtrarPorPapel(papel, base.current, dividirAgora(stateRef.current), suporteAgora());
    const { recusadas } = f;
    // dono/gerente: depois que o custo já está em privado, limpa o custo dos documentos antigos (produto, venda, raiz)
    // (numa rodada à parte, só depois que o SERVIDOR confirmou os custos novos: se algo falhar antes, o antigo continua lá)
    const limpeza = pode(papel, 'custos') && !f.ops.length && !noAr.current.size ? limparLegado(f.permitido, confirmado.current) : [];
    const ops = [...f.ops, ...limpeza];
    const permitido = limpeza.length ? semLegadoLimpo(aplicarOps(f.permitido, limpeza), limpeza) : f.permitido;
    if (recusadas.length) {
      mostrar(permitido);
      setRecusa({ papel, partes: [...new Set(recusadas.map(oQueE))], vendas: 0 });
    }
    if (!ops.length) return;
    // quem é do suporte Orbitei (e não da equipe da loja) aparece assim nas Alterações, para a loja saber
    const deFora = !!lojaRef.current && ehOminis(emailRef.current) && !lojaRef.current.equipe.includes(emailRef.current.toLowerCase());
    const por = nomeDe(emailRef.current, nomeRef.current) + (deFora ? ' (suporte Orbitei)' : '');
    const regs = registrosDe(base.current, permitido, por);
    const novas = mudancasDaLoja(base.current, permitido);
    if (novas.length) {
      const m = mudou.current;
      if (m.loja !== lojaDeste || m.por !== por) Object.assign(m, { loja: lojaDeste, por, lista: new Map() });
      juntarMudancas(m.lista, novas);
      window.clearTimeout(m.t);
      m.t = window.setTimeout(() => void registrarJa(), 12_000);
    }
    if (regs.length) s.registrar(regs).catch(() => undefined);
    // uma vez por hora, conta que a loja está em uso: venda não entra no histórico e a loja parecia parada
    if (!deFora && Date.now() - (sinal.current[lojaDeste] ?? 0) > 3600e3) {
      sinal.current[lojaDeste] = Date.now();
      s.sinalDeUso(new Date().toISOString()).catch(() => undefined);
    }
    const antes = base.current;
    base.current = permitido;
    setPendentes((n) => n + 1);
    for (const o of ops) noAr.current.add(o);
    // vendas num lote próprio; se a nuvem recusar algo, só aquilo fica de fora
    enviarSeparando(s.gravar, ops)
      .then(({ recusadas: r }) => {
        if (!r.length) return;
        reportar(new Error('A nuvem recusou gravações'), { onde: 'recusa', partes: [...new Set(r.map(oQueE))].join(', ').slice(0, 150) });
        // a pessoa já está em outra loja: a recusa desta não pode mexer na tela da outra
        if ((lojaRef.current?.id ?? '') === lojaDeste) recusou(antes, r);
      })
      .catch((e) => {
        if ((lojaRef.current?.id ?? '') === lojaDeste) falhar(e);
        else reportar(e, { onde: 'nuvem-outra-loja' });
      })
      .finally(() => {
        for (const o of ops) noAr.current.delete(o);
        setPendentes((n) => n - 1);
      });
    // o aparelho guarda a fila mesmo se a página fechar: já pode considerar salvo
    act.salvo();
  }, [act, falhar, mostrar, papelAgora, recusou, dividirAgora]);

  /** Mostra na tela o que está na nuvem. */
  const aplicar = useCallback(() => {
    const atual = stateRef.current;
    if (mesmoRetrato(dividirAgora(atual), base.current)) return;
    const novo = juntar(base.current, atual);
    // a tela só redesenha depois; até lá, outras respostas da nuvem já precisam enxergar o estado novo
    stateRef.current = { ...atual, ...novo, sujo: false, intacto: false };
    act.nuvem(novo);
  }, [act, dividirAgora]);

  const receber = useCallback(
    (p: Parte, servidor: boolean) => {
      // antes de trocar a tela pelo que chegou, manda o que ainda estava esperando para subir
      if (faseRef.current === 'conectado') enviar();
      // custos ainda não vistos no servidor (só a cópia do aparelho, vazia): espera a resposta de verdade,
      // para não tratar como "sem custo" o que a nuvem tem
      // (o mesmo vale para os dados da loja: vazio que veio só da cópia do aparelho não quer dizer que não exista)
      if ((p.parte === 'privCustos' || p.parte === 'privConfig' || p.parte === 'loja') && p.valor == null && !servidor) return;
      base.current = receberParte(base.current, p.parte, p.valor);
      if (servidor && base.current.privado) {
        const pv = base.current.privado;
        if (p.parte === 'privCustos') confirmado.current = { ...confirmado.current, custos: pv.custos };
        else if (p.parte === 'privConfig') confirmado.current = { ...confirmado.current, config: pv.config };
        else if (p.parte === 'privVendas') confirmado.current = { ...confirmado.current, vendas: pv.vendas };
      }
      recebido.current[p.parte] = true;
      if (p.parte === 'raiz' && servidor) raizDoServidor.current = true;

      if (faseRef.current === 'conectado') {
        aplicar();
        // custos confirmados: hora de limpar o que sobrou nos documentos antigos
        if (servidor && p.parte.startsWith('priv')) enviar();
        return;
      }
      if (faseRef.current !== 'sincronizando') return;
      if (!Object.values(recebido.current).every(Boolean)) return;
      if (base.current.raiz && trocou.current) {
        // outra loja: a tela passa a mostrar só o que é dela
        trocou.current = false;
        ir('conectado');
        aplicar();
      } else if (!base.current.raiz && raizDoServidor.current && trocou.current) {
        // loja nova: começa vazia, com o nome cadastrado
        trocou.current = false;
        // link novo da mesma loja: leva tudo o que estava aberto; senão, começa vazia com o nome cadastrado
        const levado = levar.current;
        levar.current = null;
        const novo = levado ?? { lista: { nome: 'Minha lista de preços', produtos: [], categorias: [] }, loja: { ...defaultStore(), nomeFantasia: lojaRef.current?.nome || defaultStore().nomeFantasia }, config: defaultSettings() };
        stateRef.current = { ...stateRef.current, ...novo, sujo: false, intacto: false };
        act.nuvem(novo);
        ir('conectado');
        enviar();
      } else if (base.current.raiz && retomar.current) {
        // voltou depois de um erro, na mesma loja: o que ficou aqui (vendas inclusive) vai por cima do que está na nuvem
        const velha = retomar.current;
        retomar.current = null;
        const { ops } = filtrarPorPapel(papelAgora(), velha, dividirAgora(stateRef.current), suporteAgora());
        ir('conectado');
        mostrar(aplicarOps(base.current, ops));
        enviar();
      } else if (base.current.raiz) {
        if (stateRef.current.intacto) {
          ir('conectado');
          aplicar();
        } else ir('escolher');
      } else if (raizDoServidor.current) {
        // nuvem vazia (primeira vez): sobe tudo o que está neste aparelho
        ir('conectado');
        enviar();
      }
    },
    [aplicar, enviar, ir, act, mostrar, papelAgora, dividirAgora],
  );

  const ouvir = useCallback(() => {
    pararOuvir.current?.();
    const gestor = gestorAgora();
    base.current = nuvemVazia(gestor);
    confirmado.current = { custos: {}, config: {}, vendas: new Map() };
    recebido.current = nadaRecebido(gestor);
    raizDoServidor.current = false;
    ultimoCardapio.current = '';
    setErro('');
    ir('sincronizando');
    pararOuvir.current = svc.current!.ouvir(inicioJanela(), receber, falhar, gestor);
  }, [falhar, ir, receber, gestorAgora]);

  /** Tela sem dados de loja nenhuma. */
  const limparTela = useCallback(() => {
    const vazio = { lista: { nome: 'Minha lista de preços', produtos: [], categorias: [] }, loja: defaultStore(), config: defaultSettings() };
    stateRef.current = { ...stateRef.current, ...vazio, sujo: false, intacto: true, ultimaImportacao: null };
    act.nuvem(vazio);
    // volta a contar como "nada digitado", para a loja abrir sem perguntar qual lista vale
    act.novaLista();
  }, [act]);

  /** Abre uma loja: daqui para frente tudo é lido e gravado nela. */
  const abrir = useCallback(
    (a: Acesso) => {
      // equipe Orbitei sem lugar na equipe da loja: só entra se o dono deixou o suporte ligado
      if (ehOminis(emailRef.current) && !a.equipe.includes(emailRef.current) && !suporteLigado(a)) {
        setErro(`${a.nome} desligou o acesso do suporte do Orbitei. Peça ao dono para ligar em Equipe.`);
        return;
      }
      if (faltaDesligarSuporte(a, emailRef.current)) void svc.current?.mudarSuporte(a.id, false).catch(() => undefined);
      const aqui = lerLojaAqui();
      // aparelho que já tinha outra loja: não mistura. Aparelho novo com lista feita antes de entrar: aproveita.
      trocou.current = aqui ? aqui !== a.id : stateRef.current.intacto;
      // a tela é esvaziada antes: nada da loja anterior fica à mão enquanto a outra carrega
      if (trocou.current) limparTela();
      rascunhosDaLoja(a.id);
      definirLoja(a.id);
      guardarLojaAqui(a.id);
      setAvisoPorta('');
      // abriu outra loja que não a da porta: o endereço deixa de apontar para ela
      if (porta.current && porta.current !== a.id) {
        porta.current = '';
        try {
          history.replaceState(history.state, '', location.pathname + semLojaNoEndereco(location.search) + location.hash);
        } catch {
          /* sem history: só não limpa o endereço */
        }
      }
      lojaRef.current = a;
      falhasCatalogo.current = 0;
      setCatalogo({ parado: false, semFoto: 0 });
      setLoja(a);
      ouvir();
    },
    [ouvir, limparTela],
  );

  const carregarLojas = useCallback(
    async (s: Servico, mail: string, mostrar = false) => {
      ir('carregando');
      const lista = await s.minhasLojas(mail, ehOminis(mail));
      setLojas(lista);
      // veio pela porta de uma loja: entra direto nela, ou diz por que não dá
      const daPorta = porta.current && !mostrar ? lista.find((l) => l.id === porta.current) : undefined;
      if (daPorta) return abrir(daPorta);
      if (porta.current && !mostrar)
        setAvisoPorta(`A conta ${mail} não está na equipe da loja ${porta.current}. Peça ao dono da loja para incluir você em Equipe${lista.length ? ', ou abra uma das suas lojas abaixo.' : ', ou cadastre a sua loja.'}`);
      if (!lista.length) return ir('cadastro');
      if (porta.current && !mostrar) return ir('lojas');
      // trocar de loja: mostra sempre a lista (também para cadastrar outra)
      if (mostrar) return ir('lojas');
      const aqui = lerLojaAqui();
      const mesma = lista.find((l) => l.id === aqui);
      // quem só tem uma loja (ou já usava uma neste aparelho) entra direto
      // recarregou a página: volta para a loja que estava aberta neste aparelho (a equipe Orbitei também,
      // se a loja deixa o suporte entrar); a lista de lojas só aparece quando não há uma loja guardada
      if (mesma && (!ehOminis(mail) || mesma.equipe.includes(mail) || suporteLigado(mesma))) return abrir(mesma);
      if (lista.length === 1 && !ehOminis(mail)) return abrir(lista[0]);
      ir('lojas');
    },
    [abrir, ir],
  );

  const iniciar = useCallback(async () => {
    if (pararLogin.current) return svc.current!;
    if (!import.meta.env.VITE_NUVEM_FALSA && !import.meta.env.VITE_FB_PROJECT_ID) {
      throw new Error('A nuvem do Orbitei ainda não foi ligada. O sistema funciona neste aparelho; para sincronizar, configure o Firebase (docs/PLANO.md).');
    }
    // VITE_NUVEM_FALSA só existe nos testes automáticos; no site, sempre o Firebase de verdade
    const s = (svc.current ??= import.meta.env.VITE_NUVEM_FALSA ? ((await import('./servicoFalso')) as unknown as Servico) : await import('./servico'));
    setServico(s);
    if (pararLogin.current) return s;
    pararLogin.current = s.aoMudarUsuario((u) => {
      pararOuvir.current?.();
      pararOuvir.current = null;
      if (!u) {
        if (faseRef.current !== 'negado') ir('desligado');
        marcar(false);
        return;
      }
      // outra pessoa entrou neste aparelho: o que a anterior digitava não aparece para ela
      if (emailRef.current && emailRef.current !== u.email) apagarRascunhos();
      setEmail(u.email);
      setNome(u.nome ?? '');
      if (!u.verificado) {
        // conta de e-mail e senha ainda sem confirmar: espera o clique no link do e-mail
        marcar(true);
        ir('confirmar');
        return;
      }
      marcar(true);
      carregarLojas(s, u.email).catch(falhar);
    });
    return s;
  }, [ir, carregarLojas, falhar]);

  // quem já entrou antes volta conectado sozinho
  useEffect(() => {
    if (lerMarca()) iniciar().catch(falhar);
    return () => {
      pararLogin.current?.();
      pararLogin.current = null;
      pararOuvir.current?.();
      pararOuvir.current = null;
    };
  }, [iniciar, falhar]);

  // a loja aberta terminou de chegar: agora sim a tela é dela
  useEffect(() => {
    if ((fase === 'conectado' || fase === 'escolher') && loja) setNaTela(loja.id);
  }, [fase, loja]);

  // alterações feitas aqui sobem sozinhas, um instante depois
  useEffect(() => {
    if (fase !== 'conectado') return;
    const t = setTimeout(enviar, 700);
    return () => clearTimeout(t);
  }, [state.lista, state.loja, state.config, fase, enviar]);

  // ao fechar ou trocar de aba, envia na hora
  useEffect(() => {
    const h = () => {
      if (faseRef.current !== 'conectado') return;
      enviar();
      void registrarJa();
    };
    const vis = () => document.visibilityState === 'hidden' && h();
    window.addEventListener('pagehide', h);
    document.addEventListener('visibilitychange', vis);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('pagehide', h);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [enviar, registrarJa]);

  // uma vez por dia, guarda uma cópia compactada de tudo na própria nuvem (as dos últimos 7 dias e uma por semana antes disso)
  useEffect(() => {
    if (fase !== 'conectado' || !pode(papelAgora(), 'copias')) return;
    const t = setTimeout(async () => {
      const s = svc.current;
      const st = stateRef.current;
      const ultima = st.config.ultimaCopia ? Date.parse(st.config.ultimaCopia) : 0;
      if (!s || !st.lista.produtos.length || Date.now() - ultima < 20 * 3600000) return;
      try {
        // loja com muita foto guarda a cópia sem as imagens (elas continuam na loja); a grande vai em pedaços
        let gz = await compactar(criarBackup(st.lista, st.loja, st.config));
        if (gz && gz.length > PEDACO) gz = await compactar(criarBackup(semImagens(st.lista), semImagens(st.loja), semImagens(st.config)));
        if (!gz || gz.length > MAX_COPIA) {
          reportar(new Error('Cópia diária não coube na nuvem'), { onde: 'copia', tamanho: String(gz?.length ?? 0) });
          if (!st.config.copiaFalhou) act.config((c) => ({ ...c, copiaFalhou: new Date().toISOString() }));
          return;
        }
        const quando = new Date().toISOString();
        await s.salvarCopia({ id: quando.slice(0, 10), quando, produtos: st.lista.produtos.length, tamanho: gz.length, gz });
        act.config((c) => {
          const { copiaFalhou: _f, ...resto } = c;
          void _f;
          return { ...resto, ultimaCopia: quando } as typeof c;
        });
        const todas = await s.listarCopias();
        await s.apagarCopias(copiasParaApagar(todas));
      } catch (e) {
        // tenta de novo na próxima abertura; recusa ou defeito vai para o painel de erros
        if ((e as { code?: string })?.code !== 'unavailable') reportar(e, { onde: 'copia' });
      }
    }, 8000);
    return () => clearTimeout(t);
  }, [fase, act, papelAgora]);

  // loja que trocou de link (fica "… (link antigo)" na lista): o catálogo dela só leva para o link novo,
  // e quem abrir a antiga é levado para a nova (nada é publicado nem vendido no link velho)
  const MARCA_ANTIGO = ' (link antigo)';
  const lojaNova = loja?.nome.endsWith(MARCA_ANTIGO) ? lojas.find((l) => l.id !== loja.id && l.nome === loja.nome.slice(0, -MARCA_ANTIGO.length)) ?? null : null;
  const linkAntigo = !!loja?.nome.endsWith(MARCA_ANTIGO);
  useEffect(() => {
    if (fase !== 'conectado' || !lojaNova) return;
    const s = svc.current;
    void (async () => {
      try {
        await s?.publicarCardapio(JSON.stringify({ v: 1, mudou: lojaNova.id }));
      } catch {
        /* segue para a loja nova mesmo assim */
      }
      abrir(lojaNova);
    })();
  }, [fase, lojaNova, abrir]);

  // pausou ou voltou: o link do cliente acompanha
  const pacoteNoLink = loja ? `${situacaoDoPlano(loja).pacote}|${linkPausaEm(loja) ?? ''}` : '';
  // o catálogo do cliente se atualiza sozinho (só nome, categoria e preço)
  useEffect(() => {
    if (fase !== 'conectado' || linkAntigo || lojaEmBranco(state.loja) || !podePublicar(lojaRef.current, emailRef.current)) return;
    let vivo = true;
    const t = setTimeout(async () => {
      // preparar a logo leva um instante: se a loja aberta mudou nesse meio tempo, nada é publicado
      const aberta = lojaRef.current?.id;
      const logo = await logoLeve(state.loja.logo);
      if (!vivo || faseRef.current !== 'conectado' || lojaRef.current?.id !== aberta) return;
      const { pacote } = situacaoDoPlano(lojaRef.current);
      const inteiro = montarCardapio(state.lista, state.loja, logo, new Date(), { vendas: state.config.vendas, lotes: state.config.lotes, pix: dadosPix(cfgOrcamento(state.config.orcamentoCfg)), fidelidade: fidelidadeNoPlano(state.config.fidelidade, pacote), restaurante: state.config.restaurante }).arquivo;
      const arquivo = cardapioNoPlano(inteiro, pacote, linkPausaEm(lojaRef.current));
      const chave = JSON.stringify({ ...arquivo, gerado: '' });
      if (chave === ultimoCardapio.current) return;
      ultimoCardapio.current = chave;
      const l = (arquivo as { loja?: { nome?: string; logo?: string | null; cores?: unknown } }).loja;
      const marca = l ? JSON.stringify({ v: 1, loja: { nome: l.nome, logo: l.logo ?? null, cores: l.cores } }) : '';
      if (marca && marca !== ultimaMarca.current) {
        ultimaMarca.current = marca;
        svc.current?.publicarMarca(marca).catch(() => { ultimaMarca.current = ''; });
      }
      // o documento da nuvem tem limite: mede antes e, se passar, tira as fotos mais pesadas
      const { json, bytes, tiradas } = caberNaNuvem(arquivo);
      if (tiradas && !avisouTamanho.current) reportar(new Error('Catálogo grande demais: fotos ficaram de fora'), { onde: 'catalogo', tamanho: String(bytes), fotos: String(tiradas) });
      avisouTamanho.current = tiradas > 0;
      const daLoja = lojaRef.current?.id;
      svc.current?.publicarCardapio(json).then(() => {
        if (lojaRef.current?.id !== daLoja) return;
        falhasCatalogo.current = 0;
        setCatalogo({ parado: false, semFoto: tiradas });
      }).catch((e) => {
        if (lojaRef.current?.id !== daLoja) return;
        // papel sem permissão de publicar: não trava nada (vendas seguem); só não publica
        if (ehRecusa(e)) return;
        // este aparelho está com versão velha e outro já publicou com a nova: atualiza em vez de apagar o novo
        if ((e as Error)?.message === 'versao-velha') return void location.reload();
        // erro só do catálogo: avisa e tenta de novo, sem parar o resto (vendas e cadastros continuam subindo)
        ultimoCardapio.current = '';
        if ((e as { code?: string })?.code !== 'unavailable') reportar(e, { onde: 'catalogo', tamanho: String(bytes) });
        setCatalogo((c) => ({ ...c, parado: true }));
        if (falhasCatalogo.current++ < 5) setTimeout(() => setTentarCatalogo((n) => n + 1), 60_000);
      });
    }, 2500);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [state.lista, state.loja, state.config.vendas, state.config.lotes, state.config.orcamentoCfg, state.config.fidelidade, state.config.restaurante, fase, linkAntigo, tentarCatalogo, pacoteNoLink]);

  const entrar = useCallback(() => {
    setErro('');
    ir('carregando');
    iniciar()
      .then((s) => s.entrar())
      .catch((e: unknown) => {
        const code = String((e as { code?: string })?.code ?? '');
        reportar(e, { onde: 'entrar-google', code });
        setErro(
          code === 'auth/unauthorized-domain'
            ? 'Este endereço ainda não está liberado para entrar com o Google. Avise o suporte do Orbitei.'
            : code === 'auth/network-request-failed'
              ? 'Não foi possível entrar. Confira a internet e tente de novo.'
              : `Não foi possível entrar com o Google${code ? ` (${code.replace('auth/', '')})` : ''}. Tente de novo ou entre com e-mail e senha.`,
        );
        ir('desligado');
      })
      .finally(() => {
        if (faseRef.current === 'carregando') ir('desligado');
      });
  }, [iniciar, ir]);

  /** Login por e-mail: devolve a mensagem de erro ('' quando deu certo). */
  const comServico = useCallback(
    async (f: (s: Servico) => Promise<unknown>): Promise<string> => {
      setErro('');
      try {
        await f(await iniciar());
        return '';
      } catch (e) {
        return mensagemLogin((e as { code?: string }).code ?? '');
      }
    },
    [iniciar],
  );
  const acoesLogin = useMemo(
    () => ({
      entrarEmail: (email: string, senha: string) => comServico((s) => s.entrarComEmail(email, senha)),
      criarConta: (email: string, senha: string, nome: string) => comServico((s) => s.criarConta(email, senha, nome)),
      recuperar: (email: string) => comServico((s) => s.recuperarSenha(email)),
      reenviar: () => comServico((s) => s.reenviarConfirmacao()),
      conferir: async () => {
        const s = await iniciar();
        const ok = await s.conferirConfirmacao();
        if (ok && emailRef.current) carregarLojas(s, emailRef.current).catch(falhar);
        return ok;
      },
    }),
    [comServico, iniciar, carregarLojas, falhar],
  );

  /** Abre a lista de lojas sem largar a aberta: se desistir, volta para ela como estava. */
  const trocarLoja = useCallback(() => {
    if (faseRef.current === 'conectado') enviar();
    void registrarJa();
    if (svc.current && emailRef.current) carregarLojas(svc.current, emailRef.current, true).catch(falhar);
  }, [enviar, registrarJa, carregarLojas, falhar]);

  /** Fecha a lista de lojas e continua na loja que já estava aberta. */
  const voltarParaLoja = useCallback(() => {
    if (!lojaRef.current) return;
    // desistiu de trocar enquanto a loja ainda abria: continua abrindo
    if (!Object.values(recebido.current).every(Boolean)) return ouvir();
    ir('conectado');
    aplicar();
  }, [aplicar, ir, ouvir]);

  /** Escolheu na lista: a mesma loja só fecha a lista; outra é aberta do zero. */
  const escolherLoja = useCallback(
    (a: Acesso) => {
      if (lojaRef.current?.id === a.id && pararOuvir.current) return voltarParaLoja();
      abrir(a);
    },
    [abrir, voltarParaLoja],
  );

  /** Painel da Ominis: manda o que falta e abre a loja escolhida. */
  const abrirLoja = useCallback(
    (a: Acesso) => {
      if (faseRef.current === 'conectado') enviar();
      void registrarJa();
      abrir(a);
    },
    [enviar, registrarJa, abrir],
  );

  /** Cadastra a loja e já entra nela. Devolve o motivo quando não deu. */
  /** Troca o link da loja: cadastra o link novo e leva para ele tudo o que está aberto (produtos, vendas, clientes, página). */
  const mudarLink = useCallback(
    async (link: string): Promise<string> => {
      const s = svc.current;
      const atual = lojaRef.current;
      if (!s || !atual) return 'Entre de novo para trocar o link.';
      if (link === atual.id) return 'Esse já é o link da loja.';
      // o link novo é um cadastro novo: o plano, a cobrança e o código não vão junto
      if (!podeTrocarLink(atual)) return `Para trocar o link sem perder o seu plano, escreva para ${EMAIL_ORBITEI}.`;
      const p = problemaNoLink(link);
      if (p) return p;
      const ok = await s.criarLoja(link, atual.nome, emailRef.current);
      if (!ok) return `O link ${link} já está em uso. Tente: ${sugestoes(link, atual.nome).join(', ')}.`;
      // a equipe (gerente, caixa…) vai junto para o link novo, com os mesmos papéis
      const outros = atual.equipe.filter((e) => e !== atual.dono);
      if (outros.length) {
        try {
          await s.salvarEquipe(link, [...new Set([emailRef.current, ...atual.equipe])], { ...atual.papeis });
        } catch {
          /* o dono convida de novo em Equipe */
        }
      }
      // o link antigo passa a levar para o novo (catálogo e cartão da loja)
      try {
        await s.publicarCardapio(JSON.stringify({ v: 1, mudou: link }));
      } catch {
        /* o link novo já existe; o antigo só fica sem o aviso */
      }
      try {
        // na lista de lojas, o link antigo fica marcado (a Ominis apaga depois)
        await s.renomearLoja(atual.id, `${atual.nome.slice(0, 44)} (link antigo)`);
      } catch {
        /* só o nome na lista */
      }
      const st = stateRef.current;
      levar.current = { lista: st.lista, loja: st.loja, config: st.config };
      const lista = await s.minhasLojas(emailRef.current, ehOminis(emailRef.current));
      setLojas(lista);
      const nova = lista.find((l) => l.id === link);
      if (nova) abrir(nova);
      else levar.current = null;
      return '';
    },
    [abrir],
  );

  const cadastrar = useCallback(
    async (nome: string, link: string): Promise<string> => {
      const s = svc.current;
      if (!s) return 'Entre de novo para cadastrar a loja.';
      const p = problemaNoLink(link);
      if (p) return p;
      const ok = await s.criarLoja(link, nome, emailRef.current);
      if (!ok) return `O link ${link} já está em uso. Tente: ${sugestoes(link, nome).join(', ')}.`;
      const lista = await s.minhasLojas(emailRef.current, ehOminis(emailRef.current));
      setLojas(lista);
      const nova = lista.find((l) => l.id === link);
      if (nova) abrir(nova);
      return '';
    },
    [abrir],
  );

  /** Tela limpa: nada da loja (produtos, custos, margens) fica à vista depois de sair. */
  const limpar = useCallback(() => {
    limparTela();
    apagarRascunhos();
    rascunhosDaLoja('');
    setNaTela('');
    base.current = nuvemVazia();
    ultimoCardapio.current = '';
  }, [limparTela]);

  /**
   * Sai da nuvem neste aparelho. Antes, manda o que falta e espera chegar;
   * se ainda houver alteração presa (sem internet), avisa e não apaga nada.
   */
  const sair = useCallback(async (forcar = false) => {
    const s = svc.current;
    if (faseRef.current === 'conectado' && !forcar) enviar();
    void registrarJa();
    if (s && lojaRef.current && !forcar) {
      setSaindo(true);
      const chegou = await Promise.race([
        s.esperarEnvios().then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), navigator.onLine ? 10000 : 600)),
      ]);
      setSaindo(false);
      if (!chegou) {
        setAvisoSair(true);
        return;
      }
    }
    setAvisoSair(false);
    setPerder(0);
    pararOuvir.current?.();
    pararOuvir.current = null;
    lojaRef.current = null;
    setLoja(null);
    setLojas([]);
    definirLoja('');
    marcar(false);
    ir('desligado');
    limpar();
    // sair tira deste aparelho a cópia dos dados da loja (clientes, vendas, custos): quem usar depois não acha nada.
    // Tudo já chegou à nuvem; com "Sair mesmo assim", vai embora também a fila que não chegou.
    await s?.sair().catch(() => undefined);
    await s?.descartarFila().catch(() => undefined);
    if (s) window.location.reload();
  }, [enviar, registrarJa, ir, limpar]);

  /** Quantas alterações se perdem se sair agora: as mandadas sem resposta e as que ainda nem saíram. */
  const naoChegaram = useCallback(() => {
    const falta = filtrarPorPapel(papelAgora(), base.current, dividirAgora(stateRef.current), suporteAgora()).ops;
    const todas = [...noAr.current, ...falta];
    const vendas = todas.filter((o) => o.caminho[2] === 'vendasDia').reduce((n, o) => n + Object.keys((o.dados?.v ?? {}) as object).length, 0);
    return { total: todas.length, vendas };
  }, [papelAgora]);

  const tentarDeNovo = useCallback(() => {
    if (svc.current && email && loja) {
      // a mesma loja: nada de perguntar "qual lista vale"; o que ficou aqui segue para a nuvem
      if (!stateRef.current.intacto) retomar.current = base.current;
      ouvir();
    }
    else if (svc.current && email) carregarLojas(svc.current, email).catch(falhar);
    else entrar();
  }, [email, entrar, ouvir, loja, carregarLojas, falhar]);

  const recarregarLojas = useCallback(async () => {
    const s = svc.current;
    if (!s || !emailRef.current) return;
    const lista = await s.minhasLojas(emailRef.current, ehOminis(emailRef.current));
    setLojas(lista);
    const aberta = lojaRef.current && lista.find((l) => l.id === lojaRef.current!.id);
    if (aberta) {
      lojaRef.current = aberta;
      setLoja(aberta);
    }
  }, []);

  recarregarRef.current = recarregarLojas;

  // plano e mensalidade mudam na Administração: a tela aberta descobre sozinha (ao voltar para ela e a cada meia hora)
  const planoVisto = useRef(0);
  const verPlano = useCallback(async () => {
    const a = lojaRef.current;
    if (!a || !svc.current || faseRef.current !== 'conectado') return;
    planoVisto.current = Date.now();
    const novo = await svc.current.lerAcesso(a.id).catch(() => null);
    const chave = (x: Acesso) => JSON.stringify([x.plano, x.pacote, x.mensalidade, x.confianca, x.codigo]);
    if (!novo || lojaRef.current?.id !== a.id) return;
    // mesmo sem mudança, o dia pode ter virado: a situação é contada de novo
    if (chave(novo) !== chave(lojaRef.current) || novo.mensalidade) {
      const { mensalidade: _m, pacote: _p, confianca: _c, codigo: _k, ...resto } = lojaRef.current;
      const l: Acesso = { ...resto, plano: novo.plano, ...(novo.pacote ? { pacote: novo.pacote } : {}), ...(novo.mensalidade ? { mensalidade: novo.mensalidade } : {}), ...(novo.confianca ? { confianca: novo.confianca } : {}), ...(novo.codigo ? { codigo: novo.codigo } : {}) };
      lojaRef.current = l;
      setLoja(l);
    }
  }, []);
  const comPrazo = !!loja && situacaoDoPlano(loja).fase !== 'livre';
  useEffect(() => {
    if (fase !== 'conectado' || !comPrazo) return;
    const ver = () => document.visibilityState === 'visible' && Date.now() - planoVisto.current > 5 * 60_000 && void verPlano();
    const t = window.setInterval(() => void verPlano(), 30 * 60_000);
    document.addEventListener('visibilitychange', ver);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', ver);
    };
  }, [fase, comPrazo, verPlano]);

  // erro do sistema com a loja aberta: fica avisado no cadastro dela, para o suporte ver antes de a loja reclamar
  const avisados = useRef(new Map<string, number>());
  useEffect(() => {
    ouvirErros(({ m, o }) => {
      const l = lojaRef.current;
      const s = svc.current;
      if (!l || !s || !l.equipe.includes(emailRef.current.toLowerCase())) return;
      const k = `${l.id}|${o}|${m}`;
      // o mesmo erro, no máximo a cada 10 minutos; e até 15 erros diferentes por vez que abre
      if (Date.now() - (avisados.current.get(k) ?? 0) < 600_000 || avisados.current.size >= 15) return;
      avisados.current.set(k, Date.now());
      void s.anotarErro(l.id, { q: new Date().toISOString(), m, o, v: VERSAO, n: 1 }).catch(() => undefined);
    });
    return () => ouvirErros(null);
  }, []);

  const escolher = (origem: 'nuvem' | 'aparelho') => {
    ir('conectado');
    if (origem === 'aparelho') return enviar();
    // vendas feitas aqui que a nuvem ainda não tem nunca se perdem: entram por cima da lista da nuvem
    const locais = stateRef.current.config.vendas ?? [];
    aplicar();
    const naNuvem = new Set([...base.current.dias.values()].flatMap((d) => Object.keys(d)));
    for (const v of locais.filter((x) => !naNuvem.has(x.id)).reverse()) {
      if (v.cancelada) act.config((c) => ({ ...c, vendas: [v, ...(c.vendas ?? [])] }));
      else act.registrarVenda(v);
    }
  };

  const value = useMemo<NuvemCtx>(
    () => ({ fase, email, nome, online, enviando: pendentes > 0, erro, servico, loja, lojas, registrarJa, trocarLoja, abrirLoja, mudarLink, entrar, sair: () => void sair(), tentarDeNovo, recarregarLojas, verPlano, saindo, papel: (loja ? papelDe(loja, email) : 'dono') || 'caixa', catalogo }),
    [fase, email, nome, online, pendentes, erro, servico, loja, lojas, registrarJa, trocarLoja, abrirLoja, mudarLink, entrar, sair, tentarDeNovo, recarregarLojas, verPlano, saindo, catalogo],
  );

  // abrindo uma loja que ainda não é a da tela: cobre o sistema até ela chegar
  const abrindo = !!loja && naTela !== loja.id && !(ehOminis(email) && rotaOminis) && (fase === 'sincronizando' || fase === 'erro' || fase === 'conectado');
  const nuvemTem = base.current.produtos.size;
  // painel da Ominis: abre direto, sem escolher loja antes
  const noPainel = ehOminis(email) && rotaOminis && (fase === 'lojas' || fase === 'conectado' || fase === 'sincronizando');
  // com a nuvem no site, quem não entrou (ou ainda não abriu uma loja) vê a tela Entrar, e não o sistema
  const naPorta = NUVEM_LIGADA && !loja && !noPainel && (fase === 'desligado' || fase === 'negado' || fase === 'confirmar' || fase === 'carregando' || fase === 'lojas' || fase === 'cadastro' || fase === 'erro');
  return (
    <Ctx.Provider value={value}>
      {naPorta && fase === 'carregando' && lerMarca() ? <Abrindo /> : naPorta ? <Entrar fase={fase} email={email} erro={erro} entrar={entrar} tentarDeNovo={tentarDeNovo} sair={() => void sair()} {...acoesLogin} /> : abrindo ? <AbrindoLoja nome={loja!.nome} erro={fase === 'erro' ? erro : ''} online={online} tentar={tentarDeNovo} outra={trocarLoja} sair={() => void sair()} /> : children}
      <EscolherLoja
        aberto={(fase === 'lojas' && !noPainel) || fase === 'cadastro'}
        cadastro={fase === 'cadastro'}
        lojas={lojas}
        email={email}
        nome={nome}
        ominis={ehOminis(email)}
        aberta={loja?.id ?? ''}
        logoAberta={loja ? state.loja.logo : null}
        abrir={escolherLoja}
        novaLoja={() => ir('cadastro')}
        voltar={lojas.length ? () => ir('lojas') : undefined}
        cancelar={loja ? voltarParaLoja : undefined}
        cadastrar={cadastrar}
        sugerirLink={linkDe}
        sair={() => void sair()}
        aviso={avisoPorta}
        abrirPainel={ehOminis(email) ? () => { window.location.hash = '#/admin'; } : undefined}
      />
      <Modal
        open={avisoSair}
        title={perder ? 'Sair e perder as alterações?' : 'Ainda falta enviar'}
        onClose={() => {
          setAvisoSair(false);
          setPerder(0);
        }}
        footer={
          perder ? (
            <>
              <Button variant="secondary" onClick={() => setPerder(0)}>
                Voltar
              </Button>
              <Button variant="danger" onClick={() => void sair(true)}>
                Sair e perder {perder === 1 ? '1 alteração' : `${perder} alterações`}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setPerder(Math.max(1, naoChegaram().total))}>
                Sair mesmo assim
              </Button>
              <Button variant="secondary" onClick={() => setAvisoSair(false)}>
                Continuar conectado
              </Button>
              <Button onClick={() => void sair()} disabled={saindo}>
                {saindo ? 'Enviando…' : 'Tentar sair de novo'}
              </Button>
            </>
          )
        }
      >
        {perder ? (
          (() => {
            const { vendas } = naoChegaram();
            return (
              <>
                <p>
                  <strong>{perder === 1 ? '1 alteração' : `${perder} alterações`}</strong>
                  {vendas ? ` (${vendas === 1 ? '1 venda' : `${vendas} vendas`} entre elas)` : ''} ainda não {perder === 1 ? 'chegou' : 'chegaram'} à nuvem e {perder === 1 ? 'será perdida' : 'serão perdidas'}.
                </p>
                <p className="muted">A loja fecha neste aparelho e nada dela fica guardado aqui. Use só se o aparelho não for seu ou se não der para esperar a internet voltar.</p>
              </>
            );
          })()
        ) : (
          <>
            <p>Algumas alterações ainda não chegaram à nuvem{online ? '' : ', porque o aparelho está sem internet'}.</p>
            <p className="muted">O melhor é conectar à internet e sair depois: assim nada se perde. Se sair agora, elas serão apagadas.</p>
          </>
        )}
      </Modal>
      <Modal
        open={!!recusa}
        title="Alteração desfeita"
        onClose={() => setRecusa(null)}
        footer={<Button onClick={() => setRecusa(null)}>Entendi</Button>}
      >
        {recusa && recusa.nuvem && recusa.partes.length > 0 && (
          <p>
            A nuvem não aceitou esta mudança: {recusa.partes.join(', ')}. Seu papel nesta loja pode ter mudado. A alteração foi desfeita nesta tela.
          </p>
        )}
        {recusa && !recusa.nuvem && recusa.partes.length > 0 && (
          <p>
            Seu papel ({recusa.papel || 'sem acesso'}) não pode mudar isto: {recusa.partes.join(', ')}. A alteração foi desfeita nesta tela.
          </p>
        )}
        {recusa && recusa.vendas > 0 && (
          <p>
            A nuvem ainda não aceitou {recusa.vendas === 1 ? '1 venda' : `${recusa.vendas} vendas`}. {recusa.vendas === 1 ? 'Ela continua guardada' : 'Elas continuam guardadas'} neste aparelho e {recusa.vendas === 1 ? 'será enviada' : 'serão enviadas'} de novo. Peça ao dono da loja para conferir seu papel em Equipe.
          </p>
        )}
        <p className="muted">As vendas continuam indo para a nuvem normalmente. Se precisar mudar isto, peça ao dono ou ao gerente da loja.</p>
      </Modal>
      <Modal
        open={fase === 'escolher'}
        title="Qual lista vale?"
        onClose={() => escolher('nuvem')}
        footer={
          <>
            <Button variant="secondary" onClick={() => escolher('aparelho')}>
              Usar a deste aparelho
            </Button>
            <Button onClick={() => escolher('nuvem')}>Usar a da nuvem</Button>
          </>
        }
      >
        <p>
          A nuvem já tem dados ({plural(nuvemTem)}) e esta tela também ({plural(state.lista.produtos.length)}).
        </p>
        <p>
          <strong>Usar a da nuvem</strong> troca o que está nesta tela pelo que vocês já têm guardado. É o mais comum.
        </p>
        <p className="muted">
          <strong>Usar a deste aparelho</strong> substitui o que está na nuvem pelo que está aqui (produtos que não estão aqui são apagados de lá). Use só se esta tela for a versão mais nova.
        </p>
      </Modal>
    </Ctx.Provider>
  );
}

/** Nome de quem está usando (vazio fora da nuvem). */
export function useQuem(): string {
  const n = useNuvem();
  return n.fase === 'conectado' ? nomeDe(n.email, n.nome) : '';
}

export function useNuvem() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNuvem fora do NuvemProvider');
  return c;
}

/** Caixa não publica catálogo nem página (as regras recusam): quem publica é o dono ou o gerente. */
function podePublicar(loja: Acesso | null, email: string): boolean {
  return !loja || pode(papelDe(loja, email), 'publicar');
}

/** Papel de quem está usando a loja aberta (fora da nuvem, o sistema é todo de quem usa: dono). */
export function usePapel(): Papel {
  return useNuvem().papel;
}
/** Pode fazer isto na loja aberta? (src/core/permissoes.ts) */
export function usePode(acao: Acao): boolean {
  const { email } = useNuvem();
  const papel = usePapel();
  return pode(papel, acao) || (acao === 'visual' && papel === 'gerente' && ehOminis(email));
}

/** Enquanto a loja escolhida não chega: nada de tela de outra loja por baixo. */
function AbrindoLoja({ nome, erro, online, tentar, outra, sair }: { nome: string; erro: string; online: boolean; tentar: () => void; outra: () => void; sair: () => void }) {
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemora(true), 8000);
    return () => clearTimeout(t);
  }, [nome]);
  return (
    <div className="abrindo" role="status" aria-live="polite">
      {!erro && <OrbiteiCarregando />}
      <p>{erro || `Abrindo ${nome}…`}</p>
      {(erro || demora) && (
        <>
          <p className="muted abrindo-ajuda">{online ? 'Está demorando mais que o normal. Confira a internet.' : 'O aparelho está sem internet. Para abrir esta loja pela primeira vez neste aparelho, conecte à internet.'}</p>
          <div className="abrindo-acoes">
            <Button onClick={tentar}>Tentar de novo</Button>
            <Button variant="secondary" onClick={outra}>Escolher outra loja</Button>
            <Button variant="ghost" onClick={sair}>Sair</Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Ao recarregar a página com a sessão guardada: tela de abertura, sem mostrar o formulário de entrar. */
function Abrindo() {
  return (
    <div className="abrindo" role="status" aria-live="polite">
      <OrbiteiCarregando />
      <p>Abrindo a sua loja…</p>
    </div>
  );
}
