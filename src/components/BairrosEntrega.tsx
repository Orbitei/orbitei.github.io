import { useState } from 'react';
import { Button, Field, MoneyInput } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';

type Bairro = { nome: string; taxa: number };

/** Bairros com taxa própria: grátis ou com valor. Quem é de outro bairro segue a taxa de cima. */
export default function BairrosEntrega({ bairros, mudar }: { bairros: Bairro[]; mudar: (b: Bairro[]) => void }) {
  const [nome, setNome] = useState('');
  const [taxa, setTaxa] = useState<number | null>(null);
  const liso = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  function por() {
    if (!nome.trim()) return;
    // o mesmo bairro de novo troca a taxa
    mudar([...bairros.filter((b) => liso(b.nome) !== liso(nome)), { nome: nome.replace(/\s+/g, ' ').trim(), taxa: taxa ?? 0 }].sort((a, b) => a.taxa - b.taxa || a.nome.localeCompare(b.nome, 'pt-BR')));
    setNome('');
    setTaxa(null);
  }
  return (
    <div className="be">
      <p className="be-t">Bairros com taxa diferente (opcional)</p>
      <p className="muted small">O cliente escolhe o bairro e já vê a taxa. Os outros bairros seguem a taxa de cima.</p>
      {bairros.length > 0 && (
        <ul>
          {bairros.map((b) => (
            <li key={b.nome}>
              <span>{b.nome}</span>
              <strong>{b.taxa ? formatBRL(b.taxa) : 'Entrega grátis'}</strong>
              <button type="button" className="icon-btn" aria-label={`Tirar ${b.nome}`} onClick={() => mudar(bairros.filter((x) => x !== b))}>
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="be-novo">
        <Field label="Bairro">{(id) => <input id={id} value={nome} maxLength={40} placeholder="Ex.: Centro" onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); por(); } }} />}</Field>
        <Field label="Taxa (vazio = grátis)">{(id) => <MoneyInput id={id} value={taxa} onChange={setTaxa} />}</Field>
        <Button variant="secondary" icon="plus" disabled={!nome.trim()} onClick={por}>
          Pôr bairro
        </Button>
      </div>
    </div>
  );
}
