import { useEffect, useRef, useState } from 'react';
import { suporteLigado, type Acesso } from '../core/lojas';
import { Button, Field, Modal } from '../ui/ui';
import { Icon } from '../ui/icons';
import { siteDoOrbitei, useLogosLojas } from './logosLojas';
import './entrar.css';

const SITE = siteDoOrbitei();
const PLANO: Record<Acesso['plano'], string> = { teste: 'Em teste', ativo: 'Ativa', atrasado: 'Pagamento atrasado', pausado: 'Pausada' };

/** Enquanto digita: só letras minúsculas, números e hífen (o hífen fica, mesmo no fim). O acabamento vem no blur/envio. */
export function linkDigitando(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 30);
}

/** Depois de entrar: escolher em qual loja trabalhar, ou cadastrar a primeira. */
export function EscolherLoja(p: {
  aberto: boolean;
  cadastro: boolean;
  lojas: Acesso[];
  email: string;
  /** nome da conta Google (pode vir vazio) */
  nome?: string;
  ominis: boolean;
  /** loja aberta agora ('' se nenhuma) */
  aberta?: string;
  /** logo da loja aberta (a de Minha loja) */
  logoAberta?: string | null;
  abrir: (a: Acesso) => void;
  novaLoja: () => void;
  voltar?: () => void;
  /** fecha a lista e continua na loja aberta (só quando já há uma) */
  cancelar?: () => void;
  cadastrar: (nome: string, link: string) => Promise<string>;
  sugerirLink: (nome: string) => string;
  sair: () => void;
  /** veio pela porta de uma loja ({loja}/painel) em que esta conta não está na equipe */
  aviso?: string;
  /** só a Ominis: vai para o painel da Ominis */
  abrirPainel?: () => void;
}) {
  const logos = useLogosLojas(p.lojas.filter((l) => l.id !== p.aberta).map((l) => l.id), p.aberto && !p.cadastro);
  const [nome, setNome] = useState('');
  const [link, setLink] = useState('');
  const [mexeuLink, setMexeuLink] = useState(false);
  const [erro, setErro] = useState('');
  const [avisoSup, setAvisoSup] = useState('');
  const [aceitou, setAceitou] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // a lista de lojas abre com o foco na primeira loja (e não no X de fechar)
  const primeira = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (p.aberto && !p.cadastro) primeira.current?.focus();
  }, [p.aberto, p.cadastro]);

  useEffect(() => {
    if (!p.cadastro) return;
    // cada cadastro começa do zero (não reaproveita o nome e o link da loja anterior)
    setNome('');
    setLink('');
    setMexeuLink(false);
    setErro('');
    setTentou(false);
    setAceitou(false);
  }, [p.cadastro]);

  const mudarNome = (v: string) => {
    setNome(v);
    if (!mexeuLink) setLink(p.sugerirLink(v));
    setErro('');
  };
  const mudarLink = (v: string) => {
    setMexeuLink(true);
    setLink(linkDigitando(v));
    setErro('');
  };

  const criar = async () => {
    setTentou(true);
    if (!nome.trim() || !aceitou) return;
    const final = p.sugerirLink(link || nome);
    setLink(final);
    setEnviando(true);
    try {
      setErro(await p.cadastrar(nome.trim(), final));
    } catch {
      setErro('Não foi possível cadastrar agora. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  const quem = p.nome ? `${p.nome} (${p.email})` : p.email;
  const fechar = p.cancelar ?? p.sair;

  if (p.cadastro) {
    return (
      <Modal
        open={p.aberto}
        title="Cadastrar sua loja"
        onClose={p.voltar ?? p.sair}
        footer={
          <>
            <Button variant="secondary" onClick={p.voltar ?? p.sair}>
              {p.voltar ? 'Voltar' : 'Cancelar'}
            </Button>
            <Button onClick={criar} disabled={enviando}>
              {enviando ? 'Cadastrando…' : 'Cadastrar loja'}
            </Button>
          </>
        }
      >
      {p.aviso && (
        <p role="alert" className="notice notice-warn">
          {p.aviso}
        </p>
      )}
        <p className="muted">Entrando como {quem}. Você será o dono da loja e poderá chamar sua equipe depois.</p>
        <Field label="Nome da loja" erro={tentou && !nome.trim() ? 'Escreva o nome da loja.' : null}>
          {(id) => <input id={id} value={nome} maxLength={60} autoFocus onChange={(e) => mudarNome(e.target.value)} placeholder="Ex.: JottaV Burguer" />}
        </Field>
        <Field className="campo-link" label="Link da loja" erro={erro || null} hint={<>Seus clientes vão abrir: <strong>{SITE + (link || 'sualoja')}</strong></>}>
          {(id) => <input id={id} value={link} maxLength={30} onChange={(e) => mudarLink(e.target.value)} onBlur={() => link && setLink(p.sugerirLink(link))} placeholder="sualoja" inputMode="url" autoCapitalize="none" spellCheck={false} />}
        </Field>
        <label className="check termos-aceite">
          <input type="checkbox" checked={aceitou} onChange={(e) => setAceitou(e.target.checked)} aria-invalid={tentou && !aceitou} />
          <span>
            Li e aceito os{' '}
            <a href={`${import.meta.env.BASE_URL}termos/`} target="_blank" rel="noreferrer">
              Termos de uso
            </a>{' '}
            e a{' '}
            <a href={`${import.meta.env.BASE_URL}privacidade/`} target="_blank" rel="noreferrer">
              Política de privacidade
            </a>{' '}
            do Orbitei.
          </span>
        </label>
        {tentou && !aceitou && (
          <p role="alert" className="field-error">
            Para cadastrar a loja, marque que leu e aceita os termos.
          </p>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open={p.aberto}
      title={p.ominis ? 'Lojas do Orbitei' : 'Suas lojas'}
      onClose={fechar}
      wide={p.ominis}
      footer={
        <Button variant="secondary" onClick={fechar}>
          {p.cancelar ? 'Continuar na loja aberta' : 'Sair'}
        </Button>
      }
    >
      {p.aviso && (
        <p role="alert" className="notice notice-warn">
          {p.aviso}
        </p>
      )}
      <p className="muted lojas-quem">
        {p.ominis ? 'Você está na equipe Orbitei: vê todas as lojas e entra em qualquer uma.' : <>Conta: <strong>{quem}</strong></>}{' '}
        <button type="button" className="link-btn" onClick={p.sair}>
          Sair e entrar com outra conta
        </button>
      </p>
      {p.abrirPainel && (
        <Button icon="chart" onClick={p.abrirPainel}>
          Abrir a administração do Orbitei
        </Button>
      )}
      {avisoSup && <p role="alert" className="field-error">{avisoSup}</p>}
      <ul className="lista-lojas lojas-cartoes">
        {[...p.lojas].sort((a, b) => Number(b.id === p.aberta) - Number(a.id === p.aberta)).map((l, i) => {
          const atual = l.id === p.aberta;
          const logo = atual ? p.logoAberta : logos.get(l.id);
          return (
            <li key={l.id}>
              <button ref={i === 0 ? primeira : undefined} type="button" className={`loja-cartao ${atual ? 'atual' : ''}`} onClick={() => (p.ominis && !suporteLigado(l) && !l.equipe.includes(p.email) ? setAvisoSup(`${l.nome} desligou o acesso do suporte do Orbitei. Peça ao dono para ligar em Equipe.`) : p.abrir(l))} aria-current={atual ? 'true' : undefined}>
                {logo ? (
                  <img className="loja-cartao-logo" src={logo} alt="" />
                ) : (
                  <span className="loja-cartao-logo loja-cartao-ini" aria-hidden="true">
                    {(l.nome.trim()[0] ?? 'L').toUpperCase()}
                  </span>
                )}
                <span className="loja-cartao-tx">
                  <span className="loja-cartao-nome">{l.nome}</span>
                  <span className="loja-cartao-link">{SITE + l.id}</span>
                  {p.ominis && <span className="loja-cartao-link">{PLANO[l.plano] ?? l.plano} · dono: {l.dono}</span>}
                </span>
                {atual ? (
                  <span className="loja-cartao-selo">
                    <Icon name="check" size={14} /> Aberta agora
                  </span>
                ) : (
                  <span className="loja-cartao-ir" aria-hidden="true">
                    <Icon name="chevron" size={18} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" className="loja-cartao loja-cartao-nova" onClick={p.novaLoja}>
            <span className="loja-cartao-logo loja-cartao-mais" aria-hidden="true">
              <Icon name="plus" size={20} />
            </span>
            <span className="loja-cartao-tx">
              <span className="loja-cartao-nome">Cadastrar outra loja</span>
              <span className="loja-cartao-link">Cada loja tem catálogo, estoque e equipe próprios</span>
            </span>
          </button>
        </li>
      </ul>
    </Modal>
  );
}
