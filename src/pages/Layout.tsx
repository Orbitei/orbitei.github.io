import { canaisPublicosDe } from '../core/canais';
import { menuCurto } from '../core/lojaNova';
import { useNivelDaLoja } from '../ui/lojaNova';
import { DePlanoMaior } from '../components/Convite';
import { AvisoMensalidade } from '../components/AvisoMensalidade';
import { NOME_PACOTE } from '../core/plano';
import { usePlano } from '../ui/plano';
import { VersaoNova } from '../ui/VersaoNova';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useEffect, useState } from 'react';
import { useApp } from '../state/store';
import { custosDasFichas, FICHAS_VAZIAS } from '../core/ficha';
import { montarCombos } from '../core/descricaoFicha';
import { completarCustos } from '../core/relatorios';
import { custoDoTexto } from '../core/adicionais';
import { Icon } from '../ui/icons';
import { Ajudante } from '../components/Ajudante';
import { AvisoGeralBar } from '../components/AvisoGeralBar';
import { lojaDoErro } from '../monitor/erros';
import { ajustesDe, funcoesLigadas, segmentoDe } from '../core/segmentos';
import { OrbiteiLogo } from '../components/OrbiteiLogo';
import { useSaveBackup, useSaveExcel } from '../export/useSave';
import { NuvemBox } from '../nuvem/NuvemBox';
import { useNuvem } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';
import { ehFamilia, familiaDe, menuDa, telaProibida, type Familia, type ItemNav } from '../core/menu';
import { usePedidos } from '../nuvem/PedidosProvider';
import { saldo } from '../core/contas';
import { ehOminis } from '../core/lojas';
import { dentroDosCombos, diaLocal } from '../core/vendas';
import { MarcaDaLoja, nomeDaLoja } from '../components/MarcaDaLoja';
import { BuscaSistema } from '../components/BuscaSistema';
import { TrocarLojaMenu } from '../components/TrocarLojaMenu';

/** Barra de baixo no celular: o essencial a um toque. */
const BARRA: ItemNav[] = [
  { to: '/', label: 'Visão geral', icon: 'home', end: true },
  { to: '/vendas', label: 'PDV', icon: 'cart' },
  { to: '/pedidos', label: 'Pedidos', icon: 'sacola' },
  { to: '/produtos', label: 'Produtos', icon: 'box' },
];
/** No plano Cardápio não há PDV: o lugar dele é da página da loja. */
const BARRA_SEM_PDV: ItemNav[] = [BARRA[0], BARRA[2], BARRA[3], { to: '/pagina', label: 'Cardápio', icon: 'pagina' }];

