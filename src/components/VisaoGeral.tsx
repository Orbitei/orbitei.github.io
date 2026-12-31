import { usePlano } from '../ui/plano';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useNuvem, usePode } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { LOJA_ID } from '../core/lojaAtual';
import { custoDoTexto } from '../core/adicionais';
import { contaDoDia, investido } from '../core/investimento';
import { completarCustos, noPeriodo, periodoDe } from '../core/relatorios';
import { INICIO_VISITAS, movimento, pctTexto, type VisitaDia } from '../core/movimento';
import { DIAS_MINIMOS, faltaHistorico, indicadores, JANELAS, recomendacoes, type Janela } from '../core/visaoGeral';
import { vitrineDe } from '../core/vitrine';
import { formatBRL } from '../core/money';
import { plural } from '../core/plural';
import { useHoje } from '../ui/hoje';
import { useContraste } from '../ui/contraste';
import './visaoGeral.css';

const chave = (k: string) => `orbitei-geral-${LOJA_ID || 'aparelho'}-${k}`;
const ler = <T,>(k: string, padrao: T): T => {
  try {
    return JSON.parse(localStorage.getItem(chave(k)) ?? 'null') ?? padrao;
  } catch {
    return padrao;
  }
};
const guardar = (k: string, v: unknown) => {
  try {
    localStorage.setItem(chave(k), JSON.stringify(v));
  } catch {
    /* sem armazenamento */
  }
};
/** "Agora não" vale 14 dias, neste aparelho. */
const ESPERA = 14 * 864e5;

/**
 * Os números da loja e o que pode melhorar. Três cores da loja: a base no fundo, a dominante no quadro de vendas
 * e a de contraste só no pico, na variação e na marca de cada dica.
 */
