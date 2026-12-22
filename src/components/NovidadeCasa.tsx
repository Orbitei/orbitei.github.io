import { diaLocal } from '../core/vendas';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { Field } from '../ui/ui';
import { formatBRL } from '../core/money';
import type { Vitrine } from '../types';

/** "Novidade da casa": a loja liga quando lança um lanche ou combo. Aparece no topo do catálogo, sem cara de promoção. */
export function NovidadeCasa({ v, set }: { v: Vitrine; set: (patch: Partial<Vitrine>) => void }) {
  const { state } = useApp();
  const n = v.novidade ?? { ativo: false, titulo: '', texto: '', produtos: [] };
  const mudar = (patch: Partial<NonNullable<Vitrine['novidade']>>) => set({ novidade: { ...n, ...patch } });
  const produtos = state.lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const escolhidos = n.produtos.map((id) => produtos.find((p) => p.id === id)).filter(Boolean) as typeof produtos;
  const hoje = diaLocal(new Date());
  const venceu = !!n.ate && n.ate < hoje;
  return (
    <section className="card novidade-casa">
      <h2>Novidade da casa</h2>
      <p className="muted small">Lançou um hambúrguer ou um combo? Ligue e ele aparece em destaque no topo do catálogo. Não é promoção: mostra o preço normal, sem preço riscado nem selo de oferta. Desligue quando deixar de ser novidade.</p>
      <label className="check">
        <input type="checkbox" checked={n.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} /> Mostrar a novidade no catálogo
      </label>
      {n.ativo && (
        <div className="nc-campos">
          <div className="form-grid">
            <Field label="Título">{(id) => <input id={id} value={n.titulo} maxLength={60} placeholder="Chegou o Smash Trufado" onChange={(e) => mudar({ titulo: e.target.value })} />}</Field>
            <Field label="Fica no ar até" hint={venceu ? 'Já passou: não aparece mais. Mude a data ou desligue.' : 'Vazio = até você desligar.'}>
              {(id) => <input id={id} type="date" value={n.ate ?? ''} min={hoje} onChange={(e) => { const { ate: _a, ...resto } = n; void _a; set({ novidade: e.target.value ? { ...resto, ate: e.target.value } : resto }); }} />}
            </Field>
          </div>
          <Field label="Texto curto (opcional)">{(id) => <textarea id={id} rows={2} maxLength={200} value={n.texto} placeholder="Blend 150 g, queijo brie e cebola caramelizada. Só nesta semana de lançamento." onChange={(e) => mudar({ texto: e.target.value })} />}</Field>
          <Field label={`Produtos em destaque (${escolhidos.length} de 3)`} hint={<>Ainda não cadastrou? Cadastre em <Link to="/produtos">Produtos</Link> e volte aqui.</>}>
            {(id) => (
              <select id={id} value="" disabled={escolhidos.length >= 3} onChange={(e) => e.target.value && mudar({ produtos: [...n.produtos, e.target.value].slice(0, 3) })}>
                <option value="">{escolhidos.length >= 3 ? 'Já tem 3' : '+ Escolher produto'}</option>
                {produtos.filter((p) => !n.produtos.includes(p.id)).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} · {formatBRL(p.venda)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {escolhidos.length > 0 && (
            <ul className="nc-lista">
              {escolhidos.map((p) => (
                <li key={p.id}>
                  {p.foto ? <img src={p.foto} alt="" /> : <span className="nc-sem" aria-hidden="true" />}
                  <span>
                    <strong>{p.nome}</strong>
                    <small className="muted">{formatBRL(p.venda)}{!p.foto ? ' · sem foto: com foto chama mais atenção' : ''}</small>
                  </span>
                  <button type="button" className="link-btn" onClick={() => mudar({ produtos: n.produtos.filter((x) => x !== p.id) })}>
                    Tirar
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!escolhidos.length && <p className="small aviso-suporte">Escolha pelo menos um produto: sem produto, a área não aparece.</p>}
        </div>
      )}
    </section>
  );
}
