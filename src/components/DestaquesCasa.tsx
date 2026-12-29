import { produtosComFoto } from '../core/adicionais';
import './destaquesCasa.css';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Chip, Field } from '../ui/ui';
import { formatBRL } from '../core/money';
import { diaLocal } from '../core/vendas';
import { comPromo } from '../core/promo';
import { ModelarArte } from './ModelarArte';
import { achadorDeBrinde, dividirTitulo, MAX_NO_AR, novoDestaque, situacoes, textosDoBrinde, TIPOS_DESTAQUE, type DestaqueCasa, type Situacao, type TipoDestaque } from '../core/destaquesCasa';
import type { Vitrine } from '../types';

const ROTULO: Record<Situacao, { texto: string; tom: 'ok' | 'warn' | 'neutral' }> = {
  'no-ar': { texto: 'No ar', tom: 'ok' },
  desligado: { texto: 'Desligado', tom: 'neutral' },
  venceu: { texto: 'Prazo acabou', tom: 'warn' },
  'sem-produto': { texto: 'Falta o produto', tom: 'warn' },
  'sem-titulo': { texto: 'Falta o título', tom: 'warn' },
  'sem-brinde': { texto: 'Falta o item grátis', tom: 'warn' },
  fila: { texto: `Na fila: só ${MAX_NO_AR} por vez`, tom: 'warn' },
};

