import { plural } from '../core/plural';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, MoneyInput, NumberInput, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import { norm } from '../core/normalize';
import { aceitaAdicionais, colunasDosAdicionais, entraNaColuna, porNaColuna, apagarAdicional, salvarMonte, sugerirMonteBatata, definirAdicionaisDoProduto, insumoParecido, lucroAdicional, moverAdicional, novoAdicional, salvarAdicional } from '../core/adicionais';
import { FICHAS_VAZIAS, novoInsumo, unidadesCompativeis, type UnidadeFicha } from '../core/ficha';
import { pode } from '../core/permissoes';
import { fotoProduto } from '../ui/foto';
import { usePapel } from '../nuvem/NuvemProvider';
import type { AdicionalRestaurante, Product } from '../types';

const SUGESTOES: [string, number][] = [
  ['Bacon', 400],
  ['Cheddar', 300],
  ['Ovo', 250],
  ['Hambúrguer extra', 800],
  ['Catupiry', 400],
  ['Cebola caramelizada', 300],
];

/** Vendidos no mês: conta os nomes de venda "Smash + Bacon, 2x Cheddar". */
function vendidosNoMes(vendas: import('../types').Venda[], ads: AdicionalRestaurante[]) {
  const mes = new Date().toISOString().slice(0, 7);
  const out = new Map<string, number>();
  for (const v of vendas) {
    if (v.cancelada || !v.quando.startsWith(mes)) continue;
    for (const i of v.itens) {
      const k = i.nome.indexOf(' + ');
      if (k < 0) continue;
      const partes = i.nome.slice(k + 3).split(/,\s*/);
      const vezes = i.unidade === 'un' ? i.qtd : 1;
      for (const p of partes) {
        const m = /^(\d+)x\s+(.+)$/.exec(p.trim());
        const q = m ? Number(m[1]) : 1;
        const nome = norm(m ? m[2] : p);
        const a = ads.find((x) => norm(x.nome) === nome);
        if (a) out.set(a.id, (out.get(a.id) ?? 0) + q * vezes);
      }
    }
  }
  return out;
}

