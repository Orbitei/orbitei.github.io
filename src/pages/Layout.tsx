import { VersaoNova } from '../ui/VersaoNova';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Suspense, useEffect, useState } from 'react';
import { useApp } from '../state/store';
import { custosDasFichas, FICHAS_VAZIAS } from '../core/ficha';
import { montarCombos } from '../core/descricaoFicha';
import { completarCustos } from '../core/relatorios';
import { custoDoTexto } from '../core/adicionais';
import { Icon } from '../ui/icons';
import { AvisoGeralBar } from '../components/AvisoGeralBar';
import { lojaDoErro } from '../monitor/erros';
import { ajustesDe, funcoesLigadas, rotaVisivel, segmentoDe } from '../core/segmentos';
import { OrbiteiLogo } from '../components/OrbiteiLogo';
import { useSaveBackup, useSaveExcel } from '../export/useSave';
import { NuvemBox } from '../nuvem/NuvemBox';
import { useNuvem } from '../nuvem/NuvemProvider';
import { pode, type Acao } from '../core/permissoes';
import type { Papel } from '../core/lojas';
import { usePedidos } from '../nuvem/PedidosProvider';
import { saldo } from '../core/contas';
import { ehOminis } from '../core/lojas';
import { diaLocal } from '../core/vendas';
import { MarcaDaLoja, nomeDaLoja } from '../components/MarcaDaLoja';
import { TrocarLojaMenu } from '../components/TrocarLojaMenu';

