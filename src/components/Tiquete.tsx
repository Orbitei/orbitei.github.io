import './tiquete.css';

/** Selo de promoção: sempre com o desconto arredondado para baixo e quanto a pessoa deixa de gastar. */
export function Tiquete({ pct, texto, faixa = 'Aproveite' }: { pct: number; texto: string; faixa?: string }) {
  if (pct <= 0) return null;
  return (
    <span className="tq">
      <i>{faixa}</i>
      <b>{pct}% <u>OFF</u></b>
      <span>{texto}</span>
    </span>
  );
}
