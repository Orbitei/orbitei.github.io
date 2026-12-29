import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { useHoje } from '../ui/hoje';
import { Button, Field, MoneyInput, Notice, NumberInput } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import {
  appsParaLancar,
  avaliar,
  comPrecoNa,
  comQuantoCaiu,
  ficouComApp,
  parteNoApp,
  descontoPct,
  faturouNoDia,
  lancadas,
  MODELOS_PLATAFORMA,
  novaPlataforma,
  plataformasDaLoja,
  precoNa,
  temPrecoProprio,
  vendaNaPlataforma,
  type Avaliacao,
  type Plataforma,
} from '../core/plataformas';
import { maisVendidos } from '../core/pdvExtras';
import { diaLocal, formaPdv, qtdNoProduto, unidadeDeVenda } from '../core/vendas';
import { usePapel, useQuem } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';
import type { Product, Settings, Venda } from '../types';
import { useContraste } from '../ui/contraste';
import './plataformas.css';

const dataCurta = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
type Vista = 'lancar' | 'precos' | 'plataformas';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pct = (v: number | null) => (v == null ? '—' : `${String(v).replace('.', ',')}%`);
const nomeForma = (f: string) => ({ app: 'No app', dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito_vista: 'Crédito' })[f] ?? f;
const nomeDe = (p: Plataforma) => p.nome || 'Sem nome';
/** o que está sendo lançado em um app (fica guardado ao trocar de app) */
interface Rascunho {
  linhas: { id: string; qtd: number; preco: number | null }[];
  caiu: number | null;
  entrega: number | null;
  /** formas marcadas; com mais de uma, a primeira fica com o que sobrar das outras */
  formas: string[];
  valores: Record<string, number | null>;
}
const VAZIO: Rascunho = { linhas: [], caiu: null, entrega: null, formas: ['app'], valores: {} };
/** trocar de aba no PDV não perde o que estava sendo lançado */
let guardados: Record<string, Rascunho> = {};
const FORMAS = ['app', 'dinheiro', 'pix', 'debito', 'credito_vista'];
/** Quanto entrou em cada forma marcada. */
const divisao = (r: Rascunho, total: number) => {
  const [resto, ...outras] = FORMAS.filter((f) => r.formas.includes(f));
  const l = outras.map((f) => ({ forma: f, valor: r.valores[f] ?? 0 }));
  return [{ forma: resto, valor: total - l.reduce((a, x) => a + x.valor, 0) }, ...l];
};
const andar = (dia: string, n: number) => {
  const [a, m, d] = dia.split('-').map(Number);
  return diaLocal(new Date(a, m - 1, d + n));
};

/**
 * Vendas do iFood, 99Food e outros, lançadas à mão numa tela só: o app, os lanches com o preço de lá e pronto.
 * Somam no dia, baixam o estoque e aparecem nos relatórios com o nome do app. Taxas do contrato são opcionais.
 */
