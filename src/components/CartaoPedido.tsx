import { imprimirPedido } from './TicketPedido';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Pedido, Venda } from '../types';
import { formatBRL } from '../core/money';
import { escolhaDoPedido, vendaLigada } from '../core/pedidoVenda';
import { diaLocal, formasPdv } from '../core/vendas';
import { useHoje } from '../ui/hoje';
import { conferirPedido } from '../core/conferePedido';
import { cuponsDe } from '../core/cupons';
import { normalizarWhatsapp, vitrineDe } from '../core/vitrine';
import { useApp } from '../state/store';
import { Icon } from '../ui/icons';
import { Button, Chip, MoneyInput, Notice } from '../ui/ui';

const gramas = (g: number) => (g >= 1000 ? `${String(g / 1000).replace('.', ',')} kg` : `${g} g`);
export const quandoPedido = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hoje = new Date().toDateString() === d.toDateString();
  return `${hoje ? 'hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
const ORIGEM: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', panfleto: 'panfleto', placa: 'QR da loja' };

interface Props {
  p: Pedido;
  /** o cliente mandou outro pedido no lugar deste */
  trocado?: Pedido;
  cupomRepetido: boolean;
  podeEditar: boolean;
  podeExcluir: boolean;
  ocupado: boolean;
  entregar: (forma: string, entrega: number, dia?: Date) => void;
  desfazer: (v: Venda) => void;
  avisar: (retirada: boolean) => void;
  abrirNoPdv: (forma: string, entrega: number) => void;
  cancelar: () => void;
  voltar: () => void;
  excluir: () => void;
}

/** Um pedido do catálogo: confere o pagamento e a entrega e, num toque, vira venda. */
export function CartaoPedido({ p, trocado, cupomRepetido, podeEditar, podeExcluir, ocupado, entregar, desfazer, avisar, abrirNoPdv, cancelar, voltar, excluir }: Props) {
  const { state } = useApp();
  const e = escolhaDoPedido(p, state.config);
  const [forma, setForma] = useState(e.forma);
  const [entrega, setEntrega] = useState<number | null>(e.entrega);
  // "a combinar": a venda só fecha com a taxa escrita (ou "sem taxa"), senão ela entra faltando dinheiro
  const [cobrarTaxa, setCobrarTaxa] = useState(false);
  // pedido de ontem marcado hoje: a venda é do dia do pedido, a não ser que a loja diga que foi hoje
  const hoje = useHoje();
  const deAntes = !Number.isNaN(Date.parse(p.criado)) && diaLocal(p.criado) < hoje;
  const [noDiaDoPedido, setNoDiaDoPedido] = useState(true);
  const semTaxa = !e.retirada && e.entrega == null && entrega == null;
  const novo = p.situacao === 'novo';
  const total = p.total + (novo ? entrega ?? 0 : 0);
  const venda = p.situacao === 'novo' ? undefined : vendaLigada(p, state.config.vendas ?? []);
  const pausada = !venda && !!p.vendaPausada && (state.config.vendasPausadas ?? []).some((v) => v.id === p.vendaPausada);
  const feita = venda && !venda.cancelada;
  const vit = vitrineDe(state.loja);
  const confere = novo ? conferirPedido(p, state.lista.produtos, state.config, cuponsDe(vit.cupons), vit.kits ?? []) : null;
  return (
    <article className={`card ped ${p.situacao}`}>
      <header className="ped-topo">
        <div>
          <h2>
            {p.nome || 'Sem nome'} {p.comConta && <Chip tone="info">Cliente com conta</Chip>} {novo && p.pronto && <Chip tone="ok">Pronto na cozinha</Chip>}
          </h2>
          <small className="muted">
            {quandoPedido(p.criado)}
            {p.origem ? ` · veio do ${ORIGEM[p.origem] ?? p.origem}` : ''}
          </small>
        </div>
        <button type="button" className="link ped-imprimir" onClick={() => void imprimirPedido(p, state.config, state.loja.nomeFantasia)}>Imprimir</button>
        <strong className="ped-total">{formatBRL(feita ? venda.total : total)}</strong>
      </header>
      {(p.endereco || p.telefone) && (
        <p className="ped-end">
          {p.endereco}
          {p.telefone && (
            <>
              {p.endereco ? <br /> : null}
              <span className="muted">WhatsApp: {p.telefone}</span>
            </>
          )}
        </p>
      )}
      <ul className="ped-itens">
        {p.itens.map((i, k) => (
          <li key={k}>
            <span>
              <strong>{i.u ? `${i.g} ×` : gramas(i.g)}</strong> {i.n}
              {i.u ? <small className="muted"> ({i.u})</small> : null}
            </span>
            <span>{formatBRL(i.t)}</span>
          </li>
        ))}
        {!!p.desconto && (
          <li>
            <span>Cupom {p.cupom}</span>
            <span>− {formatBRL(p.desconto)}</span>
          </li>
        )}
      </ul>
      {e.recado && <p className="ped-obs">“{e.recado}”</p>}
      {trocado && novo && (
        <Notice tone="warn">
          O cliente mudou de ideia e mandou <strong>outro pedido {quandoPedido(trocado.criado)}</strong>, no lugar deste. Confira e cancele este.
        </Notice>
      )}
      {confere?.itens != null && (
        <Notice tone="warn">
          Os itens somam <strong>{formatBRL(p.itens.reduce((a, i) => a + i.t, 0))}</strong>, mas pelo cardápio de agora dariam <strong>{formatBRL(confere.itens)}</strong>. Se você não mudou o preço, confira com o cliente.
        </Notice>
      )}
      {confere?.cupom && (
        <Notice tone="warn">
          O cupom <strong>{p.cupom}</strong> não vale para este pedido: ele não está entre os seus cupons ativos ou o desconto veio maior. Confira antes de dar o desconto.
        </Notice>
      )}
      {cupomRepetido && (
        <Notice tone="warn">
          O cupom <strong>{p.cupom}</strong> deste panfleto já foi usado em outro pedido. Confira antes de dar o desconto.
        </Notice>
      )}
      {novo && (
        <div className="ped-pag">
          <label>
            <span>Pagamento{e.troco ? ` · troco para ${e.troco}` : ''}</span>
            <select value={forma} onChange={(x) => setForma(x.target.value)}>
              {!forma && <option value="">Escolha</option>}
              {formasPdv(state.config)
                .filter((f) => f.id !== 'fiado')
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
            </select>
          </label>
          {deAntes && (
            <label>
              <span>Dia da venda</span>
              <select value={noDiaDoPedido ? 'pedido' : 'hoje'} onChange={(x) => setNoDiaDoPedido(x.target.value === 'pedido')}>
                <option value="pedido">{new Date(p.criado).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</option>
                <option value="hoje">Hoje</option>
              </select>
            </label>
          )}
          {!e.retirada && (
            <div>
              <span aria-hidden="true">Taxa de entrega</span>
              <MoneyInput ariaLabel="Taxa de entrega" value={entrega} onChange={setEntrega} />
            </div>
          )}
        </div>
      )}
      {novo && semTaxa && (
        <Notice tone={cobrarTaxa ? 'bad' : 'warn'}>
          Entrega <strong>a combinar</strong>: escreva a taxa antes de marcar como entregue.{' '}
          <button type="button" className="link" onClick={() => setEntrega(0)}>
            Foi sem taxa
          </button>
        </Notice>
      )}
      {p.situacao === 'entregue' && (
        <p className={`ped-venda ${feita ? '' : 'falta'}`}>
          {feita ? (
            <>
              <Icon name="check" size={16} /> Venda registrada · {venda.pagamentoLabel}
              {venda.entrega ? ` · entrega ${formatBRL(venda.entrega)}` : ''}
            </>
          ) : pausada ? (
            'Está no PDV esperando você receber.'
          ) : venda?.cancelada ? (
            'A venda deste pedido foi cancelada.'
          ) : (
            p.vendaPausada ? 'Está aberta no PDV, ainda sem receber.' : 'Sem venda ligada a este pedido.'
          )}
        </p>
      )}
      <div className="row-gap wrap">
        {novo && (
          <Button icon="check" disabled={ocupado || !forma} onClick={() => (semTaxa ? setCobrarTaxa(true) : entregar(forma, entrega ?? 0, deAntes ? (noDiaDoPedido ? new Date(p.criado) : new Date()) : undefined))}>
            Entregue · {formatBRL(total)}
          </Button>
        )}
        {novo && normalizarWhatsapp(p.telefone) && (
          <Button variant="secondary" icon="send" onClick={() => avisar(e.retirada)}>
            {e.retirada ? 'Avisar que está pronto' : 'Avisar que saiu'}
          </Button>
        )}
        {novo && (
          <Button variant="ghost" icon="cart" onClick={() => abrirNoPdv(forma, entrega ?? 0)}>
            Mudar no PDV
          </Button>
        )}
        {novo && (
          <Button variant="ghost" icon="x" onClick={cancelar}>
            Cancelar
          </Button>
        )}
        {feita && podeEditar && (
          <Link to={`/vendas?editar=${venda.id}`} className="btn btn-secondary">
            <Icon name="edit" /> Editar venda
          </Link>
        )}
        {feita && (
          <Button variant="ghost" icon="undo" onClick={() => desfazer(venda)}>
            Desfazer
          </Button>
        )}
        {pausada && (
          <Link to="/vendas" className="btn btn-secondary">
            <Icon name="cart" /> Receber no PDV
          </Link>
        )}
        {(p.situacao === 'cancelado' || (p.situacao === 'entregue' && !feita && !pausada)) && (
          <Button variant="ghost" icon="undo" onClick={voltar}>
            Voltar para novos
          </Button>
        )}
        {podeExcluir && !novo && (
          <Button variant="ghost" icon="trash" disabled={ocupado} onClick={excluir}>
            Excluir
          </Button>
        )}
      </div>
    </article>
  );
}
