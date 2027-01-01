import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LOJA_ID } from '../core/lojaAtual';
import { conviteDoDia, DIAS_ANTES, CONVITES, CONVITES_CARDAPIO, NOME_PACOTE, type Pacote } from '../core/plano';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useHoje } from '../ui/hoje';
import { usePlano } from '../ui/plano';
import './planos.css';

const CHAVE = () => `orbitei-convite-${LOJA_ID}`;
const fechado = () => {
  try {
    return localStorage.getItem(CHAVE());
  } catch {
    return null;
  }
};

/** Visão geral: um convite por dia para conhecer o Completo (só o dono, fora do Completo). E o aviso do teste, nos últimos dias. */
export function Convite() {
  const { papel, loja } = useNuvem();
  const { situacao: s, tem } = usePlano();
  const hoje = useHoje();
  const [fechou, setFechou] = useState(fechado);
  if (papel !== 'dono' || !loja) return null;
  if (s.fase === 'escolher' || (s.fase === 'teste' && s.faltam <= 5))
    return (
      <p className="convite" role="status">
        <span>{s.fase === 'teste' ? (s.faltam === 1 ? 'Hoje é o último dia do seu teste grátis.' : `Faltam ${s.faltam} dias do seu teste grátis.`) : `Seu teste grátis acabou. Você tem ${s.resta} ${s.resta === 1 ? 'dia' : 'dias'} para escolher um plano. Depois a loja pausa, e nada é apagado.`}</span>
        <Link to="/planos">Ver planos</Link>
      </p>
    );
  // mensalidade em aberto tem o aviso próprio (AvisoMensalidade)
  if (s.fase === 'assinante' && s.conta && s.conta.dias >= -DIAS_ANTES) return null;
  if (s.fase === 'parado' && s.conta) return null;
  if (s.fase === 'parado')
    return (
      <p className="convite" role="status">
        <span>Sua loja está pausada e o link não recebe pedidos. Nada foi apagado. Escolha um plano para voltar.</span>
        <Link to="/planos">Escolher plano</Link>
      </p>
    );
  const c = tem('completo') ? null : conviteDoDia(hoje, fechou, tem('plus') ? CONVITES : CONVITES_CARDAPIO);
  if (!c) return null;
  return (
    <p className="convite">
      <span>{c.texto}</span>
      <Link to="/planos">{tem('plus') ? 'Ver no Completo' : 'Ver planos'}</Link>
      <button
        type="button"
        onClick={() => {
          setFechou(hoje);
          try {
            localStorage.setItem(CHAVE(), hoje);
          } catch {
            /* sem espaço: fecha só agora */
          }
        }}
      >
        Agora não
      </button>
    </p>
  );
}

/** No lugar de uma tela ou parte que é de um plano maior. */
export function DePlanoMaior({ nome, texto, parte, desde = 'completo' }: { nome: string; texto: string; parte?: boolean; desde?: Pacote }) {
  const { situacao, etapa, trancada } = usePlano();
  const { pathname } = useLocation();
  const { papel } = useNuvem();
  // tela fechada pelo atraso, e não pelo plano
  const conta = (!!etapa && trancada(pathname)?.desde === 'parado') || (situacao.fase === 'parado' && !!situacao.conta);
  const T = parte ? 'h2' : 'h1';
  const corpo = (
    <section className="card do-completo">
      <T>{nome}</T>
      <p>{texto}</p>
      {situacao.fase !== 'parado' && !conta && <p>{desde === 'completo' ? 'Faz parte do plano Completo.' : `Vem a partir do plano ${NOME_PACOTE[desde]}.`} O que você já tinha aqui continua guardado.</p>}
      {conta ? papel === 'dono' ? <Link to="/planos?pagar=mes" className="btn btn-primary">Pagar</Link> : <p>Fale com o dono da loja.</p> : <Link to="/planos" className="btn btn-primary">Ver planos</Link>}
    </section>
  );
  return parte ? corpo : <div className="page narrow">{corpo}</div>;
}
