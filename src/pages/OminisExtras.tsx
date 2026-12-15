import { useEffect, useState } from 'react';
import { Button, Field } from '../ui/ui';
import { newId } from '../core/normalize';
import type { Atendimento, FichaCliente } from '../core/comercial';
import { avisoDe, TIPOS_AVISO, type AvisoGeral, type TipoAviso } from '../core/avisoGeral';
import { diaBR } from './OminisComercial';
import { FUNCOES, GRUPOS_SEGMENTO, SEGMENTOS, funcoesLigadas } from '../core/segmentos';
import { MARCA_PADRAO, avisosMarca, ehPadrao, varsEntrar, type MarcaOrbitei } from '../core/marcaOrbitei';

/** Atendimentos de uma loja: problema, solução e se já foi resolvido. Vira a base do manual. */
export function Atendimentos({ ficha, hoje, salvar, salvando }: { ficha: FichaCliente; hoje: string; salvar: (f: FichaCliente) => void; salvando: boolean }) {
  const [problema, setProblema] = useState('');
  const [solucao, setSolucao] = useState('');
  const lista = ficha.atendimentos ?? [];
  const gravar = (atend: Atendimento[]) => salvar({ ...ficha, atendimentos: atend });
  function novo() {
    if (!problema.trim()) return;
    gravar([{ id: newId(), quando: hoje, problema: problema.trim(), solucao: solucao.trim(), feito: !!solucao.trim() }, ...lista]);
    setProblema('');
    setSolucao('');
  }
  return (
    <div className="om-atend">
      <div className="om-atend-novo">
        <Field label="O que aconteceu">{(id) => <textarea id={id} rows={2} maxLength={500} value={problema} onChange={(e) => setProblema(e.target.value)} placeholder="Ex.: o catálogo não mostrava as fotos" />}</Field>
        <Field label="Como resolveu (pode deixar para depois)">{(id) => <textarea id={id} rows={2} maxLength={1000} value={solucao} onChange={(e) => setSolucao(e.target.value)} placeholder="Ex.: a foto estava muito grande; reenviei menor" />}</Field>
        <Button icon="plus" disabled={!problema.trim() || salvando} onClick={novo}>
          Registrar atendimento
        </Button>
      </div>
      {lista.length === 0 ? (
        <p className="om-vazio">Nenhum atendimento registrado. Cada problema resolvido aqui vira resposta no manual.</p>
      ) : (
        <ul className="om-atend-lista">
          {lista.map((a) => (
            <li key={a.id} className={a.feito ? 'feito' : ''}>
              <div className="om-atend-topo">
                <strong>{diaBR(a.quando)}</strong>
                <label className="check">
                  <input type="checkbox" checked={a.feito} disabled={salvando} onChange={(e) => gravar(lista.map((x) => (x.id === a.id ? { ...x, feito: e.target.checked } : x)))} />
                  <span>Resolvido</span>
                </label>
              </div>
              <p>{a.problema}</p>
              {a.solucao ? <p className="om-atend-sol">{a.solucao}</p> : <p className="om-sub">Sem solução escrita ainda.</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type ServicoAviso = { lerAviso: () => Promise<unknown>; salvarAviso: (a: object | null) => Promise<void> };

/** Escreve, publica e tira o aviso que aparece para todas as lojas. */
export function AvisosEditor({ servico, avisar }: { servico: ServicoAviso; avisar: (t: string, tom?: 'erro') => void }) {
  const [atual, setAtual] = useState<AvisoGeral | null | undefined>(undefined);
  const [tipo, setTipo] = useState<TipoAviso>('novidade');
  const [texto, setTexto] = useState('');
  const [link, setLink] = useState('');
  const [ate, setAte] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    servico
      .lerAviso()
      .then((r) => {
        const a = avisoDe(r);
        setAtual(a);
        if (a) {
          setTipo(a.tipo);
          setTexto(a.texto);
          setLink(a.link ?? '');
          setAte(a.ate ?? '');
        }
      })
      .catch(() => setAtual(null));
  }, [servico]);
  const linkRuim = !!link && !/^https:\/\/\S{3,300}$/.test(link);
  async function publicar() {
    if (!texto.trim() || linkRuim) return;
    setEnviando(true);
    try {
      const a: AvisoGeral = { id: newId(), tipo, texto: texto.trim().slice(0, 240), ...(link ? { link } : {}), ...(ate ? { ate } : {}), criado: new Date().toISOString() };
      await servico.salvarAviso(a);
      setAtual(a);
      avisar('Aviso publicado para todas as lojas.');
    } catch {
      avisar('Não foi possível publicar o aviso. Confira a internet e tente de novo.', 'erro');
    } finally {
      setEnviando(false);
    }
  }
  async function tirar() {
    setEnviando(true);
    try {
      await servico.salvarAviso(null);
      setAtual(null);
      avisar('Aviso tirado do ar.');
    } catch {
      avisar('Não foi possível tirar o aviso. Tente de novo.', 'erro');
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="om-grade om-grade-2">
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Escrever aviso</h2>
        </header>
        <Field label="Tipo">
          {(id) => (
            <select id={id} value={tipo} onChange={(e) => setTipo(e.target.value as TipoAviso)}>
              {Object.entries(TIPOS_AVISO).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Mensagem" hint={`${texto.length} de 240 letras.`}>
          {(id) => <textarea id={id} rows={3} maxLength={240} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: Novidade! Agora dá para marcar produto que acabou sem tirar do catálogo." />}
        </Field>
        <Field label="Link para saber mais (opcional)" erro={linkRuim ? 'Use um link que comece com https://' : null}>
          {(id) => <input id={id} value={link} onChange={(e) => setLink(e.target.value.trim())} placeholder="https://" inputMode="url" />}
        </Field>
        <Field label="Mostrar até (opcional)" hint="Depois desse dia o aviso some sozinho.">
          {(id) => <input id={id} type="date" value={ate} onChange={(e) => setAte(e.target.value)} />}
        </Field>
        <div className="omi-ficha-acoes">
          <Button icon="send" disabled={!texto.trim() || linkRuim || enviando} onClick={() => void publicar()}>
            {atual ? 'Trocar o aviso' : 'Publicar para todas as lojas'}
          </Button>
          {atual && (
            <Button variant="ghost" disabled={enviando} onClick={() => void tirar()}>
              Tirar do ar
            </Button>
          )}
        </div>
      </article>
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Como as lojas veem</h2>
          <span className="om-legenda">{atual === undefined ? 'lendo…' : atual ? 'no ar agora' : 'nenhum aviso no ar'}</span>
        </header>
        {texto.trim() ? (
          <div className={`aviso-geral aviso-${tipo}`}>
            <strong>{TIPOS_AVISO[tipo]}</strong>
            <span>{texto.trim()}</span>
            {link && !linkRuim && <span className="aviso-link">Saiba mais</span>}
          </div>
        ) : (
          <p className="om-vazio">Escreva a mensagem para ver a prévia.</p>
        )}
        <p className="om-card-nota">Aparece no topo do sistema de todas as lojas. Cada pessoa pode fechar; quando você troca o aviso, ele aparece de novo.</p>
      </article>
    </div>
  );
}

/** Acesso e senhas: manda o link de senha nova para qualquer e-mail e mostra em que lojas ele está. */
export function AcessoSenhas({ lojas, servico, avisar }: { lojas: import('../core/lojas').Acesso[] | null; servico: { recuperarSenha: (e: string) => Promise<void> }; avisar: (t: string, tom?: 'erro') => void }) {
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState('');
  const e = email.trim().toLowerCase();
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  const onde = valido ? (lojas ?? []).filter((l) => (l.equipe ?? []).includes(e)) : [];
  const NOMES: Record<string, string> = { dono: 'Dono', gerente: 'Gerente', caixa: 'Caixa' };
  async function mandar() {
    if (!valido) return;
    setEnviando(true);
    try {
      await servico.recuperarSenha(e);
      setEnviado(e);
      avisar(`Link de senha nova mandado para ${e}.`);
    } catch {
      avisar('Não foi possível mandar agora. Confira o e-mail e a internet e tente de novo.', 'erro');
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="om-grade om-grade-2">
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Mandar link de senha nova</h2>
        </header>
        <p className="om-card-nota">A pessoa recebe um e-mail do Orbitei, toca no link e escreve a senha nova duas vezes. Ninguém mais vê a senha.</p>
        <Field label="E-mail da pessoa" erro={email && !valido ? 'Confira o e-mail.' : null}>
          {(id) => <input id={id} type="email" value={email} onChange={(x) => { setEmail(x.target.value); setEnviado(''); }} placeholder="nome@email.com" autoCapitalize="none" spellCheck={false} />}
        </Field>
        {valido && (
          <div className="om-onde">
            {onde.length ? (
              <>
                <span className="om-sub">Este e-mail está em:</span>
                <ul>
                  {onde.map((l) => (
                    <li key={l.id}>
                      <strong>{l.nome}</strong> <span className="om-sub">{NOMES[l.papeis?.[e] ?? (l.dono === e ? 'dono' : 'caixa')]}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <span className="om-sub">Este e-mail não está em nenhuma loja. O link só chega se a pessoa já tiver conta.</span>
            )}
          </div>
        )}
        <div className="omi-ficha-acoes">
          <Button icon="send" disabled={!valido || enviando} onClick={() => void mandar()}>
            {enviando ? 'Mandando…' : 'Mandar o link'}
          </Button>
        </div>
        {enviado && <p className="om-card-nota">Mandado para {enviado}. Peça para olhar a caixa de entrada e o spam. O link vale por 1 hora.</p>}
      </article>
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Caso extremo</h2>
        </header>
        <p className="om-card-nota">Quando a pessoa perdeu o acesso ao e-mail e o link não chega.</p>
        <ol className="om-passos">
          <li>
            Se for alguém da equipe: o dono tira o e-mail antigo em <strong>Equipe</strong> e convida o e-mail novo.
          </li>
          <li>
            Se for o dono: abra a loja em <strong>Lojas</strong>, toque em <strong>Entrar</strong> e, em Equipe, convide o e-mail novo como gerente. Depois peça para eu passar a loja para o e-mail novo.
          </li>
          <li>
            Para recomeçar a conta do zero, abra o{' '}
            <a href="https://console.firebase.google.com/project/orbitei/authentication/users" target="_blank" rel="noopener noreferrer">
              Firebase, em Authentication
            </a>
            , ache o e-mail, toque nos três pontos e escolha <strong>Excluir conta</strong>. A pessoa cria a conta de novo com o mesmo e-mail e volta para as mesmas lojas.
          </li>
          <li>
            Para bloquear alguém na hora (celular roubado, saiu da loja): no mesmo lugar, <strong>Desativar conta</strong>.
          </li>
        </ol>
      </article>
    </div>
  );
}

/** Administração: tipo de negócio da loja e funções ligadas/desligadas por pedido do cliente. */
export function SegmentoFuncoes({ loja, segmentoAtual, servico, avisar, aoMudar }: {
  loja: import('../core/lojas').Acesso;
  segmentoAtual: string;
  servico: { mudarSegmento: (l: string, s: string) => Promise<void>; ajustarFuncoes: (l: string, f: Record<string, boolean>) => Promise<void> };
  avisar: (t: string, tom?: 'erro') => void;
  aoMudar: (seg: string, funcoes: Record<string, boolean>) => void;
}) {
  const [seg, setSeg] = useState(segmentoAtual);
  const [aj, setAj] = useState<Record<string, boolean>>({ ...(loja.funcoes ?? {}) });
  const [salvando, setSalvando] = useState(false);
  const padrao = funcoesLigadas(seg || undefined, undefined, false);
  const mudou = seg !== segmentoAtual || JSON.stringify(aj) !== JSON.stringify(loja.funcoes ?? {});
  async function salvar() {
    setSalvando(true);
    try {
      if (seg !== segmentoAtual) await servico.mudarSegmento(loja.id, seg);
      if (JSON.stringify(aj) !== JSON.stringify(loja.funcoes ?? {})) await servico.ajustarFuncoes(loja.id, aj);
      aoMudar(seg, aj);
      avisar(`${loja.nome}: tipo de negócio e funções salvos. A loja vê ao abrir o sistema de novo.`);
    } catch {
      avisar('Não foi possível salvar. A loja pode ter desligado o acesso do suporte.', 'erro');
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div className="om-atend">
      <Field label="Tipo de negócio" hint="A loja também pode mudar em Minha loja.">
        {(id) => (
          <select id={id} value={seg} onChange={(e) => setSeg(e.target.value)}>
            <option value="">Não escolhido (tudo aparece)</option>
            {GRUPOS_SEGMENTO.map((g) => (
              <optgroup key={g} label={g}>
                {SEGMENTOS.filter((s) => s.grupo === g).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </Field>
      <div className="om-funcoes">
        {FUNCOES.map((f) => {
          const v = aj[f.id];
          return (
            <label key={f.id} className="om-funcao">
              <span>
                <strong>{f.nome}</strong>
                <small className="om-sub">{f.texto}</small>
              </span>
              <select
                value={v === undefined ? 'padrao' : v ? 'sim' : 'nao'}
                onChange={(e) =>
                  setAj((x) => {
                    const { [f.id]: _, ...r } = x;
                    return e.target.value === 'padrao' ? r : { ...r, [f.id]: e.target.value === 'sim' };
                  })
                }
                aria-label={`${f.nome} na loja ${loja.nome}`}
              >
                <option value="padrao">Padrão do ramo ({padrao.has(f.id) ? 'aparece' : 'escondida'})</option>
                <option value="sim">Sempre ligada</option>
                <option value="nao">Sempre desligada</option>
              </select>
            </label>
          );
        })}
      </div>
      <div className="omi-ficha-acoes">
        <Button disabled={!mudou || salvando} onClick={() => void salvar()}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </div>
  );
}

/** Cores do Orbitei: a equipe muda como cada loja muda as suas. Vale na Administração e na tela de entrar. */
export function MarcaEditor({ atual, servico, avisar, aoSalvar }: { atual: MarcaOrbitei; servico: { salvarMarcaOrbitei: (m: object) => Promise<void> }; avisar: (t: string, tom?: 'erro') => void; aoSalvar: (m: MarcaOrbitei) => void }) {
  const [m, setM] = useState(atual);
  const [salvando, setSalvando] = useState(false);
  const mudou = JSON.stringify(m) !== JSON.stringify(atual);
  const avisos = avisosMarca(m);
  const ve = varsEntrar(m);
  async function salvar(x: MarcaOrbitei) {
    setSalvando(true);
    try {
      await servico.salvarMarcaOrbitei(x);
      aoSalvar(x);
      avisar('Cores do Orbitei salvas.');
    } catch {
      avisar('Não foi possível salvar as cores. Tente de novo.', 'erro');
    } finally {
      setSalvando(false);
    }
  }
  const campo = (k: keyof MarcaOrbitei, rotulo: string, dica: string) => (
    <Field label={rotulo} hint={dica}>
      {(id) => (
        <div className="linha-acoes">
          <input id={id} type="color" value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value.toUpperCase() })} />
          <input aria-label={`${rotulo} (código)`} value={m[k]} maxLength={7} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && setM({ ...m, [k]: e.target.value.toUpperCase() })} />
        </div>
      )}
    </Field>
  );
  return (
    <div className="om-grade om-grade-2">
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Cores do Orbitei</h2>
        </header>
        {campo('primaria', 'Cor principal', 'Menu e destaques fortes (o 30%).')}
        {campo('destaque', 'Cor de destaque', 'Botões e o mês atual dos gráficos (o 10%).')}
        {campo('papel', 'Fundo', 'Fundo das páginas (o 60%). Use uma cor bem clara.')}
        {avisos.map((a) => (
          <p key={a} className="om-card-nota" role="alert">
            {a}
          </p>
        ))}
        <div className="omi-ficha-acoes">
          <Button disabled={!mudou || salvando} onClick={() => void salvar(m)}>
            {salvando ? 'Salvando…' : 'Salvar cores'}
          </Button>
          <Button variant="ghost" disabled={ehPadrao(m) || salvando} onClick={() => setM(MARCA_PADRAO)}>
            Voltar às cores originais
          </Button>
        </div>
      </article>
      <article className="om-card">
        <header className="om-card-topo">
          <h2>Como fica</h2>
        </header>
        <div className="om-previa-marca" style={{ background: m.papel }}>
          <div className="om-previa-lado" style={{ background: ve['--em-fundo'], color: ve['--em-texto'] }}>
            <strong>Orbitei</strong>
            <span>Visão geral</span>
            <span>Lojas</span>
          </div>
          <div className="om-previa-corpo">
            <b style={{ color: ve['--em-tinta'] }}>Olá, Victor</b>
            <span className="om-previa-botao" style={{ background: ve['--em-botao'], color: ve['--em-botao-texto'] }}>
              Entrar
            </span>
          </div>
        </div>
        <p className="om-card-nota">Vale na Administração e na tela de entrar. As lojas continuam com as cores delas; o site de apresentação muda quando você pedir.</p>
      </article>
    </div>
  );
}
