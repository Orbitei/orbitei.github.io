import type { StoreInfo } from '../types';

/** Logo e nome da loja (painel white-label). Sem logo enviada: a inicial do nome, nas cores da loja. */
export function MarcaDaLoja({ loja, nome, tamanho = 'menu' }: { loja: StoreInfo; nome: string; tamanho?: 'menu' | 'grande' }) {
  return (
    <span className={`marca-loja marca-loja-${tamanho}`}>
      {loja.logo ? (
        <img className="marca-loja-logo" src={loja.logo} alt="" />
      ) : (
        <span className="marca-loja-logo marca-loja-inicial" aria-hidden="true">
          {(nome.trim()[0] ?? 'L').toUpperCase()}
        </span>
      )}
      <strong className="marca-loja-nome">{nome}</strong>
    </span>
  );
}

/** Nome que aparece no painel: o da loja aberta na nuvem; fora dela, o nome fantasia. */
export function nomeDaLoja(loja: StoreInfo, nomeNuvem?: string): string {
  const fantasia = loja.nomeFantasia.trim();
  return nomeNuvem?.trim() || (fantasia && fantasia !== 'Minha loja' ? fantasia : '') || fantasia || 'Minha loja';
}
