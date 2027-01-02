import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Button, Chip, Field } from '../ui/ui';
import { Icon } from '../ui/icons';
import LojaPronta from '../components/LojaPronta';
import { codigoBR, documentoBR, documentoCerto, documentoDe, erroEmPortugues, pausadaSemDever, telefoneDe, type Atencao, type Cliente, type ErroLoja, type ParteCliente } from '../core/carteira';
import { mensalidade, pontualidade, situacao, type CatalogoComercial, type FichaCliente } from '../core/comercial';
import { suporteLigado, type Acesso } from '../core/lojas';
import { formatBRL } from '../core/money';
import { nomePlano, linkCatalogo } from '../core/ominis';
import { plural } from '../core/plural';
import { segmentoDe } from '../core/segmentos';
import { linkZapTexto } from '../core/zapLink';
import { lojaLivre } from '../core/plano';
import { FichaEditor, SeloPagamento, diaBR } from './OminisComercial';
import { Atendimentos, SegmentoFuncoes } from './OminisExtras';
import { RaioXLoja } from './OminisRaioX';
import type { useNuvem } from '../nuvem/NuvemProvider';

const ABAS: { id: ParteCliente; nome: string }[] = [
  { id: 'resumo', nome: 'Resumo' },
  { id: 'erros', nome: 'Erros' },
  { id: 'cadastro', nome: 'Cadastro' },
  { id: 'ficha', nome: 'Plano e cobrança' },
  { id: 'atend', nome: 'Atendimentos' },
  { id: 'pronta', nome: 'Loja pronta?' },
  { id: 'seg', nome: 'Ramo e funções' },
];
const letras = (t: string) => t.replace(/[^a-z0-9]/gi, '').toLowerCase();
export const ehParte = (p: string | undefined): p is ParteCliente => ABAS.some((a) => a.id === p);
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

interface Props {
  cliente: Cliente;
  cat: CatalogoComercial;
  hoje: string;
  avisos: Atencao[];
  erros: ErroLoja[];
  uso?: { ultimo: string; produtos: number };
  segmento: string;
  parte: ParteCliente;
  salvando: boolean;
  fundadores: number;
  servico: NonNullable<ReturnType<typeof useNuvem>['servico']>;
  logo: ReactNode;
  situacaoSelect: ReactNode;
  excluir: ReactNode;
  salvarFicha: (f: FichaCliente) => void;
  salvarErros: (l: ErroLoja[]) => void;
  mudouSegmento: (sg: string, fn: Record<string, boolean>) => void;
  entrar: () => void;
  avisar: (t: string, tom?: 'erro') => void;
}