export default function Adicionais() {
  useDocumentTitle('Adicionais');
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const papel = usePapel();
  const verCusto = pode(papel, 'custos');
  const cfg = state.config;
  const ads = cfg.restaurante?.adicionais ?? [];
  const ft = cfg.fichas ?? FICHAS_VAZIAS;
  const vendidos = useMemo(() => vendidosNoMes(cfg.vendas ?? [], ads), [cfg.vendas, ads]);
  const [aberto, setAberto] = useState<string | null>(null);

  // arrastar: a lista só é gravada ao soltar
  const [arrasta, setArrasta] = useState<{ id: string; para: number } | null>(null);
  const painel = useRef<HTMLUListElement>(null);
  const vistos = useMemo(() => {
    const a = arrasta && ads.find((x) => x.id === arrasta.id);
    if (!a) return ads;
    const resto = ads.filter((x) => x.id !== a.id);
    return [...resto.slice(0, arrasta.para), a, ...resto.slice(arrasta.para)];
  }, [ads, arrasta]);
  const mover = (id: string, para: number) => act.config((s) => moverAdicional(s, id, para));
  const arrastaRef = useRef(arrasta);
  arrastaRef.current = arrasta;
  const arrastandoId = arrasta?.id;
  useEffect(() => {
    if (!arrastandoId) return;
    // na janela, e não no botão: o cartão muda de lugar enquanto é arrastado
    const move = (e: PointerEvent) => {
      if (!painel.current) return;
      // posição = quantos dos outros cartões têm o meio acima do dedo
      const para = [...painel.current.children].filter((li) => {
        if ((li as HTMLElement).dataset.id === arrastandoId) return false;
        const c = li.getBoundingClientRect();
        return c.top + c.height / 2 < e.clientY;
      }).length;
      setArrasta((x) => (x && x.para !== para ? { ...x, para } : x));
      if (e.clientY < 90) window.scrollBy(0, -12);
      else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 12);
    };
    const solta = () => {
      const x = arrastaRef.current;
      if (x) act.config((s) => (s.restaurante?.adicionais.findIndex((k) => k.id === x.id) === x.para ? s : moverAdicional(s, x.id, x.para)));
      setArrasta(null);
    };
    const larga = () => setArrasta(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', solta);
    window.addEventListener('pointercancel', larga);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', solta);
      window.removeEventListener('pointercancel', larga);
    };
  }, [arrastandoId, act]);

  const salvar = (a: AdicionalRestaurante) => act.config((s) => salvarAdicional(s, a));
  const criar = (nome = '', preco = 0) => {
    const a = novoAdicional(nome, preco);
    const ins = insumoParecido(nome, ft);
    salvar(ins ? { ...a, insumoId: ins.id, qtd: ins.unidade === 'un' ? 1 : 30, unidade: ins.unidade === 'kg' ? 'g' : ins.unidade === 'L' ? 'ml' : ins.unidade } : a);
    if (!nome) setAberto(a.id);
  };
  async function apagar(a: AdicionalRestaurante) {
    if (await confirm({ titulo: `Apagar o adicional ${a.nome || 'sem nome'}?`, mensagem: 'Ele sai do catálogo, do PDV e de todos os produtos.', confirmar: 'Apagar adicional', perigo: true })) act.config((s) => apagarAdicional(s, a.id));
  }
  /** Liga o ingrediente: escolhe um da Ficha ou cria um novo com o nome do adicional. */
  function ligarInsumo(a: AdicionalRestaurante, valor: string) {
    if (valor === '') {
      const { insumoId: _i, qtd: _q, unidade: _u, ...resto } = a;
      void _i; void _q; void _u;
      return salvar(resto);
    }
    if (valor === 'novo') {
      const ins = { ...novoInsumo(a.nome || 'Ingrediente') };
      act.config((s) => ({ ...s, fichas: { ...(s.fichas ?? FICHAS_VAZIAS), insumos: [...(s.fichas ?? FICHAS_VAZIAS).insumos, ins] } }));
      toast(`Ingrediente ${ins.nome} criado na Ficha técnica: preencha quanto pagou para ver o custo.`);
      return salvar({ ...a, insumoId: ins.id, qtd: 30, unidade: 'g' });
    }
    const ins = ft.insumos.find((i) => i.id === valor);
    if (ins) salvar({ ...a, insumoId: ins.id, qtd: ins.unidade === 'un' ? 1 : (a.qtd ?? 30), unidade: unidadesCompativeis(ins.unidade).includes(a.unidade ?? 'g') ? (a.unidade ?? 'g') : ins.unidade === 'kg' ? 'g' : ins.unidade === 'L' ? 'ml' : ins.unidade });
  }

  const produtos = useMemo(() => state.lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')), [state.lista.produtos]);
  const porCategoria = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of produtos) m.set(p.categoria || 'Sem categoria', [...(m.get(p.categoria || 'Sem categoria') ?? []), p]);
    // lanches primeiro; bebidas e sobremesas (que quase nunca têm adicional) por último
    const peso = (c: string) => (/bebida|refri|suco|drink|sobremesa|doce/i.test(c) ? 2 : /lanche|burg|hamb|açaí|acai|pizza|porç|porc|prato|marmit/i.test(c) ? 0 : 1);
    return [...m.entries()].sort((a, b) => peso(a[0]) - peso(b[0]));
  }, [produtos]);
  const aceitam = produtos.filter((p) => aceitaAdicionais(cfg, p.id).usa).length;
  const faltam = SUGESTOES.filter(([n]) => !ads.some((a) => norm(a.nome) === norm(n)));

  return (
    <div className="page adicionais">
      <PageHeader titulo="Adicionais" subtitulo="O que o cliente acrescenta no lanche (bacon, cheddar, ovo…). Aparecem no catálogo ao abrir o produto e no PDV ao escolher o produto, com o preço já somado." />

      <section className="card">
        <div className="card-head">
          <h2>Lista de adicionais</h2>
          <Button icon="plus" onClick={() => criar()}>
            Novo adicional
          </Button>
        </div>
        {ads.length === 0 && (
          <Empty icon="plus" titulo="Nenhum adicional ainda">
            Crie o primeiro ou toque numa sugestão abaixo.
          </Empty>
        )}
        {ads.length > 0 && (
          <ul className="ad-painel" ref={painel}>
            {vistos.map((a, pos) => {
              const l = verCusto ? lucroAdicional(a, ft) : null;
              const ins = a.insumoId ? ft.insumos.find((i) => i.id === a.insumoId) : undefined;
              const abrir = aberto === a.id;
              return (
                <li key={a.id} data-id={a.id} className={`${a.ativo ? '' : 'desligado'}${abrir ? ' aberto' : ''}${arrasta?.id === a.id ? ' arrastando' : ''}`}>
                  <div className="ad-linha">
                    <div className="ad-ordem">
                      <span
                        className="ad-pega"
                        title="Arraste para mudar a posição"
                        aria-hidden="true"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          setArrasta({ id: a.id, para: pos });
                        }}
                      >
                        <svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" focusable="false">
                          {[4, 10, 16].map((y) => [4, 10].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.7" />))}
                        </svg>
                      </span>
                      <button type="button" className="icon-btn" aria-label={`Subir ${a.nome}`} disabled={pos === 0} onClick={() => mover(a.id, pos - 1)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 15l6-6 6 6" /></svg>
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Descer ${a.nome}`} disabled={pos === ads.length - 1} onClick={() => mover(a.id, pos + 1)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" /></svg>
                      </button>
                    </div>
                    <input aria-label="Nome do adicional" className="ad-nome-in" value={a.nome} maxLength={40} placeholder="Ex.: Bacon" onChange={(e) => salvar({ ...a, nome: e.target.value })} />
                    <MoneyInput ariaLabel={`Preço de ${a.nome}`} value={a.preco || null} onChange={(v) => salvar({ ...a, preco: v ?? 0 })} />
                    <label className="check ad-tem">
                      <input type="checkbox" checked={a.disponivel} onChange={(e) => salvar({ ...a, disponivel: e.target.checked })} /> Tem hoje
                    </label>
                    <button type="button" className="link-btn" aria-expanded={abrir} onClick={() => setAberto(abrir ? null : a.id)}>
                      {abrir ? 'Fechar' : 'Mais'}
                    </button>
                  </div>
                  <div className="ad-info">
                    {l && l.cor !== 'sem' ? (
                      <mark className={`mt mt-${l.cor}`} title="O que sobra depois do custo do ingrediente">
                        custa {formatBRL(Math.round(l.custo!))} · sobra {formatBRL(Math.round(l.sobra!))} ({String(l.pct).replace('.', ',')}%)
                      </mark>
                    ) : verCusto && !(a.preco > 0) ? (
                      <span className="muted small">{l?.custo != null ? `Sai grátis para o cliente · custa ${formatBRL(Math.round(l.custo))} para a loja` : 'Sem preço: sai grátis para o cliente'}</span>
                    ) : verCusto ? (
                      <span className="muted small">{ins ? `Falta o preço de ${ins.nome} na Ficha técnica` : 'Ligue ao ingrediente para ver o custo'}</span>
                    ) : null}
                    {vendidos.get(a.id) ? <span className="muted small">{vendidos.get(a.id)} {plural(vendidos.get(a.id)!, 'vendido', 'vendidos')} este mês</span> : null}
                    {!a.ativo && <span className="muted small">Desligado: não aparece para o cliente</span>}
                  </div>
                  {abrir && (
                    <div className="ad-mais">
                      <label>
                        Até quantos por lanche
                        <NumberInput ariaLabel={`Máximo de ${a.nome} por lanche`} value={a.max} min={1} max={10} integer onChange={(v) => salvar({ ...a, max: Math.max(1, Math.min(10, v || 1)) })} />
                      </label>
                      {verCusto && (
                        <label>
                          Ingrediente usado
                          <select value={a.insumoId ?? ''} onChange={(e) => ligarInsumo(a, e.target.value)}>
                            <option value="">Nenhum</option>
                            {ft.insumos.filter((i) => !i.embalagem).map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.nome}
                              </option>
                            ))}
                            <option value="novo">+ Criar “{a.nome || 'ingrediente'}” na Ficha</option>
                          </select>
                        </label>
                      )}
                      {verCusto && ins && (
                        <label>
                          Quanto vai
                          <span className="ficha-qtd">
                            <NumberInput ariaLabel={`Quantidade de ${ins.nome} no adicional`} value={a.qtd ?? 0} min={0} onChange={(v) => salvar({ ...a, qtd: v })} />
                            <select aria-label="Unidade" value={a.unidade ?? 'g'} onChange={(e) => salvar({ ...a, unidade: e.target.value as UnidadeFicha })}>
                              {unidadesCompativeis(ins.unidade).map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </span>
                        </label>
                      )}
                      <label className="check">
                        <input type="checkbox" checked={a.ativo} onChange={(e) => salvar({ ...a, ativo: e.target.checked })} /> Mostrar no catálogo e no PDV
                      </label>
                      <button type="button" className="link-btn danger" onClick={() => apagar(a)}>
                        Apagar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {ads.length > 1 && <p className="muted small">Arraste pelos pontinhos ou use as setas para mudar a posição. O cliente vê nesta mesma ordem.</p>}
        {faltam.length > 0 && (
          <div className="ad-sugestoes">
            <span className="muted small">Sugestões:</span>
            {faltam.map(([n, p]) => (
              <button key={n} type="button" className="mini" onClick={() => criar(n, p)}>
                + {n} {formatBRL(p)}
              </button>
            ))}
          </div>
        )}
        <p className="muted small">“Tem hoje” desmarcado: acabou o bacon, ele some do catálogo até você marcar de novo. Ligado a um ingrediente da <Link to="/ficha">Ficha técnica</Link>, o sistema mostra quanto custa e quanto sobra.</p>
      </section>

      {ads.length > 0 && <OndeEntra ads={ads} />}

      {ads.length > 0 && <MonteSeu ads={ads} />}

      {ads.length > 0 && (
        <section className="card">
          <h2>Produto por produto</h2>
          <details>
            <summary>Ajustar um produto diferente dos outros</summary>
          <p className="muted">{aceitam ? `${aceitam} ${plural(aceitam, 'produto aceita', 'produtos aceitam')} adicionais.` : 'Marque os produtos em que o cliente pode acrescentar.'} Ao marcar um produto, ele aceita todos os adicionais da lista; toque em “escolher” para limitar (o açaí aceita leite em pó, o Smash aceita bacon).</p>
          {porCategoria.map(([cat, lista]) => {
            const todos = lista.every((p) => aceitaAdicionais(cfg, p.id).usa);
            return (
              <fieldset key={cat} className="ad-cat">
                <legend>
                  <label className="check">
                    <input type="checkbox" checked={todos} onChange={(e) => act.config((s) => lista.reduce((acc, p) => definirAdicionaisDoProduto(acc, p.id, e.target.checked, aceitaAdicionais(acc, p.id).ids), s))} /> {cat}
                  </label>
                </legend>
                <ul>
                  {lista.map((p) => (
                    <ProdutoAceita key={p.id} p={p} ads={ads} />
                  ))}
                </ul>
              </fieldset>
            );
          })}
          </details>
        </section>
      )}
    </div>
  );
}

/** Tabela: onde cada adicional entra (hambúrguer, batata…). Vale igual para o cardápio e o PDV. */
function OndeEntra({ ads }: { ads: AdicionalRestaurante[] }) {
  const { state, act } = useApp();
  const grupos = state.loja.vitrine?.grupos ?? [];
  const cols = colunasDosAdicionais(state.config, state.lista.produtos, state.lista.categorias, new Set(grupos.flatMap((g) => g.itens.map((i) => i.produtoId))));
  if (!cols.length) return null;
  return (
    <section className="card">
      <h2>Onde cada adicional entra</h2>
      <p className="muted">Marque o que combina com cada coisa. Vale igual no cardápio do cliente e no PDV.</p>
      <div className="table-scroll">
        <table className="table ad-onde">
          <thead>
            <tr>
              <th>Adicional</th>
              {cols.map((c) => (
                <th key={c.id}>{c.nome}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ads.map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.nome || 'Sem nome'}</th>
                {cols.map((c) => {
                  const e = entraNaColuna(state.config, a.id, c);
                  return (
                    <td key={c.id}>
                      <label>
                        <input type="checkbox" aria-label={`${a.nome} em ${c.nome}`} checked={e === 'sim'} ref={(x) => { if (x) x.indeterminate = e === 'parte'; }} onChange={() => act.config((s) => porNaColuna(s, a.id, c, e !== 'sim'))} />
                        {e === 'parte' && <small className="muted">em alguns</small>}
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {grupos.length > 0 && <p className="muted small">Combos ainda não recebem adicional.</p>}
    </section>
  );
}

function ProdutoAceita({ p, ads }: { p: Product; ads: AdicionalRestaurante[] }) {
  const { state, act } = useApp();
  const { usa, ids } = aceitaAdicionais(state.config, p.id);
  const [escolher, setEscolher] = useState(false);
  const marcar = (id: string, on: boolean) => {
    const atual = ids ?? ads.map((a) => a.id);
    const novo = on ? [...new Set([...atual, id])] : atual.filter((x) => x !== id);
    act.config((s) => definirAdicionaisDoProduto(s, p.id, novo.length > 0, novo.length === ads.length ? undefined : novo));
  };
  return (
    <li>
      <label className="check">
        <input type="checkbox" checked={usa} onChange={(e) => act.config((s) => definirAdicionaisDoProduto(s, p.id, e.target.checked, ids))} /> {p.nome}
      </label>
      {usa && (
        <button type="button" className="link-btn small" aria-expanded={escolher} onClick={() => setEscolher(!escolher)}>
          {ids ? `${ids.length} de ${ads.length}` : 'todos'} · escolher <Icon name="chevron" size={14} />
        </button>
      )}
      {usa && escolher && (
        <div className="ad-escolha">
          {ads.map((a) => (
            <label key={a.id} className="check">
              <input type="checkbox" checked={!ids || ids.includes(a.id)} onChange={(e) => marcar(a.id, e.target.checked)} /> {a.nome}
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

/** "Monte o seu" (Monte sua fritas): uma base, os adicionais e as versões prontas, que saem da lista do catálogo. */
function MonteSeu({ ads }: { ads: AdicionalRestaurante[] }) {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const lista = state.config.restaurante?.monteSeu ?? [];
  const m = lista[0];
  const produtos = state.lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const salvar = (patch: Partial<NonNullable<typeof m>>) => m && act.config((s) => salvarMonte(s, 0, { ...m, ...patch }));
  if (!m)
    return (
      <section className="card">
        <h2>Monte o seu</h2>
        <p className="muted">Em vez de várias batatas prontas no cardápio, um cartão só: “Monte sua fritas”. O cliente escolhe os adicionais e o preço soma na hora. As batatas prontas viram “Mais pedidas” dentro dele.</p>
        <Button
          icon="plus"
          onClick={() => {
            const sug = sugerirMonteBatata(state.lista.produtos, ads);
            act.config((s) => salvarMonte(s, 0, sug ?? { nome: 'Monte sua fritas', ativo: true, baseId: null, adicionais: ads.map((a) => a.id), texto: 'Turbine do seu jeito', prontos: [] }));
            toast(sug ? 'Monte sua fritas criado com as batatas que você já tem. Confira abaixo.' : 'Escolha o produto base abaixo.');
          }}
        >
          Criar “Monte sua fritas”
        </Button>
      </section>
    );
  const base = produtos.find((p) => p.id === m.baseId);
  const prontos = m.prontos ?? [];
  return (
    <section className="card monte-cfg">
      <div className="card-head">
        <h2>Monte o seu</h2>
        <label className="check">
          <input type="checkbox" checked={m.ativo} onChange={(e) => salvar({ ativo: e.target.checked })} /> Mostrar no catálogo
        </label>
      </div>
      <p className="muted small">Aparece como um cartão largo no lugar das batatas e como um dos destaques do carrossel. A foto é a do produto base.</p>
      <div className="form-grid">
        <label className="monte-campo">
          Nome
          <input value={m.nome} maxLength={40} onChange={(e) => salvar({ nome: e.target.value })} />
        </label>
        <label className="monte-campo">
          Frase
          <input value={m.texto ?? ''} maxLength={80} placeholder="Turbine do seu jeito" onChange={(e) => salvar({ texto: e.target.value })} />
        </label>
        <label className="monte-campo">
          Produto base (preço de partida)
          <select value={m.baseId ?? ''} onChange={(e) => salvar({ baseId: e.target.value || null, prontos: prontos.filter((x) => x !== e.target.value) })}>
            <option value="">Escolha…</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} · {formatBRL(p.venda)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="monte-foto">
        {m.foto || base?.foto ? <img src={m.foto || base?.foto} alt="" /> : <span className="nc-sem" aria-hidden="true" />}
        <div>
          <strong>Foto do cartão</strong>
          <p className="muted small">{m.foto ? 'Foto própria do cartão.' : base?.foto ? `Usando a foto de ${base.nome}.` : 'Sem foto: o cartão fica vazio do lado.'} Use uma foto sua, ou uma que você tenha o direito de usar.</p>
          <label className="btn btn-secondary monte-up">
            <Icon name="upload" /> {m.foto ? 'Trocar foto' : 'Enviar foto'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const foto = await fotoProduto(f, 720, false, 'image/webp', 0.78);
                  if (foto.length > 160_000) return toast('A foto ficou grande demais. Tente outra, ou recorte antes.', 'erro');
                  salvar({ foto });
                  toast('Foto do cartão salva.');
                } catch {
                  toast('Não deu para abrir essa imagem. Tente outra.', 'erro');
                }
              }}
            />
          </label>
          {m.foto && (
            <button type="button" className="link-btn" onClick={() => { const { foto: _f, ...resto } = m; void _f; act.config((s) => salvarMonte(s, 0, resto)); }}>
              Tirar a foto própria
            </button>
          )}
        </div>
      </div>
      <h3>Adicionais que entram</h3>
      <div className="ad-escolha monte-ads">
        {ads.map((a) => (
          <label key={a.id} className="check">
            <input type="checkbox" checked={m.adicionais.includes(a.id)} onChange={(e) => salvar({ adicionais: e.target.checked ? [...m.adicionais, a.id] : m.adicionais.filter((x) => x !== a.id) })} /> {a.nome} · {formatBRL(a.preco)}
          </label>
        ))}
      </div>
      <h3>Versões prontas (saem da lista e viram “Mais pedidas” dentro do Monte)</h3>
      <div className="ad-escolha monte-ads">
        {produtos.filter((p) => p.id !== m.baseId && /batata|fritas|porç|porc/i.test(norm(`${p.nome} ${p.categoria}`)) && !/combo/i.test(norm(`${p.categoria} ${p.nome}`))).map((p) => (
          <label key={p.id} className="check">
            <input type="checkbox" checked={prontos.includes(p.id)} onChange={(e) => salvar({ prontos: e.target.checked ? [...prontos, p.id] : prontos.filter((x) => x !== p.id) })} /> {p.nome} · {formatBRL(p.venda)}
          </label>
        ))}
      </div>
      <p className="muted small">Nada é apagado: as versões prontas continuam em Produtos, nos combos e nos relatórios. O pedido chega como “{base?.nome ?? 'Batata'} + Bacon, Cheddar”.</p>
    </section>
  );
}
