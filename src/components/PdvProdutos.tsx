import type { Product } from '../types';
import { formatBRL } from '../core/money';
import { comPromo } from '../core/promo';
import type { CartaoPdv } from '../core/pdvTela';

/** Cardápio do PDV, com os mesmos cartões do cliente: combo é um cartão por tamanho, e batata abre para montar. */
export function PdvProdutos({ cartoes, naVenda, montar, brinde, tocar }: { cartoes: CartaoPdv[]; naVenda: (ids: string[]) => string; montar: (p: Product) => boolean; brinde: (id: string) => string | undefined; tocar: (c: CartaoPdv) => void }) {
  const foto = (c: CartaoPdv) => (c.grupo ? c.opcoes.find((o) => o.produto.foto)?.produto.foto : c.produto.foto);
  const comFoto = cartoes.some(foto);
  return (
    <div className={`pp-grade ${comFoto ? '' : 'sem-foto'}`}>
      {cartoes.map((c) => {
        const ids = c.grupo ? c.opcoes.map((o) => o.produto.id) : [c.produto.id];
        const q = naVenda(ids);
        const nome = c.grupo ? c.grupo.nome : c.produto.nome;
        const f = foto(c);
        const p = c.grupo ? null : c.produto;
        const hoje = p ? comPromo(p) : null;
        const acabou = p && (p.esgotado || (p.estoque != null && p.estoque <= 0));
        const gratis = p ? brinde(p.id) : undefined;
        return (
          <button key={c.grupo ? `g:${c.grupo.id}` : c.produto.id} type="button" className={`pp ${q ? 'tem' : ''}`} onClick={() => tocar(c)}>
            {comFoto &&
              (f ? (
                <img src={f} alt="" loading="lazy" />
              ) : (
                <span className="pp-letra" aria-hidden="true">
                  {nome.trim()[0]?.toUpperCase()}
                </span>
              ))}
            {q && (
              <em>
                {q}
                <span className="sr-only"> na venda</span>
              </em>
            )}
            <strong>{nome}</strong>
            {c.grupo ? (
              <small>desde {formatBRL(Math.min(...c.opcoes.map((o) => comPromo(o.produto).venda ?? 0)))}</small>
            ) : (
              <small>
                {p && montar(p) ? 'desde ' : ''}
                {formatBRL(hoje!.venda)}
                {p!.unidade === 'un' ? '' : `/${p!.unidade}`}
                {hoje!.venda !== p!.venda && <s> {formatBRL(p!.venda)}</s>}
                {gratis && <b className="pp-gratis">+ {gratis} grátis</b>}
                {acabou && <b>{p!.esgotado ? 'Em reposição' : 'Sem estoque'}</b>}
              </small>
            )}
          </button>
        );
      })}
    </div>
  );
}