/** Tudo de um cliente num lugar só: o que precisa de você, os números, os erros, o cadastro e a cobrança. */
export function PaginaCliente(p: Props) {
  const { cliente, cat, hoje, avisos, erros, parte, servico, avisar } = p;
  const { loja, ficha } = cliente;
  const aberto = suporteLigado(loja);
  const zap = telefoneDe(cliente).replace(/\D/g, '');
  const cod = codigoBR(loja.codigo);
  async function copiar(t: string, aviso: string) {
    try {
      await navigator.clipboard.writeText(t);
      avisar(aviso);
    } catch {
      avisar('Não deu para copiar.', 'erro');
    }
  }
  // no celular as abas rolam: a aberta fica à vista
  const abas = useRef<HTMLElement>(null);
  useEffect(() => {
    const a = abas.current?.querySelector<HTMLElement>('.on');
    if (a && abas.current) abas.current.scrollLeft = a.offsetLeft - abas.current.offsetLeft - 24;
  }, [parte]);
  const abertos = ficha.atendimentos?.filter((a) => !a.feito).length ?? 0;
  const conta: Partial<Record<ParteCliente, number>> = { erros: erros.length, atend: abertos };
  return (
    <section className="om-pagina">
      <NavLink to="/admin/lojas" className="om-link omc-volta"><Icon name="chevron" /> Todos os clientes</NavLink>
      <header className="omc-topo">
        {p.logo}
        <div className="omc-nome">
          <h1>{loja.nome}</h1>
          <p>
            {cod && <button type="button" className="omc-cod" onClick={() => void copiar(cod, `Código ${cod} copiado.`)} title="Copiar o código">Código {cod}</button>}
            <span>{segmentoDe(p.segmento)?.nome ?? (aberto ? 'Ramo não escolhido' : 'Loja')}</span>
            <SeloPagamento s={situacao(ficha, hoje, cat)} auto={ficha.automatico} livre={lojaLivre(loja)} pausada={pausadaSemDever(loja, ficha)} />
          </p>
        </div>
        <div className="omc-acoes">
          {zap.length >= 10 && <a className="om-icone" href={linkZapTexto(zap.length <= 11 ? `55${zap}` : zap, `Oi! Aqui é do Suporte Orbitei. `)} target="_blank" rel="noopener noreferrer"><Icon name="send" /> <span>WhatsApp</span></a>}
          <a className="om-icone" href={linkCatalogo(window.location.href, loja.id)} target="_blank" rel="noopener noreferrer"><Icon name="externo" /> <span>Cardápio</span></a>
          <button type="button" className="om-icone" onClick={p.entrar}><Icon name="store" /> <span>Entrar</span></button>
        </div>
      </header>

      <nav ref={abas} className="om-subabas" aria-label={`Partes de ${loja.nome}`}>
        {ABAS.map((a) => (
          <NavLink key={a.id} replace to={`/admin/lojas/${loja.id}${a.id === 'resumo' ? '' : `/${a.id}`}`} className={parte === a.id ? 'on' : ''} aria-current={parte === a.id ? 'page' : undefined}>
            {a.nome}{conta[a.id] ? ` (${conta[a.id]})` : ''}
          </NavLink>
        ))}
      </nav>

      {parte === 'resumo' && (
        <>
          <ListaAvisos loja={loja} avisos={avisos} />
          {aberto ? <RaioXLoja loja={loja} servico={servico} hoje={hoje} ultimo={p.uso?.ultimo} produtos={p.uso?.produtos} avisar={avisar} /> : <SemAcesso loja={loja} copiar={copiar} />}
          <NossaConta ficha={ficha} cat={cat} loja={loja} hoje={hoje} erros={erros} />
        </>
      )}
      {parte === 'erros' && <Erros erros={erros} salvar={p.salvarErros} copiar={copiar} loja={loja} cod={cod} />}
      {parte === 'cadastro' && <Cadastro key={ficha.atualizado ?? 'novo'} cliente={cliente} salvar={p.salvarFicha} salvando={p.salvando} excluir={p.excluir} />}
      {parte === 'ficha' && (
        <div className="omc-ficha">
          <label className="omc-sit"><span>Situação da loja</span>{p.situacaoSelect}</label>
          <FichaEditor key={ficha.atualizado ?? 'nova'} ficha={ficha} cat={cat} hoje={hoje} salvar={p.salvarFicha} salvando={p.salvando} fundadores={p.fundadores} />
        </div>
      )}
      {parte === 'atend' && <Atendimentos ficha={ficha} hoje={hoje} salvar={p.salvarFicha} salvando={p.salvando} />}
      {parte === 'pronta' && <LojaPronta loja={loja} servico={servico} ultimo={p.uso?.ultimo} avisar={avisar} />}
      {parte === 'seg' && (aberto ? <SegmentoFuncoes loja={loja} segmentoAtual={p.segmento} servico={servico} avisar={avisar} aoMudar={p.mudouSegmento} /> : <SemAcesso loja={loja} copiar={copiar} />)}
    </section>
  );
}

function ListaAvisos({ loja, avisos }: { loja: Acesso; avisos: Atencao[] }) {
  if (!avisos.length) return <p className="omc-ok"><Icon name="check" /> Tudo certo com este cliente.</p>;
  return (
    <ul className="omc-avisos" aria-label="O que precisa de você">
      {avisos.map((a) => (
        <li key={a.id} className={a.tom}>
          <NavLink to={`/admin/lojas/${loja.id}${a.parte === 'resumo' ? '' : `/${a.parte}`}`}>{a.texto}</NavLink>
        </li>
      ))}
    </ul>
  );
}

