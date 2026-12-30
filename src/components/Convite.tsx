import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LOJA_ID } from '../core/lojaAtual';
import { conviteDoDia, NOME_PACOTE, type Pacote } from '../core/plano';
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
        <span>{s.fase === 'teste' ? (s.faltam === 1 ? 'Hoje é o último dia do seu teste.' : `Faltam ${s.faltam} dias do seu teste.`) : s.resta > 0 ? `Seu teste acabou. Escolha um plano em até ${s.resta} ${s.resta === 1 ? 'dia' : 'dias'} para o cardápio continuar recebendo pedidos.` : 'Seu teste acabou. Escolha um plano para o cardápio não parar de receber pedidos.'}</span>
        <Link to="/planos">Ver planos</Link>
      </p>
    );
  const c = tem('completo') ? null : conviteDoDia(hoje, fechou);
  if (!c) return null;
  return (
    <p className="convite">
      <span>{c.texto}</span>
      <Link to="/planos">Ver no Completo</Link>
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
  const T = parte ? 'h2' : 'h1';
  const corpo = (
    <section className="card do-completo">
      <T>{nome}</T>
      <p>{texto}</p>
      <p>{desde === 'completo' ? 'Faz parte do plano Completo.' : `Vem a partir do plano ${NOME_PACOTE[desde]}.`} O que você já tinha aqui continua guardado.</p>
      <Link to="/planos" className="btn btn-primary">Ver planos</Link>
    </section>
  );
  return parte ? corpo : <div className="page narrow">{corpo}</div>;
}
