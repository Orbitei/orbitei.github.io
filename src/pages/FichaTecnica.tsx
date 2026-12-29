import { plural } from '../core/plural';
import { PelaDescricao } from '../components/PelaDescricao';
import { ehComboNome, ignorarNaReceita, lerProduto, ligarCertinhos, pendentesDaDescricao } from '../core/descricaoFicha';
import { useMemo, useState } from 'react';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Chip, Empty, Field, Indicadores, MoneyInput, Notice, NumberInput, PageHeader, Tabs } from '../ui/ui';
import { Icon } from '../ui/icons';
import { formatBRL } from '../core/money';
import { norm } from '../core/normalize';
import {
  calcularFicha,
  FICHAS_VAZIAS,
  novoInsumo,
  precoPorUnidade,
  situacao,
  UNIDADES_FICHA,
  unidadesCompativeis,
  type Ficha,
  type FichasTecnicas,
  type Insumo,
  textoCompra,
  type ItemFicha,
  type ResultadoFicha,
  type UnidadeFicha,
} from '../core/ficha';
import type { Product } from '../types';
import './ficha.css';

type Aba = 'lanches' | 'ingredientes' | 'ajustes';
const pct = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const TOM = { bom: 'ok', atencao: 'warn', ruim: 'warn', prejuizo: 'bad', sem: 'neutral', falta: 'neutral' } as const;
const TEXTO = { bom: 'Dentro da meta', atencao: 'Custo um pouco alto', ruim: 'Custo alto', prejuizo: 'Prejuízo', sem: 'Sem ficha', falta: 'Falta custo' } as const;

