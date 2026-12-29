import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useFeedback } from '../ui/feedback';
import { Button, Empty, Field, Notice, downloadBlob } from '../ui/ui';
import { slug } from '../core/normalize';
import { cfgOrcamento, dadosPix } from '../core/orcamentos';
import { linkCardapio, montarCardapio, comFotosDoMonte } from '../core/vitrine';
import { nomeDaLoja } from '../components/MarcaDaLoja';
import { logoInicial } from '../ui/logo';
import { fotoCapaPdf } from '../ui/foto';
import type { OpcoesCardapio } from '../export/cardapioPdf';
import type { FundoLousa } from '../export/modelos/desenho';
import { edicaoDe, type Edicao } from '../export/modelos/edicao';
import { EditorPdf } from '../components/EditorPdf';
import { marcaDoCardapio } from '../export/modelos/conteudo';
import { guardarCapa, guardarEscolhas, guardarUltimoPdf, lerCapa, lerEscolhas, lerUltimoPdf, type EscolhasPdf, type Modelo } from '../export/modelos/guarda';

const MODELOS: { id: Modelo; nome: string; texto: string }[] = [
  { id: 'lousa', nome: 'Lousa', texto: 'Letra de giz e fotos com moldura. Serve para qualquer loja' },
  { id: 'kraft', nome: 'Kraft', texto: 'Papel rústico; as fotos viram desenho' },
  { id: 'pincelada', nome: 'Pincelada', texto: 'Preto e vermelho, com um produto gigante' },
  { id: 'faroeste', nome: 'Faroeste', texto: 'Papel antigo e cartaz de procurado' },
  { id: 'classico', nome: 'Clássico', texto: 'Simples, com as cores da loja' },
];
const FUNDOS: { id: FundoLousa; nome: string; cor: string }[] = [
  { id: 'marca', nome: 'Cor da loja', cor: '' },
  { id: 'desenhos', nome: 'Cor da loja com desenhos', cor: '' },
  { id: 'preto', nome: 'Preto', cor: '#141414' },
  { id: 'vinho', nome: 'Vinho', cor: '#5E1512' },
  { id: 'madeira', nome: 'Madeira', cor: '#2F2118' },
  { id: 'creme', nome: 'Creme (gasta menos tinta)', cor: '#FFF3DC' },
];

const podeMandar = (f: File) => typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [f] });

