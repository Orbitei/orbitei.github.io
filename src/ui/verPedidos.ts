import { useEffect } from 'react';
import type { Pedido } from '../types';

/** Com a lista de pedidos na tela, conta ao cliente que a loja viu (também quando a pessoa volta para a aba). */
export function useVerPedidos(pedidos: Pedido[], ver: () => void) {
  useEffect(() => {
    ver();
    document.addEventListener('visibilitychange', ver);
    return () => document.removeEventListener('visibilitychange', ver);
  }, [pedidos, ver]);
}
