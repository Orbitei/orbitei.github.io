import { useEffect, useState } from 'react';
import type { StoreInfo, TipoBotao, Vitrine } from '../types';
import { botoesOcultos, botoesPadrao, linkBotao, mostrarBotao, TIPOS_BOTAO } from '../core/vitrine';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useFeedback } from '../ui/feedback';
import { adesivo } from '../ui/adesivo';
import { Button } from '../ui/ui';

const FUNDOS = [
  ['Branco pérola', '#F3F0E9'],
  ['Cinza névoa', '#E3E6E8'],
  ['Areia', '#DDCDB4'],
  ['Verde sálvia', '#B9C7B1'],
  ['Mostarda', '#EFB02E'],
  ['Terracota', '#B4512F'],
  ['Azul petróleo', '#12414A'],
  ['Vinho', '#4B1320'],
  ['Grafite', '#24272B'],
] as const;

/** Modelo do cartão de visitas: o tradicional ou o que abre, com o produto de capa. */
export function CartaoQueAbre({ v, set, foto, loja }: { v: Vitrine; set: (p: Partial<Vitrine>) => void; foto: string; loja: StoreInfo }) {
  const { servico, fase } = useNuvem();
  const { toast } = useFeedback();
  const [gravando, setGravando] = useState(false);
  // sem foto ainda: a pessoa escolheu o modelo e falta a capa (nada muda para o cliente até ela entrar)
  const [querAbrir, setQuerAbrir] = useState(false);
  useEffect(() => {
    if (v.cartao) setQuerAbrir(false);
  }, [v.cartao]);
  const abre = !!v.cartao?.abre || querAbrir;
  const botoes = v.botoes ?? botoesPadrao();
  const ocultos = botoesOcultos(v.botoes);
  // só os contatos que a loja tem: os outros não apareceriam de qualquer jeito
  const contatos = TIPOS_BOTAO.filter(
    (t) => t.tipo !== 'cardapio' && (botoes.some((b) => b.tipo === t.tipo && linkBotao(b, v, loja)) || (t.tipo === 'maps' && !!loja.endereco?.trim())),
  );
  const alternar = (tipo: TipoBotao, on: boolean) => set({ botoes: mostrarBotao(botoes, tipo, on) });
  async function escolher(f: File) {
    if (!servico || fase !== 'conectado') return toast('Entre na sua conta para guardar a foto.', 'erro');
    setGravando(true);
    try {
      const a = await adesivo(f);
      const nome = await servico.salvarFotoGrande(a.dados);
      set({ cartao: { ...v.cartao, abre: true, foto: nome, razao: a.razao } });
      toast(a.recortada ? 'Capa pronta. Veja na prévia.' : 'Capa pronta, em círculo. Com um PNG sem fundo, o contorno segue o produto.');
    } catch {
      toast('Não consegui usar esta foto. Confira a internet e tente em PNG ou JPG.', 'erro');
    } finally {
      setGravando(false);
    }
  }
  return (
    <section className="card">
      <h2>Modelo do cartão</h2>
      <div className="cp-ops" role="group" aria-label="Modelo do cartão">
        <button type="button" className="cp-op" aria-pressed={!abre} onClick={() => { setQuerAbrir(false); if (v.cartao) set({ cartao: { ...v.cartao, abre: false } }); }}>
          <strong>Tradicional</strong>
          <small>Logo em cima e os botões embaixo</small>
        </button>
        <button type="button" className="cp-op" aria-pressed={abre} onClick={() => (v.cartao ? set({ cartao: { ...v.cartao, abre: true } }) : setQuerAbrir(true))}>
          <strong>Cartão que abre</strong>
          <small>Seu produto é a capa e abre com os contatos dentro</small>
        </button>
      </div>
      {abre && (
        <div className="cp-capa ca-foto">
          {foto && <img src={foto} alt="Capa do cartão" />}
          <label className={`btn btn-${v.cartao ? 'secondary' : 'primary'}`} aria-disabled={gravando}>
            {gravando ? 'Preparando…' : v.cartao ? 'Trocar a foto da capa' : 'Escolher a foto da capa'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={gravando}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void escolher(f);
              }}
            />
          </label>
          {!v.cartao && <Button variant="ghost" onClick={() => setQuerAbrir(false)}>Cancelar</Button>}
          <small className="muted">{v.cartao ? '' : 'O cartão só muda depois que a foto entrar. '}Fica melhor com PNG sem fundo: o contorno branco segue o produto. Foto comum sai em círculo.</small>
        </div>
      )}
      {contatos.length > 0 && (
        <fieldset className="ca-mostrar">
          <legend>Contatos que aparecem</legend>
          {contatos.map((t) => (
            <label key={t.tipo}>
              <input type="checkbox" checked={!ocultos.includes(t.tipo)} onChange={(e) => alternar(t.tipo, e.target.checked)} />
              {t.tipo === 'maps' ? 'Como chegar' : t.nome}
            </label>
          ))}
          <small className="muted">Desmarcou, some do cartão e dos contatos do catálogo. Os pedidos continuam indo para o WhatsApp.</small>
        </fieldset>
      )}
      {v.cartao?.abre && (
        <fieldset className="ca-cores ca-icones">
          <legend>Logos das redes</legend>
          {([['Coloridas', undefined], ['Pretas', 'preto']] as const).map(([nome, icones]) => (
            <button key={nome} type="button" aria-pressed={v.cartao!.icones === icones} onClick={() => set({ cartao: { ...v.cartao!, icones } })}>
              <i style={{ background: icones ? '#211613' : 'conic-gradient(#25d366 0 33%, #d62976 0 66%, #e5372b 0)' }} aria-hidden="true" />
              {nome}
            </button>
          ))}
        </fieldset>
      )}
      {v.cartao?.abre && (
        <fieldset className="ca-cores">
          <legend>Cor do fundo</legend>
          {([['Do catálogo', ''], ...FUNDOS] as const).map(([nome, cor]) => (
            <button key={nome} type="button" aria-pressed={(v.cartao!.fundo ?? '') === cor} onClick={() => set({ cartao: { ...v.cartao!, fundo: cor || undefined } })}>
              <i className={cor ? '' : 'ca-auto'} style={cor ? { background: cor } : undefined} aria-hidden="true" />
              {nome}
            </button>
          ))}
          <label className={v.cartao.fundo && !FUNDOS.some((f) => f[1] === v.cartao!.fundo) ? 'on' : ''}>
            <i style={{ background: v.cartao.fundo ?? '#FFFFFF' }}>
              <input type="color" value={(v.cartao.fundo ?? '#F3F0E9').toLowerCase()} onChange={(e) => set({ cartao: { ...v.cartao!, fundo: e.target.value.toUpperCase() } })} />
            </i>
            Outra cor
          </label>
        </fieldset>
      )}
    </section>
  );
}