interface ItemNav {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** o que o papel precisa poder para ver (sem: todos veem) */
  acao?: Acao;
  /** usado de vez em quando: fica dentro de "Mais funções" */
  mais?: true;
}
/** Menu em grupos: o que se usa no balcão primeiro. */
const GRUPOS: { titulo: string; itens: ItemNav[] }[] = [
  { titulo: '', itens: [{ to: '/', label: 'Início', icon: 'home', end: true }] },
  {
    titulo: 'Vender',
    itens: [
      { to: '/vendas', label: 'Vendas (PDV)', icon: 'cart' },
      { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
      { to: '/plataformas', label: 'Outras plataformas', icon: 'truck', acao: 'vender', mais: true },
      { to: '/orcamento', label: 'Orçamento', icon: 'file', acao: 'orcamentos', mais: true },
      { to: '/clientes', label: 'Clientes', icon: 'user' },
      { to: '/campanhas', label: 'Campanhas', icon: 'send', acao: 'clientes', mais: true },
      { to: '/contas', label: 'Contas e fiado', icon: 'calc' },
    ],
  },
  {
    titulo: 'Estoque',
    itens: [
      { to: '/produtos', label: 'Produtos', icon: 'box' },
      { to: '/adicionais', label: 'Adicionais', icon: 'plus', acao: 'produtos' },
      { to: '/ficha', label: 'Ficha técnica', icon: 'calc', acao: 'custos' },
      { to: '/lotes', label: 'Lotes de compra', icon: 'truck', acao: 'lotes', mais: true },
      { to: '/compras', label: 'Lista de compras', icon: 'list', mais: true },
      { to: '/etiquetas', label: 'Etiquetas', icon: 'label', acao: 'produtos', mais: true },
      { to: '/balanca', label: 'Balança', icon: 'scale', acao: 'config', mais: true },
      { to: '/categorias', label: 'Categorias', icon: 'tag', acao: 'produtos', mais: true },
    ],
  },
  {
    titulo: 'Loja',
    itens: [
      { to: '/loja', label: 'Minha loja', icon: 'store', acao: 'loja' },
      { to: '/equipe', label: 'Equipe', icon: 'user', acao: 'loja', mais: true },
      { to: '/pagina', label: 'Página da loja', icon: 'pagina', acao: 'loja' },
      { to: '/kits', label: 'Kits e ofertas', icon: 'tag', acao: 'loja' },
      { to: '/posta-ai', label: 'Posta Aí', icon: 'sparkle', acao: 'loja', mais: true },
      { to: '/precificacao', label: 'Precificação', icon: 'calc', acao: 'custos' },
      { to: '/automacao', label: 'Automação', icon: 'send', acao: 'config', mais: true },
    ],
  },
  {
    titulo: 'Números e arquivos',
    itens: [
      { to: '/relatorios', label: 'Relatórios', icon: 'chart', acao: 'relatorios' },
      { to: '/pdf', label: 'Cardápio em PDF', icon: 'pdf', acao: 'loja' },
      { to: '/importar', label: 'Importar arquivo', icon: 'upload', acao: 'importar', mais: true },
      { to: '/excel', label: 'Salvar em Excel', icon: 'sheet', acao: 'custos', mais: true },
    ],
  },
];
/** Barra de baixo no celular: o essencial a um toque. */
const BARRA: ItemNav[] = [
  { to: '/', label: 'Início', icon: 'home', end: true },
  { to: '/vendas', label: 'PDV', icon: 'cart' },
  { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
  { to: '/produtos', label: 'Produtos', icon: 'box' },
];

/** Telas que o papel não abre (o menu já as esconde; o endereço digitado também não abre). */
function telaProibida(papel: Papel, caminho: string): boolean {
  const item = GRUPOS.flatMap((g) => g.itens).find((n) => n.to !== '/' && (caminho === n.to || caminho.startsWith(`${n.to}/`)));
  return !!item?.acao && !pode(papel, item.acao);
}

export default function Layout() {
  const { state, act } = useApp();
  const save = useSaveExcel();
  const backup = useSaveBackup();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
  }, [pathname]);
  // Orbi: ajudante (respostas fixas, sem custo). Carrega uma vez, só dentro do painel.
  useEffect(() => {
    if (document.querySelector('script[data-orbi]')) return;
    const s = document.createElement('script');
    s.src = 'orbi/orbi.js';
    s.defer = true;
    s.setAttribute('data-modo', 'painel');
    s.setAttribute('data-orbi', '');
    document.body.appendChild(s);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu]);
  const total = state.lista.produtos.length;
  const nuvem = useNuvem();
  useEffect(() => lojaDoErro(nuvem.loja?.id ?? ''), [nuvem.loja?.id]);
  const naNuvem = nuvem.fase === 'conectado';
  const papel = nuvem.papel;
  const nomeLista = !state.lista.nome || state.lista.nome === 'Minha lista de preços' ? 'Loja' : state.lista.nome;
  // com a nuvem ligada tudo se salva sozinho: o Excel sai daqui (continua em "Salvar em Excel", no menu)
  const arquivos = (
    <span className="savebox-arq">
      {!naNuvem && (
        <button type="button" className="btn btn-light" onClick={save} disabled={total === 0 && !state.sujo}>
          <Icon name="save" /> Salvar em Excel
        </button>
      )}
      {pode(papel, 'custos') && <button type="button" className="btn btn-ghost-light savebox-backup" onClick={backup} disabled={total === 0 && !state.sujo} title="Baixa um arquivo .txt com tudo o que está no sistema agora">
        <Icon name="download" /> Backup (.txt)
      </button>}
    </span>
  );
  const ominis = ehOminis(nuvem.email);
  const nomeLoja = nomeDaLoja(state.loja, naNuvem ? nuvem.loja?.nome : undefined);
  const ligadas = funcoesLigadas(state.config.segmento, ajustesDe(nuvem.loja?.funcoes), !!state.config.mostrarTudo);
  const nomeKits = segmentoDe(state.config.segmento)?.kits;
  const grupos = GRUPOS.map((g) => ({
    ...g,
    itens: g.itens.filter((n) => (!n.acao || pode(papel, n.acao)) && rotaVisivel(n.to, ligadas)).map((n) => (n.to === '/kits' && nomeKits ? { ...n, label: nomeKits } : n)),
  })).filter((g) => g.itens.length);
  // o menu começa curto; "Mais funções" lembra a escolha neste aparelho e abre sozinho quando a tela aberta está lá
  const [mais, setMaisEstado] = useState(() => { try { return localStorage.getItem('orbitei.menu-mais') === '1'; } catch { return false; } });
  const setMais = (v: boolean) => { setMaisEstado(v); try { localStorage.setItem('orbitei.menu-mais', v ? '1' : '0'); } catch { /* só não lembra */ } };
  const maisAberto = mais || grupos.some((g) => g.itens.some((n) => n.mais && n.to === pathname));
  const proibida = telaProibida(papel, pathname);
  // o custo de quem tem receita completa vem da Ficha técnica (Produtos, PDV e relatórios usam o mesmo número)
  const mudaCusto = pode(papel, 'custos') && pode(papel, 'produtos');
  useEffect(() => {
    if (!mudaCusto) return;
    const t = setTimeout(() => {
      // combo de lanchonete: a receita dele é o que a descrição diz (lanche + batata + refri); monta sozinha quando reconhece tudo
      const ft = state.config.fichas ?? FICHAS_VAZIAS;
      const comCombos = state.config.restaurante ? montarCombos(ft, state.lista.produtos) : ft;
      if (comCombos !== ft) act.config((c) => ({ ...c, fichas: montarCombos(c.fichas ?? FICHAS_VAZIAS, state.lista.produtos) }));
      const mud = custosDasFichas(comCombos, state.lista.produtos);
      if (!mud.length) return;
      const m = new Map(mud.map((x) => [x.id, x.custo]));
      act.produtos(state.lista.produtos.map((p) => (m.has(p.id) ? { ...p, custo: m.get(p.id)! } : p)));
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.config.fichas, state.lista.produtos, mudaCusto]);
  // vendas do caixa chegam sem custo (o caixa não vê custo): quem vê completa com o custo do produto,
  // e o custo fica guardado só para dono e gerente
  useEffect(() => {
    if (!mudaCusto) return;
    const t = setTimeout(() => {
      const desde = new Date(Date.now() - 60 * 864e5).toISOString();
      const vendas = state.config.vendas ?? [];
      const alvo = vendas.filter((v) => !v.cancelada && v.quando >= desde && v.itens.length > 0 && v.itens.every((i) => i.custo == null));
      if (!alvo.length) return;
      const { vendas: completas } = completarCustos(alvo, state.lista.produtos, (t) => custoDoTexto(t, state.config));
      const m = new Map(completas.filter((v, i) => v !== alvo[i]).map((v) => [v.id, v]));
      if (!m.size) return;
      act.config((s) => ({ ...s, vendas: (s.vendas ?? []).map((v) => m.get(v.id) ?? v) }));
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.config.vendas, state.lista.produtos, mudaCusto]);
  const { novos } = usePedidos();
  const hoje = diaLocal(new Date());
  const vencidas = (state.config.contas ?? []).filter((c) => c.tipo === 'pagar' && saldo(c) > 0 && c.vencimento <= hoje).length;

  const selo = (to: string) =>
    to === '/produtos' && total > 0 ? (
      <em className="nav-count">{total}</em>
    ) : to === '/pedidos' && novos > 0 ? (
      <em className="nav-count nav-alerta">{novos}</em>
    ) : to === '/contas' && vencidas > 0 ? (
      <em className="nav-count nav-alerta" title="Contas a pagar vencidas ou vencendo hoje">
        {vencidas}
      </em>
    ) : null;

  return (
    <div className="shell">
      <aside className="sidebar">
        {/* painel com a cara da loja: logo e nome dela no topo; o Orbitei só aparece para a equipe Ominis */}
        {ominis ? (
          <NavLink to="/" className="brand brand-orbitei" aria-label="Orbitei: início">
            <OrbiteiLogo />
          </NavLink>
        ) : (
          <div className="brand-loja-linha">
            <NavLink to="/" className="brand brand-loja" aria-label={`${nomeLoja}: início`}>
              <MarcaDaLoja loja={state.loja} nome={nomeLoja} />
            </NavLink>
            {naNuvem && <TrocarLojaMenu />}
          </div>
        )}
        {nuvem.loja && naNuvem && ominis && (
          <div className="sidebar-loja">
            {ominis && <MarcaDaLoja loja={state.loja} nome={nuvem.loja.nome} />}
            <button type="button" className="sidebar-trocar" onClick={nuvem.trocarLoja} title="Abrir outra loja ou cadastrar uma nova">
              <Icon name="store" size={16} /> <span>Trocar loja</span>
            </button>
          </div>
        )}
        <nav className={`nav ${menu ? 'aberto' : ''}`} aria-label="Principal" id="menu-principal">
          {grupos.map((g) => (
            <div key={g.titulo || 'inicio'} className="nav-grupo">
              {g.titulo && <span className="nav-titulo">{g.titulo}</span>}
              {g.itens.filter((n) => maisAberto || !n.mais).map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <Icon name={n.icon} />
                  <span>{n.label}</span>
                  {selo(n.to)}
                </NavLink>
              ))}
            </div>
          ))}
          <div className="nav-grupo nav-mais">
            {grupos.some((g) => g.itens.some((n) => n.mais)) && (
              <button type="button" className="nav-item" aria-expanded={maisAberto} onClick={() => setMais(!maisAberto)}>
                <Icon name={maisAberto ? 'minus' : 'plus'} />
                <span>{maisAberto ? 'Menos funções' : 'Mais funções'}</span>
              </button>
            )}
            <button type="button" className="nav-item" onClick={() => { setMenu(false); (window as unknown as { abrirOrbi?: () => void }).abrirOrbi?.(); }}>
              <Icon name="info" />
              <span>Ajuda</span>
            </button>
          </div>
          {ominis && (
            <div className="nav-grupo">
              <span className="nav-titulo">Orbitei</span>
              <NavLink to="/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Icon name="columns" />
                <span>Administração</span>
              </NavLink>
            </div>
          )}
          {/* celular: conta, nuvem e arquivos ficam no fim do menu, para o topo ocupar uma linha só */}
          {menu && (
            <div className="savebox nav-conta">
              <NuvemBox />
              {arquivos}
            </div>
          )}
          {menu && !ominis && <p className="assina-orbitei">Um sistema Orbitei</p>}
        </nav>
        <div className="savebox">
          {!naNuvem && (
            <span className="savebox-name" title={nomeLista}>
              {nomeLista}
            </span>
          )}
          <NuvemBox />
          {arquivos}
        </div>
        {!ominis && <p className="assina-orbitei assina-orbitei-menu">Um sistema Orbitei</p>}
      </aside>
      <main className="main" id="conteudo">
        <AvisoGeralBar />
        <VersaoNova />
        {nuvem.catalogo.parado && (
          <p className="aviso-suporte" role="status">
            <strong>O catálogo do cliente não foi atualizado.</strong> Suas vendas e cadastros continuam sendo salvos. O sistema tenta de novo sozinho; se este aviso continuar, fale com o suporte.
          </p>
        )}
        {nuvem.loja && ehOminis(nuvem.email) && !nuvem.loja.equipe.includes(nuvem.email.toLowerCase()) && (
          <p className="aviso-suporte" role="status">
            Você está em <strong>{nuvem.loja.nome}</strong> como suporte do Orbitei. Tudo o que mudar aqui aparece nas Alterações da loja como “suporte Orbitei”.
          </p>
        )}
        <Suspense fallback={<div className="page" aria-busy="true"><p className="muted">Abrindo…</p></div>}>
          {proibida ? (
            <div className="page narrow">
              <div className="card">
                <h1>Esta tela não é do seu papel</h1>
                <p>
                  Seu papel nesta loja ({papel}) não abre esta tela. Se precisar dela, peça ao dono da loja.
                </p>
                <p>
                  <NavLink to="/vendas" className="btn btn-primary">
                    Ir para Vendas (PDV)
                  </NavLink>
                </p>
              </div>
            </div>
          ) : (
            <Outlet />
          )}
        </Suspense>
      </main>
      <nav className="barra-baixo" aria-label="Atalhos">
        {BARRA.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `barra-item ${isActive && !menu ? 'active' : ''}`}>
            <Icon name={n.icon} />
            <span>{n.label}</span>
            {selo(n.to)}
          </NavLink>
        ))}
        <button type="button" className={`barra-item ${menu ? 'active' : ''}`} aria-expanded={menu} aria-controls="menu-principal" onClick={() => setMenu((m) => !m)}>
          <Icon name={menu ? 'x' : 'menu'} />
          <span>{menu ? 'Fechar' : 'Menu'}</span>
          {!menu && vencidas > 0 && <em className="nav-count nav-alerta">{vencidas}</em>}
        </button>
      </nav>
      {menu && <div className="menu-fundo" onClick={() => setMenu(false)} aria-hidden="true" />}
    </div>
  );
}
