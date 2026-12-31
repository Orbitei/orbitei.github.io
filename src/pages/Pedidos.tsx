import { usePlano } from '../ui/plano';
import { useVerPedidos } from '../ui/verPedidos';
import { linkZapTexto } from '../core/zapLink';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Notice, PageHeader } from '../ui/ui';
import { CartaoPedido, quandoPedido } from '../components/CartaoPedido';
import { caixaAberto } from '../core/caixa';
import { formatBRL } from '../core/money';
import { diaLocal } from '../core/vendas';
import { pedidoNoLugar } from '../core/pedidoVenda';
import { SITUACOES_PEDIDO } from '../core/clientes';
import { normalizarWhatsapp, vitrineDe } from '../core/vitrine';
import { cuponsDe, loteDoCodigo } from '../core/cupons';
import { usePedidos } from '../nuvem/PedidosProvider';
import { useNuvem, usePode } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import type { Pedido, SituacaoPedido, Venda } from '../types';

export default function Pedidos() {
  useDocumentTitle('Pedidos');
  const { pedidos, ativo, mudar, apagar, entregar, desfazer, paraPdv, etapa, verPedidos } = usePedidos();
  useVerPedidos(pedidos, verPedidos);
  const { fase, entrar, papel } = useNuvem();
  const [apagando, setApagando] = useState(false);
  const { state } = useApp();
  const { toast, confirm } = useFeedback();
  const nav = useNavigate();
  // no plano Cardápio não há PDV nem caixa: o pedido é só recebido, avisado e concluído
  const pdv = usePlano().tem('plus');
  const [aba, setAba] = useState<SituacaoPedido>('novo');
  const lista = pedidos.filter((p) => p.situacao === aba);
  // cupom de panfleto usado em mais de um pedido: o mais novo leva o aviso
  const lotes = cuponsDe(vitrineDe(state.loja).cupons);
  const repetido = (p: Pedido) =>
    !!p.cupom && !!loteDoCodigo(lotes, p.cupom) && pedidos.some((x) => x.id !== p.id && x.cupom === p.cupom && x.situacao !== 'cancelado' && x.criado < p.criado);
  const podeExcluir = papel !== 'caixa';
  const podeEditar = usePode('custos');
  const conta = (s: SituacaoPedido) => pedidos.filter((p) => p.situacao === s).length;

  async function levar(p: Pedido, forma: string, entrega: number) {
    const faltando = paraPdv(p, forma, entrega);
    if (faltando.length) toast(`Fora do PDV (produto não existe mais): ${faltando.join(', ')}.`, 'erro');
    nav('/vendas');
  }
  async function cancelar(p: Pedido) {
    if (await confirm({ titulo: `Cancelar o pedido de ${p.nome || 'cliente'}?`, mensagem: <p>Ele vai para “Cancelados”. Dá para voltar depois.</p>, confirmar: 'Cancelar pedido', perigo: true })) mudar(p.id, 'cancelado');
  }
  /** Apaga de vez: pedido de teste, repetido ou de brincadeira. Só dono e gerente. */
  async function excluir(ps: Pedido[]) {
    const um = ps.length === 1;
    const ok = await confirm({
      titulo: um ? `Excluir o pedido de ${ps[0].nome || 'cliente'}?` : `Excluir os ${ps.length} pedidos cancelados?`,
      mensagem: (
        <>
          <p>{um ? `${formatBRL(ps[0].total)}, ${quandoPedido(ps[0].criado)}. Ele some` : 'Eles somem'} da lista e da contagem. <strong>Não dá para desfazer.</strong></p>
          {ps.some((p) => p.situacao === 'entregue') && <p>A venda continua registrada. Se era teste, volte e toque em “Desfazer” antes de excluir.</p>}
        </>
      ),
      confirmar: um ? 'Excluir pedido' : `Excluir ${ps.length} pedidos`,
      perigo: true,
    });
    if (!ok) return;
    setApagando(true);
    const foi = await apagar(ps.map((p) => p.id));
    setApagando(false);
    toast(foi ? (um ? 'Pedido excluído.' : `${ps.length} pedidos excluídos.`) : 'Não consegui excluir. Confira a internet e tente de novo.', foi ? undefined : 'erro');
  }
  function entregue(p: Pedido, forma: string, entrega: number, dia?: Date) {
    const v = entregar(p, forma, entrega, dia);
    if (!v) return toast('A venda deste pedido já estava registrada.');
    if (!pdv) return toast('Pedido concluído.');
    const semCaixa = forma === 'dinheiro' && !caixaAberto(state.config.caixas ?? []);
    toast(`Venda de ${formatBRL(v.total)} registrada${diaLocal(v.quando) < diaLocal(new Date()) ? ` no dia ${new Date(v.quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''} (${v.pagamentoLabel}).${semCaixa ? ' O caixa está fechado: este dinheiro não entra na conferência.' : ''}`, semCaixa ? 'erro' : undefined);
  }
  async function voltarAtras(p: Pedido, v: Venda) {
    if (await confirm({ titulo: 'Desfazer esta entrega?', mensagem: <p>{pdv ? `A venda de ${formatBRL(v.total)} é cancelada, os produtos voltam` : 'Os produtos voltam'} para o estoque e o pedido volta para “Novos”.</p>, confirmar: 'Desfazer entrega', perigo: true })) desfazer(p, v);
  }
  const avisar = (p: Pedido, retirada: boolean) => {
    etapa(p.id, retirada ? 'pronto' : 'saiu');
    const w = normalizarWhatsapp(p.telefone);
    const primeiro = p.nome.trim().split(/\s+/)[0];
    window.open(linkZapTexto(w, `Oi${primeiro ? `, ${primeiro}` : ''}! Aqui é da ${state.loja.nomeFantasia}. Seu pedido ${retirada ? 'está pronto, pode vir buscar!' : 'está saindo para entrega!'}`), '_blank', 'noopener');
  };

  return (
    <div className="page">
      <PageHeader titulo="Pedidos" subtitulo={`Os pedidos do catálogo chegam aqui na hora, com um bip. Entregou? Toque em “Entregue”${pdv ? ': a venda entra sozinha' : ''}.`} acoes={ativo && pdv ? <Button variant="secondary" icon="list" onClick={() => nav('/cozinha')}>Tela da cozinha</Button> : undefined} />
      {!ativo ? (
        <Empty icon="cloud" titulo="Os pedidos chegam pela nuvem" acoes={fase === 'desligado' || fase === 'negado' ? <Button icon="cloud" onClick={entrar}>Entrar na nuvem</Button> : undefined}>
          {fase === 'sincronizando' || fase === 'carregando' ? 'Conectando…' : 'Entre na nuvem com o e-mail da loja para receber os pedidos do catálogo aqui.'}
        </Empty>
      ) : (
        <>
          <div className="tabs" role="tablist">
            {SITUACOES_PEDIDO.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={aba === s.id} className={`tab ${aba === s.id ? 'on' : ''}`} onClick={() => setAba(s.id)}>
                {s.rotulo}
                {conta(s.id) > 0 && <em className="tab-conta">{conta(s.id)}</em>}
              </button>
            ))}
          </div>
          {lista.length === 0 ? (
            <Empty icon="cart" titulo={aba === 'novo' ? 'Nenhum pedido novo' : 'Nada aqui'}>
              {aba === 'novo' ? 'Quando um cliente finalizar no catálogo, o pedido aparece aqui. Mostramos os últimos 30 dias.' : 'Os pedidos aparecem aqui conforme vocês avançam.'}
            </Empty>
          ) : (
            <>
            {aba === 'cancelado' && podeExcluir && lista.length > 1 && (
              <div className="ped-limpar">
                <Button variant="secondary" icon="trash" disabled={apagando} onClick={() => void excluir(lista)}>
                  {apagando ? 'Excluindo…' : `Excluir os ${lista.length} cancelados`}
                </Button>
              </div>
            )}
            <div className="ped-grade">
              {lista.map((p) => (
                <CartaoPedido
                  key={`${p.id}-${p.situacao}`}
                  p={p}
                  trocado={pedidoNoLugar(p, pedidos)}
                  cupomRepetido={repetido(p)}
                  podeEditar={podeEditar}
                  podeExcluir={podeExcluir}
                  ocupado={apagando}
                  pdv={pdv}
                  entregar={(forma, entrega, dia) => entregue(p, forma, entrega, dia)}
                  desfazer={(v) => void voltarAtras(p, v)}
                  avisar={(retirada) => avisar(p, retirada)}
                  abrirNoPdv={(forma, entrega) => levar(p, forma, entrega)}
                  cancelar={() => void cancelar(p)}
                  voltar={() => mudar(p.id, 'novo')}
                  excluir={() => void excluir([p])}
                />
              ))}
            </div>
            </>
          )}
          <Notice tone="info">{pdv ? '“Entregue” registra a venda com o pagamento do pedido, baixa o estoque e entra no caixa aberto. Errou? Em “Entregues” dá para editar ou desfazer.' : '“Entregue” conclui o pedido e baixa o estoque. Errou? Em “Entregues” dá para desfazer.'}</Notice>
        </>
      )}
    </div>
  );
}
