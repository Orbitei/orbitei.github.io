import { useMemo } from 'react';
import { alcanca, situacaoDoPlano, telaTrancada, type Pacote } from '../core/plano';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useHoje } from './hoje';

/** Em que plano está a loja aberta. */
export function usePlano() {
  const { loja } = useNuvem();
  const hoje = useHoje();
  return useMemo(() => {
    const situacao = situacaoDoPlano(loja);
    const { pacote } = situacao;
    return { situacao, pacote, tem: (desde: Pacote) => alcanca(pacote, desde), trancada: (caminho: string) => telaTrancada(caminho, pacote) };
    // o dia muda a contagem do teste
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loja, hoje]);
}
