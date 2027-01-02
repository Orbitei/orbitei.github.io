import { canaisPublicos } from '../core/canais';
import { linkPausaEm, DIAS_ESSENCIAL, DIAS_LEVE, DIAS_PAUSA, ehPacote, lojaLivre, situacaoDoPlano } from '../core/plano';
import { atencao, buscarClientes, codigoBR, documentoBR, documentoDe, pausadaSemDever, precisa, telefoneDe, type Atencao, type CadastroLoja, type Cliente, type ErroLoja } from '../core/carteira';
import { PaginaCliente, ehParte } from './OminisCliente';
import { linkZapTexto } from '../core/zapLink';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Notice } from '../ui/ui';
import { Icon } from '../ui/icons';
import { OrbiteiLogo } from '../components/OrbiteiLogo';
import { useNuvem } from '../nuvem/NuvemProvider';
import { ehOminis, type Acesso } from '../core/lojas';
import { formatBRL } from '../core/money';
import { comPlano, contarPlanos, linkCatalogo, nomePlano, PLANOS, type FiltroPlano, type Plano } from '../core/ominis';
import {
  CATALOGO_PADRAO,
  crescimento,
  csvLojas,
  mensagemCobranca,
  catalogoDe,
  planosParaLojas,
  fichaDe,
  fichaNova,
  lojaDesatualizada,
  mensalidade,
  mesAPagar,
  receber,
  resumoMes,
  contratar,
  voltar,
  serieMeses,
  situacao,
  valorCobranca,
  fundadoresUsados,
  variacao,
  vencendo,
  type CatalogoComercial,
  type FichaCliente, prontaParaPagar, mensalidadeDaLoja } from '../core/comercial';
import { PlanosEditor, SeloPagamento, diaBR, mesBR } from './OminisComercial';
import { SeloSaude } from './OminisRaioX';
import { AcessoSenhas, AvisosEditor, MarcaEditor } from './OminisExtras';
import { useMarcaOrbitei } from '../nuvem/marcaOrbiteiNuvem';
import { varsAdmin } from '../core/marcaOrbitei';
import type { CSSProperties } from 'react';
import { suporteLigado } from '../core/lojas';
import { downloadBlob } from '../ui/ui';
import { saude } from '../core/raioX';
import { AMBIENTE } from '../config/ambiente';
import { QuadroLembretes } from './OminisLembretes';
import { ConferirExtrato } from './OminisExtrato';
import { RegistroAdmin } from './OminisRegistro';
import { comRegistro, mesDoRegistro } from '../core/registroAdmin';
import { useLogosLojas } from '../nuvem/logosLojas';
import './ominis.css';

/** Logo da loja (do catálogo público); sem logo publicada: a inicial. */
function IniLoja({ id, nome }: { id: string; nome: string }) {
  const logo = useLogosLojas([id]).get(id);
  return logo ? <img className="om-ini om-ini-logo" src={logo} alt="" loading="lazy" /> : <span className="om-ini" aria-hidden="true">{nome.trim().slice(0, 1)}</span>;
}

const SITE = `${AMBIENTE.dominio}/`;
type Aba = '' | 'lojas' | 'pagamentos' | 'lembretes' | 'planos' | 'avisos' | 'acesso' | 'marca';
const MENU: { to: Aba; label: string; icon: string }[] = [
  { to: '', label: 'Visão geral', icon: 'chart' },
  { to: 'lojas', label: 'Clientes', icon: 'store' },
  { to: 'pagamentos', label: 'Pagamentos', icon: 'calendar' },
  { to: 'lembretes', label: 'Lembretes', icon: 'list' },
  { to: 'planos', label: 'Planos e pacotes', icon: 'tag' },
  { to: 'avisos', label: 'Avisos às lojas', icon: 'send' },
  { to: 'acesso', label: 'Acesso e senhas', icon: 'user' },
  { to: 'marca', label: 'Cores do Orbitei', icon: 'sparkle' },
];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const reais = (c: number) => formatBRL(c).replace(/,00$/, '');
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

interface Ctx {
  lojas: Acesso[] | null;
  erro: string;
  carregar: () => void;
  cat: CatalogoComercial;
  fichaDa: (l: Acesso) => FichaCliente;
  fichasAtivas: FichaCliente[];
  visitas: Record<string, number>;
  hoje: string;
  salvando: boolean;
  mudando: string;
  aberta?: string;
  uso: Record<string, { ultimo: string; produtos: number }>;
  erros: Record<string, ErroLoja[]>;
  cadastros: Record<string, CadastroLoja>;
  salvarErros: (loja: string, l: ErroLoja[]) => void;
  servico: NonNullable<ReturnType<typeof useNuvem>['servico']>;
  avisar: (t: string, tom?: 'erro') => void;
  fichas: Record<string, FichaCliente>;
  segmentos: Record<string, string>;
  mudouSegmento: (loja: string, seg: string, funcoes: Record<string, boolean>) => void;
  cobrar: (l: Acesso) => void;
  salvarFicha: (f: FichaCliente) => void;
  salvarFichas: (f: FichaCliente[]) => Promise<number>;
  mudarSituacao: (l: Acesso, p: Plano) => void;
  entrar: (l: Acesso) => void;
  pagar: (l: Acesso) => void;
  lojaExcluida: (id: string) => void;
}

