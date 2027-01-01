import { useEffect, useMemo, useState } from 'react';
import { alcanca, situacaoDoPlano, telaTrancada, type Pacote } from '../core/plano';
import { useApp } from '../state/store';
import { useNuvem } from '../nuvem/NuvemProvider';

/** O "dia do plano" vira às 6h da manhã (Brasília): nada tranca no meio da noite de vendas. */
const turnoDe = () => new Date(Date.now() - 9 * 36e5).toISOString().slice(0, 10);
function useTurno(): string {
  const [turno, setTurno] = useState(turnoDe);
  useEffect(() => {
    const t = window.setInterval(() => setTurno(turnoDe()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return turno;
}

/** Em que plano está a loja aberta. Com a mensalidade atrasada, o que se usa é menos do que o contratado. */
export function usePlano() {
  const { loja } = useNuvem();
  const { state } = useApp();
  const confianca = state.config.confianca;
  const turno = useTurno();
  return useMemo(() => {
    const situacao = situacaoDoPlano(loja, Date.now(), confianca);
    const etapa = situacao.fase === 'assinante' ? situacao.etapa : undefined;
    // em atraso, as partes do Completo dentro das telas esperam junto; no essencial, as do Gestão também
    const pacote: Pacote = etapa === 'essencial' ? 'entrada' : etapa === 'leve' && situacao.pacote === 'completo' ? 'plus' : situacao.pacote;
    return { situacao, pacote, etapa, tem: (desde: Pacote) => alcanca(pacote, desde), trancada: (caminho: string) => telaTrancada(caminho, pacote, etapa) };
    // o turno muda a contagem do teste e da mensalidade
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loja, turno, confianca]);
}
