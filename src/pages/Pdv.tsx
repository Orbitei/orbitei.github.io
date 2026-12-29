import { idDaVenda } from '../core/pedidoVenda';
import { periodosDoResumo, resumoZapTexto, type TipoResumo } from '../core/resumoZap';
import { linhaVisitas, pedidosValidos, somaVisitas, type VisitaDia } from '../core/movimento';
import { plural } from '../core/plural';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acharCliente, novoCliente } from '../core/clientes';
import { contaFiado } from '../core/contas';
import { CaixaBarra, CaixasAnteriores } from '../components/CaixaBarra';
import { LeitorCamera } from '../components/LeitorCamera';
import { PixBalcao } from '../components/PixQr';
import VendaOutroDia, { conferir } from '../components/VendaOutroDia';
import { caixaAberto, vendasDoCaixa } from '../core/caixa';
import { usePode, useQuem, useNuvem } from '../nuvem/NuvemProvider';
import { usePedidos } from '../nuvem/PedidosProvider';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/store';
import { criarRascunho } from '../state/rascunhos';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Empty, Indicadores, MoneyInput, Notice, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { comDesconto, descontoDoTexto, diaLocal, fecharPdv, formasPdv, itemVenda, lerPedidoWhatsapp, moverEstoque, qtdNoProduto, qtdPorValor, resumoVendas, unidadeDeVenda } from '../core/vendas';
import { bolinhas, cartaoDe, fidelidadeDaLoja, linhaCartao } from '../core/fidelidade';
import { clienteDaVenda, estoqueBaixo, linkWhatsapp, maisVendidos, porNaListaCompras, reciboTexto, semanaPassada, ultimaCompra, variacao } from '../core/pdvExtras';
import { balancaDe, lerEtiquetaBalanca } from '../core/balanca';
import { formatBRL, parseNumberBR } from '../core/money';
import { norm, newId } from '../core/normalize';
import { formatCounterQty } from '../core/units';
import { adicionaisDoProduto, escolhaAdicionais } from '../core/adicionais';
import type { Product, Venda, VendaPausada } from '../types';

interface Linha {
  key: string;
  produtoId: string;
  qtd: number;
  unidade: string;
  /** valor impresso na etiqueta da balança (manda sobre o cálculo) */
  total?: number;
  /** venda em edição: preço de cada unidade como foi cobrado (mudar a quantidade recalcula com ele) */
  precoOrig?: number;
  /** o que o cliente acrescentou no catálogo ("Bacon, Cheddar"): vai escrito no nome do item da venda */
  extra?: string;
  /** custo dos adicionais escolhidos no PDV, por unidade (centavos) */
  adCusto?: number;
  /** desconto do item como digitado: "10%" ou "2,50" */
  desconto?: string;
}
interface Pago {
  key: string;
  forma: string;
  valor: number | null;
}
interface Rascunho {
  linhas: Linha[];
  desconto: { tipo: 'valor' | 'pct'; valor: number | null };
  pagos: Pago[];
  /** taxa de entrega cobrada do cliente (centavos) */
  entrega?: number | null;
  cliente: string;
  clienteId?: string;
  /** venda já lançada que está sendo corrigida (ao finalizar, ela é trocada no lugar) */
  editando?: Venda;
  /** pedido do catálogo que está sendo mudado aqui */
  pedido?: string;
}
/** Desconto em %: guarda o texto enquanto a pessoa digita, senão a vírgula some e "7,5" vira 75. */
function CampoPct({ valor, onChange }: { valor: number | null; onChange: (v: number | null) => void }) {
  const [texto, setTexto] = useState(valor == null ? '' : String(valor).replace('.', ','));
  // o valor mudou por fora (venda fechada ou retomada): o campo acompanha
  useEffect(() => {
    setTexto((t) => (parseNumberBR(t) === valor ? t : valor == null && t ? '' : valor == null ? t : String(valor).replace('.', ',')));
  }, [valor]);
  return (
    <input
      aria-label="Desconto na venda"
      inputMode="decimal"
      placeholder="0"
      value={texto}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,]/g, '');
        setTexto(t);
        onChange(parseNumberBR(t));
      }}
    />
  );
}

const vazio = (): Rascunho => ({ linhas: [], desconto: { tipo: 'valor', valor: null }, pagos: [], cliente: '' });
// a venda aberta sobrevive a trocar de tela e a recarregar a página (nesta aba), sempre só na loja dela
const rascunho = criarRascunho<Rascunho>('orbitei-pdv-rascunho', (v) => !!v && Array.isArray((v as Rascunho).linhas) && Array.isArray((v as Rascunho).pagos));
const guardarRascunho = (r: Rascunho) => rascunho.gravar(r.linhas.length || r.pagos.length || r.editando ? r : null);

const n3 = (n: number) => String(Number(n.toFixed(3))).replace('.', ',');
const qtdTexto = (qtd: number, un: string) => (un === 'g' || un === 'ml' ? formatCounterQty(qtd, un) : `${n3(qtd)} ${un}`);
const atalhos = (un: string) => (un === 'g' || un === 'ml' ? [100, 250, 500, 1000] : [1, 2, 3, 5]);
const pareceEtiqueta = (t: string) => /^2\d{12}$/.test(t.replace(/\s/g, ''));

/** Campo de quantidade da linha: aceita vírgula; aplica ao sair do campo ou no Enter. */
function QtdLinha({ valor, unidade, rotulo, onChange }: { valor: number; unidade: string; rotulo: string; onChange: (n: number) => void }) {
  const [txt, setTxt] = useState(n3(valor));
  const [antes, setAntes] = useState(valor);
  if (antes !== valor) {
    setAntes(valor);
    setTxt(n3(valor));
  }
  const aplicar = () => {
    const n = parseNumberBR(txt);
    if (n != null && n > 0) onChange(n);
    else setTxt(n3(valor));
  };
  return (
    <span className="pdv-qtd-in">
      <input aria-label={rotulo} inputMode="decimal" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={aplicar} onKeyDown={(e) => e.key === 'Enter' && aplicar()} />
      <small>{unidade}</small>
    </span>
  );
}

