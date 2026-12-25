import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../state/store';
import { ligarCliente, pedidoParaPdv } from '../core/clientes';
import type { Pedido, SituacaoPedido } from '../types';
import { cuponsDe, marcarUsados } from '../core/cupons';
import { vitrineDe } from '../core/vitrine';
import { useNuvem } from './NuvemProvider';
import { enviarEvento, eventoPedido, quer } from '../core/eventos';
import { LOJA_ID } from '../core/lojaAtual';

interface Ctx {
  pedidos: Pedido[];
  /** pedidos novos ainda não abertos */
  novos: number;
  ativo: boolean;
  mudar: (id: string, situacao: SituacaoPedido) => void;
  /** apaga de vez; false = a nuvem não aceitou (nada some da tela) */
  apagar: (ids: string[]) => Promise<boolean>;
  /** põe o pedido no PDV como venda pausada; devolve os itens que não existem mais */
  paraPdv: (p: Pedido) => string[];
}
const PedCtx = createContext<Ctx | null>(null);

/** Um bip curto quando chega pedido (só depois que a pessoa já mexeu na página, regra dos navegadores). */
function bip() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    [0, 0.18].forEach((t) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.15);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + t);
      o.stop(ac.currentTime + t + 0.16);
    });
    setTimeout(() => ac.close(), 600);
  } catch {
    /* sem som: tudo bem */
  }
}

const desde = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString();
};

export function PedidosProvider({ children }: { children: ReactNode }) {
  const { fase, servico } = useNuvem();
  const { state, act } = useApp();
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

  // cupom de panfleto vale uma vez: o que apareceu num pedido sai do catálogo
  useEffect(() => {
    const usados = pedidos.filter((p) => p.cupom && p.situacao !== 'cancelado').map((p) => p.cupom!);
    if (!usados.length) return;
    const v = vitrineDe(state.loja);
    const n = marcarUsados(cuponsDe(v.cupons), usados);
    if (n) act.loja({ vitrine: { ...v, cupons: n } });
  }, [pedidos, state.loja, act]);

  const novos = pedidos.filter((p) => p.situacao === 'novo').length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = novos ? `(${novos}) ${base}` : base;
  }, [novos]);

  const pedidosRef = useRef(pedidos);
  pedidosRef.current = pedidos;
  const mudar = useCallback((id: string, situacao: SituacaoPedido) => {
    setPedidos((l) => l.map((p) => (p.id === id ? { ...p, situacao } : p)));
    void servico?.mudarPedido(id, { situacao });
    const p = pedidosRef.current.find((x) => x.id === id);
    if (p) avisar('pedido.situacao', { ...p, situacao });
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
    (p: Pedido) => {
      const s = stateRef.current;
      const lig = ligarCliente(s.config.clientes ?? [], { nome: p.nome, telefone: p.telefone, endereco: p.endereco });
      const { venda, faltando } = pedidoParaPdv(p, s.lista.produtos, lig.id);
      act.config((c) => ({ ...c, clientes: lig.lista, vendasPausadas: [...(c.vendasPausadas ?? []), venda] }));
      setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, situacao: 'entregue', vendaPausada: venda.id } : x)));
      void servico?.mudarPedido(p.id, { situacao: 'entregue', vendaPausada: venda.id });
      return faltando;
    },
    [act, servico],
  );

  const value = useMemo(() => ({ pedidos, novos, ativo, mudar, apagar, paraPdv }), [pedidos, novos, ativo, mudar, apagar, paraPdv]);
  return <PedCtx.Provider value={value}>{children}</PedCtx.Provider>;
}

export function usePedidos() {
  const c = useContext(PedCtx);
  if (!c) throw new Error('usePedidos fora do PedidosProvider');
  return c;
}
