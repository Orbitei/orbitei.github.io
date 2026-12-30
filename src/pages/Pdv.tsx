import { usePlano } from '../ui/plano';
import { idDaVenda, vendasDeOutroDia } from '../core/pedidoVenda';
import { investido } from '../core/investimento';
import { faturouNoDia } from '../core/plataformas';
import { useHoje } from '../ui/hoje';
import { ajustesDe, funcoesLigadas } from '../core/segmentos';
import { periodosDoResumo, resumoZapTexto, type TipoResumo } from '../core/resumoZap';
import { linhaVisitas, pedidosValidos, somaVisitas, type VisitaDia } from '../core/movimento';
import { plural } from '../core/plural';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acharCliente, novoCliente } from '../core/clientes';
import { contaFiado } from '../core/contas';
import './pdv.css';
import { CaixaBarra, CaixaDetalhe, CaixasAnteriores } from '../components/CaixaBarra';
import { PdvDia } from '../components/PdvDia';
import { PdvProdutos } from '../components/PdvProdutos';
import { PdvMontar } from '../components/PdvMontar';
import { achadorDeBrinde, casaParaCardapio } from '../core/destaquesCasa';
import { vitrineDe } from '../core/vitrine';
import { acertarPagos, cartoesPdv, categoriasPdv, notasProvaveis, type CartaoPdv } from '../core/pdvTela';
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
import { Button, Modal, MoneyInput, Notice } from '../ui/ui';
import { Icon } from '../ui/icons';
import { baixaDosCombos, comDesconto, descontoDoTexto, diaLocal, fecharPdv, formasPdv, itemVenda, lerPedidoWhatsapp, moverEstoque, qtdNoProduto, qtdPorValor, resumoVendas, unidadeDeVenda } from '../core/vendas';
import { bolinhas, cartaoDe, fidelidadeDaLoja, linhaCartao } from '../core/fidelidade';
import { clienteDaVenda, estoqueBaixo, linkWhatsapp, maisVendidos, porNaListaCompras, reciboTexto, semanaPassada, ultimaCompra, variacao } from '../core/pdvExtras';
import { cupomNaVenda, cupomValendo, cuponsDe, cuponsDoPdv, descontoCurto, hojeISO, livresDoLote } from '../core/cupons';
import { comparador } from '../core/ordemCardapio';
import { balancaDe, lerEtiquetaBalanca } from '../core/balanca';
import { formatBRL, parseNumberBR } from '../core/money';
import { norm, newId } from '../core/normalize';
import { formatCounterQty } from '../core/units';
import { adicionaisDoProduto, custoDoTexto, escolhaAdicionais, produtosComFoto } from '../core/adicionais';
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
  /** adicionais escolhidos aqui (id → quantidade), para poder mudar depois */
  ads?: Record<string, number>;
}
interface Pago {
  key: string;
  forma: string;
  valor: number | null;
}
interface Rascunho {
  linhas: Linha[];
  /** cupom da loja: manda no lugar do desconto digitado */
  cupom?: string;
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
  /** pagando em mais de uma forma: cada valor é de quem digitou */
  dividir?: boolean;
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


const VendasApps = lazy(() => import('./Plataformas'));
type AbaPdv = 'vender' | 'apps' | 'dia' | 'caixa';
/** Data e hora no formato do campo datetime-local. */
const paraCampo = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export default function Pdv() {
  useDocumentTitle('Vendas (PDV)');
  const { tem } = usePlano();
  const verCusto = usePode('custos');
  const verLucro = verCusto && tem('completo');
  const { state, act } = useApp();
  const quem = useQuem();
  const { pedidos: pedidosCat, ligarVenda, mudar: mudarPedido } = usePedidos();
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
  const [param, setParam] = useSearchParams();
  const abaUrl = param.get('aba');
  const aba: AbaPdv = abaUrl === 'dia' || abaUrl === 'caixa' || abaUrl === 'apps' ? abaUrl : 'vender';
  /** celular: primeiro escolhe no cardápio, depois confere e recebe */
  const [passo, setPasso] = useState<'cardapio' | 'venda'>('cardapio');
  function irPara(a: AbaPdv, p?: 'cardapio' | 'venda') {
    setParam(a === 'vender' ? {} : { aba: a }, { replace: true });
    if (p) setPasso(p);
    window.scrollTo({ top: 0 });
  }
  const [cat, setCat] = useState('');
  const [abreE, setAbreE] = useState(false);
  const [abreD, setAbreD] = useState(false);
  const [abreC, setAbreC] = useState(false);
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<Product | null>(null);
  const [qtdTxt, setQtdTxt] = useState('');
  const [colar, setColar] = useState<string | null>(null);
  const nuvemPdv = useNuvem();
  const hoje = useHoje();
  const [dia, setDia] = useState(hoje);
  // virou o dia com o sistema aberto: quem olhava o hoje continua no hoje
  const hojeAntes = useRef(hoje);
  useEffect(() => {
    const antes = hojeAntes.current;
    hojeAntes.current = hoje;
    if (antes !== hoje) setDia((d) => (d === antes ? hoje : d));
  }, [hoje]);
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
  const comFoto = useMemo(() => produtosComFoto(lista.produtos, config.restaurante), [lista.produtos, config.restaurante]);
  const vendaveis = useMemo(() => comFoto.filter((p) => p.venda != null && p.venda > 0).sort(comparador(vitrineDe(state.loja).ordem)), [comFoto, state.loja]);
  const achados = useMemo(() => {
    const q = norm(busca);
    if (!q || pareceEtiqueta(busca)) return [];
    return vendaveis.filter((p) => norm(p.nome).includes(q) || norm(p.categoria).includes(q) || String(p.plu ?? '') === busca.trim() || (!!p.ean && p.ean === busca.trim())).slice(0, 24);
  }, [busca, vendaveis]);

  // itens da venda com preço, desconto do item e estoque
  const itens = r.linhas.flatMap((l) => {
    const p = porId.get(l.produtoId);
    const calc = p ? itemVenda(p, l.qtd, l.unidade) : null;
    const base = calc && l.total != null ? { ...calc, total: l.total } : calc;
    const it0 = base ? comDesconto(base, descontoDoTexto(l.desconto, base.total)) : null;
    // brinde da promoção: linha própria a R$ 0,00 (a cozinha vê e o estoque baixa)
    const it1 = it0 && l.total === 0 ? { ...it0, nome: `${it0.nome} (grátis)` } : it0 && l.extra ? { ...it0, nome: `${it0.nome} + ${l.extra}`.slice(0, 120) } : it0;
    // adicionais do PDV: o custo deles entra no custo do item (o preço já está no total da linha)
    // linha que veio de um pedido traz só o texto dos adicionais: o custo sai dele
    const adCusto = l.adCusto ?? (l.extra && l.total !== 0 ? custoDoTexto(l.extra, config) : 0);
    const it = it1 && adCusto && it1.custo != null ? { ...it1, custo: Math.round(it1.custo + adCusto * (['g', 'ml'].includes(l.unidade) ? 1 : l.qtd)) } : it1;
    return p && it && base ? [{ l, p, it, tabela: base.total }] : [];
  });
  // linha cujo produto foi apagado (ou ficou sem preço) depois de pausar: avisa, nunca some calada
  const sumidos = r.linhas.filter((l) => !itens.some((x) => x.l === l));
  // cupom: refeito a cada mudança nos itens (compra mínima, %); os de panfleto não valem duas vezes
  const cupons = tem('completo') ? cuponsDe(vitrineDe(state.loja).cupons) : [];
  const diaCupom = retro ? retro.slice(0, 10) : hojeISO();
  const cuponsProntos = cuponsDoPdv(cupons, diaCupom);
  const temPanfleto = cupons.some((c) => c.lote && cupomValendo(c, diaCupom) && livresDoLote(c).length > 0);
  const subItens = itens.reduce((a, x) => a + x.it.total, 0);
  const gastos = (config.vendas ?? []).filter((v) => v.cupom && !v.cancelada && v.id !== r.editando?.id).map((v) => v.cupom!);
  const cup = r.cupom ? cupomNaVenda(cupons, r.cupom, subItens, diaCupom, gastos) : null;
  const descVenda = cup ? { tipo: 'valor' as const, valor: cup.ok ? cup.desconto : 0 } : r.desconto;
  const [codCupom, setCodCupom] = useState('');
  const [erroCupom, setErroCupom] = useState('');
  const porCupom = (codigo: string) => {
    const x = cupomNaVenda(cupons, codigo, subItens, diaCupom, gastos);
    setErroCupom(x.ok ? '' : x.erro);
    if (!x.ok) return;
    setCodCupom('');
    atualizar((y) => ({ ...y, cupom: x.codigo, desconto: { tipo: 'valor', valor: null } }));
  };
  const fech = fecharPdv(itens.map((x) => x.it), descVenda, r.pagos.map((pg) => ({ forma: pg.forma, valor: pg.valor ?? 0 })), config, r.entrega ?? 0);
  // valor do Pix: a parte lançada em Pix ou, sem forma escolhida, o total (a venda entra como Pix)
  const valorPix = r.pagos.length ? r.pagos.filter((pg) => pg.forma === 'pix').reduce((a, pg) => a + (pg.valor ?? 0), 0) : fech.total;
  const formas = formasPdv(config);
  const pausadas = config.vendasPausadas ?? [];

  // uma forma só: o valor recebido acompanha o total (no dinheiro, o que foi digitado fica)
  const dividindo = !!r.dividir || r.pagos.length > 1;
  const totalAntes = useRef(fech.total);
  useEffect(() => {
    const antes = totalAntes.current;
    totalAntes.current = fech.total;
    if (acertarPagos(r.pagos, antes, fech.total, dividindo) !== r.pagos) atualizar((x) => ({ ...x, pagos: acertarPagos(x.pagos, antes, fech.total, !!x.dividir || x.pagos.length > 1) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fech.total, r.pagos, dividindo]);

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

  /** combo por tamanho aberto para escolher o lanche */
  const [grupoSel, setGrupoSel] = useState<Extract<CartaoPdv, { opcoes: unknown }> | null>(null);
  const teclado = () => window.matchMedia('(pointer: fine)').matches;
  function escolher(p: Product) {
    setAdSel({});
    setSel(p);
    // por unidade começa em 1 (o mais comum); por peso, a pessoa digita
    setQtdTxt(unidadeDeVenda(p) === 'un' ? '1' : '');
    setPorValor(false);
    // no celular, por unidade, o teclado não precisa subir
    if (teclado() || unidadeDeVenda(p) !== 'un') setTimeout(() => { qtdRef.current?.focus(); qtdRef.current?.select(); }, 60);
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
      atualizar((x) => ({ ...x, linhas: [...x.linhas, { key: newId(), produtoId: sel.id, qtd: qtdSel, unidade: unidadeDeVenda(sel), total: un * qtdSel, precoOrig: un, extra: escolhaAd.texto, ads: adSel, ...(escolhaAd.custo ? { adCusto: escolhaAd.custo } : {}) }] }));
    } else if (pv && numSel) adicionar(sel, pv.qtd, pv.unidade, Math.round(numSel * 100));
    else adicionar(sel, qtdSel!);
    setAdSel({});
    setSel(null);
    setGrupoSel(null);
    setBusca('');
    setQtdTxt('');
    if (teclado()) setTimeout(() => buscaRef.current?.focus(), 0);
  }

  // ---------- adicionais de um item que já está na venda ----------
  const [adDe, setAdDe] = useState<{ key: string; sel: Record<string, number>; q: number } | null>(null);
  const adLinha = adDe ? r.linhas.find((l) => l.key === adDe.key) : undefined;
  const adProduto = adLinha ? porId.get(adLinha.produtoId) : undefined;
  const adOpcoes = adProduto ? adicionaisDoProduto(config, adProduto.id) : [];
  const adEscolha = escolhaAdicionais(adDe?.sel ?? {}, adOpcoes, config.fichas);
  function guardarAdicionais() {
    if (!adDe || !adLinha || !adProduto) return;
    const base = itemVenda(adProduto, 1)?.total ?? 0;
    const q = Math.min(adDe.q, adLinha.qtd);
    const un = base + adEscolha.preco;
    const nova: Linha = {
      key: newId(),
      produtoId: adProduto.id,
      qtd: q,
      unidade: adLinha.unidade,
      ...(adLinha.desconto ? { desconto: adLinha.desconto } : {}),
      ...(adEscolha.texto ? { total: un * q, precoOrig: un, extra: adEscolha.texto, ads: adDe.sel, ...(adEscolha.custo ? { adCusto: adEscolha.custo } : {}) } : {}),
    };
    atualizar((x) => ({
      ...x,
      linhas: x.linhas.flatMap((l) => {
        if (l.key !== adDe.key) return [l];
        const resto = l.qtd - q;
        // "3 lanches, 1 com bacon": o que não muda continua na linha dele
        return resto > 0 ? [{ ...l, qtd: resto, ...(l.precoOrig != null ? { total: Math.round(l.precoOrig * resto) } : {}) }, nova] : [nova];
      }),
    }));
    setAdDe(null);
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

  /** Uma forma por vez: tocar em outra troca. Para usar duas, "Dividir". */
  function escolherForma(forma: string) {
    if (dividindo) return addPagamento(forma);
    atualizar((x) => (x.pagos[0]?.forma === forma ? x : { ...x, pagos: [{ key: newId(), forma, valor: fech.total }] }));
  }

  // ---------- pausar, retomar, cancelar ----------
  function pausar() {
    if (!r.linhas.length) return;
    const p: VendaPausada = { id: newId(), quando: new Date().toISOString(), cliente: r.cliente.trim(), ...(r.clienteId ? { clienteId: r.clienteId } : {}), linhas: r.linhas.map(({ produtoId, qtd, unidade, total, desconto, extra, adCusto }) => ({ produtoId, qtd, unidade, ...(total != null ? { total } : {}), ...(desconto ? { desconto } : {}), ...(extra ? { extra } : {}), ...(adCusto ? { adCusto } : {}) })), ...(r.cupom ? { cupom: r.cupom } : {}), ...(r.desconto.tipo === 'valor' && r.desconto.valor ? { desconto: r.desconto.valor } : {}), ...(r.desconto.tipo === 'pct' && r.desconto.valor ? { descontoPct: r.desconto.valor } : {}), ...(r.entrega ? { entrega: r.entrega } : {}), ...(r.pedido ? { pedido: r.pedido } : {}) };
    if (r.pedido) ligarVenda(r.pedido, p.id);
    act.config((s) => ({ ...s, vendasPausadas: [...(s.vendasPausadas ?? []), p] }));
    setR(vazio());
    toast('Venda pausada. Ela fica guardada em Vender, para você retomar.');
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
      ...(p.cupom ? { cupom: p.cupom } : {}),
      ...(p.entrega ? { entrega: p.entrega } : {}),
      ...(p.pedido ? { pedido: p.pedido } : {}),
      // pedido do catálogo: o pagamento que o cliente escolheu já vem lançado
      ...(p.forma ? { pagos: [{ key: newId(), forma: p.forma, valor: p.linhas.reduce((a, l) => a + (l.total ?? 0), 0) - (p.desconto ?? 0) + (p.entrega ?? 0) }] } : {}),
    };
    setR(n);
    // pedido de um dia que já passou: a venda abre com a data dele (dá para trocar na faixa de cima)
    const ped = p.pedido ? pedidosCat.find((x) => x.id === p.pedido) : undefined;
    if (ped && diaLocal(ped.criado) < hoje) setRetro(paraCampo(new Date(ped.criado)));
    irPara('vender', 'venda');
  }
  async function cancelarAtual() {
    if (!r.linhas.length && !r.pagos.length) return;
    if (!(await confirm({ titulo: 'Cancelar esta venda?', mensagem: r.pedido ? 'Os itens saem da tela e o pedido do cliente volta para “Novos” em Pedidos. Nada foi registrado ainda.' : 'Os itens e os pagamentos lançados saem da tela. Nada foi registrado ainda.', confirmar: 'Cancelar venda', perigo: true }))) return;
    if (r.pedido) {
      mudarPedido(r.pedido, 'novo');
      setRetro('');
    }
    setR(vazio());
  }

  async function finalizar() {
    if (itens.length === 0) return toast('Adicione ao menos um produto.', 'erro');
    if (sumidos.length) return toast('Há item que não está mais na lista de produtos. Tire o item da venda antes de finalizar.', 'erro');
    if (retro && !r.pagos.length) return toast('Escolha a forma de pagamento desta venda.', 'erro');
    if (fech.total <= 0 && !(await confirm({ titulo: 'Fechar a venda por R$ 0,00?', mensagem: 'O desconto cobriu tudo: a venda entra sem valor, mas o estoque sai. Confira se o desconto está certo.', confirmar: 'Fechar mesmo assim' }))) return;
    // sem pagamento lançado: assume que veio tudo na primeira forma escolhida (Pix)
    const pagamentos = r.pagos.length ? fech : fecharPdv(itens.map((x) => x.it), descVenda, [{ forma: 'pix', valor: fech.total }], config, r.entrega ?? 0);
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
      // corrigindo a venda sem mexer no desconto, o cupom dela continua escrito
      ...(cup?.ok ? { cupom: cup.codigo } : ed?.cupom && !r.cupom && ed.desconto === pagamentos.desconto ? { cupom: ed.cupom } : {}),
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
      irPara('vender', 'cardapio');
      return toast(`Venda corrigida: ${formatBRL(venda.total)}. O estoque foi acertado.`);
    }
    act.registrarVenda(venda);
    if (r.pedido) ligarVenda(r.pedido, venda.id);
    const saiu = [...venda.itens, ...baixaDosCombos(venda.itens, lista.produtos, config.noCombo)];
    setFeita({ venda, baixos: estoqueBaixo(moverEstoque(lista.produtos, saiu, -1), [...new Set(saiu.map((i) => i.produtoId))]) });
    setR(vazio());
    irPara('vender', 'cardapio');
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
    if (v.canal) return toast('Esta venda é de uma plataforma (iFood, 99Food…). Para corrigir sem perder a comissão, cancele na aba iFood e outros e lance de novo.', 'erro');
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
    irPara('vender', 'venda');
    if (faltam.length) toast(`${faltam.map((i) => i.nome).join(', ')} não ${faltam.length === 1 ? 'existe' : 'existem'} mais na lista e ${faltam.length === 1 ? 'ficou' : 'ficaram'} de fora.`, 'erro');
  }

  // veio de Pedidos → "Editar venda": abre a venda já em correção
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

  /** Vendas de pedidos de outro dia: vão para o dia do pedido, ou ficam onde estão (e o aviso some). */
  function acertarDia(l: { venda: Venda; criado: string }[], mover: boolean) {
    const m = new Map(l.map((x) => [x.venda.id, x.criado]));
    act.config((s) => ({ ...s, vendas: (s.vendas ?? []).map((v) => (m.has(v.id) ? { ...v, lancadaEm: v.quando, ...(mover ? { quando: new Date(m.get(v.id)!).toISOString() } : {}) } : v)).sort((a, b) => b.quando.localeCompare(a.quando)) }));
    if (mover) toast(l.length === 1 ? 'Venda passada para o dia do pedido.' : `${l.length} vendas passadas para o dia de cada pedido.`);
  }

  const doDia = (config.vendas ?? []).filter((v) => diaLocal(v.quando) === dia);
  const res = resumoVendas(doDia);
  const comp = semanaPassada(config.vendas ?? [], dia);
  const pctSemana = variacao(res.total, comp.total);
  const topo = useMemo(() => maisVendidos(config.vendas ?? [], comFoto, 12), [config.vendas, comFoto]);
  const cats = useMemo(() => categoriasPdv(lista.categorias, vendaveis), [lista.categorias, vendaveis]);
  const catAtual = cat || (topo.length >= 3 ? '*top' : '*');
  const mostrados = busca.trim() ? achados : catAtual === '*top' ? topo : catAtual === '*' ? vendaveis : vendaveis.filter((p) => p.categoria.trim() === catAtual);
  const naVenda = (ids: string[]) => {
    const ls = r.linhas.filter((l) => ids.includes(l.produtoId));
    return ls.length ? qtdTexto(ls.reduce((a, l) => a + l.qtd, 0), ls[0].unidade).replace(/ un$/, '') : '';
  };
  const vit = useMemo(() => vitrineDe(state.loja), [state.loja]);
  // na busca aparece cada combo pelo nome; no cardápio, um cartão por tamanho, como o cliente vê
  const cartoes = useMemo(() => (busca.trim() ? mostrados.map((produto) => ({ produto })) : cartoesPdv(mostrados, vit.grupos ?? [], vendaveis, catAtual === '*top')), [busca, mostrados, vit.grupos, vendaveis, catAtual]);
  /** base do "Monte o seu" (a batata): tocar abre as opções, porque é nelas que está a venda */
  const montar = (p: Product) => unidadeDeVenda(p) === 'un' && !!config.restaurante?.monteSeu.some((m) => m.ativo && m.baseId === p.id) && adicionaisDoProduto(config, p.id).length > 0;
  const brindes = useMemo(() => {
    const pub = casaParaCardapio(vit.casa ?? [], new Set(vendaveis.map((p) => p.id)), diaLocal(new Date()), achadorDeBrinde(lista.produtos, config.restaurante?.adicionais ?? []));
    return new Map(pub.flatMap((d) => (d.t === 'b' && d.i && d.br ? [[d.i, d.br] as const] : [])));
  }, [vit.casa, vendaveis, lista.produtos, config.restaurante?.adicionais]);
  function porBrinde(id: string, qtd: number) {
    atualizar((x) => ({ ...x, linhas: [...x.linhas, { key: newId(), produtoId: id, qtd, unidade: 'un', total: 0, precoOrig: 0 }] }));
  }
  /** Por unidade: um toque, um na venda. Por peso (ou valor): pergunta quanto. */
  function tocarProduto(c: CartaoPdv) {
    setFeita(null);
    if (c.grupo) {
      setSel(null);
      setAdSel({});
      setQtdTxt('1');
      return setGrupoSel(c);
    }
    const p = c.produto;
    if (unidadeDeVenda(p) !== 'un' || montar(p)) return escolher(p);
    adicionar(p, 1);
    if (busca) setBusca('');
  }
  const cx = caixaAberto(config.caixas ?? []);
  const totalHoje = useMemo(() => resumoVendas((config.vendas ?? []).filter((v) => diaLocal(v.quando) === hoje)).total, [config.vendas, hoje]);
  const appsHoje = useMemo(() => faturouNoDia(config.vendas ?? [], hoje).apps.reduce((a, x) => a + x.total, 0), [config.vendas, hoje]);
  const cxDia = cx && diaLocal(cx.abertoEm) !== diaLocal(new Date()) ? new Date(cx.abertoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  const temApps = tem('plus') && (aba === 'apps' || funcoesLigadas(config.segmento, ajustesDe(nuvemPdv.loja?.funcoes), !!config.mostrarTudo, config.pecas).has('plataformas'));
  const ABAS = [
    { id: 'vender' as const, icon: 'cart', nome: 'Vender', info: pausadas.length ? `${pausadas.length} ${plural(pausadas.length, 'pausada', 'pausadas')}` : r.linhas.length ? formatBRL(fech.total) : '' },
    ...(temApps ? [{ id: 'apps' as const, icon: 'truck', nome: 'iFood e outros', info: appsHoje ? formatBRL(appsHoje) : '' }] : []),
    { id: 'dia' as const, icon: 'chart', nome: 'Vendas do dia', info: formatBRL(totalHoje) },
    { id: 'caixa' as const, icon: 'calc', nome: 'Caixa', info: cx ? `Aberto ${cxDia ? `de ${cxDia}` : new Date(cx.abertoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Fechado', alerta: !!cxDia },
  ];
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
    window.open(linkWhatsapp('', resumoZapTexto(tipo, dia, config.vendas ?? [], lista.produtos, state.loja, verLucro, undefined, doCardapio, verLucro ? investido(config.investimentos, config.lotes, p.de, p.ate).total : 0)), '_blank', 'noopener');
  }
  function porNaLista(ps: Product[]) {
    act.compras(porNaListaCompras(config.compras, ps));
    setFeita((f) => (f ? { ...f, baixos: [] } : f));
    toast(`${ps.length} ${plural(ps.length, 'produto', 'produtos')} na lista de compras.`);
  }
  // atalhos de teclado (computador do balcão)
  const atalhoRef = useRef<(e: KeyboardEvent) => void>(() => {});
  atalhoRef.current = (e: KeyboardEvent) => {
    if (aba !== 'vender' && e.key !== 'F2') return;
    if (e.key === 'F2') {
      e.preventDefault();
      if (aba !== 'vender') { irPara('vender'); setTimeout(() => buscaRef.current?.focus(), 50); return; }
      buscaRef.current?.focus();
      buscaRef.current?.select();
    } else if (e.key === 'F4') {
      e.preventDefault();
      if (itens.length) escolherForma('pix');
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

  /** Uma linha da venda: nome, adicionais, quantidade, desconto e valor. */
  const linhaVenda = ({ l, p, it, tabela }: (typeof itens)[number]) => {
    const q = qtdNoProduto(p, l.qtd, l.unidade);
    const falta = p.estoque != null && q != null && q.toNumber() > p.estoque;
    const fechado = l.total != null && l.precoOrig == null;
    const un = unidadeDeVenda(p) === 'un' && !fechado;
    const gratis = l.total === 0 ? undefined : brindes.get(p.id);
    const temGratis = r.linhas.some((x) => x.total === 0 && x.produtoId === gratis?.i);
    const temAds = un && adicionaisDoProduto(config, p.id).length > 0 && (!!l.ads || (!l.extra && l.total == null));
    return (
      <li key={l.key}>
        <div className="pv-nome">
          <strong>{p.nome}{l.total === 0 ? ' (grátis)' : ''}</strong>
          {l.extra && <small className="pdv-extra">+ {l.extra}</small>}
          {falta && <small className="pv-falta">Estoque: só {n3(Math.max(0, p.estoque ?? 0))} {p.unidade}</small>}
          <span className="pv-links">
            {temAds && (
              <button type="button" className="link-btn" onClick={() => setAdDe({ key: l.key, sel: l.ads ?? {}, q: l.qtd })}>
                + Adicionais
              </button>
            )}
            {gratis?.i && !temGratis && (
              <button type="button" className="link-btn" onClick={() => porBrinde(gratis.i!, l.qtd)}>
                + {gratis.n} grátis
              </button>
            )}
            {(abreD || !!l.desconto) && (
              <input className={`pdv2-desc ${it.desconto ? 'on' : ''}`} aria-label={`Desconto de ${p.nome} (ex.: 10% ou 2,50)`} placeholder="10% ou 2,50" value={l.desconto ?? ''} onChange={(e) => mudarLinha(l.key, { desconto: e.target.value })} />
            )}
          </span>
        </div>
        <div className="pv-valor">
          {it.desconto ? <s className="muted">{formatBRL(tabela)}</s> : null}
          <strong>{formatBRL(it.total)}</strong>
        </div>
        <div className="pv-qtd">
          {un && l.qtd > 1 ? (
            <button type="button" className="icon-btn" aria-label={`Menos um ${p.nome}`} onClick={() => mudarLinha(l.key, { qtd: Math.max(1, l.qtd - 1) })}>
              <Icon name="minus" />
            </button>
          ) : (
            <button type="button" className="icon-btn danger" aria-label={`Tirar ${p.nome} da venda`} onClick={() => tirarLinha(l.key)}>
              <Icon name="trash" />
            </button>
          )}
          {fechado ? (
            <span className="muted nowrap" title="Valor fechado (etiqueta da balança ou venda pelo valor)">
              {qtdTexto(l.qtd, l.unidade)}
            </span>
          ) : (
            <QtdLinha valor={l.qtd} unidade={un ? '' : l.unidade} rotulo={`Quantidade de ${p.nome}`} onChange={(n) => mudarLinha(l.key, { qtd: n })} />
          )}
          {un && (
            <button type="button" className="icon-btn" aria-label={`Mais um ${p.nome}`} onClick={() => mudarLinha(l.key, { qtd: l.qtd + 1 })}>
              <Icon name="plus" />
            </button>
          )}
        </div>
      </li>
    );
  };
  const soDinheiro = !dividindo && r.pagos[0]?.forma === 'dinheiro' ? r.pagos[0] : null;
  const notas = soDinheiro ? notasProvaveis(fech.total) : [];
  const recebeu = (valor: number | null) => atualizar((x) => ({ ...x, pagos: x.pagos.map((y) => (y.key === soDinheiro?.key ? { ...y, valor } : y)) }));

  return (
    <div className="page">
      <h1 className="sr-only">Vendas (PDV)</h1>
      <div className="pv-abas" role="tablist" aria-label="Partes do PDV">
        {ABAS.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} className={a.alerta ? 'alerta' : ''} onClick={() => irPara(a.id)}>
            {a.nome}
            {a.info && <b>{a.info}</b>}
          </button>
        ))}
      </div>

      {aba === 'dia' && <PdvDia dia={dia} setDia={setDia} vendas={doDia} res={res} pctSemana={pctSemana} verCusto={verCusto} qtdTexto={qtdTexto} mandar={mandarResumo} recibo={abrirRecibo} editar={(v) => void editar(v)} cancelar={(v) => void cancelar(v)} deOutroDia={verCusto ? vendasDeOutroDia(doDia, pedidosCat) : []} acertarDia={acertarDia} verLucro={verLucro} compras={verLucro ? investido(config.investimentos, config.lotes, dia, dia) : null} abrirCompra={param.get('compra') === 'nova'} aoAbrirCompra={() => setParam({ aba: 'dia' }, { replace: true })} />}

      {aba === 'apps' && temApps && (
        <Suspense fallback={null}>
          <VendasApps />
        </Suspense>
      )}

      {aba === 'caixa' && (
        <div className="pv-caixa">
          <CaixaBarra />
          <CaixaDetalhe />
          <CaixasAnteriores />
        </div>
      )}

      {aba === 'vender' && (
        <div className={`pv passo-${passo}`}>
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
          {retro && <VendaOutroDia retro={retro} setRetro={setRetro} esperado={esperado} setEsperado={setEsperado} manter={manterData} setManter={setManterData} total={fech.total} itens={itens.length} />}
          <div className="pv-duas">
            <div className="pv-cardapio">
              <div className="pv-busca">
                <div className="pdv2-busca">
                  <Icon name="search" />
                  <input
                    ref={buscaRef}
                    type="search"
                    aria-label="Buscar produto ou passar o código de barras"
                    placeholder="Buscar ou passar o código"
                    value={busca}
                    autoComplete="off"
                    onChange={(e) => {
                      setBusca(e.target.value);
                      setSel(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      if (pareceEtiqueta(busca)) lerEtiqueta(busca);
                      else if (/^\d{8,14}$/.test(busca.trim()) && vendaveis.some((x) => x.ean === busca.trim())) lerCodigo(busca.trim());
                      else if (achados.length === 1) escolher(achados[0]);
                    }}
                  />
                  <button type="button" className="icon-btn" aria-label="Ler código de barras com a câmera" title="Ler com a câmera" onClick={() => setCamera(true)}>
                    <Icon name="barcode" />
                  </button>
                </div>
              </div>
              <LeitorCamera open={camera} onClose={() => setCamera(false)} onLer={lerCodigo} />
              <div className="pv-opcoes">
                <Button variant="ghost" icon="copy" aria-expanded={colar != null} onClick={() => setColar(colar == null ? '' : null)}>
                  Colar pedido do WhatsApp
                </Button>
                {!retro && <VendaOutroDia retro={retro} setRetro={setRetro} esperado={esperado} setEsperado={setEsperado} manter={manterData} setManter={setManterData} total={fech.total} itens={itens.length} />}
              </div>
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
          {pausadas.length > 0 && (
            <section className="card pv-pausadas">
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
              {vendaveis.length === 0 ? (
                <Notice tone="info">
                  Nenhum produto com preço de venda ainda. Defina os preços em <Link to="/produtos">Produtos</Link> ou <Link to="/precificacao">Precificação</Link>.
                </Notice>
              ) : (
                <>
                  {!busca.trim() && (
                    <div className="pv-cats" role="group" aria-label="Categorias">
                      {[...(topo.length >= 3 ? [['*top', 'Mais vendidos']] : []), ...cats.map((c) => [c, c]), ['*', 'Todos']].map(([id, nome]) => (
                        <button key={id} type="button" aria-pressed={catAtual === id} onClick={(e) => { e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' }); setCat(id); }}>
                          {nome}
                        </button>
                      ))}
                    </div>
                  )}
                  <PdvProdutos cartoes={cartoes} naVenda={naVenda} montar={montar} brinde={(id) => brindes.get(id)?.n} tocar={tocarProduto} />
                  {busca.trim() && !pareceEtiqueta(busca) && achados.length === 0 && <p className="muted">Nenhum produto com esse nome.</p>}
                </>
              )}
              <p className="muted small">
                <span className="so-teclado">
                  Teclado: <kbd>F2</kbd> buscar, <kbd>F4</kbd> Pix, <kbd>F8</kbd> receber.{' '}
                </span>
                O PDV é para o seu controle: não emite nota fiscal (NFC-e).
              </p>
            </div>

            <aside className="card pv-venda" id="pdv-pagamento" aria-label="Venda atual">
              <button type="button" className="link-btn pv-volta" onClick={() => irPara('vender', 'cardapio')}>
                <Icon name="chevron" size={18} /> Voltar ao cardápio
              </button>
              <header>
                <h2>{r.editando ? 'Corrigindo a venda' : 'Venda atual'}</h2>
                <button type="button" className="icon-btn" aria-label="Pausar venda" title={r.editando ? 'Uma correção não pode ser pausada: salve ou desista da correção' : 'Pausar venda'} onClick={() => { pausar(); irPara('vender', 'cardapio'); }} disabled={!r.linhas.length || !!r.editando}>
                  <Icon name="pausa" />
                </button>
                <button type="button" className="icon-btn danger" aria-label="Cancelar venda" title="Cancelar venda" onClick={() => void cancelarAtual()} disabled={!r.linhas.length && !r.pagos.length}>
                  <Icon name="x" />
                </button>
              </header>
          {sumidos.length > 0 && (
            <Notice tone="warn">
              {sumidos.length === 1 ? 'Um item desta venda' : `${sumidos.length} itens desta venda`} não {sumidos.length === 1 ? 'está mais' : 'estão mais'} na lista de produtos (ou {sumidos.length === 1 ? 'ficou' : 'ficaram'} sem preço) e não {sumidos.length === 1 ? 'entra' : 'entram'} no total. Tire {sumidos.length === 1 ? 'o item' : 'os itens'} ou cadastre de novo antes de finalizar.{' '}
              <button type="button" className="mini" onClick={() => atualizar((x) => ({ ...x, linhas: x.linhas.filter((l) => !sumidos.includes(l)) }))}>
                Tirar da venda
              </button>
            </Notice>
          )}
              {itens.length === 0 ? (
                <p className="pv-vazio">Toque num produto para começar a venda.</p>
              ) : (
                <ul className="pv-itens">{itens.map(linhaVenda)}</ul>
              )}

              <div className="pv-extras" hidden={!itens.length && !r.editando}>
                <button type="button" aria-expanded={abreC || !!r.cliente} className={r.cliente ? 'on' : ''} onClick={() => setAbreC(!abreC)}>
                  Cliente
                </button>
                <button type="button" aria-expanded={abreE || !!r.entrega} className={r.entrega ? 'on' : ''} onClick={() => setAbreE(!abreE)}>
                  Entrega
                </button>
                <button type="button" aria-expanded={abreD || !!r.desconto.valor || !!r.cupom} className={r.desconto.valor || r.cupom ? 'on' : ''} onClick={() => setAbreD(!abreD)}>
                  {cuponsProntos.length || temPanfleto ? 'Desconto ou cupom' : 'Desconto'}
                </button>
              </div>
            {(abreC || !!r.cliente || r.pagos.some((pg) => pg.forma === 'fiado')) && <label className="pdv2-cliente">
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
            </label>}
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
              {(abreE || !!r.entrega) && (
                <div className="pv-campo">
                  <span aria-hidden="true">Taxa de entrega</span>
                  <MoneyInput ariaLabel="Taxa de entrega" value={r.entrega ?? null} onChange={(v) => atualizar((x) => ({ ...x, entrega: v }))} />
                </div>
              )}
              {r.cupom ? (
                <div className="pv-cupom" role="status">
                  <span>
                    Cupom <strong>{r.cupom}</strong>
                    {cup && !cup.ok && <small className="pv-cupom-erro">{cup.erro}</small>}
                  </span>
                  <button type="button" className="link-btn" onClick={() => atualizar((x) => ({ ...x, cupom: undefined }))}>
                    Tirar
                  </button>
                </div>
              ) : abreD && (cuponsProntos.length > 0 || temPanfleto) ? (
                <div className="pv-cupons">
                  {cuponsProntos.length > 0 && (
                    <div role="group" aria-label="Cupons ativos">
                      {cuponsProntos.map((c) => (
                        <button key={c.id} type="button" onClick={() => porCupom(c.codigo)}>
                          {c.codigo} <small>−{descontoCurto(c)}</small>
                        </button>
                      ))}
                    </div>
                  )}
                  {temPanfleto && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        porCupom(codCupom);
                      }}
                    >
                      <input aria-label="Código do cupom de panfleto" placeholder="Código do panfleto" autoCapitalize="characters" autoComplete="off" value={codCupom} onChange={(e) => setCodCupom(e.target.value)} />
                      <button type="submit">Aplicar</button>
                    </form>
                  )}
                  {erroCupom && <p className="pv-cupom-erro" role="alert">{erroCupom}</p>}
                </div>
              ) : null}
              {!r.cupom && (abreD || !!r.desconto.valor) && (
                <div className="pv-campo">
                  <span aria-hidden="true">Desconto na venda</span>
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
                </div>
              )}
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
              {itens.length > 0 && (
                <>
              <dl className="pv-total">
                {fech.total !== fech.bruto && (
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{formatBRL(fech.bruto)}</dd>
                  </div>
                )}
                {fech.descontoItens + fech.desconto > 0 && (
                  <div>
                    <dt>{cup?.ok && !fech.descontoItens ? `Cupom ${cup.codigo}` : 'Descontos'}</dt>
                    <dd>− {formatBRL(fech.descontoItens + fech.desconto)}</dd>
                  </div>
                )}
                {!!r.entrega && (
                  <div>
                    <dt>Entrega</dt>
                    <dd>{formatBRL(r.entrega)}</dd>
                  </div>
                )}
                <div className="grande">
                  <dt>Total</dt>
                  <dd>{formatBRL(fech.total)}</dd>
                </div>
              </dl>

              <div className="pv-formas" role="group" aria-label="Forma de pagamento">
                {formas.map((f) => (
                  <button key={f.id} type="button" aria-pressed={r.pagos.some((pg) => pg.forma === f.id)} onClick={() => escolherForma(f.id)} disabled={!itens.length}>
                    {f.label.replace('Cartão de débito', 'Débito').replace('Crédito à vista', 'Crédito').replace('Crédito em ', 'Crédito ')}
                  </button>
                ))}
                <button type="button" aria-pressed={dividindo} disabled={!itens.length} onClick={() => atualizar((x) => (dividindo ? { ...x, dividir: false, pagos: x.pagos.slice(0, 1).map((pg) => ({ ...pg, valor: fech.total })) } : { ...x, dividir: true }))}>
                  Dividir
                </button>
              </div>
              {dividindo && r.pagos.length === 0 && <p className="muted small">Toque em cada forma e escreva quanto entrou nela.</p>}
              {soDinheiro && (
                <div className="pv-troco">
                  <div>
                    <span aria-hidden="true">Recebeu</span>
                    <MoneyInput ariaLabel="Valor recebido em Dinheiro" value={soDinheiro.valor} onChange={recebeu} />
                  </div>
                  <div role="status">
                    <span>{fech.falta > 0 ? 'Falta' : 'Troco'}</span>
                    <strong className={fech.falta > 0 ? 'falta' : ''}>{formatBRL(fech.falta > 0 ? fech.falta : fech.troco)}</strong>
                  </div>
                  {notas.length > 0 && (
                    <div className="pv-notas" role="group" aria-label="Nota recebida">
                      {notas.map((n) => (
                        <button key={n} type="button" aria-pressed={soDinheiro.valor === n} onClick={() => recebeu(n)}>
                          {formatBRL(n).replace(',00', '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {dividindo && (
                <>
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
                </>
              )}
              {fech.taxa > 0 && <p className="muted small">Taxa da maquininha: {formatBRL(fech.taxa)}. Você recebe {formatBRL(fech.liquido)}.</p>}
              {fech.excesso > 0 && <p className="pdv2-aviso">Passou {formatBRL(fech.excesso)} da conta sem dinheiro para dar troco.</p>}
              {itens.length > 0 && valorPix > 0 && !retro && r.pagos.some((pg) => pg.forma === 'pix') && (
                <section className="pdv2-pix" aria-label={`Pix de ${formatBRL(valorPix)}`}>
                  <h3>Pix de {formatBRL(valorPix)}</h3>
                  <PixBalcao orcamentoCfg={config.orcamentoCfg} valor={valorPix} txid="PDV" />
                </section>
              )}
              <Button icon="check" onClick={finalizar} disabled={!itens.length || sumidos.length > 0 || ((!!retro || dividindo) && !r.pagos.length) || (r.pagos.length > 0 && (fech.falta > 0 || fech.excesso > 0))} className="pdv-registrar">
                {r.editando ? `Salvar correção: ${formatBRL(fech.total)}` : r.pagos.length ? `Receber ${formatBRL(fech.total)}` : retro || dividindo ? 'Escolha como foi pago' : `Receber no Pix: ${formatBRL(fech.total)}`}
                {retro ? ` (${new Date(retro).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})` : ''}
              </Button>
              {!r.pagos.length && itens.length > 0 && !retro && !dividindo && <p className="muted small">Sem escolher a forma, a venda entra como Pix.</p>}
                </>
              )}
            </aside>
          </div>

          {/* celular: total e o próximo passo sempre à mão */}
          {r.linhas.length > 0 && passo === 'cardapio' && (
            <button type="button" className="pv-fixa" onClick={() => irPara('vender', 'venda')}>
              <span>
                <small>
                  {r.linhas.length} {plural(r.linhas.length, 'item', 'itens')}
                </small>
                <strong>{formatBRL(fech.total)}</strong>
              </span>
              Ver venda e receber
            </button>
          )}
        </div>
      )}

      <Modal open={!!sel || !!grupoSel} title={grupoSel ? grupoSel.grupo.nome : (sel?.nome ?? '')} onClose={() => { setSel(null); setGrupoSel(null); }}>
        {(grupoSel || (sel && inteiro)) && (
          <PdvMontar
            grupo={grupoSel}
            produto={sel}
            escolher={(p) => { setSel(p); setAdSel({}); }}
            adicionais={adsSel}
            sel={adSel}
            mudar={(id, q) => setAdSel((s) => ({ ...s, [id]: q }))}
            qtd={qtdTxt}
            mudarQtd={setQtdTxt}
            campo={qtdRef}
            total={previaSel && qtdSel ? previaSel.total + escolhaAd.preco * qtdSel : 0}
            pronto={!!previaSel}
            confirmar={confirmarSel}
          />
        )}
        {sel && !inteiro && !grupoSel && (
                      <div className="pdv-qtd">
                        <div className="pdv-modo" role="radiogroup" aria-label="Vender por">
                          <button type="button" role="radio" aria-checked={!porValor} className={!porValor ? 'on' : ''} onClick={() => { setPorValor(false); setQtdTxt(''); qtdRef.current?.focus(); }}>
                            {unidadeDeVenda(sel) === 'g' ? 'Por peso' : 'Por quantidade'}
                          </button>
                          {unidadeDeVenda(sel) !== 'un' && (
                            <button type="button" role="radio" aria-checked={porValor} className={porValor ? 'on' : ''} onClick={() => { setPorValor(true); setQtdTxt(''); qtdRef.current?.focus(); }}>
                              Por valor (R$)
                            </button>
                          )}
                        </div>
                        <div className="row-gap">
                          <label htmlFor="pdv-q">{porValor ? 'Valor (R$)' : `Quantidade (${unidadeDeVenda(sel)})`}</label>
                          <input id="pdv-q" ref={qtdRef} inputMode="decimal" value={qtdTxt} onChange={(e) => setQtdTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && confirmarSel()} autoComplete="off" placeholder={porValor ? '4,00' : ''} />
                        </div>
                        <div className="chips-add">
                          {porValor
                            ? [2, 5, 10, 20].map((a) => (
                                <button key={a} type="button" className="mini" onClick={() => setQtdTxt(String(a))}>
                                  {formatBRL(a * 100)}
                                </button>
                              ))
                            : atalhos(unidadeDeVenda(sel)).map((a) => (
                                <button key={a} type="button" className="mini" onClick={() => setQtdTxt(String(a))}>
                                  {qtdTexto(a, unidadeDeVenda(sel))}
                                </button>
                              ))}
                        </div>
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
      </Modal>
      <Modal
        open={!!adDe && !!adProduto}
        title={adProduto ? `Adicionais do ${adProduto.nome}` : ''}
        onClose={() => setAdDe(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdDe(null)}>
              Voltar
            </Button>
            <Button onClick={guardarAdicionais}>{adEscolha.preco > 0 ? `Pôr no lanche: + ${formatBRL(adEscolha.preco * (adDe?.q ?? 1))}` : 'Deixar sem adicionais'}</Button>
          </>
        }
      >
        {adDe && adLinha && (
          <>
            {adLinha.qtd > 1 && (
              <div className="pv-quantos">
                <span>Em quantos, dos {n3(adLinha.qtd)}?</span>
                <button type="button" className="icon-btn" aria-label="Menos um com adicionais" disabled={adDe.q <= 1} onClick={() => setAdDe({ ...adDe, q: adDe.q - 1 })}>
                  <Icon name="minus" />
                </button>
                <b aria-live="polite">{adDe.q}</b>
                <button type="button" className="icon-btn" aria-label="Mais um com adicionais" disabled={adDe.q >= adLinha.qtd} onClick={() => setAdDe({ ...adDe, q: adDe.q + 1 })}>
                  <Icon name="plus" />
                </button>
              </div>
            )}
            <ul className="pv-ads">
              {adOpcoes.map((a) => {
                const q = adDe.sel[a.id] ?? 0;
                const por = (n: number) => setAdDe({ ...adDe, sel: { ...adDe.sel, [a.id]: n } });
                return (
                  <li key={a.id}>
                    <span>
                      <strong>{a.nome}</strong>
                      <small className="muted">+ {formatBRL(a.preco)}</small>
                    </span>
                    <button type="button" className="icon-btn" aria-label={`Tirar ${a.nome}`} disabled={q <= 0} onClick={() => por(q - 1)}>
                      <Icon name="minus" />
                    </button>
                    <b aria-live="polite">{q}</b>
                    <button type="button" className="icon-btn" aria-label={`Pôr ${a.nome}`} disabled={q >= (a.max || 1)} onClick={() => por(q + 1)}>
                      <Icon name="plus" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Modal>
    </div>
  );
}
