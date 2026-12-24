import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../state/store';
import { useFeedback, useDocumentTitle } from '../ui/feedback';
import { Icon } from '../ui/icons';
import Entrada from './Entrada';
import { Avisos } from '../components/Avisos';
import { PrimeirosPassos } from '../components/PrimeirosPassos';
import { MarcaDaLoja, nomeDaLoja } from '../components/MarcaDaLoja';
import { nomeDe, useNuvem } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { pode, type Acao } from '../core/permissoes';
import { resumoDoDia, saudacao } from '../core/marcaLoja';
import { diaLocal, resumoVendas } from '../core/vendas';
import { formatBRL } from '../core/money';
import { foraPorEstoque } from '../core/vitrine';

const ATALHOS: { to: string; titulo: string; texto: string; icon: string; acao?: Acao }[] = [
  { to: '/vendas', titulo: 'Vender no PDV', texto: 'Registrar uma venda no balcão', icon: 'cart' },
  { to: '/pedidos', titulo: 'Pedidos', texto: 'Pedidos que chegaram pelo catálogo', icon: 'sacola' },
  { to: '/produtos', titulo: 'Produtos', texto: 'Preços, estoque e fotos', icon: 'box' },
  { to: '/pagina', titulo: 'Página da loja', texto: 'O catálogo que seus clientes abrem', icon: 'pagina', acao: 'loja' },
];

