import { temaDe } from '../core/temas';
import { juntarProduto } from '../core/juntarProduto';
import { sugerirChamada } from '../core/combosCardapio';
import { useMemo, useRef, useState } from 'react';
import { fotoGrande, fotoProduto } from '../ui/foto';
import { FotoDestaque } from '../components/FotoDestaque';
import { useNuvem, usePode } from '../nuvem/NuvemProvider';
import { vitrineDe } from '../core/vitrine';
import { diaLocal } from '../core/vendas';
import { dividirTitulo, novoDestaque, type DestaqueCasa } from '../core/destaquesCasa';
import { ModelarArte } from '../components/ModelarArte';
import type { Product } from '../types';
import { useApp } from '../state/store';
import { exemploDeProduto } from '../core/segmentos';
import { Button, Field, MoneyInput, Modal, NumberInput, Notice } from '../ui/ui';
import { BASE_UNITS, compatibleUnits, rotuloUnidade, contentOf, defaultProportional, defaultProportionalForContent, familyOf, proportionalPrice, formatQtyUnit } from '../core/units';
import { norm } from '../core/normalize';
import { formatBRL, parseNumberBR } from '../core/money';
import { calcPrice, paymentById, purchaseCost, weightedAverageCost } from '../core/pricing';

/** Campo numérico opcional (vazio = sem valor). */
function OptionalNumber({ value, onChange, ariaLabel, id, placeholder }: { value: number | null | undefined; onChange: (v: number | null) => void; ariaLabel?: string; id?: string; placeholder?: string }) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','));
  return (
    <input
      id={id}
      aria-label={ariaLabel}
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNumberBR(e.target.value);
        onChange(e.target.value.trim() === '' || n == null || n < 0 ? null : n);
      }}
    />
  );
}

const NOVA = '__nova__';
const OUTRA = '__outra__';
const NOME_UN: Record<string, string> = { un: 'unidade' };

type ComoVende = 'unidade' | 'peso' | 'frasco' | 'litro' | 'pacote' | 'caixa' | 'outros';
const COMO_VENDE: { id: ComoVende; nome: string; dica: string; un: string }[] = [
  { id: 'unidade', nome: 'Unidade', dica: 'lanche, bebida, peça', un: 'un' },
  { id: 'peso', nome: 'Peso', dica: 'kg / g', un: 'kg' },
  { id: 'frasco', nome: 'Frasco', dica: 'pote, garrafa', un: 'frasco' },
  { id: 'litro', nome: 'Litro', dica: 'L / ml', un: 'L' },
  { id: 'pacote', nome: 'Pacote', dica: 'fechado', un: 'pacote' },
  { id: 'caixa', nome: 'Caixa', dica: 'fechada', un: 'caixa' },
  { id: 'outros', nome: 'Outros', dica: 'dúzia, saco…', un: OUTRA },
];
function comoVendeDe(u: string): ComoVende {
  if (u === 'un') return 'unidade';
  if (u === 'kg' || u === 'g') return 'peso';
  if (u === 'L' || u === 'ml') return 'litro';
  if (u === 'frasco' || u === 'pacote' || u === 'caixa') return u;
  return 'outros';
}