export default function Plataformas() {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const papel = usePapel();
  const quem = useQuem();
  const verCusto = pode(papel, 'custos');
  const mexePreco = pode(papel, 'produtos');
  const { config, lista } = state;
  const plats = plataformasDaLoja(config);
  const apps = appsParaLancar(plats);
  const [vista, setVista] = useState<Vista>('lancar');
  const [platId, setPlatId] = useState(() => (config.vendas ?? []).find((v) => v.canal && apps.some((p) => p.id === v.canal))?.canal ?? apps[0].id);
  const app = apps.find((p) => p.id === platId) ?? apps[0];
  const plat = plats.find((p) => p.id === platId) ?? plats[0];
  const [rascunhos, setRasc] = useState(guardados);
  const setRascunhos = (fn: (x: Record<string, Rascunho>) => Record<string, Rascunho>) =>
    setRasc((x) => {
      guardados = fn(x);
      return guardados;
    });
  const [outro, setOutro] = useState<string | null>(null);
  const hoje = useHoje();
  // depois da meia-noite, o que se lança ainda é o movimento de ontem
  const [dia, setDia] = useState(() => (new Date().getHours() < 5 ? andar(hoje, -1) : hoje));

  const produtos = useMemo(() => lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')), [lista.produtos]);

  const salvarPlats = (fn: (l: Plataforma[]) => Plataforma[]) => act.config((s: Settings) => {
    const { ifood: _velho, ...resto } = s;
    void _velho;
    return { ...resto, plataformas: fn(plataformasDaLoja(s)) };
  });
  const mudarPlat = (id: string, patch: Partial<Plataforma>) => salvarPlats((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  function criarOutro(e: FormEvent) {
    e.preventDefault();
    const nome = (outro ?? '').trim();
    if (!nome) return;
    const ja = apps.find((p) => norm(p.nome) === norm(nome));
    if (ja) setPlatId(ja.id);
    else {
      const nova = { ...novaPlataforma('outra', plats), nome };
      salvarPlats((l) => [...l, nova]);
      setPlatId(nova.id);
    }
    setOutro(null);
  }

  function lancar(r: Rascunho, total: number): boolean {
    const itens = r.linhas.flatMap((l) => {
      const produto = produtos.find((p) => p.id === l.id);
      return produto && l.qtd > 0 && l.preco ? [{ produto, qtd: l.qtd, preco: l.preco }] : [];
    });
    const v = vendaNaPlataforma(itens, app, `${dia}T${new Date().toTimeString().slice(0, 8)}`, quem, r.entrega ?? 0, r.caiu, divisao(r, total).filter((x) => x.forma !== 'app').map((x) => ({ ...x, label: formaPdv(config, x.forma).label, taxaPct: formaPdv(config, x.forma).taxa })));
    if (!v) return false;
    // guarda o app e os preços de lá para a próxima vez já vir preenchido
    if (verCusto && !plats.some((p) => p.id === app.id)) salvarPlats((l) => [...l, app]);
    if (mexePreco) for (const { produto, preco } of itens) if (preco !== precoNa(produto, app.id)) act.salvarProduto(comPrecoNa(produto, app.id, preco));
    act.registrarVenda(v);
    toast(`${formatBRL(v.total)} do ${nomeDe(app)} somados ao dia ${dataCurta(dia)}.`);
    return true;
  }

  return (
    <div className="plataformas">
      {vista === 'lancar' && <h2 className="ap-titulo">O que vendeu nos apps?</h2>}
      {vista !== 'lancar' && (
        <button type="button" className="link-btn plat-volta" onClick={() => setVista('lancar')}>
          ← Voltar para as vendas
        </button>
      )}

      {vista === 'precos' && plats.length > 1 && plat && (
        <div className="plat-escolha" role="radiogroup" aria-label="App">
          {plats.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === plat.id} className={`chip${p.id === plat.id ? ' on' : ''}`} onClick={() => setPlatId(p.id)}>
              {nomeDe(p)}
            </button>
          ))}
        </div>
      )}

      {vista === 'lancar' && (
        <>
          <div className="ap-topo">
            <div className="ap-apps" role="radiogroup" aria-label="App">
              {apps.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={outro == null && p.id === app.id} onClick={() => { setPlatId(p.id); setOutro(null); }}>
                  {nomeDe(p)}
                </button>
              ))}
              {verCusto && (
                <button type="button" aria-expanded={outro != null} onClick={() => setOutro(outro == null ? '' : null)}>
                  Outro
                </button>
              )}
            </div>
            <div className="ap-dia">
              {[andar(hoje, -1), hoje].map((d, i) => (
                <button key={d} type="button" aria-pressed={dia === d} onClick={() => setDia(d)}>
                  {i ? 'Hoje' : 'Ontem'}
                </button>
              ))}
              <input type="date" aria-label="Dia da venda" value={dia} max={hoje} onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)} />
            </div>
          </div>
          {outro != null && (
            <form className="ap-outro" onSubmit={criarOutro}>
              <label htmlFor="ap-nome">Nome do app</label>
              <input id="ap-nome" autoFocus maxLength={30} value={outro} placeholder="Ex.: Keeta, Rappi, Aiqfome" onChange={(e) => setOutro(e.target.value)} />
              <Button type="submit" disabled={!outro.trim()}>Usar este app</Button>
            </form>
          )}
          <LancarNoApp
            app={app}
            produtos={produtos}
            vendas={config.vendas ?? []}
            dia={dia}
            hoje={hoje}
            guardaPreco={mexePreco}
            r={rascunhos[app.id] ?? VAZIO}
            mudar={(fn) => setRascunhos((x) => ({ ...x, [app.id]: fn(x[app.id] ?? VAZIO) }))}
            aoLancar={(r, total) => {
              if (lancar(r, total)) setRascunhos((x) => ({ ...x, [app.id]: VAZIO }));
            }}
          />
          <Lancadas
            vendas={lancadas(config.vendas ?? [])}
            informar={verCusto ? (v, caiu) => {
              const n = comQuantoCaiu(v, caiu);
              act.editarVenda({ ...n, editada: new Date().toISOString() });
              toast(`Anotado: o ${v.pagamentoLabel} ficou com ${formatBRL(ficouComApp(n))}.`);
            } : undefined}
            cancelar={pode(papel, 'vender') ? async (v) => {
              if (await confirm({ titulo: `Cancelar o lançamento de ${formatBRL(v.total)} do ${v.pagamentoLabel}?`, mensagem: 'A venda sai dos relatórios e os produtos voltam para o estoque.', confirmar: 'Cancelar lançamento', perigo: true })) act.cancelarVenda(v.id);
            } : undefined}
          />
          {verCusto && (
            <p className="ap-mais">
              {plats.length > 0 && (
                <button type="button" className="link-btn" onClick={() => setVista('precos')}>
                  Conferir se os preços dos apps compensam
                </button>
              )}
              <button type="button" className="link-btn" onClick={() => setVista('plataformas')}>
                Taxas do contrato
              </button>
            </p>
          )}
        </>
      )}

      {vista === 'precos' && verCusto && plat && (
        <section className="card">
          <h2>O preço no {nomeDe(plat)} está bom?</h2>
          <p className="muted">
            {nomeDe(plat)} fica com {String(descontoPct(plat)).replace('.', ',')}% de cada pedido. O sugerido mantém a mesma margem da Precificação ({config.margem.modo === 'markup' ? 'markup' : 'margem'} de {config.margem.valor}%), já pagando a plataforma e os impostos. Deixe vazio para usar o preço do balcão.
          </p>
          <div className="table-scroll">
            <table className="table plat-precos">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th className="num">Custo</th>
                  <th className="num">Balcão</th>
                  <th className="num">No {nomeDe(plat)}</th>
                  <th className="num">Ela fica</th>
                  <th className="num">Sobra</th>
                  <th>Como está</th>
                </tr>
              </thead>
              <tbody>
                {produtos.map((p) => {
                  const a = avaliar(p, config, plat);
                  return (
                    <tr key={p.id}>
                      <td className="strong">
                        {p.nome}
                        <small className="muted block">{p.categoria}</small>
                      </td>
                      <td className="num">{formatBRL(a.custo)}</td>
                      <td className="num">{formatBRL(p.venda)}</td>
                      <td className="num">
                        {mexePreco ? (
                          <MoneyInput ariaLabel={`Preço de ${p.nome} no ${nomeDe(plat)}`} value={temPrecoProprio(p, plat.id) ? precoNa(p, plat.id) : null} placeholder={p.venda != null ? (p.venda / 100).toFixed(2).replace('.', ',') : '0,00'} onChange={(v) => act.salvarProduto(comPrecoNa(p, plat.id, v))} />
                        ) : (
                          formatBRL(a.preco)
                        )}
                      </td>
                      <td className="num muted">{a.preco != null ? formatBRL(a.taxa) : '—'}</td>
                      <td className="num strong">
                        {a.sobra != null ? (
                          <>
                            {formatBRL(a.sobra)}
                            <small className="muted block">{pct(a.sobraPct)}</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <Estado a={a} />
                        {a.sugerido != null && a.estado !== 'bom' && a.estado !== 'semCusto' && mexePreco && (
                          <button type="button" className="link-btn" onClick={() => act.salvarProduto(comPrecoNa(p, plat.id, a.sugerido))}>
                            Usar {formatBRL(a.sugerido)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small">“Sobra” é o que fica para a loja depois do custo do produto, da plataforma e dos impostos, antes das despesas fixas. Embalagens e motoboy entram no custo: cadastre na Ficha técnica.</p>
        </section>
      )}

      {vista === 'plataformas' && verCusto && (
        <section className="card">
          <h2>Taxas do contrato</h2>
          <p className="muted">É opcional. Com as taxas aqui, o sistema calcula sozinho quanto fica com cada app quando você não informar o que caiu na conta. Os valores de partida são os públicos; confira no painel de cada plataforma.</p>
          {plats.map((p) => (
            <fieldset key={p.id} className="plat-cfg">
              <legend>{nomeDe(p)}</legend>
              <div className="form-grid">
                <Field label="Nome">
                  {(id) => <input id={id} value={p.nome} maxLength={30} placeholder="Ex.: Keeta" onChange={(e) => mudarPlat(p.id, { nome: e.target.value })} />}
                </Field>
                <Field label="Comissão" hint="Do seu contrato, em % do pedido.">
                  {(id) => <NumberInput id={id} value={p.comissao} suffix="%" min={0} max={60} onChange={(v) => mudarPlat(p.id, { comissao: v })} />}
                </Field>
                <Field label="Taxa do pagamento pelo app" hint="Quando o cliente paga no app (cartão ou Pix).">
                  {(id) => <NumberInput id={id} value={p.taxaOnline} suffix="%" min={0} max={15} onChange={(v) => mudarPlat(p.id, { taxaOnline: v })} />}
                </Field>
                <Field label="Pedidos pagos pelo app" hint="Se uma parte paga na entrega, diminua.">
                  {(id) => <NumberInput id={id} value={p.pagoNoApp} suffix="%" min={0} max={100} integer onChange={(v) => mudarPlat(p.id, { pagoNoApp: v })} />}
                </Field>
                <Field label="Mensalidade" hint={p.limiteMensalidade ? `Só no mês em que passa de ${formatBRL(p.limiteMensalidade)}.` : 'Vazio = não tem.'}>
                  {(id) => <MoneyInput id={id} value={p.mensalidade || null} onChange={(v) => mudarPlat(p.id, { mensalidade: v ?? 0 })} />}
                </Field>
              </div>
              <label className="check">
                <input type="checkbox" checked={p.comissaoNaEntrega} onChange={(e) => mudarPlat(p.id, { comissaoNaEntrega: e.target.checked })} /> A comissão também é cobrada sobre a taxa de entrega (mesmo quando a loja entrega)
              </label>
              <div className="plat-cfg-fim">
                <span className="muted small">
                  Num pedido de R$ 50,00, {nomeDe(p)} fica com {formatBRL(Math.round(50 * descontoPct(p)))} e caem {formatBRL(Math.round(5000 - 50 * descontoPct(p)))} para a loja.
                </span>
                <button type="button" className="link-btn danger" onClick={() => salvarPlats((l) => l.filter((x) => x.id !== p.id))}>
                  Tirar {nomeDe(p)}
                </button>
              </div>
            </fieldset>
          ))}
          <h3>Adicionar plataforma</h3>
          <div className="plat-modelos">
            {MODELOS_PLATAFORMA.map((m) => {
              // a loja tem um plano só no iFood: com o iFood já cadastrado, o outro plano troca as taxas dele
              const ifood = m.chave.startsWith('ifood') ? plats.find((p) => p.id === 'ifood') : undefined;
              const igual = ifood && ifood.comissao === m.p.comissao;
              if (igual || (!ifood && m.p.nome && plats.some((p) => p.nome === m.p.nome))) return null;
              return (
                <button
                  key={m.chave}
                  type="button"
                  className="plat-modelo"
                  onClick={() => {
                    if (ifood) {
                      const { nome: _n, ...taxas } = m.p;
                      void _n;
                      mudarPlat('ifood', taxas);
                      toast(`Taxas do iFood trocadas para o ${m.rotulo.replace('iFood · ', '')}.`);
                      return;
                    }
                    const nova = novaPlataforma(m.chave, plats);
                    salvarPlats((l) => [...l, nova]);
                    setPlatId(nova.id);
                  }}
                >
                  <strong>
                    <Icon name={ifood ? 'undo' : 'plus'} /> {ifood ? `Trocar para ${m.rotulo.replace('iFood · ', '')}` : m.rotulo}
                  </strong>
                  <span>{m.texto}</span>
                </button>
              );
            })}
          </div>
          <Notice>Os nomes iFood, 99Food e outros são marcas de seus donos. O Orbitei não se conecta a essas plataformas: os valores são os que você lança.</Notice>
        </section>
      )}
    </div>
  );
}

function Estado({ a }: { a: Avaliacao }) {
  if (a.estado === 'semCusto') return <span className="muted small">Sem custo: preencha em Produtos</span>;
  if (a.estado === 'semPreco') return <span className="muted small">Sem preço</span>;
  if (a.estado === 'bom') return <mark className="mt mt-ok">Bom</mark>;
  if (a.estado === 'prejuizo') return <mark className="mt mt-acabou" title="O que cai da plataforma não paga o custo do produto">Dá prejuízo</mark>;
  return <mark className="mt mt-atencao" title={`No balcão sobra ${pct(a.sobraBalcaoPct)}`}>Sobra pouco</mark>;
}

/** A tela de todo dia: os lanches que saíram, o preço no app e a soma com o que a loja vendeu. */
function LancarNoApp({ app, produtos, vendas, dia, hoje, guardaPreco, r, mudar, aoLancar }: { app: Plataforma; produtos: Product[]; vendas: Venda[]; dia: string; hoje: string; guardaPreco: boolean; r: Rascunho; mudar: (fn: (r: Rascunho) => Rascunho) => void; aoLancar: (r: Rascunho, total: number) => void }) {
  const [busca, setBusca] = useState('');
  const [comEntrega, setComEntrega] = useState(false);
  const contraste = useContraste();
  const naLista = new Set(r.linhas.map((l) => l.id));
  const topo = useMemo(() => {
    const doApp = vendas.filter((v) => v.canal === app.id && !v.cancelada);
    return maisVendidos(doApp.length ? doApp : vendas, produtos, 14);
  }, [vendas, produtos, app.id]);
  const q = norm(busca.trim());
  const achados = q ? produtos.filter((p) => norm(p.nome).includes(q) || norm(p.categoria).includes(q)).slice(0, 8) : [];
  const passo = (p: Product) => (['g', 'ml'].includes(unidadeDeVenda(p)) ? 100 : 1);
  const mudarLinha = (id: string, patch: Partial<Rascunho['linhas'][number]>) => mudar((x) => ({ ...x, linhas: x.linhas.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const por = (p: Product) => {
    mudar((x) => (x.linhas.some((l) => l.id === p.id) ? { ...x, linhas: x.linhas.map((l) => (l.id === p.id ? { ...l, qtd: l.qtd + passo(p) } : l)) } : { ...x, linhas: [...x.linhas, { id: p.id, qtd: passo(p), preco: precoNa(p, app.id) }] }));
    setBusca('');
  };
  const linhas = r.linhas.flatMap((l) => {
    const p = produtos.find((x) => x.id === l.id);
    if (!p) return [];
    const un = unidadeDeVenda(p);
    return [{ ...l, p, un, total: Math.round((l.preco ?? 0) * (qtdNoProduto(p, l.qtd, un)?.toNumber() ?? 0)) }];
  });
  const total = linhas.reduce((a, l) => a + l.total, 0) + (r.entrega ?? 0);
  const semPreco = linhas.some((l) => !l.preco);
  const semQtd = linhas.some((l) => !(l.qtd > 0));
  const div = divisao(r, total);
  const noApp = r.formas.includes('app') ? Math.max(0, div.find((x) => x.forma === 'app')?.valor ?? 0) : 0;
  const noAppVale = r.formas.includes('app');
  const faltaValor = r.formas.length > 1 && div.slice(1).some((x) => !x.valor);
  const passouPago = r.formas.length > 1 && div[0].valor <= 0 && total > 0 && !faltaValor;
  const teto = noAppVale ? noApp : total;
  const passou = r.caiu != null && r.caiu > teto;
  const contrato = descontoPct(app);
  const previa = vendaNaPlataforma(linhas.map((l) => ({ produto: l.p, qtd: l.qtd, preco: l.preco ?? 0 })), app, new Date().toISOString(), undefined, r.entrega ?? 0, r.caiu, div.filter((x) => x.forma !== 'app').map((x) => ({ ...x, label: '', taxaPct: 0 })));
  const fica = previa?.taxa ?? 0;
  const ja = faturouNoDia(vendas, dia);
  const jaApp = ja.apps.find((a) => a.id === app.id)?.total ?? 0;
  const partes = [
    ...ja.apps.filter((a) => a.id !== app.id),
    ...(jaApp + total > 0 ? [{ id: app.id, nome: nomeDe(app), total: jaApp + total }] : []),
  ];
  const quando = dia === hoje ? 'hoje' : `em ${dataCurta(dia)}`;
  return (
    <>
      <div className="ap-grade">
        <section aria-label={`Lanches vendidos no ${nomeDe(app)}`}>
          <div className="ap-busca">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                placeholder="Escreva o nome do lanche"
                aria-label="Escreva o nome do lanche"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && achados[0]) {
                    e.preventDefault();
                    por(achados[0]);
                  } else if (e.key === 'Escape') setBusca('');
                }}
              />
            </label>
            {q && (
              <ul className="ap-achados">
                {achados.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => por(p)}>
                      <span>{p.nome}</span>
                      <small>{formatBRL(precoNa(p, app.id))}{unidadeDeVenda(p) === 'un' ? '' : ` / ${p.unidade}`}</small>
                    </button>
                  </li>
                ))}
                {!achados.length && <li className="muted">Nenhum item do cardápio com esse nome.</li>}
              </ul>
            )}
          </div>
          {linhas.length > 0 && (
            <div className="ap-linhas">
              <div className="ap-cab" aria-hidden="true">
                <span>Lanche</span>
                <span>Quantos</span>
                <span>Preço no app</span>
                <span>Total</span>
                <span />
              </div>
              {linhas.map((l) => (
                <div key={l.id} className="ap-linha">
                  <strong>{l.p.nome}</strong>
                  <span className="ap-qtd">
                    <button type="button" aria-label={`Diminuir ${l.p.nome}`} disabled={l.qtd <= passo(l.p)} onClick={() => mudarLinha(l.id, { qtd: Math.max(passo(l.p), l.qtd - passo(l.p)) })}>
                      <Icon name="minus" />
                    </button>
                    <input
                      inputMode="numeric"
                      aria-label={`Quantos ${l.p.nome}${l.un === 'un' ? '' : ` em ${l.un}`}`}
                      value={l.qtd || ''}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => mudarLinha(l.id, { qtd: Math.min(l.un === 'un' ? 999 : 99999, Number(e.target.value.replace(/\D/g, '')) || 0) })}
                    />
                    {l.un !== 'un' && <small>{l.un}</small>}
                    <button type="button" aria-label={`Aumentar ${l.p.nome}`} onClick={() => mudarLinha(l.id, { qtd: l.qtd + passo(l.p) })}>
                      <Icon name="plus" />
                    </button>
                  </span>
                  <MoneyInput ariaLabel={`Preço de ${l.p.nome} no ${nomeDe(app)}`} value={l.preco} onChange={(v) => mudarLinha(l.id, { preco: v })} />
                  <b>{formatBRL(l.total)}</b>
                  <button type="button" className="ap-tirar" aria-label={`Tirar ${l.p.nome}`} onClick={() => mudar((x) => ({ ...x, linhas: x.linhas.filter((y) => y.id !== l.id) }))}>
                    <Icon name="x" />
                  </button>
                </div>
              ))}
              {guardaPreco && <p className="muted small">O preço fica guardado para a próxima vez. Ele não muda o preço do balcão nem do cardápio.</p>}
            </div>
          )}
          {!q && topo.some((p) => !naLista.has(p.id)) && (
            <div className="ap-atalhos">
              <p>{linhas.length ? 'Pôr mais' : 'Toque no que saiu'}</p>
              {topo.filter((p) => !naLista.has(p.id)).slice(0, linhas.length ? 4 : 8).map((p) => (
                <button key={p.id} type="button" onClick={() => por(p)}>
                  <Icon name="plus" /> {p.nome}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="ap-total" aria-label={`Total no ${nomeDe(app)}`}>
          <h2>Total no {nomeDe(app)}</h2>
          <p className="ap-valor" aria-live="polite">{formatBRL(total)}</p>
          {jaApp > 0 && <p className="muted small">Já tem {formatBRL(jaApp)} do {nomeDe(app)} lançados {quando}. Este valor soma com eles.</p>}
          {comEntrega || r.entrega ? (
            <Field label="Taxa de entrega cobrada (opcional)">{(id) => <MoneyInput id={id} value={r.entrega} onChange={(v) => mudar((x) => ({ ...x, entrega: v }))} />}</Field>
          ) : (
            <button type="button" className="link-btn" onClick={() => setComEntrega(true)}>
              Pôr taxa de entrega
            </button>
          )}
          <div className="ap-pago" role="group" aria-label="Como pagaram">
            <p>Como pagaram? <small>Pode marcar mais de uma</small></p>
            <div>
              {FORMAS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={r.formas.includes(f)}
                  onClick={() => mudar((x) => {
                    const formas = x.formas.includes(f) ? x.formas.filter((y) => y !== f) : [...x.formas, f];
                    // muda o que o campo de baixo pergunta: o valor antigo não serve mais
                    return formas.length ? { ...x, formas, caiu: null, valores: { ...x.valores, [f]: null } } : x;
                  })}
                >
                  {nomeForma(f)}
                </button>
              ))}
            </div>
            {r.formas.length > 1 && div.map((x, i) => (
              <label key={x.forma}>
                <span>{nomeForma(x.forma)}</span>
                {i === 0 ? <b>{formatBRL(Math.max(0, x.valor))}</b> : <MoneyInput ariaLabel={`Valor em ${nomeForma(x.forma)}`} value={r.valores[x.forma] ?? null} onChange={(v) => mudar((y) => ({ ...y, valores: { ...y.valores, [x.forma]: v } }))} />}
              </label>
            ))}
            {passouPago && <p className="field-error">As formas marcadas passam do total. Confira os valores.</p>}
          </div>
          <Field label={noAppVale ? 'Quanto vai cair na conta? (opcional)' : `Quanto o ${nomeDe(app)} cobra por estas vendas? (opcional)`} hint={noAppVale && r.formas.length > 1 ? `Da parte paga no app: ${formatBRL(noApp)}.` : undefined} erro={passou ? `Não pode ser maior que ${formatBRL(teto)}.` : undefined}>
            {(id) => <MoneyInput id={id} value={r.caiu} onChange={(v) => mudar((x) => ({ ...x, caiu: v }))} />}
          </Field>
          {total > 0 && !passou && (r.caiu != null || contrato > 0) ? (
            <p className="ap-ficou">
              <span>Fica com o {nomeDe(app)}{r.caiu == null ? ', pelo contrato' : ''}</span>
              <b>{formatBRL(fica)}</b>
            </p>
          ) : (
            !passou && contrato === 0 && <p className="muted small">Se não souber agora, deixe vazio e informe depois.</p>
          )}
          <Button icon="check" disabled={!linhas.length || semPreco || semQtd || passou || passouPago || faltaValor} onClick={() => aoLancar(r, total)}>
            {dia === hoje ? 'Somar ao dia' : `Somar ao dia ${dataCurta(dia)}`}
          </Button>
          {semPreco && <p className="small">Falta o preço no app em um dos lanches.</p>}
          {faltaValor && linhas.length > 0 && <p className="small">Falta o valor de uma das formas de pagamento.</p>}
          {semQtd && <p className="small">Falta a quantidade em um dos lanches.</p>}
        </section>
      </div>

      <section className="ap-faturou" aria-label="Faturamento do dia" style={{ '--ap-contraste': contraste } as CSSProperties}>
        <div>
          <span>Loja</span>
          <strong>{formatBRL(ja.loja)}</strong>
        </div>
        {partes.map((a) => (
          <div key={a.id} className="mais">
            <span>{a.nome}</span>
            <strong>{formatBRL(a.total)}</strong>
          </div>
        ))}
        <div className="igual">
          <span>{total > 0 ? 'Vai fechar' : 'Faturou'} {quando}</span>
          <strong>{formatBRL(ja.total + total)}</strong>
        </div>
      </section>
    </>
  );
}

/** O que já foi lançado: para conferir, completar o que caiu na conta e não lançar duas vezes. */
function Lancadas({ vendas, informar, cancelar }: { vendas: Venda[]; informar?: (v: Venda, caiu: number) => void; cancelar?: (v: Venda) => void }) {
  const [aberta, setAberta] = useState<string | null>(null);
  const [caiu, setCaiu] = useState<number | null>(null);
  if (!vendas.length) return null;
  return (
    <section className="card">
      <h2>Já lançados</h2>
      <ul className="plat-lancadas">
        {vendas.map((v) => (
          <li key={v.id} className={v.cancelada ? 'cancelada' : ''}>
            <span>
              <strong>{v.pagamentoLabel}</strong>, {dataCurta(diaLocal(v.quando))}
              <small className="muted block">{v.itens.map((i) => `${i.qtd}${i.unidade === 'un' ? '×' : ` ${i.unidade}`} ${i.nome}`).join(', ')}{v.entrega ? ` + entrega ${formatBRL(v.entrega)}` : ''}{v.pagamentos ? `. ${v.pagamentos.map((p) => `${p.forma.startsWith('app:') ? 'No app' : p.label} ${formatBRL(p.valor)}`).join(', ')}` : ''}</small>
            </span>
            <span className="num">
              <strong>{formatBRL(v.total)}</strong>
              <small className="muted block">{v.cancelada ? 'Cancelado' : v.taxaAInformar ? 'falta a comissão' : `${v.pagamentoLabel} ficou com ${formatBRL(ficouComApp(v))}`}</small>
            </span>
            {!v.cancelada && (
              <span className="ap-acoes">
                {informar && (
                  <button type="button" className="link-btn" aria-expanded={aberta === v.id} onClick={() => { setAberta(aberta === v.id ? null : v.id); setCaiu(v.taxaAInformar ? null : parteNoApp(v) > 0 ? parteNoApp(v) - ficouComApp(v) : ficouComApp(v)); }}>
                    {v.taxaAInformar ? 'Informar' : 'Corrigir'} {parteNoApp(v) > 0 ? 'quanto caiu' : 'a comissão'}
                  </button>
                )}
                {cancelar && (
                  <button type="button" className="link-btn danger" onClick={() => cancelar(v)} aria-label={`Cancelar lançamento de ${formatBRL(v.total)}`}>
                    Cancelar
                  </button>
                )}
              </span>
            )}
            {aberta === v.id && informar && !v.cancelada && (
              <form
                className="ap-informar"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (caiu == null || caiu > (parteNoApp(v) || v.total)) return;
                  informar(v, caiu);
                  setAberta(null);
                }}
              >
                <Field label={parteNoApp(v) > 0 ? 'Quanto caiu na conta' : `Quanto o ${v.pagamentoLabel} cobrou`} erro={caiu != null && caiu > (parteNoApp(v) || v.total) ? `Não pode ser maior que ${formatBRL(parteNoApp(v) || v.total)}.` : undefined}>
                  {(id) => <MoneyInput id={id} value={caiu} onChange={setCaiu} />}
                </Field>
                <Button type="submit" disabled={caiu == null || caiu > (parteNoApp(v) || v.total)}>Salvar</Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