/** O cardápio da loja em PDF, montado do mesmo catálogo que o cliente vê. */
export function CardapioPdf() {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const nuvem = useNuvem();
  const { lista, loja, config } = state;
  const idLoja = nuvem.loja?.id ?? '';
  const [esc, setEsc] = useState<EscolhasPdf>(() => lerEscolhas(idLoja));
  const mudar = (p: Partial<EscolhasPdf>) =>
    setEsc((e) => {
      const n = { ...e, ...p };
      guardarEscolhas(idLoja, n);
      return n;
    });
  const { modelo, formato, fotos, sem } = esc;
  // os ajustes ficam com a loja (na nuvem): valem em qualquer aparelho
  const edicao = useMemo(() => (modelo === 'classico' ? {} : edicaoDe(config.cardapioPdf?.[modelo])), [config.cardapioPdf, modelo]);
  const editar = (p: Partial<Edicao> | null) => {
    if (modelo === 'classico') return;
    act.config((s) => {
      const { [modelo]: antes, ...resto } = s.cardapioPdf ?? {};
      const novo = p ? edicaoDe({ ...antes, ...p }) : {};
      return { ...s, cardapioPdf: { ...resto, ...(Object.keys(novo).length ? { [modelo]: novo } : {}) } };
    });
  };
  const [fundo, setFundo] = useState<'loja' | 'claro'>('loja');
  const [capa, setCapa] = useState('');
  const [ultimo, setUltimo] = useState(() => lerUltimoPdf(idLoja));
  const [nota, setNota] = useState<{ semDescricao: string[]; fotoCapa: number } | null>(null);
  useEffect(() => {
    let vivo = true;
    setEsc(lerEscolhas(idLoja));
    setUltimo(lerUltimoPdf(idLoja));
    void lerCapa(idLoja).then((c) => vivo && setCapa(c));
    return () => {
      vivo = false;
    };
  }, [idLoja]);
  const [previa, setPrevia] = useState<{ paginas: string[]; total: number } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  // o que já foi montado nesta visita: voltar a um modelo é na hora
  const pronto = useRef(new Map<string, { dados: ArrayBuffer; nota: typeof nota; paginas?: string[]; total?: number }>());
  useEffect(() => {
    void import('../export/cardapioPdfNavegador').then((m) => m.aquecerPrevia());
  }, []);

  const a = useMemo(
    () => montarCardapio(lista, loja, loja.logo, new Date(), { vendas: config.vendas, lotes: config.lotes, pix: dadosPix(cfgOrcamento(config.orcamentoCfg)), fidelidade: config.fidelidade, restaurante: config.restaurante }).arquivo,
    [lista, loja, config.vendas, config.lotes, config.orcamentoCfg, config.fidelidade, config.restaurante],
  );
  const nome = nomeDaLoja(loja, nuvem.loja?.nome);
  const arquivo = useMemo(() => ({ ...comFotosDoMonte(a), loja: { ...a.loja, nome } }), [a, nome]);
  const op: OpcoesCardapio = useMemo(() => ({ formato: formato === 'celular' ? 'celular' : 'a4', fundo, fotos, semCategorias: sem, link: linkCardapio(window.location.href, formato === 'a4' ? undefined : 'whatsapp') }), [formato, fundo, fotos, sem]);
  const chave = useMemo(() => JSON.stringify([{ ...arquivo, gerado: '' }, op, formato, modelo === 'classico' ? fundo : { ...esc, fundo: modelo === 'lousa' ? esc.fundo : '', frase: modelo === 'faroeste' ? esc.frase : '' }, capa, edicao]), [arquivo, op, formato, esc, modelo, fundo, capa, edicao]);
  const marca = useMemo(() => marcaDoCardapio(arquivo), [arquivo]);
  const temItens = arquivo.categorias.some((c) => c.itens.some((i) => !i.eg));
  const temFotos = arquivo.categorias.some((c) => c.itens.some((i) => i.f));
  const escuro = arquivo.loja.estilo === 'restaurante' && arquivo.loja.tema !== 'claro';
  const topo = ['Ofertas', 'Mais vendidos', 'Chegou agora'];
  const cats = arquivo.categorias.map((c) => c.nome).filter((c) => !topo.includes(c));
  const nomeArquivo = `cardapio-${slug(nome) || 'loja'}${formato === 'a4' ? '-impressao' : ''}.pdf`;
  const servico = nuvem.servico;

  async function gerar(): Promise<ArrayBuffer> {
    const ja = pronto.current.get(chave);
    if (ja) {
      setNota(ja.nota);
      return ja.dados;
    }
    const grande = servico && nuvem.fase === 'conectado' ? servico.lerFotoGrande : undefined;
    let dados: ArrayBuffer;
    let n: typeof nota = null;
    if (modelo === 'classico') {
      const m = await import('../export/cardapioPdfNavegador');
      dados = await m.gerarCardapioPdf(arquivo, loja, op, grande);
    } else {
      const m = await import('../export/modelos/preparo');
      const r = await m.gerarModelo(arquivo, { opcoes: { modelo, formato, fundo: esc.fundo, destaque: esc.destaque, frase: esc.frase, umaFolha: esc.umaFolha, fotos, semCategorias: sem, link: op.link, edicao }, logo: loja.logo || logoInicial(loja), fotoDestaque: capa, grande });
      dados = r.pdf;
      n = { semDescricao: r.semDescricao, fotoCapa: r.fotoCapa };
    }
    setNota(n);
    if (pronto.current.size > 11) pronto.current.clear();
    pronto.current.set(chave, { dados, nota: n });
    return dados;
  }

  useEffect(() => {
    if (!temItens) return;
    let vivo = true;
    const t = setTimeout(async () => {
      setGerando(true);
      setErro('');
      try {
        const dados = await gerar();
        const g = pronto.current.get(chave);
        if (g?.paginas) {
          if (vivo) setPrevia({ paginas: g.paginas, total: g.total ?? g.paginas.length });
          return;
        }
        const m = await import('../export/cardapioPdfNavegador');
        const p = await m.previaDoPdf(dados, 6, (paginas, total) => vivo && setPrevia({ paginas, total }));
        if (g) Object.assign(g, p);
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui montar o PDF.');
      } finally {
        if (vivo) setGerando(false);
      }
    }, pronto.current.has(chave) ? 0 : 200);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, temItens]);

  /** Guarda o que este PDF diz, para avisar se um preço mudar depois. */
  function anotar() {
    guardarUltimoPdf(idLoja, marca);
    setUltimo(lerUltimoPdf(idLoja));
  }
  async function baixar() {
    try {
      downloadBlob(await gerar(), nomeArquivo, 'application/pdf');
      anotar();
      toast('Cardápio baixado. É só mandar para os clientes.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não consegui montar o PDF.', 'erro');
    }
  }
  async function mandar() {
    try {
      const f = new File([await gerar()], nomeArquivo, { type: 'application/pdf' });
      if (podeMandar(f)) {
        await navigator.share({ files: [f], title: `Cardápio ${nome}` });
        anotar();
      } else {
        anotar();
        downloadBlob(await gerar(), nomeArquivo, 'application/pdf');
        toast('Este aparelho não compartilha arquivo direto. O PDF foi baixado: anexe na conversa.');
      }
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') toast('Não consegui compartilhar. Use “Baixar PDF”.', 'erro');
    }
  }

  if (!temItens)
    return (
      <Empty titulo="Ainda não há produtos no catálogo" icon="pdf" acoes={<Link to="/produtos" className="btn btn-primary">Ir para Produtos</Link>}>
        Cadastre produtos com preço de venda e o cardápio sai pronto daqui.
      </Empty>
    );

  const opcao = (on: boolean, titulo: string, texto: string, escolher: () => void) => (
    <button type="button" className="cp-op" aria-pressed={on} onClick={escolher}>
      <strong>{titulo}</strong>
      <small>{texto}</small>
    </button>
  );
  const produtos = arquivo.categorias.filter((c) => !topo.includes(c.nome)).flatMap((c) => c.itens).filter((i) => !i.eg);
  const mudou = !!ultimo && ultimo.marca !== marca;
  return (
    <div className="pdf-layout cp">
      <section className="card pdf-form">
        {mudou && (
          <Notice tone="warn">
            Algo mudou no cardápio depois do último PDF, de {new Date(ultimo.quando).toLocaleDateString('pt-BR')}. Baixe de novo e troque o que você já mandou ou imprimiu.
          </Notice>
        )}
        <fieldset className="opt-group">
          <legend>Escolha o modelo</legend>
          <div className="cp-modelos">
            {MODELOS.map((m) => (
              <button key={m.id} type="button" className="cp-modelo" aria-pressed={modelo === m.id} onClick={() => mudar({ modelo: m.id })}>
                <img src={`${import.meta.env.BASE_URL}pdf-modelos/mini-${m.id}.jpg`} alt="" loading="lazy" width={108} height={153} />
                <strong>{m.nome}</strong>
                <small>{m.texto}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="opt-group">
          <legend>Para onde vai?</legend>
          <div className="cp-ops">
            {opcao(formato === 'whats', 'WhatsApp', 'Tudo em uma página, com botão para pedir', () => { mudar({ formato: 'whats' }); setFundo('loja'); })}
            {opcao(formato === 'a4', 'Impressão', 'Folha A4, com código para pedir pelo celular', () => { mudar({ formato: 'a4' }); setFundo('claro'); })}
            {opcao(formato === 'celular', 'Em partes', 'Letra maior, dividido em telas de celular', () => { mudar({ formato: 'celular' }); setFundo('loja'); })}
          </div>
        </fieldset>
        {modelo === 'classico' && (
          <fieldset className="opt-group">
            <legend>Fundo</legend>
            <div className="cp-ops">
              {opcao(fundo === 'loja', escuro ? 'Escuro, como o catálogo' : 'Como o catálogo', 'As cores da loja', () => setFundo('loja'))}
              {opcao(fundo === 'claro', 'Branco', 'Gasta menos tinta', () => setFundo('claro'))}
            </div>
          </fieldset>
        )}
        {modelo !== 'classico' && (
          <EditorPdf
            modelo={modelo}
            nome={MODELOS.find((m) => m.id === modelo)!.nome}
            e={edicao}
            mudar={editar}
            fundos={modelo === 'lousa' ? FUNDOS.map((f) => ({ ...f, cor: f.cor || arquivo.loja.cores.p })) : undefined}
            fundo={esc.fundo}
            mudarFundo={(f) => mudar({ fundo: f as FundoLousa })}
            corLoja={arquivo.loja.cores.d}
            slogan={arquivo.loja.slogan ?? ''}
            titulo={arquivo.loja.estilo === 'restaurante' ? 'Cardápio' : 'Catálogo'}
            celular={formato === 'celular'}
            cats={cats}
            sem={sem}
            mudarSem={(x) => mudar({ sem: x })}
          />
        )}
        {temFotos ? (
          <label className="check">
            <input type="checkbox" checked={fotos} onChange={(e) => mudar({ fotos: e.target.checked })} />
            <span>Mostrar as fotos dos produtos</span>
          </label>
        ) : (
          <p className="muted small">Produtos com foto deixam o cardápio bem mais bonito. Coloque em <Link to="/produtos">Produtos</Link>.</p>
        )}
        {modelo !== 'classico' && (
          <>
            <Field label="Produto da capa">
              {(id) => (
                <select id={id} value={produtos.some((i) => i.i === esc.destaque) ? esc.destaque : ''} onChange={(e) => mudar({ destaque: e.target.value })}>
                  <option value="">Automático (o de melhor foto)</option>
                  {produtos.map((i) => (
                    <option key={i.i} value={i.i}>{i.n}</option>
                  ))}
                </select>
              )}
            </Field>
            {fotos && (
              <div className="cp-capa">
                {capa && <img src={capa} alt="Foto escolhida para a capa" />}
                <label className="btn btn-secondary">
                  {capa ? 'Trocar a foto da capa' : 'Usar outra foto na capa'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const d = await fotoCapaPdf(f);
                        setCapa(d);
                        await guardarCapa(idLoja, d);
                      } catch {
                        toast('Não consegui abrir esta foto. Tente em JPG ou PNG.', 'erro');
                      }
                    }}
                  />
                </label>
                {capa && <Button variant="ghost" onClick={() => { setCapa(''); void guardarCapa(idLoja, ''); }}>Tirar</Button>}
                <small className="muted">Foto grande e bem iluminada. {modelo === 'pincelada' || modelo === 'faroeste' ? 'Se for PNG sem fundo, o produto sai solto na página. ' : ''}Fica só neste aparelho.</small>
              </div>
            )}
            {fotos && nota && nota.fotoCapa > 0 && nota.fotoCapa < 420 && <Notice tone="warn">A foto da capa é pequena e pode sair borrada. Coloque a original em “Usar outra foto na capa” ou no produto.</Notice>}
            {modelo === 'faroeste' && <Field label="Frase do cartaz" hint="Aparece embaixo de “Procurado”. Vazio = sem frase.">{(id) => <input id={id} value={esc.frase} maxLength={50} onChange={(e) => mudar({ frase: e.target.value })} />}</Field>}
            {formato !== 'celular' && (
              <label className="check">
                <input type="checkbox" checked={esc.umaFolha} onChange={(e) => mudar({ umaFolha: e.target.checked })} />
                <span>Tentar caber em uma página só</span>
              </label>
            )}
            {formato !== 'celular' && !!nota?.semDescricao.length && (
              <Notice tone="info">Para caber em uma página, {nota.semDescricao.join(', ').replace(/, ([^,]*)$/, ' e $1')} {nota.semDescricao.length === 1 ? 'saiu' : 'saíram'} sem as descrições. Nomes e preços estão completos.</Notice>
            )}
          </>
        )}
        {modelo === 'classico' && cats.length > 1 && (
          <details>
            <summary>Escolher categorias{sem.length ? ` (${cats.filter((c) => !sem.includes(c)).length} de ${cats.length})` : ''}</summary>
            <div className="cat-checks">
              {cats.map((c) => (
                <label key={c} className="check">
                  <input type="checkbox" checked={!sem.includes(c)} disabled={!sem.includes(c) && cats.filter((x) => !sem.includes(x)).length === 1} onChange={(e) => mudar({ sem: e.target.checked ? sem.filter((y) => y !== c) : [...sem, c] })} />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          </details>
        )}
        <div className="cp-acoes">
          <Button icon="download" onClick={baixar} disabled={gerando}>Baixar PDF</Button>
          <Button variant="secondary" icon="send" onClick={mandar} disabled={gerando}>Compartilhar</Button>
        </div>
        <p className="muted small">
          Nome, descrição e preço saem iguais ao seu catálogo, e o sistema confere item por item antes de gerar. Produto em falta ou escondido fica de fora, e custo nunca aparece. Mudou um preço? Baixe de novo.
        </p>
      </section>
      <section className={`card cp-previa${previa?.total === 1 ? ' fixa' : ''}`} aria-label="Prévia do cardápio" aria-busy={gerando}>
        <div className="card-head">
          <h2>Prévia</h2>
          <span className="muted small" role="status">{gerando ? 'Montando…' : previa ? `${previa.total} página${previa.total === 1 ? '' : 's'}` : ''}</span>
        </div>
        {erro && <Notice tone="bad">{erro}</Notice>}
        <div className={`cp-paginas ${formato === 'celular' ? 'celular' : 'a4'}${previa?.total === 1 ? ' uma' : ''}`}>
          {(previa?.paginas ?? []).map((p, i) => (
            <img key={i} src={p} alt={`Página ${i + 1} do cardápio`} />
          ))}
        </div>
        {previa && previa.total > previa.paginas.length && <p className="muted small">E mais {previa.total - previa.paginas.length} no arquivo.</p>}
      </section>
    </div>
  );
}
