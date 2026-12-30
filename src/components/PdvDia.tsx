import type { CSSProperties } from 'react';
import type { Venda } from '../types';
import { andarDia, porHora } from '../core/pdvTela';
import { formatBRL } from '../core/money';
import { plural } from '../core/plural';
import { type ResumoVendas } from '../core/vendas';
import type { TipoResumo } from '../core/resumoZap';
import { Button, Empty, Notice } from '../ui/ui';
import { useHoje } from '../ui/hoje';
import { useContraste } from '../ui/contraste';
import { contaDoDia, type ResumoInvestido } from '../core/investimento';
import { ComprasDoDia } from './CompraDoDia';
import { Icon } from '../ui/icons';

interface Props {
  dia: string;
  setDia: (d: string) => void;
  vendas: Venda[];
  res: ResumoVendas;
  /** variação contra o mesmo dia da semana passada, em % */
  pctSemana: number | null;
  verCusto: boolean;
  /** lucro e compras do dia (plano Completo) */
  verLucro: boolean;
  qtdTexto: (q: number, un: string) => string;
  mandar: (t: TipoResumo) => void;
  recibo: (v: Venda) => void;
  editar: (v: Venda) => void;
  cancelar: (v: Venda) => void;
  /** vendas daqui que são de pedidos feitos em outro dia */
  deOutroDia: { venda: Venda; criado: string }[];
  acertarDia: (l: { venda: Venda; criado: string }[], mover: boolean) => void;
  /** o que a loja comprou no dia (só dono e gerente) */
  compras: ResumoInvestido | null;
  abrirCompra: boolean;
  aoAbrirCompra: () => void;
}

