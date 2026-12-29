import { useState } from 'react';
import type { Registro } from '../types';
import { comVisual, lerVisual, nomeDoRetrato, retratoVisual } from '../core/historicoLoja';
import { vitrineDe } from '../core/vitrine';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';

/** Volta a aparência do catálogo para como era antes de uma mudança. Voltar também fica registrado: dá para desfazer. */
export function VisualAnterior({ aoVoltar }: { aoVoltar?: () => void }) {
  const { state, act } = useApp();
  const { fase, servico, registrarJa } = useNuvem();
  const { toast } = useFeedback();
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  if (fase !== 'conectado' || !servico) return null;

  async function abrir() {
    setAbrindo(true);
    try {
      // sem internet a gravação fica na fila: não segura a tela
      await Promise.race([registrarJa(), new Promise((r) => setTimeout(r, 1500))]);
      setLista((await servico!.lerVisuais()).slice(0, 5));
    } catch {
      toast('Não foi possível ler os visuais anteriores. Confira a internet.', 'erro');
    } finally {
      setAbrindo(false);
    }
  }
  function voltar(r: Registro) {
    const antes = lerVisual(r);
    if (!antes) return toast('Este visual não pôde ser lido.', 'erro');
    if (JSON.stringify(antes) === JSON.stringify(retratoVisual(state.loja))) return toast('O catálogo já está com este visual.');
    act.loja(comVisual({ ...state.loja, vitrine: vitrineDe(state.loja) }, antes));
    aoVoltar?.();
    setLista(null);
    toast('Visual de antes de volta. Confira na prévia.');
  }
  return (
    <div className="vit-padrao vis-ant">
      {lista === null ? (
        <Button variant="secondary" icon="undo" disabled={abrindo} onClick={() => void abrir()}>
          {abrindo ? 'Procurando…' : 'Voltar a um visual anterior'}
        </Button>
      ) : (
        <>
          <strong>Visuais anteriores</strong>
          {lista.length === 0 ? (
            <p className="muted small">Nenhum ainda. A partir de agora, toda mudança de visual fica guardada aqui.</p>
          ) : (
            <ul className="vis-ant-lista">
              {lista.map((r) => {
                const v = lerVisual(r);
                return (
                  <li key={r.id}>
                    <span>
                      {v ? nomeDoRetrato(v) : 'Visual'}{' '}
                      <small className="muted">
                        até {new Date(r.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        {r.por ? `, quando ${r.por} mudou` : ''}
                      </small>
                    </span>
                    <Button variant="secondary" icon="undo" onClick={() => voltar(r)}>
                      Voltar para este
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted small">Volta só cores, tema e arte. Preços, fotos, horários e promoções não mudam.</p>
          <Button variant="ghost" onClick={() => setLista(null)}>
            Fechar
          </Button>
        </>
      )}
    </div>
  );
}
