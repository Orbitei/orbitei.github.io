import type { Colors } from '../types';
import { TEMAS_PAINEL, temaDoPainelPronto } from '../core/temasPainel';
import { Icon } from '../ui/icons';
import './temasPainel.css';

/** Combinações prontas de três cores para o painel. */
export function TemasPainel({ cores, escolher }: { cores: Colors; escolher: (c: Colors) => void }) {
  const atual = temaDoPainelPronto(cores)?.id;
  return (
    <div className="tp" role="radiogroup" aria-label="Temas prontos do painel">
      {TEMAS_PAINEL.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={atual === t.id} onClick={() => escolher({ ...t.cores })}>
          <span className="tp-amostra" aria-hidden="true" style={{ background: t.cores.fundo }}>
            <i style={{ background: t.cores.primaria }}>
              <u style={{ background: t.cores.destaque }} />
            </i>
            <b style={{ background: t.cores.destaque }} />
          </span>
          <span>{t.nome}</span>
          {atual === t.id && <Icon name="check" size={16} />}
        </button>
      ))}
    </div>
  );
}
