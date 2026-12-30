import { cartaoDe } from '../core/fidelidade';
import { etapaDa, paraMarcarVisto, type Etapa } from '../core/andamento';
import { bip } from '../ui/bip';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../state/store';
import { ligarCliente, pedidoParaPdv } from '../core/clientes';
import type { Pedido, SituacaoPedido, Venda } from '../types';
import { idDaVenda, vendaDoPedido } from '../core/pedidoVenda';
import { cuponsDe, marcarUsados } from '../core/cupons';
import { vitrineDe } from '../core/vitrine';
import { useNuvem, useQuem } from './NuvemProvider';
import { enviarEvento, eventoPedido, quer } from '../core/eventos';
import { LOJA_ID } from '../core/lojaAtual';
import { pode } from '../core/permissoes';

interface Ctx {
  pedidos: Pedido[];
  /** pedidos novos ainda não abertos */
  novos: number;
  ativo: boolean;
  mudar: (id: string, situacao: SituacaoPedido) => void;
  /** a cozinha terminou (ou voltou atrás): o pedido continua em Novos até ser entregue */
  /** conta ao cliente em que etapa o pedido está (aparece no cardápio) */
  etapa: (id: string, s: Etapa) => void;
  /** a loja está com os pedidos na tela: o cliente vê "a loja viu" */
  verPedidos: () => void;
  prontoCozinha: (id: string, sim: boolean) => void;
  /** apaga de vez; false = a nuvem não aceitou (nada some da tela) */
  apagar: (ids: string[]) => Promise<boolean>;
  /** entrega o pedido: registra a venda (estoque e caixa) com o pagamento escolhido. null = já estava registrada */
  entregar: (p: Pedido, forma: string, entrega: number, dia?: Date) => Venda | null;
  /** cancela a venda do pedido (o estoque volta) e ele volta para Novos */
  desfazer: (p: Pedido, venda: Venda) => void;
  /** põe o pedido no PDV como venda pausada; devolve os itens que não existem mais */
  paraPdv: (p: Pedido, forma: string, entrega: number) => string[];
  /** a venda do "Mudar no PDV" foi recebida: liga no pedido */
  ligarVenda: (pedido: string, venda: string) => void;
}
const PedCtx = createContext<Ctx | null>(null);

const desde = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString();
};

