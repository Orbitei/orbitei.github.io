import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fazerAgora, filaDaCozinha, type PedidoCozinha } from '../core/cozinha';
import { vitrineDe } from '../core/vitrine';
import { usePedidos } from '../nuvem/PedidosProvider';
import { useApp } from '../state/store';
import { bip, ligarSom, somLigado } from '../ui/bip';
import { useDocumentTitle } from '../ui/feedback';
import { Modal } from '../ui/ui';
import './cozinha.css';

const RISCOS = 'orbitei-cozinha-feitos';
const lerRiscos = (): Set<string> => {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(RISCOS) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};

/** Tela cheia para tablet, TV ou celular na cozinha. */
export default function Cozinha() {
  useDocumentTitle('Cozinha');
  const { pedidos, ativo, prontoCozinha } = usePedidos();
  const { state } = useApp();
  const [agora, setAgora] = useState(Date.now());
  const [feitos, setFeitos] = useState(lerRiscos);
  const [som, setSom] = useState(somLigado);
  const [ultimo, setUltimo] = useState<PedidoCozinha | null>(null);
  const [verProntos, setVerProntos] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setAgora(Date.now()), [pedidos]);
  // a tela não apaga enquanto a cozinha está aberta
  useEffect(() => {
    let trava: { release: () => Promise<void> } | null = null;
    const pedir = () => {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (document.visibilityState === 'visible') void wl?.request('screen').then((x) => (trava = x)).catch(() => undefined);
    };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => {
      document.removeEventListener('visibilitychange', pedir);
      void trava?.release().catch(() => undefined);
    };
  }, []);
  useEffect(() => {
    if (!ultimo) return;
    const t = setTimeout(() => setUltimo(null), 8000);
    return () => clearTimeout(t);
  }, [ultimo]);

  const { fila, prontos, esquecidos } = filaDaCozinha(pedidos, agora, vitrineDe(state.loja).horarios);
  const soma = fazerAgora(fila, feitos);
  // só o pedido que chegou com a tela aberta pisca
  const vistos = useRef<Set<string> | null>(null);
  const [chegaram, setChegaram] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!ativo || !pedidos.length) return;
    const v = vistos.current;
    if (v) setChegaram(new Set(pedidos.filter((p) => !v.has(p.id)).map((p) => p.id)));
    vistos.current = new Set(pedidos.map((p) => p.id));
  }, [pedidos, ativo]);

  function riscar(k: string) {
    const n = new Set(feitos);
    if (!n.delete(k)) n.add(k);
    setFeitos(n);
    try {
      sessionStorage.setItem(RISCOS, JSON.stringify([...n].slice(-300)));
    } catch {
      /* sem espaço: o risco vale até recarregar */
    }
  }
  function pronto(p: PedidoCozinha) {
    prontoCozinha(p.id, true);
    setUltimo(p);
  }
  function voltar(p: PedidoCozinha) {
    prontoCozinha(p.id, false);
    setUltimo(null);
  }

  return (
    <main className="cz">
      <div className="cz-barra">
        <h1>{fila.length === 1 ? '1 pedido na cozinha' : `${fila.length} pedidos na cozinha`}</h1>
        <button type="button" aria-pressed={som} onClick={() => { ligarSom(!som); setSom(!som); if (!som) bip(); }}>
          {som ? 'Som ligado' : 'Som desligado'}
        </button>
        <button type="button" onClick={() => setVerProntos(true)}>Prontos: {prontos.length}</button>
        <Link to="/pedidos">Sair</Link>
        <span className="cz-hora">{new Date(agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      {soma.length > 0 && (
        <aside className="cz-lado">
          <h2>Fazer agora</h2>
          <p>Soma dos pedidos abertos</p>
          <ul>
            {soma.map((x) => (
              <li key={x.nome}>
                <b>{x.n}</b>
                <span>{x.nome}</span>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <section className={`cz-pedidos${soma.length ? '' : ' so'}`} aria-live="polite">
        {fila.map((p) => (
          <article key={p.id} className={`cz-ped ${p.tempo}${chegaram.has(p.id) ? ' novo' : ''}`}>
            <header>
              <h3>{p.nome}</h3>
              <div className="cz-t">
                {p.min < 100 ? `${p.min} min` : `${Math.floor(p.min / 60)} h`}
                {p.tempo !== 'ok' && <small>{p.tempo === 'atraso' ? 'Atrasado' : 'Atenção'}</small>}
              </div>
              <span className="cz-tipo">{p.tipo}</span>
            </header>
            <ul>
              {p.itens.map((i, k) => (
                <li key={k}>
                  <button type="button" aria-pressed={feitos.has(`${p.id}:${k}`)} onClick={() => riscar(`${p.id}:${k}`)}>
                    <b className={i.n ? '' : 'peso'}>{i.qtd}</b>
                    <span>
                      <span className="cz-n">{i.nome}</span>
                      {i.mais && <span className="cz-mais">+ {i.mais}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {p.recado && <p className="cz-rec">{p.recado}</p>}
            <button type="button" className="cz-ok" aria-label={`Pronto: pedido de ${p.nome}`} onClick={() => pronto(p)}>
              Pronto
            </button>
          </article>
        ))}
        {!fila.length && (
          <div className="cz-vazio">
            <h3>{ativo ? 'Tudo pronto' : 'Conectando…'}</h3>
            <p>{ativo ? `O próximo pedido do cardápio aparece aqui${som ? ', com um bip' : ''}.` : 'Os pedidos chegam pela internet. Confira a conexão.'}</p>
          </div>
        )}
        {esquecidos > 0 && (
          <p className="cz-velhos">
            {esquecidos === 1 ? '1 pedido antigo ainda está' : `${esquecidos} pedidos antigos ainda estão`} em Novos. <Link to="/pedidos">Ver em Pedidos</Link>
          </p>
        )}
      </section>
      {ultimo && (
        <div className="cz-desf" role="status">
          <span>{ultimo.nome} está pronto</span>
          <button type="button" onClick={() => voltar(ultimo)}>Desfazer</button>
        </div>
      )}
      <Modal open={verProntos} title="Prontos, esperando sair" onClose={() => setVerProntos(false)}>
        {prontos.length ? (
          <ul className="cz-prontos">
            {prontos.map((p) => (
              <li key={p.id}>
                <span>
                  <b>{p.nome}</b> {p.tipo.toLowerCase()}
                </span>
                <button type="button" className="btn btn-secondary" onClick={() => voltar(p)}>Voltar para a cozinha</button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nenhum pedido pronto agora.</p>
        )}
      </Modal>
    </main>
  );
}
