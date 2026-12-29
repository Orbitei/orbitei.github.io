import { plural } from '../core/plural';
import { useMemo, useState } from 'react';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Field, MoneyInput, Notice, NumberInput, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import {
  avaliar,
  comPrecoNa,
  descontoPct,
  lancadas,
  MODELOS_PLATAFORMA,
  novaPlataforma,
  plataformasDaLoja,
  precoNa,
  resumoMes,
  temPrecoProprio,
  vendaNaPlataforma,
  type Avaliacao,
  type Plataforma,
} from '../core/plataformas';
import { unidadeDeVenda } from '../core/vendas';
import { usePapel, useQuem } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';
import type { Product, Settings } from '../types';

type Aba = 'lancar' | 'precos' | 'plataformas';

const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pct = (v: number | null) => (v == null ? '—' : `${String(v).replace('.', ',')}%`);
const nomeDe = (p: Plataforma) => p.nome || 'Sem nome';

/**
 * Vendas por outras plataformas (iFood, 99Food…), lançadas à mão: entram no caixa e nos relatórios
 * com o nome da plataforma e a comissão já descontada; cada produto pode ter um preço em cada uma.
 */
export default function Plataformas() {
  useDocumentTitle('iFood e outros apps');
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const papel = usePapel();
  const quem = useQuem();
  const verCusto = pode(papel, 'custos');
  const mexePreco = pode(papel, 'produtos');
  const { config, lista } = state;
  const plats = plataformasDaLoja(config);
  const [aba, setAba] = useState<Aba>(plats.length || !verCusto ? 'lancar' : 'plataformas');
  const [platId, setPlatId] = useState(plats[0]?.id ?? '');
  const plat = plats.find((p) => p.id === platId) ?? plats[0];

  const produtos = useMemo(() => lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')), [lista.produtos]);
  const mes = hojeISO().slice(0, 7);

  const salvarPlats = (fn: (l: Plataforma[]) => Plataforma[]) => act.config((s: Settings) => {
    const { ifood: _velho, ...resto } = s;
    void _velho;
    return { ...resto, plataformas: fn(plataformasDaLoja(s)) };
  });
  const mudarPlat = (id: string, patch: Partial<Plataforma>) => salvarPlats((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const abas: [Aba, string][] = [['lancar', 'Lançar vendas'], ...(verCusto ? ([['precos', 'Preços nas plataformas']] as [Aba, string][]) : []), ...(verCusto ? ([['plataformas', 'Minhas plataformas']] as [Aba, string][]) : [])];

  return (
    <div className="page plataformas">
      <PageHeader titulo="iFood e outros apps" subtitulo="Vendeu pelo iFood, 99Food ou outro app? Lance aqui: a venda entra no caixa e nos relatórios com o nome da plataforma e a comissão já descontada, e você vê se o preço de lá está bom." />

      {plats.length > 0 && (
        <div className="plat-resumo" role="group" aria-label="Plataformas neste mês">
          {plats.map((p) => {
            const r = resumoMes(config.vendas ?? [], p, mes);
            return (
              <div key={p.id}>
                <span>{nomeDe(p)} · este mês</span>
                <strong>{formatBRL(r.vendido)}</strong>
                <small>
                  {r.pedidos} {plural(r.pedidos, 'lançamento', 'lançamentos')} · ficou {formatBRL(r.taxas + r.mensalidade)} · caiu {formatBRL(r.repasse)}
                </small>
              </div>
            );
          })}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Outras plataformas">
        {abas.map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={aba === k} className={`tab${aba === k ? ' on' : ''}`} onClick={() => setAba(k)}>
            {t}
          </button>
        ))}
      </div>

      {(aba === 'lancar' || aba === 'precos') && plats.length > 1 && plat && (
        <div className="plat-escolha" role="radiogroup" aria-label="Plataforma">
          {plats.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === plat.id} className={`chip${p.id === plat.id ? ' on' : ''}`} onClick={() => setPlatId(p.id)}>
              {nomeDe(p)}
            </button>
          ))}
        </div>
      )}

      {aba === 'lancar' &&
        (plat ? (
          <>
            <Lancar
              key={plat.id}
              plat={plat}
              produtos={produtos}
              aoLancar={(itens, dia, entrega) => {
                const v = vendaNaPlataforma(itens, plat, `${dia}T${new Date().toTimeString().slice(0, 8)}`, quem, entrega);
                if (!v) return false;
                act.registrarVenda(v);
                toast(`Venda do ${v.pagamentoLabel} lançada: ${formatBRL(v.total)}. Ficou com a plataforma ${formatBRL(v.taxa)}.`);
                return true;
              }}
            />
            <Lancadas vendas={lancadas(config.vendas ?? [], plats)} plats={plats} cancelar={pode(papel, 'vender') ? async (id) => { const v = (config.vendas ?? []).find((x) => x.id === id); if (v && (await confirm({ titulo: `Cancelar o lançamento de ${formatBRL(v.total)} do ${v.pagamentoLabel}?`, mensagem: 'A venda sai dos relatórios e os produtos voltam para o estoque.', confirmar: 'Cancelar lançamento', perigo: true }))) act.cancelarVenda(id); } : undefined} />
          </>
        ) : (
          <Empty icon="truck" titulo="Cadastre a primeira plataforma">
            {verCusto ? 'Em “Minhas plataformas”, escolha iFood, 99Food ou outra e preencha a comissão do seu contrato.' : 'Peça ao dono ou ao gerente para cadastrar as plataformas (iFood, 99Food…) que a loja usa.'}
          </Empty>
        ))}

      {aba === 'precos' && verCusto && plat && (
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

      {aba === 'plataformas' && verCusto && (
        <section className="card">
          <h2>Minhas plataformas</h2>
          <p className="muted">Cadastre onde você vende e as taxas do seu contrato. Os valores de partida são os públicos; confira no painel de cada plataforma.</p>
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

function Lancar({ plat, produtos, aoLancar }: { plat: Plataforma; produtos: Product[]; aoLancar: (itens: { produto: Product; qtd: number }[], dia: string, entrega: number) => boolean }) {
  const [busca, setBusca] = useState('');
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [dia, setDia] = useState(hojeISO());
  const [entrega, setEntrega] = useState<number | null>(null);
  const lista = useMemo(() => {
    const q = norm(busca.trim());
    return q ? produtos.filter((p) => norm(p.nome).includes(q) || norm(p.categoria).includes(q)) : produtos;
  }, [produtos, busca]);
  const escolhidos = produtos.filter((p) => (qtd[p.id] ?? 0) > 0);
  const total = escolhidos.reduce((a, p) => {
    const un = unidadeDeVenda(p);
    const q = (qtd[p.id] ?? 0) / (un === 'g' || un === 'ml' ? 1000 : 1);
    return a + Math.round((precoNa(p, plat.id) ?? 0) * q);
  }, 0);
  const passo = (p: Product) => (unidadeDeVenda(p) === 'g' || unidadeDeVenda(p) === 'ml' ? 100 : 1);
  return (
    <section className="card">
      <h2>O que saiu no {nomeDe(plat)}</h2>
      <p className="muted">Lance pedido por pedido ou o total do dia. Os preços são os do {nomeDe(plat)} (aba “Preços nas plataformas”); o estoque sai igual a uma venda no balcão.</p>
      <div className="plat-topo">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Buscar produto" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <label className="plat-campo">
          Taxa de entrega cobrada
          <MoneyInput ariaLabel="Taxa de entrega cobrada dos clientes" value={entrega} onChange={setEntrega} />
        </label>
        <label className="plat-campo">
          Dia da venda
          <input type="date" value={dia} max={hojeISO()} onChange={(e) => setDia(e.target.value || hojeISO())} />
        </label>
      </div>
      <ul className="plat-lista">
        {lista.map((p) => {
          const n = qtd[p.id] ?? 0;
          const un = unidadeDeVenda(p);
          return (
            <li key={p.id} className={n > 0 ? 'on' : ''}>
              <span className="plat-nome">
                <strong>{p.nome}</strong>
                <small className="muted">
                  {formatBRL(precoNa(p, plat.id))}
                  {temPrecoProprio(p, plat.id) ? ` no ${nomeDe(plat)}` : ''}
                  {un !== 'un' ? ` / ${p.unidade}` : ''}
                </small>
              </span>
              <span className="plat-qtd">
                <button type="button" className="icon-btn" aria-label={`Tirar ${p.nome}`} onClick={() => setQtd((q) => ({ ...q, [p.id]: Math.max(0, n - passo(p)) }))} disabled={n === 0}>
                  <Icon name="minus" />
                </button>
                <span aria-live="polite">{n > 0 ? `${n}${un === 'un' ? '' : ` ${un}`}` : '0'}</span>
                <button type="button" className="icon-btn" aria-label={`Pôr ${p.nome}`} onClick={() => setQtd((q) => ({ ...q, [p.id]: n + passo(p) }))}>
                  <Icon name="plus" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="plat-fim">
        <span>
          {escolhidos.length} {plural(escolhidos.length, 'produto', 'produtos')}{entrega ? ` + entrega ${formatBRL(entrega)}` : ''} · <strong>{formatBRL(total + (entrega ?? 0))}</strong>
        </span>
        <Button
          icon="check"
          disabled={!escolhidos.length}
          onClick={() => {
            if (aoLancar(escolhidos.map((p) => ({ produto: p, qtd: qtd[p.id] })), dia, entrega ?? 0)) {
              setQtd({});
              setEntrega(null);
            }
          }}
        >
          Lançar venda do {nomeDe(plat)}
        </Button>
      </div>
    </section>
  );
}

/** O que já foi lançado: para conferir e não lançar duas vezes. */
function Lancadas({ vendas, plats, cancelar }: { vendas: import('../types').Venda[]; plats: Plataforma[]; cancelar?: (id: string) => void }) {
  if (!vendas.length) return null;
  const nome = (id?: string) => nomeDe(plats.find((p) => p.id === id) ?? ({ nome: '' } as Plataforma));
  return (
    <section className="card">
      <h2>Últimos lançamentos</h2>
      <ul className="plat-lancadas">
        {vendas.map((v) => (
          <li key={v.id} className={v.cancelada ? 'cancelada' : ''}>
            <span>
              <strong>{nome(v.canal)}</strong> · {new Date(v.quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
              <small className="muted block">{v.itens.map((i) => `${i.qtd}${i.unidade === 'un' ? '×' : ` ${i.unidade}`} ${i.nome}`).join(', ')}{v.entrega ? ` + entrega ${formatBRL(v.entrega)}` : ''}</small>
            </span>
            <span className="num">
              <strong>{formatBRL(v.total)}</strong>
              <small className="muted block">{v.cancelada ? 'Cancelada' : `ficou ${formatBRL(v.taxa)}`}</small>
            </span>
            {cancelar && !v.cancelada && (
              <button type="button" className="link-btn danger" onClick={() => cancelar(v.id)} aria-label={`Cancelar lançamento de ${formatBRL(v.total)}`}>
                Cancelar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
