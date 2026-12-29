import { Link } from 'react-router-dom';
import { FUNCOES, ajustesDe, funcoesLigadas, segmentoDe, type FuncaoId } from '../core/segmentos';
import { ondeFica } from '../core/acharTela';
import { menuDa } from '../core/menu';
import { emUso } from '../core/pecas';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { PageHeader } from '../ui/ui';

const GRUPOS: { titulo: string; ids: FuncaoId[] }[] = [
  { titulo: 'Para vender mais', ids: ['adicionais', 'kits', 'campanhas', 'posta', 'plataformas', 'orcamento'] },
  { titulo: 'Para controlar', ids: ['ficha', 'precificacao', 'contas', 'compras', 'lotes'] },
  { titulo: 'Para casos especiais', ids: ['balanca', 'etiquetas', 'automacao'] },
];

/** Funções da loja: liga e desliga as peças do sistema. Desligar só tira do menu: nada é apagado e o catálogo não muda. */
export default function Funcoes() {
  useDocumentTitle('Funções da loja');
  const { state, act } = useApp();
  const { loja } = useNuvem();
  const { confirm, toast } = useFeedback();
  const c = state.config;
  const ajustes = ajustesDe(loja?.funcoes) ?? {};
  const ligadas = funcoesLigadas(c.segmento, ajustes, !!c.mostrarTudo, c.pecas);
  const usos = emUso(state.lista.produtos, c, state.loja);
  const nomeKits = segmentoDe(c.segmento)?.kits;
  const comida = segmentoDe(c.segmento)?.grupo === 'Comida' || (!c.segmento && !!c.restaurante);
  const todas = menuDa('dono', new Set(FUNCOES.map((f) => f.id)), c.segmento, comida);
  const lugar = (rota: string) => ondeFica(todas, rota) ?? '';

  async function trocar(id: FuncaoId, nome: string, ligar: boolean) {
    const uso = usos[id];
    if (!ligar && uso) {
      const ok = await confirm({
        titulo: `Desligar ${nome}?`,
        confirmar: 'Desligar',
        mensagem: (
          <p>
            Sua loja já usa esta função: <strong>{uso}</strong>. Ela só sai do menu. Nada é apagado, o catálogo continua igual, e volta tudo quando ligar de novo.
          </p>
        ),
      });
      if (!ok) return;
    }
    act.config((x) => ({ ...x, pecas: { ...x.pecas, [id]: ligar } }));
    toast(ligar ? `${nome} apareceu no menu, em ${lugar(FUNCOES.find((f) => f.id === id)!.rota)}.` : `${nome} saiu do menu. Nada foi apagado.`);
  }
  return (
    <div className="page">
      <PageHeader titulo="Funções da loja" subtitulo="Ligue só o que você usa e deixe o menu curto. Desligar tira do menu, não apaga nada e não muda o catálogo do cliente." />
      <p className="muted">Sempre ligados: pedidos, vendas, produtos, clientes, relatórios e página da loja.</p>
      {GRUPOS.map((g) => (
        <section key={g.titulo} className="card" aria-label={g.titulo}>
          <h2>{g.titulo}</h2>
          <ul className="pecas">
            {g.ids.map((id) => {
              const base = FUNCOES.find((x) => x.id === id)!;
              const f = id === 'kits' && nomeKits ? { ...base, nome: nomeKits } : base;
              const on = ligadas.has(id);
              const presa = id in ajustes;
              return (
                <li key={id}>
                  <label>
                    <span>
                      <strong>{f.nome}</strong>
                      <small className="muted">{f.texto}. Fica em {lugar(f.rota)}.</small>
                      {usos[id] && <small className="pecas-uso">Em uso: {usos[id]}</small>}
                      {presa && <small className="muted">Definido pela equipe Orbitei. Fale com o suporte para mudar.</small>}
                    </span>
                    <input type="checkbox" role="switch" className="liga" checked={on} disabled={presa} onChange={(e) => void trocar(id, f.nome, e.target.checked)} />
                  </label>
                  {on && (
                    <Link to={f.rota} aria-label={`Abrir ${f.nome}`}>
                      Abrir
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
