import { useState } from 'react';
import { useApp } from '../state/store';
import { useFeedback, useDocumentTitle } from '../ui/feedback';
import { Button, Empty, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { norm } from '../core/normalize';
import { OrdemItens } from '../components/OrdemItens';
import { cartoesDaCategoria } from '../core/ordemCardapio';
import { vitrineDe } from '../core/vitrine';
import { segmentoDe } from '../core/segmentos';
import { planoCategorias } from '../core/categorias';

export default function Categorias() {
  useDocumentTitle('Categorias e ordem');
  const { state, act } = useApp();
  const { confirm, toast } = useFeedback();
  const [nova, setNova] = useState('');
  const [edit, setEdit] = useState<{ de: string; texto: string } | null>(null);
  const { categorias, produtos } = state.lista;
  const count = (c: string) => produtos.filter((p) => p.categoria === c).length;
  const semCat = produtos.filter((p) => !p.categoria).length;
  const plano = planoCategorias(categorias);
  // a organização sugerida é a de empório (grãos, temperos…)
  const comida = segmentoDe(state.config.segmento)?.catalogo === 'restaurante' || vitrineDe(state.loja).visual?.estilo === 'restaurante';
  const [aberta, setAberta] = useState<string | null>(null);
  const v = vitrineDe(state.loja);
  const mover = (i: number, d: -1 | 1) => {
    const n = [...categorias];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    act.organizarCategorias([], n);
  };

  async function organizar() {
    const ok = await confirm({
      titulo: 'Organizar as categorias?',
      mensagem: (
        <>
          {plano.renomear.length > 0 && (
            <>
              <p>
                <strong>Mudam de nome</strong> (os produtos vão junto):
              </p>
              <ul>
                {plano.renomear.map(([de, para]) => (
                  <li key={de}>
                    {de} → {para}
                  </li>
                ))}
              </ul>
            </>
          )}
          {plano.criar.length > 0 && (
            <p>
              <strong>Novas:</strong> {plano.criar.join(', ')}.
            </p>
          )}
          <p>Nenhum produto muda de categoria. Categoria vazia não aparece no catálogo: ela surge quando vocês colocarem o primeiro produto nela.</p>
        </>
      ),
      confirmar: 'Organizar categorias',
    });
    if (!ok) return;
    act.organizarCategorias(plano.renomear, plano.ordem);
    toast('Categorias organizadas. Agora é só mudar os produtos de lugar.');
  }

  function adicionar() {
    const n = nova.trim();
    if (!n) return;
    if (categorias.some((c) => norm(c) === norm(n))) return toast('Essa categoria já existe.', 'erro');
    act.addCategoria(n);
    setNova('');
  }

  function renomear() {
    if (!edit) return;
    const t = edit.texto.trim();
    if (!t) return;
    if (norm(t) !== norm(edit.de) && categorias.some((c) => norm(c) === norm(t))) {
      return toast('Já existe uma categoria com esse nome.', 'erro');
    }
    act.renomearCategoria(edit.de, t);
    setEdit(null);
  }

  async function excluir(c: string) {
    const n = count(c);
    const ok = await confirm({
      titulo: `Excluir a categoria “${c}”?`,
      mensagem: n > 0 ? (
        <p>
          Os <strong>{n}</strong> produto{n === 1 ? '' : 's'} desta categoria <strong>não serão excluídos</strong>: ficarão “Sem categoria”.
        </p>
      ) : (
        <p>A categoria está vazia.</p>
      ),
      confirmar: 'Excluir categoria',
      perigo: true,
    });
    if (ok) act.excluirCategoria(c);
  }

  return (
    <div className="page narrow">
      <PageHeader titulo="Categorias e ordem" subtitulo="A ordem daqui é a que o cliente vê no cardápio, e a mesma do PDV." />

      {plano.mudou && produtos.length > 0 && !comida && (
        <section className="card cat-sugestao" aria-labelledby="cat-sug-titulo">
          <div>
            <h2 id="cat-sug-titulo">Organização sugerida</h2>
            <p className="muted small">
              {[plano.criar.length ? `Cria ${plano.criar.length} categoria${plano.criar.length === 1 ? '' : 's'} nova${plano.criar.length === 1 ? '' : 's'}` : '', plano.renomear.length ? `renomeia ${plano.renomear.length}` : '', 'põe na ordem do catálogo'].filter(Boolean).join(', ')}
              . Os produtos ficam onde estão.
            </p>
          </div>
          <Button icon="tag" variant="secondary" onClick={organizar}>
            Ver e aplicar
          </Button>
        </section>
      )}

      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          adicionar();
        }}
      >
        <input aria-label="Nome da nova categoria" placeholder={comida ? 'Nome da nova categoria (ex.: Sobremesas)' : 'Nome da nova categoria (ex.: Grãos, Temperos, Bovinos)'} value={nova} onChange={(e) => setNova(e.target.value)} />
        <Button icon="plus" disabled={!nova.trim()} onClick={adicionar}>
          Adicionar
        </Button>
      </form>

      {categorias.length === 0 && semCat === 0 ? (
        <Empty titulo="Nenhuma categoria ainda" icon="tag">
          As categorias também são criadas automaticamente quando você importa um arquivo que traz essa coluna.
        </Empty>
      ) : (
        <ul className="list-card">
          {categorias.map((c, i) => (
            <li key={c} className={aberta === c ? 'ord-aberta' : ''}>
              {edit?.de === c ? (
                <form
                  className="add-row inline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    renomear();
                  }}
                >
                  <input aria-label={`Novo nome de ${c}`} value={edit.texto} onChange={(e) => setEdit({ de: c, texto: e.target.value })} autoFocus />
                  <Button onClick={renomear} icon="check">
                    Salvar
                  </Button>
                  <Button variant="ghost" onClick={() => setEdit(null)}>
                    Cancelar
                  </Button>
                </form>
              ) : (
                <>
                  <span className="li-main">
                    <strong>{c}</strong>
                    <small className="muted">
                      {count(c) ? `${count(c)} produto${count(c) === 1 ? '' : 's'}` : 'Vazia · não aparece no catálogo'}
                    </small>
                  </span>
                  <span className="row-actions">
                    {cartoesDaCategoria(produtos, c, v).length > 1 && (
                      <button type="button" className="link-btn" aria-expanded={aberta === c} aria-label={`Ordem dos itens de ${c}`} onClick={() => setAberta(aberta === c ? null : c)}>
                        {aberta === c ? 'Fechar' : 'Ordem dos itens'}
                      </button>
                    )}
                    <button type="button" className="icon-btn" aria-label={`Subir ${c}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Descer ${c}`} disabled={i === categorias.length - 1} onClick={() => mover(i, 1)}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Renomear ${c}`} onClick={() => setEdit({ de: c, texto: c })}>
                      <Icon name="edit" />
                    </button>
                    <button type="button" className="icon-btn danger" aria-label={`Excluir ${c}`} onClick={() => excluir(c)}>
                      <Icon name="trash" />
                    </button>
                  </span>
                  {aberta === c && <OrdemItens categoria={c} />}
                </>
              )}
            </li>
          ))}
          {semCat > 0 && (
            <li>
              <span className="li-main">
                <strong className="muted">Sem categoria</strong>
                <small className="muted">
                  {semCat} produto{semCat === 1 ? '' : 's'}
                </small>
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