/** Ficha técnica: ingredientes com o preço pago, a receita de cada produto e quanto sobra em cada venda. */
export default function FichaTecnica() {
  useDocumentTitle('Ficha técnica');
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const ft = state.config.fichas ?? FICHAS_VAZIAS;
  const meta = ft.meta ?? 35;
  const produtos = state.lista.produtos;
  const vendidos = useMemo(() => produtos.filter((p) => p.venda != null && p.venda > 0), [produtos]);
  const [aba, setAba] = useState<Aba>(ft.insumos.length ? 'lanches' : 'ingredientes');
  const [aberto, setAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  const salvar = (fn: (f: FichasTecnicas) => FichasTecnicas) => act.config((c) => ({ ...c, fichas: fn(c.fichas ?? FICHAS_VAZIAS) }));
  const resultados = useMemo(() => new Map(vendidos.map((p) => [p.id, calcularFicha(p.id, ft, produtos)])), [vendidos, ft, produtos]);
  const comFicha = vendidos.filter((p) => (resultados.get(p.id)?.linhas.length ?? 0) > 0);
  const lucros = comFicha.map((p) => resultados.get(p.id)!).filter((r) => r.lucro != null && !r.incompleta);
  const abaixo = comFicha.filter((p) => ['atencao', 'ruim', 'prejuizo'].includes(situacao(resultados.get(p.id)!, meta)));
  const certinhos = useMemo(() => ligarCertinhos(ft, vendidos), [ft, vendidos]);
  const lista = vendidos.filter((p) => !busca.trim() || norm(p.nome).includes(norm(busca)) || norm(p.categoria).includes(norm(busca)));

  // combos importados do JottaV: já sabemos o que vem em cada um
  const combos = (state.config.restaurante?.combos ?? []).filter((c) => !ft.fichas.some((f) => f.produtoId === c.produtoId && f.itens.length) && c.partes.some((x) => x.produtoId));
  function montarCombos() {
    salvar((f) => ({
      ...f,
      fichas: [
        ...f.fichas.filter((x) => !combos.some((c) => c.produtoId === x.produtoId)),
        ...combos.map((c) => ({ produtoId: c.produtoId, itens: c.partes.filter((x) => x.produtoId).map((x) => ({ tipo: 'produto' as const, id: x.produtoId!, qtd: x.qtd || 1, unidade: 'un' as const })) })),
      ],
    }));
    toast(`${combos.length} combo${combos.length === 1 ? '' : 's'} montado${combos.length === 1 ? '' : 's'} com o que vem em cada um.`);
  }

  return (
    <div className="page ficha">
      <PageHeader
        titulo="Ficha técnica"
        subtitulo="Cadastre os ingredientes com o preço que você paga, monte a receita de cada produto e veja quanto sobra de verdade em cada venda."
      />
      <Tabs<Aba>
        value={aba}
        onChange={setAba}
        itens={[
          { id: 'lanches', label: 'Produtos e lucro' },
          { id: 'ingredientes', label: `Ingredientes (${ft.insumos.length})` },
          { id: 'ajustes', label: 'Taxas e meta' },
        ]}
      />

      {aba === 'ingredientes' && <Ingredientes ft={ft} salvar={salvar} confirmar={confirm} produtos={produtos} />}

      {aba === 'ajustes' && (
        <section className="card ficha-ajustes">
          <Field label="Taxa que sai de cada venda" hint="Maquininha, app de entrega… Use a média. Ex.: 4%.">
            {(id) => <NumberInput id={id} value={ft.taxa ?? 0} suffix="%" min={0} max={50} onChange={(v) => salvar((f) => ({ ...f, taxa: v }))} />}
          </Field>
          <Field label="Meta de custo dos ingredientes (CMV)" hint="Quanto do preço pode ir em ingredientes. Lanchonetes costumam trabalhar entre 30% e 35%.">
            {(id) => <NumberInput id={id} value={meta} suffix="%" min={5} max={90} onChange={(v) => salvar((f) => ({ ...f, meta: v }))} />}
          </Field>
        </section>
      )}

      {aba === 'lanches' && (
        <>
          <Indicadores
            itens={[
              { rotulo: 'Com ficha', valor: `${comFicha.length} de ${vendidos.length}`, nota: 'produtos com receita montada' },
              { rotulo: 'Lucro médio por venda', valor: lucros.length ? formatBRL(Math.round(lucros.reduce((a, r) => a + (r.lucro ?? 0), 0) / lucros.length)) : '—', nota: 'preço − ingredientes − taxa', tom: 'ok' },
              { rotulo: 'Margem média', valor: lucros.length ? pct(lucros.reduce((a, r) => a + (r.margem ?? 0), 0) / lucros.length) : '—', nota: 'quanto do preço sobra' },
              { rotulo: 'Acima da meta', valor: String(abaixo.length), nota: `custo acima de ${pct(meta)} do preço`, tom: abaixo.length ? 'warn' : 'ok' },
            ]}
          />
          {!ft.insumos.length && (
            <Notice tone="info">
              Comece pelos <strong>ingredientes</strong>: o que você compra e quanto paga (ex.: pão, pacote com 12 por R$ 18,00). Depois volte aqui e monte a receita de cada lanche.{' '}
              <button type="button" className="link-btn" onClick={() => setAba('ingredientes')}>
                Cadastrar ingredientes
              </button>
            </Notice>
          )}
          {combos.length > 0 && (
            <Notice tone="info">
              {combos.length} combo{combos.length === 1 ? '' : 's'} já {combos.length === 1 ? 'tem' : 'têm'} a lista do que vem dentro (veio do cardápio antigo).{' '}
              <button type="button" className="link-btn" onClick={montarCombos}>
                Montar as fichas dos combos
              </button>
            </Notice>
          )}
          {certinhos.itens > 0 && (
            <Notice tone="info">
              A descrição de {certinhos.produtos} {plural(certinhos.produtos, 'produto tem ingredientes', 'produtos tem ingredientes')} que você já cadastrou ({certinhos.itens} no total).{' '}
              <button type="button" className="link-btn" onClick={() => { salvar((f) => ligarCertinhos(f, vendidos).ft); toast(`${certinhos.itens} ${plural(certinhos.itens, 'ingrediente ligado', 'ingredientes ligados')} em ${certinhos.produtos} ${plural(certinhos.produtos, 'produto', 'produtos')}. Confira as quantidades.`); }}>
                Ligar pela descrição
              </button>
            </Notice>
          )}
          <div className="ficha-busca">
            <Icon name="search" size={18} />
            <input aria-label="Buscar produto" placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          {vendidos.length === 0 ? (
            <Empty titulo="Nenhum produto com preço de venda">Cadastre os produtos com o preço de venda para montar as fichas.</Empty>
          ) : (
            <ul className="ficha-lista">
              {lista.map((p) => {
                const r = resultados.get(p.id)!;
                const pend = pendentesDaDescricao(p, ft, produtos);
                const s = pend > 0 && r.linhas.length ? 'falta' : situacao(r, meta);
                const on = aberto === p.id;
                return (
                  <li key={p.id} className={`ficha-item ${on ? 'on' : ''}`}>
                    <button type="button" className="ficha-linha" aria-expanded={on} onClick={() => setAberto(on ? null : p.id)}>
                      <span className="ficha-nome">
                        <strong>{p.nome}</strong>
                        <small>{p.categoria || 'Sem categoria'}</small>
                      </span>
                      <span className="ficha-num">
                        <small>Custo</small>
                        {r.linhas.length && !r.incompleta ? formatBRL(r.custo) : '—'}
                      </span>
                      <span className="ficha-num">
                        <small>Preço</small>
                        {formatBRL(p.venda)}
                      </span>
                      <span className={`ficha-num ficha-lucro ${r.lucro != null && r.lucro <= 0 && r.linhas.length ? 'neg' : ''}`}>
                        <small>Lucro</small>
                        {r.linhas.length && !r.incompleta && r.lucro != null ? formatBRL(r.lucro) : '—'}
                      </span>
                      <Chip tone={TOM[s]}>{s === 'sem' || s === 'falta' ? TEXTO[s] : `${TEXTO[s]} · sobra ${pct(r.margem)}`}</Chip>
                      <Icon name="chevron" size={18} />
                    </button>
                    {on && <Editor produto={p} ficha={ft.fichas.find((f) => f.produtoId === p.id)} r={r} ft={ft} produtos={produtos} salvar={salvar} meta={meta} />}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Ingredientes({ ft, salvar, confirmar, produtos }: { ft: FichasTecnicas; salvar: (fn: (f: FichasTecnicas) => FichasTecnicas) => void; confirmar: ReturnType<typeof useFeedback>['confirm']; produtos: Product[] }) {
  const mudar = (id: string, patch: Partial<Insumo>) => salvar((f) => ({ ...f, insumos: f.insumos.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const usadoEm = (id: string) => ft.fichas.filter((f) => f.itens.some((i) => i.tipo === 'insumo' && i.id === id)).map((f) => produtos.find((p) => p.id === f.produtoId)?.nome).filter(Boolean) as string[];
  async function apagar(x: Insumo) {
    const em = usadoEm(x.id);
    const ok = await confirmar({ titulo: `Apagar ${x.nome || 'este ingrediente'}?`, mensagem: em.length ? `Ele está na receita de: ${em.join(', ')}. Essas fichas ficam sem ele.` : 'Ele sai da lista de ingredientes.', confirmar: 'Apagar', perigo: true });
    if (!ok) return;
    salvar((f) => ({ ...f, insumos: f.insumos.filter((i) => i.id !== x.id), fichas: f.fichas.map((fc) => ({ ...fc, itens: fc.itens.filter((i) => !(i.tipo === 'insumo' && i.id === x.id)) })) }));
  }
  return (
    <section className="ficha-ingredientes">
      <p className="muted">Escreva como você compra: a quantidade que vem e quanto paga. O sistema faz a conta do custo por quilo, litro ou unidade. Use a perda para o que encolhe ou sobra no preparo (ex.: carne, batata).</p>
      {ft.insumos.length === 0 ? (
        <Empty titulo="Nenhum ingrediente ainda" acoes={<><Button icon="plus" onClick={() => salvar((f) => ({ ...f, insumos: [...f.insumos, novoInsumo()] }))}>Adicionar ingrediente</Button><Button icon="plus" variant="secondary" onClick={() => salvar((f) => ({ ...f, insumos: [...f.insumos, novoInsumo('', true)] }))}>Adicionar embalagem</Button></>}>
          Exemplos: pão (12 un por R$ 18,00), carne moída (1 kg por R$ 42,00), maionese (1 kg por R$ 22,00). Embalagens: caixa de hambúrguer (100 un por R$ 45,00), sacola (500 un por R$ 30,00).
        </Empty>
      ) : (
        <>
          {([false, true] as const).map((emb) => {
            const lista = ft.insumos.filter((x) => !!x.embalagem === emb);
            return (
              <div key={String(emb)} className="ficha-grupo">
                <h3>{emb ? 'Embalagens e descartáveis' : 'Ingredientes'}</h3>
                {lista.length === 0 ? (
                  <p className="muted small">{emb ? 'Caixa, sacola, sachê, guardanapo, pote… Cadastre como compra (ex.: 100 un por R$ 45,00) e ponha na receita.' : 'Nenhum ingrediente ainda.'}</p>
                ) : (
                  <div className="table-scroll">
                    <table className="table ficha-ing">
                      <thead>
                        <tr>
                          <th>{emb ? 'Embalagem' : 'Ingrediente'}</th>
                          <th>Compra</th>
                          <th className="num">Paguei</th>
                          <th className="num">{emb ? '' : 'Perda'}</th>
                          <th className="num">Custo</th>
                          <th aria-label="Apagar" />
                        </tr>
                      </thead>
                      <tbody>
                        {lista.map((x) => {
                          const pu = precoPorUnidade(x);
                          const em = usadoEm(x.id);
                          return (
                            <tr key={x.id}>
                              <td>
                                <input className="ficha-ing-nome" aria-label={emb ? 'Nome da embalagem' : 'Nome do ingrediente'} placeholder={emb ? 'Ex.: Caixa de hambúrguer' : 'Ex.: Pão de hambúrguer'} value={x.nome} onChange={(e) => mudar(x.id, { nome: e.target.value })} />
                                {em.length > 0 && <small className="muted">Em {em.length} produto{em.length === 1 ? '' : 's'}</small>}
                              </td>
                              <td>
                                <span className="ficha-qtd">
                                  <NumberInput ariaLabel={`Quantidade comprada de ${x.nome}`} value={x.qtd} min={0} onChange={(v) => mudar(x.id, { qtd: v })} />
                                  <select aria-label={`Unidade de ${x.nome}`} value={x.unidade} onChange={(e) => mudar(x.id, { unidade: e.target.value as UnidadeFicha })}>
                                    {UNIDADES_FICHA.map((u) => (
                                      <option key={u} value={u}>
                                        {u}
                                      </option>
                                    ))}
                                  </select>
                                </span>
                              </td>
                              <td className="num">
                                <MoneyInput ariaLabel={`Quanto pagou por ${x.nome}`} value={x.preco || null} onChange={(v) => mudar(x.id, { preco: v ?? 0 })} />
                              </td>
                              <td className="num">
                                {!emb && <NumberInput ariaLabel={`Perda de ${x.nome}`} value={x.perda ?? 0} suffix="%" min={0} max={95} onChange={(v) => mudar(x.id, { perda: v })} />}
                              </td>
                              <td className="num strong nowrap">{pu ? `${formatBRL(Math.round(pu.valor))}/${pu.unidade}` : '—'}</td>
                              <td>
                                <button type="button" className="icon-btn danger" aria-label={`Apagar ${x.nome || (emb ? 'embalagem' : 'ingrediente')}`} onClick={() => apagar(x)}>
                                  <Icon name="trash" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <Button icon="plus" variant="secondary" onClick={() => salvar((f) => ({ ...f, insumos: [...f.insumos, novoInsumo('', emb)] }))}>
                  {emb ? 'Adicionar embalagem' : 'Adicionar ingrediente'}
                </Button>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}

function Editor({ produto, ficha, r, ft, produtos, salvar, meta }: { produto: Product; ficha?: Ficha; r: ResultadoFicha; ft: FichasTecnicas; produtos: Product[]; salvar: (fn: (f: FichasTecnicas) => FichasTecnicas) => void; meta: number }) {
  const { act } = useApp();
  const { toast } = useFeedback();
  const itens = ficha?.itens ?? [];
  const mudarFicha = (fn: (f: Ficha) => Ficha) =>
    salvar((f) => {
      const atual = f.fichas.find((x) => x.produtoId === produto.id) ?? { produtoId: produto.id, itens: [] };
      return { ...f, fichas: [...f.fichas.filter((x) => x.produtoId !== produto.id), fn(atual)] };
    });
  // sem chaves undefined (a nuvem não aceita): tirar o "rende" apaga a chave
  const mudarItem = (i: number, patch: Partial<ItemFicha>) =>
    mudarFicha((f) => ({ ...f, itens: f.itens.map((x, k) => (k === i ? (Object.fromEntries(Object.entries({ ...x, ...patch }).filter(([, v]) => v !== undefined)) as unknown as ItemFicha) : x)) }));
  // no combo, o que a pessoa tira fica marcado como "não entra": senão a receita montada pela descrição o traria de volta
  const tirar = (i: number) =>
    salvar((f) => {
      const atual = f.fichas.find((x) => x.produtoId === produto.id);
      if (!atual) return f;
      const depois = { ...f, fichas: f.fichas.map((x) => (x === atual ? { ...atual, itens: atual.itens.filter((_, k) => k !== i) } : x)) };
      if (!ehComboNome(produto)) return depois;
      const antes = lerProduto(produto, f, produtos);
      const sairam = lerProduto(produto, depois, produtos).filter((l, k) => antes[k]?.naReceita && !l.naReceita);
      return ignorarNaReceita(depois, produto.id, sairam.map((l) => l.parte.nome));
    });
  const adicionar = (valor: string) => {
    if (!valor) return;
    const [tipo, id] = valor.split(':') as ['insumo' | 'produto', string];
    const ins = ft.insumos.find((x) => x.id === id);
    const unidade: UnidadeFicha = tipo === 'produto' ? 'un' : ins?.unidade === 'kg' ? 'g' : ins?.unidade === 'L' ? 'ml' : (ins?.unidade ?? 'un');
    // molho, maionese, óleo…: comprado em kg/L, o mais fácil é dizer quantos lanches a compra rende
    const rende = tipo === 'insumo' && !ins?.embalagem && unidade !== 'un' ? 40 : undefined;
    mudarFicha((f) => ({ ...f, itens: [...f.itens, { tipo, id, qtd: unidade === 'un' ? 1 : 100, unidade, ...(rende ? { rende } : {}) }] }));
  };
  const outrosProdutos = produtos.filter((x) => x.id !== produto.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return (
    <div className="ficha-editor">
      <div className="ficha-receita">
        <h3>Receita de 1 {produto.nome}</h3>
        <PelaDescricao produto={produto} ft={ft} salvar={salvar} produtos={produtos} />
        {itens.length === 0 && <p className="muted">Escolha abaixo o que vai neste produto e a quantidade de cada coisa.</p>}
        {itens.length > 0 && (
          <table className="table ficha-tabela">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Quantidade</th>
                <th className="num">Custo</th>
                <th aria-label="Tirar" />
              </tr>
            </thead>
            <tbody>
              {itens.map((it, i) => {
                const l = r.linhas[i];
                const ins = it.tipo === 'insumo' ? ft.insumos.find((x) => x.id === it.id) : null;
                const unidades = it.tipo === 'produto' ? (['un'] as UnidadeFicha[]) : ins ? unidadesCompativeis(ins.unidade) : UNIDADES_FICHA;
                return (
                  <tr key={i}>
                    <td>
                      {l?.nome}
                      {it.tipo === 'produto' && <small className="muted"> · produto</small>}
                      {l?.problema && <small className="ficha-problema">{l.problema}</small>}
                    </td>
                    <td className="num">
                      {it.rende ? (
                        <span className="ficha-qtd ficha-rende">
                          <span className="muted small">{ins ? textoCompra(ins) : 'A compra'} dá para</span>
                          <NumberInput ariaLabel={`Quantos ${produto.nome} a compra de ${l?.nome} rende`} value={it.rende} min={1} onChange={(v) => mudarItem(i, { rende: v && v > 0 ? v : 1 })} />
                          <select aria-label={`Como medir ${l?.nome}`} value="rende" onChange={(e) => mudarItem(i, { rende: undefined, unidade: e.target.value as UnidadeFicha })}>
                            <option value="rende">lanches</option>
                            {unidades.map((u) => (
                              <option key={u} value={u}>
                                medir em {u}
                              </option>
                            ))}
                          </select>
                        </span>
                      ) : (
                        <span className="ficha-qtd">
                          <NumberInput ariaLabel={`Quantidade de ${l?.nome}`} value={it.qtd} min={0} onChange={(v) => mudarItem(i, { qtd: v })} />
                          <select aria-label={`Unidade de ${l?.nome}`} value={it.unidade} onChange={(e) => (e.target.value === 'rende' ? mudarItem(i, { rende: 40 }) : mudarItem(i, { unidade: e.target.value as UnidadeFicha }))}>
                            {unidades.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                            {it.tipo === 'insumo' && <option value="rende">a compra rende…</option>}
                          </select>
                        </span>
                      )}
                    </td>
                    <td className="num strong">{l?.custo != null ? formatBRL(Math.round(l.custo)) : '—'}</td>
                    <td>
                      <button type="button" className="icon-btn danger" aria-label={`Tirar ${l?.nome} da receita`} onClick={() => tirar(i)}>
                        <Icon name="x" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="ficha-add">
          <select aria-label="Adicionar à receita" value="" onChange={(e) => adicionar(e.target.value)}>
            <option value="">+ Adicionar ingrediente ou produto…</option>
            {([false, true] as const).map((emb) => {
              const l = ft.insumos.filter((x) => !!x.embalagem === emb).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
              return l.length ? (
                <optgroup key={String(emb)} label={emb ? 'Embalagens' : 'Ingredientes'}>
                  {l.map((x) => (
                    <option key={x.id} value={`insumo:${x.id}`}>
                      {x.nome || (emb ? 'Embalagem sem nome' : 'Ingrediente sem nome')}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
            <optgroup label="Produtos da loja (para combos)">
              {outrosProdutos.map((x) => (
                <option key={x.id} value={`produto:${x.id}`}>
                  {x.nome}
                </option>
              ))}
            </optgroup>
          </select>
          <Field label="Outros custos por unidade" hint="O que não está nas listas (ex.: gás, sachês avulsos). Embalagens: cadastre acima e ponha na receita.">
            {(id) => <MoneyInput id={id} value={ficha?.outros ?? null} onChange={(v) => mudarFicha((f) => ({ ...f, outros: v ?? 0 }))} />}
          </Field>
        </div>
      </div>
      <aside className="ficha-conta" aria-label={`Conta de ${produto.nome}`}>
        <dl>
          <div>
            <dt>Preço de venda</dt>
            <dd>{formatBRL(produto.venda)}</dd>
          </div>
          <div>
            <dt>Ingredientes e embalagem</dt>
            <dd>− {formatBRL(r.custo)}</dd>
          </div>
          {r.taxa > 0 && (
            <div>
              <dt>Taxas ({pct(ft.taxa ?? 0)})</dt>
              <dd>− {formatBRL(r.taxa)}</dd>
            </div>
          )}
          <div className={`ficha-total ${r.lucro != null && r.lucro <= 0 ? 'neg' : ''}`}>
            <dt>Sobra em cada venda</dt>
            <dd>{r.lucro != null ? formatBRL(r.lucro) : '—'}</dd>
          </div>
        </dl>
        <p className="ficha-cmv">
          Ingredientes = <strong>{pct(r.cmv)}</strong> do preço <span className="muted">(meta {pct(meta)})</span>
        </p>
        {r.incompleta && <p className="ficha-problema">Falta o custo de <strong>{r.linhas.filter((l) => l.custo == null).map((l) => l.nome).join(', ')}</strong>: monte a ficha dele ou cadastre o custo no produto para fechar a conta.</p>}
        {r.sugerido != null && !r.incompleta && r.cmv != null && r.cmv > meta && (
          <div className="ficha-sugestao">
            <span>
              Para os ingredientes ficarem em {pct(meta)} do preço, ele seria <strong>{formatBRL(r.sugerido)}</strong>.
            </span>
            <Button variant="secondary" onClick={() => { act.campo(produto.id, 'venda', r.sugerido); toast(`Preço de ${produto.nome}: ${formatBRL(r.sugerido)}.`); }}>
              Usar este preço
            </Button>
          </div>
        )}
        {r.linhas.length > 0 && !r.incompleta && produto.custo !== r.custo && (
          <Button variant="ghost" icon="check" onClick={() => { act.campo(produto.id, 'custo', r.custo); toast(`Custo de ${produto.nome} atualizado: ${formatBRL(r.custo)}. Relatórios e precificação passam a usar este valor.`); }}>
            Gravar {formatBRL(r.custo)} como custo do produto
          </Button>
        )}
      </aside>
    </div>
  );
}
