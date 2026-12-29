import type { Product } from '../types';
import { formatBRL } from '../core/money';

/** Cardápio do PDV: um toque põe na venda. Quem não tem foto mostra a letra; se ninguém tem, o cartão fica só com o texto. */
export function PdvProdutos({ produtos, naVenda, tocar }: { produtos: Product[]; naVenda: Map<string, string>; tocar: (p: Product) => void }) {
  const comFoto = produtos.some((p) => p.foto);
  return (
    <div className={`pp-grade ${comFoto ? '' : 'sem-foto'}`}>
      {produtos.map((p) => {
        const q = naVenda.get(p.id);
        const acabou = p.esgotado || (p.estoque != null && p.estoque <= 0);
        return (
          <button key={p.id} type="button" className={`pp ${q ? 'tem' : ''}`} onClick={() => tocar(p)}>
            {comFoto &&
              (p.foto ? (
                // combo tem mais de uma coisa na foto: aparece inteira, para não confundir um com o outro
                <img src={p.foto} alt="" loading="lazy" className={/combo|kit/i.test(`${p.categoria} ${p.nome}`) ? 'inteira' : ''} />
              ) : (
                <span className="pp-letra" aria-hidden="true">
                  {p.nome.trim()[0]?.toUpperCase()}
                </span>
              ))}
            {q && (
              <em>
                {q}
                <span className="sr-only"> na venda</span>
              </em>
            )}
            <strong>{p.nome}</strong>
            <small>
              {formatBRL(p.venda)}
              {p.unidade === 'un' ? '' : `/${p.unidade}`}
              {acabou && <b> {p.esgotado ? 'Em reposição' : 'Sem estoque'}</b>}
            </small>
          </button>
        );
      })}
    </div>
  );
}