export function ProductForm({ inicial, novo, onClose }: { inicial: Product; novo: boolean; onClose: () => void }) {
  const { state, act } = useApp();
  const [d, setD] = useState<Product>(inicial);
  // sem foto própria, vale a do "Monte o seu" em que ele é a base
  const doMonte = state.config.restaurante?.monteSeu.find((m) => m.baseId === d.id)?.foto;
  const [erroFoto, setErroFoto] = useState('');
  const [catSel, setCatSel] = useState<string>(inicial.categoria);
  const [novaCat, setNovaCat] = useState('');
  const [unSel, setUnSel] = useState<string>(BASE_UNITS.includes(inicial.unidade) ? inicial.unidade : OUTRA);
  const [unOutra, setUnOutra] = useState(BASE_UNITS.includes(inicial.unidade) ? '' : inicial.unidade);
  const [tentou, setTentou] = useState(false);
  const [sugestao, setSugestao] = useState<{ ok: boolean; texto: string } | null>(null);
  const [compraAberta, setCompraAberta] = useState(false);
  const [compra, setCompra] = useState<{ qtd: number | null; un: string; valor: number | null; frete: number | null; impV: number | null; impP: number | null; jurV: number | null; jurP: number | null; outras: number | null; desc: number | null; somar: boolean }>({
    qtd: null, un: '', valor: null, frete: null, impV: null, impP: null, jurV: null, jurP: null, outras: null, desc: null, somar: true,
  });

  // "é novidade": cria (ou tira) o cartão deste produto nos Destaques da casa
  const casa = vitrineDe(state.loja).casa ?? [];
  const novAtual = casa.find((x) => x.tipo === 'novidade' && x.produto === inicial.id && x.ativo);
  const [novOn, setNovOn] = useState(!!novAtual);
  const [nov, setNov] = useState<DestaqueCasa>(() => novAtual ?? { ...novoDestaque('novidade'), produto: inicial.id, ate: diaLocal(new Date(Date.now() + 14 * 864e5)) });
  // título vazio = o nome do produto, dividido em duas linhas
  const [t1, t2] = dividirTitulo(d.nome);
  const novVer: DestaqueCasa = nov.linha1.trim() || nov.linha2.trim() ? nov : { ...nov, linha1: t1, linha2: t2 };
  function salvarNovidade(id: string) {
    if (!novOn && !novAtual) return;
    const outros = casa.filter((x) => x.id !== novVer.id && !(x.tipo === 'novidade' && x.produto === id));
    const k = casa.findIndex((x) => x.id === novVer.id);
    const este = { ...novVer, produto: id, ativo: true };
    act.loja({ vitrine: { ...vitrineDe(state.loja), casa: !novOn ? outros : k >= 0 ? casa.map((x) => (x.id === este.id ? este : x)) : [este, ...outros] } });
  }

  const set = (patch: Partial<Product>) => setD((prev) => ({ ...prev, ...patch }));
  const nuvem = useNuvem();
  const podeLoja = usePode('loja');
  const variarChamada = useRef(0);
  /** o estoque subiu por uma compra lançada aqui: soma no estoque de agora, em vez de trocar o número */
  const somouCompra = useRef(false);

  const unidade = unSel === OUTRA ? unOutra.trim() : unSel;
  const categoria = catSel === NOVA ? novaCat.trim() : catSel;
  const compat = compatibleUnits(unidade);
  const contagem = !!unidade && familyOf(unidade) === 'contagem';
  const conteudo = contentOf({ unidade, conteudoQtd: d.conteudoQtd, conteudoUnidade: d.conteudoUnidade });
  // unidades possíveis para o preço proporcional: as da própria unidade (kg, L) ou as do conteúdo da embalagem (pacote de 250 g)
  const propUnits = compat.length > 0 ? compat : conteudo ? compatibleUnits(conteudo.unidade) : [];
  const temProp = d.propQtd != null && d.propUnidade != null;

  function trocarUnidade(u: string) {
    const dp = defaultProportional(u);
    const keep = familyOf(u) === 'contagem';
    set({ unidade: u, propQtd: dp?.qtd ?? null, propUnidade: dp?.unidade ?? null, ...(keep ? {} : { conteudoQtd: null, conteudoUnidade: null }) });
  }

  const comoVende = comoVendeDe(unSel === OUTRA ? '' : unSel);
  function escolherComo(c: ComoVende) {
    if (c === comoVende) return;
    const u = COMO_VENDE.find((k) => k.id === c)!.un;
    setUnSel(u);
    trocarUnidade(u === OUTRA ? unOutra.trim() : u);
  }
  const embalagem = comoVende === 'frasco' || comoVende === 'pacote' || comoVende === 'caixa';
  const precoDe = familyOf(unidade) === 'contagem' ? `cada ${NOME_UN[unidade] ?? unidade}` : `o ${unidade === 'L' ? 'litro' : unidade}`;
  const noCatalogo = unidade && familyOf(unidade) !== 'massa' && d.venda ? `${formatBRL(d.venda)} / ${rotuloUnidade({ unidade, conteudoQtd: d.conteudoQtd, conteudoUnidade: d.conteudoUnidade })}` : '';

  function mudarConteudo(qtd: number | null, un: string) {
    const c = qtd && qtd > 0 ? { qtd, unidade: un } : null;
    const dp = !temProp ? defaultProportionalForContent(c) : null;
    set({ conteudoQtd: qtd, conteudoUnidade: un, ...(dp ? { propQtd: dp.qtd, propUnidade: dp.unidade } : {}) });
  }

  const nome = d.nome.trim();
  const erroNome = !nome ? 'Informe o nome do produto.' : null;
  const erroUnidade = !unidade ? 'Informe a unidade de medida.' : null;
  const duplicado = useMemo(
    () => state.lista.produtos.find((p) => p.id !== d.id && norm(p.nome) === norm(nome) && norm(p.categoria) === norm(categoria) && p.unidade === unidade),
    [state.lista.produtos, d.id, nome, categoria, unidade],
  );
  const erroDup = duplicado ? 'Já existe um produto com este nome, categoria e unidade. Altere um deles ou edite o que já existe.' : null;
  const erroCat = catSel === NOVA && !novaCat.trim() ? 'Digite o nome da nova categoria.' : null;

  const prop = proportionalPrice(d.venda, unidade, d.propQtd, d.propUnidade, conteudo);

  // ---- Lançar compra: custo efetivo da compra (com frete e impostos) e custo médio ----
  const compraUn = compat.length > 0 && compat.includes(compra.un) ? compra.un : unidade;
  const calc = compraAberta && compra.qtd && compra.valor != null
    ? purchaseCost({ qtd: compra.qtd, unidadeCompra: compraUn, unidadeProduto: unidade, valorTotal: compra.valor, frete: compra.frete ?? 0, impostosValor: compra.impV ?? 0, impostosPct: compra.impP ?? 0, jurosValor: compra.jurV ?? 0, jurosPct: compra.jurP ?? 0, outras: compra.outras ?? 0, desconto: compra.desc ?? 0 })
    : null;
  const custoMedio = calc?.ok ? weightedAverageCost(d.estoque, d.custo, calc.qtdNaUnidade, calc.totalCents) : null;

  function usarCusto(novoCusto: number) {
    if (!calc?.ok) return;
    const novoEstoque = compra.somar ? Math.round(((d.estoque ?? 0) + calc.qtdNaUnidade) * 1000) / 1000 : d.estoque ?? null;
    if (compra.somar) somouCompra.current = true;
    set({ custo: novoCusto, estoque: novoEstoque });
    setSugestao(null);
    setCompra({ qtd: null, un: '', valor: null, frete: null, impV: null, impP: null, jurV: null, jurP: null, outras: null, desc: null, somar: true });
    setCompraAberta(false);
  }

  function sugerir() {
    const pay = paymentById(state.config, state.config.pagamentoBase);
    const r = calcPrice({ custo: d.custo, custosAdicionais: d.custosAdicionais }, state.config, pay.taxa);
    if (!r.ok) {
      setSugestao({ ok: false, texto: r.motivo });
      return;
    }
    set({ venda: r.precoCents });
    setSugestao({ ok: true, texto: `Preço sugerido ${formatBRL(r.precoCents)} (${pay.label.toLowerCase()}, margem ${String(state.config.margem.valor).replace('.', ',')}%${state.config.margem.modo === 'markup' ? ' de markup' : ''}). Você pode ajustar.${state.config.custosFixos.some((c) => c.valor > 0) ? '' : ' Atenção: faltam as despesas da loja em Precificação, então este preço está saindo baixo.'}` });
  }

  function salvar() {
    setTentou(true);
    if (erroNome || erroUnidade || erroDup || erroCat) return;
    const known = state.lista.categorias.find((c) => norm(c) === norm(categoria));
    const pronto: Product = {
      ...d,
      nome,
      unidade,
      categoria: known ?? categoria,
      observacoes: d.observacoes.trim(),
      propQtd: temProp && propUnits.includes(d.propUnidade!) ? d.propQtd : null,
      propUnidade: temProp && propUnits.includes(d.propUnidade!) ? d.propUnidade : null,
      estoque: d.estoque ?? null,
      estoqueMinimo: d.estoqueMinimo != null && d.estoqueMinimo > 0 ? d.estoqueMinimo : null,
      ean: d.ean?.replace(/\D/g, '') || undefined,
      conteudoQtd: conteudo ? conteudo.qtd : null,
      conteudoUnidade: conteudo ? conteudo.unidade : null,
    };
    // só vai o que a pessoa mudou: venda feita enquanto a janela estava aberta não é desfeita
    const agora = state.lista.produtos.find((p) => p.id === d.id);
    act.salvarProduto(agora && !novo ? juntarProduto(inicial, pronto, agora, somouCompra.current) : pronto);
    salvarNovidade(d.id);
    onClose();
  }

  return (
    <Modal
      open
      wide
      title={novo ? 'Novo produto' : 'Editar produto'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={salvar} icon="check">
            {novo ? 'Adicionar produto' : 'Salvar alterações'}
          </Button>
        </>
      }
    >
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
      >
        <Field label="Nome do produto" erro={tentou ? erroNome ?? erroDup : null} className="span-2">
          {(id) => <input id={id} value={d.nome} onChange={(e) => set({ nome: e.target.value })} autoFocus placeholder={`Ex.: ${exemploDeProduto(state.config.segmento)}`} />}
        </Field>

        <Field label="Categoria" erro={tentou ? erroCat : null}>
          {(id) => (
            <>
              <select id={id} value={catSel} onChange={(e) => setCatSel(e.target.value)}>
                <option value="">Sem categoria</option>
                {state.lista.categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value={NOVA}>+ Nova categoria…</option>
              </select>
              {catSel === NOVA && <input className="mt" aria-label="Nome da nova categoria" value={novaCat} onChange={(e) => setNovaCat(e.target.value)} placeholder="Nome da nova categoria" />}
            </>
          )}
        </Field>

        <fieldset className="span-2 como-vende">
          <legend>Como este produto é vendido?</legend>
          <div className="como-opcoes">
            {COMO_VENDE.map((k) => (
              <button key={k.id} type="button" className="como-op" aria-pressed={comoVende === k.id} onClick={() => escolherComo(k.id)}>
                <strong>{k.nome}</strong>
                <small>{k.dica}</small>
              </button>
            ))}
          </div>
          {(comoVende === 'peso' || comoVende === 'litro') && (
            <div className="seg como-sub" role="group" aria-label="Preço informado por">
              {(comoVende === 'peso' ? ['kg', 'g'] : ['L', 'ml']).map((u) => (
                <button key={u} type="button" aria-pressed={unSel === u} onClick={() => { setUnSel(u); trocarUnidade(u); }}>
                  Preço por {u}
                </button>
              ))}
            </div>
          )}
          {comoVende === 'outros' && (
            <div className="row-gap como-sub">
              {unSel === OUTRA && (
                <input
                  aria-label="Nome da unidade"
                  value={unOutra}
                  onChange={(e) => {
                    setUnOutra(e.target.value);
                    trocarUnidade(e.target.value.trim());
                  }}
                  placeholder="Ex.: dúzia, saco, maço"
                />
              )}
            </div>
          )}
          {tentou && erroUnidade && <span className="field-error">{erroUnidade}</span>}
        </fieldset>

        <Field label="Quanto você paga" hint="O custo do produto, na unidade acima. Só você e o gerente veem.">
          {(id) => <MoneyInput id={id} value={d.custo} onChange={(v) => set({ custo: v })} />}
        </Field>

        <Field label="Custos adicionais do produto" hint="Frete, embalagem ou outro custo só deste item (por unidade).">
          {(id) => <MoneyInput id={id} value={d.custosAdicionais || null} onChange={(v) => set({ custosAdicionais: v ?? 0 })} />}
        </Field>

        {contagem && (
          <Field label={embalagem ? `Quanto vem em cada ${unidade}?` : `Conteúdo de cada ${unidade} (opcional)`} className="span-2" hint={`Ex.: 500 ml, 250 g. O catálogo mostra "${unidade} 500 ml" e o preço por 100 g / 100 ml.`}>
            {(id) => (
              <div className="row-gap">
                <OptionalNumber id={id} ariaLabel="Quantidade de conteúdo da embalagem" placeholder="Ex.: 250" value={d.conteudoQtd} onChange={(v) => mudarConteudo(v, d.conteudoUnidade ?? 'g')} />
                <select aria-label="Unidade do conteúdo" value={d.conteudoUnidade ?? 'g'} onChange={(e) => mudarConteudo(d.conteudoQtd ?? null, e.target.value)}>
                  {['g', 'kg', 'ml', 'L'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Field>
        )}

        <Field label="Estoque atual (opcional)" hint={`Quantidade em estoque, em ${unidade || 'unidades'}. Usada no custo médio e na ficha de inventário.`}>
          {(id) => <OptionalNumber id={id} placeholder="Ex.: 12" value={d.estoque} onChange={(v) => set({ estoque: v })} />}
        </Field>
        <Field label="Código de barras (opcional)" hint="Da embalagem, para ler no PDV com o leitor ou a câmera.">
          {(id) => <input id={id} inputMode="numeric" placeholder="Ex.: 7891234567890" value={d.ean ?? ''} onChange={(e) => set({ ean: e.target.value.replace(/\D/g, '').slice(0, 14) })} />}
        </Field>
        <Field label="Estoque mínimo (opcional)" hint={`Quando o estoque chegar a isto (em ${unidade || 'unidades'}), o PDV avisa e oferece pôr na lista de compras.`}>
          {(id) => <OptionalNumber id={id} placeholder="Ex.: 0,5" value={d.estoqueMinimo ?? null} onChange={(v) => set({ estoqueMinimo: v })} />}
        </Field>

        <div className="span-2">
          <Button variant="secondary" icon="plus" onClick={() => setCompraAberta((v) => !v)} aria-expanded={compraAberta}>
            Lançar compra (frete e impostos)
          </Button>
        </div>
        {compraAberta && (
          <fieldset className="span-2 prop-box">
            <legend>Compra de mercadoria</legend>
            <div className="form-grid">
              <Field label="Quantidade comprada">
                {(id) => (
                  <div className="row-gap">
                    <OptionalNumber id={id} placeholder="Ex.: 10" value={compra.qtd} onChange={(v) => setCompra((c) => ({ ...c, qtd: v }))} />
                    {compat.length > 0 ? (
                      <select aria-label="Unidade da compra" value={compraUn} onChange={(e) => setCompra((c) => ({ ...c, un: e.target.value }))}>
                        {compat.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="muted">{unidade}</span>
                    )}
                  </div>
                )}
              </Field>
              <Field label="Valor da mercadoria" hint="Total pago, sem frete e impostos.">
                {(id) => <MoneyInput id={id} value={compra.valor} onChange={(v) => setCompra((c) => ({ ...c, valor: v }))} />}
              </Field>
              <Field label="Frete">{(id) => <MoneyInput id={id} value={compra.frete} onChange={(v) => setCompra((c) => ({ ...c, frete: v }))} />}</Field>
              <Field label="Impostos de entrada (R$)">{(id) => <MoneyInput id={id} value={compra.impV} onChange={(v) => setCompra((c) => ({ ...c, impV: v }))} />}</Field>
              <Field label="Impostos de entrada (% da mercadoria)">
                {(id) => <OptionalNumber id={id} placeholder="Ex.: 4,5" value={compra.impP} onChange={(v) => setCompra((c) => ({ ...c, impP: v }))} />}
              </Field>
              <Field label="Juros (R$)" hint="Valor dos juros que veio na nota. Deixe vazio se comprou à vista.">{(id) => <MoneyInput id={id} value={compra.jurV} onChange={(v) => setCompra((c) => ({ ...c, jurV: v }))} />}</Field>
              <Field label="Juros (% da mercadoria)" hint="Use este campo ou o de R$, conforme a nota.">
                {(id) => <OptionalNumber id={id} placeholder="Ex.: 2,5" value={compra.jurP} onChange={(v) => setCompra((c) => ({ ...c, jurP: v }))} />}
              </Field>
              <Field label="Outras despesas">{(id) => <MoneyInput id={id} value={compra.outras} onChange={(v) => setCompra((c) => ({ ...c, outras: v }))} />}</Field>
              <Field label="Desconto">{(id) => <MoneyInput id={id} value={compra.desc} onChange={(v) => setCompra((c) => ({ ...c, desc: v }))} />}</Field>
            </div>
            {calc && !calc.ok && <Notice tone="warn">{calc.motivo}</Notice>}
            {calc?.ok && (
              <div className="compra-res" aria-live="polite">
                <ul className="plain">
                  {calc.linhas.map((l) => (
                    <li key={l.label}>
                      {l.label}: {formatBRL(l.cents)}
                    </li>
                  ))}
                  <li>
                    <strong>Total da compra: {formatBRL(calc.totalCents)}</strong>
                  </li>
                </ul>
                <p>
                  Custo efetivo desta compra: <strong>{formatBRL(calc.custoUnitCents)}</strong> por {unidade}
                  {d.custo != null && <span className="muted"> · custo atual {formatBRL(d.custo)}</span>}
                </p>
                {custoMedio != null && d.estoque && d.estoque > 0 && d.custo != null && (
                  <p>
                    Custo médio com o estoque atual ({String(d.estoque).replace('.', ',')} {unidade}): <strong>{formatBRL(custoMedio)}</strong> por {unidade}
                  </p>
                )}
                <label className="check">
                  <input type="checkbox" checked={compra.somar} onChange={(e) => setCompra((c) => ({ ...c, somar: e.target.checked }))} />
                  Somar esta compra ao estoque
                </label>
                <div className="row-gap">
                  <Button onClick={() => usarCusto(calc.custoUnitCents)} icon="check">
                    Usar custo da compra
                  </Button>
                  {custoMedio != null && d.estoque && d.estoque > 0 && d.custo != null && (
                    <Button variant="secondary" onClick={() => usarCusto(custoMedio)}>
                      Usar custo médio
                    </Button>
                  )}
                </div>
                <small className="muted">O custo só muda no produto depois de “Salvar alterações”. A margem e o preço sugerido passam a usar o novo custo.</small>
              </div>
            )}
          </fieldset>
        )}

        <Field label={`Preço de venda (${precoDe})`} className="span-2" hint={noCatalogo ? `No catálogo: ${noCatalogo}.` : 'Preço que o cliente paga, na unidade acima.'}>
          {(id) => (
            <div className="row-gap">
              <MoneyInput id={id} value={d.venda} onChange={(v) => { set({ venda: v }); setSugestao(null); }} />
              <Button variant="secondary" icon="sparkle" onClick={sugerir} disabled={d.custo == null}>
                Calcular preço sugerido
              </Button>
            </div>
          )}
        </Field>
        {sugestao && (
          <div className="span-2">
            <Notice tone={sugestao.ok ? 'ok' : 'warn'}>{sugestao.texto}</Notice>
          </div>
        )}

        {propUnits.length > 0 && (
          <fieldset className="span-2 prop-box">
            <legend>Preço proporcional</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={temProp}
                onChange={(e) => {
                  if (e.target.checked) {
                    const dp = defaultProportional(unidade) ?? defaultProportionalForContent(conteudo) ?? { qtd: 100, unidade: propUnits.find((u) => u !== unidade) ?? propUnits[0] };
                    set({ propQtd: dp.qtd, propUnidade: dp.unidade });
                  } else set({ propQtd: null, propUnidade: null });
                }}
              />
              Mostrar também o preço por uma quantidade menor
            </label>
            {temProp && (
              <div className="row-gap">
                <span className="muted">Preço por</span>
                <NumberInput ariaLabel="Quantidade da base proporcional" value={d.propQtd ?? 100} min={0.001} onChange={(v) => set({ propQtd: v })} className="w-sm" />
                <select aria-label="Unidade da base proporcional" value={d.propUnidade ?? ''} onChange={(e) => set({ propUnidade: e.target.value })}>
                  {propUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <strong className="prop-result">
                  {prop == null ? '—' : `${formatBRL(prop)} por ${formatQtyUnit(d.propQtd ?? 0, d.propUnidade ?? '')}`}
                </strong>
              </div>
            )}
            <small className="muted">Calculado sobre o preço de venda já arredondado. Só converte unidades compatíveis (kg↔g, L↔ml).</small>
          </fieldset>
        )}

        <fieldset className="span-2 pf-extra">
          <legend>Catálogo e promoção</legend>
          <div className="pf-foto">
            {d.foto || doMonte ? <img src={d.foto || doMonte} alt={`Foto de ${d.nome || 'produto'}`} /> : <span className="pf-foto-vazia" aria-hidden="true">sem foto</span>}
            {!d.foto && doMonte && <small className="muted">Usando a foto do “Monte o seu”.</small>}
            <div className="row-gap wrap">
              <label className="btn btn-secondary">
                {d.foto ? 'Trocar foto' : 'Pôr foto'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      set({ foto: await fotoProduto(f), fotoG: undefined });
                    } catch {
                      setErroFoto('Não consegui ler esta imagem. Tente outra (JPG ou PNG).');
                      return;
                    }
                    // a grande sobe à parte; sem internet (ou sem permissão), fica só a pequena
                    if (nuvem.fase === 'conectado' && nuvem.servico) {
                      try {
                        const nome = await nuvem.servico.salvarFotoGrande(await fotoGrande(f));
                        set({ fotoG: nome });
                      } catch {
                        /* fica a pequena */
                      }
                    }
                  }}
                />
              </label>
              {d.foto && (
                <Button variant="ghost" onClick={() => set({ foto: undefined, fotoG: undefined })}>
                  Tirar foto
                </Button>
              )}
            </div>
            {erroFoto && <span className="field-error">{erroFoto}</span>}
            {d.foto && !d.fotoG && !erroFoto && <small className="muted">Esta foto foi salva do jeito antigo, pequena, e fica borrada no catálogo. Toque em “Trocar foto” e escolha a mesma foto de novo para ela ficar nítida.</small>}
          </div>
          <FotoDestaque nome={d.fotoD} produto={d.nome} mudar={(fotoD) => set({ fotoD, ...(!fotoD && d.arteD === 'recorte' ? { arteD: undefined } : {}) })} arte={d.arteD} mudarArte={temaDe(vitrineDe(state.loja).visual?.esquema) ? (arteD) => set({ arteD }) : undefined} />
          <Field label="O que vem (descrição no catálogo)" hint="Ex.: Pão, 2 carnes de 120 g, requeijão e bacon. No catálogo vira a lista “O que vem”.">
            {(id) => <textarea id={id} rows={2} maxLength={300} value={d.ingredientes ?? ''} onChange={(e) => set({ ingredientes: e.target.value })} />}
          </Field>
          <Field label="Frase que chama o cliente" hint="Curta e simples, aparece no catálogo acima da descrição. Ex.: “Pra quem chega com fome de verdade.”">
            {(id) => (
              <div className="pf-chamada">
                <input id={id} maxLength={80} value={d.chamada ?? ''} placeholder="Deixe vazio para não mostrar" onChange={(e) => set({ chamada: e.target.value })} />
                <Button variant="ghost" icon="sparkle" onClick={() => { variarChamada.current += 1; set({ chamada: sugerirChamada({ nome: d.nome, categoria: d.categoria }, variarChamada.current) }); }}>
                  Sugerir
                </Button>
              </div>
            )}
          </Field>
          {!d.foto && (
            <div className="pf-cor">
              <label className="vit-cor-amostra" style={{ background: d.cor ?? '#d9cbb8' }}>
                <span className="sr-only">Cor da bolinha no catálogo</span>
                <input type="color" value={(d.cor ?? '#d9cbb8').toLowerCase()} onChange={(e) => set({ cor: e.target.value.toUpperCase() })} />
              </label>
              <div>
                <strong>Cor no catálogo</strong>
                <small className="muted">
                  {d.cor ? 'Escolhida por você. ' : 'Automática, pelo nome do produto. '}
                  Aparece na bolinha enquanto o produto não tem foto.
                </small>
                {d.cor && (
                  <button type="button" className="link-btn" onClick={() => set({ cor: undefined })}>
                    Voltar à cor automática
                  </button>
                )}
              </div>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={!!d.esgotado} onChange={(e) => set({ esgotado: e.target.checked || undefined })} /> Acabou, vou repor (aparece no catálogo como “Em reposição”, sem poder pedir)
          </label>
          {podeLoja && (
            <>
              <label className="check">
                <input type="checkbox" checked={novOn} onChange={(e) => setNovOn(e.target.checked)} /> É novidade (cartão grande no topo do cardápio, com o preço normal)
              </label>
              {novOn && (
                <div className="pf-nov">
                  <ModelarArte d={novVer} mudar={(patch) => setNov({ ...novVer, ...patch })} produto={{ ...d, unidade, categoria: categoria || 'Novidade' }} />
                  <Field label="Sai do topo em" hint="O cliente não vê esta data. Depois dela, o produto continua na lista normal.">
                    {(id) => <input id={id} type="date" value={nov.ate ?? ''} min={diaLocal(new Date())} onChange={(e) => setNov({ ...nov, ate: e.target.value || undefined })} style={{ maxWidth: 200 }} />}
                  </Field>
                </div>
              )}
            </>
          )}
          <label className="check">
            <input type="checkbox" checked={!!d.promo} onChange={(e) => set({ promo: e.target.checked ? { preco: d.venda ? Math.round(d.venda * 0.9) : 0, ate: '', selo: 'Oferta' } : null })} /> Em promoção
          </label>
          {d.promo && (
            <div className="form-grid">
              <Field label={`Preço da promoção (por ${d.unidade || 'unidade'})`} erro={d.venda != null && d.promo.preco >= d.venda ? 'Precisa ser menor que o preço normal.' : null}>
                {(id) => <MoneyInput id={id} value={d.promo!.preco || null} onChange={(v) => set({ promo: { ...d.promo!, preco: v ?? 0 } })} />}
              </Field>
              <Field label="Até quando" hint="Vazio = até você tirar.">{(id) => <input id={id} type="date" value={d.promo!.ate} onChange={(e) => set({ promo: { ...d.promo!, ate: e.target.value } })} />}</Field>
              <Field label="Selo no catálogo" className="span-2">{(id) => <input id={id} value={d.promo!.selo} maxLength={24} onChange={(e) => set({ promo: { ...d.promo!, selo: e.target.value } })} placeholder="Ex.: Oferta da semana" />}</Field>
              <p className="muted small span-2">Enquanto ativa, a promoção vale no catálogo, no PDV e nos orçamentos. Na balança, gere o arquivo de novo.</p>
            </div>
          )}
        </fieldset>

        <Field label="Observações" className="span-2" hint="Anotações internas. Não aparecem no PDF.">
          {(id) => <textarea id={id} rows={2} value={d.observacoes} onChange={(e) => set({ observacoes: e.target.value })} />}
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
