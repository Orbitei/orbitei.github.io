import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, MoneyInput, Notice, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { importarItens, lerCardapioTexto, type ItemLido } from '../core/cardapioTexto';
import { decodeText } from '../import/text';
import { usePapel } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';

/** Lê a foto do cardápio no próprio aparelho (nada sai do navegador). A biblioteca só baixa quando precisa. */
async function textoDaFoto(file: File, progresso: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const w = await createWorker('por', 1, { logger: (m: { status: string; progress: number }) => m.status === 'recognizing text' && progresso(m.progress) });
  try {
    const r = await w.recognize(file);
    return r.data.text;
  } finally {
    await w.terminate();
  }
}

/**
 * Trazer o cardápio, catálogo ou lista que a loja já tem (foto, PDF, texto ou digitando)
 * para dentro do catálogo. Tudo é conferido numa tabela antes de entrar.
 */
export default function TrazerCardapio() {
  useDocumentTitle('Trazer meu cardápio');
  const nav = useNavigate();
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const papel = usePapel();
  const [texto, setTexto] = useState('');
  const [itens, setItens] = useState<ItemLido[] | null>(null);
  const [lendo, setLendo] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!pode(papel, 'produtos')) return <Notice tone="warn">Só quem cuida dos produtos pode trazer o cardápio.</Notice>;

  function separar(t: string) {
    const r = lerCardapioTexto(t);
    if (!r.length) return toast('Não achei produtos nesse texto. Confira se tem um produto por linha, com o preço.', 'erro');
    setTexto(t);
    setItens(r);
  }

  async function receber(file: File | undefined) {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    try {
      if (file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        setLendo('Lendo a foto… 0%');
        separar(await textoDaFoto(file, (p) => setLendo(`Lendo a foto… ${Math.round(p * 100)}%`)));
      } else if (ext === 'pdf') {
        setLendo('Lendo o PDF…');
        const { textoDoPdf } = await import('../import/pdfTexto');
        const t = await textoDoPdf(await file.arrayBuffer());
        if (!t.trim()) {
          return toast('Este PDF não tem texto. Tire um print ou foto do cardápio e envie a imagem.', 'erro');
        }
        separar(t);
      } else {
        separar(decodeText(await file.arrayBuffer()));
      }
    } catch {
      toast('Não consegui ler este arquivo. Tente uma foto mais nítida ou cole o texto.', 'erro');
    } finally {
      setLendo(null);
    }
  }

  const mudar = (id: string, patch: Partial<ItemLido>) => setItens((cur) => cur && cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const marcados = itens?.filter((i) => i.usar && i.nome.trim()) ?? [];
  const semPreco = marcados.filter((i) => i.preco == null).length;
  const categorias = [...new Set(itens?.map((i) => i.categoria).filter(Boolean))];

  function importar() {
    if (!marcados.length) return;
    const r = importarItens(marcados, state.lista.produtos, state.lista.categorias);
    act.importacao(r.produtos, r.categorias, r.registro);
    toast(`${marcados.length} produtos entraram no catálogo. Dá para desfazer em Importar arquivo.`, 'ok');
    nav('/produtos');
  }

  if (itens)
    return (
      <section className="page trazer">
        <PageHeader
          titulo="Confira antes de entrar"
          subtitulo={`Achei ${itens.length} produtos${categorias.length ? ` em ${categorias.length} categorias` : ''}. Corrija o que estiver errado e desmarque o que não é produto.`}
          acoes={
            <>
              <Button variant="secondary" onClick={() => setItens(null)}>
                Voltar ao texto
              </Button>
              <Button icon="check" onClick={importar} disabled={!marcados.length}>
                Colocar {marcados.length} no catálogo
              </Button>
            </>
          }
        />
        {semPreco > 0 && <Notice tone="warn">{semPreco} sem preço. Eles entram assim mesmo; coloque o preço depois em Produtos.</Notice>}
        <div className="tabela-wrap">
          <table className="tabela trazer-tabela">
            <thead>
              <tr>
                <th aria-label="Usar" />
                <th>Produto</th>
                <th>Categoria</th>
                <th>Preço</th>
                <th>Descrição</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id} className={i.usar ? '' : 'apagado'}>
                  <td>
                    <input type="checkbox" checked={i.usar} aria-label={`Usar ${i.nome}`} onChange={(e) => mudar(i.id, { usar: e.target.checked })} />
                  </td>
                  <td>
                    <input className="input" value={i.nome} aria-label="Nome" onChange={(e) => mudar(i.id, { nome: e.target.value })} />
                  </td>
                  <td>
                    <input className="input" value={i.categoria} aria-label="Categoria" list="trazer-cats" onChange={(e) => mudar(i.id, { categoria: e.target.value })} />
                  </td>
                  <td className="trazer-preco">
                    <MoneyInput value={i.preco} ariaLabel="Preço" onChange={(v) => mudar(i.id, { preco: v })} />
                  </td>
                  <td>
                    <input className="input" value={i.descricao} aria-label="Descrição" onChange={(e) => mudar(i.id, { descricao: e.target.value })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="trazer-cats">
            {[...new Set([...categorias, ...state.lista.categorias])].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <p className="muted small">A descrição vai para “ingredientes” do produto e aparece no catálogo. Fotos você coloca depois em Produtos.</p>
      </section>
    );

  return (
    <section className="page trazer">
      <PageHeader titulo="Trazer meu cardápio" subtitulo="Use o cardápio, catálogo ou lista de preços que você já tem. Eu separo nome, preço, categoria e descrição, e você confere antes de entrar." />
      <div className="trazer-portas">
        <button type="button" className="entrada-soltar" onClick={() => fileRef.current?.click()} disabled={!!lendo}>
          <Icon name="upload" size={28} />
          <strong>{lendo ?? 'Enviar foto, PDF ou texto'}</strong>
          <span>Foto do cardápio impresso, print do Instagram, PDF ou arquivo .txt</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept="image/*,.pdf,application/pdf,.txt,text/plain,.csv"
          onChange={(e) => {
            receber(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <label className="trazer-colar">
        <strong>Ou cole ou digite aqui, um produto por linha</strong>
        <textarea
          className="input"
          rows={10}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={'LANCHES\nX-Burguer 18,90\npão, carne 150 g, queijo e molho da casa\nX-Bacon 24,90\n\nBEBIDAS\nRefrigerante lata 6,00'}
        />
      </label>
      <div className="row-gap">
        <Button icon="check" onClick={() => separar(texto)} disabled={!texto.trim() || !!lendo}>
          Separar os produtos
        </Button>
      </div>
      <p className="muted small">A foto é lida aqui no seu aparelho, sem enviar para ninguém. Foto reta, com boa luz, lê melhor.</p>
    </section>
  );
}
