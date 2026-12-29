import { plural } from '../core/plural';
import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useApp } from '../state/store';
import { montarCardapio } from '../core/vitrine';
import { marcaDoCardapio } from '../export/modelos/conteudo';
import { lerUltimoPdf } from '../export/modelos/guarda';
import { pode } from '../core/permissoes';
import { useNuvem } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { vencendo } from '../core/validade';
import { saldo } from '../core/contas';
import { diaLocal } from '../core/vendas';
import { Icon } from '../ui/icons';
import { aniversariantes, cartaoDe, fidelidadeDaLoja } from '../core/fidelidade';
import { historico } from '../core/clientes';

const br = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

/** O que pede atenção hoje: pedidos novos, contas vencendo, mercadoria vencendo e backup. */
export function Avisos() {
  const { state } = useApp();
  const { fase, papel, loja: aberta } = useNuvem();
  const { novos } = usePedidos();
  const hoje = diaLocal(new Date());
  // preço, nome ou produto mudou depois do último PDF baixado neste aparelho
  const { lista, loja, config } = state;
  const pdfVelho = useMemo(() => {
    const u = lerUltimoPdf(aberta?.id ?? '');
    if (!u || !pode(papel, 'loja')) return '';
    const a = montarCardapio(lista, loja, null, new Date(), { vendas: config.vendas, lotes: config.lotes, restaurante: config.restaurante }).arquivo;
    return marcaDoCardapio(a) === u.marca ? '' : new Date(u.quando).toLocaleDateString('pt-BR');
  }, [aberta?.id, papel, lista, loja, config.vendas, config.lotes, config.restaurante]);
  const venc = vencendo(state.config.lotes ?? [], state.lista.produtos, hoje, 30);
  const contas = (state.config.contas ?? []).filter((c) => c.tipo === 'pagar' && saldo(c) > 0 && c.vencimento <= hoje);
  const semBackup =
    (fase !== 'conectado' || pode(papel, 'copias')) && state.lista.produtos.length > 0 && (!state.config.ultimoDownload || Date.now() - Date.parse(state.config.ultimoDownload) > 30 * 86400000);
  const itens: { tom: 'bad' | 'warn' | 'info'; texto: React.ReactNode; to: string; acao: string }[] = [];
  if (novos) itens.push({ tom: 'warn', texto: <><strong>{novos} {plural(novos, 'pedido novo', 'pedidos novos')}</strong> do catálogo esperando.</>, to: '/pedidos', acao: 'Ver pedidos' });
  if (contas.length) itens.push({ tom: 'bad', texto: <><strong>{contas.length} {plural(contas.length, 'conta', 'contas')} a pagar</strong> {plural(contas.length, 'vencida', 'vencidas')} ou vencendo hoje.</>, to: '/contas', acao: 'Ver contas' });
  for (const v of venc.slice(0, 4))
    itens.push({
      tom: v.dias < 0 ? 'bad' : 'warn',
      texto: (
        <>
          <strong>{v.nome}</strong> {v.dias < 0 ? `venceu em ${br(v.validade)}` : v.dias === 0 ? 'vence hoje' : `vence em ${v.dias} ${plural(v.dias, 'dia', 'dias')} (${br(v.validade)})`} · {v.lote}
        </>
      ),
      to: '/etiquetas',
      acao: 'Fazer promoção',
    });
  if (venc.length > 4) itens.push({ tom: 'info', texto: <>E mais {venc.length - 4} {plural(venc.length - 4, 'produto', 'produtos')} perto da validade.</>, to: '/relatorios', acao: 'Ver todos' });
  const clientes = state.config.clientes ?? [];
  const vendas = state.config.vendas ?? [];
  const niver = aniversariantes(clientes, new Date(), 7);
  if (niver.length)
    itens.push({
      tom: 'info',
      texto: (
        <>
          <strong>{niver.map((n) => `${n.cliente.nome.split(' ')[0]}${n.emDias === 0 ? ' (hoje)' : ''}`).join(', ')}</strong> {niver.length === 1 ? 'faz' : 'fazem'} aniversário esta semana.
        </>
      ),
      to: '/clientes',
      acao: 'Mandar parabéns',
    });
  const fid = fidelidadeDaLoja(state.config);
  const premios = fid.ativo ? clientes.filter((c) => cartaoDe(c, vendas, fid).premioPronto).length : 0;
  if (premios) itens.push({ tom: 'info', texto: <><strong>{premios} {plural(premios, 'cliente', 'clientes')}</strong> com o prêmio do cartão fidelidade liberado.</>, to: '/clientes', acao: 'Ver clientes' });
  const sumidos = clientes.filter((c) => {
    const d = historico(c, vendas).diasSemComprar;
    return d != null && d >= 60;
  }).length;
  if (sumidos) itens.push({ tom: 'info', texto: <><strong>{sumidos} {plural(sumidos, 'cliente', 'clientes')}</strong> não compram há mais de 60 dias. Uma mensagem traz de volta.</>, to: '/clientes', acao: 'Ver sumidos' });
  if (pdfVelho) itens.push({ tom: 'warn', texto: <>O cardápio mudou depois do <strong>PDF de {pdfVelho}</strong>. Quem recebeu o arquivo está vendo o antigo.</>, to: '/pdf', acao: 'Baixar o novo' });
  if (semBackup) itens.push({ tom: 'info', texto: fase === 'conectado' ? <>Guarde uma <strong>cópia fora da nuvem</strong>, no computador ou no pen drive. Uma vez por mês basta.</> : <>Faz tempo que não baixa um backup. Sem a nuvem, ele é a sua segurança.</>, to: '/excel', acao: 'Baixar cópia' });
  if (state.config.copiaFalhou && fase === 'conectado') itens.push({ tom: 'warn', texto: <>A <strong>cópia automática</strong> desta loja não coube na nuvem. Baixe um backup e guarde no computador.</>, to: '/excel', acao: 'Baixar backup' });
  if (!itens.length) return null;
  return (
    <section className="card avisos" aria-label="Avisos de hoje">
      <h2>Para hoje</h2>
      <ul>
        {itens.map((i, k) => (
          <li key={k} className={`aviso-${i.tom}`}>
            <Icon name={i.tom === 'info' ? 'info' : 'alert'} size={18} />
            <span>{i.texto}</span>
            <Link to={i.to}>{i.acao}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