export default function Layout() {
  const { state, act } = useApp();
  const save = useSaveExcel();
  const backup = useSaveBackup();
  const { pathname } = useLocation();
  const nav = useNavigate();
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
  // a Ajuda precisa saber o nome da loja (vai no recado) e o WhatsApp de suporte, quando ligado na Administração
  const nomeDaAjuda = nuvem.loja?.nome ?? '';
  useEffect(() => {
    if (!naNuvem || !nuvem.servico) return;
    const w = window as unknown as { ORBI_LOJA?: string; ORBI_CANAIS?: object; orbiCanais?: (c: object) => void };
    w.ORBI_LOJA = nomeDaAjuda;
    nuvem.servico.lerCanais().then((r) => {
      w.ORBI_CANAIS = canaisPublicosDe(r);
      w.orbiCanais?.(w.ORBI_CANAIS);
    }).catch(() => undefined);
  }, [naNuvem, nuvem.servico, nomeDaAjuda]);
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
  const ligadas = funcoesLigadas(state.config.segmento, ajustesDe(nuvem.loja?.funcoes), !!state.config.mostrarTudo, state.config.pecas);
  const comida = segmentoDe(state.config.segmento)?.grupo === 'Comida' || (!state.config.segmento && !!state.config.restaurante);
  const plano = usePlano();
  // Planos só aparece para quem tem prazo ou assinatura; loja liberada não precisa ver
  const semPlanos = plano.situacao.fase === 'livre' && !ominis;
  const itensMenu = menuDa(papel, ligadas, state.config.segmento, comida).map((x) => (semPlanos && ehFamilia(x) ? { ...x, itens: x.itens.filter((n) => n.to !== '/planos') } : x));
  // loja nova começa com o essencial; a busca e "Mostrar tudo" chegam ao resto
  const nivel = useNivelDaLoja();
  // com a mensalidade atrasada, o menu mostra só o que abre
  const abertos = plano.etapa ? itensMenu.flatMap((x): typeof itensMenu => { const fecha = (to: string) => plano.trancada(to)?.desde === 'parado'; if (!ehFamilia(x)) return fecha(x.to) ? [] : [x]; const itens = x.itens.filter((t) => !fecha(t.to)); return itens.length ? [{ ...x, itens }] : []; }) : itensMenu;
  const noMenu = menuCurto(abertos, nivel, plano.situacao.fase !== 'teste' || plano.situacao.faltam <= 5);
  // uma família aberta por vez; ao mudar de tela, abre a família dela
  const daTela = familiaDe(noMenu, pathname);
  const [aberta, setAberta] = useState(daTela);
  useEffect(() => setAberta(daTela), [daTela, pathname]);
  const proibida = telaProibida(papel, pathname);
  const trancada = plano.trancada(pathname);
  // o custo de quem tem receita completa vem da Ficha técnica (Produtos, PDV e relatórios usam o mesmo número)
  const mudaCusto = pode(papel, 'custos') && pode(papel, 'produtos');
  useEffect(() => {
    if (!mudaCusto) return;
    const t = setTimeout(() => {
      // combo de lanchonete: a receita dele é o que a descrição diz (lanche + batata + refri); monta sozinha quando reconhece tudo
      const ft = state.config.fichas ?? FICHAS_VAZIAS;
      const comCombos = state.config.restaurante ? montarCombos(ft, state.lista.produtos) : ft;
      if (comCombos !== ft) act.config((c) => ({ ...c, fichas: montarCombos(c.fichas ?? FICHAS_VAZIAS, state.lista.produtos) }));
      // o caixa não lê as receitas: o que vem no combo fica à parte, sem custo, para a venda dele baixar o estoque
      const dentro = dentroDosCombos(comCombos, state.lista.produtos);
      // a nuvem devolve as chaves em outra ordem: compara ordenado, senão gravaria sem parar
      const igual = (x: object) => JSON.stringify(Object.entries(x).sort((p, q) => (p[0] < q[0] ? -1 : 1)));
      if (igual(dentro) !== igual(state.config.noCombo ?? {})) act.config((c) => ({ ...c, noCombo: dentro }));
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

  const tela = (n: ItemNav) => (
    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
      <Icon name={n.icon} />
      <span>{n.label}</span>
      {selo(n.to)}
      {plano.situacao.fase !== 'parado' && plano.trancada(n.to) && <em className="nav-plus" title={`Do plano ${NOME_PACOTE[plano.trancada(n.to)!.desde]}`}><span className="sr-only">do plano {NOME_PACOTE[plano.trancada(n.to)!.desde]}</span></em>}
    </NavLink>
  );
  /** Abre a família e, se as telas dela ficarem abaixo da borda, rola o menu até elas. */
  const abrirFamilia = (id: string, caixa: HTMLElement | null) => {
    setAberta(id);
    if (id) window.setTimeout(() => caixa?.scrollIntoView({ block: 'nearest' }), 0);
  };
  const familia = (f: Familia) => {
    const abre = aberta === f.id;
    return (
      <div key={f.id} className={`nav-fam ${abre ? 'aberta' : ''}`}>
        <button type="button" className={`nav-item ${!abre && daTela === f.id ? 'active' : ''}`} aria-expanded={abre} onClick={(e) => {
          // Vendas: no computador o toque já abre o PDV; no celular o PDV está na barra de baixo
          if (f.principal && !menu && pathname !== f.principal) nav(f.principal);
          else abrirFamilia(abre ? '' : f.id, e.currentTarget.parentElement);
        }}>
          <Icon name={f.icon} />
          <span>{f.titulo}</span>
          {!abre && vencidas > 0 && f.itens.some((n) => n.to === '/contas') && selo('/contas')}
          <Icon name="chevron" size={16} />
        </button>
        {abre && <div className="nav-filhos">{f.itens.map(tela)}</div>}
      </div>
    );
  };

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
          <BuscaSistema menu={itensMenu} ligadas={ligadas} papel={papel} aoAbrir={() => setMenu(false)} />
          <div className="nav-grupo">
            {noMenu.map((x) => (ehFamilia(x) ? familia(x) : tela(x)))}
            {nivel < 2 && (
              <button type="button" className="nav-item nav-tudo" onClick={() => act.config((c) => ({ ...c, menuInteiro: true }))}>
                Mostrar tudo
              </button>
            )}
          </div>
          <div className="nav-grupo nav-mais">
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
        <Ajudante />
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
        <AvisoMensalidade />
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
          ) : trancada ? (
            <DePlanoMaior nome={trancada.nome} texto={trancada.texto} desde={trancada.desde} />
          ) : (
            <Outlet />
          )}
        </Suspense>
      </main>
      <nav className="barra-baixo" aria-label="Atalhos">
        {(plano.pacote === 'entrada' || nivel === 0 ? BARRA_SEM_PDV : BARRA).map((n) => (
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
