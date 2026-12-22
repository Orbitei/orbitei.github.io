import { useMemo, useState } from 'react';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Field, MoneyInput, Notice, NumberInput, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import { avaliarIfood, descontoIfoodPct, ifoodDaLoja, PLANOS_IFOOD, precoNoIfood, resumoIfoodMes, vendaIfood, type ConfigIfood, type PlanoIfood } from '../core/ifood';
import { unidadeDeVenda } from '../core/vendas';
import { usePapel, useQuem } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';
import type { Product } from '../types';

type Aba = 'lancar' | 'precos' | 'plano';

const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pct = (v: number | null) => (v == null ? '—' : `${String(v).replace('.', ',')}%`);

/**
 * iFood lançado à mão: o que vendeu no iFood entra nas vendas (com a comissão como taxa),
 * cada produto tem o seu preço no iFood, e o sistema diz se esse preço paga a comissão.
 */
export default function Ifood() {
  useDocumentTitle('iFood');
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const papel = usePapel();
  const quem = useQuem();
  const verCusto = pode(papel, 'custos');
  const mexePreco = pode(papel, 'produtos');
  const { config, lista } = state;
  const cfg = ifoodDaLoja(config);
  const [aba, setAba] = useState<Aba>('lancar');

  const produtos = useMemo(() => lista.produtos.filter((p) => precoNoIfood(p) != null).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')), [lista.produtos]);
  const mes = hojeISO().slice(0, 7);
  const resumo = useMemo(() => resumoIfoodMes(config.vendas ?? [], config, mes), [config, mes]);

  const salvarPrecoIfood = (p: Product, v: number | null) => act.salvarProduto({ ...p, ...(v && v > 0 && v !== p.venda ? { precoIfood: v } : { precoIfood: undefined }) });
  const mudarCfg = (patch: Partial<ConfigIfood>) => act.config((s) => ({ ...s, ifood: { ...ifoodDaLoja(s), ...patch } }));

  return (
    <div className="page ifood">
      <PageHeader titulo="iFood" subtitulo="Lance aqui o que vendeu no iFood. A venda entra no caixa e nos relatórios já com a comissão descontada, e você vê se o preço de lá está bom." />

      <div className="ifood-resumo" role="group" aria-label="iFood neste mês">
        <div><span>Vendido no iFood este mês</span><strong>{formatBRL(resumo.vendido)}</strong><small>{resumo.pedidos} lançamento(s)</small></div>
        <div><span>Ficou com o iFood</span><strong>{formatBRL(resumo.taxas + resumo.mensalidade)}</strong><small>{descontoIfoodPct(cfg).toString().replace('.', ',')}% por pedido{resumo.mensalidade ? ` + mensalidade de ${formatBRL(resumo.mensalidade)}` : ''}</small></div>
        <div><span>Cai para a loja</span><strong>{formatBRL(resumo.repasse)}</strong><small>{resumo.vendido > 0 && resumo.vendido < cfg.limiteMensalidade ? `Abaixo de ${formatBRL(cfg.limiteMensalidade)} no mês não paga mensalidade` : 'antes do custo dos produtos'}</small></div>
      </div>

      <div className="tabs" role="tablist" aria-label="iFood">
        {([['lancar', 'Lançar vendas'], ...(verCusto ? [['precos', 'Preços no iFood']] : []), ...(verCusto ? [['plano', 'Plano e taxas']] : [])] as [Aba, string][]).map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={aba === k} className={`tab${aba === k ? ' on' : ''}`} onClick={() => setAba(k)}>
            {t}
          </button>
        ))}
      </div>

      {aba === 'lancar' && <Lancar produtos={produtos} aoLancar={(itens, dia, entrega) => {
        const v = vendaIfood(itens, config, `${dia}T${new Date().toTimeString().slice(0, 8)}`, quem, entrega);
        if (!v) return false;
        act.registrarVenda(v);
        toast(`Venda do iFood lançada: ${formatBRL(v.total)}. Ficou com o iFood ${formatBRL(v.taxa)}.`);
        return true;
      }} />}

      {aba === 'precos' && verCusto && (
        <section className="card">
          <h2>O preço no iFood está bom?</h2>
          <p className="muted">
            O iFood fica com {descontoIfoodPct(cfg).toString().replace('.', ',')}% de cada pedido. O sugerido mantém a mesma margem que você usa na Precificação ({config.margem.modo === 'markup' ? 'markup' : 'margem'} de {config.margem.valor}%), já pagando o iFood e os impostos. Deixe o preço do iFood vazio para usar o mesmo do balcão.
          </p>
          <div className="table-scroll">
            <table className="table ifood-precos">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th className="num">Custo</th>
                  <th className="num">Balcão</th>
                  <th className="num">No iFood</th>
                  <th className="num">iFood fica</th>
                  <th className="num">Sobra</th>
                  <th>Como está</th>
                </tr>
              </thead>
              <tbody>
                {produtos.map((p) => {
                  const a = avaliarIfood(p, config);
                  return (
                    <tr key={p.id}>
                      <td className="strong">{p.nome}<small className="muted block">{p.categoria}</small></td>
                      <td className="num">{formatBRL(a.custo)}</td>
                      <td className="num">{formatBRL(p.venda)}</td>
                      <td className="num">
                        {mexePreco ? <MoneyInput ariaLabel={`Preço de ${p.nome} no iFood`} value={p.precoIfood ?? null} placeholder={p.venda != null ? (p.venda / 100).toFixed(2).replace('.', ',') : '0,00'} onChange={(v) => salvarPrecoIfood(p, v)} /> : formatBRL(a.preco)}
                      </td>
                      <td className="num muted">{a.preco != null ? formatBRL(a.ifood) : '—'}</td>
                      <td className="num strong">{a.sobra != null ? <>{formatBRL(a.sobra)}<small className="muted block">{pct(a.sobraPct)}</small></> : '—'}</td>
                      <td>
                        <Estado a={a} />
                        {a.sugerido != null && a.estado !== 'bom' && a.estado !== 'semCusto' && mexePreco && (
                          <button type="button" className="link-btn" onClick={() => salvarPrecoIfood(p, a.sugerido)}>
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
          <p className="muted small">“Sobra” é o que fica para a loja depois do custo do produto, do iFood e dos impostos, antes das despesas fixas. A entrega (motoboy) no plano Básico e as embalagens entram no custo: cadastre na Ficha técnica.</p>
        </section>
      )}

      {aba === 'plano' && verCusto && (
        <section className="card">
          <h2>Seu plano no iFood</h2>
          <div className="ifood-planos" role="radiogroup" aria-label="Plano do iFood">
            {(Object.keys(PLANOS_IFOOD) as PlanoIfood[]).map((k) => (
              <label key={k} className={`ifood-plano${cfg.plano === k ? ' on' : ''}`}>
                <input type="radio" name="plano-ifood" checked={cfg.plano === k} onChange={() => mudarCfg({ ...PLANOS_IFOOD[k].cfg, pagoNoApp: cfg.pagoNoApp })} />
                <strong>{PLANOS_IFOOD[k].nome}</strong>
                <span>{PLANOS_IFOOD[k].texto} · {PLANOS_IFOOD[k].cfg.comissao}% de comissão</span>
              </label>
            ))}
          </div>
          <div className="form-grid">
            <Field label="Comissão do iFood" hint="Do seu contrato. O padrão é o valor público do plano.">
              {(id) => <NumberInput id={id} value={cfg.comissao} suffix="%" min={0} max={60} onChange={(v) => mudarCfg({ comissao: v })} />}
            </Field>
            <Field label="Taxa do pagamento pelo app" hint="Cobrada quando o cliente paga no iFood (cartão ou Pix).">
              {(id) => <NumberInput id={id} value={cfg.taxaOnline} suffix="%" min={0} max={15} onChange={(v) => mudarCfg({ taxaOnline: v })} />}
            </Field>
            <Field label="Pedidos pagos pelo app" hint="Se uma parte paga na entrega (dinheiro), diminua.">
              {(id) => <NumberInput id={id} value={cfg.pagoNoApp} suffix="%" min={0} max={100} integer onChange={(v) => mudarCfg({ pagoNoApp: v })} />}
            </Field>
            <Field label="Mensalidade" hint={`Só no mês em que o iFood passa de ${formatBRL(cfg.limiteMensalidade)}.`}>
              {(id) => <MoneyInput id={id} value={cfg.mensalidade} allowEmpty={false} onChange={(v) => mudarCfg({ mensalidade: v ?? 0 })} />}
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={cfg.comissaoNaEntrega !== false} onChange={(e) => mudarCfg({ comissaoNaEntrega: e.target.checked })} /> A comissão também é cobrada sobre a taxa de entrega (mesmo quando a loja entrega)
          </label>
          <Notice>Com estes números, o iFood fica com <strong>{descontoIfoodPct(cfg).toString().replace('.', ',')}%</strong> de cada pedido. Num pedido de R$ 50,00, caem {formatBRL(Math.round(5000 * (1 - descontoIfoodPct(cfg) / 100)))} para a loja.</Notice>
        </section>
      )}
    </div>
  );
}

function Estado({ a }: { a: ReturnType<typeof avaliarIfood> }) {
  if (a.estado === 'semCusto') return <span className="muted small">Sem custo: preencha em Produtos</span>;
  if (a.estado === 'semPreco') return <span className="muted small">Sem preço</span>;
  if (a.estado === 'bom') return <mark className="mt mt-ok">Bom</mark>;
  if (a.estado === 'prejuizo') return <mark className="mt mt-acabou" title="O que cai do iFood não paga o custo do produto">Dá prejuízo</mark>;
  return <mark className="mt mt-atencao" title={`No balcão sobra ${pct(a.sobraBalcaoPct)}`}>Sobra pouco</mark>;
}

function Lancar({ produtos, aoLancar }: { produtos: Product[]; aoLancar: (itens: { produto: Product; qtd: number }[], dia: string, entrega: number) => boolean }) {
  const [entrega, setEntrega] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [dia, setDia] = useState(hojeISO());
  const lista = useMemo(() => {
    const q = norm(busca.trim());
    return q ? produtos.filter((p) => norm(p.nome).includes(q) || norm(p.categoria).includes(q)) : produtos;
  }, [produtos, busca]);
  const escolhidos = produtos.filter((p) => (qtd[p.id] ?? 0) > 0);
  const total = escolhidos.reduce((a, p) => {
    const un = unidadeDeVenda(p);
    const q = (qtd[p.id] ?? 0) / (un === 'g' || un === 'ml' ? 1000 : 1);
    return a + Math.round((precoNoIfood(p) ?? 0) * q);
  }, 0);
  const passo = (p: Product) => (unidadeDeVenda(p) === 'g' || unidadeDeVenda(p) === 'ml' ? 100 : 1);
  return (
    <section className="card">
      <h2>O que saiu no iFood</h2>
      <p className="muted">Pode lançar pedido por pedido ou o total do dia. Os preços usados são os do iFood (aba “Preços no iFood”); o estoque sai igual a uma venda no balcão.</p>
      <div className="ifood-topo">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Buscar produto" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <label className="ifood-dia">
          Taxa de entrega cobrada
          <MoneyInput ariaLabel="Taxa de entrega cobrada dos clientes" value={entrega} onChange={setEntrega} />
        </label>
        <label className="ifood-dia">
          Dia da venda
          <input type="date" value={dia} max={hojeISO()} onChange={(e) => setDia(e.target.value || hojeISO())} />
        </label>
      </div>
      <ul className="ifood-lista">
        {lista.map((p) => {
          const n = qtd[p.id] ?? 0;
          const un = unidadeDeVenda(p);
          return (
            <li key={p.id} className={n > 0 ? 'on' : ''}>
              <span className="ifood-nome">
                <strong>{p.nome}</strong>
                <small className="muted">{formatBRL(precoNoIfood(p))}{p.precoIfood ? ' no iFood' : ''}{un !== 'un' ? ` / ${p.unidade}` : ''}</small>
              </span>
              <span className="ifood-qtd">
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
      <div className="ifood-fim">
        <span>
          {escolhidos.length} produto(s){entrega ? ` + entrega ${formatBRL(entrega)}` : ''} · <strong>{formatBRL(total + (entrega ?? 0))}</strong>
        </span>
        <Button icon="check" disabled={!escolhidos.length} onClick={() => { if (aoLancar(escolhidos.map((p) => ({ produto: p, qtd: qtd[p.id] })), dia, entrega ?? 0)) { setQtd({}); setEntrega(null); } }}>
          Lançar venda do iFood
        </Button>
      </div>
    </section>
  );
}
