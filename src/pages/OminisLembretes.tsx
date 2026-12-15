import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/icons';
import { lembretesDe, lembretesIniciais, mover, NIVEIS, novoLembrete, vizinho, type Lembrete, type Nivel } from '../core/lembretes';

type Servico = { lerLembretes: () => Promise<unknown>; salvarLembretes: (itens: object[]) => Promise<void> };

/** Quadro de lembretes: Prioridade, Moderado e Relevante. Arraste o bloquinho (ou use as setas) para mudar de camada. */
export function QuadroLembretes({ servico, avisar }: { servico: Servico; avisar: (t: string, tom?: 'erro') => void }) {
  const [itens, setItens] = useState<Lembrete[] | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<{ nivel: Nivel; antes: string | null } | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [verFeitos, setVerFeitos] = useState(false);
  const espera = useRef<number | undefined>(undefined);

  useEffect(() => {
    servico.lerLembretes().then(
      (r) => setItens(r ? lembretesDe(r) : lembretesIniciais()),
      () => avisar('Não consegui abrir os lembretes. Confira a internet.', 'erro'),
    );
  }, [servico, avisar]);

  function mudar(nova: Lembrete[]) {
    setItens(nova);
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => {
      servico.salvarLembretes(nova).catch(() => avisar('Não consegui salvar os lembretes. Tente de novo.', 'erro'));
    }, 500);
  }
  useEffect(() => () => window.clearTimeout(espera.current), []);

  if (!itens) return <p className="muted">Abrindo os lembretes…</p>;
  const abertos = itens.filter((l) => !l.feito);
  const feitos = itens.filter((l) => l.feito);

  const soltar = (nivel: Nivel, antes: string | null) => {
    if (arrastando) mudar(mover(itens, arrastando, nivel, antes));
    setArrastando(null);
    setAlvo(null);
  };
  const trocar = (id: string, patch: Partial<Lembrete>) => mudar(itens.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  return (
    <div className="lem">
      <div className="lem-quadro">
        {NIVEIS.map((n) => {
          const lista = abertos.filter((l) => l.nivel === n.id);
          return (
            <section
              key={n.id}
              className={`lem-col lem-${n.id} ${alvo?.nivel === n.id && alvo.antes === null ? 'alvo' : ''}`}
              aria-label={n.nome}
              onDragOver={(e) => {
                if (!arrastando) return;
                e.preventDefault();
                if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('lem-lista')) setAlvo({ nivel: n.id, antes: null });
              }}
              onDrop={(e) => {
                e.preventDefault();
                soltar(n.id, alvo?.nivel === n.id ? alvo.antes : null);
              }}
            >
              <header className="lem-cab">
                <i aria-hidden="true" />
                <h2>{n.nome}</h2>
                <span className="lem-conta">{lista.length}</span>
                <small>{n.texto}</small>
              </header>
              <ul className="lem-lista">
                {lista.map((l) => (
                  <li
                    key={l.id}
                    className={`lem-card ${arrastando === l.id ? 'arrastando' : ''} ${alvo?.antes === l.id ? 'antes' : ''}`}
                    draggable={editando !== l.id}
                    onDragStart={(e) => {
                      setArrastando(l.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', l.id);
                    }}
                    onDragEnd={() => {
                      setArrastando(null);
                      setAlvo(null);
                    }}
                    onDragOver={(e) => {
                      if (!arrastando || arrastando === l.id) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      const depois = e.clientY > r.top + r.height / 2;
                      const i = lista.findIndex((x) => x.id === l.id);
                      setAlvo({ nivel: n.id, antes: depois ? lista[i + 1]?.id ?? null : l.id });
                    }}
                  >
                    {editando === l.id ? (
                      <textarea
                        className="lem-edita"
                        defaultValue={l.texto}
                        autoFocus
                        rows={3}
                        aria-label="Texto do lembrete"
                        onBlur={(e) => {
                          const t = e.target.value.trim();
                          if (t && t !== l.texto) trocar(l.id, { texto: t.slice(0, 300) });
                          setEditando(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) (e.target as HTMLTextAreaElement).blur();
                          if (e.key === 'Escape') setEditando(null);
                        }}
                      />
                    ) : (
                      <button type="button" className="lem-texto" onClick={() => setEditando(l.id)} title="Clique para editar">
                        {l.texto}
                      </button>
                    )}
                    <div className="lem-acoes">
                      <button type="button" className="lem-mini" aria-label="Marcar como feito" title="Feito" onClick={() => trocar(l.id, { feito: new Date().toISOString() })}>
                        <Icon name="check" size={16} />
                      </button>
                      {vizinho(n.id, -1) && (
                        <button type="button" className="lem-mini" aria-label={`Subir para ${NIVEIS.find((x) => x.id === vizinho(n.id, -1))!.nome}`} title="Subir de camada" onClick={() => mudar(mover(itens, l.id, vizinho(n.id, -1)!))}>
                          <span className="lem-esq"><Icon name="chevron" size={16} /></span>
                        </button>
                      )}
                      {vizinho(n.id, 1) && (
                        <button type="button" className="lem-mini" aria-label={`Descer para ${NIVEIS.find((x) => x.id === vizinho(n.id, 1))!.nome}`} title="Descer de camada" onClick={() => mudar(mover(itens, l.id, vizinho(n.id, 1)!))}>
                          <Icon name="chevron" size={16} />
                        </button>
                      )}
                      <button type="button" className="lem-mini lem-apagar" aria-label="Apagar lembrete" title="Apagar" onClick={() => mudar(itens.filter((x) => x.id !== l.id))}>
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </li>
                ))}
                {alvo?.nivel === n.id && alvo.antes === null && arrastando && <li className="lem-fim" aria-hidden="true" />}
              </ul>
              <NovoLembrete aoCriar={(t) => mudar([...itens, novoLembrete(t, n.id)])} />
            </section>
          );
        })}
      </div>

      {feitos.length > 0 && (
        <section className="lem-feitos">
          <button type="button" className="lem-ver" aria-expanded={verFeitos} onClick={() => setVerFeitos(!verFeitos)}>
            Feitos ({feitos.length}) {verFeitos ? '▴' : '▾'}
          </button>
          {verFeitos && (
            <ul>
              {feitos.map((l) => (
                <li key={l.id}>
                  <s>{l.texto}</s>
                  <button type="button" className="lem-voltar" onClick={() => trocar(l.id, { feito: undefined })}>
                    Voltar para o quadro
                  </button>
                  <button type="button" className="lem-voltar" onClick={() => mudar(itens.filter((x) => x.id !== l.id))}>
                    Apagar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function NovoLembrete({ aoCriar }: { aoCriar: (t: string) => void }) {
  const [t, setT] = useState('');
  return (
    <form
      className="lem-novo"
      onSubmit={(e) => {
        e.preventDefault();
        if (!t.trim()) return;
        aoCriar(t);
        setT('');
      }}
    >
      <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Novo lembrete" aria-label="Novo lembrete nesta camada" maxLength={300} />
      <button type="submit" className="lem-mini" aria-label="Adicionar" disabled={!t.trim()}>
        <Icon name="plus" size={16} />
      </button>
    </form>
  );
}
