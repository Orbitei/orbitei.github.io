import type { CSSProperties } from 'react';
import { itemCozinha } from '../core/cozinha';
import { formatBRL } from '../core/money';
import { escolhaDoPedido } from '../core/pedidoVenda';
import type { Pedido, Settings } from '../types';
import { imprimirBobina } from '../ui/imprimir';
import { lerImpressora } from '../ui/impressora';

/** Comanda do pedido em papel térmico: itens grandes para a cozinha, endereço e pagamento para quem entrega. */
export function TicketPedido({ p, config, loja, papel }: { p: Pedido; config: Settings; loja: string; papel: 58 | 80 }) {
  const e = escolhaDoPedido(p, config);
  const pag = /Pagamento: ([^·\n(]+)/.exec(p.obs)?.[1]?.trim();
  const base: CSSProperties = { fontFamily: 'Arial, sans-serif', fontSize: papel === 58 ? '9pt' : '11pt', color: '#000', background: '#fff', lineHeight: 1.25, padding: '2mm 3mm 5mm', boxSizing: 'border-box', width: '100%', overflowWrap: 'anywhere' };
  const risco: CSSProperties = { borderTop: '0.3mm dashed #000', margin: '2mm 0' };
  const lados: CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: '2mm' };
  const total = p.total + (e.entrega ?? 0);
  return (
    <div style={base}>
      <div style={{ ...lados, fontSize: '0.85em' }}>
        <span>{loja}</span>
        <span>{new Date(p.criado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <div style={{ fontWeight: 700, fontSize: '1.5em', marginTop: '1mm' }}>{p.nome || 'Sem nome'}</div>
      <div style={{ fontWeight: 700 }}>{e.retirada ? 'RETIRADA' : 'ENTREGA'}</div>
      <div style={risco} />
      {p.itens.map(itemCozinha).map((i, k) => (
        <div key={k} style={{ display: 'flex', gap: '2mm', marginBottom: '1.6mm' }}>
          <strong style={{ fontSize: '1.35em', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{i.n ? `${i.n}x` : i.qtd}</strong>
          <span>
            <strong style={{ fontSize: '1.2em', lineHeight: 1.15 }}>{i.nome}</strong>
            {i.mais && <span style={{ display: 'block' }}>+ {i.mais}</span>}
          </span>
        </div>
      ))}
      {e.recado && <div style={{ border: '0.5mm solid #000', padding: '1.5mm 2mm', fontWeight: 700, whiteSpace: 'pre-line' }}>{e.recado}</div>}
      <div style={risco} />
      {!e.retirada && p.endereco && <div style={{ fontWeight: 700 }}>{p.endereco}</div>}
      {p.telefone && <div>{p.telefone}</div>}
      <div style={{ ...lados, marginTop: '1.5mm', fontWeight: 700, fontSize: '1.2em' }}>
        <span>Total</span>
        <span>{formatBRL(total)}</span>
      </div>
      {!e.retirada && e.entrega == null && <div>+ entrega a combinar</div>}
      {pag && <div>Pagamento: {pag}{e.troco ? `, troco para ${e.troco}` : ''}</div>}
      <div style={{ marginTop: '2mm', fontSize: '0.8em' }}>Não é documento fiscal</div>
    </div>
  );
}

export const imprimirPedido = (p: Pedido, config: Settings, loja: string) => {
  const { papel } = lerImpressora();
  return imprimirBobina(<TicketPedido p={p} config={config} loja={loja} papel={papel} />, papel, `Pedido ${p.nome}`);
};

/** Pedido inventado, para testar o papel. */
export const pedidoDeTeste = (): Pedido => ({ id: 'teste', criado: new Date().toISOString(), nome: 'Pedido de teste', telefone: '(00) 00000-0000', endereco: 'Rua do Teste, 10, Centro', obs: 'Entrega (grátis) · Pagamento: Pix\nSem cebola', itens: [{ n: 'Hambúrguer da casa + Bacon, Queijo', g: 2, t: 4000, u: 'un' }, { n: 'Batata frita', g: 1, t: 1500, u: 'un' }], total: 5500, origem: '', situacao: 'novo' });
