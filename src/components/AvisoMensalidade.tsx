import { Link, useLocation } from 'react-router-dom';
import { avisoDaConta, DIAS_ESSENCIAL } from '../core/plano';
import { useNuvem } from '../nuvem/NuvemProvider';
import { usePlano } from '../ui/plano';
import './planos.css';

/**
 * Mensalidade perto de vencer ou atrasada. O dono vê com o botão de pagar; o resto da equipe só fica sabendo
 * quando alguma tela para de abrir, e sem valor nem data.
 */
export function AvisoMensalidade() {
  const { papel } = useNuvem();
  const { situacao } = usePlano();
  const { pathname } = useLocation();
  const a = avisoDaConta(situacao);
  const dias = situacao.fase === 'assinante' || situacao.fase === 'parado' ? situacao.conta?.dias ?? 0 : 0;
  if (!a || pathname === '/planos') return null;
  if (papel !== 'dono') return dias < DIAS_ESSENCIAL ? null : <p className="convite" role="status"><span>Algumas telas estão fechadas agora. Fale com o dono da loja.</span></p>;
  // antes de atrasar, o aviso fica só na primeira tela
  if (dias < 1 && pathname !== '/') return null;
  return (
    <p className={`convite conta ${dias >= DIAS_ESSENCIAL ? 'forte' : ''}`} role="status">
      <span><strong>{a.titulo}.</strong> {a.texto}</span>
      <Link to="/planos?pagar=mes">Pagar</Link>
    </p>
  );
}
