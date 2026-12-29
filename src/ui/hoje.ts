import { useEffect, useState } from 'react';
import { diaLocal } from '../core/vendas';

/** O dia de hoje, que muda sozinho: o sistema fica aberto de um dia para o outro e o "hoje" não pode parar em ontem. */
export function useHoje(): string {
  const [hoje, setHoje] = useState(() => diaLocal(new Date()));
  useEffect(() => {
    const ver = () => setHoje(diaLocal(new Date()));
    const t = window.setInterval(ver, 30_000);
    window.addEventListener('focus', ver);
    document.addEventListener('visibilitychange', ver);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('focus', ver);
      document.removeEventListener('visibilitychange', ver);
    };
  }, []);
  return hoje;
}
