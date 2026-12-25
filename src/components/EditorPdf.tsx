import { useEffect, useState } from 'react';
import type { ModeloId } from '../export/modelos/desenho';
import { DESTAQUES, FUNDOS_PRONTOS, ordenar, PARTES, TEXTURAS, type Edicao, type Parte, type Textura } from '../export/modelos/edicao';
import { Button, Field } from '../ui/ui';

interface Props {
  modelo: ModeloId;
  nome: string;
  e: Edicao;
  /** null = volta tudo ao original */
  mudar: (p: Partial<Edicao> | null) => void;
  /** fundos próprios da Lousa */
  fundos?: { id: string; nome: string; cor: string }[];
  fundo: string;
  mudarFundo: (id: string) => void;
  corLoja: string;
  slogan: string;
  titulo: string;
  celular: boolean;
  cats: string[];
  sem: string[];
  mudarSem: (sem: string[]) => void;
}
const ORIGINAL: Record<Exclude<ModeloId, 'lousa'>, string> = { kraft: '#D0A676', pincelada: '#121011', faroeste: '#EED9A0' };
const DEST: Record<ModeloId, string> = { lousa: '#FFB52B', kraft: '#9E1F18', pincelada: '#D8261E', faroeste: '#A8261A' };

/** Cor pronta em bolinha. */
function Cor({ nome, cor, on, escolher }: { nome: string; cor: string; on: boolean; escolher: () => void }) {
  return (
    <button type="button" className="ed-cor" aria-pressed={on} onClick={escolher}>
      <i style={{ background: cor }} aria-hidden="true" />
      {nome}
    </button>
  );
}
/** Seletor livre: só aplica quando a pessoa para de arrastar, para a prévia não refazer a cada tom. */
function OutraCor({ valor, on, aplicar }: { valor: string; on: boolean; aplicar: (c: string) => void }) {
  const [v, setV] = useState(valor);
  useEffect(() => setV(valor), [valor]);
  useEffect(() => {
    if (v.toLowerCase() === valor.toLowerCase()) return;
    const t = setTimeout(() => aplicar(v.toUpperCase()), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <label className={`ed-cor ${on ? 'on' : ''}`}>
      <i style={{ background: on ? v : 'conic-gradient(#e33,#eb3,#3b5,#38d,#a4c,#e33)' }}>
        <input type="color" aria-label="Escolher outra cor" value={v.toLowerCase()} onChange={(x) => setV(x.target.value)} />
      </i>
      Outra cor
    </label>
  );
}
function Texto({ rotulo, dica, valor, original, max, mudar }: { rotulo: string; dica?: string; valor?: string; original: string; max: number; mudar: (t: string | undefined) => void }) {
  const [v, setV] = useState(valor ?? '');
  useEffect(() => setV((x) => (x.trim() === (valor ?? '').trim() ? x : (valor ?? ''))), [valor]);
  useEffect(() => {
    if (v.trim() === (valor ?? '').trim()) return;
    const t = setTimeout(() => mudar(v.trim() ? v : undefined), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return <Field label={rotulo} hint={dica}>{(id) => <input id={id} value={v} maxLength={max} placeholder={original} onChange={(x) => setV(x.target.value)} />}</Field>;
}

/** Editor do modelo escolhido: fundo, cor, textos, o que aparece e a ordem das seções. */
export function EditorPdf({ modelo, nome, e, mudar, fundos, fundo, mudarFundo, corLoja, slogan, titulo, celular, cats, sem, mudarSem }: Props) {
  const alternar = (p: Parte, mostra: boolean) => mudar({ esconder: mostra ? (e.esconder ?? []).filter((x) => x !== p) : [...(e.esconder ?? []), p] });
  const lista = ordenar([...cats, 'Adicionais'], (x) => x, e.ordem);
  const mover = (i: number, d: number) => {
    const n = [...lista];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    mudar({ ordem: n });
  };
  const prontos: { nome: string; cor: string; ver: string }[] = modelo === 'lousa' ? [] : FUNDOS_PRONTOS[modelo].map(([n, c]) => ({ nome: n, cor: c, ver: c || ORIGINAL[modelo] }));
  const destaques: [string, string][] = [...DESTAQUES.slice(0, 1), ['Da loja', corLoja.toUpperCase()], ...DESTAQUES.slice(1).filter(([, c]) => c !== corLoja.toUpperCase())];
  const corPronta = !e.cor || prontos.some((p) => p.cor === e.cor);
  const texturaPadrao: Textura | '' = modelo === 'lousa' ? '' : modelo === 'pincelada' ? 'lisa' : 'papel';
  const alterado = Object.keys(e).length > 0;
  const visiveis = cats.filter((c) => !sem.includes(c)).length;
  return (
    <fieldset className="opt-group ed">
      <legend>Editar o {nome}</legend>
      <details open>
        <summary>Fundo</summary>
        <div className="ed-cores" role="group" aria-label="Cor do fundo">
          {fundos
            ? fundos.map((f) => <Cor key={f.id} nome={f.nome} cor={f.cor} on={!e.cor && !e.textura && fundo === f.id} escolher={() => { mudarFundo(f.id); mudar({ cor: undefined, textura: undefined }); }} />)
            : prontos.map((p) => <Cor key={p.nome} nome={p.nome} cor={p.ver} on={(e.cor ?? '') === p.cor} escolher={() => mudar({ cor: p.cor || undefined })} />)}
          <OutraCor valor={e.cor ?? (modelo === 'lousa' ? (fundos?.find((f) => f.id === fundo)?.cor ?? '#333333') : ORIGINAL[modelo])} on={modelo === 'lousa' ? !!e.cor : !corPronta} aplicar={(c) => mudar({ cor: c })} />
        </div>
        <div className="ed-chips" role="group" aria-label="Textura do fundo">
          {TEXTURAS.map((t) => (
            <button key={t.id} type="button" aria-pressed={(e.textura ?? texturaPadrao) === t.id} onClick={() => mudar({ textura: t.id === texturaPadrao ? undefined : t.id })}>
              {t.nome}
            </button>
          ))}
        </div>
      </details>
      <details>
        <summary>Cor de destaque</summary>
        <p className="muted small">Títulos, tarjas e botão. A cor da letra se ajusta sozinha para continuar legível.</p>
        <div className="ed-cores" role="group" aria-label="Cor de destaque">
          {destaques.map(([n, c]) => <Cor key={n} nome={n} cor={c || DEST[modelo]} on={(e.destaque ?? '') === c} escolher={() => mudar({ destaque: c || undefined })} />)}
          <OutraCor valor={e.destaque ?? DEST[modelo]} on={!!e.destaque && !destaques.some(([, c]) => c === e.destaque)} aplicar={(c) => mudar({ destaque: c })} />
        </div>
      </details>
      <details>
        <summary>Textos</summary>
        <div className="ed-textos" key={modelo}>
          {modelo !== 'pincelada' && <Texto rotulo="Título" valor={e.titulo} original={titulo} max={18} mudar={(t) => mudar({ titulo: t })} />}
          {modelo === 'lousa' || (modelo === 'faroeste' && !celular) ? <Texto rotulo="Frase embaixo do título" valor={e.slogan} original={slogan || 'Sem frase'} max={70} mudar={(t) => mudar({ slogan: t })} /> : null}
          <Texto rotulo="Botão de pedir" dica="Aparece nos formatos para WhatsApp." valor={e.botao} original={celular ? `Pedir pelo ${titulo.toLowerCase()}` : 'Toque e peça'} max={22} mudar={(t) => mudar({ botao: t })} />
        </div>
      </details>
      <details>
        <summary>O que aparece</summary>
        <div className="ed-partes">
          {PARTES.filter((p) => !p.so || (p.so === modelo && !celular)).map((p) => (
            <label key={p.id} className="check">
              <input type="checkbox" checked={!e.esconder?.includes(p.id)} onChange={(x) => alternar(p.id, x.target.checked)} />
              <span>{p.nome}</span>
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary>Seções{sem.length ? ` (${visiveis} de ${cats.length})` : ''}</summary>
        <p className="muted small">Desmarque para tirar. As setas mudam a ordem; em uma página, o sistema ainda divide as seções entre as duas colunas.</p>
        <ul className="ed-ordem">
          {lista.map((c, i) => {
            const ad = c === 'Adicionais' && !cats.includes(c);
            const on = ad ? !e.esconder?.includes('adicionais') : !sem.includes(c);
            return (
              <li key={c}>
                <label className="check">
                  <input type="checkbox" checked={on} disabled={!ad && on && visiveis === 1} onChange={(x) => (ad ? alternar('adicionais', x.target.checked) : mudarSem(x.target.checked ? sem.filter((y) => y !== c) : [...sem, c]))} />
                  <span>{c}</span>
                </label>
                <button type="button" className="icon-btn" aria-label={`Subir ${c}`} disabled={i === 0} onClick={() => mover(i, -1)}><span aria-hidden="true">↑</span></button>
                <button type="button" className="icon-btn" aria-label={`Descer ${c}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}><span aria-hidden="true">↓</span></button>
              </li>
            );
          })}
        </ul>
      </details>
      {alterado && (
        <Button variant="ghost" icon="undo" onClick={() => mudar(null)}>
          Voltar o {nome} ao original
        </Button>
      )}
    </fieldset>
  );
}
