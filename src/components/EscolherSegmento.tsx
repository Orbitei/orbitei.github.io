import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { Field } from '../ui/ui';
import { GRUPOS_SEGMENTO, SEGMENTOS, segmentoDe, FUNCOES, funcoesLigadas } from '../core/segmentos';
import { vitrineDe } from '../core/vitrine';

const NOME_ESTILO = { restaurante: 'cardápio de restaurante', vitrine: 'catálogo moderno', emporio: 'lista simples' } as const;

/** Minha loja → tipo de negócio: arruma o menu para o que a loja usa (nada é apagado). */
export function EscolherSegmento() {
  const { state, act } = useApp();
  const seg = segmentoDe(state.config.segmento);
  const estiloAtual = vitrineDe(state.loja).visual?.estilo ?? 'emporio';
  // o ramo já arruma o catálogo, mas só se a loja nunca escolheu um estilo: escolha feita não é trocada
  function escolher(id: string) {
    act.config((c) => ({ ...c, segmento: id || undefined }));
    const novo = segmentoDe(id);
    const v = vitrineDe(state.loja);
    if (novo && !v.visual?.estilo && novo.catalogo !== 'emporio') act.loja({ vitrine: { ...v, visual: { ...v.visual, estilo: novo.catalogo } } });
  }
  const escondidas = seg && !state.config.mostrarTudo ? FUNCOES.filter((f) => !funcoesLigadas(seg.id, undefined, false).has(f.id)) : [];
  return (
    <section className="card form-grid" aria-labelledby="loja-segmento">
      <h2 id="loja-segmento">Tipo de negócio</h2>
      <p className="muted">O sistema se arruma para o seu ramo: mostra o que você usa e esconde o resto. O nome da loja continua o seu. Nada é apagado.</p>
      <Field label="Seu negócio é">
        {(id) => (
          <select id={id} value={state.config.segmento ?? ''} onChange={(e) => escolher(e.target.value)}>
            <option value="">Escolha…</option>
            {GRUPOS_SEGMENTO.map((g) => (
              <optgroup key={g} label={g}>
                {SEGMENTOS.filter((s) => s.grupo === g).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </Field>
      {seg && (
        <div className="muted small">
          {escondidas.length ? <p>Escondido do menu: {escondidas.map((f) => f.nome).join(', ')}.</p> : <p>Todas as funções aparecem no menu.</p>}
          {seg.catalogo !== estiloAtual && (
            <p>
              Para este ramo, sugerimos o {NOME_ESTILO[seg.catalogo]}. Troque em <Link to="/pagina">Página da loja</Link>.
            </p>
          )}
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={!!state.config.mostrarTudo} onChange={(e) => act.config((c) => ({ ...c, mostrarTudo: e.target.checked || undefined }))} />
        <span>Mostrar todas as funções no menu</span>
      </label>
      <p className="muted small">Precisa de algo que não aparece? Peça para a equipe Orbitei ligar para a sua loja.</p>
    </section>
  );
}
