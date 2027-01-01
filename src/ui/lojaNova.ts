import { useApp } from '../state/store';
import { useNuvem } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { nivelDaLoja, type Nivel } from '../core/lojaNova';

/** Quanto do menu esta loja já usa (ver core/lojaNova). */
export function useNivelDaLoja(): Nivel {
  const { state } = useApp();
  const nuvem = useNuvem();
  const { pedidos } = usePedidos();
  return nivelDaLoja({
    criado: nuvem.fase === 'conectado' ? nuvem.loja?.criado : undefined,
    papel: nuvem.papel,
    mostrarTudo: !!state.config.menuInteiro,
    pedidos: pedidos.length,
    vendas: (state.config.vendas ?? []).filter((v) => !v.cancelada).length,
  });
}
