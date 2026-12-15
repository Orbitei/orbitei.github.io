import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Indicadores, Notice, PageHeader, Tabs } from '../ui/ui';
import { formatBRL } from '../core/money';
import { CATALOGO_PADRAO, catalogoDe, fichaDe, fichaNova, mensalidade, resumoMes, situacao, type CatalogoComercial, type FichaCliente } from '../core/comercial';
import { FichaEditor, PlanosEditor, SeloPagamento } from './OminisComercial';
import { Icon } from '../ui/icons';
import { useNuvem } from '../nuvem/NuvemProvider';
import { ehOminis, type Acesso } from '../core/lojas';
import { comPlano, contarPlanos, filtrarLojas, linkCatalogo, nomePlano, PLANOS, tamanhoEquipe, type FiltroPlano, type Plano } from '../core/ominis';

const SITE = 'orbitei.com.br/';

/** Data de criação no dia do aparelho (o ISO vem em UTC: 21h de 09/12 em Brasília já é 10/12 em UTC). */
function dataLocal(iso: string): string {
  const d = new Date(iso ?? '');
  return iso && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
}

/** Painel da Ominis: todas as lojas do Orbitei, com plano e atalhos. Só a equipe Ominis vê. */
export default function Ominis() {
  useDocumentTitle('Ominis');
  const { email, fase, servico, loja: aberta, abrirLoja } = useNuvem();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [lojas, setLojas] = useState<Acesso[] | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [plano, setPlano] = useState<FiltroPlano>('todos');
  const [mudando, setMudando] = useState('');
  const pode = ehOminis(email);
  const [aba, setAba] = useState<'lojas' | 'planos'>('lojas');
  const [cat, setCat] = useState<CatalogoComercial>(CATALOGO_PADRAO);
  const [fichas, setFichas] = useState<Record<string, FichaCliente>>({});
  const [visitas, setVisitas] = useState<Record<string, number>>({});
  const [aberta2, setAberta2] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [soAtrasadas, setSoAtrasadas] = useState(false);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

  const carregar = useCallback(() => {
    if (!servico || !pode) return;
    setErro('');
    servico
      .minhasLojas(email, true)
      .then(setLojas)
      .catch(() => setErro('Não foi possível trazer as lojas agora. Confira a internet e tente de novo.'));
  }, [servico, email, pode]);
  useEffect(carregar, [carregar]);
  useEffect(() => {
    if (!servico || !pode) return;
    void servico.lerCatalogoComercial().then((c) => setCat(catalogoDe(c))).catch(() => undefined);
    void servico.lerFichas().then((t) => setFichas(Object.fromEntries(Object.entries(t).flatMap(([k, v]) => { const f = fichaDe(k, v); return f ? [[k, f]] : []; })))).catch(() => undefined);
  }, [servico, pode]);
  useEffect(() => {
    if (!servico || !lojas) return;
    const mes = hoje.slice(0, 7);
    for (const l of lojas) void servico.visitasDoMes(l.id, mes).then((n) => setVisitas((v) => ({ ...v, [l.id]: n }))).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servico, lojas]);
  const fichaDa = (l: Acesso) => fichas[l.id] ?? fichaNova(l.id, l.criado, cat);
  const resumo = useMemo(() => resumoMes((lojas ?? []).filter((l) => l.plano !== 'pausado').map((l) => fichas[l.id] ?? fichaNova(l.id, l.criado, cat)), cat, hoje), [lojas, fichas, cat, hoje]);

  async function salvarFicha(f: FichaCliente) {
    if (!servico) return;
    setSalvando(true);
    try {
      await servico.salvarFicha(f.loja, f);
      setFichas((t) => ({ ...t, [f.loja]: f }));
      toast('Ficha salva.');
    } catch {
      toast('Não foi possível salvar a ficha. Confira a internet e tente de novo.', 'erro');
    } finally {
      setSalvando(false);
    }
  }
  async function salvarCatalogo(c: CatalogoComercial) {
    if (!servico) return;
    setSalvando(true);
    try {
      const limpo = { ...c, planos: c.planos.map((p) => ({ ...p, nome: p.nome.trim() || 'Plano', itens: p.itens.map((x) => x.trim()).filter(Boolean) })), extras: c.extras.map((e) => ({ ...e, nome: e.nome.trim() || 'Pacote' })) };
      await servico.salvarCatalogoComercial(limpo);
      setCat(limpo);
      toast('Planos e pacotes salvos.');
    } catch {
      toast('Não foi possível salvar. Confira a internet e tente de novo.', 'erro');
    } finally {
      setSalvando(false);
    }
  }

  const conta = useMemo(() => contarPlanos(lojas ?? []), [lojas]);
  const visiveis0 = useMemo(() => filtrarLojas(lojas ?? [], busca, plano), [lojas, busca, plano]);

  // ainda entrando: espera saber quem é antes de decidir
  if (!email && fase === 'carregando') return <div className="page" aria-busy="true"><p className="muted">Abrindo…</p></div>;
  if (!pode) return <Navigate to="/" replace />;

  async function mudar(l: Acesso, novo: Plano) {
    if (!servico || novo === l.plano) return;
    const pausar = novo === 'pausado';
    const ok = await confirm({
      titulo: pausar ? `Pausar ${l.nome}?` : `Mudar o plano de ${l.nome}?`,
      mensagem: (
        <p>
          {l.nome} ({SITE + l.id}) passa de <strong>{nomePlano(l.plano)}</strong> para <strong>{nomePlano(novo)}</strong>.
          {pausar ? ' A loja fica pausada até alguém da Ominis mudar o plano de novo.' : ''}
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
      toast(`${l.nome}: plano mudou para ${nomePlano(novo)}.`);
    } catch {
      toast(`Não foi possível mudar o plano de ${l.nome}. Tente de novo.`, 'erro');
    } finally {
      setMudando('');
    }
  }

  function entrar(l: Acesso) {
    abrirLoja(l);
    toast(`Abrindo ${l.nome}.`, 'info');
    navigate('/');
  }

  const visiveis = soAtrasadas ? visiveis0.filter((l) => situacao(fichaDa(l), hoje, cat).tipo === 'atrasado') : visiveis0;
  const filtros: [FiltroPlano, string][] = [['todos', `Todas (${conta.total})`], ...PLANOS.map((p) => [p.id, `${p.grupo} (${conta[p.id]})`] as [FiltroPlano, string])];

  return (
    <div className="page">
      <PageHeader titulo="Ominis" subtitulo="Todas as lojas do Orbitei: planos, pagamentos, visitas e equipe. Entre em qualquer loja para ajudar o cliente." />
      <Tabs value={aba} onChange={setAba} itens={[{ id: 'lojas', label: 'Lojas e pagamentos' }, { id: 'planos', label: 'Planos e pacotes' }]} />
      {aba === 'planos' ? (
        <PlanosEditor key={cat.atualizado ?? 'padrao'} cat={cat} salvar={salvarCatalogo} salvando={salvando} />
      ) : (
      <>
      <div className="omi-kpis">
        <Indicadores
          itens={[
            { rotulo: 'Lojas', valor: conta.total, nota: `${conta.ativo} ativas · ${conta.teste} em teste` },
            { rotulo: 'Previsto no mês', valor: formatBRL(resumo.previsto), nota: 'Soma das mensalidades (sem as em teste e pausadas)' },
            { rotulo: 'Recebido no mês', valor: formatBRL(resumo.recebido), tom: resumo.recebido ? 'ok' : 'neutro' },
            { rotulo: 'Pagando em dia', valor: resumo.conta['em-dia'] + resumo.conta['vence-logo'], tom: 'ok' },
            { rotulo: 'Atrasadas', valor: resumo.conta.atrasado, tom: resumo.conta.atrasado ? 'warn' : 'neutro', nota: `Lembrete em ${cat.lembreteDias} dias, pausa em ${cat.pausaDias}` },
          ]}
        />
      </div>

      <section className="card">
        <div className="omi-busca">
          <label className="field omi-busca-campo">
            <span className="lbl">Buscar loja</span>
            <span className="search">
              <Icon name="search" />
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, link ou e-mail do dono" />
            </span>
          </label>
          <div className="rel-atalhos" role="group" aria-label="Filtrar por plano">
            {filtros.map(([id, r]) => (
              <button key={id} type="button" className={`chip-btn ${plano === id ? 'on' : ''}`} aria-pressed={plano === id} onClick={() => setPlano(id)}>
                {r}
              </button>
            ))}
            <button type="button" className={`chip-btn ${soAtrasadas ? 'on' : ''}`} aria-pressed={soAtrasadas} onClick={() => setSoAtrasadas((v) => !v)}>
              Pagamento atrasado ({resumo.conta.atrasado})
            </button>
          </div>
        </div>

        {erro ? (
          <Notice tone="bad">
            {erro}{' '}
            <button type="button" className="link-btn" onClick={carregar}>
              Tentar de novo
            </button>
          </Notice>
        ) : lojas === null ? (
          <p className="muted" aria-busy="true">Trazendo as lojas…</p>
        ) : lojas.length === 0 ? (
          <Empty icon="store" titulo="Nenhuma loja ainda">
            As lojas aparecem aqui assim que alguém cadastra a sua.
          </Empty>
        ) : visiveis.length === 0 ? (
          <Empty icon="search" titulo="Nenhuma loja encontrada" acoes={<Button variant="secondary" onClick={() => { setBusca(''); setPlano('todos'); }}>Limpar busca</Button>}>
            Nada com esse nome, link ou dono{plano !== 'todos' ? ` no plano ${nomePlano(plano)}` : ''}.
          </Empty>
        ) : (
          <ul className="omi-lista">
            {visiveis.map((l) => {
              const tom = PLANOS.find((p) => p.id === l.plano)?.tom ?? 'neutral';
              const n = tamanhoEquipe(l);
              const aqui = aberta?.id === l.id && fase === 'conectado';
              return (
                <li key={l.id} className="omi-loja">
                  <div className="omi-nome">
                    <strong>{l.nome}</strong>
                    <span className="muted small">{SITE + l.id}</span>
                    {aqui && <span className="chip chip-marca">Você está nesta loja</span>}
                  </div>
                  <dl className="omi-dados small">
                    <div>
                      <dt>Dono</dt>
                      <dd title={l.dono}>{l.dono}</dd>
                    </div>
                    <div>
                      <dt>Equipe</dt>
                      <dd>{n === 1 ? '1 pessoa' : `${n} pessoas`}</dd>
                    </div>
                    <div>
                      <dt>Criada em</dt>
                      <dd>{dataLocal(l.criado) || '—'}</dd>
                    </div>
                    <div>
                      <dt>Plano</dt>
                      <dd>{cat.planos.find((p) => p.id === fichaDa(l).planoId)?.nome ?? '—'} · {formatBRL(mensalidade(fichaDa(l), cat))}/mês</dd>
                    </div>
                    <div>
                      <dt>Visitas no mês</dt>
                      <dd>{visitas[l.id] ?? '—'}</dd>
                    </div>
                    <div>
                      <dt>Pagamento</dt>
                      <dd>
                        <SeloPagamento s={situacao(fichaDa(l), hoje, cat)} />
                      </dd>
                    </div>
                  </dl>
                  <label className="omi-plano">
                    <span className="lbl small">Situação<span className="sr-only"> de {l.nome}</span></span>
                    <select className={`omi-plano-sel omi-plano-${tom}`} value={l.plano} disabled={mudando === l.id} onChange={(e) => mudar(l, e.target.value as Plano)}>
                      {PLANOS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="omi-acoes">
                    <Button variant="secondary" icon="edit" aria-expanded={aberta2 === l.id} onClick={() => setAberta2((x) => (x === l.id ? '' : l.id))}>
                      {aberta2 === l.id ? 'Fechar ficha' : 'Ficha'}
                    </Button>
                    <a className="btn btn-secondary" href={linkCatalogo(window.location.href, l.id)} target="_blank" rel="noopener noreferrer">
                      <Icon name="externo" /> Abrir catálogo<span className="sr-only"> (abre em outra aba)</span>
                    </a>
                    {aqui ? (
                      <Button variant="secondary" icon="home" onClick={() => navigate('/')}>
                        Ir para o início
                      </Button>
                    ) : (
                      <Button icon="store" onClick={() => entrar(l)}>
                        Entrar na loja
                      </Button>
                    )}
                  </div>
                  {aberta2 === l.id && (
                    <div className="omi-ficha-lugar">
                      <FichaEditor key={fichaDa(l).atualizado ?? 'nova'} ficha={fichaDa(l)} cat={cat} hoje={hoje} salvar={salvarFicha} salvando={salvando} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </>
      )}
    </div>
  );
}
