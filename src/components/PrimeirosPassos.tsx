import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/icons';
import { primeirosPassos, type Passo } from '../core/primeirosPassos';
import { passosParaVender } from '../core/lojaNova';
import { useEscolherSegmento } from './EscolherSegmento';
import { linkCardapio } from '../core/vitrine';
import { LOJA_ID } from '../core/lojaAtual';

const chave = (k: string) => `orbitei-passos-${LOJA_ID || 'aparelho'}-${k}`;
const ler = (k: string) => {
  try {
    return localStorage.getItem(chave(k)) === '1';
  } catch {
    return false;
  }
};
const marcar = (k: string) => {
  try {
    localStorage.setItem(chave(k), '1');
  } catch {
    /* sem armazenamento */
  }
};

/** Compartilha (celular) ou copia (computador) o link do cardápio. true = foi; false = a pessoa desistiu. */
function useMandarLink(): () => Promise<boolean> {
  const { state } = useApp();
  const { toast } = useFeedback();
  return async () => {
    const link = linkCardapio(typeof window !== 'undefined' ? window.location.href : '', 'instagram');
    try {
      if (navigator.share) await navigator.share({ title: state.loja.nomeFantasia || 'Nosso cardápio', text: `Faça seu pedido pelo nosso cardápio: ${link}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copiado. Cole na bio do Instagram e no status do WhatsApp.');
      }
      marcar('compartilhou');
      return true;
    } catch {
      return false;
    }
  };
}

const RAMOS = [['hamburgueria', 'Lanches'], ['acai', 'Açaí e sorvete'], ['marmitaria', 'Marmita e almoço'], ['pizzaria', 'Pizza'], ['sushi', 'Sushi'], ['padaria', 'Pães e bolos']];
const ACAO: Partial<Record<Passo['id'], { titulo: string; botao: string; texto?: string }>> = {
  produtos: { titulo: 'Ponha os produtos', botao: 'Trazer meu cardápio' },
  whatsapp: { titulo: 'Diga para qual WhatsApp vai o pedido', botao: 'Pôr o WhatsApp', texto: 'O número da loja, com DDD.' },
  horarios: { titulo: 'Diga os horários', botao: 'Pôr os horários' },
  compartilhar: { titulo: 'Compartilhe o link', botao: 'Compartilhar' },
  logo: { titulo: 'Logo', botao: '' },
  fotos: { titulo: 'Fotos', botao: '' },
  pix: { titulo: 'Pix', botao: '' },
};

/** Loja que ainda não vendeu: primeiro o ramo; depois quatro passos, com um botão de cada vez; no fim, o convite para o pedido de teste. */
export function PassosDaLojaNova() {
  const { state } = useApp();
  const escolher = useEscolherSegmento();
  const mandarLink = useMandarLink();
  const [compartilhou, setCompartilhou] = useState(() => ler('compartilhou'));
  const { vender, depois, proximo, faltam } = passosParaVender(primeirosPassos(state.loja, state.lista.produtos, state.config, compartilhou));
  const compartilhar = () => void mandarLink().then((foi) => foi && setCompartilhou(true));
  const faltaDepois = depois.filter((p) => !p.feito);

  if (!state.config.segmento)
    return (
      <section className="card nova" aria-labelledby="nova-t">
        <h2 id="nova-t">O que você vende?</h2>
        <p>O cardápio e o menu se arrumam para isso. Dá para trocar depois.</p>
        <div className="nova-ramos">
          {RAMOS.map(([id, nome]) => (
            <button key={id} type="button" onClick={() => escolher(id)}>
              {nome}
            </button>
          ))}
          <Link to="/loja">Outra coisa</Link>
        </div>
      </section>
    );

  return (
    <section className="card nova" aria-labelledby="nova-t">
      <h2 id="nova-t">{faltam ? `${faltam === 1 ? 'Falta 1 passo' : `Faltam ${faltam} passos`} para vender pelo link` : 'Sua loja está pronta para vender'}</h2>
      <p>{faltam ? 'Faça um de cada vez.' : 'Faça um pedido de teste, como se fosse um cliente. Ele chega em Pedidos.'}</p>
      {faltam > 0 ? (
        <ol>
          {vender.map((p, k) => {
            const a = ACAO[p.id]!;
            const agora = p === proximo;
            const comecou = p.id === 'produtos' && p.to === '/produtos';
            return (
              <li key={p.id} className={p.feito ? 'feito' : agora ? 'agora' : ''} aria-current={agora ? 'step' : undefined}>
                <span className="nova-n" aria-hidden="true">{p.feito ? <Icon name="check" size={18} /> : k + 1}</span>
                <span className="nova-texto">
                  {p.feito || agora || p.id === 'compartilhar' ? <strong>{a.titulo}</strong> : <Link to={p.to}>{a.titulo}</Link>}
                  {p.feito && <span className="sr-only">: feito</span>}
                  {agora && <span>{p.id === 'produtos' ? (comecou ? `${p.texto.replace('.', '')} prontos.` : 'Por foto, PDF ou lista.') : (a.texto ?? p.texto)}</span>}
                </span>
                {agora && (
                  <span className="nova-acoes">
                    {p.id === 'compartilhar' ? (
                      <button type="button" className="nova-bt" onClick={compartilhar}>{a.botao}</button>
                    ) : (
                      <Link to={p.to} className="nova-bt">{comecou ? 'Continuar' : a.botao}</Link>
                    )}
                    {p.id === 'produtos' && !comecou && <Link to="/produtos">Cadastrar na mão</Link>}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="nova-acoes">
          <a className="nova-bt" href={linkCardapio(window.location.href)} target="_blank" rel="noopener noreferrer">Abrir o meu cardápio</a>
          <button type="button" className="link-btn" onClick={compartilhar}>Compartilhar o link</button>
        </p>
      )}
      {faltaDepois.length > 0 && (
        <p className="nova-depois">
          Depois, se quiser:{' '}
          {faltaDepois.map((p) => (
            <Link key={p.id} to={p.to}>{ACAO[p.id]!.titulo}</Link>
          ))}
        </p>
      )}
    </section>
  );
}

/** Lista de primeiros passos na tela de início (some quando tudo está feito ou a pessoa esconde). */
export function PrimeirosPassos({ curto = false }: { curto?: boolean }) {
  const { state } = useApp();
  const [compartilhou, setCompartilhou] = useState(() => ler('compartilhou'));
  const [escondido, setEscondido] = useState(() => ler('escondido'));
  const passos = primeirosPassos(state.loja, state.lista.produtos, state.config, compartilhou);
  const feitos = passos.filter((p) => p.feito).length;
  const mandarLink = useMandarLink();
  if (escondido || feitos === passos.length) return null;
  const compartilhar = () => void mandarLink().then((foi) => foi && setCompartilhou(true));

  // loja que já vende: só o que falta, numa linha
  if (curto) {
    const faltam = passos.filter((p) => !p.feito);
    return (
      <section className="passos-curto" aria-label="Primeiros passos">
        <p>
          <strong>{faltam.length === 1 ? 'Falta 1 passo' : `Faltam ${faltam.length} passos`}</strong> para completar a loja
        </p>
        {faltam.slice(0, 3).map((p) =>
          p.id === 'compartilhar' ? (
            <button key={p.id} type="button" className="btn btn-secondary" onClick={compartilhar}>
              {p.titulo}
            </button>
          ) : (
            <Link key={p.id} to={p.to} className="btn btn-secondary">
              {p.titulo}
            </Link>
          ),
        )}
        <button type="button" className="link-btn" onClick={() => (marcar('escondido'), setEscondido(true))}>
          Esconder
        </button>
      </section>
    );
  }

  return (
    <section className="card passos" aria-labelledby="passos-t">
      <div className="passos-topo">
        <div>
          <h2 id="passos-t">Primeiros passos</h2>
          <p className="muted">
            {feitos} de {passos.length} feitos. Com tudo pronto, a loja já vende pelo link.
          </p>
        </div>
        <button type="button" className="link-btn" onClick={() => (marcar('escondido'), setEscondido(true))}>
          Esconder
        </button>
      </div>
      <div className="passos-barra" role="progressbar" aria-valuemin={0} aria-valuemax={passos.length} aria-valuenow={feitos} aria-label="Primeiros passos feitos">
        <span style={{ width: `${(feitos / passos.length) * 100}%` }} />
      </div>
      <ol className="passos-lista">
        {passos.map((p) => (
          <li key={p.id} className={p.feito ? 'feito' : ''}>
            <span className="passos-marca" aria-hidden="true">
              {p.feito ? <Icon name="check" size={16} /> : null}
            </span>
            <span className="passos-texto">
              <strong>{p.titulo}</strong>
              <small>{p.feito ? 'Feito.' : p.texto}</small>
            </span>
            {!p.feito &&
              (p.id === 'compartilhar' ? (
                <button type="button" className="btn btn-secondary passos-ir" onClick={compartilhar}>
                  Compartilhar
                </button>
              ) : (
                <Link to={p.to} className="btn btn-secondary passos-ir">
                  Fazer agora
                </Link>
              ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
