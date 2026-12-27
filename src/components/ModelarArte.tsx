import './destaquesCasa.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useApp } from '../state/store';
import { Field } from '../ui/ui';
import { montarCardapio, vitrineDe } from '../core/vitrine';
import { COMBINACOES, FUNDOS_ARTE, LETRAS_ARTE, LINHA_MAX, SELO_MAX, TIPOS_DESTAQUE, type DestaqueCasa, type TresCores } from '../core/destaquesCasa';
import type { Product } from '../types';

/** Texto, letra e fundo de um destaque, com a arte de verdade ao lado (a mesma página do cliente, só com o cartão). */
export function ModelarArte({ d, mudar, produto }: { d: DestaqueCasa; mudar: (patch: Partial<DestaqueCasa>) => void; produto?: Product }) {
  const tipo = TIPOS_DESTAQUE.find((t) => t.id === d.tipo)!;
  const Escolha = ({ rotulo, itens, valor, campo }: { rotulo: string; itens: { id: string; nome: string }[]; valor: string; campo: 'letra' | 'fundo' }) => (
    <div className="mda-escolha" role="group" aria-label={rotulo}>
      <strong>{rotulo}</strong>
      {itens.map((x) => (
        <button key={x.id} type="button" className={`chip-btn${campo === 'letra' ? ` mda-l-${x.id || 'gasta'}` : ''} ${valor === x.id ? 'on' : ''}`} aria-pressed={valor === x.id} onClick={() => mudar({ [campo]: x.id || undefined })}>
          {x.nome}
        </button>
      ))}
    </div>
  );
  return (
    <div className="mda">
      <div className="mda-campos">
        <div className="form-grid">
          <Field label="Chamada em cima (opcional)" className="span-2">{(id) => <input id={id} value={d.chamada ?? ''} maxLength={LINHA_MAX} placeholder="Hoje vamos de" onChange={(e) => mudar({ chamada: e.target.value || undefined })} />}</Field>
          <Field label="Título, linha 1">{(id) => <input id={id} value={d.linha1} maxLength={LINHA_MAX} placeholder={d.tipo === 'recado' ? 'Dia 31' : 'Duplo'} onChange={(e) => mudar({ linha1: e.target.value })} />}</Field>
          <Field label="Linha 2">{(id) => <input id={id} value={d.linha2} maxLength={LINHA_MAX} placeholder={d.tipo === 'recado' ? 'até 23h' : 'Brutão'} onChange={(e) => mudar({ linha2: e.target.value })} />}</Field>
          <Field label="O que ele anuncia (frase curta)" hint={d.tipo === 'recado' ? 'Explique o aviso: “Dia 31 estamos abertos até as 23h”.' : 'Vazio = a frase ou a descrição do produto.'} className="span-2">
            {(id) => <input id={id} value={d.texto} maxLength={90} placeholder={d.tipo === 'recado' ? 'Estamos abertos no dia 31, das 18h às 23h' : 'Chegou o lanche mais pesado da casa'} onChange={(e) => mudar({ texto: e.target.value })} />}
          </Field>
          <Field label="Botão">{(id) => <input id={id} value={d.botao} maxLength={24} placeholder={tipo.botao} onChange={(e) => mudar({ botao: e.target.value })} />}</Field>
          <Field label="Selo" hint={d.tipo === 'novidade' || d.tipo === 'promocao' || d.tipo === 'brinde' ? 'Vazio = o selo automático.' : undefined}>{(id) => <input id={id} value={d.selo ?? ''} maxLength={SELO_MAX} placeholder="Fritas grátis" onChange={(e) => mudar({ selo: e.target.value || undefined })} />}</Field>
        </div>
        {Escolha({ rotulo: 'Letra', itens: LETRAS_ARTE, valor: d.letra ?? '', campo: 'letra' })}
        {Escolha({ rotulo: 'Fundo', itens: FUNDOS_ARTE, valor: d.fundo ?? '', campo: 'fundo' })}
        <div className="mda-escolha" role="group" aria-label="Cor do fundo">
          <strong>Cor</strong>
          {[false, true].map((inv) => {
            const escuro = (d.tipo === 'novidade' || d.tipo === 'combo') !== inv;
            return (
              <button key={String(inv)} type="button" className={`chip-btn ${!d.cores && !!d.inverter === inv ? 'on' : ''}`} aria-pressed={!d.cores && !!d.inverter === inv} onClick={() => mudar({ inverter: inv || undefined, cores: undefined })}>
                {escuro ? 'Escuro' : 'Cor da loja'}
              </button>
            );
          })}
          <button type="button" className={`chip-btn ${d.cores ? 'on' : ''}`} aria-pressed={!!d.cores} onClick={() => mudar({ cores: d.cores ?? COMBINACOES[0].cores })}>
            Três cores
          </button>
        </div>
        {d.cores && (
          <div className="mda-tri">
            <div className="mda-prontas" role="group" aria-label="Combinações prontas">
              {COMBINACOES.map((c) => (
                <button key={c.nome} type="button" className="mda-pronta" aria-pressed={c.cores.join() === d.cores!.join()} onClick={() => mudar({ cores: c.cores })}>
                  <span aria-hidden="true">{c.cores.map((x) => <i key={x} style={{ background: x }} />)}</span>
                  {c.nome}
                </button>
              ))}
            </div>
            <div className="mda-cores">
              {(['Dominante', 'Base', 'Contraste'] as const).map((n, i) => (
                <label key={n}>
                  <input type="color" value={d.cores![i]} onChange={(e) => mudar({ cores: d.cores!.map((x, k) => (k === i ? e.target.value : x)) as TresCores })} />
                  <span>
                    <strong>{n}</strong>
                    <small className="muted">{['fundo', 'faixa de baixo', 'título e preço'][i]}</small>
                  </span>
                </label>
              ))}
            </div>
            <p className="muted small">O texto fica claro ou escuro sozinho, para dar leitura em qualquer combinação.</p>
          </div>
        )}
      </div>
      <PreviaArte d={d} produto={produto} />
    </div>
  );
}

