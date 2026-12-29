import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/icons';
import { primeirosPassos } from '../core/primeirosPassos';
import { linkCardapio } from '../core/vitrine';
import { LOJA_ID } from '../core/lojaAtual';

const chave = (k: string) => `orbitei-passos-${LOJA_ID || 'aparelho'}-${k}`;
const ler = (k: string) => {
  try {
    return localStorage.getItem(chave(k)) === '1';
  } catch {
    return false;
  }
};
const marcar = (k: string) => {
  try {
    localStorage.setItem(chave(k), '1');
  } catch {
    /* sem armazenamento */
  }
};

/** Lista de primeiros passos na tela de início (some quando tudo está feito ou a pessoa esconde). */
export function PrimeirosPassos({ curto = false }: { curto?: boolean }) {
  const { state } = useApp();
  const { toast } = useFeedback();
  const [compartilhou, setCompartilhou] = useState(() => ler('compartilhou'));
  const [escondido, setEscondido] = useState(() => ler('escondido'));
  const passos = primeirosPassos(state.loja, state.lista.produtos, state.config, compartilhou);
  const feitos = passos.filter((p) => p.feito).length;
  if (escondido || feitos === passos.length) return null;
  const link = linkCardapio(typeof window !== 'undefined' ? window.location.href : '', 'instagram');

  async function compartilhar() {
    const texto = `Faça seu pedido pelo nosso catálogo: ${link}`;
    try {
      if (navigator.share) await navigator.share({ title: state.loja.nomeFantasia || 'Nosso catálogo', text: texto, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copiado. Cole na bio do Instagram e no status do WhatsApp.');
      }
      marcar('compartilhou');
      setCompartilhou(true);
    } catch {
      /* a pessoa cancelou o compartilhamento */
    }
  }

  // loja que já vende: só o que falta, numa linha
  if (curto) {
    const faltam = passos.filter((p) => !p.feito);
    return (
      <section className="passos-curto" aria-label="Primeiros passos">
        <p>
          <strong>{faltam.length === 1 ? 'Falta 1 passo' : `Faltam ${faltam.length} passos`}</strong> para completar a loja
        </p>
        {faltam.slice(0, 3).map((p) =>
          p.id === 'compartilhar' ? (
            <button key={p.id} type="button" className="btn btn-secondary" onClick={() => void compartilhar()}>
              {p.titulo}
            </button>
          ) : (
            <Link key={p.id} to={p.to} className="btn btn-secondary">
              {p.titulo}
            </Link>
          ),
        )}
        <button type="button" className="link-btn" onClick={() => (marcar('escondido'), setEscondido(true))}>
          Esconder
        </button>
      </section>
    );
  }

  return (
    <section className="card passos" aria-labelledby="passos-t">
      <div className="passos-topo">
        <div>
          <h2 id="passos-t">Primeiros passos</h2>
          <p className="muted">
            {feitos} de {passos.length} feitos. Com tudo pronto, a loja já vende pelo link.
          </p>
        </div>
        <button type="button" className="link-btn" onClick={() => (marcar('escondido'), setEscondido(true))}>
          Esconder
        </button>
      </div>
      <div className="passos-barra" role="progressbar" aria-valuemin={0} aria-valuemax={passos.length} aria-valuenow={feitos} aria-label="Primeiros passos feitos">
        <span style={{ width: `${(feitos / passos.length) * 100}%` }} />
      </div>
      <ol className="passos-lista">
        {passos.map((p) => (
          <li key={p.id} className={p.feito ? 'feito' : ''}>
            <span className="passos-marca" aria-hidden="true">
              {p.feito ? <Icon name="check" size={16} /> : null}
            </span>
            <span className="passos-texto">
              <strong>{p.titulo}</strong>
              <small>{p.feito ? 'Feito.' : p.texto}</small>
            </span>
            {!p.feito &&
              (p.id === 'compartilhar' ? (
                <button type="button" className="btn btn-secondary passos-ir" onClick={() => void compartilhar()}>
                  Compartilhar
                </button>
              ) : (
                <Link to={p.to} className="btn btn-secondary passos-ir">
                  Fazer agora
                </Link>
              ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
