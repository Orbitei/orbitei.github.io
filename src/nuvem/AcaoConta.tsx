import { useEffect, useState, type FormEvent } from 'react';
import { Campo, LOGO } from './Entrar';
import './entrar.css';

type Servico = {
  codigoDaSenha: (c: string) => Promise<string>;
  gravarSenhaNova: (c: string, s: string) => Promise<void>;
  aplicarCodigo: (c: string) => Promise<void>;
};
const carregar = async (): Promise<Servico> =>
  (import.meta.env.VITE_NUVEM_FALSA ? await import('./servicoFalso') : await import('./servico')) as unknown as Servico;

/** Volta para o sistema sem o código na barra de endereço. */
const voltar = () => location.replace(`${location.origin}${location.pathname}`);

const MSG_LINK = 'Este link já foi usado ou venceu. Peça um link novo na tela de entrada, em "Esqueci a senha".';

/**
 * Tela dos links que o Firebase manda por e-mail (o modelo de e-mail aponta para o próprio sistema):
 * criar senha nova (com confirmação) e confirmar e-mail.
 */
export default function AcaoConta({ modo, codigo }: { modo: string; codigo: string }) {
  const [email, setEmail] = useState('');
  const [fase, setFase] = useState<'lendo' | 'form' | 'feito' | 'erro'>('lendo');
  const [erro, setErro] = useState('');
  const [senha, setSenha] = useState('');
  const [conf, setConf] = useState('');
  const [ver, setVer] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    void carregar().then(async (s) => {
      try {
        if (modo === 'resetPassword') {
          const e = await s.codigoDaSenha(codigo);
          if (vivo) {
            setEmail(e);
            setFase('form');
          }
        } else {
          await s.aplicarCodigo(codigo);
          if (vivo) setFase('feito');
        }
      } catch {
        if (vivo) {
          setErro(MSG_LINK);
          setFase('erro');
        }
      }
    });
    return () => {
      vivo = false;
    };
  }, [modo, codigo]);

  const erroSenha = senha.length < 8 ? 'Use pelo menos 8 caracteres.' : '';
  const erroConf = conf !== senha ? 'As duas senhas não são iguais.' : '';

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (erroSenha || erroConf) return;
    setEnviando(true);
    setErro('');
    try {
      await (await carregar()).gravarSenhaNova(codigo, senha);
      setFase('feito');
    } catch (x) {
      const c = (x as { code?: string }).code ?? '';
      setErro(c === 'auth/weak-password' ? 'Senha fraca. Misture letras e números, com pelo menos 8 caracteres.' : MSG_LINK);
    } finally {
      setEnviando(false);
    }
  }

  const mostrar = (
    <button type="button" className="entrar-ver" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
      {ver ? 'Esconder' : 'Mostrar'}
    </button>
  );
  const titulo = modo === 'resetPassword' ? (fase === 'feito' ? 'Senha trocada' : 'Criar senha nova') : 'E-mail confirmado';

  return (
    <div className="entrar">
      <section className="entrar-marca" aria-label="Orbitei">
        <img src={LOGO} alt="Orbitei" className="entrar-logo" />
        <div className="entrar-chamada">
          <h1>Sua loja em órbita.</h1>
          <p>Catálogo, pedidos e vendas da sua loja num lugar só.</p>
        </div>
        <span className="entrar-assina">Um sistema Orbitei</span>
      </section>
      <main className="entrar-lado">
        <div className="entrar-caixa">
          <h2>{fase === 'erro' ? 'Link inválido' : titulo}</h2>
          {fase === 'lendo' && <p className="entrar-dica" aria-busy="true">Conferindo o link…</p>}
          {fase === 'erro' && (
            <>
              <p role="alert" className="entrar-erro">
                {erro}
              </p>
              <button type="button" className="entrar-principal" onClick={voltar}>
                Ir para a entrada
              </button>
            </>
          )}
          {fase === 'form' && (
            <form className="entrar-form" onSubmit={gravar} noValidate>
              <p className="entrar-dica">
                Conta: <strong>{email}</strong>
              </p>
              <Campo rotulo="Senha nova" tipo={ver ? 'text' : 'password'} valor={senha} mudar={setSenha} erro={tentou ? erroSenha : ''} auto="new-password" dica="Pelo menos 8 caracteres." foco extra={mostrar} />
              <Campo rotulo="Confirmar senha nova" tipo={ver ? 'text' : 'password'} valor={conf} mudar={setConf} erro={tentou ? erroConf : ''} auto="new-password" />
              {erro && (
                <p role="alert" className="entrar-erro">
                  {erro}
                </p>
              )}
              <button type="submit" className="entrar-principal" disabled={enviando} aria-busy={enviando}>
                {enviando ? 'Gravando…' : 'Gravar senha nova'}
              </button>
            </form>
          )}
          {fase === 'feito' && (
            <>
              <p role="status" className="entrar-ok">
                {modo === 'resetPassword' ? 'Pronto. Agora entre com o seu e-mail e a senha nova.' : 'Pronto. Seu e-mail está confirmado.'}
              </p>
              <button type="button" className="entrar-principal" onClick={voltar}>
                Entrar no Orbitei
              </button>
            </>
          )}
        </div>
        <p className="entrar-rodape">Um sistema Orbitei</p>
      </main>
    </div>
  );
}