export function PedidosProvider({ children }: { children: ReactNode }) {
  const { fase, servico, papel } = useNuvem();
  const { state, act } = useApp();
  const quem = useQuem();
  // automação: aviso para o webhook da loja (só quem está com o painel aberto manda; o id evita repetidos)
  const integRef = useRef(state.config.integracoes);
  integRef.current = state.config.integracoes;
  const avisar = (tipo: 'pedido.novo' | 'pedido.situacao', p: Pedido) => {
    const cfg = integRef.current;
    if (quer(cfg, tipo)) void enviarEvento(cfg, eventoPedido(tipo, LOJA_ID, p)).catch(() => undefined);
  };
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const conhecidos = useRef<Set<string> | null>(null);
  const ativo = fase === 'conectado' && !!servico;
  // marca este navegador como "da loja": o catálogo não conta as visitas dele
  useEffect(() => {
    if (!ativo || !LOJA_ID) return;
    try {
      localStorage.setItem(`orbitei-equipe-${LOJA_ID}`, '1');
    } catch {
      /* sem espaço: só deixa de excluir */
    }
  }, [ativo]);

  useEffect(() => {
    if (!ativo) {
      setPedidos([]);
      conhecidos.current = null;
      return;
    }
    return servico!.ouvirPedidos(
      desde(),
      (lista) => {
        const ord = [...lista].sort((a, b) => b.criado.localeCompare(a.criado));
        const ids = new Set(ord.filter((p) => p.situacao === 'novo').map((p) => p.id));
        const chegaram = conhecidos.current ? ord.filter((p) => ids.has(p.id) && !conhecidos.current!.has(p.id)) : [];
        if (chegaram.length) {
          bip();
          chegaram.forEach((p) => avisar('pedido.novo', p));
        }
        conhecidos.current = new Set([...(conhecidos.current ?? []), ...ids]);
        setPedidos(ord);
      },
      () => setPedidos([]),
    );
  }, [ativo, servico]);

  // cupom de panfleto vale uma vez: o que apareceu num pedido ou numa venda do PDV sai do catálogo.
  // Só quem pode mexer na loja marca: no caixa a mudança seria desfeita e o aviso voltaria sem parar.
  // Enquanto o dono ou o gerente não abre o painel, o pedido com cupom repetido já mostra o alerta.
  const marca = pode(papel, 'loja');
  useEffect(() => {
    if (!marca) return;
    const usados = [...pedidos.filter((p) => p.cupom && p.situacao !== 'cancelado'), ...(state.config.vendas ?? []).filter((v) => v.cupom && !v.cancelada)].map((x) => x.cupom!);
    if (!usados.length) return;
    const v = vitrineDe(state.loja);
    const n = marcarUsados(cuponsDe(v.cupons), usados);
    if (n) act.loja({ vitrine: { ...v, cupons: n } });
  }, [pedidos, state.loja, state.config.vendas, act, marca]);

  const novos = pedidos.filter((p) => p.situacao === 'novo').length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = novos ? `(${novos}) ${base}` : base;
  }, [novos]);

  const pedidosRef = useRef(pedidos);
  pedidosRef.current = pedidos;
  // o que o cliente acompanha no cardápio: nunca atrapalha a loja (sem internet ou sem permissão, só não aparece lá)
  const etapa = useCallback((id: string, s: Etapa, c?: number) => void servico?.marcarAndamento(id, { s, em: new Date().toISOString(), ...(c != null ? { c } : {}) }).catch(() => undefined), [servico]);
  const vistos = useRef(new Set<string>());
  const verPedidos = useCallback(() => {
    if (!servico || document.hidden) return;
    const ids = paraMarcarVisto(pedidosRef.current, vistos.current, Date.now());
    ids.forEach((id) => {
      vistos.current.add(id);
      void servico.marcarAndamento(id, { v: new Date().toISOString() }).catch(() => undefined);
    });
  }, [servico]);
  const mudar = useCallback((id: string, situacao: SituacaoPedido) => {
    setPedidos((l) => l.map((p) => (p.id === id ? { ...p, situacao, pronto: undefined } : p)));
    void servico?.mudarPedido(id, { situacao });
    etapa(id, etapaDa(situacao));
    const p = pedidosRef.current.find((x) => x.id === id);
    if (p) avisar('pedido.situacao', { ...p, situacao });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servico]);

  const prontoCozinha = useCallback((id: string, sim: boolean) => {
    const p = pedidosRef.current.find((x) => x.id === id);
    // enquanto a cozinha olhava, a loja pode ter entregado ou cancelado: não volta atrás
    if (!p || p.situacao !== 'novo') return;
    setPedidos((l) => l.map((x) => (x.id === id ? { ...x, pronto: sim || undefined } : x)));
    void servico?.mudarPedido(id, { situacao: sim ? 'pronto' : 'novo' });
    etapa(id, sim ? 'pronto' : '');
    if (sim) avisar('pedido.situacao', { ...p, situacao: 'pronto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servico]);

  const apagar = useCallback(async (ids: string[]) => {
    if (!servico || !ids.length) return false;
    try {
      // sem internet a nuvem guarda a ordem e apaga quando voltar: a tela não fica esperando
      const envio = servico.apagarPedidos(ids);
      envio.catch(() => undefined);
      await Promise.race([envio, new Promise((ok) => setTimeout(ok, 5000))]);
    } catch {
      return false;
    }
    setPedidos((l) => l.filter((p) => !ids.includes(p.id)));
    return true;
  }, [servico]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const paraPdv = useCallback(
    (p: Pedido, forma: string, entrega: number) => {
      const s = stateRef.current;
      const lig = ligarCliente(s.config.clientes ?? [], { nome: p.nome, telefone: p.telefone, endereco: p.endereco });
      const { venda, faltando } = pedidoParaPdv(p, s.lista.produtos, lig.id, { forma, entrega });
      act.config((c) => ({ ...c, clientes: lig.lista, vendasPausadas: [...(c.vendasPausadas ?? []), venda] }));
      setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, situacao: 'entregue', vendaPausada: venda.id } : x)));
      void servico?.mudarPedido(p.id, { situacao: 'entregue', vendaPausada: venda.id });
      etapa(p.id, 'entregue');
      return faltando;
    },
    [act, servico],
  );

  const ligarVenda = useCallback(
    (pedido: string, venda: string) => {
      if (!pedidosRef.current.some((x) => x.id === pedido)) return;
      setPedidos((l) => l.map((x) => (x.id === pedido ? { ...x, situacao: 'entregue', vendaPausada: venda } : x)));
      void servico?.mudarPedido(pedido, { situacao: 'entregue', vendaPausada: venda });
    },
    [servico],
  );

  const entregar = useCallback(
    (p: Pedido, forma: string, entrega: number, dia?: Date) => {
      const s = stateRef.current;
      const { id, jaFeita } = idDaVenda(p.id, s.config.vendas ?? []);
      let venda: Venda | null = null;
      let carimbos: number | undefined;
      if (!jaFeita) {
        const lig = ligarCliente(s.config.clientes ?? [], { nome: p.nome, telefone: p.telefone, endereco: p.endereco === 'Retirada na loja' ? '' : p.endereco });
        venda = vendaDoPedido(p, s.lista.produtos, s.config, { id, forma, entrega, clienteId: lig.id, por: quem, dia });
        act.config((c) => ({ ...c, clientes: lig.lista }));
        act.registrarVenda(venda);
        const cli = lig.lista.find((c) => c.id === lig.id);
        if (cli && s.config.fidelidade?.ativo) carimbos = cartaoDe(cli, [venda, ...(s.config.vendas ?? [])], s.config.fidelidade).contadas;
      }
      setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, situacao: 'entregue', vendaPausada: id } : x)));
      void servico?.mudarPedido(p.id, { situacao: 'entregue', vendaPausada: id });
      etapa(p.id, 'entregue', carimbos);
      avisar('pedido.situacao', { ...p, situacao: 'entregue' });
      return venda;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [act, servico, quem],
  );
  const desfazer = useCallback(
    (p: Pedido, venda: Venda) => {
      act.cancelarVenda(venda.id);
      setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, situacao: 'novo' } : x)));
      void servico?.mudarPedido(p.id, { situacao: 'novo' });
      etapa(p.id, '');
    },
    [act, servico],
  );

  const value = useMemo(() => ({ pedidos, novos, ativo, mudar, prontoCozinha, apagar, entregar, desfazer, paraPdv, ligarVenda, etapa, verPedidos }), [etapa, verPedidos, pedidos, novos, ativo, mudar, prontoCozinha, apagar, entregar, desfazer, paraPdv, ligarVenda]);
  return <PedCtx.Provider value={value}>{children}</PedCtx.Provider>;
}

export function usePedidos() {
  const c = useContext(PedCtx);
  if (!c) throw new Error('usePedidos fora do PedidosProvider');
  return c;
}
