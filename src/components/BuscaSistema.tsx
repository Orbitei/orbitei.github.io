import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { acharTela } from '../core/acharTela';
import type { Familia, ItemNav } from '../core/menu';
import { pode } from '../core/permissoes';
import type { FuncaoId } from '../core/segmentos';
import type { Papel } from '../core/lojas';
import { Icon } from '../ui/icons';
import { Modal } from '../ui/ui';
import './buscaSistema.css';

/** "O que você quer fazer?": leva direto à tela certa. Abre pelo menu ou com Ctrl+K. */
export function BuscaSistema({ menu, papel, ligadas, aoAbrir }: { menu: (ItemNav | Familia)[]; papel: Papel; ligadas: Set<FuncaoId>; aoAbrir?: () => void }) {
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState('');
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        // não abre por cima de outra janela
        if (document.querySelector('dialog[open]')) return;
        e.preventDefault();
        setTexto('');
        setSel(0);
        setAberta(true);
      }
    };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, []);
  // a janela foca o botão de fechar ao abrir: o cursor precisa estar no campo
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!aberta) return;
    const t = window.setTimeout(() => campo.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [aberta]);
  const achados = aberta ? acharTela(texto, menu, (a) => pode(papel, a), ligadas) : [];
  const ir = (to: string) => {
    setAberta(false);
    aoAbrir?.();
    nav(to);
  };
  return (
    <>
      <button type="button" className="nav-item nav-busca" onClick={() => { setTexto(''); setSel(0); setAberta(true); }}>
        <Icon name="search" />
        <span>Buscar no sistema</span>
      </button>
      <Modal open={aberta} title="O que você quer fazer?" onClose={() => setAberta(false)}>
        <div className="bs">
          <input
            type="search"
            ref={campo}
            aria-label="Buscar no sistema"
            aria-controls="bs-lista"
            aria-activedescendant={achados[sel] ? `bs-${sel}` : undefined}
            role="combobox"
            aria-expanded="true"
            placeholder="Ex.: taxa de entrega, iFood, Pix, fiado"
            value={texto}
            onChange={(e) => { setTexto(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(achados.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter' && achados[sel]) { e.preventDefault(); ir(achados[sel].to); }
            }}
          />
          <ul id="bs-lista" role="listbox" aria-label="Telas">
            {achados.map((a, i) => (
              <li key={`${a.to}${a.titulo}`} id={`bs-${i}`} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => ir(a.to)}>
                <strong>{a.titulo}</strong>
                {a.onde && <small>{a.onde}</small>}
              </li>
            ))}
          </ul>
          {texto.trim() && !achados.length && <p className="muted">Nada com essa palavra. Tente outra, como “preço”, “entrega” ou “caixa”.</p>}
        </div>
      </Modal>
    </>
  );
}
