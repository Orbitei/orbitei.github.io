import type { Product, VisualCardapio } from '../types';

const TOPOS = [
  { id: 'raios', nome: 'Raios', texto: 'Saem da logo, bem suaves' },
  { id: 'rabiscos', nome: 'Rabiscos', texto: 'Desenhos de lanche no fundo' },
  { id: 'papel', nome: 'Papel rasgado', texto: 'O horário fica na parte de baixo' },
  { id: 'lanche', nome: 'Com o lanche', texto: 'Um lanche seu no canto' },
] as const;

/** Desenho do topo do catálogo (restaurante). As cores seguem o tema. */
export function EscolherTopo({ visual, cor, produtos, escolher }: { visual: VisualCardapio; cor: string; produtos: Product[]; escolher: (p: Partial<VisualCardapio>) => void }) {
  const atual = visual.topo ?? 'raios';
  // o recorte já aparece no catálogo: é o mesmo "foto do destaque" do cadastro
  const soltos = produtos.filter((p) => p.fotoD);
  return (
    <>
      <h3 className="vit-sub">Topo da página</h3>
      <div className="tm-lista ad-lista" role="group" aria-label="Topo da página">
        {TOPOS.map((t) => {
          const falta = t.id === 'lanche' && !soltos.length;
          return (
            <button key={t.id} type="button" className="tm-op" aria-pressed={atual === t.id} disabled={falta} onClick={() => escolher({ topo: t.id })}>
              <span className={`tp-pag tp-${t.id}`} style={{ background: cor }} aria-hidden="true">
                <i />
                <b />
                <em />
              </span>
              {t.nome}
              <small className="muted">{falta ? 'Precisa de um produto com foto sem fundo' : t.texto}</small>
            </button>
          );
        })}
      </div>
      {atual === 'lanche' && soltos.length > 0 && (
        <label className="tp-qual">
          Qual lanche aparece
          <select value={soltos.some((p) => p.id === visual.topoProduto) ? visual.topoProduto : ''} onChange={(e) => escolher({ topoProduto: e.target.value || undefined })}>
            <option value="">O primeiro do cardápio</option>
            {soltos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
