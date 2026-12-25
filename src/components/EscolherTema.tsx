import { useState } from 'react';
import { temaDe, temasDoRamo, type TemaCatalogo } from '../core/temas';

/** Temas prontos do catálogo, cada um com um desenho pequeno da página. */
export function EscolherTema({ atual, segmento, restaurante, escolher }: { atual?: string; segmento?: string; restaurante: boolean; escolher: (t: TemaCatalogo) => void }) {
  const { do: ramo, outros } = temasDoRamo(segmento, restaurante);
  const [todos, setTodos] = useState(false);
  const fora = !!temaDe(atual) && !ramo.some((t) => t.id === atual);
  return (
    <div className="tm">
      <div className="tm-lista" role="group" aria-label="Tema do catálogo">
        {(todos || fora ? [...ramo, ...outros] : ramo).map((t) => {
          const claro = t.tema === 'claro';
          return (
            <button key={t.id} type="button" className="tm-op" aria-pressed={atual === t.id} onClick={() => escolher(t)}>
              <span className="tm-pag" style={{ background: claro ? t.papel : t.escuro }} aria-hidden="true">
                <i className="tm-faixa" style={{ background: t.faixaEscura ? t.escuro : t.cor }} />
                <i className="tm-logo" style={{ background: claro ? '#fff' : t.escuro, borderColor: claro ? t.papel : '#fff' }} />
                <i className="tm-hero" style={{ background: t.cor }} />
                <i className="tm-cartao" style={{ background: claro ? '#fff' : `color-mix(in srgb, ${t.escuro} 88%, #fff)` }} />
                <i className="tm-cartao" style={{ background: claro ? '#fff' : `color-mix(in srgb, ${t.escuro} 88%, #fff)` }} />
              </span>
              {t.nome}
            </button>
          );
        })}
      </div>
      {!fora && (
        <button type="button" className="link-btn" onClick={() => setTodos(!todos)}>
          {todos ? 'Ver só os do meu ramo' : 'Ver todos os temas'}
        </button>
      )}
    </div>
  );
}
