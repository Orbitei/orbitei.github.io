import { NOME_PACOTE, PESSOAS } from '../core/plano';
import { usePlano } from '../ui/plano';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import './equipe.css';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Field, Notice, PageHeader } from '../ui/ui';
import { convidar, MAX_EQUIPE, membros, NOME_PAPEL, normalizarEmail, PAPEIS_CONVITE, podeGerir, problemaNoEmail, remover, trocarPapel, type Equipe as DadosEquipe, type Resultado } from '../core/equipe';
import { suporteLigado, type Acesso, type Papel } from '../core/lojas';

const PLANO: Record<Acesso['plano'], { texto: string; tom: 'ok' | 'marca' | 'warn' | 'bad' }> = {
  teste: { texto: 'Em teste', tom: 'marca' },
  ativo: { texto: 'Ativa', tom: 'ok' },
  atrasado: { texto: 'Pagamento atrasado', tom: 'warn' },
  pausado: { texto: 'Pausada', tom: 'bad' },
};

export default function Equipe() {
  useDocumentTitle('Equipe');
  const { pacote, situacao } = usePlano();
  const { fase, email, loja, servico, recarregarLojas } = useNuvem();
  const { confirm } = useFeedback();
  const [acesso, setAcesso] = useState<Acesso | null>(loja);
  const [novo, setNovo] = useState('');
  const [papel, setPapel] = useState<Exclude<Papel, 'dono'>>('caixa');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  // avisos ficam dentro da página (o aviso flutuante cobria o formulário de convite)
  const [aviso, setAviso] = useState<{ texto: string; tom: 'ok' | 'bad' } | null>(null);

  // lê a equipe na hora (alguém pode ter mudado em outro aparelho)
  useEffect(() => {
    setAcesso(loja);
    if (!loja || !servico) return;
    let vivo = true;
    servico
      .lerAcesso(loja.id)
      .then((a) => vivo && a && setAcesso(a))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [loja, servico]);

  if (fase !== 'conectado' || !acesso) {
    return (
      <div className="page">
        <PageHeader titulo="Equipe" />
        <Empty icon="user" titulo="Entre na nuvem para ver a equipe">
          A equipe fica guardada na nuvem, junto com a loja. Toque em “Entrar na nuvem” no menu e escolha a loja.
        </Empty>
      </div>
    );
  }

  const gere = podeGerir(acesso, email);
  const lista = membros(acesso);
  const cheia = lista.length >= MAX_EQUIPE;
  const plano = PLANO[acesso.plano] ?? PLANO.teste;

  /** O dono liga ou desliga a entrada do suporte da Ominis na loja. */
  const mudarSuporte = async (ligado: boolean) => {
    if (!servico) return;
    if (!ligado) {
      const ok = await confirm({
        titulo: 'Desligar o suporte do Orbitei?',
        mensagem: <p>A equipe Orbitei deixa de entrar na loja e de ver os números de vendas. Se algo der errado, ela só consegue ajudar depois que você ligar de novo.</p>,
        confirmar: 'Desligar o suporte',
        perigo: true,
      });
      if (!ok) return;
    }
    setSalvando(true);
    try {
      await servico.mudarSuporte(acesso.id, ligado);
      setAcesso({ ...acesso, suporte: ligado });
      setAviso({ texto: ligado ? 'Suporte do Orbitei ligado.' : 'Suporte do Orbitei desligado.', tom: 'ok' });
    } catch {
      setAviso({ texto: 'Não foi possível mudar agora. Confira a internet e tente de novo.', tom: 'bad' });
    } finally {
      setSalvando(false);
    }
  };

  /** Manda o link para criar ou trocar a senha (o e-mail chega na caixa da própria pessoa). */
  const linkSenha = async (alvo: string) => {
    if (!servico) return;
    const ok = await confirm({
      titulo: alvo === email ? 'Trocar a sua senha?' : `Mandar link de senha para ${alvo}?`,
      mensagem: <p>Chega um e-mail em <strong>{alvo}</strong> com um link para criar uma senha nova. A senha antiga para de valer quando a nova for criada. Quem entra com o Google continua entrando pelo Google.</p>,
      confirmar: 'Mandar o link',
    });
    if (!ok) return;
    try {
      await servico.recuperarSenha(alvo);
      setAviso({ texto: `Link mandado para ${alvo}. Peça para olhar a caixa de entrada e o spam.`, tom: 'ok' });
    } catch {
      setAviso({ texto: 'Não foi possível mandar o link agora. Confira a internet e tente de novo.', tom: 'bad' });
    }
  };

  /** Aplica a mudança sobre a equipe mais nova da nuvem e grava. */
  const aplicar = async (mudar: (a: DadosEquipe) => Resultado, sucesso: string): Promise<boolean> => {
    if (!servico) return false;
    setSalvando(true);
    setAviso(null);
    try {
      const atual = (await servico.lerAcesso(acesso.id)) ?? acesso;
      const r = mudar(atual);
      if (!r.ok) {
        setAviso({ texto: r.erro, tom: 'bad' });
        return false;
      }
      await servico.salvarEquipe(acesso.id, r.valor.equipe, r.valor.papeis);
      setAcesso({ ...atual, ...r.valor });
      await recarregarLojas();
      setAviso({ texto: sucesso, tom: 'ok' });
      return true;
    } catch (e) {
      const negado = (e as { code?: string }).code === 'permission-denied';
      setAviso({ texto: negado ? 'Só o dono da loja pode mudar a equipe.' : 'Não foi possível salvar agora. Confira a internet e tente de novo.', tom: 'bad' });
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const enviarConvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const quem = normalizarEmail(novo);
    const p = problemaNoEmail(quem) || (acesso.equipe.includes(quem) ? `${quem} já está na equipe.` : '');
    if (p) return setErro(p);
    setErro('');
    if (await aplicar((a) => convidar(a, quem, papel), `${quem} entrou na equipe como ${NOME_PAPEL[papel].toLowerCase()}.`)) setNovo('');
  };

  const tirar = async (quem: string) => {
    const ok = await confirm({
      titulo: `Remover ${quem}?`,
      mensagem: <p>{quem} deixa de entrar na loja {acesso.nome}. Você pode convidar de novo depois.</p>,
      confirmar: `Remover ${quem}`,
      perigo: true,
    });
    if (ok) await aplicar((a) => remover(a, quem), `${quem} saiu da equipe.`);
  };

  return (
    <div className="page equipe">
      <PageHeader titulo="Equipe" subtitulo="Quem entra na loja e o que cada pessoa faz." />

      <section className="card" aria-labelledby="eq-loja">
        <div className="card-head">
          <h2 id="eq-loja">{acesso.nome}</h2>
          <span className={`chip chip-${plano.tom}`}>{plano.texto}</span>
        </div>
        <dl className="eq-dados">
          <div>
            <dt>Link da loja</dt>
            <dd>orbitei.com.br/{acesso.id}</dd>
          </div>
          <div>
            <dt>Seu papel</dt>
            <dd>{acesso.equipe.includes(email) ? NOME_PAPEL[lista.find((m) => m.email === email)?.papel ?? 'caixa'] : 'Equipe Orbitei'}</dd>
          </div>
        </dl>
      </section>

      <section className="card" aria-labelledby="eq-pessoas">
        <div className="card-head">
          <h2 id="eq-pessoas">Pessoas</h2>
          <span className="muted">
            {lista.length} de {MAX_EQUIPE}
          </span>
        </div>
        <div aria-live="polite" className="eq-aviso">
          {aviso && <Notice tone={aviso.tom}>{aviso.texto}</Notice>}
        </div>
        {!gere && <Notice tone="info">Só o dono da loja ({acesso.dono}) pode convidar, trocar o papel ou remover pessoas.</Notice>}
        <ul className="eq-lista">
          {lista.map((m) => (
            <li key={m.email} className="eq-pessoa">
              <div className="eq-quem">
                <strong>{m.email}</strong>
                {m.email === email && <span className="muted"> (você)</span>}
              </div>
              {gere && m.papel !== 'dono' ? (
                <div className="eq-acoes">
                  <label className="sr-only" htmlFor={`papel-${m.email}`}>
                    Papel de {m.email}
                  </label>
                  <select
                    id={`papel-${m.email}`}
                    value={m.papel}
                    disabled={salvando}
                    onChange={(e) => {
                      const p = e.target.value as Papel;
                      void aplicar((a) => trocarPapel(a, m.email, p), `${m.email} agora é ${NOME_PAPEL[p].toLowerCase()}.`);
                    }}
                  >
                    {PAPEIS_CONVITE.map((p) => (
                      <option key={p} value={p}>
                        {NOME_PAPEL[p]}
                      </option>
                    ))}
                  </select>
                  <Button variant="ghost" icon="send" onClick={() => void linkSenha(m.email)} aria-label={`Mandar link de senha para ${m.email}`}>
                    Link de senha
                  </Button>
                  <Button variant="ghost" icon="trash" disabled={salvando} onClick={() => tirar(m.email)} aria-label={`Remover ${m.email}`}>
                    Remover
                  </Button>
                </div>
              ) : (
                <div className="eq-acoes">
                  <span className={`chip ${m.papel === 'dono' ? 'chip-marca' : 'chip-neutral'}`}>{NOME_PAPEL[m.papel]}</span>
                  {m.email === email && (
                    <Button variant="ghost" icon="send" onClick={() => void linkSenha(m.email)}>
                      Trocar minha senha
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        <dl className="muted eq-nota eq-papeis">
          <dt>Dono</dt>
          <dd>Faz tudo, cuida da equipe e do nome da loja.</dd>
          <dt>Gerente</dt>
          <dd>Faz tudo na loja, menos cuidar da equipe.</dd>
          <dt>Caixa</dt>
          <dd>Vende no PDV, abre e fecha o caixa, cuida de clientes, fiado, pedidos e lista de compras, e marca produto que acabou ou chegou. Não vê custos nem margens e não muda produtos, preços, página da loja ou configurações.</dd>
        </dl>
      </section>

      <section className="card" aria-labelledby="eq-suporte">
        <h2 id="eq-suporte">Suporte do Orbitei</h2>
        <p className="muted">
          Precisa de ajuda? Ligue para a equipe do Orbitei entrar na sua loja e ver o que está acontecendo, inclusive pedidos e clientes. Depois é só desligar.
        </p>
        {acesso.dono === email ? (
          <label className="check eq-suporte">
            <input type="checkbox" checked={suporteLigado(acesso)} disabled={salvando} onChange={(e) => void mudarSuporte(e.target.checked)} />
            <span>{suporteLigado(acesso) ? 'Ligado: a equipe Orbitei pode entrar para ajudar' : 'Desligado: a equipe Orbitei não entra na loja nem vê os números'}</span>
          </label>
        ) : (
          <p>{suporteLigado(acesso) ? 'Ligado.' : 'Desligado pelo dono da loja.'} Só o dono muda isto.</p>
        )}
      </section>

      {gere && (
        <section className="card" aria-labelledby="eq-convite">
          <h2 id="eq-convite">Convidar pessoa</h2>
          {situacao.fase !== 'livre' && acesso.equipe.length >= PESSOAS[pacote] ? (
            <Notice tone="info">O plano {NOME_PACOTE[pacote]} tem até {PESSOAS[pacote]} {PESSOAS[pacote] === 1 ? 'pessoa' : 'pessoas'} na equipe. Para convidar mais, <Link to="/planos">veja os planos</Link>. Quem já está na equipe continua.</Notice>
          ) : cheia ? (
            <Notice tone="warn">A equipe já tem {MAX_EQUIPE} pessoas, o máximo. Remova alguém para convidar outra pessoa.</Notice>
          ) : (
            <form className="eq-form" onSubmit={enviarConvite} noValidate>
              <Field label="E-mail da pessoa" erro={erro} hint="Não enviamos e-mail: avise a pessoa para entrar no Orbitei com este mesmo e-mail.">
                {(id) => (
                  <input
                    id={id}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="nome@gmail.com"
                    value={novo}
                    onChange={(e) => {
                      setNovo(e.target.value);
                      if (erro) setErro('');
                    }}
                    onBlur={() => novo.trim() && setErro(problemaNoEmail(novo))}
                    aria-invalid={!!erro}
                  />
                )}
              </Field>
              <Field label="Papel">
                {(id) => (
                  <select id={id} value={papel} onChange={(e) => setPapel(e.target.value as Exclude<Papel, 'dono'>)}>
                    {PAPEIS_CONVITE.map((p) => (
                      <option key={p} value={p}>
                        {NOME_PAPEL[p]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Button type="submit" icon="plus" disabled={salvando}>
                Convidar
              </Button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