export default function Pdv() {
  useDocumentTitle('Vendas (PDV)');
  const verCusto = usePode('custos');
  const { state, act } = useApp();
  const quem = useQuem();
  const { ligarVenda, mudar: mudarPedido } = usePedidos();
  const { toast, confirm } = useFeedback();
  const { lista, config } = state;
  const [r, setR0] = useState<Rascunho>(() => rascunho.ler() ?? vazio());
  const setR = (n: Rascunho) => {
    guardarRascunho(n);
    setR0(n);
  };
  const atualizar = (fn: (x: Rascunho) => Rascunho) =>
    setR0((x) => {
      const n = fn(x);
      guardarRascunho(n);
      return n;
    });
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<Product | null>(null);
  const [qtdTxt, setQtdTxt] = useState('');
  const [colar, setColar] = useState<string | null>(null);
  const [dia, setDia] = useState(diaLocal(new Date()));
  /** venda pelo valor em R$ (em vez de gramas) no produto escolhido */
  const [porValor, setPorValor] = useState(false);
  /** data e hora de uma venda lançada depois (datetime-local); vazio = agora */
  const [retro, setRetro] = useState('');
  /** venda de outro dia: valor anotado no caderno (para conferir) e manter a data nas próximas */
  const [esperado, setEsperado] = useState<number | null>(null);
  const [manterData, setManterData] = useState(false);
  /** última venda finalizada: recibo pelo WhatsApp e aviso de estoque baixo */
  const [camera, setCamera] = useState(false);
  const [feita, setFeita] = useState<{ venda: Venda; baixos: Product[] } | null>(null);
  const qtdRef = useRef<HTMLInputElement>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  const porId = useMemo(() => new Map(lista.produtos.map((p) => [p.id, p])), [lista.produtos]);
  const vendaveis = useMemo(() => lista.produtos.filter((p) => p.venda != null && p.venda > 0).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [lista.produtos]);
  const achados = useMemo(() => {
    const q = norm(busca);
    if (!q || pareceEtiqueta(busca)) return [];
    return vendaveis.filter((p) => norm(p.nome).includes(q) || norm(p.categoria).includes(q) || String(p.plu ?? '') === busca.trim() || (!!p.ean && p.ean === busca.trim())).slice(0, 8);
  }, [busca, vendaveis]);

  // itens da venda com preço, desconto do item e estoque
  const itens = r.linhas.flatMap((l) => {
    const p = porId.get(l.produtoId);
    const calc = p ? itemVenda(p, l.qtd, l.unidade) : null;
    const base = calc && l.total != null ? { ...calc, total: l.total } : calc;
    const it0 = base ? comDesconto(base, descontoDoTexto(l.desconto, base.total)) : null;
    const it1 = it0 && l.extra ? { ...it0, nome: `${it0.nome} + ${l.extra}`.slice(0, 120) } : it0;
    // adicionais do PDV: o custo deles entra no custo do item (o preço já está no total da linha)
    const it = it1 && l.adCusto && it1.custo != null ? { ...it1, custo: Math.round(it1.custo + l.adCusto * l.qtd) } : it1;
    return p && it && base ? [{ l, p, it, tabela: base.total }] : [];
  });
  // linha cujo produto foi apagado (ou ficou sem preço) depois de pausar: avisa, nunca some calada
  const sumidos = r.linhas.filter((l) => !itens.some((x) => x.l === l));
  const fech = fecharPdv(itens.map((x) => x.it), r.desconto, r.pagos.map((pg) => ({ forma: pg.forma, valor: pg.valor ?? 0 })), config, r.entrega ?? 0);
  // valor do Pix: a parte lançada em Pix ou, sem forma escolhida, o total (a venda entra como Pix)
  const valorPix = r.pagos.length ? r.pagos.filter((pg) => pg.forma === 'pix').reduce((a, pg) => a + (pg.valor ?? 0), 0) : fech.total;
  const formas = formasPdv(config);
  const pausadas = config.vendasPausadas ?? [];

  // corrigindo uma venda paga numa forma só (que não seja dinheiro): o valor recebido acompanha o novo total
  const unicoPago = r.editando && r.pagos.length === 1 && r.pagos[0].forma !== 'dinheiro' ? r.pagos[0] : null;
  useEffect(() => {
    if (unicoPago && unicoPago.valor !== fech.total) atualizar((x) => ({ ...x, pagos: x.pagos.map((pg) => (pg.key === unicoPago.key ? { ...pg, valor: fech.total } : pg)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unicoPago?.key, unicoPago?.valor, fech.total]);

  const mudarLinha = (key: string, patch: Partial<Linha>) =>
    atualizar((x) => ({
      ...x,
      linhas: x.linhas.map((l) => (l.key === key ? { ...l, ...patch, ...(patch.qtd != null && l.precoOrig != null ? { total: Math.round(l.precoOrig * patch.qtd) } : {}) } : l)),
    }));
  const tirarLinha = (key: string) => atualizar((x) => ({ ...x, linhas: x.linhas.filter((l) => l.key !== key) }));

  function adicionar(p: Product, qtd: number, unidade = unidadeDeVenda(p), total?: number) {
    atualizar((x) => {
      const igual = total == null && x.linhas.find((l) => l.produtoId === p.id && l.unidade === unidade && l.total == null);
      if (igual) return { ...x, linhas: x.linhas.map((l) => (l === igual ? { ...l, qtd: Math.round((l.qtd + qtd) * 1000) / 1000 } : l)) };
      return { ...x, linhas: [...x.linhas, { key: newId(), produtoId: p.id, qtd, unidade, ...(total != null ? { total } : {}) }] };
    });
  }

  /** Código lido pela câmera: etiqueta da balança, código da embalagem (EAN) ou código da balança do produto. */
  const lerCodigo = useCallback(
    (codigo: string) => {
      setCamera(false);
      const t = codigo.replace(/\s/g, '');
      if (pareceEtiqueta(t)) return lerEtiqueta(t);
      const p = vendaveis.find((x) => x.ean === t) ?? vendaveis.find((x) => x.plu != null && String(x.plu) === t.replace(/^0+/, ''));
      if (!p) return toast(`Nenhum produto com o código ${t}. Cadastre o código de barras no produto.`, 'erro');
      setBusca(p.nome);
      escolher(p);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vendaveis, config.balanca, lista.produtos],
  );

  /** Código de barras da balança digitado ou lido no campo de busca. */
  function lerEtiqueta(codigo: string) {
    const r2 = lerEtiquetaBalanca(codigo, balancaDe(config.balanca), lista.produtos);
    setBusca('');
    if (!r2.ok) return toast(r2.motivo, 'erro');
    const p = r2.produto;
    const un = unidadeDeVenda(p);
    if (r2.gramas != null) {
      if (un !== 'g') return toast(`${p.nome} não é vendido por peso no sistema.`, 'erro');
      adicionar(p, r2.gramas, 'g');
    } else {
      const precoBase = un === 'g' ? (p.venda ?? 0) / 1000 : p.venda ?? 0;
      if (!precoBase) return toast(`${p.nome} está sem preço no sistema.`, 'erro');
      const qtd = un === 'g' ? Math.round(r2.valor! / precoBase) : Math.max(1, Math.round(r2.valor! / precoBase));
      adicionar(p, qtd, un, r2.valor);
    }
    toast(`${p.nome} adicionado pela etiqueta da balança.`);
  }

  function escolher(p: Product) {
    setAdSel({});
    setSel(p);
    // por unidade começa em 1 (o mais comum); por peso, a pessoa digita
    setQtdTxt(unidadeDeVenda(p) === 'un' ? '1' : '');
    setPorValor(false);
    setTimeout(() => { qtdRef.current?.focus(); qtdRef.current?.select(); }, 0);
  }
  const [adSel, setAdSel] = useState<Record<string, number>>({});
  const adsSel = sel && unidadeDeVenda(sel) === 'un' ? adicionaisDoProduto(config, sel.id) : [];
  const escolhaAd = escolhaAdicionais(adSel, adsSel, config.fichas);
  const numSel = parseNumberBR(qtdTxt);
  const pv = sel && porValor && numSel ? qtdPorValor(sel, Math.round(numSel * 100)) : null;
  // lanche, bebida…: só quantidade inteira (meio X-Salada não existe)
  const inteiro = !!sel && unidadeDeVenda(sel) === 'un';
  const qtdSel = porValor ? (pv?.qtd ?? null) : numSel != null && inteiro && !Number.isInteger(numSel) ? null : numSel;
  const calcSel = sel && qtdSel ? itemVenda(sel, qtdSel) : null;
  const previaSel = calcSel && pv && numSel ? { ...calcSel, total: Math.round(numSel * 100) } : calcSel;
  function confirmarSel() {
    if (!sel || !previaSel) return;
    if (escolhaAd.texto && !pv && qtdSel) {
      // lanche com adicionais: linha própria, com o preço por unidade já somado
      const un = Math.round(previaSel.total / qtdSel) + escolhaAd.preco;
      atualizar((x) => ({ ...x, linhas: [...x.linhas, { key: newId(), produtoId: sel.id, qtd: qtdSel, unidade: unidadeDeVenda(sel), total: un * qtdSel, precoOrig: un, extra: escolhaAd.texto, ...(escolhaAd.custo ? { adCusto: escolhaAd.custo } : {}) }] }));
    } else if (pv && numSel) adicionar(sel, pv.qtd, pv.unidade, Math.round(numSel * 100));
    else adicionar(sel, qtdSel!);
    setAdSel({});
    setSel(null);
    setBusca('');
    setQtdTxt('');
    setTimeout(() => buscaRef.current?.focus(), 0);
  }

  function lerColado() {
    if (!colar) return;
    const ped = lerPedidoWhatsapp(colar, lista.produtos);
    if (ped.itens.length === 0) return toast('Não achei itens do catálogo neste texto. Cole a mensagem inteira do pedido.', 'erro');
    ped.itens.forEach((i) => {
      const p = porId.get(i.produtoId)!;
      // com adicionais: linha própria com o preço que o cliente viu no catálogo
      if (i.extra) atualizar((x) => ({ ...x, linhas: [...x.linhas, { key: newId(), produtoId: p.id, qtd: i.qtd, unidade: i.unidade, ...(i.total != null ? { total: i.total, precoOrig: i.total / i.qtd } : {}), extra: i.extra }] }));
      else adicionar(p, i.qtd, i.unidade, i.total);
    });
    if (ped.cliente && !r.cliente) atualizar((x) => ({ ...x, cliente: ped.cliente }));
    setColar(null);
    toast(ped.naoAchados.length ? `${ped.itens.length} ${plural(ped.itens.length, 'item adicionado', 'itens adicionados')}. Não achei: ${ped.naoAchados.join(', ')}.` : `${ped.itens.length} ${plural(ped.itens.length, 'item do pedido adicionado', 'itens do pedido adicionados')}.`, ped.naoAchados.length ? 'erro' : 'ok');
  }

  // ---------- pagamento ----------
  function addPagamento(forma: string) {
    atualizar((x) => {
      const ja = x.pagos.find((pg) => pg.forma === forma);
      const pagoSemEste = x.pagos.filter((pg) => pg !== ja).reduce((a, pg) => a + (pg.valor ?? 0), 0);
      const falta = Math.max(0, fech.total - pagoSemEste);
      if (ja) return { ...x, pagos: x.pagos.map((pg) => (pg === ja ? { ...pg, valor: falta || pg.valor } : pg)) };
      return { ...x, pagos: [...x.pagos, { key: newId(), forma, valor: falta || null }] };
    });
  }

  // ---------- pausar, retomar, cancelar ----------
  function pausar() {
    if (!r.linhas.length) return;
    const p: VendaPausada = { id: newId(), quando: new Date().toISOString(), cliente: r.cliente.trim(), ...(r.clienteId ? { clienteId: r.clienteId } : {}), linhas: r.linhas.map(({ produtoId, qtd, unidade, total, desconto, extra, adCusto }) => ({ produtoId, qtd, unidade, ...(total != null ? { total } : {}), ...(desconto ? { desconto } : {}), ...(extra ? { extra } : {}), ...(adCusto ? { adCusto } : {}) })), ...(r.desconto.tipo === 'valor' && r.desconto.valor ? { desconto: r.desconto.valor } : {}), ...(r.desconto.tipo === 'pct' && r.desconto.valor ? { descontoPct: r.desconto.valor } : {}), ...(r.entrega ? { entrega: r.entrega } : {}), ...(r.pedido ? { pedido: r.pedido } : {}) };
    if (r.pedido) ligarVenda(r.pedido, p.id);
    act.config((s) => ({ ...s, vendasPausadas: [...(s.vendasPausadas ?? []), p] }));
    setR(vazio());
    toast('Venda pausada. Ela fica guardada aqui embaixo para você retomar.');
  }
  async function retomar(p: VendaPausada) {
    if (r.linhas.length && !(await confirm({ titulo: 'Trocar a venda atual?', mensagem: 'A venda que está aberta agora será pausada para você retomar depois.', confirmar: 'Pausar e retomar a outra' }))) return;
    if (r.linhas.length) pausar();
    act.config((s) => ({ ...s, vendasPausadas: (s.vendasPausadas ?? []).filter((x) => x.id !== p.id) }));
    const n: Rascunho = {
      ...vazio(),
      cliente: p.cliente,
      ...(p.clienteId ? { clienteId: p.clienteId } : {}),
      linhas: p.linhas.map((l) => ({ key: newId(), ...l, ...(l.extra && l.total != null && l.qtd > 0 ? { precoOrig: l.total / l.qtd } : {}) })),
      ...(p.descontoPct ? { desconto: { tipo: 'pct' as const, valor: p.descontoPct } } : p.desconto ? { desconto: { tipo: 'valor' as const, valor: p.desconto } } : {}),
      ...(p.entrega ? { entrega: p.entrega } : {}),
      ...(p.pedido ? { pedido: p.pedido } : {}),
      // pedido do catálogo: o pagamento que o cliente escolheu já vem lançado
      ...(p.forma ? { pagos: [{ key: newId(), forma: p.forma, valor: p.linhas.reduce((a, l) => a + (l.total ?? 0), 0) - (p.desconto ?? 0) + (p.entrega ?? 0) }] } : {}),
    };
    setR(n);
  }
  async function cancelarAtual() {
    if (!r.linhas.length && !r.pagos.length) return;
    if (!(await confirm({ titulo: 'Cancelar esta venda?', mensagem: r.pedido ? 'Os itens saem da tela e o pedido do cliente volta para “Novos” em Pedidos. Nada foi registrado ainda.' : 'Os itens e os pagamentos lançados saem da tela. Nada foi registrado ainda.', confirmar: 'Cancelar venda', perigo: true }))) return;
    if (r.pedido) mudarPedido(r.pedido, 'novo');
    setR(vazio());
  }

  async function finalizar() {
    if (itens.length === 0) return toast('Adicione ao menos um produto.', 'erro');
    if (sumidos.length) return toast('Há item que não está mais na lista de produtos. Tire o item da venda antes de finalizar.', 'erro');
    if (retro && !r.pagos.length) return toast('Escolha em “Receber em” como essa venda foi paga.', 'erro');
    if (fech.total <= 0 && !(await confirm({ titulo: 'Fechar a venda por R$ 0,00?', mensagem: 'O desconto cobriu tudo: a venda entra sem valor, mas o estoque sai. Confira se o desconto está certo.', confirmar: 'Fechar mesmo assim' }))) return;
    // sem pagamento lançado: assume que veio tudo na primeira forma escolhida (Pix)
    const pagamentos = r.pagos.length ? fech : fecharPdv(itens.map((x) => x.it), r.desconto, [{ forma: 'pix', valor: fech.total }], config, r.entrega ?? 0);
    if (r.pagos.length && fech.falta > 0) return toast(`Ainda falta receber ${formatBRL(fech.falta)}.`, 'erro');
    if (r.pagos.length && fech.excesso > 0) return toast(`O pagamento passou ${formatBRL(fech.excesso)} da conta e não há dinheiro para dar troco. Ajuste os valores.`, 'erro');
    const fiado = pagamentos.pagamentos.filter((p) => p.forma === 'fiado').reduce((a, p) => a + p.valor, 0);
    if (fiado > 0 && !r.cliente.trim()) return toast('Para vender fiado, escreva o nome do cliente.', 'erro');
    const conf = retro ? conferir(pagamentos.total, esperado) : null;
    if (conf && (conf.estado === 'falta' || conf.estado === 'passou')) {
      const ok = await confirm({
        titulo: `O total ${conf.estado === 'falta' ? 'ficou abaixo' : 'passou'} do caderno`,
        mensagem: (
          <p>
            Lançado {formatBRL(pagamentos.total)}, anotado {formatBRL(esperado as number)}: {conf.estado === 'falta' ? 'falta' : 'sobra'} {formatBRL(conf.diferenca)}. Registrar assim mesmo?
          </p>
        ),
        confirmar: 'Registrar assim mesmo',
      });
      if (!ok) return;
    }
    const principal = [...pagamentos.pagamentos].sort((a, b) => b.valor - a.valor)[0] ?? { forma: 'pix', label: 'Pix' };
    const agora = new Date();
    const dataRetro = retro ? new Date(retro) : null;
    if (dataRetro && (isNaN(dataRetro.getTime()) || dataRetro > agora)) return toast('A data da venda não pode ser no futuro.', 'erro');
    const ed = r.editando;
    // veio de um pedido: a venda usa o número dele, e o mesmo pedido nunca entra duas vezes
    const doPedido = r.pedido && !ed ? idDaVenda(r.pedido, config.vendas ?? []) : null;
    if (doPedido?.jaFeita) return toast('A venda deste pedido já está registrada. Veja em Pedidos, na aba Entregues. Para sair daqui, toque em “Cancelar venda”.', 'erro');
    const quando = dataRetro ?? (ed ? new Date(ed.quando) : agora);
    const venda: Venda = {
      id: ed ? ed.id : doPedido?.id ?? newId(),
      quando: quando.toISOString(),
      ...(dataRetro ? { lancadaEm: agora.toISOString() } : ed?.lancadaEm ? { lancadaEm: ed.lancadaEm } : {}),
      ...(ed ? { editada: agora.toISOString() } : {}),
      // corrigindo: o item que não mudou guarda o custo do dia da venda, não o de hoje
      itens: itens.map((x) => {
        const antes = ed?.itens.find((i) => i.produtoId === x.it.produtoId && i.qtd === x.it.qtd && i.unidade === x.it.unidade && i.nome === x.it.nome);
        return antes ? { ...x.it, custo: antes.custo } : x.it;
      }),
      desconto: pagamentos.desconto,
      total: pagamentos.total,
      ...(r.entrega ? { entrega: r.entrega } : {}),
      pagamento: principal.forma,
      pagamentoLabel: pagamentos.pagamentos.map((p) => p.label).join(' + ') || principal.label,
      taxa: pagamentos.taxa,
      cliente: r.cliente.trim(),
      ...(ed?.por ? { por: ed.por } : quem ? { por: quem } : {}),
      ...((r.clienteId ?? acharCliente(config.clientes ?? [], { nome: r.cliente })?.id) ? { clienteId: r.clienteId ?? acharCliente(config.clientes ?? [], { nome: r.cliente })!.id } : {}),
      pagamentos: pagamentos.pagamentos,
      ...(pagamentos.troco > 0 ? { troco: pagamentos.troco } : {}),
    };
    if (fiado > 0) {
      // fiado: liga (ou cria) o cliente e abre a conta a receber
      const clientes = config.clientes ?? [];
      const existente = (r.clienteId && clientes.find((c) => c.id === r.clienteId)) || acharCliente(clientes, { nome: r.cliente });
      const cli = existente || novoCliente({ nome: r.cliente });
      venda.clienteId = cli.id;
      const conta = contaFiado(fiado, venda.id, cli.id, config.prazoFiado ?? 30, quando);
      act.config((s) => ({ ...s, clientes: existente ? s.clientes ?? [] : [...(s.clientes ?? []), cli], contas: [...(s.contas ?? []).filter((c) => !ed || c.vendaId !== ed.id), conta] }));
    } else if (ed) act.config((s) => ({ ...s, contas: (s.contas ?? []).filter((c) => c.vendaId !== ed.id) }));
    if (ed) {
      act.editarVenda(venda);
      setR(vazio());
      setRetro('');
      return toast(`Venda corrigida: ${formatBRL(venda.total)}. O estoque foi acertado.`);
    }
    act.registrarVenda(venda);
    if (r.pedido) ligarVenda(r.pedido, venda.id);
    setFeita({ venda, baixos: estoqueBaixo(moverEstoque(lista.produtos, venda.itens, -1), venda.itens.map((i) => i.produtoId)) });
    setR(vazio());
    if (!manterData) setRetro('');
    setEsperado(null);
    setDia(diaLocal(quando));
    if (dataRetro) {
      const cx = caixaAberto(config.caixas ?? []);
      const noCaixa = !!cx && vendasDoCaixa(cx, [venda]).length > 0;
      return toast(
        `Venda de ${quando.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} registrada: ${formatBRL(venda.total)}. ${noCaixa ? 'Ela entrou no caixa aberto de hoje.' : 'Ela não entra em nenhum caixa.'}${manterData ? ' A data continua para a próxima.' : ''}`,
      );
    }
    toast(pagamentos.troco > 0 ? `Venda registrada: ${formatBRL(venda.total)}. Troco: ${formatBRL(pagamentos.troco)}.` : `Venda registrada: ${formatBRL(venda.total)}.`);
    setTimeout(() => buscaRef.current?.focus(), 0);
  }

  /** Traz uma venda já lançada de volta para o PDV, para corrigir itens, desconto, pagamento ou cliente. */
  async function editar(v: Venda) {
    if (v.canal) return toast('Esta venda é de uma plataforma (iFood, 99Food…). Para corrigir sem perder a comissão, cancele em Outras plataformas e lance de novo.', 'erro');
    const conta = (config.contas ?? []).find((c) => c.vendaId === v.id && !c.cancelada);
    if (conta && conta.pagamentos.length) return toast('Esta venda foi no fiado e o cliente já pagou parte. Para corrigir, cancele a venda e lance de novo.', 'erro');
    if (r.linhas.length && r.editando?.id !== v.id) {
      const ok = await confirm({ titulo: 'Trocar o carrinho pela venda?', mensagem: 'Os produtos que estão no carrinho agora saem dele para você corrigir esta venda.', confirmar: 'Corrigir a venda' });
      if (!ok) return;
    }
    const faltam = v.itens.filter((i) => !porId.has(i.produtoId));
    const linhas: Linha[] = v.itens
      .filter((i) => porId.has(i.produtoId))
      .map((i) => {
        const cheio = i.total + (i.desconto ?? 0);
        const nomeP = porId.get(i.produtoId)!.nome;
        const extra = i.nome.startsWith(`${nomeP} + `) ? i.nome.slice(nomeP.length + 3) : '';
        return { key: newId(), produtoId: i.produtoId, qtd: i.qtd, unidade: i.unidade, total: cheio, precoOrig: i.qtd > 0 ? cheio / i.qtd : undefined, ...(extra ? { extra } : {}), ...(i.desconto ? { desconto: (i.desconto / 100).toFixed(2).replace('.', ',') } : {}) };
      });
    const pagos: Pago[] = (v.pagamentos ?? [{ forma: v.pagamento, label: v.pagamentoLabel, valor: v.total, taxa: v.taxa }]).map((pg) => ({
      key: newId(),
      forma: pg.forma,
      valor: pg.forma === 'dinheiro' ? pg.valor + (v.troco ?? 0) : pg.valor,
    }));
    const n: Rascunho = { linhas, desconto: { tipo: 'valor', valor: v.desconto || null }, pagos, ...(v.entrega ? { entrega: v.entrega } : {}), cliente: v.cliente, ...(v.clienteId ? { clienteId: v.clienteId } : {}), editando: v };
    setR(n);
    setRetro('');
    setFeita(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (faltam.length) toast(`${faltam.map((i) => i.nome).join(', ')} não ${faltam.length === 1 ? 'existe' : 'existem'} mais na lista e ${faltam.length === 1 ? 'ficou' : 'ficaram'} de fora.`, 'erro');
  }

  // veio de Pedidos → "Editar venda": abre a venda já em correção
  const [param, setParam] = useSearchParams();
  const pedirEdicao = param.get('editar');
  useEffect(() => {
    if (!pedirEdicao) return;
    const v = (config.vendas ?? []).find((x) => x.id === pedirEdicao);
    if (!v) return;
    setParam({}, { replace: true });
    if (verCusto && !v.cancelada) void editar(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedirEdicao, config.vendas]);

  function pararEdicao() {
    setR(vazio());
  }

  async function cancelar(v: Venda) {
    const jaPago = (config.contas ?? []).filter((c) => c.vendaId === v.id && !c.cancelada).reduce((a, c) => a + c.pagamentos.reduce((b, x) => b + x.valor, 0), 0);
    const ok = await confirm({ titulo: 'Cancelar esta venda?', mensagem: `A venda de ${formatBRL(v.total)} sai dos totais e os produtos voltam para o estoque.${jaPago ? ` Atenção: o cliente já pagou ${formatBRL(jaPago)} deste fiado. Devolva esse valor a ele e, se sair da gaveta, registre em “Retirar dinheiro” no caixa.` : ''}`, confirmar: 'Cancelar venda', perigo: true });
    if (ok) act.cancelarVenda(v.id);
  }

  const doDia = (config.vendas ?? []).filter((v) => diaLocal(v.quando) === dia);
  const res = resumoVendas(doDia);
  const comp = semanaPassada(config.vendas ?? [], dia);
  const pctSemana = variacao(res.total, comp.total);
  const topo = useMemo(() => maisVendidos(config.vendas ?? [], lista.produtos), [config.vendas, lista.produtos]);
  const ultima = r.cliente.trim() ? ultimaCompra(config.vendas ?? [], { id: r.clienteId, nome: r.cliente }) : null;
  const fid = fidelidadeDaLoja(config);
  const cliAtual = r.clienteId ? (config.clientes ?? []).find((c) => c.id === r.clienteId) : r.cliente.trim().length >= 3 ? (acharCliente(config.clientes ?? [], { nome: r.cliente }) ?? novoCliente({ nome: r.cliente })) : null;
  const cartao = fid.ativo && cliAtual ? cartaoDe(cliAtual, config.vendas ?? [], fid) : null;
  function entregarPremio() {
    if (!cliAtual) return;
    const novo = { ...cliAtual, resgates: [...(cliAtual.resgates ?? []), new Date().toISOString()] };
    act.config((s) => {
      const l = s.clientes ?? [];
      return { ...s, clientes: l.some((x) => x.id === novo.id) ? l.map((x) => (x.id === novo.id ? novo : x)) : [...l, novo] };
    });
    atualizar((x) => ({ ...x, clienteId: novo.id }));
    toast(`Prêmio do cartão entregue para ${novo.nome}. O cartão começa de novo.`);
  }

  function abrirRecibo(v: Venda) {
    const cli = clienteDaVenda(config.clientes ?? [], v) ?? (v.cliente.trim() ? acharCliente(config.clientes ?? [], { nome: v.cliente }) ?? novoCliente({ nome: v.cliente }) : undefined);
    const extra = fid.ativo && cli ? linhaCartao(cartaoDe(cli, config.vendas ?? [], fid), fid) : undefined;
    window.open(linkWhatsapp(cli?.telefone, reciboTexto(v, state.loja, extra)), '_blank', 'noopener');
  }
  function repetir(v: Venda) {
    v.itens.forEach((i) => {
      const p = porId.get(i.produtoId);
      if (p && p.venda) adicionar(p, i.qtd, i.unidade);
    });
    toast('Itens da última compra adicionados. Ajuste o que mudou.');
  }
  // visitas do mês do dia escolhido, já à mão: o WhatsApp só abre na hora do toque
  const nuvemPdv = useNuvem();
  const { pedidos: pedidosCat } = usePedidos();
  const [visitasMes, setVisitasMes] = useState<Record<string, VisitaDia>>({});
  const deVisitas = periodosDoResumo('semana', dia).atual.de < `${dia.slice(0, 8)}01` ? periodosDoResumo('semana', dia).atual.de : `${dia.slice(0, 8)}01`;
  useEffect(() => {
    if (!verCusto || nuvemPdv.fase !== 'conectado' || !nuvemPdv.servico) return;
    let vivo = true;
    setVisitasMes({});
    nuvemPdv.servico.visitasEntre(deVisitas, dia).then((v) => vivo && setVisitasMes(v)).catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [verCusto, nuvemPdv.fase, nuvemPdv.servico, deVisitas, dia]);
  function mandarResumo(tipo: TipoResumo) {
    const p = periodosDoResumo(tipo, dia).atual;
    // os pedidos ao vivo cobrem 30 dias: antes disso a linha sai só com as visitas
    const completo = new Date(`${p.de}T00:00:00`).getTime() >= Date.now() - 30 * 864e5;
    const doCardapio = linhaVisitas(somaVisitas(visitasMes, p), completo ? pedidosValidos(pedidosCat, p).length : null);
    window.open(linkWhatsapp('', resumoZapTexto(tipo, dia, config.vendas ?? [], lista.produtos, state.loja, verCusto, undefined, doCardapio)), '_blank', 'noopener');
  }
  function porNaLista(ps: Product[]) {
    act.compras(porNaListaCompras(config.compras, ps));
    setFeita((f) => (f ? { ...f, baixos: [] } : f));
    toast(`${ps.length} ${plural(ps.length, 'produto', 'produtos')} na lista de compras.`);
  }
  function tocarRapido(p: Product) {
    setBusca(p.nome);
    escolher(p);
  }

  // atalhos de teclado (computador do balcão)
  const atalhoRef = useRef<(e: KeyboardEvent) => void>(() => {});
  atalhoRef.current = (e: KeyboardEvent) => {
    if (e.key === 'F2') {
      e.preventDefault();
      buscaRef.current?.focus();
      buscaRef.current?.select();
    } else if (e.key === 'F4') {
      e.preventDefault();
      if (itens.length) addPagamento('pix');
    } else if (e.key === 'F8') {
      e.preventDefault();
      finalizar();
    } else if (e.key === 'Escape' && (sel || busca)) {
      setSel(null);
      setBusca('');
      buscaRef.current?.focus();
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => atalhoRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  return (
    <div className="page">
      <PageHeader titulo="Vendas (PDV)" subtitulo="Busque o produto e receba. O estoque baixa sozinho. O PDV é para o seu controle: não emite nota fiscal (NFC-e)." />

      <CaixaBarra />

      {r.editando && (
        <Notice tone="info">
          <div className="pdv-editando">
            <span>
              <strong>Corrigindo a venda de {new Date(r.editando.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</strong> ({formatBRL(r.editando.total)}). Ajuste o que precisar e toque em “Salvar correção”. A data e a hora da venda continuam as mesmas.
            </span>
            <Button variant="ghost" icon="x" onClick={pararEdicao}>
              Desistir da correção
            </Button>
          </div>
        </Notice>
      )}

      <VendaOutroDia retro={retro} setRetro={setRetro} esperado={esperado} setEsperado={setEsperado} manter={manterData} setManter={setManterData} total={fech.total} itens={itens.length} />

      {vendaveis.length === 0 && (
        <Notice tone="info">
          Nenhum produto com preço de venda ainda. Defina os preços em <Link to="/produtos">Produtos</Link> ou <Link to="/precificacao">Precificação</Link>.
        </Notice>
      )}

      <div className="pdv2">
        <div className="pdv2-esq">
          <section className="card pdv2-barra">
            <div className="pdv2-busca">
              <Icon name="search" />
              <input
                ref={buscaRef}
                type="search"
                aria-label="Buscar produto ou passar o código de barras"
                placeholder="Buscar produto ou passar o código de barras da balança"
                value={busca}
                autoComplete="off"
                onChange={(e) => {
                  setBusca(e.target.value);
                  setSel(null);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  if (pareceEtiqueta(busca)) lerEtiqueta(busca);
                  else if (/^\d{8,14}$/.test(busca.trim()) && vendaveis.some((x) => x.ean === busca.trim())) lerCodigo(busca.trim());
                  else if (achados.length === 1) escolher(achados[0]);
                }}
              />
              <button type="button" className="icon-btn" aria-label="Ler código de barras com a câmera" title="Ler com a câmera" onClick={() => setCamera(true)}>
                <Icon name="barcode" />
              </button>
            </div>
            <LeitorCamera open={camera} onClose={() => setCamera(false)} onLer={lerCodigo} />
            {!busca.trim() && colar == null && topo.length > 0 && (
              <div className="pdv-rapidos" aria-label="Mais vendidos">
                {topo.map((p) => (
                  <button key={p.id} type="button" className="pdv-rapido" onClick={() => tocarRapido(p)}>
                    <strong>{p.nome}</strong>
                    <small>
                      {formatBRL(p.venda)}/{p.unidade}
                    </small>
                  </button>
                ))}
              </div>
            )}
            <div className="pdv2-acoes">
              <Button variant="ghost" icon="file" onClick={() => setColar((c) => (c == null ? '' : null))} aria-expanded={colar != null}>
                Pedido do WhatsApp
              </Button>
              <Button variant="secondary" onClick={pausar} disabled={!r.linhas.length || !!r.editando} title={r.editando ? 'Uma correção não pode ser pausada: salve ou cancele a correção' : undefined}>
                Pausar venda
              </Button>
              <Button variant="ghost" className="pdv-cancelar" onClick={cancelarAtual} disabled={!r.linhas.length && !r.pagos.length}>
                Cancelar venda
              </Button>
            </div>
            {achados.length > 0 && (
              <ul className="pdv-lista pdv2-achados">
                {achados.map((p) => (
                  <li key={p.id}>
                    <button type="button" className={`pdv-prod ${sel?.id === p.id ? 'on' : ''}`} onClick={() => escolher(p)}>
                      <span>
                        <strong>{p.nome}</strong>
                        <small>{p.estoque != null ? `Estoque: ${n3(p.estoque)} ${p.unidade}` : p.categoria || 'Sem categoria'}</small>
                      </span>
                      <span className="pdv-preco">
                        {formatBRL(p.venda)} / {p.unidade}
                      </span>
                    </button>
                    {sel?.id === p.id && (
                      <div className="pdv-qtd">
                        <div className="pdv-modo" role="radiogroup" aria-label="Vender por">
                          <button type="button" role="radio" aria-checked={!porValor} className={!porValor ? 'on' : ''} onClick={() => { setPorValor(false); setQtdTxt(''); qtdRef.current?.focus(); }}>
                            {unidadeDeVenda(p) === 'g' ? 'Por peso' : 'Por quantidade'}
                          </button>
                          {unidadeDeVenda(p) !== 'un' && (
                            <button type="button" role="radio" aria-checked={porValor} className={porValor ? 'on' : ''} onClick={() => { setPorValor(true); setQtdTxt(''); qtdRef.current?.focus(); }}>
                              Por valor (R$)
                            </button>
                          )}
                        </div>
                        <div className="row-gap">
                          <label htmlFor="pdv-q">{porValor ? 'Valor (R$)' : `Quantidade (${unidadeDeVenda(p)})`}</label>
                          <input id="pdv-q" ref={qtdRef} inputMode="decimal" value={qtdTxt} onChange={(e) => setQtdTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && confirmarSel()} autoComplete="off" placeholder={porValor ? '4,00' : ''} />
                        </div>
                        <div className="chips-add">
                          {porValor
                            ? [2, 5, 10, 20].map((a) => (
                                <button key={a} type="button" className="mini" onClick={() => setQtdTxt(String(a))}>
                                  {formatBRL(a * 100)}
                                </button>
                              ))
                            : atalhos(unidadeDeVenda(p)).map((a) => (
                                <button key={a} type="button" className="mini" onClick={() => setQtdTxt(String(a))}>
                                  {qtdTexto(a, unidadeDeVenda(p))}
                                </button>
                              ))}
                        </div>
                        {adsSel.length > 0 && !porValor && (
                          <div className="pdv-ads" role="group" aria-label={`Adicionais do ${p.nome}`}>
                            {adsSel.map((a) => {
                              const q = adSel[a.id] ?? 0;
                              return (
                                <span key={a.id} className={`pdv-ad${q ? ' on' : ''}`}>
                                  <button type="button" onClick={() => setAdSel((s) => ({ ...s, [a.id]: Math.min(a.max || 1, q + 1) }))} aria-label={`Pôr ${a.nome}`}>
                                    + {a.nome} <small>{formatBRL(a.preco)}</small>
                                    {q > 0 && <b>{q}</b>}
                                  </button>
                                  {q > 0 && (
                                    <button type="button" className="pdv-ad-menos" aria-label={`Tirar ${a.nome}`} onClick={() => setAdSel((s) => ({ ...s, [a.id]: q - 1 }))}>
                                      <Icon name="minus" size={14} />
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        <div className="row-gap pdv-qtd-fim">
                          <strong>
                            {previaSel ? formatBRL(previaSel.total + (qtdSel && !pv ? escolhaAd.preco * qtdSel : 0)) : '—'}
                            {pv && <small className="muted"> = {qtdTexto(pv.qtd, pv.unidade)}</small>}
                          </strong>
                          <Button icon="plus" onClick={confirmarSel} disabled={!previaSel}>
                            Adicionar
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {busca.trim() && !pareceEtiqueta(busca) && achados.length === 0 && <p className="muted small">Nenhum produto com esse nome.</p>}
            {colar != null && (
              <div className="lote-colar">
                <label htmlFor="pdv-colar">Mensagem do pedido (do catálogo)</label>
                <textarea id="pdv-colar" rows={5} value={colar} onChange={(e) => setColar(e.target.value)} placeholder="Cole aqui a mensagem que o cliente mandou pelo catálogo." />
                <div className="row-gap">
                  <Button icon="check" onClick={lerColado} disabled={!colar.trim()}>
                    Adicionar itens do pedido
                  </Button>
                </div>
              </div>
            )}
          </section>

          {sumidos.length > 0 && (
            <Notice tone="warn">
              {sumidos.length === 1 ? 'Um item desta venda' : `${sumidos.length} itens desta venda`} não {sumidos.length === 1 ? 'está mais' : 'estão mais'} na lista de produtos (ou {sumidos.length === 1 ? 'ficou' : 'ficaram'} sem preço) e não {sumidos.length === 1 ? 'entra' : 'entram'} no total. Tire {sumidos.length === 1 ? 'o item' : 'os itens'} ou cadastre de novo antes de finalizar.{' '}
              <button type="button" className="mini" onClick={() => atualizar((x) => ({ ...x, linhas: x.linhas.filter((l) => !sumidos.includes(l)) }))}>
                Tirar da venda
              </button>
            </Notice>
          )}
          <section className="card pdv2-itens">
            {itens.length === 0 ? (
              <Empty icon="cart" titulo="Nenhum item na venda">
                Busque o produto pelo nome ou passe a etiqueta da balança no leitor.
              </Empty>
            ) : (
              <div className="table-scroll">
                <table className="table pdv2-tabela">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="num">Qtd.</th>
                      <th className="num">Desc.</th>
                      <th className="num">Subtotal</th>
                      <th className="c-actions">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map(({ l, p, it, tabela }) => {
                      const q = qtdNoProduto(p, l.qtd, l.unidade);
                      const falta = p.estoque != null && q != null && q.toNumber() > p.estoque;
                      return (
                        <tr key={l.key}>
                          <td className="strong pdv2-item">
                            {p.nome}
                            {l.extra && <small className="pdv-extra"> + {l.extra}</small>}
                            <small className={`pdv2-estoque ${falta ? 'falta' : ''}`}>
                              {formatBRL(p.venda)}/{p.unidade} · {p.estoque == null ? 'estoque não controlado' : `estoque ${n3(p.estoque)} ${p.unidade}`}
                              {falta && (
                                <span className="pdv2-alerta" role="img" aria-label="Estoque insuficiente" title="Estoque insuficiente">
                                  !
                                </span>
                              )}
                            </small>
                          </td>
                          <td className="num pdv2-c-qtd">
                            {l.total != null && l.precoOrig == null ? (
                              <span className="muted nowrap" title="Valor fechado (etiqueta da balança ou venda pelo valor)">
                                {qtdTexto(l.qtd, l.unidade)}
                              </span>
                            ) : (
                              <QtdLinha valor={l.qtd} unidade={l.unidade} rotulo={`Quantidade de ${p.nome}`} onChange={(n) => mudarLinha(l.key, { qtd: n })} />
                            )}
                          </td>
                          <td className="num pdv2-c-desc">
                            <input
                              className={`pdv2-desc ${it.desconto ? 'on' : ''}`}
                              aria-label={`Desconto de ${p.nome} (ex.: 10% ou 2,50)`}
                              placeholder="0"
                              title="Digite 10% ou 2,50"
                              value={l.desconto ?? ''}
                              onChange={(e) => mudarLinha(l.key, { desconto: e.target.value })}
                            />
                          </td>
                          <td className="num strong nowrap pdv2-c-sub">
                            {it.desconto ? <s className="muted pdv2-riscado">{formatBRL(tabela)}</s> : null}
                            {formatBRL(it.total)}
                          </td>
                          <td className="c-actions">
                            <button type="button" className="icon-btn danger" aria-label={`Tirar ${p.nome} da venda`} onClick={() => tirarLinha(l.key)}>
                              <Icon name="trash" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <label className="pdv2-cliente">
              <span>Cliente</span>
              <input
                value={r.cliente}
                list="pdv-clientes"
                placeholder="Nome do cliente (opcional)"
                onChange={(e) => {
                  const nome = e.target.value;
                  atualizar((x) => ({ ...x, cliente: nome, clienteId: acharCliente(config.clientes ?? [], { nome })?.id }));
                }}
              />
              <datalist id="pdv-clientes">
                {(config.clientes ?? []).map((c) => (
                  <option key={c.id} value={c.nome}>
                    {c.telefone}
                  </option>
                ))}
              </datalist>
            </label>
            {cartao && (
              <div className={`pdv-ultima pdv-cartao ${cartao.premioPronto ? 'pronto' : ''}`}>
                {cartao.premioPronto ? (
                  <>
                    <span className="small">
                      <strong>Prêmio do cartão fidelidade liberado:</strong> {fid.premio}
                    </span>
                    <Button variant="secondary" icon="check" onClick={entregarPremio}>
                      Marcar prêmio como entregue
                    </Button>
                  </>
                ) : (
                  <span className="small">
                    <strong>Cartão fidelidade:</strong> <span className="cli-bolinhas">{bolinhas(cartao)}</span> {cartao.contadas} de {cartao.meta}. Com esta compra, {cartao.faltam <= 1 ? 'o prêmio fica liberado!' : cartao.faltam === 2 ? 'falta 1.' : `faltam ${cartao.faltam - 1}.`}
                  </span>
                )}
              </div>
            )}
            {ultima && (
              <div className="pdv-ultima">
                <span className="small">
                  <strong>Última compra em {new Date(ultima.quando).toLocaleDateString('pt-BR')}:</strong> {ultima.itens.map((i) => `${i.nome} (${qtdTexto(i.qtd, i.unidade)})`).join(', ')} · {formatBRL(ultima.total)}
                </span>
                <Button variant="secondary" icon="plus" onClick={() => repetir(ultima)}>
                  Repetir pedido
                </Button>
              </div>
            )}
          </section>

          {pausadas.length > 0 && (
            <section className="card">
              <h2 className="pdv2-h">Vendas pausadas</h2>
              <ul className="pdv2-pausadas">
                {pausadas.map((p) => {
                  const sub = p.linhas.reduce((a, l) => {
                    const prod = porId.get(l.produtoId);
                    const it = prod ? itemVenda(prod, l.qtd, l.unidade) : null;
                    const t = l.total ?? it?.total ?? 0;
                    return a + t - descontoDoTexto(l.desconto, t);
                  }, 0);
                  const total = sub - (p.desconto ?? 0) - (p.descontoPct ? Math.round((sub * p.descontoPct) / 100) : 0) + (p.entrega ?? 0);
                  return (
                    <li key={p.id}>
                      <span>
                        <strong>{p.cliente || 'Sem nome'}</strong>
                        <small className="muted">
                          {' '}
                          · {p.linhas.length} {plural(p.linhas.length, 'item', 'itens')} · {p.quando ? new Date(p.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </small>
                      </span>
                      <strong>{formatBRL(total)}</strong>
                      <Button variant="secondary" onClick={() => retomar(p)}>
                        Retomar
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="card pdv2-caixa" id="pdv-pagamento" aria-label="Pagamento">
          <dl className="pdv2-totais">
            <div>
              <dt>Subtotal</dt>
              <dd>{formatBRL(fech.bruto)}</dd>
            </div>
            {fech.descontoItens + fech.desconto > 0 && (
              <div>
                <dt>Descontos</dt>
                <dd>− {formatBRL(fech.descontoItens + fech.desconto)}</dd>
              </div>
            )}
            {!!r.entrega && (
              <div>
                <dt>Entrega</dt>
                <dd>{formatBRL(r.entrega)}</dd>
              </div>
            )}
            <div className="pdv2-total">
              <dt>Total</dt>
              <dd>{formatBRL(fech.total)}</dd>
            </div>
          </dl>
          {retro && esperado ? (
            (() => {
              const c = conferir(fech.total, esperado);
              return (
                <p className={`pdv2-caderno ${c.estado}`} role="status">
                  <span>Caderno: {formatBRL(esperado)}</span>
                  <strong>{c.estado === 'confere' ? 'Confere' : c.estado === 'falta' ? `Falta ${formatBRL(c.diferenca)}` : `Passou ${formatBRL(c.diferenca)}`}</strong>
                </p>
              );
            })()
          ) : null}
          <div className="pdv2-pagofalta">
            <div>
              <span>Pago</span>
              <strong>{formatBRL(fech.pago)}</strong>
            </div>
            <div className={fech.troco > 0 ? 'troco' : fech.falta > 0 && r.pagos.length ? 'falta' : ''}>
              <span>{fech.troco > 0 ? 'Troco' : 'Falta'}</span>
              <strong>{formatBRL(fech.troco > 0 ? fech.troco : r.pagos.length ? fech.falta : fech.total)}</strong>
            </div>
          </div>

          <div className="pdv2-formas">
            <span className="pdv2-rotulo">Receber em</span>
            <div className="pdv2-botoes-pag">
              {formas.map((f) => (
                <button key={f.id} type="button" className="pdv2-forma" onClick={() => addPagamento(f.id)} disabled={!itens.length}>
                  {f.label}
                </button>
              ))}
            </div>
            {r.pagos.length > 0 && (
              <ul className="pdv2-pagos">
                {r.pagos.map((pg) => {
                  const f = formas.find((x) => x.id === pg.forma);
                  return (
                    <li key={pg.key}>
                      <span>{f?.label ?? pg.forma}</span>
                      <MoneyInput ariaLabel={`Valor recebido em ${f?.label ?? pg.forma}`} value={pg.valor} onChange={(v) => atualizar((x) => ({ ...x, pagos: x.pagos.map((y) => (y.key === pg.key ? { ...y, valor: v } : y)) }))} />
                      <button type="button" className="icon-btn danger" aria-label={`Tirar pagamento em ${f?.label ?? pg.forma}`} onClick={() => atualizar((x) => ({ ...x, pagos: x.pagos.filter((y) => y.key !== pg.key) }))}>
                        <Icon name="x" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {fech.taxa > 0 && <p className="muted small">Taxa da maquininha: {formatBRL(fech.taxa)} · você recebe {formatBRL(fech.liquido)}</p>}
            {fech.excesso > 0 && <p className="pdv2-aviso">Passou {formatBRL(fech.excesso)} da conta sem dinheiro para dar troco.</p>}
          </div>

          {itens.length > 0 && valorPix > 0 && !retro && (
            <section className="pdv2-pix" aria-label={`Pix de ${formatBRL(valorPix)}`}>
              <h3>Pix · {formatBRL(valorPix)}</h3>
              <PixBalcao orcamentoCfg={config.orcamentoCfg} valor={valorPix} txid="PDV" />
            </section>
          )}

          <details className="pdv2-descvenda">
            <summary>Taxa de entrega</summary>
            <MoneyInput ariaLabel="Taxa de entrega" value={r.entrega ?? null} onChange={(v) => atualizar((x) => ({ ...x, entrega: v }))} />
          </details>
          <details className="pdv2-descvenda">
            <summary>Desconto na venda inteira</summary>
            <div className="row-gap">
              <select aria-label="Tipo de desconto" value={r.desconto.tipo} onChange={(e) => atualizar((x) => ({ ...x, desconto: { tipo: e.target.value as 'valor' | 'pct', valor: null } }))} style={{ maxWidth: 80 }}>
                <option value="valor">R$</option>
                <option value="pct">%</option>
              </select>
              {r.desconto.tipo === 'valor' ? (
                <MoneyInput ariaLabel="Desconto na venda" value={r.desconto.valor} onChange={(v) => atualizar((x) => ({ ...x, desconto: { tipo: 'valor', valor: v } }))} />
              ) : (
                <CampoPct valor={r.desconto.valor} onChange={(v) => atualizar((x) => ({ ...x, desconto: { tipo: 'pct', valor: v } }))} />
              )}
            </div>
          </details>

          <Button icon="check" onClick={finalizar} disabled={!itens.length || sumidos.length > 0 || (!!retro && !r.pagos.length) || (r.pagos.length > 0 && (fech.falta > 0 || fech.excesso > 0))} className="pdv-registrar">
            {r.editando ? `Salvar correção · ${formatBRL(fech.total)}` : r.pagos.length ? 'Finalizar venda' : retro ? 'Escolha como foi pago' : `Finalizar no Pix · ${formatBRL(fech.total)}`}
            {retro ? ` · ${new Date(retro).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''}
          </Button>
          {!r.pagos.length && itens.length > 0 && !retro && <p className="muted small">Sem forma escolhida, a venda entra como Pix. Para outra forma ou para dividir, toque em “Receber em”.</p>}
          {feita && (
            <div className="pdv-feita" role="status">
              <div className="row-gap pdv-feita-topo">
                <strong>Venda registrada · {formatBRL(feita.venda.total)}</strong>
                <button type="button" className="icon-btn" aria-label="Fechar aviso da venda" onClick={() => setFeita(null)}>
                  <Icon name="x" />
                </button>
              </div>
              <Button variant="secondary" icon="send" onClick={() => abrirRecibo(feita.venda)}>
                Mandar recibo no WhatsApp
              </Button>
              {feita.baixos.length > 0 && (
                <div className="pdv-baixo">
                  <p className="small">
                    <strong>Estoque baixo:</strong> {feita.baixos.map((p) => `${p.nome} (${String(p.estoque).replace('.', ',')} ${p.unidade})`).join(', ')}
                  </p>
                  <Button variant="ghost" icon="plus" onClick={() => porNaLista(feita.baixos)}>
                    Pôr na lista de compras
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="muted small pdv-atalhos so-teclado">
            Atalhos: <kbd>F2</kbd> buscar, <kbd>F4</kbd> Pix, <kbd>F8</kbd> finalizar, <kbd>Esc</kbd> limpar.
          </p>
        </aside>
      </div>

      {/* celular: total e receber sempre à mão, sem rolar a tela toda */}
      {itens.length > 0 && !sel && (
        <div className="pdv-fixa">
          <span>
            <small>{itens.length} {itens.length === 1 ? 'item' : 'itens'}</small>
            <strong>{formatBRL(fech.total)}</strong>
          </span>
          <Button icon="check" onClick={() => document.getElementById('pdv-pagamento')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            Receber
          </Button>
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Vendas do dia</h2>
          <label className="row-gap">
            <span className="muted small">Dia</span>
            <input type="date" value={dia} onChange={(e) => setDia(e.target.value || diaLocal(new Date()))} style={{ maxWidth: 170 }} />
          </label>
        </div>
        <div className="pdv-resumos" role="group" aria-label="Mandar resumo no WhatsApp">
          <strong>Mandar resumo no WhatsApp:</strong>
          <Button variant="secondary" icon="send" onClick={() => mandarResumo('dia')} disabled={doDia.length === 0}>
            Do dia
          </Button>
          {/* faturamento de semana e mês é só de quem vê custos */}
          {verCusto && (
            <>
              <Button variant="secondary" icon="send" onClick={() => mandarResumo('semana')}>
                Da semana
              </Button>
              <Button variant="secondary" icon="send" onClick={() => mandarResumo('mes')}>
                Do mês
              </Button>
              <small className="muted">A semana conta de segunda até o dia escolhido acima. O mês, do dia 1 até ele.</small>
            </>
          )}
        </div>
        {doDia.length === 0 ? (
          <Empty icon="cart" titulo="Nenhuma venda neste dia">
            As vendas registradas aparecem aqui, com o fechamento do caixa.
          </Empty>
        ) : (
          <>
            <Indicadores
              itens={[
                {
                  rotulo: 'Faturado',
                  valor: formatBRL(res.total),
                  nota: `${res.vendas} ${plural(res.vendas, 'venda', 'vendas')}${res.canceladas ? ` · ${res.canceladas} ${plural(res.canceladas, 'cancelada', 'canceladas')}` : ''}${pctSemana != null ? ` · ${pctSemana >= 0 ? '+' : ''}${pctSemana}% vs. semana passada (${formatBRL(comp.total)})` : ''}`,
                  tom: pctSemana == null ? undefined : pctSemana >= 0 ? 'ok' : 'warn',
                },
                { rotulo: 'Ticket médio', valor: formatBRL(res.ticketMedio), nota: 'Total ÷ número de vendas' },
                { rotulo: 'Descontos dados', valor: formatBRL(res.descontos), nota: `${String(res.descontoPct).replace('.', ',')}% do preço de tabela`, tom: res.descontoPct > 10 ? 'warn' : 'neutro' },
                // caixa não vê lucro (entrega o custo)
                ...(verCusto ? [{ rotulo: res.semCusto > 0 ? 'Lucro parcial' : 'Lucro bruto estimado', valor: formatBRL(res.lucroBruto), nota: res.semCusto > 0 ? `Falta o custo de ${formatBRL(res.semCusto)} em vendas: o lucro real é menor` : 'Total − custo dos produtos − taxas (sem despesas fixas)', tom: res.lucroBruto > 0 ? ('ok' as const) : ('warn' as const) }] : []),
              ]}
            />
            <div className="pdv-fecha">
              <div>
                <h3>Fechamento por forma de pagamento</h3>
                <ul className="pdv-pag">
                  {res.porPagamento.map((p) => (
                    <li key={p.label}>
                      <span>
                        {p.label} <small className="muted">· {p.vendas}</small>
                      </span>
                      <strong>{formatBRL(p.total)}</strong>
                    </li>
                  ))}
                  {res.taxas > 0 && (
                    <li className="muted">
                      <span>Taxas (maquininhas e apps)</span>
                      <span>− {formatBRL(res.taxas)}</span>
                    </li>
                  )}
                </ul>
              </div>
              <div>
                <h3>Top 3 do dia</h3>
                <ol className="pdv-pag">
                  {res.maisVendidos.slice(0, 3).map((p) => (
                    <li key={p.nome}>
                      <span>{p.nome}</span>
                      <strong>{formatBRL(p.total)}</strong>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <div className="table-scroll">
              <table className="table vendas-dia">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Itens</th>
                    <th>Pagamento</th>
                    <th className="num">Total</th>
                    <th className="c-actions">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {doDia.map((v) => (
                    <tr key={v.id} className={v.cancelada ? 'pdv-cancelada' : ''}>
                      <td className="nowrap">
                        {new Date(v.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        {v.lancadaEm && <small className="muted" title={`Lançada em ${new Date(v.lancadaEm).toLocaleString('pt-BR')}`}> · lançada depois</small>}
                        {v.por && <small className="muted"> · {v.por}</small>}
                        {v.editada && <small className="muted" title={`Corrigida em ${new Date(v.editada).toLocaleString('pt-BR')}`}> · corrigida</small>}
                      </td>
                      <td>
                        {v.cliente && <strong>{v.cliente}: </strong>}
                        {v.itens.map((i) => `${i.nome} (${qtdTexto(i.qtd, i.unidade)})`).join(', ')}
                        {v.cancelada && <span className="chip chip-bad lote-chip">cancelada</span>}
                      </td>
                      <td className="nowrap">{v.pagamentoLabel}</td>
                      <td className="num strong">{formatBRL(v.total)}</td>
                      <td className="c-actions">
                        {!v.cancelada && (
                          <button type="button" className="icon-btn" aria-label={`Mandar recibo da venda de ${formatBRL(v.total)} no WhatsApp`} title="Recibo no WhatsApp" onClick={() => abrirRecibo(v)}>
                            <Icon name="send" />
                          </button>
                        )}
                        {!v.cancelada && verCusto && (
                          <button type="button" className="icon-btn" aria-label={`Editar venda de ${formatBRL(v.total)}`} title="Editar venda" onClick={() => editar(v)}>
                            <Icon name="edit" />
                          </button>
                        )}
                        {!v.cancelada && (
                          <button type="button" className="icon-btn danger" aria-label={`Cancelar venda de ${formatBRL(v.total)}`} title="Cancelar venda" onClick={() => cancelar(v)}>
                            <Icon name="x" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      <CaixasAnteriores />
    </div>
  );
}
