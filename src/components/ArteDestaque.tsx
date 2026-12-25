import type { Vitrine } from '../types';

const ARTES = [
  { id: undefined, nome: 'Variado', texto: 'Uma arte diferente em cada produto', cls: 'v' },
  { id: 'recorte', nome: 'Produto solto', texto: 'Usa a foto sem fundo, se tiver', cls: 'r' },
  { id: 'mescla', nome: 'Foto na cor', texto: 'A foto se mistura com a cor do tema', cls: 'm' },
  { id: 'cartao', nome: 'Foto inteira', texto: 'A foto grande ocupa o cartão todo', cls: 'c' },
] as const;

/** Como o produto aparece no destaque do topo do catálogo. */
export function ArteDestaque({ atual, cor, escolher }: { atual: Vitrine['artes']; cor: string; escolher: (a: Vitrine['artes']) => void }) {
  return (
    <>
      <h3 className="vit-sub">Arte do destaque</h3>
      <div className="tm-lista ad-lista" role="group" aria-label="Arte do destaque">
        {ARTES.map((a) => (
          <button key={a.nome} type="button" className="tm-op" aria-pressed={atual === a.id} onClick={() => escolher(a.id)}>
            <span className={`ad-pag ad-${a.cls}`} style={{ background: cor }} aria-hidden="true">
              <i />
              <i />
            </span>
            {a.nome}
            <small className="muted">{a.texto}</small>
          </button>
        ))}
      </div>
    </>
  );
}
