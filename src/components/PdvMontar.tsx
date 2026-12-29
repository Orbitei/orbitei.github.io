import type { RefObject } from 'react';
import type { AdicionalRestaurante, Product } from '../types';
import type { CartaoPdv } from '../core/pdvTela';
import { formatBRL } from '../core/money';
import { comPromo } from '../core/promo';
import { Button } from '../ui/ui';
import { Icon } from '../ui/icons';

/** Escolher como no cardápio do cliente: o lanche do combo, os adicionais (ou a batata do jeito dele) e a quantidade. */
export function PdvMontar({ grupo, produto, escolher, adicionais, sel, mudar, qtd, mudarQtd, campo, total, pronto, confirmar }: {
  grupo: Extract<CartaoPdv, { opcoes: unknown }> | null;
  produto: Product | null;
  escolher: (p: Product) => void;
  adicionais: AdicionalRestaurante[];
  sel: Record<string, number>;
  mudar: (id: string, q: number) => void;
  qtd: string;
  mudarQtd: (q: string) => void;
  campo: RefObject<HTMLInputElement | null>;
  total: number;
  pronto: boolean;
  confirmar: () => void;
}) {
  const n = Number(qtd) || 0;
  return (
    <div className="pm">
      {grupo && (
        <div className="pm-ops" role="radiogroup" aria-label={grupo.grupo.pergunta}>
          <p>{grupo.grupo.pergunta}</p>
          {grupo.opcoes.map((o) => (
            <button key={o.produto.id} type="button" role="radio" aria-checked={produto?.id === o.produto.id} onClick={() => escolher(o.produto)}>
              <span>{o.rotulo}</span>
              <strong>{formatBRL(comPromo(o.produto).venda)}</strong>
            </button>
          ))}
        </div>
      )}
      {adicionais.length > 0 && (
        <ul className="pv-ads">
          {adicionais.map((a) => {
            const q = sel[a.id] ?? 0;
            return (
              <li key={a.id}>
                <span>
                  <strong>{a.nome}</strong>
                  <small className="muted">+ {formatBRL(a.preco)}</small>
                </span>
                <button type="button" className="icon-btn" aria-label={`Tirar ${a.nome}`} disabled={q <= 0} onClick={() => mudar(a.id, q - 1)}>
                  <Icon name="minus" />
                </button>
                <b aria-live="polite">{q}</b>
                <button type="button" className="icon-btn" aria-label={`Pôr ${a.nome}`} disabled={q >= (a.max || 1)} onClick={() => mudar(a.id, q + 1)}>
                  <Icon name="plus" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="pm-fim">
        <span className="pv-qtd">
          <button type="button" className="icon-btn" aria-label="Um a menos" disabled={n <= 1} onClick={() => mudarQtd(String(n - 1))}>
            <Icon name="minus" />
          </button>
          <span className="pdv-qtd-in">
            <input ref={campo} aria-label="Quantidade" inputMode="numeric" value={qtd} onChange={(e) => mudarQtd(e.target.value.replace(/\D/g, '').slice(0, 3))} onKeyDown={(e) => e.key === 'Enter' && confirmar()} />
          </span>
          <button type="button" className="icon-btn" aria-label="Um a mais" onClick={() => mudarQtd(String(n + 1))}>
            <Icon name="plus" />
          </button>
        </span>
        <Button onClick={confirmar} disabled={!pronto}>
          {pronto ? `Adicionar ${formatBRL(total)}` : grupo && !produto ? grupo.grupo.pergunta : 'Escreva a quantidade'}
        </Button>
      </div>
    </div>
  );
}