/** PDV → Vendas do dia: total, pagamentos, mais vendidos, todas as vendas e o resumo do WhatsApp. */
export function PdvDia({ dia, setDia, vendas, res, pctSemana, verCusto, verLucro, qtdTexto, mandar, recibo, editar, cancelar, deOutroDia, acertarDia, compras, abrirCompra, aoAbrirCompra }: Props) {
  const hoje = useHoje();
  const datas = [...new Set(deOutroDia.map((x) => new Date(x.criado).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })))];
  const horas = porHora(vendas);
  const contraste = useContraste();
  const conta = contaDoDia(vendas, compras?.total ?? 0);
  const pico = Math.max(0, ...horas.map((h) => h.total));
  const nome = dia === hoje ? 'Vendido hoje' : dia === andarDia(hoje, -1) ? 'Vendido ontem' : `Vendido em ${dia.split('-').reverse().slice(0, 2).join('/')}`;
  return (
    <>
      <div className="pd-linha">
        <div className="pd-dia">
          <button type="button" className="icon-btn" aria-label="Dia anterior" onClick={() => setDia(andarDia(dia, -1))}>
            <Icon name="chevron" />
          </button>
          <input type="date" aria-label="Dia" value={dia} max={hoje} onChange={(e) => setDia(e.target.value || hoje)} />
          <button type="button" className="icon-btn" aria-label="Próximo dia" disabled={dia >= hoje} onClick={() => setDia(andarDia(dia, 1))}>
            <Icon name="chevron" />
          </button>
          {dia !== hoje && (
            <button type="button" className="link-btn" onClick={() => setDia(hoje)}>
              Hoje
            </button>
          )}
        </div>
        <div className="pd-zap" role="group" aria-label="Mandar resumo no WhatsApp">
          <Button icon="send" onClick={() => mandar('dia')} disabled={vendas.length === 0}>
            Mandar o dia
          </Button>
          {/* faturamento de semana e mês é só de quem vê custos */}
          {verLucro && (
            <>
              <Button variant="secondary" onClick={() => mandar('semana')} title="De segunda até o dia escolhido">
                Semana
              </Button>
              <Button variant="secondary" onClick={() => mandar('mes')} title="Do dia 1 até o dia escolhido">
                Mês
              </Button>
            </>
          )}
        </div>
      </div>
      {deOutroDia.length > 0 && (
        <Notice tone="warn">
          {deOutroDia.length} {plural(deOutroDia.length, 'venda deste dia é de pedido feito', 'vendas deste dia são de pedidos feitos')} em {datas.join(', ')} ({formatBRL(deOutroDia.reduce((a, x) => a + x.venda.total, 0))}), {plural(deOutroDia.length, 'marcado', 'marcados')} como entregue depois.
          <span className="pd-acertar">
            <Button onClick={() => acertarDia(deOutroDia, true)}>Passar para o dia do pedido</Button>
            <button type="button" className="link-btn" onClick={() => acertarDia(deOutroDia, false)}>
              Deixar neste dia
            </button>
          </span>
        </Notice>
      )}
      {compras && compras.total > 0 && (
        <section className="dia-conta" aria-label="O dinheiro do dia" style={{ '--ap-contraste': contraste } as CSSProperties}>
          <div>
            <span>Faturou</span>
            <strong>{formatBRL(conta.faturou)}</strong>
          </div>
          {conta.taxas > 0 && (
            <div>
              <span>Taxas</span>
              <strong>{formatBRL(conta.taxas)}</strong>
            </div>
          )}
          {conta.entregas > 0 && (
            <div>
              <span>Entregador</span>
              <strong>{formatBRL(conta.entregas)}</strong>
            </div>
          )}
          {conta.fiado > 0 && (
            <div>
              <span>Fiado a receber</span>
              <strong>{formatBRL(conta.fiado)}</strong>
            </div>
          )}
          <div>
            <span>Investiu</span>
            <strong>{formatBRL(conta.investiu)}</strong>
          </div>
          <div className="igual">
            <span>Ficou do dia</span>
            <strong>{conta.ficou < 0 ? `− ${formatBRL(-conta.ficou)}` : formatBRL(conta.ficou)}</strong>
          </div>
          <p>Não é o lucro: o que foi comprado e não vendido ainda está no estoque. O lucro conta só o custo do que saiu.</p>
        </section>
      )}
      {compras && <ComprasDoDia r={compras} dia={dia} titulo={dia === hoje ? 'Compras de hoje' : `Compras de ${dia.split('-').reverse().slice(0, 2).join('/')}`} abrirJa={abrirCompra} aoAbrir={aoAbrirCompra} />}
      {vendas.length === 0 ? (
        <section className="card">
          <Empty icon="cart" titulo="Nenhuma venda neste dia">
            As vendas registradas aparecem aqui, com o fechamento do dia.
          </Empty>
        </section>
      ) : (
        <>
          <div className="pd-topo">
            <section className="pd-total" aria-label={nome}>
              <p>{nome}</p>
              <h2>{formatBRL(res.total)}</h2>
              <ul>
                <li>
                  <b>{res.vendas}</b> {plural(res.vendas, 'venda', 'vendas')}
                  {res.canceladas > 0 && ` (${res.canceladas} ${plural(res.canceladas, 'cancelada', 'canceladas')})`}
                </li>
                <li>
                  <b>{formatBRL(res.ticketMedio)}</b> por venda
                </li>
                {/* caixa não vê lucro (entrega o custo) */}
                {verLucro && (
                  <li title="Total menos o custo dos produtos, as taxas e o entregador (sem despesas fixas)">
                    <b>{formatBRL(res.lucroBruto)}</b> {res.semCusto > 0 ? 'de lucro parcial' : 'de lucro estimado'}
                  </li>
                )}
                {res.descontos > 0 && (
                  <li>
                    <b>{formatBRL(res.descontos)}</b> em descontos
                  </li>
                )}
                {pctSemana != null && (
                  <li>
                    <b>
                      {pctSemana >= 0 ? '+' : ''}
                      {pctSemana}%
                    </b>{' '}
                    que na semana passada
                  </li>
                )}
              </ul>
              {verLucro && res.semCusto > 0 && <p className="pd-nota">Falta o custo de {formatBRL(res.semCusto)} em vendas: o lucro real é menor.</p>}
              {horas.length > 1 && (
                <div className="pd-horas" role="img" aria-label={`Vendido por hora: ${horas.map((h) => `${h.hora}h ${formatBRL(h.total)}`).join(', ')}`}>
                  {horas.map((h) => (
                    <div key={h.hora} title={`${h.hora}h: ${formatBRL(h.total)}`}>
                      <i className={h.total === pico ? 'pico' : ''} style={{ height: `${Math.max(3, Math.round((h.total / pico) * 78))}px` }} />
                      <span>{h.hora}h</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="card">
              <h3>Como pagaram</h3>
              <ul className="pd-pag">
                {res.porPagamento.map((p) => (
                  <li key={p.label}>
                    <span>
                      {p.label} <small className="muted">{p.vendas} {plural(p.vendas, 'venda', 'vendas')}</small>
                    </span>
                    <strong>{formatBRL(p.total)}</strong>
                    <i aria-hidden="true">
                      <u style={{ width: `${res.total > 0 ? Math.round((p.total / res.total) * 100) : 0}%` }} />
                    </i>
                  </li>
                ))}
              </ul>
              {res.entregas > 0 && <p className="muted small">Entregador (taxas de entrega): − {formatBRL(res.entregas)}</p>}
              {res.taxas > 0 && <p className="muted small">Taxas de maquininhas e apps: − {formatBRL(res.taxas)}</p>}
            </section>
            <section className="card">
              <h3>Mais vendidos</h3>
              <ol className="pd-top">
                {res.maisVendidos.slice(0, 3).map((p, i) => (
                  <li key={p.nome}>
                    <b aria-hidden="true">{i + 1}</b>
                    <span>{p.nome}</span>
                    <strong>{formatBRL(p.total)}</strong>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <section className="card">
            <h3>Todas as vendas</h3>
            <ul className="pd-vendas">
              {vendas.map((v) => (
                <li key={v.id} className={v.cancelada ? 'cancelada' : ''}>
                  {v.canal ? <span className="muted">App</span> : <time dateTime={v.quando}>{new Date(v.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>}
                  <div>
                    <strong>{v.canal ? v.pagamentoLabel : v.cliente || 'Balcão'}</strong>
                    <span>{v.itens.map((i) => `${i.nome} (${qtdTexto(i.qtd, i.unidade)})`).join(', ')}</span>
                    <small className="muted">
                      {[v.por && `por ${v.por}`, v.lancadaEm && 'lançada depois', v.editada && 'corrigida', v.cupom && `cupom ${v.cupom}`].filter(Boolean).join(', ')}
                    </small>
                  </div>
                  <span className="pd-forma">{v.cancelada ? <span className="chip chip-bad">cancelada</span> : v.canal ? v.pagamentos?.map((p) => (p.forma.startsWith('app:') ? 'Pago no app' : p.label)).join(' + ') ?? 'Pago no app' : v.pagamentoLabel}</span>
                  <strong className="pd-valor">{formatBRL(v.total)}</strong>
                  <span className="pd-acoes">
                    {!v.cancelada && (
                      <>
                        {!v.canal && (
                        <button type="button" className="icon-btn" aria-label={`Mandar recibo da venda de ${formatBRL(v.total)} no WhatsApp`} title="Recibo no WhatsApp" onClick={() => recibo(v)}>
                          <Icon name="send" />
                        </button>
                        )}
                        {verCusto && !v.canal && (
                          <button type="button" className="icon-btn" aria-label={`Editar venda de ${formatBRL(v.total)}`} title="Editar venda" onClick={() => editar(v)}>
                            <Icon name="edit" />
                          </button>
                        )}
                        <button type="button" className="icon-btn danger" aria-label={`Cancelar venda de ${formatBRL(v.total)}`} title="Cancelar venda" onClick={() => cancelar(v)}>
                          <Icon name="x" />
                        </button>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
