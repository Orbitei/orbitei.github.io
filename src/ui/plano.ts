import { useEffect, useMemo, useState } from 'react';
import { alcanca, situacaoDoPlano, telaTrancada, type Pacote } from '../core/plano';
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

/** Em que plano está a loja aberta. No essencial, o que se usa é menos do que o contratado. */
export function usePlano() {
  const { loja } = useNuvem();
  const turno = useTurno();
  return useMemo(() => {
    const situacao = situacaoDoPlano(loja);
    const essencial = situacao.fase === 'assinante' && !!situacao.essencial;
    const pacote: Pacote = essencial ? 'entrada' : situacao.pacote;
    return { situacao, pacote, essencial, tem: (desde: Pacote) => alcanca(pacote, desde), trancada: (caminho: string) => telaTrancada(caminho, pacote, essencial) };
    // o turno muda a contagem do teste e da mensalidade
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loja, turno]);
}
