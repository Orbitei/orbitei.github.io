import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { ResultadoCardapio } from '../core/vitrine';
import { ingredientesDe } from '../core/abertura';
import type { Product, VisualCardapio } from '../types';

type Web = NonNullable<VisualCardapio['web']>;

/** Como a página abre no computador (restaurante): simples ou com um lanche grande. No celular nada muda. */
export function AberturaWeb({ web, cor, produtos, fotos, arquivo, escolher }: { web?: Web; cor: string; produtos: Product[]; fotos: Record<string, string>; arquivo: ResultadoCardapio['arquivo']; escolher: (w: Web) => void }) {
  const soltos = produtos.filter((p) => p.fotoD && !p.esgotado);
  const ligado = !!web?.ativo;
  const p = soltos.find((x) => x.id === web?.produto) ?? soltos[0];
  const [vez, setVez] = useState('');
  const [grande, setGrande] = useState(false);
  const pontos = p && web?.produto === p.id ? (web.pontos ?? []) : [];
  const ingredientes = p ? ingredientesDe(p.ingredientes) : [];
  const foto = p?.fotoD ? fotos[p.fotoD] : '';

  function marcar(e: MouseEvent<HTMLDivElement>) {
    if (!vez || !p) return;
    const r = e.currentTarget.getBoundingClientRect();
    const lim = (n: number) => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
    const novo = { t: vez, x: lim(((e.clientX - r.left) / r.width) * 100), y: lim(((e.clientY - r.top) / r.height) * 100) };
    escolher({ ativo: true, produto: p.id, pontos: [...pontos.filter((q) => q.t !== vez), novo].slice(-4) });
    setVez('');
  }

  return (
    <>
      <h3 className="vit-sub">Página no computador</h3>
      <div className="tm-lista ad-lista" role="group" aria-label="Página no computador">
        <button type="button" className="tm-op" aria-pressed={!ligado} onClick={() => escolher({ ...web, ativo: false })}>
          <span className="aw-pag" aria-hidden="true">
            <i style={{ background: cor }} />
            <b />
            <b />
            <b />
          </span>
          Simples
          <small className="muted">Carrossel e cardápio</small>
        </button>
        <button type="button" className="tm-op" aria-pressed={ligado} disabled={!p} onClick={() => p && escolher({ ...web, ativo: true, produto: p.id })}>
          <span className="aw-pag aw-g" aria-hidden="true">
            <i style={{ background: cor }} />
            <b />
            <b />
            <b />
          </span>
          Abertura grande
          <small className="muted">{p ? 'Um lanche enorme no topo' : 'Precisa de um produto com foto sem fundo'}</small>
        </button>
      </div>
      {ligado && p && (
        <div className="aw">
          <p className="muted small">Só no computador. No celular a página continua compacta. Com promoção ou novidade no ar, o lanche dela entra neste lugar sozinho.</p>
          <label className="tp-qual">
            Lanche da abertura
            <select value={p.id} onChange={(e) => (setVez(''), escolher({ ativo: true, produto: e.target.value }))}>
              {soltos.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </select>
          </label>
          {foto && ingredientes.length > 0 && (
            <>
              <strong className="aw-t">Setinhas dos ingredientes (até 4)</strong>
              <p className="muted small" aria-live="polite">
                {vez ? `Agora toque na foto, em cima de: ${vez}.` : 'Toque num ingrediente e depois no lugar dele na foto. Toque de novo num marcado para tirar.'}
              </p>
              <div className="aw-ings">
                {ingredientes.map((t) => {
                  const tem = pontos.some((q) => q.t === t);
                  return (
                    <button key={t} type="button" className={`aw-ing${vez === t ? ' vez' : ''}`} aria-pressed={tem || vez === t} disabled={!tem && vez !== t && pontos.length >= 4} onClick={() => (tem ? escolher({ ativo: true, produto: p.id, pontos: pontos.filter((q) => q.t !== t) }) : setVez(vez === t ? '' : t))}>
                      {tem ? '✓ ' : ''}
                      {t}
                    </button>
                  );
                })}
              </div>
              <div className={`aw-foto${vez ? ' vez' : ''}`} style={{ background: cor }}>
                <div onClick={marcar}>
                  <img src={foto} alt={`${p.nome} sem fundo`} draggable={false} />
                  {pontos.map((q) => (
                    <span key={q.t} className={q.x > 50 ? 'esq' : undefined} style={{ left: `${q.x}%`, top: `${q.y}%` }}>
                      <em>{q.t}</em>
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
          <button type="button" className="btn btn-secondary aw-ver" onClick={() => setGrande(!grande)} aria-expanded={grande}>
            {grande ? 'Fechar a prévia do computador' : 'Ver como fica no computador'}
          </button>
          {grande && <PreviaComputador arquivo={arquivo} fotos={fotos} />}
        </div>
      )}
    </>
  );
}

const LARGURA = 1280;
/** A página real do cliente numa janela de computador, encolhida para caber aqui. */
function PreviaComputador({ arquivo, fotos }: { arquivo: ResultadoCardapio['arquivo']; fotos: Record<string, string> }) {
  const caixa = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [pronto, setPronto] = useState(false);
  const [k, setK] = useState(0.4);
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && (e.data as { tipo?: string })?.tipo === 'cardapio-pronto') setPronto(true);
    };
    window.addEventListener('message', ouvir);
    const medir = new ResizeObserver(([c]) => setK(c.contentRect.width / LARGURA));
    if (caixa.current) medir.observe(caixa.current);
    return () => {
      window.removeEventListener('message', ouvir);
      medir.disconnect();
    };
  }, []);
  useEffect(() => {
    if (pronto) frame.current?.contentWindow?.postMessage({ tipo: 'cardapio-previa', dados: arquivo, fotos }, window.location.origin);
  }, [pronto, arquivo, fotos]);
  return (
    <div className="aw-tela" ref={caixa} style={{ height: 800 * k }}>
      <iframe ref={frame} title="Prévia da página no computador" src={`${import.meta.env.BASE_URL}cardapio/?preview=1`} style={{ width: LARGURA, height: 800, transform: `scale(${k})` }} />
    </div>
  );
}