/** Destaques da casa: a loja escolhe o tipo e o produto, e a arte do topo do catálogo se monta sozinha. */
export function DestaquesCasa({ v, set, noCatalogo }: { v: Vitrine; set: (patch: Partial<Vitrine>) => void; noCatalogo: Set<string> }) {
  const { state } = useApp();
  const comFoto = produtosComFoto(state.lista.produtos, state.config.restaurante);
  const { confirm } = useFeedback();
  const lista = v.casa ?? [];
  const [aberto, setAberto] = useState<string | null>(null);
  const hoje = diaLocal(new Date());
  const adicionais = (state.config.restaurante?.adicionais ?? []).filter((a) => a.ativo && a.disponivel && a.nome.trim());
  const achar = achadorDeBrinde(state.lista.produtos, adicionais);
  const sit = situacoes(lista, noCatalogo, hoje, achar);
  const produtos = state.lista.produtos.filter((p) => noCatalogo.has(p.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const gravar = (l: DestaqueCasa[]) => set({ casa: l });
  const mudar = (id: string, patch: Partial<DestaqueCasa>) => gravar(lista.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const criar = (tipo: TipoDestaque) => {
    // brinde nasce desligado e só para hoje: a loja escolhe o lanche e o item antes de valer
    const d: DestaqueCasa = tipo === 'brinde' ? { ...novoDestaque(tipo), ativo: false, ate: hoje, chamada: 'Hoje vamos de' } : novoDestaque(tipo);
    gravar([...lista, d]);
    setAberto(d.id);
  };
  const mover = (i: number, d: -1 | 1) => {
    const l = [...lista];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    gravar(l);
  };
  async function apagar(d: DestaqueCasa) {
    if (await confirm({ titulo: 'Apagar este destaque?', mensagem: 'O produto continua no catálogo. Só o cartão do topo sai.', confirmar: 'Apagar destaque', perigo: true })) gravar(lista.filter((x) => x.id !== d.id));
  }
  /** Troca o lanche ou o item grátis; os textos acompanham enquanto a loja não escrever os dela. */
  function mudarBrinde(d: DestaqueCasa, patch: Partial<DestaqueCasa>) {
    const nome = (x: DestaqueCasa) => produtos.find((p) => p.id === x.produto)?.nome ?? '';
    const auto = (x: DestaqueCasa) => textosDoBrinde(nome(x), achar(x)?.n ?? '');
    const novo = { ...d, ...patch };
    const [a, b] = [auto(d), auto(novo)];
    mudar(d.id, { ...patch, ...(!d.linha1 || d.linha1 === a.linha1 ? { linha1: b.linha1 } : {}), ...(!d.linha2 || d.linha2 === a.linha2 ? { linha2: b.linha2 } : {}) });
  }
  function escolherProduto(d: DestaqueCasa, id: string) {
    const p = produtos.find((x) => x.id === id);
    if (!p) return mudar(d.id, { produto: undefined });
    // troca o título só se ele ainda é o do produto de antes (ou está vazio)
    const antes = produtos.find((x) => x.id === d.produto);
    const auto = !d.linha1 && !d.linha2 ? true : !!antes && dividirTitulo(antes.nome).join('|') === `${d.linha1}|${d.linha2}`;
    const [linha1, linha2] = dividirTitulo(p.nome);
    mudar(d.id, { produto: id, ...(auto && d.tipo !== 'recado' ? { linha1, linha2 } : {}) });
  }

  return (
    <section className="card dcz" id="destaques">
      <h2>Destaques da casa</h2>
      <p className="muted small">Os cartões grandes do topo do catálogo. Você escolhe o tipo e o produto, e a arte se monta sozinha com a foto, o nome e o preço de verdade. Até {MAX_NO_AR} aparecem por vez, sempre na frente; depois passam os destaques automáticos.</p>
      <div className="dcz-novo" role="group" aria-label="Criar destaque">
        {TIPOS_DESTAQUE.map((t) => (
          <button key={t.id} type="button" className="chip-btn" title={t.dica} disabled={lista.length >= 12} onClick={() => criar(t.id)}>
            + {t.nome}
          </button>
        ))}
      </div>
      {lista.length > 0 && (
        <ul className="dcz-lista">
          {lista.map((d, i) => {
            const tipo = TIPOS_DESTAQUE.find((t) => t.id === d.tipo)!;
            const p = comFoto.find((x) => x.id === d.produto);
            const abrir = aberto === d.id;
            const st = ROTULO[sit[i]];
            const nome = [d.linha1, d.linha2].filter(Boolean).join(' ') || `${tipo.nome} sem título`;
            const semPromo = d.tipo === 'promocao' && p && !(comPromo(p).venda! < (p.venda ?? 0));
            return (
              <li key={d.id} className={abrir ? 'aberto' : ''}>
                <div className="dcz-cab">
                  {p?.foto ? <img src={p.foto} alt="" /> : <span className="nc-sem" aria-hidden="true" />}
                  <div>
                    <strong>{nome}</strong>
                    <span>
                      <small className="muted">{tipo.nome}</small> <Chip tone={st.tom}>{st.texto}</Chip>
                    </span>
                  </div>
                  <button type="button" className="icon-btn" aria-label={`Subir ${nome}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                    <Seta d="M6 15l6-6 6 6" />
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Descer ${nome}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}>
                    <Seta d="M6 9l6 6 6-6" />
                  </button>
                  <button type="button" className="link-btn" aria-expanded={abrir} onClick={() => setAberto(abrir ? null : d.id)}>
                    {abrir ? 'Fechar' : 'Editar'}
                  </button>
                </div>
                {abrir && (
                  <div className="dcz-campos">
                    <p className="muted small">{tipo.dica}</p>
                    <label className="check">
                      <input type="checkbox" checked={d.ativo} onChange={(e) => mudar(d.id, { ativo: e.target.checked, ...(e.target.checked && d.ate && d.ate < hoje ? { ate: hoje } : {}) })} /> Mostrar no catálogo
                    </label>
                    <Field label={d.tipo === 'recado' ? 'Foto de qual produto (opcional)' : d.tipo === 'brinde' ? 'Quem comprar' : 'Produto'}>
                      {(id) => (
                        <select id={id} value={d.produto ?? ''} onChange={(e) => (d.tipo === 'brinde' ? mudarBrinde(d, { produto: e.target.value || undefined }) : escolherProduto(d, e.target.value))}>
                          <option value="">{d.tipo === 'recado' ? 'Sem foto' : 'Escolha…'}</option>
                          {produtos.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.nome} · {formatBRL(x.venda)}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    {d.tipo === 'brinde' && (
                      <>
                        <Field label="Leva grátis" hint="Um por unidade comprada. Entra sozinho no pedido, a R$ 0,00.">
                          {(id) => (
                            <select id={id} value={d.brinde ?? ''} onChange={(e) => mudarBrinde(d, { brinde: e.target.value || undefined })}>
                              <option value="">Escolha…</option>
                              <optgroup label="Produtos">
                                {state.lista.produtos.filter((x) => x.id !== d.produto && !x.esgotado && x.nome.trim() && (x.venda ?? 0) > 0).sort((a, b) => (a.venda ?? 0) - (b.venda ?? 0)).map((x) => (
                                  <option key={x.id} value={`p:${x.id}`}>
                                    {x.nome} · {formatBRL(x.venda)}
                                  </option>
                                ))}
                              </optgroup>
                              {adicionais.length > 0 && (
                                <optgroup label="Adicionais">
                                  {adicionais.map((a) => (
                                    <option key={a.id} value={`a:${a.id}`}>
                                      {a.nome} · {formatBRL(a.preco)}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          )}
                        </Field>
                        <ContaBrinde d={d} />
                      </>
                    )}
                    {semPromo && (
                      <p className="small aviso-suporte">
                        {p!.nome} não está com preço promocional. O cartão mostra o preço normal, sem o “de/por”. Para ligar: <Link to="/produtos">Produtos</Link> → editar → “Em promoção”.
                      </p>
                    )}
                    <ModelarArte d={d} mudar={(patch) => mudar(d.id, patch)} produto={p} />
                    <Field label="Fica no ar até" hint="Vazio = até você desligar. O cliente não vê esta data.">{(id) => <input id={id} type="date" min={hoje} value={d.ate ?? ''} onChange={(e) => mudar(d.id, { ate: e.target.value || undefined })} style={{ maxWidth: 200 }} />}</Field>
                    {p && !p.fotoD && <p className="muted small">Dica: em <Link to="/produtos">Produtos</Link>, a “foto do destaque” (PNG sem fundo) deixa o lanche solto sobre a letra. Sem ela, a foto normal vai numa moldura.</p>}
                    <button type="button" className="link-btn danger" onClick={() => apagar(d)}>
                      Apagar destaque
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** O que a loja está dando, em reais. O custo só aparece para quem pode ver custos (para os outros ele vem vazio). */
function ContaBrinde({ d }: { d: DestaqueCasa }) {
  const { state } = useApp();
  const p = state.lista.produtos.find((x) => x.id === d.produto);
  const g = d.brinde?.startsWith('p:') ? state.lista.produtos.find((x) => x.id === d.brinde!.slice(2)) : undefined;
  const a = d.brinde?.startsWith('a:') ? state.config.restaurante?.adicionais.find((x) => x.id === d.brinde!.slice(2)) : undefined;
  const valor = g?.venda ?? a?.preco;
  if (!p?.venda || valor == null) return null;
  const preco = comPromo(p).venda ?? p.venda;
  const custo = (x: typeof p) => (x.custo != null && x.custo > 0 ? x.custo + (x.custosAdicionais ?? 0) : null);
  const [cp, cg] = [custo(p), g ? custo(g) : null];
  return (
    <p className="muted small">
      Separado seria {formatBRL(preco + valor)}; com o brinde sai por <strong>{formatBRL(preco)}</strong>.{' '}
      {cp != null && cg != null ? <>Depois dos custos sobra {formatBRL(preco - cp - cg)} por venda.</> : cp != null && g ? <>Falta o custo de {g.nome} para saber quanto sobra.</> : null}
    </p>
  );
}

const Seta = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);
