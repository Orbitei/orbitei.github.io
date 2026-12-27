import { useEffect, useMemo, useRef, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button, Field, downloadBlob } from '../ui/ui';
import { mensagemDestaque, mensagemPronta, validadeDe } from '../core/divulga';
import { achadorDeBrinde, type DestaqueCasa } from '../core/destaquesCasa';
import { comPromo } from '../core/promo';
import { slug } from '../core/normalize';
import { diaLocal } from '../core/vendas';
import { useDadosArte } from './ModelarArte';

const FORMATOS = [
  { id: 'post', nome: 'WhatsApp e post', alt: 480 },
  { id: 'story', nome: 'Status e story', alt: 640 },
] as const;

/** Manda um destaque do cardápio: a arte dele vira imagem, com a validade escrita, e a mensagem sai pronta. */
export function DivulgarDestaque({ d, loja, link, ligar, previa }: { d: DestaqueCasa; loja: string; link: string; ligar: () => void; previa?: { titulo: string; frase: string; arte: string } }) {
  const { state } = useApp();
  const { fase } = useNuvem();
  const { toast } = useFeedback();
  const hoje = diaLocal(new Date());
  const venceu = !!d.ate && d.ate < hoje;
  const noAr = d.ativo && !venceu;
  const produto = state.lista.produtos.find((p) => p.id === d.produto);
  const brinde = achadorDeBrinde(state.lista.produtos, state.config.restaurante?.adicionais ?? [])(d)?.n;
  const [formato, setFormato] = useState<'post' | 'story'>('post');
  const validade = validadeDe(d.ate, hoje);
  // na imagem o botão não abre nada: vira o convite com o nome da loja
  const naArte = useMemo<DestaqueCasa>(() => {
    const pe = `Peça na ${loja}`;
    return { ...d, botao: loja && pe.length <= 24 ? pe : 'Peça pelo link', texto: validade ? [validade, d.texto.trim() || (d.tipo === 'brinde' ? 'brinde sem troca' : '')].filter(Boolean).join(' · ').slice(0, 90) : d.texto };
  }, [d, loja, validade]);
  const { dados, fotos, faltam } = useDadosArte(naArte, produto);
  const frame = useRef<HTMLIFrameElement>(null);
  const [pronto, setPronto] = useState(false);
  const [img, setImg] = useState('');
  const pedido = useRef(0);
  const feita = useRef('');
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as { tipo?: string; pedido?: number; img?: string };
      if (m?.tipo === 'cardapio-pronto') setPronto(true);
      if (m?.tipo === 'arte-pronta' && m.pedido === pedido.current) setImg(m.img || 'erro');
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, []);
  useEffect(() => {
    if (!pronto || faltam) return;
    // a loja sincroniza o tempo todo: só monta de novo se algo da arte mudou de verdade
    const chave = JSON.stringify([formato, dados.dc, dados.categorias, dados.loja.cores, dados.loja.tema, Object.keys(fotos)]);
    if (chave === feita.current) return;
    feita.current = chave;
    setImg('');
    const n = ++pedido.current;
    frame.current?.contentWindow?.postMessage({ tipo: 'cardapio-previa', dados: { ...dados, img: formato, pedido: n }, fotos }, window.location.origin);
  }, [pronto, dados, fotos, faltam, formato]);

  const preco = produto ? comPromo(produto).venda ?? undefined : undefined;
  const padrao = mensagemDestaque(d, { produto: produto?.nome, preco: d.tipo === 'recado' ? undefined : preco, antes: d.tipo === 'promocao' ? produto?.venda ?? undefined : undefined, brinde, validade });
  const [texto, setTexto] = useState('');
  const pronta = mensagemPronta(texto, loja, link, padrao);
  const arte = img.startsWith('data:') ? img : '';
  const arquivo = () => new File([Uint8Array.from(atob(arte.split(',')[1]), (c) => c.charCodeAt(0))], `${slug([d.linha1, d.linha2].join(' ')) || 'destaque'}-${formato}.jpg`, { type: 'image/jpeg' });
  const copiar = () => navigator.clipboard.writeText(pronta).then(() => true, () => false);

  /** No computador: a arte vai para a área de transferência e cola direto na conversa (Ctrl+V). */
  async function copiarArte() {
    try {
      const png = (async () => {
        const i = new Image();
        i.src = arte;
        await i.decode();
        const c = document.createElement('canvas');
        c.width = i.naturalWidth;
        c.height = i.naturalHeight;
        c.getContext('2d')!.drawImage(i, 0, 0);
        return await new Promise<Blob>((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('png'))), 'image/png'));
      })();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      toast('Arte copiada. Cole na conversa com Ctrl+V, volte aqui e copie a mensagem para pôr na legenda.');
    } catch {
      toast('Este navegador não deixou copiar a arte. Use “Baixar arte” e anexe na conversa.', 'erro');
    }
  }
  async function compartilhar() {
    const files = [arquivo()];
    // alguns aparelhos mandam só a arte e descartam o texto: a mensagem já fica copiada para colar
    const copiou = copiar();
    try {
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files, text: pronta });
        if (await copiou) toast('Se a mensagem não foi junto, é só colar: ela já está copiada.');
        return;
      }
      downloadBlob(files[0], files[0].name, files[0].type);
      toast((await copiou) ? 'Arte baixada e mensagem copiada. Anexe a arte na conversa e cole a mensagem.' : 'Arte baixada. Copie a mensagem e cole na conversa.');
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') toast('Não consegui compartilhar. Use “Copiar mensagem” e “Baixar arte”.', 'erro');
    }
  }
  const f = FORMATOS.find((x) => x.id === formato)!;
  return (
    <>
      {!noAr && (
        <div className="dv-aviso">
          <p>
            <strong>{venceu && d.ativo ? 'O prazo deste destaque acabou.' : 'Este destaque está desligado.'}</strong> Quem abrir o link não vai encontrar {d.tipo === 'recado' ? 'o aviso' : d.tipo === 'brinde' ? 'o item grátis' : 'o destaque'}. Ligue antes de mandar.
          </p>
          <Button variant="secondary" onClick={ligar}>
            {venceu || d.ate === hoje ? 'Ligar só hoje' : 'Ligar no cardápio'}
          </Button>
        </div>
      )}
      <div className="dv">
        <div className="dv-arte">
          <div className="dv-formatos" role="group" aria-label="Formato da imagem">
            {FORMATOS.map((x) => (
              <button key={x.id} type="button" className={`chip-btn ${formato === x.id ? 'on' : ''}`} aria-pressed={formato === x.id} onClick={() => setFormato(x.id)}>
                {x.nome}
              </button>
            ))}
          </div>
          {arte ? <img className="dv-pronta-img" src={arte} alt={`Arte: ${[d.chamada, d.linha1, d.linha2].filter(Boolean).join(' ')}`} /> : <span role="status">{img === 'erro' ? 'Não consegui montar a arte' : fase !== 'conectado' && !produto?.foto ? 'Entre na sua conta para ver a foto' : 'Montando a arte…'}</span>}
          <iframe ref={frame} className="dv-oficina" title="" aria-hidden="true" tabIndex={-1} style={{ height: f.alt }} src={`${import.meta.env.BASE_URL}cardapio/?preview=1`} />
        </div>
        <div className="dv-texto">
          <Field label="Mensagem" hint="Vazio = a mensagem pronta, com o nome e o preço de verdade.">
            {(id) => <textarea id={id} rows={5} maxLength={600} value={texto} placeholder={padrao} onChange={(e) => setTexto(e.target.value)} />}
          </Field>
          <div className="dv-pronta">
            <small className="muted">O cliente recebe:</small>
            <p>{pronta}</p>
          </div>
        </div>
      </div>
      {previa && (
        <div className="dv-noLink">
          <figure className="dv-link">
            <img src={`${import.meta.env.BASE_URL}${previa.arte}`} alt="Arte que aparece no link" />
            <figcaption>
              <strong>{previa.titulo}</strong>
              <small>{previa.frase}</small>
            </figcaption>
          </figure>
          <p className="small">
            <strong>A arte já vai no link.</strong> Toque em Copiar mensagem e cole na conversa. Espere a imagem aparecer em cima do texto antes de enviar.
          </p>
        </div>
      )}
      <p className="muted small">
        <strong>No celular:</strong> toque em Compartilhar. <strong>No computador:</strong> Copiar arte, cole na conversa (Ctrl+V), depois Copiar mensagem e cole na legenda, antes de enviar.
      </p>
      <div className="row-gap wrap">
        <Button icon="send" onClick={() => void compartilhar()} disabled={!arte || !noAr}>
          Compartilhar
        </Button>
        <Button variant="secondary" icon="copy" disabled={!arte || !noAr} onClick={() => void copiarArte()}>
          Copiar arte
        </Button>
        <Button variant="secondary" icon="copy" onClick={() => void copiar().then((ok) => toast(ok ? 'Mensagem copiada.' : 'Não consegui copiar. Selecione a mensagem e copie à mão.', ok ? undefined : 'erro'))}>
          Copiar mensagem
        </Button>
        <Button variant="secondary" icon="download" disabled={!arte} onClick={() => { const a = arquivo(); downloadBlob(a, a.name, a.type); }}>
          Baixar arte
        </Button>
      </div>
    </>
  );
}
