import { useEffect, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { avisoAtivo, avisoDe, TIPOS_AVISO, type AvisoGeral } from '../core/avisoGeral';
import { Icon } from '../ui/icons';

const CHAVE = 'orbitei-avisos-fechados';
const fechados = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? '[]');
  } catch {
    return [];
  }
};

/** Aviso da Ominis no topo do sistema da loja (novidade, manutenção). Cada pessoa pode fechar. */
export function AvisoGeralBar() {
  const { fase, servico } = useNuvem();
  const [aviso, setAviso] = useState<AvisoGeral | null>(null);
  const [fechou, setFechou] = useState<string[]>(fechados);
  useEffect(() => {
    if (fase !== 'conectado' || !servico) return;
    let vivo = true;
    servico
      .lerAviso()
      .then((r) => vivo && setAviso(avisoDe(r)))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [fase, servico]);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  if (!avisoAtivo(aviso, hoje, fechou)) return null;
  const fechar = () => {
    const n = [...fechou, aviso.id].slice(-20);
    setFechou(n);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(n));
    } catch {
      /* sem armazenamento: some só nesta tela */
    }
  };
  return (
    <div className={`aviso-geral aviso-${aviso.tipo}`} role="status">
      <strong>{TIPOS_AVISO[aviso.tipo]}</strong>
      <span>{aviso.texto}</span>
      {aviso.link && (
        <a className="aviso-link" href={aviso.link} target="_blank" rel="noopener noreferrer">
          Saiba mais<span className="sr-only"> (abre em outra aba)</span>
        </a>
      )}
      <button type="button" className="aviso-x" onClick={fechar} aria-label="Fechar aviso">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
