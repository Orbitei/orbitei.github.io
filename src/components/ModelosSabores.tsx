import { useState } from 'react';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button, Field, MoneyInput } from '../ui/ui';
import { Icon } from '../ui/icons';
import { fotoGrande, fotoProduto } from '../ui/foto';
import { useNuvem } from '../nuvem/NuvemProvider';
import { MAX_MODELOS, MAX_SABORES, lerSabores, produtosDosSabores, type GrupoVitrine } from '../core/combosCardapio';
import { vitrineDe } from '../core/vitrine';
import { formatBRL } from '../core/money';
import { newId, norm } from '../core/normalize';
import type { Product } from '../types';

type Foto = { foto?: string; fotoG?: string };

/** Modelos com sabores: o cliente vê a foto do modelo, toca e escolhe quantos quer de cada sabor. */
export default function ModelosSabores() {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const { loja, lista } = state;
  const v = vitrineDe(loja);
  const todos = v.grupos ?? [];
  const modelos = todos.filter((g) => g.sabores);
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const porId = new Map(lista.produtos.map((p) => [p.id, p]));
  const usados = new Set(todos.flatMap((g) => g.itens.map((i) => i.produtoId)));
  const gravar = (grupos: GrupoVitrine[], ocultos = v.ocultos) => act.loja({ vitrine: { ...v, grupos, ocultos } });
  const mudar = (id: string, patch: Partial<GrupoVitrine>) => gravar(todos.map((g) => (g.id === id ? { ...g, ...patch } : g)));

  async function apagar(g: GrupoVitrine) {
    const ok = await confirm({ titulo: `Desfazer ${g.nome}?`, mensagem: g.rascunho ? 'O modelo é apagado. Os sabores continuam em Produtos, escondidos do cardápio.' : 'O cartão sai do cardápio. Os sabores continuam em Produtos e passam a aparecer um por um.', confirmar: 'Desfazer' });
    if (!ok) return;
    gravar(todos.filter((x) => x.id !== g.id));
    setAberto(null);
  }

  return (
    <section className="card ms" aria-labelledby="ms-titulo">
      <div className="card-head">
        <h2 id="ms-titulo">Modelos com sabores</h2>
        {!novo && modelos.length > 0 && modelos.length < MAX_MODELOS && (
          <Button icon="plus" onClick={() => { setNovo(true); setAberto(null); }}>
            Novo modelo
          </Button>
        )}
      </div>
      <p className="muted">O cliente vê a foto, toca e escolhe os sabores. Serve para milk-shake, pote de doce, açaí e outras combinações. Só aparece no cardápio quando você puser.</p>
      {!novo && !modelos.length && (
        <div>
          <Button icon="plus" onClick={() => setNovo(true)}>
            Criar o primeiro modelo
          </Button>
        </div>
      )}
      {novo && (
        <NovoModelo
          categorias={lista.categorias}
          nomes={modelos.map((g) => g.nome)}
          fechar={() => setNovo(false)}
          criar={(g, produtos) => {
            produtos.forEach((p) => act.salvarProduto(p));
            // nasce rascunho: nada aparece para o cliente até a loja pôr no cardápio
            gravar([...todos, { ...g, rascunho: true }], [...v.ocultos, ...produtos.map((p) => p.id)]);
            setNovo(false);
            setAberto(g.id);
            toast(`${g.nome} salvo como rascunho`);
          }}
        />
      )}
      {modelos.length > 0 && (
        <ul className="ms-lista">
          {modelos.map((g) => {
            const itens = g.itens.flatMap((i) => (porId.has(i.produtoId) ? [{ ...i, p: porId.get(i.produtoId)! }] : []));
            const fora = !!g.rascunho;
            const precos = itens.map((i) => i.p.venda ?? 0).filter((n) => n > 0);
            const min = Math.min(...precos);
            const on = aberto === g.id;
            return (
              <li key={g.id} className="ms-item">
                <button type="button" className="ms-cab" aria-expanded={on} onClick={() => setAberto(on ? null : g.id)}>
                  {g.foto ? <img src={g.foto} alt="" /> : <span className="ms-semfoto">sem foto</span>}
                  <span className="ms-tx">
                    <strong>{g.nome}</strong>
                    <small className="muted">
                      {itens.length} sabor{itens.length === 1 ? '' : 'es'}
                      {precos.length ? ` · ${Math.max(...precos) > min ? 'a partir de ' : ''}${formatBRL(min)}` : ''}
                      {fora ? ' · Rascunho' : ' · No cardápio'}
                    </small>
                  </span>
                  <span className="ms-abre">{on ? 'Fechar' : 'Editar'}</span>
                </button>
                {on && (
                  <Editor
                    key={g.id}
                    g={g}
                    itens={itens}
                    fora={fora}
                    soltos={lista.produtos.filter((p) => !usados.has(p.id) && p.venda && p.unidade === 'un')}
                    mudar={(patch) => mudar(g.id, patch)}
                    salvar={(p) => act.salvarProduto(p)}
                    juntar={(novos, criar) => {
                      if (criar) novos.forEach((p) => act.salvarProduto(p));
                      const itensNovos = [...g.itens, ...novos.map((p) => ({ produtoId: p.id, rotulo: rotulo(p.nome, g.nome) }))];
                      // no rascunho, o sabor criado agora fica escondido; o produto que já vendia sozinho continua no ar
                      gravar(todos.map((x) => (x.id === g.id ? { ...x, itens: itensNovos } : x)), fora && criar ? [...v.ocultos, ...novos.map((p) => p.id)] : v.ocultos);
                    }}
                    esconder={(sim) => {
                      const ids = new Set(g.itens.map((i) => i.produtoId));
                      gravar(todos.map((x) => (x.id === g.id ? { ...x, rascunho: sim ? true : undefined } : x)), sim ? [...new Set([...v.ocultos, ...ids])] : v.ocultos.filter((id) => !ids.has(id)));
                      toast(sim ? `${g.nome} saiu do cardápio` : `${g.nome} está no cardápio`);
                    }}
                    apagar={() => apagar(g)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** "Pote de doce Brigadeiro" no modelo "Pote de doce" -> "Brigadeiro" */
const rotulo = (nome: string, modelo: string) => (norm(nome).startsWith(norm(modelo) + ' ') ? nome.trim().slice(modelo.trim().length).trim() : nome.trim()).slice(0, 60);

function FotoModelo({ foto, nome, por }: { foto?: string; nome: string; por: (f: Foto) => void }) {
  const nuvem = useNuvem();
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  return (
    <div className="ms-foto">
      {foto ? <img src={foto} alt={`Foto de ${nome || 'modelo'}`} /> : <span className="ms-semfoto">sem foto</span>}
      <div className="row-gap wrap">
        <label className="btn btn-secondary">
          {lendo ? 'Enviando…' : foto ? 'Trocar foto' : 'Pôr foto do modelo'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={lendo}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setErro('');
              setLendo(true);
              try {
                const pequena = await fotoProduto(f);
                let fotoG: string | undefined;
                // a grande sobe à parte; sem internet fica só a pequena
                if (nuvem.fase === 'conectado' && nuvem.servico) fotoG = await nuvem.servico.salvarFotoGrande(await fotoGrande(f)).catch(() => undefined);
                por({ foto: pequena, fotoG });
              } catch {
                setErro('Não consegui ler esta imagem. Tente outra (JPG ou PNG).');
              }
              setLendo(false);
            }}
          />
        </label>
        {foto && !lendo && (
          <Button variant="ghost" onClick={() => por({ foto: undefined, fotoG: undefined })}>
            Tirar
          </Button>
        )}
      </div>
      {erro && <span className="field-error" role="alert">{erro}</span>}
    </div>
  );
}

function NovoModelo({ categorias, nomes, criar, fechar }: { categorias: string[]; nomes: string[]; criar: (g: GrupoVitrine, p: Product[]) => void; fechar: () => void }) {
  const [nome, setNome] = useState('');
  const [foto, setFoto] = useState<Foto>({});
  const [preco, setPreco] = useState<number | null>(null);
  const [texto, setTexto] = useState('');
  const [cat, setCat] = useState(categorias.find((c) => /doce|sobremesa/i.test(c)) ?? '');
  const [tentou, setTentou] = useState(false);
  const sabores = lerSabores(texto);
  const erros = {
    nome: !nome.trim() ? 'Escreva o nome do modelo.' : nomes.some((n) => norm(n) === norm(nome)) ? 'Já existe um modelo com este nome.' : null,
    preco: !preco || preco <= 0 ? 'Informe o preço.' : null,
    sabores: !sabores.length ? 'Escreva pelo menos um sabor.' : null,
    cat: !cat.trim() ? 'Diga em qual parte do cardápio ele entra.' : null,
  };
  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (Object.values(erros).some(Boolean)) return;
    const n = nome.trim();
    const produtos = produtosDosSabores(n, sabores, preco!, cat);
    criar({ id: newId(), nome: n, desc: '', pergunta: 'Escolha os sabores', sabores: true, ...(foto.foto ? { foto: foto.foto } : {}), ...(foto.fotoG ? { fotoG: foto.fotoG } : {}), itens: produtos.map((p, i) => ({ produtoId: p.id, rotulo: sabores[i] })) }, produtos);
  }
  return (
    <form className="ms-novo" onSubmit={enviar} noValidate>
      <FotoModelo foto={foto.foto} nome={nome} por={setFoto} />
      <div className="form-grid">
        <Field label="Nome do modelo" erro={tentou ? erros.nome : null}>
          {(id) => <input id={id} value={nome} maxLength={40} placeholder="Ex.: Milk-shake 400 ml" autoComplete="off" onChange={(e) => setNome(e.target.value)} />}
        </Field>
        <Field label="Preço de cada um" erro={tentou ? erros.preco : null} hint="Depois dá para mudar por sabor.">
          {(id) => <MoneyInput id={id} value={preco} onChange={setPreco} />}
        </Field>
        <Field label="Sabores" className="span-2" erro={tentou ? erros.sabores : null} hint={sabores.length ? `${sabores.length} sabor${sabores.length === 1 ? '' : 'es'}: ${sabores.join(', ')}` : 'Um por linha ou separados por vírgula.'}>
          {(id) => <textarea id={id} rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} />}
        </Field>
        <Field label="Categoria no cardápio" erro={tentou ? erros.cat : null}>
          {(id) => (
            <>
              <input id={id} list="ms-cats" value={cat} maxLength={40} placeholder="Ex.: Doces" autoComplete="off" onChange={(e) => setCat(e.target.value)} />
              <datalist id="ms-cats">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
            </>
          )}
        </Field>
      </div>
      <div className="row-gap wrap">
        <Button type="submit">Criar modelo</Button>
        <Button variant="ghost" onClick={fechar}>Cancelar</Button>
      </div>
    </form>
  );
}

function Editor({ g, itens, fora, soltos, mudar, salvar, juntar, esconder, apagar }: { g: GrupoVitrine; itens: { produtoId: string; rotulo: string; p: Product }[]; fora: boolean; soltos: Product[]; mudar: (p: Partial<GrupoVitrine>) => void; salvar: (p: Product) => void; juntar: (p: Product[], criar: boolean) => void; esconder: (sim: boolean) => void; apagar: () => void }) {
  const { confirm } = useFeedback();
  const [nome, setNome] = useState(g.nome);
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const cheio = g.itens.length >= MAX_SABORES;
  const novos = lerSabores(texto, itens.map((i) => i.rotulo));
  const base = itens[0]?.p;
  const achados = busca.trim() ? soltos.filter((p) => norm(p.nome).includes(norm(busca))).slice(0, 6) : [];
  /** o nome do modelo também vai no começo do nome dos sabores: é assim que sai no pedido */
  function renomear(n: string) {
    for (const i of itens) if (norm(i.p.nome) === norm(`${g.nome} ${i.rotulo}`)) salvar({ ...i.p, nome: `${n} ${i.rotulo}` });
    mudar({ nome: n });
  }
  async function tirar(i: { produtoId: string; rotulo: string }) {
    if (!(await confirm({ titulo: `Tirar ${i.rotulo}?`, mensagem: fora ? 'Ele sai deste modelo e continua em Produtos.' : 'Ele sai deste modelo e continua em Produtos, aparecendo sozinho no cardápio. Se só acabou, marque “Acabou”.', confirmar: 'Tirar' }))) return;
    mudar({ itens: g.itens.filter((x) => x.produtoId !== i.produtoId) });
  }
  return (
    <div className="ms-editor">
      <FotoModelo foto={g.foto} nome={g.nome} por={(f) => mudar(f)} />
      <div className="form-grid">
        <Field label="Nome do modelo">{(id) => <input id={id} value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} onBlur={() => { if (!nome.trim()) setNome(g.nome); else if (nome.trim() !== g.nome) renomear(nome.trim()); }} />}</Field>
        <Field label="Selo" hint="Opcional. Ex.: Lançamento">{(id) => <input id={id} value={g.selo ?? ''} maxLength={24} onChange={(e) => mudar({ selo: e.target.value || undefined })} />}</Field>
        <Field label="Descrição" className="span-2" hint="Opcional. Ex.: tamanho, camadas, o que vem.">{(id) => <input id={id} value={g.desc} maxLength={160} onChange={(e) => mudar({ desc: e.target.value })} />}</Field>
      </div>
      <h3>Sabores</h3>
      <ul className="ms-sabores">
        {itens.map((i) => (
          <li key={i.produtoId}>
            <strong>{i.rotulo || i.p.nome}</strong>
            <MoneyInput id={`ms-p-${i.produtoId}`} ariaLabel={`Preço de ${i.rotulo}`} value={i.p.venda} onChange={(n) => n && salvar({ ...i.p, venda: n })} />
            <label className="check">
              <input type="checkbox" checked={!!i.p.esgotado} onChange={(e) => salvar({ ...i.p, esgotado: e.target.checked || undefined })} /> Acabou
            </label>
            {itens.length > 1 && (
              <button type="button" className="icon-btn" aria-label={`Tirar ${i.rotulo} do modelo`} onClick={() => tirar(i)}>
                <Icon name="x" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="muted small">Foto, custo e estoque de cada sabor ficam em Produtos.</p>
      {cheio ? (
        <p className="muted small">Este modelo chegou a {MAX_SABORES} sabores, o máximo.</p>
      ) : (
        <div className="form-grid">
          <div className="ms-mais">
            <Field label="Novos sabores" hint={base ? `Entram por ${formatBRL(base.venda)}. Separe por vírgula.` : 'Separe por vírgula.'}>
              {(id) => <input id={id} value={texto} autoComplete="off" onChange={(e) => setTexto(e.target.value)} />}
            </Field>
            <Button variant="secondary" disabled={!novos.length || !base} onClick={() => { juntar(produtosDosSabores(g.nome, novos, base!.venda!, base!.categoria), true); setTexto(''); }}>
              {novos.length > 1 ? `Pôr ${novos.length} sabores` : 'Pôr sabor'}
            </Button>
          </div>
          <div>
            <Field label="Ou traga um produto já cadastrado">
              {(id) => <input id={id} type="search" value={busca} placeholder="Digite o nome" autoComplete="off" onChange={(e) => setBusca(e.target.value)} />}
            </Field>
            {achados.length > 0 && (
              <ul className="kit-achados">
                {achados.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => { juntar([p], false); setBusca(''); }}>
                      <Icon name="plus" /> {p.nome}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {busca.trim() && !achados.length && <p className="muted small">Nenhum produto por unidade com esse nome fora dos modelos.</p>}
          </div>
        </div>
      )}
      <div className="row-gap wrap ms-pe">
        {fora ? <Button onClick={() => esconder(false)}>Pôr no cardápio</Button> : <Button variant="secondary" onClick={() => esconder(true)}>Tirar do cardápio</Button>}
        <Button variant="ghost" onClick={apagar}>Desfazer modelo</Button>
      </div>
    </div>
  );
}