/** A loja não liberou o acesso: os Termos dizem que aí a equipe só vê o cadastro, o que é público e os avisos de erro. */
function SemAcesso({ loja, copiar }: { loja: Acesso; copiar: (t: string, aviso: string) => void }) {
  return (
    <div className="om-card omc-sem">
      <h2>O dono ainda não liberou o acesso</h2>
      <p>Por isso as vendas, os pedidos e o uso de {loja.nome} não aparecem. Pelos Termos, isso só abre quando o dono liga o acesso do suporte em Equipe. Os erros, o cadastro e a cobrança você vê sempre.</p>
      <Button variant="secondary" icon="copy" onClick={() => copiar(`Oi! Aqui é do Suporte Orbitei. Para a gente acompanhar a ${loja.nome} e ajudar quando precisar, ligue o acesso do suporte: no sistema, abra Equipe e ligue "Suporte do Orbitei". Você pode desligar quando quiser.`, 'Mensagem copiada. Mande para o dono.')}>Copiar pedido de acesso</Button>
    </div>
  );
}

/** A relação com o Orbitei: há quanto tempo é cliente, quanto já pagou e se paga em dia. */
function NossaConta({ ficha, cat, loja, hoje, erros }: { ficha: FichaCliente; cat: CatalogoComercial; loja: Acesso; hoje: string; erros: ErroLoja[] }) {
  const pont = pontualidade(ficha);
  const total = ficha.pagamentos.reduce((s, x) => s + x.valor, 0);
  const dias = Math.max(0, Math.round((Date.parse(hoje) - Date.parse((loja.criado ?? hoje).slice(0, 10))) / 864e5));
  const atend = ficha.atendimentos ?? [];
  const cartoes: [string, string, string][] = [
    ['Plano', cat.planos.find((x) => x.id === ficha.planoId)?.nome ?? '—', `${formatBRL(mensalidade(ficha, cat))} por mês`],
    ['Cliente há', `${dias} ${plural(dias, 'dia', 'dias')}`, `desde ${diaBR((loja.criado ?? '').slice(0, 10))}`],
    ['Já pagou', formatBRL(total), pont.total ? `em dia ${pont.emDia} de ${pont.total}` : 'nenhum pagamento ainda'],
    ['Suporte', String(atend.length), atend[0] ? `último em ${diaBR(atend[0].quando)}` : 'nenhum atendimento'],
    ['Erros guardados', String(erros.length), erros[0] ? `último em ${quando(erros[0].q)}` : 'nenhum'],
  ];
  return (
    <section aria-labelledby="nossa">
      <h2 id="nossa" className="omc-h2">Com o Orbitei</h2>
      <div className="om-raiox-kpis">
        {cartoes.map(([a, b, c]) => <div key={a} className="om-mini"><span>{a}</span><strong>{b}</strong><small>{c}</small></div>)}
      </div>
    </section>
  );
}

