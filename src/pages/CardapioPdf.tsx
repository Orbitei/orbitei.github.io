import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useFeedback } from '../ui/feedback';
import { Button, Empty, Notice, downloadBlob } from '../ui/ui';
import { slug } from '../core/normalize';
import { cfgOrcamento, dadosPix } from '../core/orcamentos';
import { linkCardapio, montarCardapio } from '../core/vitrine';
import { nomeDaLoja } from '../components/MarcaDaLoja';
import type { FormatoCardapio, OpcoesCardapio } from '../export/cardapioPdf';

const podeMandar = (f: File) => typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [f] });

/** O cardápio da loja em PDF, montado do mesmo catálogo que o cliente vê. */
export function CardapioPdf() {
  const { state } = useApp();
  const { toast } = useFeedback();
  const nuvem = useNuvem();
  const { lista, loja, config } = state;
  const [formato, setFormato] = useState<FormatoCardapio>('celular');
  const [fundo, setFundo] = useState<'loja' | 'claro'>('loja');
  const [fotos, setFotos] = useState(true);
  const [sem, setSem] = useState<string[]>([]);
  const [previa, setPrevia] = useState<{ paginas: string[]; total: number } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const pronto = useRef<{ chave: string; dados: ArrayBuffer } | null>(null);

  const a = useMemo(
    () => montarCardapio(lista, loja, loja.logo, new Date(), { vendas: config.vendas, lotes: config.lotes, pix: dadosPix(cfgOrcamento(config.orcamentoCfg)), fidelidade: config.fidelidade, restaurante: config.restaurante }).arquivo,
    [lista, loja, config.vendas, config.lotes, config.orcamentoCfg, config.fidelidade, config.restaurante],
  );
  const nome = nomeDaLoja(loja, nuvem.loja?.nome);
  const arquivo = useMemo(() => ({ ...a, loja: { ...a.loja, nome } }), [a, nome]);
  const op: OpcoesCardapio = useMemo(() => ({ formato, fundo, fotos, semCategorias: sem, link: linkCardapio(window.location.href, formato === 'celular' ? 'whatsapp' : undefined) }), [formato, fundo, fotos, sem]);
  const chave = useMemo(() => JSON.stringify([{ ...arquivo, gerado: '' }, op]), [arquivo, op]);
  const temItens = arquivo.categorias.some((c) => c.itens.some((i) => !i.eg));
  const temFotos = arquivo.categorias.some((c) => c.itens.some((i) => i.f));
  const escuro = arquivo.loja.estilo === 'restaurante' && arquivo.loja.tema !== 'claro';
  const topo = ['Ofertas', 'Mais vendidos', 'Chegou agora'];
  const cats = arquivo.categorias.map((c) => c.nome).filter((c) => !topo.includes(c));
  const nomeArquivo = `cardapio-${slug(nome) || 'loja'}${formato === 'a4' ? '-impressao' : ''}.pdf`;
  const servico = nuvem.servico;

  async function gerar(): Promise<ArrayBuffer> {
    if (pronto.current?.chave === chave) return pronto.current.dados;
    const m = await import('../export/cardapioPdfNavegador');
    const dados = await m.gerarCardapioPdf(arquivo, loja, op, servico && nuvem.fase === 'conectado' ? servico.lerFotoGrande : undefined);
    pronto.current = { chave, dados };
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
        const m = await import('../export/cardapioPdfNavegador');
        const p = await m.previaDoPdf(dados);
        if (vivo) setPrevia(p);
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui montar o PDF.');
      } finally {
        if (vivo) setGerando(false);
      }
    }, 500);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, temItens]);

  async function baixar() {
    try {
      downloadBlob(await gerar(), nomeArquivo, 'application/pdf');
      toast('Cardápio baixado. É só mandar para os clientes.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não consegui montar o PDF.', 'erro');
    }
  }
  async function mandar() {
    try {
      const f = new File([await gerar()], nomeArquivo, { type: 'application/pdf' });
      if (podeMandar(f)) await navigator.share({ files: [f], title: `Cardápio ${nome}` });
      else {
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
  return (
    <div className="pdf-layout cp">
      <section className="card pdf-form">
        <fieldset className="opt-group">
          <legend>Para onde vai?</legend>
          <div className="cp-ops">
            {opcao(formato === 'celular', 'WhatsApp', 'Páginas do tamanho do celular, com botão para pedir', () => { setFormato('celular'); setFundo('loja'); })}
            {opcao(formato === 'a4', 'Impressão', 'Folha A4, com código para pedir pelo celular', () => { setFormato('a4'); setFundo('claro'); })}
          </div>
        </fieldset>
        <fieldset className="opt-group">
          <legend>Fundo</legend>
          <div className="cp-ops">
            {opcao(fundo === 'loja', escuro ? 'Escuro, como o catálogo' : 'Como o catálogo', 'As cores da loja', () => setFundo('loja'))}
            {opcao(fundo === 'claro', 'Branco', 'Gasta menos tinta', () => setFundo('claro'))}
          </div>
        </fieldset>
        {temFotos ? (
          <label className="check">
            <input type="checkbox" checked={fotos} onChange={(e) => setFotos(e.target.checked)} />
            <span>Mostrar as fotos dos produtos</span>
          </label>
        ) : (
          <p className="muted small">Produtos com foto deixam o cardápio bem mais bonito. Coloque em <Link to="/produtos">Produtos</Link>.</p>
        )}
        {cats.length > 1 && (
          <details>
            <summary>Escolher categorias{sem.length ? ` (${cats.length - sem.length} de ${cats.length})` : ''}</summary>
            <div className="cat-checks">
              {cats.map((c) => (
                <label key={c} className="check">
                  <input type="checkbox" checked={!sem.includes(c)} disabled={!sem.includes(c) && sem.length === cats.length - 1} onChange={(e) => setSem((x) => (e.target.checked ? x.filter((y) => y !== c) : [...x, c]))} />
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
          Entra o que está no seu catálogo: preço, foto, descrição, adicionais, horários e entrega. Produto em falta ou escondido fica de fora, e custo nunca aparece. Mudou um preço? Baixe de novo.
        </p>
      </section>
      <section className="card cp-previa" aria-label="Prévia do cardápio" aria-busy={gerando}>
        <div className="card-head">
          <h2>Prévia</h2>
          <span className="muted small" role="status">{gerando ? 'Montando…' : previa ? `${previa.total} página${previa.total === 1 ? '' : 's'}` : ''}</span>
        </div>
        {erro && <Notice tone="bad">{erro}</Notice>}
        <div className={`cp-paginas ${formato}`}>
          {(previa?.paginas ?? []).map((p, i) => (
            <img key={i} src={p} alt={`Página ${i + 1} do cardápio`} />
          ))}
        </div>
        {previa && previa.total > previa.paginas.length && <p className="muted small">E mais {previa.total - previa.paginas.length} no arquivo.</p>}
      </section>
    </div>
  );
}
