import { useEffect, useMemo, useRef, useState } from 'react';
import { cartoesDaCategoria, gravarOrdem, porNome, sugerirOrdem, type CartaoOrdem } from '../core/ordemCardapio';
import { vitrineDe } from '../core/vitrine';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';

const Seta = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);

/** A ordem dos itens de uma categoria: arrastar, setas, sugestão pelas vendas ou por nome. */
export function OrdemItens({ categoria }: { categoria: string }) {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const v = vitrineDe(state.loja);
  const cartoes = useMemo(() => cartoesDaCategoria(state.lista.produtos, categoria, vitrineDe(state.loja)), [state.lista.produtos, state.loja, categoria]);
  const temOrdem = cartoes.some((c) => c.ids.some((id) => v.ordem?.includes(id)));
  const salvar = (n: CartaoOrdem[]) => act.loja({ vitrine: { ...v, ...gravarOrdem(v, n) } });
  const mover = (id: string, para: number) => {
    const c = cartoes.find((x) => x.id === id);
    if (!c || para < 0 || para >= cartoes.length || cartoes[para].id === id) return;
    const resto = cartoes.filter((x) => x.id !== id);
    salvar([...resto.slice(0, para), c, ...resto.slice(para)]);
  };

  // arrastar: só grava ao soltar
  const [arrasta, setArrasta] = useState<{ id: string; para: number } | null>(null);
  const painel = useRef<HTMLOListElement>(null);
  const agora = useRef({ arrasta, mover });
  agora.current = { arrasta, mover };
  const vistos = useMemo(() => {
    const a = arrasta && cartoes.find((x) => x.id === arrasta.id);
    if (!a) return cartoes;
    const resto = cartoes.filter((x) => x.id !== a.id);
    return [...resto.slice(0, arrasta.para), a, ...resto.slice(arrasta.para)];
  }, [cartoes, arrasta]);
  const arrastando = arrasta?.id;
  useEffect(() => {
    if (!arrastando) return;
    const move = (e: PointerEvent) => {
      if (!painel.current) return;
      const para = [...painel.current.children].filter((li) => {
        if ((li as HTMLElement).dataset.id === arrastando) return false;
        const r = li.getBoundingClientRect();
        return r.top + r.height / 2 < e.clientY;
      }).length;
      setArrasta((x) => (x && x.para !== para ? { ...x, para } : x));
      if (e.clientY < 90) window.scrollBy(0, -12);
      else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 12);
    };
    const solta = () => {
      const { arrasta: x, mover: m } = agora.current;
      if (x) m(x.id, x.para);
      setArrasta(null);
    };
    const larga = () => setArrasta(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', solta);
    window.addEventListener('pointercancel', larga);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', solta);
      window.removeEventListener('pointercancel', larga);
    };
  }, [arrastando]);

  function sugerir() {
    const s = sugerirOrdem(cartoes, state.config.vendas ?? [], state.lista.produtos);
    salvar(s.cartoes);
    toast(s.vendidos ? 'Pronto: primeiro o que mais deixou lucro nos últimos 90 dias.' : 'Ainda não há vendas aqui: ficou do mais caro para o mais barato.');
  }

  return (
    <div className="ord">
      <ol ref={painel} className="ad-painel">
        {vistos.map((c, pos) => (
          <li key={c.id} data-id={c.id} className={arrasta?.id === c.id ? 'arrastando' : ''}>
            <span className="ad-ordem">
              <span
                className="ad-pega"
                title="Arraste para mudar a posição"
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setArrasta({ id: c.id, para: pos });
                }}
              >
                <svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" focusable="false">
                  {[4, 10, 16].map((y) => [4, 10].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.7" />))}
                </svg>
              </span>
              <button type="button" className="icon-btn" aria-label={`Subir ${c.nome}`} disabled={pos === 0} onClick={() => mover(c.id, pos - 1)}>
                <Seta d="M6 15l6-6 6 6" />
              </button>
              <button type="button" className="icon-btn" aria-label={`Descer ${c.nome}`} disabled={pos === cartoes.length - 1} onClick={() => mover(c.id, pos + 1)}>
                <Seta d="M6 9l6 6 6-6" />
              </button>
            </span>
            <strong>{c.nome}</strong>
          </li>
        ))}
      </ol>
      <div className="row-gap">
        <Button variant="secondary" onClick={sugerir}>
          Sugerir pelo que dá mais lucro
        </Button>
        {temOrdem && (
          <Button variant="ghost" onClick={() => act.loja({ vitrine: { ...v, ordem: porNome(v, cartoes) } })}>
            Voltar para ordem por nome
          </Button>
        )}
      </div>
    </div>
  );
}