export function VisaoGeral() {
  const { state } = useApp();
  const { config, lista, loja } = state;
  const { fase, servico } = useNuvem();
  const { pedidos } = usePedidos();
  const [janela, setJanela] = useState<Janela>(() => ler<Janela>('janela', '7d'));
  const [adiadas, setAdiadas] = useState<Record<string, number>>(() => ler('adiadas', {}));
  const hoje = useHoje();

  // visitas dos últimos 30 dias, uma leitura só para as três janelas
  const [visitas, setVisitas] = useState<Record<string, VisitaDia> | null>(null);
  useEffect(() => {
    if (fase !== 'conectado' || !servico) return;
    let vivo = true;
    servico.visitasEntre(periodoDe('30d').de, hoje).then((v) => vivo && setVisitas(v)).catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [fase, servico, hoje]);

  const vendas = useMemo(() => completarCustos(config.vendas ?? [], lista.produtos, (t) => custoDoTexto(t, config)).vendas, [config, lista.produtos]);
  const x = useMemo(() => indicadores(vendas, lista.produtos, janela), [vendas, lista.produtos, janela, hoje]); // eslint-disable-line react-hooks/exhaustive-deps
  const { tem, trancada } = usePlano();
  const completo = tem('completo');
  const podeCusto = usePode('custos') && completo;
  const inv = investido(config.investimentos, config.lotes, x.periodo.de, x.periodo.ate);
  const doPeriodo = noPeriodo(vendas, x.periodo);
  const mov = useMemo(() => movimento(visitas ?? {}, pedidos, periodoDe(janela)), [visitas, pedidos, janela, hoje]); // eslint-disable-line react-hooks/exhaustive-deps
  const dicas = useMemo(() => {
    const v = vitrineDe(loja);
    const mes = movimento(visitas ?? {}, pedidos, periodoDe('30d'));
    const emCombo = new Set([...(v.grupos ?? []).flatMap((g) => g.itens.map((i) => i.produtoId)), ...(v.kits ?? []).flatMap((k) => k.itens.map((i) => i.produtoId)), ...(config.restaurante?.combos ?? []).flatMap((c) => JSON.stringify(c).match(/"produtoId":"([^"]+)"/g)?.map((m) => m.slice(13, -1)) ?? [])]);
    return recomendacoes({ vendas, produtos: lista.produtos, clientes: config.clientes ?? [], horarios: v.horarios, visitas30: visitas ? mes.visitas : null, pedidos30: mes.pedidos, emCombo });
  }, [vendas, lista.produtos, config.clientes, config.restaurante, loja, visitas, pedidos]);
  const agora = Date.now();
  const mostrar = dicas.filter((r) => !trancada(r.to) && !(adiadas[r.id] && agora - adiadas[r.id] < ESPERA)).slice(0, 3);
  const falta = faltaHistorico(vendas, hoje);

  const cor = useContraste();

  const j = JANELAS.find((k) => k.id === janela)!;
  const pico = Math.max(0, ...x.barras.map((b) => b.total));
  const desdeVisitas = periodoDe(janela).de < INICIO_VISITAS;
  const origens = mov.origens.filter((o) => o.pedidos > 0).sort((a, b) => b.pedidos - a.pedidos).slice(0, 3);

  return (
    <div className="vg" style={{ '--vg-contraste': cor } as React.CSSProperties}>
      <div className="vg-periodo" role="group" aria-label="Período">
        {JANELAS.map((k) => (
          <button key={k.id} type="button" aria-pressed={janela === k.id} onClick={() => { setJanela(k.id); guardar('janela', k.id); }}>
            {k.nome}
          </button>
        ))}
      </div>

      <div className="vg-grade">
        <section className="vg-vendido" aria-label={j.titulo}>
          <p>{j.titulo}</p>
          <p className="vg-total">{formatBRL(x.total)}</p>
          <p>
            {x.variacao == null ? (
              !x.vendas ? 'Nenhuma venda neste período' : janela === 'hoje' ? 'Sem venda até esta hora na semana passada' : 'Ainda não há período anterior para comparar'
            ) : x.variacao === 0 ? (
              `Igual ao período anterior`
            ) : (
              <>
                <b className="vg-var">{Math.abs(x.variacao)}% {x.variacao > 0 ? 'a mais' : 'a menos'}</b> {j.antes}
              </>
            )}
          </p>
          {podeCusto && inv.total > 0 && (
            <p>
              Investiu {formatBRL(inv.total)} em compras e ficou com <b>{formatBRL(contaDoDia(doPeriodo, inv.total).ficou)}</b>
            </p>
          )}
          {x.barras.length > 1 && (
            <div className={`vg-barras n-${janela}`} role="img" aria-label={`${j.titulo}: ${x.barras.map((b) => `${b.rotulo} ${formatBRL(b.total)}`).join(', ')}`}>
              {x.barras.map((b, i) => (
                <div key={b.id} title={`${b.rotulo}: ${formatBRL(b.total)}`} className={pico > 0 && b.total === pico ? 'pico' : ''}>
                  <i style={{ height: `${pico ? Math.max(3, Math.round((b.total / pico) * 100)) : 3}px` }} />
                  <span>{janela === '30d' && i % 5 !== 4 ? '' : b.rotulo}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <dl className="vg-numeros">
          <div>
            <dt>Lucro estimado</dt>
            <dd>{!completo ? <Link to="/planos">Ver no Completo</Link> : x.vendas ? formatBRL(x.lucro) : '–'}</dd>
            <small>{!completo ? 'quanto sobra do que você vendeu' : !x.vendas ? 'sem vendas' : x.semCusto > 0 ? `falta o custo de ${formatBRL(x.semCusto)} em vendas` : x.semTaxa > 0 ? `falta informar a comissão de ${formatBRL(x.semTaxa)} nos apps` : `${x.margem}% do vendido, antes das despesas fixas`}</small>
          </div>
          <div>
            <dt>Valor por venda</dt>
            <dd>{x.vendas ? formatBRL(x.ticket) : '–'}</dd>
            <small>
              {x.vendas} {plural(x.vendas, 'venda', 'vendas')}
            </small>
          </div>
          <div>
            <dt>Visitas no cardápio</dt>
            <dd>{visitas ? mov.visitas : '–'}</dd>
            <small>{!visitas ? 'sem leitura agora' : mov.conversao != null ? `${pctTexto(mov.conversao)} viraram pedido` : `${mov.pedidos} ${plural(mov.pedidos, 'pedido', 'pedidos')}`}{visitas && desdeVisitas ? ', contadas desde 15/12' : ''}</small>
          </div>
          {tem('plus') && <div>
            <dt>Clientes que voltaram</dt>
            <dd>{x.clientes ? x.voltaram : '–'}</dd>
            <small>{x.clientes ? `de ${x.clientes} com nome na venda` : 'ponha o cliente na venda para contar'}</small>
          </div>}
        </dl>
      </div>

      <section className="vg-dicas" aria-labelledby="vg-dicas-t">
        <h2 id="vg-dicas-t">O que pode melhorar</h2>
        {mostrar.length > 0 ? (
          <ul>
            {mostrar.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.titulo}</strong>
                  <p>{r.motivo}</p>
                </div>
                <span>
                  <button
                    type="button"
                    className="link-btn"
                    aria-label={`Agora não: ${r.titulo}`}
                    onClick={() => {
                      const n = { ...adiadas, [r.id]: Date.now() };
                      setAdiadas(n);
                      guardar('adiadas', n);
                    }}
                  >
                    Agora não
                  </button>
                  <Link to={r.to} className="btn btn-secondary">
                    {r.acao}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{dicas.length ? 'Você já viu as dicas de agora.' : falta ? 'Ainda juntando informações da loja.' : 'Nada pedindo atenção: os números estão equilibrados.'}</p>
        )}
        {falta > 0 && <p className="vg-nota">Dicas sobre dia fraco e item parado precisam de {DIAS_MINIMOS} dias de vendas. {falta === 1 ? 'Falta 1.' : `Faltam ${falta}.`}</p>}
      </section>

      {(x.maisVendidos.length > 0 || origens.length > 0) && (
        <div className="vg-listas">
          {x.maisVendidos.length > 0 && (
            <section>
              <h2>Mais vendidos</h2>
              <ol>
                {x.maisVendidos.map((p) => (
                  <li key={p.nome}>
                    <span>{p.nome}</span>
                    <small>{formatBRL(p.total)}</small>
                    <b>{p.qtd}</b>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {origens.length > 0 && (
            <section>
              <h2>De onde vieram os pedidos</h2>
              <ol>
                {origens.map((o) => (
                  <li key={o.id}>
                    <span>{o.nome}</span>
                    <b>{o.pedidos}</b>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
      {completo && (
        <Link to="/relatorios" className="vg-mais">
          Ver relatórios completos
        </Link>
      )}
    </div>
  );
}