/** O que a página do cliente precisa para desenhar só este cartão: dados e fotos, como se já estivesse no ar. */
export function useDadosArte(d: DestaqueCasa, produto?: Product) {
  const { state } = useApp();
  const { fase, servico } = useNuvem();
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const brinde = d.brinde?.startsWith('p:') ? state.lista.produtos.find((x) => x.id === d.brinde!.slice(2)) : undefined;
  const nomes = [produto?.fotoD, produto?.fotoG, brinde?.fotoD].filter(Boolean).join(' ');
  useEffect(() => {
    if (!nomes || fase !== 'conectado' || !servico) return;
    let vivo = true;
    void Promise.all(nomes.split(' ').map(async (n) => [n, await servico.lerFotoGrande(n).catch(() => '')] as const)).then((r) => vivo && setFotos(Object.fromEntries(r.filter((x) => x[1]))));
    return () => {
      vivo = false;
    };
  }, [nomes, fase, servico]);
  const dados = useMemo(() => {
    const v = vitrineDe(state.loja);
    // só este produto e este cartão, como se já estivesse no ar
    const p = produto ? { ...produto, nome: produto.nome || 'Produto', esgotado: undefined, estoque: null } : null;
    const r = montarCardapio({ nome: '', categorias: p ? [p.categoria] : [], produtos: p ? [p, ...(brinde ? [brinde] : [])] : [] }, { ...state.loja, vitrine: { ...v, ocultos: [], casa: [{ ...d, ativo: true, ate: undefined }] } }, null, new Date(), { restaurante: state.config.restaurante });
    return { ...r.arquivo, so: 1 };
  }, [d, produto, brinde, state.loja, state.config.restaurante]);
  const faltam = nomes ? nomes.split(' ').some((n) => !fotos[n]) : false;
  return { dados, fotos, faltam: faltam && fase === 'conectado' };
}

function PreviaArte({ d, produto }: { d: DestaqueCasa; produto?: Product }) {
  const { dados, fotos } = useDadosArte(d, produto);
  const frame = useRef<HTMLIFrameElement>(null);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && (e.data as { tipo?: string })?.tipo === 'cardapio-pronto') setPronto(true);
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, []);
  useEffect(() => {
    if (pronto) frame.current?.contentWindow?.postMessage({ tipo: 'cardapio-previa', dados, fotos }, window.location.origin);
  }, [pronto, dados, fotos]);
  return (
    <div className="mda-previa">
      <iframe ref={frame} title="Prévia da arte" src={`${import.meta.env.BASE_URL}cardapio/?preview=1`} tabIndex={-1} />
      <small className="muted">É assim que o cliente vê no celular.</small>
    </div>
  );
}