function Erros({ erros, salvar, copiar, loja, cod }: { erros: ErroLoja[]; salvar: (l: ErroLoja[]) => void; copiar: (t: string, aviso: string) => void; loja: Acesso; cod: string }) {
  if (!erros.length) return <p className="om-vazio">Nenhum erro avisado por esta loja. Quando uma tela falhar ou algo não salvar, aparece aqui sozinho.</p>;
  const texto = erros.map((e) => `${quando(e.q)} · ${erroEmPortugues(e)} · ${e.n}x · ${e.m} · ${e.o} · versão ${e.v}`).join('\n');
  return (
    <div className="omc-erros">
      <div className="omc-erros-topo">
        <p className="muted small">Os 20 mais recentes, sem dados de clientes. Resolvido sai da lista e volta se acontecer de novo.</p>
        <Button variant="ghost" icon="copy" onClick={() => copiar(`${loja.nome} (${cod || loja.id})\n${texto}`, 'Erros copiados. Cole na conversa com quem vai corrigir.')}>Copiar tudo</Button>
      </div>
      <ul className="om-atend-lista">
        {erros.map((e) => (
          <li key={`${e.o}|${e.m}`}>
            <div className="om-atend-topo">
              <strong>{erroEmPortugues(e)}</strong>
              <Button variant="ghost" icon="check" onClick={() => salvar(erros.filter((x) => x !== e))}>Resolvido</Button>
            </div>
            <p className="om-sub">Última vez em {quando(e.q)}{e.n > 1 ? ` · ${e.n} vezes` : ''}</p>
            <details><summary>Detalhe técnico</summary><p className="omc-tec">{e.m || 'sem mensagem'} · {e.o} · versão {e.v}</p></details>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cadastro({ cliente, salvar, salvando, excluir }: { cliente: Cliente; salvar: (f: FichaCliente) => void; salvando: boolean; excluir: ReactNode }) {
  const { loja, ficha, cadastro } = cliente;
  const [f, setF] = useState({ responsavel: ficha.responsavel ?? '', documento: documentoBR(documentoDe(cliente)), telefone: telefoneDe(cliente), cidade: ficha.cidade ?? '' });
  const [tentou, setTentou] = useState(false);
  // o que a loja preencheu pode chegar depois
  useEffect(() => {
    setF((x) => ({ ...x, documento: x.documento || documentoBR(cadastro?.documento ?? ''), telefone: x.telefone || (cadastro?.telefone ?? '') }));
  }, [cadastro]);
  const docRuim = !!f.documento.trim() && !documentoCerto(f.documento);
  const campo = (k: keyof typeof f, label: string, dica: string, extra: { mode?: 'numeric' | 'tel'; erro?: string | null } = {}) => (
    <Field label={label} erro={extra.erro}>{(id) => <input id={id} value={f[k]} maxLength={80} inputMode={extra.mode} autoComplete="off" placeholder={dica} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} onBlur={() => k === 'documento' && setF((x) => ({ ...x, documento: documentoBR(x.documento) }))} />}</Field>
  );
  const equipe = useMemo(() => [...new Set(loja.equipe ?? [])], [loja.equipe]);
  function gravar() {
    setTentou(true);
    if (docRuim) return;
    const limpo = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v.trim() ? [[k, v.trim()]] : [])));
    // o que é igual ao que a própria loja preencheu continua só com ela
    if (letras(f.documento) === letras(cadastro?.documento ?? '')) delete limpo.documento;
    if (letras(f.telefone) === letras(cadastro?.telefone ?? '')) delete limpo.telefone;
    const { responsavel: _r, documento: _d, telefone: _t, cidade: _c, ...resto } = ficha;
    salvar({ ...resto, ...limpo });
  }
  return (
    <div className="omc-cad">
      <dl className="om-ficha-meta">
        <div><dt>Código do cliente</dt><dd><strong>{codigoBR(loja.codigo) || '—'}</strong></dd></div>
        <div><dt>Link</dt><dd>{loja.id}</dd></div>
        <div><dt>Dono</dt><dd>{loja.dono}</dd></div>
        <div><dt>Situação</dt><dd>{nomePlano(loja.plano)}</dd></div>
        <div><dt>Criada em</dt><dd>{diaBR((loja.criado ?? '').slice(0, 10)) || '—'}</dd></div>
        <div><dt>Aceitou os Termos</dt><dd>{loja.termos ? `${diaBR(loja.termos.slice(0, 10))} (versão ${diaBR((loja.termosVersao ?? '').slice(0, 10))})` : 'cadastro antigo'}</dd></div>
        {cadastro?.razao && <div><dt>Razão social</dt><dd>{cadastro.razao}</dd></div>}
        <div><dt>Acesso do suporte</dt><dd>{suporteLigado(loja) ? 'ligado pelo dono' : 'desligado'}</dd></div>
      </dl>
      <form className="om-card omc-form" onSubmit={(e) => { e.preventDefault(); gravar(); }}>
        {campo('responsavel', 'Responsável', 'Nome de quem cuida da loja')}
        {campo('documento', 'CPF ou CNPJ', '00.000.000/0000-00', { mode: 'numeric', erro: docRuim && (tentou || f.documento.replace(/\D/g, '').length >= 11) ? 'Confira os números: este CPF ou CNPJ não existe.' : null })}
        {campo('telefone', 'WhatsApp', '(86) 90000-0000', { mode: 'tel' })}
        {campo('cidade', 'Cidade', 'Parnaíba, PI')}
        <div className="omc-form-fim">
          <Button type="submit" icon="check" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar cadastro'}</Button>
          <small className="muted">Só a equipe Orbitei vê. Serve para achar o cliente e para a nota.</small>
        </div>
      </form>
      <div>
        <h2 className="omc-h2">Equipe ({equipe.length})</h2>
        <ul className="omc-equipe">{equipe.map((e) => <li key={e}><span>{e}</span><Chip tone="info">{loja.papeis?.[e] ?? 'caixa'}</Chip></li>)}</ul>
      </div>
      {excluir}
    </div>
  );
}
