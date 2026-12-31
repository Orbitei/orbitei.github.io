import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';
import { formatBRL } from '../core/money';
import { sugerirChamada, sugerirGruposCombos, type GrupoVitrine } from '../core/combosCardapio';
import type { Vitrine } from '../types';

/** Restaurante: o que ajuda o cliente a pedir mais (combos com escolha, sugestões, adicionais e frases). */
export function CardapioVendaMais({ v, set }: { v: Vitrine; set: (patch: Partial<Vitrine>) => void }) {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const produtos = state.lista.produtos;
  const porId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);
  // os modelos com sabores são cuidados em Kits e ofertas
  const todos = v.grupos ?? [];
  const grupos = useMemo(() => todos.filter((g) => !g.sabores), [todos]);
  const sugestao = useMemo(() => (grupos.length ? [] : sugerirGruposCombos(produtos)), [grupos.length, produtos]);
  const semFrase = produtos.filter((p) => p.venda && !p.chamada?.trim());
  const rest = state.config.restaurante;
  const adicionais = rest?.adicionais ?? [];
  const lanchesComAd = (rest?.opcoes ?? []).filter((o) => o.usaAdicionais && porId.has(o.produtoId)).length;

  const mudarGrupo = (id: string, patch: Partial<GrupoVitrine>) => set({ grupos: todos.map((g) => (g.id === id ? { ...g, ...patch } : g)) });
  async function desfazer(g: GrupoVitrine) {
    const ok = await confirm({ titulo: `Separar o ${g.nome}?`, mensagem: `Os ${g.itens.length} combos voltam a aparecer um por um no catálogo.`, confirmar: 'Separar' });
    if (ok) set({ grupos: todos.filter((x) => x.id !== g.id) });
  }
  function sugerirFrases() {
    let n = 0;
    act.produtos(produtos.map((p) => (p.venda && !p.chamada?.trim() ? (n++, { ...p, chamada: sugerirChamada(p) }) : p)));
    toast(`${n} frase${n === 1 ? '' : 's'} sugerida${n === 1 ? '' : 's'}. Edite em Produtos, se quiser.`);
  }
  function ligarAdicional(id: string, ativo: boolean) {
    act.config((c) => (c.restaurante ? { ...c, restaurante: { ...c.restaurante, adicionais: c.restaurante.adicionais.map((a) => (a.id === id ? { ...a, ativo } : a)) } } : c));
  }

  return (
    <section className="card vm">
      <h2>Vender mais</h2>
      <p className="muted">O que ajuda o cliente a montar um pedido maior, sem empurrar.</p>

      <div className="vm-bloco">
        <h3>Combos com escolha</h3>
        {grupos.length === 0 && sugestao.length === 0 && <p className="muted small">Quando houver combos com tamanho no nome (Individual, Casal, Família), dá para juntar num cartão só por tamanho.</p>}
        {grupos.length === 0 && sugestao.length > 0 && (
          <div className="vm-sugestao">
            <p>
              Em vez de {sugestao.reduce((a, g) => a + g.itens.length, 0)} cartões de combo, o catálogo mostra <strong>{sugestao.length}</strong> ({sugestao.map((g) => g.nome.replace('Combo ', '')).join(', ')}) e o cliente escolhe o lanche dentro.
            </p>
            <Button onClick={() => { set({ grupos: [...todos, ...sugestao] }); toast('Combos juntados por tamanho.'); }}>Juntar combos por tamanho</Button>
          </div>
        )}
        {grupos.map((g) => (
          <div key={g.id} className="vm-grupo">
            <div className="vm-grupo-cab">
              <input aria-label="Nome do cartão" value={g.nome} maxLength={60} onChange={(e) => mudarGrupo(g.id, { nome: e.target.value })} />
              <input aria-label={`Selo do ${g.nome}`} placeholder="Selo (opcional)" value={g.selo ?? ''} maxLength={24} onChange={(e) => mudarGrupo(g.id, { selo: e.target.value || undefined })} />
              <Button variant="ghost" icon="x" onClick={() => desfazer(g)}>
                Separar
              </Button>
            </div>
            <input className="vm-grupo-desc" aria-label={`O que vem no ${g.nome}`} value={g.desc} maxLength={160} onChange={(e) => mudarGrupo(g.id, { desc: e.target.value })} />
            <ul className="vm-opcoes">
              {g.itens.map((o) => {
                const p = porId.get(o.produtoId);
                return (
                  <li key={o.produtoId}>
                    <span>{o.rotulo || p?.nome}</span>
                    <small className="muted">{p ? formatBRL(p.venda) : 'produto apagado'}</small>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="vm-bloco">
        <Toggle checked={v.sugestoes !== false} onChange={(on) => set({ sugestoes: on })} label="Sugerir acompanhamento ao adicionar" />
        <p className="muted small">Pôs um lanche no pedido: aparece “Que tal uma batata?”. Pôs a batata: “Complete com uma bebida gelada”. O cliente toca e adiciona, ou ignora.</p>
      </div>

      {(
        <div className="vm-bloco">
          <h3>Adicionais do lanche</h3>
          <p className="muted small">Aparecem ao abrir {lanchesComAd ? `os ${lanchesComAd} lanches que aceitam` : 'os lanches'}: o cliente escolhe e o preço já soma. Crie, mude o preço e escolha os lanches em <Link to="/adicionais">Adicionais</Link>.</p>
          <ul className="vm-adicionais">
            {adicionais.map((a) => (
              <li key={a.id}>
                <Toggle checked={a.ativo} onChange={(on) => ligarAdicional(a.id, on)} label={`${a.nome} · ${formatBRL(a.preco)}`} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="vm-bloco">
        <h3>Frase que chama o cliente</h3>
        <p className="muted small">Uma linha curta no cartão do produto, ex.: “Pra quem chega com fome de verdade.” Cada produto tem a sua em Produtos → editar.</p>
        {semFrase.length > 0 ? (
          <Button variant="secondary" icon="sparkle" onClick={sugerirFrases}>
            Sugerir para {semFrase.length} produto{semFrase.length === 1 ? '' : 's'} sem frase
          </Button>
        ) : (
          <p className="small">Todos os produtos já têm frase.</p>
        )}
      </div>
    </section>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}