/** Painel da Ominis: o Orbitei por dentro. Menu próprio, sem as telas das lojas. Só a equipe Ominis vê. */
export default function Ominis() {
  useDocumentTitle('Administração');
  const { email, nome, fase, servico: semRegistro, loja: aberta, abrirLoja, sair } = useNuvem();
  const anotar = useCallback((r: { o: string; l?: string }) => void semRegistro?.anotarAdmin(mesDoRegistro(), { ...r, p: email, q: new Date().toISOString() }).catch(() => undefined), [semRegistro, email]);
  const servico = useMemo(() => (semRegistro ? comRegistro(semRegistro, anotar) : semRegistro), [semRegistro, anotar]);
  const { toast, confirm } = useFeedback();
  const avisarLem = useCallback((t: string, tom?: 'erro') => toast(t, tom), [toast]);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const aba = (pathname.split('/')[2] ?? '') as Aba;
  const pode = ehOminis(email);
  const hoje = hojeBR();

  const [lojas, setLojas] = useState<Acesso[] | null>(null);
  const [erro, setErro] = useState('');
  const [cat, setCat] = useState<CatalogoComercial>(CATALOGO_PADRAO);
  const [fichas, setFichas] = useState<Record<string, FichaCliente>>({});
  const [visitas, setVisitas] = useState<Record<string, number>>({});
  const [salvando, setSalvando] = useState(false);
  const [mudando, setMudando] = useState('');
  const [uso, setUso] = useState<Record<string, { ultimo: string; produtos: number }>>({});
  const [erros, setErros] = useState<Record<string, ErroLoja[]>>({});
  const [cadastros, setCadastros] = useState<Record<string, CadastroLoja>>({});
  const [segmentos, setSegmentos] = useState<Record<string, string>>({});
  const [lidos, setLidos] = useState({ cat: false, fichas: false });
  const [marca, setMarca] = useMarcaOrbitei();

  const lidas = useRef(new Set<string>());
  const carregar = useCallback(() => {
    if (!servico || !pode) return;
    setErro('');
    servico
      .minhasLojas(email, true)
      .then(setLojas)
      .catch(() => setErro('Não foi possível trazer as lojas agora. Confira a internet e tente de novo.'));
    void servico.lerErros().then(setErros).catch(() => undefined);
    void servico.lerCatalogoComercial().then((c) => { setCat(catalogoDe(c)); setLidos((x) => ({ ...x, cat: true })); }).catch(() => undefined);
    void servico
      .lerFichas()
      .then((t) => {
        setFichas(
          Object.fromEntries(
            Object.entries(t).flatMap(([k, v]) => {
              const f = fichaDe(k, v);
              return f ? [[k, f]] : [];
            }),
          ),
        );
        setLidos((x) => ({ ...x, fichas: true }));
      })
      .catch(() => undefined);
  }, [servico, email, pode]);
  useEffect(carregar, [carregar]);
  useEffect(() => {
    if (!servico || !lojas) return;
    // cliente novo ganha o código na primeira vez que a lista abre
    if (lojas.some((l) => !l.codigo))
      void servico.darCodigos(lojas).then((c) => Object.keys(c).length && setLojas((t) => t?.map((x) => (c[x.id] ? { ...x, codigo: c[x.id] } : x)) ?? t)).catch(() => undefined);
    for (const l of lojas) {
      // só lê de novo quem ainda não leu, e nunca quem não liberou o acesso
      if (!suporteLigado(l) || lidas.current.has(l.id)) continue;
      lidas.current.add(l.id);
      void servico.cadastroDaLoja(l.id).then((c) => setCadastros((x) => ({ ...x, [l.id]: c }))).catch(() => undefined);
      void servico.visitasDoMes(l.id, hoje.slice(0, 7)).then((n) => setVisitas((v) => ({ ...v, [l.id]: n }))).catch(() => undefined);
      void servico.usoDaLoja(l.id).then((u) => setUso((x) => ({ ...x, [l.id]: u }))).catch(() => undefined);
      void servico.segmentoDaLoja(l.id).then((sg) => setSegmentos((x) => ({ ...x, [l.id]: sg }))).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servico, lojas]);

  const fichaDa = useCallback((l: Acesso): FichaCliente => ({ ...(fichas[l.id] ?? fichaNova(l.id, l.criado, cat, l.termosVersao)), emTeste: l.plano === 'teste' }), [fichas, cat]);
  const fichasAtivas = useMemo(() => (lojas ?? []).filter((l) => l.plano !== 'pausado').map(fichaDa), [lojas, fichaDa]);

  // salvou a ficha e a internet caiu antes de avisar a loja: ao abrir aqui de novo, termina o que faltou
  const conferidas = useRef(false);
  useEffect(() => {
    if (!lojas || !lidos.cat || !lidos.fichas || conferidas.current) return;
    conferidas.current = true;
    void (async () => {
      for (const l of lojas) {
        const f = fichas[l.id];
        if (f && lojaDesatualizada(l, { ...f, emTeste: l.plano === 'teste' }, cat)) await gravarFicha(f, fichas, undefined, true).catch(() => undefined);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lojas, lidos]);

  if (!email && fase === 'carregando') return <div className="page" aria-busy="true"><p className="muted">Abrindo…</p></div>;
  if (!email) return <Navigate to="/" replace />;
  if (!pode)
    return (
      <div className="om-restrito">
        <div className="om-restrito-card">
          <OrbiteiLogo />
          <h1>Administração do Orbitei</h1>
          <p>
            Você entrou com <strong>{email}</strong>, que não é da equipe Orbitei. Para abrir a administração, saia e entre com a conta da equipe.
          </p>
          <div className="om-restrito-acoes">
            <Button onClick={() => sair()}>Sair e entrar com outra conta</Button>
            <Button variant="secondary" onClick={() => navigate('/')}>
              Voltar para a minha loja
            </Button>
          </div>
        </div>
      </div>
    );

  /** A tela Planos das lojas acompanha os preços e as vagas daqui (só depois de salvos uma vez). */
  function publicarPlanos(c: CatalogoComercial, f: Record<string, FichaCliente>) {
    const p = c.atualizado ? planosParaLojas(c, Object.values(f)) : null;
    if (p) void servico?.salvarPlanosNaTela(p).catch(() => undefined);
    if (c.atualizado) void servico?.salvarCanais(canaisPublicos(c.canais)).catch(() => undefined);
  }
  /** O sistema da loja conta o prazo sozinho a partir do vencimento gravado aqui. */
  async function avisarVencimento(l: Acesso, f: FichaCliente, c: CatalogoComercial, mudouPlano = false) {
    const m = mensalidadeDaLoja(f, c);
    if (!servico || (!mudouPlano && JSON.stringify(m ?? null) === JSON.stringify(l.mensalidade ?? null))) return;
    // o link primeiro: se a internet cair aqui, salvar de novo repete tudo, e quem pagou nunca fica com o link parado
    const { mensalidade: _v, ...base } = l;
    await servico.prazoDoLink(l.id, linkPausaEm({ ...base, pacote: ehPacote(f.planoId) ? f.planoId : l.pacote, ...(m ? { mensalidade: m } : {}) }));
    await servico.mudarMensalidade(l.id, m);
    setLojas((t) => t?.map((x) => { if (x.id !== l.id) return x; const { mensalidade: _m, ...r } = x; return m ? { ...r, mensalidade: m } : r; }) ?? t);
  }
  async function salvarFicha(ficha: FichaCliente, aviso = 'Ficha salva.', plano?: Plano) {
    if (!servico) return;
    setSalvando(true);
    try {
      publicarPlanos(cat, await gravarFicha(ficha, fichas, plano));
      toast(aviso);
    } catch {
      toast('Não foi possível salvar. Confira a internet e tente de novo.', 'erro');
    } finally {
      setSalvando(false);
    }
  }
  /** Várias de uma vez (extrato). Devolve quantas foram: se a internet cair no meio, as que foram ficam. */
  async function salvarFichas(lista: FichaCliente[]): Promise<number> {
    if (!servico) return 0;
    setSalvando(true);
    let todas = fichas;
    let n = 0;
    try {
      for (const f of lista) {
        todas = await gravarFicha(f, todas);
        n++;
      }
    } catch {
      toast('A internet falhou no meio. Confira o extrato de novo: o que já teve baixa não repete.', 'erro');
    } finally {
      if (n) publicarPlanos(cat, todas);
      setSalvando(false);
    }
    return n;
  }
  async function gravarFicha(ficha: FichaCliente, antes: Record<string, FichaCliente>, planoNovo?: Plano, refazer = false): Promise<Record<string, FichaCliente>> {
      const { emTeste: _t, ...f } = ficha;
      const todas = { ...antes, [f.loja]: f };
      if (!servico) return antes;
      await servico.salvarFicha(f.loja, f);
      setFichas(todas);
      // o plano da ficha vale no sistema da loja; ficha com plano antigo não muda nada nela
      const l = lojas?.find((x) => x.id === f.loja);
      const pacote = f.planoId;
      // salvar só o cadastro ou um atendimento não dá plano a uma loja que nunca teve
      const pagou = f.pagamentos.length > (antes[f.loja]?.pagamentos.length ?? 0);
      const escolheu = !!l && (!!l.pacote || !!f.automatico || (planoNovo === 'ativo' && l.plano === 'teste') || pagou || pacote !== fichaDa(l).planoId);
      if (l && escolheu && ehPacote(pacote) && l.pacote !== pacote) {
        await servico.mudarPacote(l.id, pacote);
        setLojas((t) => t?.map((x) => (x.id === l.id ? { ...x, pacote } : x)) ?? t);
      }
      // pagou: a loja em teste vira assinante na hora, e a pausada volta
      let plano = planoNovo ?? l?.plano;
      if (l && ehPacote(pacote) && ((plano === 'teste' && f.pagamentos.length) || (!planoNovo && plano === 'pausado' && (pagou || refazer) && !f.saida))) {
        await servico.mudarPlano(l.id, 'ativo');
        setLojas((t) => comPlano(t ?? [], l.id, 'ativo'));
        plano = 'ativo';
      }
      if (l) await avisarVencimento({ ...l, plano: plano ?? l.plano }, { ...f, emTeste: plano === 'teste' }, cat, plano !== l.plano || !!planoNovo || refazer);
      return todas;
  }
  async function salvarCatalogo(c: CatalogoComercial) {
    if (!servico) return;
    setSalvando(true);
    try {
      const limpo = {
        ...c,
        planos: c.planos.map((p) => ({ ...p, nome: p.nome.trim() || 'Plano', itens: p.itens.map((x) => x.trim()).filter(Boolean) })),
        extras: c.extras.map((e) => ({ ...e, nome: e.nome.trim() || 'Pacote' })),
        atualizado: new Date().toISOString(),
      };
      await servico.salvarCatalogoComercial(limpo);
      setCat(limpo);
      publicarPlanos(limpo, fichas);
      for (const l of lojas ?? []) if (fichas[l.id]) await avisarVencimento(l, { ...fichas[l.id], emTeste: l.plano === 'teste' }, limpo);
      toast('Planos e pacotes salvos.');
    } catch {
      toast('Não foi possível salvar. Confira a internet e tente de novo.', 'erro');
    } finally {
      setSalvando(false);
    }
  }
  async function mudarSituacao(l: Acesso, novo: Plano) {
    if (!servico || novo === l.plano) return;
    const pausar = novo === 'pausado';
    const ok = await confirm({
      titulo: pausar ? `Pausar ${l.nome}?` : `Mudar a situação de ${l.nome}?`,
      mensagem: (
        <p>
          {l.nome} passa de <strong>{nomePlano(l.plano)}</strong> para <strong>{nomePlano(novo)}</strong>.
          {pausar ? ' O catálogo deixa de receber pedidos até a equipe Orbitei reativar.' : ''}
        </p>
      ),
      confirmar: pausar ? `Pausar ${l.nome}` : `Mudar para ${nomePlano(novo)}`,
      perigo: pausar,
    });
    if (!ok) return;
    setMudando(l.id);
    try {
      await servico.mudarPlano(l.id, novo);
      setLojas((ls) => comPlano(ls ?? [], l.id, novo));
      // saída da loja (cancelamento) entra no crescimento do mês
      const f = fichaDa(l);
      if (novo === 'pausado' && !f.saida) void salvarFicha({ ...f, saida: hoje }, `${l.nome}: pausada.`, novo);
      else if (novo !== 'pausado' && f.saida) void salvarFicha(f.pagamentos.length ? voltar(f, hoje) : contratar(voltar(f, hoje), hoje), `${l.nome}: voltou. O tempo parado não é cobrado.`, novo);
      // teste que acabou e contratou: a assinatura começa hoje, sem cobrar o que passou
      else if (l.plano === 'teste' && novo === 'ativo') {
        // sem isto a loja ficaria com tudo liberado e sem cobrança, para sempre
        const c = contratar(f, hoje);
        void salvarFicha(c, `${l.nome}: assinatura do ${cat.planos.find((p) => p.id === c.planoId)?.nome ?? 'plano'} ligada. ${c.automatico ? `Primeiro vencimento em ${diaBR(c.inicio)}.` : ''}`, 'ativo');
        return;
      }
      toast(`${l.nome}: ${nomePlano(novo)}.`);
    } catch {
      toast(`Não foi possível mudar ${l.nome}. Tente de novo.`, 'erro');
    } finally {
      setMudando('');
    }
  }
  /** Abre o WhatsApp do dono com a mensagem de cobrança pronta. */
  async function cobrar(l: Acesso) {
    if (!servico) return;
    const janela = window.open('', '_blank');
    try {
      const w = (await servico.contatoDaLoja(l.id)).replace(/\D/g, '');
      if (!w) {
        janela?.close();
        toast(`${l.nome} não tem WhatsApp em Minha loja. Cobre pelo e-mail ${l.dono}.`, 'erro');
        return;
      }
      const f = fichaDa(l);
      const st = situacao(f, hoje, cat);
      const vence = st.tipo === 'atrasado' || st.tipo === 'vence-logo' ? st.vence : st.tipo === 'em-dia' ? st.proximo : f.inicio;
      const texto = mensagemCobranca(l.nome, valorCobranca(f, cat), vence, st.tipo === 'atrasado' ? st.dias : 0, { anual: f.ciclo === 'anual', meses: st.tipo === 'atrasado' ? st.meses : 1 });
      const url = linkZapTexto(w.length <= 11 ? '55' + w : w, texto);
      if (janela) janela.location.href = url;
      else window.location.href = url;
    } catch {
      janela?.close();
      toast(`Não foi possível ler o WhatsApp de ${l.nome}. A loja pode ter desligado o acesso do suporte.`, 'erro');
    }
  }

  function salvarErros(loja: string, l: ErroLoja[]) {
    const antes = erros;
    setErros({ ...erros, [loja]: l });
    servico?.salvarErros(loja, l).catch(() => {
      setErros(antes);
      toast('Não foi possível salvar. Confira a internet e tente de novo.', 'erro');
    });
  }
  function entrar(l: Acesso) {
    // o dono desligou o suporte: não entra (a nuvem também recusaria)
    if (!suporteLigado(l) && !l.equipe.includes(email)) return toast(`${l.nome} desligou o acesso do suporte. Peça ao dono para ligar em Equipe.`, 'erro');
    anotar({ o: 'Entrou na loja', l: l.id });
    abrirLoja(l);
    toast(`Abrindo ${l.nome}.`, 'info');
    navigate('/');
  }
  function pagar(l: Acesso) {
    const antes = fichaDa(l);
    const mes = mesAPagar(prontaParaPagar(antes, hoje), hoje, cat);
    void salvarFicha(receber(antes, cat, hoje), `${l.nome}: pagamento de ${mesBR(mes)} registrado.`);
  }

  if (!servico) return <div className="page" aria-busy="true"><p className="muted">Abrindo…</p></div>;
  const ctx: Ctx = { lojas, erro, carregar, cat, fichaDa, fichasAtivas, visitas, hoje, salvando, mudando, salvarFicha, salvarFichas, mudarSituacao, entrar, pagar, aberta: fase === 'conectado' ? aberta?.id : undefined, uso, erros, cadastros, salvarErros, servico, avisar: (t, tom) => toast(t, tom), fichas, cobrar, segmentos, lojaExcluida: (id) => setLojas((ls) => (ls ?? []).filter((l) => l.id !== id)), mudouSegmento: (id, sg, fn) => { setSegmentos((x) => ({ ...x, [id]: sg })); setLojas((ls) => (ls ?? []).map((l) => (l.id === id ? { ...l, funcoes: fn } : l))); } };
  const partes = (nome || email.split('@')[0]).split(/[\s._-]+/).filter(Boolean);
  const primeiro = partes.find((x) => x.length > 2) ?? partes[0] ?? '';
  const Primeiro = primeiro.charAt(0).toUpperCase() + primeiro.slice(1);

  return (
    <div className="om-shell" style={varsAdmin(marca) as CSSProperties}>
      <aside className="om-lado" aria-label="Administração do Orbitei">
        <NavLink to="/admin" end className="om-marca" aria-label="Administração do Orbitei">
          <OrbiteiLogo />
          <span>Administração</span>
        </NavLink>
        <nav className="om-nav">
          {MENU.map((m) => (
            <NavLink key={m.to} to={`/admin${m.to ? `/${m.to}` : ''}`} end={!m.to} className={({ isActive }) => `om-nav-item ${isActive ? 'on' : ''}`}>
              <Icon name={m.icon} />
              <span>{m.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="om-lado-fim">
          {aberta && fase === 'conectado' && (
            <NavLink to="/" className="om-nav-item om-voltar">
              <Icon name="store" />
              <span>Voltar para {aberta.nome}</span>
            </NavLink>
          )}
          <div className="om-eu">
            <span className="om-eu-ini" aria-hidden="true">{Primeiro.slice(0, 1)}</span>
            <span className="om-eu-txt">
              <strong>{Primeiro}</strong>
              <small title={email}>{email}</small>
            </span>
            <button type="button" className="om-sair" onClick={() => sair()} title="Sair desta conta">
              <Icon name="logout" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="om-main" id="conteudo">
        {aba === '' && <VisaoGeral ctx={ctx} primeiro={Primeiro} />}
        {aba === 'lojas' && (pathname.split('/')[3] ? <UmCliente ctx={ctx} id={pathname.split('/')[3]} parte={pathname.split('/')[4]} /> : <Lojas ctx={ctx} />)}
        {aba === 'pagamentos' && <Pagamentos ctx={ctx} />}
        {aba === 'lembretes' && (
          <section className="om-pagina">
            <Topo titulo="Lembretes" sub="Arraste cada bloquinho para a camada certa. No celular, use as setas. Clique no texto para editar." />
            <QuadroLembretes servico={servico} avisar={avisarLem} />
          </section>
        )}
        {aba === 'marca' && (
          <section className="om-pagina">
            <Topo titulo="Cores do Orbitei" sub="Mude as cores do sistema como as lojas mudam as delas." />
            <MarcaEditor key={JSON.stringify(marca)} atual={marca} servico={servico} avisar={(t, tom) => toast(t, tom)} aoSalvar={setMarca} />
          </section>
        )}
        {aba === 'acesso' && (
          <section className="om-pagina">
            <Topo titulo="Acesso e senhas" sub="Ajude alguém que esqueceu a senha ou perdeu o acesso. A senha nunca passa por você." />
            <AcessoSenhas lojas={lojas} servico={servico} avisar={(t, tom) => toast(t, tom)} />
            <RegistroAdmin lojas={lojas} servico={servico} />
          </section>
        )}
        {aba === 'avisos' && (
          <section className="om-pagina">
            <Topo titulo="Avisos às lojas" sub="Uma mensagem que aparece no topo do sistema de todas as lojas: novidade, manutenção ou aviso importante." />
            <AvisosEditor servico={servico} avisar={(t, tom) => toast(t, tom)} />
          </section>
        )}
        {aba === 'planos' && (
          <section className="om-pagina">
            <Topo titulo="Planos e pacotes" sub="Preços e o que vem em cada plano. Mudou aqui, muda a mensalidade das lojas (menos as com valor combinado)." />
            <PlanosEditor key={cat.atualizado ?? 'padrao'} cat={cat} salvar={salvarCatalogo} salvando={salvando} />
          </section>
        )}
      </main>
    </div>
  );
}

function Topo({ titulo, sub }: { titulo: string; sub?: ReactNode }) {
  return (
    <header className="om-topo">
      <h1>{titulo}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Carregando({ ctx }: { ctx: Ctx }) {
  if (ctx.erro)
    return (
      <Notice tone="bad">
        {ctx.erro}{' '}
        <button type="button" className="link-btn" onClick={ctx.carregar}>
          Tentar de novo
        </button>
      </Notice>
    );
  return (
    <div className="om-esqueleto" aria-busy="true" aria-label="Trazendo as lojas">
      <span />
      <span />
      <span />
    </div>
  );
}

// ----------------------------------------------------------------------- visão geral

function VisaoGeral({ ctx, primeiro }: { ctx: Ctx; primeiro: string }) {
  const { lojas, cat, fichasAtivas, hoje, visitas } = ctx;
  // o que uma loja pausada já pagou continua no passado; ela só deixa de contar daqui para a frente
  const todas = useMemo(() => (lojas ?? []).map((l) => { const f = ctx.fichaDa(l); return l.plano === 'pausado' && !f.saida ? { ...f, saida: hoje } : f; }), [lojas, ctx.fichaDa, hoje]);
  const serie = useMemo(() => serieMeses(todas, cat, hoje, 6), [todas, cat, hoje]);
  const resumo = useMemo(() => resumoMes(fichasAtivas, cat, hoje), [fichasAtivas, cat, hoje]);
  const vence = useMemo(() => vencendo(fichasAtivas, hoje, cat, 7), [fichasAtivas, hoje, cat]);
  const data = new Date(`${hoje}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const sub = `${data.charAt(0).toUpperCase()}${data.slice(1)}. Assim está o Orbitei este mês.`;
  if (!lojas)
    return (
      <section className="om-pagina">
        <Topo titulo={`Olá, ${primeiro}`} sub={sub} />
        <Carregando ctx={ctx} />
      </section>
    );

  const agora = serie[serie.length - 1], antes = serie[serie.length - 2];
  const cres = crescimento(lojas, ctx.fichas, cat, hoje);
  const conta = contarPlanos(lojas);
  const novas = lojas.filter((l) => (l.criado ?? '').slice(0, 7) === hoje.slice(0, 7)).length;
  const emDia = resumo.conta['em-dia'] + resumo.conta['vence-logo'];
  const cobraveis = emDia + resumo.conta.atrasado;
  const pctEmDia = cobraveis ? Math.round((emDia / cobraveis) * 100) : null;
  const atrasadas = lojas
    .filter((l) => l.plano !== 'pausado')
    .map((l) => ({ l, s: situacao(ctx.fichaDa(l), hoje, cat) }))
    .filter((x) => x.s.tipo === 'atrasado');
  const nomeDe = (id: string) => lojas.find((l) => l.id === id)?.nome ?? id;
  const frias = lojas
    .filter((l) => l.plano !== 'pausado' && suporteLigado(l) && ctx.uso[l.id])
    .map((l) => ({ l, s: saude(ctx.uso[l.id].ultimo, hoje) }))
    .filter((x) => (x.s.tipo === 'parada' || x.s.tipo === 'esfriando' || x.s.tipo === 'nova') && !atrasadas.some((a) => a.l.id === x.l.id))
    .sort((a, b) => (b.s.dias ?? 999) - (a.s.dias ?? 999));
  const topVisitas = lojas.map((l) => ({ l, v: visitas[l.id] ?? 0 })).sort((a, b) => b.v - a.v).slice(0, 5);
  const maxV = Math.max(1, ...topVisitas.map((x) => x.v));

  return (
    <section className="om-pagina">
      <Topo titulo={`Olá, ${primeiro}`} sub={sub} />

      <div className="om-kpis">
        <Kpi rotulo="A receber no mês" valor={reais(agora.previsto)} delta={variacao(agora.previsto, antes.previsto)} nota="o que vence neste mês" destaque />
        <Kpi rotulo="Entrou no mês" valor={reais(agora.recebido)} delta={variacao(agora.recebido, antes.recebido)} nota="pela data do pagamento" />
        <Kpi rotulo="Lojas ativas" valor={String(conta.ativo + conta.atrasado)} nota={`${conta.teste} em teste${resumo.conta.decidir ? ` (${resumo.conta.decidir} sem decidir)` : ''}${novas ? ` · ${novas} nova${novas > 1 ? 's' : ''} no mês` : ''}`} />
        <Kpi rotulo="Atrasadas" valor={String(resumo.conta.atrasado)} nota={resumo.conta.atrasado ? 'veja quem em Pagamentos' : 'ninguém atrasado'} alerta={resumo.conta.atrasado > 0} />
      </div>

      <div className="om-grade">
        <article className="om-card om-card-largo">
          <header className="om-card-topo">
            <h2>A receber e o que entrou</h2>
            <span className="om-legenda">
              <i className="om-sw om-sw-prev" /> A receber <i className="om-sw om-sw-rec" /> Entrou
            </span>
          </header>
          <GraficoMeses serie={serie} />
        </article>

        <article className="om-card">
          <header className="om-card-topo">
            <h2>Pagando em dia</h2>
          </header>
          <Anel pct={pctEmDia} />
          <ul className="om-anel-leg">
            <li><i className="om-sw om-sw-rec" /> Em dia <strong>{emDia}</strong></li>
            <li><i className="om-sw om-sw-atr" /> Atrasadas <strong>{resumo.conta.atrasado}</strong></li>
            <li><i className="om-sw om-sw-prev" /> Em teste <strong>{resumo.conta.teste}</strong></li>
          </ul>
        </article>

        <article className="om-card">
          <header className="om-card-topo">
            <h2>Entradas e saídas</h2>
            <span className="om-legenda">este mês</span>
          </header>
          <dl className="om-cresc">
            <div><dt>Lojas novas</dt><dd>{cres.entraram}</dd></div>
            <div><dt>Viraram pagantes</dt><dd>{cres.viraramClientes}</dd></div>
            <div><dt>Saíram</dt><dd className={cres.sairam ? 'ruim' : ''}>{cres.sairam}</dd></div>
            <div><dt>Cancelamento</dt><dd>{cres.churn == null ? '—' : `${String(cres.churn).replace('.', ',')}%`}</dd></div>
          </dl>
          <div className="om-mrr" role="img" aria-label={`Receita do mês: ${formatBRL(cres.mrrAntigo)} de lojas antigas, ${formatBRL(cres.mrrNovo)} de novas, ${formatBRL(cres.mrrPerdido)} perdidos`}>
            <span className="om-mrr-antigo" style={{ flexGrow: cres.mrrAntigo || 0.0001 }} />
            <span className="om-mrr-novo" style={{ flexGrow: cres.mrrNovo }} />
            <span className="om-mrr-perdido" style={{ flexGrow: cres.mrrPerdido }} />
          </div>
          <ul className="om-anel-leg">
            <li><i className="om-sw om-sw-rec" /> Lojas antigas <strong>{reais(cres.mrrAntigo)}</strong></li>
            <li><i className="om-sw om-sw-novo" /> Novas pagantes <strong>{reais(cres.mrrNovo)}</strong></li>
            <li><i className="om-sw om-sw-atr" /> Perdido <strong>{reais(cres.mrrPerdido)}</strong></li>
          </ul>
        </article>

        <article className="om-card om-card-largo">
          <header className="om-card-topo">
            <h2>Precisa de você</h2>
            <NavLink to="/admin/pagamentos" className="om-link">Pagamentos</NavLink>
          </header>
          {atrasadas.length === 0 && vence.length === 0 && frias.length === 0 ? (
            <p className="om-vazio">Tudo em dia: ninguém para cobrar e todas as lojas usando.</p>
          ) : (
            <ul className="om-acao-lista">
              {atrasadas.map(({ l, s }) => (
                <li key={l.id}>
                  <IniLoja id={l.id} nome={l.nome} />
                  <span className="om-acao-txt">
                    <strong>{l.nome}</strong>
                    <small>{reais(mensalidade(ctx.fichaDa(l), cat))}/mês</small>
                  </span>
                  <SeloPagamento s={s} />
                </li>
              ))}
              {frias.map(({ l, s: sa }) => (
                <li key={`uso-${l.id}`}>
                  <IniLoja id={l.id} nome={l.nome} />
                  <span className="om-acao-txt">
                    <strong>{l.nome}</strong>
                    <small>{sa.tipo === 'nova' ? 'ainda não usou o sistema: ajude a começar' : 'sem usar o sistema: vale uma ligação'}</small>
                  </span>
                  <SeloSaude ultimo={ctx.uso[l.id].ultimo} hoje={hoje} />
                </li>
              ))}
              {vence.map((v) => (
                <li key={v.ficha.loja}>
                  <IniLoja id={v.ficha.loja} nome={nomeDe(v.ficha.loja)} />
                  <span className="om-acao-txt">
                    <strong>{nomeDe(v.ficha.loja)}</strong>
                    <small>vence {diaBR(v.vence).slice(0, 5)} · {reais(mensalidade(v.ficha, cat))}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="om-card om-card-cheio">
          <header className="om-card-topo">
            <h2>Visitas nos catálogos</h2>
            <span className="om-legenda">{MESES_CURTOS[Number(hoje.slice(5, 7)) - 1]} até hoje</span>
          </header>
          {topVisitas.every((x) => !x.v) ? (
            <p className="om-vazio">As visitas aparecem aqui quando os clientes abrirem os catálogos.</p>
          ) : (
            <ul className="om-barras">
              {topVisitas.map(({ l, v }) => (
                <li key={l.id}>
                  <span className="om-barras-nome">{l.nome}</span>
                  <span className="om-barras-trilho">
                    <span style={{ width: `${(v / maxV) * 100}%` }} />
                  </span>
                  <strong>{v}</strong>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}

function Kpi({ rotulo, valor, delta, nota, alerta, destaque }: { rotulo: string; valor: string; delta?: number | null; nota?: string; alerta?: boolean; destaque?: boolean }) {
  return (
    <div className={`om-kpi ${alerta ? 'alerta' : ''} ${destaque ? 'destaque' : ''}`}>
      <span className="om-kpi-rot">{rotulo}</span>
      <strong className="om-kpi-num">{valor}</strong>
      <span className="om-kpi-nota">
        {delta != null && (
          <b className={delta >= 0 ? 'sobe' : 'desce'}>
            {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%
          </b>
        )}
        {nota}
      </span>
    </div>
  );
}

/** Barras lado a lado por mês, com dica ao passar o dedo ou o mouse. Mês atual destacado. */
function GraficoMeses({ serie }: { serie: { mes: string; previsto: number; recebido: number }[] }) {
  const [sel, setSel] = useState<number | null>(null);
  // a largura do desenho segue a da tela: as letras ficam sempre do mesmo tamanho
  const caixa = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 236, base = 200, topo = 12, esq = 56;
  const max = Math.max(10000, ...serie.flatMap((s) => [s.previsto, s.recebido]));
  const passo = niceStep(max / 4);
  const teto = Math.ceil(max / passo) * passo;
  const y = (v: number) => base - (v / teto) * (base - topo);
  const larg = (W - esq) / serie.length;
  const bw = Math.min(24, larg * 0.26);
  const i = sel ?? serie.length - 1;
  const s = serie[i];
  return (
    <div className="om-graf" ref={caixa}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Previsto e recebido nos últimos 6 meses" onMouseLeave={() => setSel(null)}>
        {Array.from({ length: Math.round(teto / passo) + 1 }, (_, k) => passo * k).map((v) => (
          <g key={v}>
            <line x1={esq} x2={W} y1={y(v)} y2={y(v)} className="om-graf-grade" />
            <text x={esq - 8} y={y(v)} className="om-graf-eixo" textAnchor="end" dominantBaseline="middle">
              {v >= 100000 ? `R$ ${(v / 100000).toLocaleString('pt-BR')} mil` : `R$ ${Math.round(v / 100)}`}
            </text>
          </g>
        ))}
        {serie.map((m, k) => {
          const cx = esq + larg * k + larg / 2;
          const atual = k === serie.length - 1;
          return (
            <g key={m.mes} className="om-graf-mesg" onMouseEnter={() => setSel(k)} onFocus={() => setSel(k)} onClick={() => setSel(k)} tabIndex={0} aria-label={`${mesBR(m.mes)}: previsto ${formatBRL(m.previsto)}, recebido ${formatBRL(m.recebido)}`}>
              <rect x={cx - larg / 2 + 4} y={topo} width={larg - 8} height={base - topo + 28} rx={8} className={`om-graf-alvo ${k === i && sel != null ? 'on' : ''}`} />
              <rect x={cx - bw - 1} y={y(m.previsto)} width={bw} height={Math.max(0, base - y(m.previsto))} rx={4} className="om-graf-prev" />
              <rect x={cx + 1} y={y(m.recebido)} width={bw} height={Math.max(0, base - y(m.recebido))} rx={4} className={`om-graf-rec ${atual ? 'atual' : ''}`} />
              <text x={cx} y={base + 20} textAnchor="middle" className={`om-graf-mes ${atual ? 'atual' : ''}`}>
                {MESES_CURTOS[Number(m.mes.slice(5, 7)) - 1]}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="om-graf-dica" aria-live="polite">
        <strong>{mesBR(s.mes)}</strong>
        <span>a receber {formatBRL(s.previsto)}</span>
        <span>entrou {formatBRL(s.recebido)}</span>
      </p>
    </div>
  );
}
function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function Anel({ pct }: { pct: number | null }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="om-anel">
      <svg viewBox="0 0 132 132" role="img" aria-label={pct == null ? 'Ninguém cobrado ainda' : `${pct}% pagando em dia`}>
        <circle cx="66" cy="66" r={r} className="om-anel-fundo" />
        {pct != null && pct > 0 && <circle cx="66" cy="66" r={r} className="om-anel-valor" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 66 66)" />}
      </svg>
      <span className="om-anel-num">{pct == null ? '—' : `${pct}%`}</span>
    </div>
  );
}

// ----------------------------------------------------------------------- lojas

/**
 * Excluir uma loja para sempre (ex.: loja duplicada). Baixa antes uma cópia com tudo dela no computador,
 * e só exclui depois de digitar o link da loja. A loja aberta agora não pode ser excluída.
 */
function ExcluirLoja({ loja, ctx }: { loja: Acesso; ctx: Ctx }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [tentou, setTentou] = useState(false);
  const [andamento, setAndamento] = useState('');
  const confere = texto.trim().toLowerCase() === loja.id;
  const abertaAgora = ctx.aberta === loja.id;
  async function excluir() {
    setTentou(true);
    if (!confere || andamento) return;
    try {
      setAndamento('Lendo tudo da loja para a cópia…');
      const docs = await ctx.servico.copiaDaLoja(loja.id);
      downloadBlob(new Blob([JSON.stringify({ loja: loja.id, nome: loja.nome, quando: new Date().toISOString(), docs }, null, 1)], { type: 'application/json' }), `copia-${loja.id}-${ctx.hoje}.json`, 'application/json');
      await ctx.servico.excluirLoja(loja.id, docs, (feitos, total) => setAndamento(`Excluindo… ${feitos} de ${total}`));
      ctx.avisar(`${loja.nome} foi excluída. A cópia ficou nos seus downloads.`);
      ctx.lojaExcluida(loja.id);
    } catch (e) {
      const code = String((e as { code?: string })?.code ?? '');
      setAndamento('');
      ctx.avisar(code === 'permission-denied' ? `${loja.nome} desligou o acesso do suporte: só dá para excluir com o acesso ligado.` : `Não foi possível excluir ${loja.nome}. Confira a internet e tente de novo; o que já saiu não volta, mas a loja continua na lista para terminar.`, 'erro');
    }
  }
  if (!aberto)
    return (
      <div className="om-excluir">
        <button type="button" className="om-excluir-abrir" onClick={() => setAberto(true)}>
          <Icon name="trash" /> Excluir loja…
        </button>
      </div>
    );
  return (
    <div className="om-excluir aberto" role="group" aria-label={`Excluir ${loja.nome}`}>
      <h3>Excluir {loja.nome} para sempre</h3>
      {abertaAgora ? (
        <p>Esta é a loja aberta agora. Troque de loja antes de excluir.</p>
      ) : !suporteLigado(loja) ? (
        <p>{loja.nome} desligou o acesso do suporte em Equipe. Só dá para excluir com o acesso ligado.</p>
      ) : (
        <>
          <p>
            Saem produtos, vendas, clientes, pedidos, catálogo e a equipe perde o acesso. O link <strong>{loja.id}</strong> fica livre de novo. Antes de excluir, o Orbitei baixa uma cópia com tudo dela no seu computador.
          </p>
          <label className="om-excluir-campo">
            Para confirmar, digite o link da loja: <strong>{loja.id}</strong>
            <input value={texto} onChange={(e) => { setTexto(e.target.value); setTentou(false); }} autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={!!andamento} />
          </label>
          {tentou && !confere && <p className="om-excluir-erro" role="alert">O link digitado não confere. Digite exatamente {loja.id}.</p>}
          {andamento && <p role="status">{andamento}</p>}
        </>
      )}
      <div className="om-excluir-bts">
        {!abertaAgora && suporteLigado(loja) && (
          <Button variant="danger" icon="trash" onClick={() => void excluir()} disabled={!!andamento}>
            Baixar cópia e excluir
          </Button>
        )}
        <Button variant="secondary" onClick={() => { setAberto(false); setTexto(''); setTentou(false); }} disabled={!!andamento}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

type ClienteNaLista = Cliente & { avisos: Atencao[] };
/** Junta o que se sabe de cada cliente e o que precisa de você. */
function useClientes(ctx: Ctx): ClienteNaLista[] {
  const { lojas, fichaDa, cat, hoje, uso, erros, cadastros } = ctx;
  return useMemo(() => {
    const agora = Date.now();
    const doDono = new Map<string, Acesso[]>();
    for (const l of lojas ?? []) doDono.set(l.dono, [...(doDono.get(l.dono) ?? []), l]);
    return (lojas ?? []).map((loja) => {
      const c: Cliente = { loja, ficha: fichaDa(loja), cadastro: cadastros[loja.id] };
      const u = suporteLigado(loja) ? uso[loja.id] : undefined;
      const s = u && saude(u.ultimo, hoje);
      const avisos = atencao({
        cliente: c,
        pagamento: situacao(c.ficha, hoje, cat),
        parada: situacaoDoPlano(loja).fase === 'parado',
        uso: u && s ? { saude: s.tipo, dias: s.dias, produtos: u.produtos } : undefined,
        erros: erros[loja.id] ?? [],
        irmas: (doDono.get(loja.dono) ?? []).filter((x) => x.id !== loja.id).map((x) => x.nome),
        agora,
      });
      return { ...c, avisos };
    });
  }, [lojas, fichaDa, cat, hoje, uso, erros, cadastros]);
}
const POR_VEZ = 30;
const grave = (c: ClienteNaLista) => (c.avisos[0]?.tom === 'bad' ? 1 : 0);

function Lojas({ ctx }: { ctx: Ctx }) {
  const { lojas, cat, hoje } = ctx;
  const [busca, setBusca] = useState('');
  const [plano, setPlano] = useState<FiltroPlano | 'precisa'>('todos');
  const [quantas, setQuantas] = useState(POR_VEZ);
  const clientes = useClientes(ctx);
  const conta = useMemo(() => contarPlanos(lojas ?? []), [lojas]);
  const paradas = (lojas ?? []).filter((l) => l.plano === 'teste' && situacaoDoPlano(l).fase === 'parado').length;
  const visiveis = useMemo(() => buscarClientes(clientes, busca).filter((c) => plano === 'todos' || (plano === 'precisa' ? precisa(c.avisos) : c.loja.plano === plano)).sort((a, b) => (plano === 'precisa' && !busca ? grave(b) - grave(a) : 0)), [clientes, busca, plano]);
  const mostra = visiveis.slice(0, quantas);
  function exportar() {
    const linhas = (lojas ?? []).map((l) => {
      const f = ctx.fichaDa(l);
      const st = situacao(f, hoje, cat);
      const c: Cliente = { loja: l, ficha: f, cadastro: ctx.cadastros[l.id] };
      return {
        Código: codigoBR(l.codigo),
        Loja: l.nome,
        Responsável: f.responsavel ?? '',
        'CPF ou CNPJ': documentoBR(documentoDe(c)),
        WhatsApp: telefoneDe(c),
        Cidade: f.cidade ?? '',
        Link: SITE + l.id,
        Dono: l.dono,
        Situação: nomePlano(l.plano),
        Plano: cat.planos.find((p) => p.id === f.planoId)?.nome ?? '',
        'Mensalidade (R$)': (mensalidade(f, cat) / 100).toFixed(2).replace('.', ','),
        'Vence dia': f.vencimento,
        Pagamento: pausadaSemDever(l, f) ? 'Pausada' : st.tipo === 'atrasado' ? `Atrasada ${st.dias} dias` : st.tipo === 'em-dia' ? 'Em dia' : st.tipo === 'vence-logo' ? 'Vence logo' : lojaLivre(l) && (st.tipo === 'decidir' || st.tipo === 'teste') ? 'Liberada' : st.tipo === 'decidir' ? 'Teste acabou' : 'Em teste',
        'Visitas no mês': ctx.visitas[l.id] ?? 0,
        'Último uso': ctx.uso[l.id]?.ultimo?.slice(0, 10).split('-').reverse().join('/') ?? '',
        Produtos: ctx.uso[l.id]?.produtos ?? '',
        'Criada em': diaBR((l.criado ?? '').slice(0, 10)),
      };
    });
    downloadBlob(new Blob([csvLojas(linhas)], { type: 'text/csv;charset=utf-8' }), `clientes-orbitei-${hoje}.csv`, 'text/csv');
  }
  const chips = [['todos', 'Todos', conta.total], ['precisa', 'Precisam de você', clientes.filter((c) => precisa(c.avisos)).length], ...PLANOS.map((p) => [p.id, p.grupo, conta[p.id]])] as [FiltroPlano | 'precisa', string, number][];
  return (
    <section className="om-pagina">
      <Topo titulo="Clientes" sub={`Abra um cliente para ver os números, os erros, o cadastro e a cobrança.${paradas ? ` Teste terminado sem escolher plano: ${paradas}.` : ''}`} />
      <div className="om-filtros">
        <label className="om-busca">
          <Icon name="search" />
          <span className="sr-only">Buscar cliente</span>
          <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setQuantas(POR_VEZ); }} placeholder="Nome, CNPJ, CPF, código, e-mail ou telefone" />
        </label>
        <div className="om-ferramentas">
          <button type="button" className="om-icone" onClick={() => exportar()}>
            <Icon name="download" /> <span>Baixar planilha</span>
          </button>
          <a className="om-icone" href={`${import.meta.env.BASE_URL}cardapio/?demo=restaurante`} target="_blank" rel="noopener noreferrer">
            <Icon name="externo" /> <span>Cardápio de exemplo</span>
          </a>
        </div>
        <div className="om-chips" role="group" aria-label="Filtrar por situação">
          {chips.map(([id, r, n]) => (
            <button key={id} type="button" className={`om-chip ${plano === id ? 'on' : ''}`} aria-pressed={plano === id} onClick={() => setPlano(id)}>
              {r} <span>{n}</span>
            </button>
          ))}
        </div>
      </div>
      {!lojas ? (
        <Carregando ctx={ctx} />
      ) : visiveis.length === 0 ? (
        <Empty icon="search" titulo="Nenhum cliente encontrado" acoes={<Button variant="secondary" onClick={() => { setBusca(''); setPlano('todos'); }}>Limpar busca</Button>}>
          {busca ? 'Nada com esse nome, CNPJ, CPF, código, e-mail ou telefone.' : 'Nenhum cliente nesta situação.'}
        </Empty>
      ) : (
        <div className="om-tabela" role="table" aria-label="Clientes">
          <div className="om-linha om-cab" role="row">
            <span role="columnheader">Cliente</span>
            <span role="columnheader">Plano</span>
            <span role="columnheader">Pagamento</span>
            <span role="columnheader">Uso do sistema</span>
            <span role="columnheader">Precisa de você</span>
            <span role="columnheader"><span className="sr-only">Ações</span></span>
          </div>
          {mostra.map(({ loja: l, ficha: f, avisos }) => {
            const aqui = ctx.aberta === l.id;
            const serio = avisos.filter((x) => x.tom !== 'info');
            return (
              <div key={l.id} className="om-linha-bloco">
                <div className="om-linha" role="row">
                  <span className="om-loja" role="cell">
                    <IniLoja id={l.id} nome={l.nome} />
                    <span>
                      <NavLink to={`/admin/lojas/${l.id}`} className="omc-abre"><strong>{l.nome}</strong></NavLink>
                      <small>
                        {[codigoBR(l.codigo), documentoBR(documentoDe({ loja: l, ficha: f, cadastro: ctx.cadastros[l.id] })), l.id, aqui && 'aberta agora'].filter(Boolean).join(' · ')}
                      </small>
                    </span>
                  </span>
                  <span role="cell" data-rotulo="Plano">
                    {cat.planos.find((p) => p.id === f.planoId)?.nome ?? '—'}
                    <small className="om-sub">{reais(mensalidade(f, cat))}/mês · dia {f.vencimento}</small>
                  </span>
                  <span role="cell" data-rotulo="Pagamento">
                    <SeloPagamento s={situacao(f, hoje, cat)} auto={f.automatico} livre={lojaLivre(l)} pausada={pausadaSemDever(l, f)} />
                  </span>
                  <span role="cell" data-rotulo="Uso do sistema">
                    {suporteLigado(l) ? <SeloSaude ultimo={ctx.uso[l.id]?.ultimo} hoje={hoje} /> : <span className="om-sub">acesso não liberado</span>}
                  </span>
                  <span role="cell" data-rotulo="Precisa de você" className="omc-falta">
                    {serio.length ? <><b className={serio[0].tom}>{serio[0].texto}</b>{serio.length > 1 && <small className="om-sub">e mais {serio.length - 1}</small>}</> : <span className="om-sub">nada agora</span>}
                  </span>
                  <span role="cell" className="om-acoes">
                    <NavLink className="om-icone" to={`/admin/lojas/${l.id}`}>
                      <Icon name="chart" /> <span>Abrir</span>
                    </NavLink>
                    <a className="om-icone" href={linkCatalogo(window.location.href, l.id)} target="_blank" rel="noopener noreferrer" title="Abrir cardápio (outra aba)">
                      <Icon name="externo" /> <span className="sr-only">Abrir cardápio de {l.nome} (outra aba)</span>
                    </a>
                    <button type="button" className="om-icone" onClick={() => ctx.entrar(l)}>
                      <Icon name="store" /> <span>Entrar</span>
                    </button>
                  </span>
                </div>
              </div>
            );
          })}
          {visiveis.length > mostra.length && (
            <div className="omc-mais"><Button variant="secondary" onClick={() => setQuantas((n) => n + POR_VEZ)}>Mostrar mais ({visiveis.length - mostra.length})</Button></div>
          )}
        </div>
      )}
    </section>
  );
}

/** Um cliente só, aberto pela lista ou pelo endereço. */
function UmCliente({ ctx, id, parte }: { ctx: Ctx; id: string; parte?: string }) {
  const clientes = useClientes(ctx);
  const c = clientes.find((x) => x.loja.id === id);
  if (!ctx.lojas) return <section className="om-pagina"><Topo titulo="Cliente" /><Carregando ctx={ctx} /></section>;
  if (!c)
    return (
      <section className="om-pagina">
        <Empty icon="search" titulo="Cliente não encontrado" acoes={<NavLink to="/admin/lojas" className="om-link">Ver todos os clientes</NavLink>}>O link mudou ou a loja foi excluída.</Empty>
      </section>
    );
  const l = c.loja;
  const tom = PLANOS.find((p) => p.id === l.plano)?.tom ?? 'neutral';
  return (
    <PaginaCliente
      key={id}
      cliente={c}
      cat={ctx.cat}
      hoje={ctx.hoje}
      avisos={c.avisos}
      erros={ctx.erros[id] ?? []}
      uso={ctx.uso[id]}
      segmento={ctx.segmentos[id] ?? ''}
      parte={ehParte(parte) ? parte : 'resumo'}
      salvando={ctx.salvando}
      fundadores={fundadoresUsados(Object.values(ctx.fichas).filter((x) => x.loja !== id))}
      servico={ctx.servico}
      logo={<IniLoja id={id} nome={l.nome} />}
      situacaoSelect={
        <select className={`om-sit om-sit-${tom}`} value={l.plano} disabled={ctx.mudando === id} aria-label={`Situação de ${l.nome}`} onChange={(e) => ctx.mudarSituacao(l, e.target.value as Plano)}>
          {PLANOS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      }
      excluir={<ExcluirLoja loja={l} ctx={ctx} />}
      salvarFicha={ctx.salvarFicha}
      salvarErros={(x) => ctx.salvarErros(id, x)}
      mudouSegmento={(sg, fn) => ctx.mudouSegmento(id, sg, fn)}
      entrar={() => ctx.entrar(l)}
      avisar={ctx.avisar}
    />
  );
}

// ----------------------------------------------------------------------- pagamentos

function Pagamentos({ ctx }: { ctx: Ctx }) {
  const { lojas, cat, hoje } = ctx;
  if (!lojas)
    return (
      <section className="om-pagina">
        <Topo titulo="Pagamentos" />
        <Carregando ctx={ctx} />
      </section>
    );
  const itens = lojas.filter((l) => l.plano !== 'pausado').map((l) => {
    const f = ctx.fichaDa(l);
    return { l, f, s: situacao(f, hoje, cat) };
  });
  const diasAtraso = (x: (typeof itens)[number]) => (x.s.tipo === 'atrasado' ? x.s.dias : 0);
  const grupos = [
    { id: 'atr', titulo: 'Atrasadas', nota: `O sistema avisa sozinho. Com ${DIAS_LEVE} dias fecha as vantagens, com ${DIAS_ESSENCIAL} fica no essencial, com ${DIAS_PAUSA} o link pausa.`, lista: itens.filter((x) => x.s.tipo === 'atrasado').sort((a, b) => diasAtraso(b) - diasAtraso(a)) },
    { id: 'logo', titulo: 'Vencem logo', nota: 'Nos próximos 3 dias.', lista: itens.filter((x) => x.s.tipo === 'vence-logo') },
    { id: 'dia', titulo: 'Em dia', nota: 'Já pagaram o mês.', lista: itens.filter((x) => x.s.tipo === 'em-dia') },
    { id: 'decidir', titulo: 'Teste acabou', nota: 'Falta a loja decidir. Não conta como receita nem atraso.', lista: itens.filter((x) => x.s.tipo === 'decidir' && !lojaLivre(x.l)) },
    { id: 'teste', titulo: 'Em teste', nota: 'Ainda não cobradas.', lista: itens.filter((x) => x.s.tipo === 'teste' && !lojaLivre(x.l)) },
    { id: 'livre', titulo: 'Liberadas, sem cobrança', nota: 'São de antes dos planos: usam tudo e não pausam. Para cobrar, abra a loja e vá em Plano e cobrança.', lista: itens.filter((x) => (x.s.tipo === 'decidir' || x.s.tipo === 'teste') && lojaLivre(x.l)) },
  ];
  const r = resumoMes(itens.map((x) => x.f), cat, hoje);
  return (
    <section className="om-pagina">
      <Topo titulo="Pagamentos" sub={`${mesBR(hoje.slice(0, 7))}: entrou ${formatBRL(r.recebido)}. Vence no mês: ${formatBRL(r.previsto)}.`} />
      <ConferirExtrato lojas={lojas.map((l) => ({ id: l.id, nome: l.nome, ficha: ctx.fichaDa(l) }))} cat={cat} salvar={ctx.salvarFichas} salvando={ctx.salvando} />
      <div className="om-pag-grade">
        {grupos.map((g) => (
          <article key={g.id} className={`om-card om-pag om-pag-${g.id}`}>
            <header className="om-card-topo">
              <h2>
                {g.titulo} <span className="om-conta">{g.lista.length}</span>
              </h2>
            </header>
            <p className="om-card-nota">{g.nota}</p>
            {g.lista.length === 0 ? (
              <p className="om-vazio">Nenhuma loja aqui.</p>
            ) : (
              <ul className="om-acao-lista">
                {g.lista.map(({ l, f, s }) => (
                  <li key={l.id}>
                    <IniLoja id={l.id} nome={l.nome} />
                    <span className="om-acao-txt">
                      <strong>{l.nome}</strong>
                      <small>{reais(mensalidade(f, cat))}/mês · dia {f.vencimento}</small>
                    </span>
                    {lojaLivre(l) && (s.tipo === 'teste' || s.tipo === 'decidir') ? (
                      <NavLink to={`/admin/lojas/${l.id}/ficha`} className="om-link">Abrir</NavLink>
                    ) : s.tipo === 'teste' ? (
                      <SeloPagamento s={s} />
                    ) : s.tipo === 'em-dia' ? (
                      <small className="om-sub">próximo {diaBR(s.proximo).slice(0, 5)}</small>
                    ) : (
                      <span className="om-pag-botoes">
                        {s.tipo !== 'decidir' && (
                        <button type="button" className="om-icone" onClick={() => ctx.cobrar(l)} title="Abre o WhatsApp do dono com a mensagem pronta">
                          <Icon name="send" /> <span>Cobrar</span>
                        </button>
                        )}
                        <Button variant="secondary" icon="check" disabled={ctx.salvando} onClick={() => ctx.pagar(l)}>
                          {s.tipo === 'decidir' ? 'Contratou e pagou' : `Recebi ${mesBR(mesAPagar(f, hoje, cat)).split('/')[0]}`}
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