/** Início da loja: quem está usando, a loja, o resumo do dia e os atalhos do dia a dia. */
export default function Home() {
  useDocumentTitle('Início');
  const { state, act } = useApp();
  const { confirm } = useFeedback();
  const nav = useNavigate();
  const nuvem = useNuvem();
  const { novos } = usePedidos();
  const naNuvem = nuvem.fase === 'conectado';
  const papel = nuvem.papel;
  const total = state.lista.produtos.length;
  const nomeLoja = nomeDaLoja(state.loja, naNuvem ? nuvem.loja?.nome : undefined);
  const pessoa = naNuvem ? nomeDe(nuvem.email, nuvem.nome) : '';
  const hoje = diaLocal(new Date());
  const r = resumoDoDia(state.config.vendas, state.lista.produtos, novos, hoje);
  // lucro só para quem vê custos (o caixa nunca vê)
  const lucro = pode(papel, 'custos') && r.vendas ? resumoVendas((state.config.vendas ?? []).filter((v) => diaLocal(v.quando) === hoje)) : null;
  const atalhos = ATALHOS.filter((a) => !a.acao || pode(papel, a.acao));
  const cadastra = pode(papel, 'produtos');
  const escondidos = pode(papel, 'loja') ? foraPorEstoque(state.lista, state.loja) : [];

  async function novaLista() {
    if (naNuvem && total > 0) {
      const ok = await confirm({
        titulo: 'Apagar a lista da nuvem?',
        mensagem: (
          <>
            <p>
              A loja está na nuvem: começar uma lista nova <strong>apaga os {total} produtos</strong> em todos os aparelhos da equipe, e o catálogo do cliente fica vazio.
            </p>
            <p className="muted">Se quiser guardar uma cópia, salve em Excel antes. Dados da loja, custos, taxas e vendas continuam.</p>
          </>
        ),
        confirmar: 'Apagar e começar nova',
        perigo: true,
      });
      if (!ok) return;
    } else if (state.sujo && total > 0) {
      const ok = await confirm({
        titulo: 'Começar uma lista nova?',
        mensagem: (
          <>
            <p>
              A lista atual (<strong>{state.lista.nome}</strong>, {total} produtos) tem alterações que ainda não foram salvas em Excel. Ao começar uma lista nova elas serão descartadas.
            </p>
            <p className="muted">Seus dados da loja, custos, taxas e margens continuam como estão.</p>
          </>
        ),
        confirmar: 'Descartar e começar nova',
        perigo: true,
      });
      if (!ok) return;
    }
    act.novaLista();
    nav('/produtos');
  }

  return (
    <div className="page home inicio-loja">
      <header className="inicio-topo">
        <MarcaDaLoja loja={state.loja} nome={nomeLoja} tamanho="grande" />
        <h1>
          {saudacao(new Date().getHours())}
          {pessoa ? `, ${pessoa}` : ''}
        </h1>
      </header>

      {escondidos.length > 0 && (
        <p className="notice notice-warn inicio-aviso-estoque" role="status">
          <strong>
            {escondidos.length} produto{escondidos.length === 1 ? ' está' : 's estão'} fora do catálogo
          </strong>{' '}
          porque o estoque está zerado no sistema (ex.: {escondidos.slice(0, 3).map((p) => p.nome).join(', ')}). Se tem na prateleira, lance a compra ou mostre mesmo assim.{' '}
          <Link to="/pagina">Ver quais</Link>
        </p>
      )}

      {pode(papel, 'loja') && <PrimeirosPassos />}

      {total === 0 ? (
        <section className="card inicio-vazio" aria-labelledby="inicio-vazio-t">
          <div className="empty-icon">
            <Icon name="box" size={28} />
          </div>
          <div>
            <h2 id="inicio-vazio-t">{cadastra ? 'Cadastre seus primeiros produtos' : 'A loja ainda não tem produtos'}</h2>
            <p className="muted">
              {cadastra
                ? 'Com os produtos cadastrados você já vende no PDV e publica o catálogo da loja. Cadastre na mão ou traga de uma planilha.'
                : 'Quando o dono da loja cadastrar os produtos, eles aparecem aqui e no PDV.'}
            </p>
            {cadastra && (
              <div className="inicio-vazio-acoes">
                <Link to="/produtos" className="btn btn-primary">
                  <Icon name="plus" /> Cadastrar produtos
                </Link>
                {pode(papel, 'importar') && (
                  <Link to="/importar" className="btn btn-secondary">
                    <Icon name="upload" /> Importar planilha
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section aria-labelledby="inicio-hoje">
          <h2 id="inicio-hoje" className="inicio-sub">
            Hoje
          </h2>
          <dl className="kpis inicio-kpis">
            <div className="kpi">
              <dt>Vendas de hoje</dt>
              <dd>{formatBRL(r.total)}</dd>
              <small>
                {r.vendas === 0 ? 'Nenhuma venda ainda' : `${r.vendas} venda${r.vendas === 1 ? '' : 's'}`}
                {lucro != null && (lucro.semCusto > 0 ? ` · lucro parcial ${formatBRL(lucro.lucroBruto)} (há produto sem custo)` : ` · lucro estimado ${formatBRL(lucro.lucroBruto)}`)}
              </small>
            </div>
            <div className={`kpi ${r.pedidosNovos ? 'warn' : ''}`}>
              <dt>Pedidos novos</dt>
              <dd>{r.pedidosNovos}</dd>
              <small>{r.pedidosNovos ? <Link to="/pedidos">Ver pedidos</Link> : 'Nada esperando'}</small>
            </div>
            <div className={`kpi ${r.estoqueBaixo.length ? 'warn' : ''}`}>
              <dt>Estoque baixo</dt>
              <dd>{r.estoqueBaixo.length}</dd>
              <small>
                {r.estoqueBaixo.length
                  ? r.estoqueBaixo
                      .slice(0, 3)
                      .map((p) => p.nome)
                      .join(', ') + (r.estoqueBaixo.length > 3 ? '…' : '')
                  : 'Tudo acima do mínimo'}
              </small>
            </div>
          </dl>
        </section>
      )}

      <nav className="inicio-atalhos" aria-label="Atalhos">
        {atalhos.map((a) => (
          <Link key={a.to} to={a.to} className="inicio-atalho">
            <span className="inicio-atalho-icone">
              <Icon name={a.icon} size={26} />
            </span>
            <span className="inicio-atalho-texto">
              <strong>{a.titulo}</strong>
              <small>{a.texto}</small>
            </span>
          </Link>
        ))}
      </nav>

      <Avisos />

      {pode(papel, 'importar') && (
        <section className="inicio-arquivo" aria-labelledby="inicio-arquivo-t">
          <h2 id="inicio-arquivo-t" className="inicio-sub">
            Trazer de um arquivo
          </h2>
          <Entrada onNovaLista={novaLista} />
        </section>
      )}
    </div>
  );
}
