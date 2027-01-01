import './movimento.css';
import { useEffect, useMemo, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { useApp } from '../state/store';
import { Empty, Indicadores, Notice } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import { plural } from '../core/plural';
import { linkParaMandar } from '../core/vitrine';
import { linkZapTexto } from '../core/zapLink';
import { diaLocal } from '../core/vendas';
import { periodoAnterior, periodoDe, type Atalho } from '../core/relatorios';
import { INICIO_VISITAS, mensagemQuemPediu, movimento, pctTexto, type VisitaDia } from '../core/movimento';
import type { Pedido } from '../types';

const PERIODOS: { id: Atalho; rotulo: string }[] = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: '7d', rotulo: '7 dias' },
  { id: '30d', rotulo: '30 dias' },
  { id: 'mes', rotulo: 'Este mês' },
];
const inicioDoDia = (d: string) => new Date(`${d}T00:00:00`).toISOString();
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');

/** Quantas pessoas entraram no catálogo, quantas pediram, de onde vieram e quem pediu. */
export function MovimentoCardapio() {
  const { fase, servico } = useNuvem();
  const { pedidos: vivos } = usePedidos();
  const { state } = useApp();
  const [atalho, setAtalho] = useState<Atalho>('7d');
  const hoje = diaLocal(new Date());
  const periodo = useMemo(() => periodoDe(atalho), [atalho, hoje]); // eslint-disable-line react-hooks/exhaustive-deps
  const antes = periodoAnterior(periodo);
  const [dias, setDias] = useState<Record<string, VisitaDia> | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [antigos, setAntigos] = useState<Pedido[]>([]);
  const ligado = fase === 'conectado' && !!servico;

  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    setFalhou(false);
    setDias(null);
    servico!.visitasEntre(antes.de < INICIO_VISITAS ? INICIO_VISITAS : antes.de, periodo.ate).then((v) => vivo && setDias(v)).catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [ligado, servico, antes.de, periodo.ate]);

  // os pedidos ao vivo cobrem 30 dias; o dia que ficar de fora no começo do período vem à parte
  useEffect(() => {
    const corte = new Date(Date.now() - 30 * 864e5).toISOString();
    const de = inicioDoDia(periodo.de);
    setAntigos([]);
    if (!ligado || de >= corte) return;
    let vivo = true;
    servico!.pedidosEntre(de, corte).then((l) => vivo && setAntigos(l)).catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [ligado, servico, periodo.de]);

  const pedidos = useMemo(() => {
    const ids = new Set(vivos.map((p) => p.id));
    return [...vivos, ...antigos.filter((p) => !ids.has(p.id))];
  }, [vivos, antigos]);
  const m = useMemo(() => movimento(dias ?? {}, pedidos, periodo, hoje), [dias, pedidos, periodo, hoje]);
  const link = linkParaMandar(window.location.href, 'whatsapp');

  if (!ligado) return <Notice tone="info">Entre com a internet ligada para ver o movimento do seu cardápio.</Notice>;
  const max = Math.max(...m.origens.map((o) => o.visitas), 1);
  const dif = m.visitasAntes ? Math.round(((m.visitas - m.visitasAntes) / m.visitasAntes) * 100) : null;
  return (
    <>
      <div className="rel-atalhos mov-periodo" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <button key={p.id} type="button" className={`chip-btn ${atalho === p.id ? 'on' : ''}`} aria-pressed={atalho === p.id} onClick={() => setAtalho(p.id)}>
            {p.rotulo}
          </button>
        ))}
      </div>
      {falhou && <Notice tone="warn">Não consegui buscar as visitas. Confira a internet e abra esta tela de novo.</Notice>}
      <Indicadores
        itens={[
          { rotulo: 'Visitas', valor: dias ? m.visitas : '…', nota: dif == null ? 'Quem abriu o cardápio' : `${dif >= 0 ? '+' : ''}${dif}% que no período anterior (${m.visitasAntes})` },
          { rotulo: 'Pedidos enviados', valor: m.pedidos, nota: 'Sem contar os cancelados' },
          { rotulo: 'Viraram pedido', valor: dias && m.conversao != null ? pctTexto(m.conversao) : '—', nota: dias && m.pedidos > m.visitas ? 'Há mais pedidos que visitas contadas' : 'Pedidos ÷ visitas' },
          { rotulo: 'Valor dos pedidos', valor: formatBRL(m.valor), nota: 'Sem a taxa de entrega' },
        ]}
      />
      {dias && m.dica && <Notice tone="info">{m.dica}</Notice>}

      <div className="mov-dois">
        <section className="card">
          <h2>Entraram e pediram</h2>
          <Linha rotulo="Entraram" valor={m.visitas} max={Math.max(m.visitas, m.pedidos, 1)} />
          <Linha rotulo="Enviaram o pedido" valor={m.pedidos} max={Math.max(m.visitas, m.pedidos, 1)} />
        </section>
        <section className="card">
          <h2>De onde vieram</h2>
          {m.origens.length === 0 ? (
            <p className="muted">Nenhuma visita neste período.</p>
          ) : (
            m.origens.map((o) => <Linha key={o.id} rotulo={o.nome} valor={o.visitas} max={max} extra={`${o.pedidos} ${plural(o.pedidos, 'pedido', 'pedidos')}`} neutra />)
          )}
        </section>
      </div>

      <section className="card">
        <h2>Quem pediu ({m.quem.length})</h2>
        {m.quem.length === 0 ? (
          <Empty icon="sacola" titulo="Nenhum pedido neste período">Os pedidos feitos no cardápio aparecem aqui, com o nome e o WhatsApp de quem pediu.</Empty>
        ) : (
          <ul className="mov-quem">
            {m.quem.map((q) => {
              const msg = mensagemQuemPediu(q, state.loja.nomeFantasia, link);
              return (
                <li key={q.chave}>
                  <span className="mov-av" aria-hidden="true">{q.nome.slice(0, 2).toUpperCase()}</span>
                  <div>
                    <strong>{q.nome}</strong>
                    <small>
                      {q.pedidos} {plural(q.pedidos, 'pedido', 'pedidos')}, {formatBRL(q.total)}. {q.diasSemPedir >= 7 ? `Não pede há ${q.diasSemPedir} dias` : `Último: ${quando(q.ultimo)}`}
                    </small>
                  </div>
                  {q.telefone ? (
                    <a className="btn btn-secondary btn-sm" href={linkZapTexto(q.telefone, msg.texto)} target="_blank" rel="noopener noreferrer" aria-label={`${msg.rotulo}: ${q.nome}, no WhatsApp`}>
                      <Icon name="send" /> {msg.rotulo}
                    </a>
                  ) : (
                    <small className="muted">Sem WhatsApp</small>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">O botão abre o WhatsApp com a mensagem pronta. Você confere e envia.</p>
      </section>

      <details className="card mov-como">
        <summary>Como estes números são contados</summary>
        <ul>
          <li>São visitas, não pessoas: quem entra hoje e volta amanhã conta duas vezes.</li>
          <li>O contador começou em 15/12/2026.</li>
          <li>Os aparelhos em que alguém da loja entrou no sistema não contam mais, no mesmo navegador. As visitas de antes de 27/12/2026 ainda têm os seus testes.</li>
          <li>Até 27/12/2026, parte de quem veio do Instagram e do WhatsApp entrou como “Link direto”.</li>
          <li>“Enviaram o pedido” é quem tocou em enviar no cardápio, mesmo que não tenha mandado a mensagem no WhatsApp.</li>
          <li>De quem só entrou, o sistema não sabe nome nem número.</li>
        </ul>
      </details>
    </>
  );
}

function Linha({ rotulo, valor, max, extra, neutra }: { rotulo: string; valor: number; max: number; extra?: string; neutra?: boolean }) {
  return (
    <div className={`mov-linha${neutra ? ' neutra' : ''}`}>
      <span>{rotulo}</span>
      <span className="mov-trilho" aria-hidden="true">
        <i style={{ width: `${valor ? Math.max(2, (valor / max) * 100) : 0}%` }} />
      </span>
      <b>
        {valor}
        {extra && <small>{extra}</small>}
      </b>
    </div>
  );
}
