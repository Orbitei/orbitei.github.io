import { useEffect, useState } from 'react';
import { haVersaoNova } from '../versao';

/**
 * Painel aberto há horas ou dias fica com a versão velha. Confere ao voltar para a aba e a cada 30 min;
 * se há versão nova, avisa no topo com o botão para atualizar (o que está salvo na nuvem não se perde).
 */
export function VersaoNova() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    let vivo = true;
    const conferir = () => void haVersaoNova().then((s) => vivo && s && setNova(true));
    const aoVoltar = () => document.visibilityState === 'visible' && conferir();
    conferir();
    const t = window.setInterval(conferir, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      vivo = false;
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, []);
  if (!nova) return null;
  return (
    <p className="aviso-versao" role="status">
      Tem uma versão nova do Orbitei.{' '}
      <button type="button" onClick={() => location.reload()}>
        Atualizar agora
      </button>
    </p>
  );
}
