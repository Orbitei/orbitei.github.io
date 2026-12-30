import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { custoDoTexto } from '../core/adicionais';
import { fechamento, pedidosParados, tempoTexto } from '../core/ajudante';
import { investido } from '../core/investimento';
import { LOJA_ID } from '../core/lojaAtual';
import { formatBRL } from '../core/money';
import { linkWhatsapp } from '../core/pdvExtras';
import { plural } from '../core/plural';
import { completarCustos } from '../core/relatorios';
import { resumoZapTexto } from '../core/resumoZap';
import { diaLocal } from '../core/vendas';
import { vitrineDe } from '../core/vitrine';
import { usePode } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { useApp } from '../state/store';
import { usePlano } from '../ui/plano';

const CHAVE = `orbitei-ajudante-${LOJA_ID || 'aparelho'}`;
/** "Agora não" num pedido parado vale meia hora; no resumo, vale para aquele dia. */
const ESPERA = 30 * 6e4;
const ler = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
  } catch {
    return {};
  }
};

/** Um aviso por vez no topo do painel: pedido parado e, com a loja fechada, o resumo do dia. */
export function Ajudante() {
  const { state } = useApp();
  const { config, lista, loja } = state;
  const { pedidos } = usePedidos();
  const { pathname } = useLocation();
  const { tem } = usePlano();
  const podePedidos = usePode('pedidos');
  const verCusto = usePode('custos');
  const verLucro = verCusto && tem('completo');
  const [agora, setAgora] = useState(() => Date.now());
  const [calados, setCalados] = useState(ler);
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const horarios = vitrineDe(loja).horarios;
  const parado = useMemo(() => (podePedidos ? pedidosParados(pedidos.filter((p) => !((calados[p.id] ?? 0) > agora)), agora, horarios) : null), [podePedidos, pedidos, calados, agora, horarios]);
  const fechou = useMemo(
    () => (verCusto ? fechamento(completarCustos(config.vendas ?? [], lista.produtos, (t) => custoDoTexto(t, config)).vendas, new Date(agora), horarios) : null),
    [verCusto, config, lista.produtos, agora, horarios],
  );
  const calar = (ids: string[], ate: number) => {
    const n = { ...Object.fromEntries(Object.entries(calados).filter(([, t]) => t > agora)), ...Object.fromEntries(ids.map((i) => [i, ate])) };
    setCalados(n);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(n));
    } catch {
      /* sem armazenamento: vale só nesta tela */
    }
  };

  // a cozinha tem os próprios avisos, e a Administração não é da loja
  if (pathname.startsWith('/cozinha') || pathname.startsWith('/admin')) return null;
  if (parado && pathname !== '/pedidos') {
    const n = parado.ids.length;
    return (
      <div className="ajudante urgente" role="status">
        <p>
          <strong>{n === 1 ? `Pedido de ${parado.nome} parado há ${tempoTexto(parado.min)}` : `${n} pedidos parados, o mais antigo há ${tempoTexto(parado.min)}`}</strong>
          <span>{n === 1 && parado.pronto ? 'Já está pronto. Saiu? Marque como entregue.' : 'Já saiu? Marque como entregue para a venda entrar.'}</span>
        </p>
        <button type="button" className="link-btn" onClick={() => calar(parado.ids, agora + ESPERA)}>
          Agora não
        </button>
        <Link to="/pedidos" className="btn btn-secondary">
          Ver pedidos
        </Link>
      </div>
    );
  }
  if (!fechou || (calados[`dia:${fechou.dia}`] ?? 0) > agora) return null;
  const pct = fechou.antes > 0 ? Math.round(((fechou.total - fechou.antes) / fechou.antes) * 100) : null;
  const vendas = config.vendas ?? [];
  const texto = () => resumoZapTexto('dia', fechou.dia, vendas, lista.produtos, loja, verLucro, diaLocal(new Date(agora)), '', verLucro ? investido(config.investimentos, config.lotes, fechou.dia, fechou.dia).total : 0);
  return (
    <div className="ajudante" role="status">
      <p>
        <strong>
          O dia fechou com {formatBRL(fechou.total)} em {fechou.vendas} {plural(fechou.vendas, 'venda', 'vendas')}
        </strong>
        <span>
          {verLucro && (fechou.semCusto > 0 ? `Lucro parcial de ${formatBRL(fechou.lucro)}: falta o custo de alguns itens. ` : `Lucro estimado de ${formatBRL(fechou.lucro)}. `)}
          {pct == null ? '' : pct === 0 ? 'Igual ao mesmo dia da semana passada.' : `${Math.abs(pct)}% ${pct > 0 ? 'a mais' : 'a menos'} que no mesmo dia da semana passada.`}
        </span>
      </p>
      <button type="button" className="link-btn" onClick={() => calar([`dia:${fechou.dia}`], agora + 2 * 864e5)}>
        Já vi
      </button>
      <a className="btn btn-secondary" href={linkWhatsapp('', texto())} target="_blank" rel="noopener noreferrer">
        Mandar no WhatsApp<span className="sr-only"> (abre em outra aba)</span>
      </a>
    </div>
  );
}
