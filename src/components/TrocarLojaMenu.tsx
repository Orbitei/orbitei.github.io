import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/icons';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import { useLogosLojas } from '../nuvem/logosLojas';

function Marca({ nome, logo }: { nome: string; logo?: string | null }) {
  return logo ? (
    <img className="troca-loja-ini troca-loja-logo" src={logo} alt="" />
  ) : (
    <span className="troca-loja-ini" aria-hidden="true">{(nome.trim()[0] ?? 'L').toUpperCase()}</span>
  );
}

/** Setinha ao lado da logo da loja: abre as lojas da conta (trocar) e "Cadastrar outra loja". */
export function TrocarLojaMenu() {
  const n = useNuvem();
  const { state } = useApp();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    caixa.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto]);

  const logos = useLogosLojas(n.lojas.filter((l) => l.id !== n.loja?.id).map((l) => l.id), aberto);
  if (!n.loja || n.fase !== 'conectado') return null;
  const atual = n.loja.id;
  const outras = n.lojas.filter((l) => l.id !== atual);

  return (
    <div className="troca-loja" ref={caixa}>
      <button
        ref={botao}
        type="button"
        className={`troca-loja-bt ${aberto ? 'aberto' : ''}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label="Trocar de loja ou cadastrar outra"
        title="Trocar de loja ou cadastrar outra"
        onClick={() => setAberto((a) => !a)}
      >
        <Icon name="chevron" size={16} />
      </button>
      {aberto && (
        <div className="troca-loja-menu" role="menu" aria-label="Suas lojas">
          <span className="troca-loja-titulo">Suas lojas</span>
          <span className="troca-loja-item atual" aria-current="true">
            <Marca nome={n.loja.nome} logo={state.loja.logo} />
            <span className="troca-loja-nome">{n.loja.nome}</span>
            <Icon name="check" size={16} />
          </span>
          {outras.map((l) => (
            <button key={l.id} type="button" role="menuitem" className="troca-loja-item" onClick={() => { setAberto(false); n.abrirLoja(l); }}>
              <Marca nome={l.nome} logo={logos.get(l.id)} />
              <span className="troca-loja-nome">{l.nome}</span>
            </button>
          ))}
          <button type="button" role="menuitem" className="troca-loja-item troca-loja-nova" onClick={() => { setAberto(false); n.trocarLoja(); }}>
            <span className="troca-loja-ini" aria-hidden="true"><Icon name="plus" size={16} /></span>
            <span className="troca-loja-nome">Cadastrar outra loja</span>
          </button>
        </div>
      )}
    </div>
  );
}
