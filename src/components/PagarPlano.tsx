import { useMemo, useState } from 'react';
import { formatBRL } from '../core/money';
import { pixDaAssinatura } from '../core/assinatura';
import { mensagemPaguei, mensagemPagueiMes, NOME_PACOTE, type PacotePago, type PlanosNaTela } from '../core/plano';
import { useFeedback } from '../ui/feedback';
import { Modal } from '../ui/ui';
import { QrSvg } from './PixQr';

const reais = (c: number) => formatBRL(c).replace(/ /g, '\u00a0');

/** Dá para pagar este plano por aqui? (senão o botão de Planos segue mandando mensagem) */
export function podePagar(p: PlanosNaTela, plano: PacotePago, vaga?: number): boolean {
  return !!p.pix || !!p.cartao?.[vaga ? 'primeiros' : plano];
}

/** Pagar o plano escolhido: Pix com o valor certo ou cartão, na página de quem processa. */
export function PagarPlano({ p, plano, vaga, conta, loja, lojaId, avisar, liberar, fechar }: { p: PlanosNaTela; plano: PacotePago; vaga?: number; /** mensalidade em aberto: só o valor desta loja, no Pix */ conta?: { valor: number; vence: string }; loja: string; lojaId: string; avisar: (texto: string) => string; /** loja com telas fechadas: "Já paguei" libera na hora, uma vez */ liberar?: () => void; fechar: () => void }) {
  const { toast } = useFeedback();
  const cartao = conta ? undefined : p.cartao?.[vaga ? 'primeiros' : plano];
  const [ano, setAno] = useState(false);
  const [forma, setForma] = useState<'pix' | 'cartao'>(p.pix ? 'pix' : 'cartao');
  const mes = conta?.valor ?? vaga ?? p[plano];
  const temAno = !conta && !!p.anual && !!p.pix;
  const noAno = ano && forma === 'pix';
  const valor = noAno ? mes * p.anual! : mes;
  const pix = useMemo(() => pixDaAssinatura(p.pix, valor, lojaId), [p.pix, valor, lojaId]);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(pix ?? '');
      toast('Código Pix copiado. Cole no app do seu banco.');
    } catch {
      toast('Não deu para copiar. Leia o QR com o app do banco.', 'erro');
    }
  }
  return (
    <Modal open title={conta ? 'Pagar a mensalidade' : `Plano ${NOME_PACOTE[plano]}`} onClose={fechar}>
      <div className="pg">
        {p.pix && cartao && (
          <div className="pg-abas" role="group" aria-label="Forma de pagamento">
            <button type="button" aria-pressed={forma === 'pix'} onClick={() => setForma('pix')}>Pix</button>
            <button type="button" aria-pressed={forma === 'cartao'} onClick={() => setForma('cartao')}>Cartão</button>
          </div>
        )}
        {forma === 'pix' && temAno && (
          <div className="pg-abas fina" role="group" aria-label="Por quanto tempo">
            <button type="button" aria-pressed={!ano} onClick={() => setAno(false)}>Por mês</button>
            <button type="button" aria-pressed={ano} onClick={() => setAno(true)}>Por ano, {12 - p.anual!} meses grátis</button>
          </div>
        )}
        <p className="pg-valor"><strong>{reais(valor)}</strong> {conta ? `vence dia ${conta.vence.slice(8, 10)}/${conta.vence.slice(5, 7)}` : noAno ? 'por 12 meses' : 'por mês'}</p>
        {forma === 'pix' && pix ? (
          <>
            <div className="pg-qr"><QrSvg texto={pix} px={208} rotulo={`QR do Pix de ${reais(valor)}`} /></div>
            <button type="button" className="pg-bt" onClick={() => void copiar()}>Copiar código Pix</button>
            <p className="pg-nota">Quem recebe: {p.pix!.nome}. Confira no app antes de pagar. Não renova sozinho.</p>
          </>
        ) : (
          cartao && (
            <>
              <a className="pg-bt" href={cartao} target="_blank" rel="noopener noreferrer">Pagar no cartão</a>
              <p className="pg-nota">Abre a página segura de pagamento. O Orbitei não vê o número do seu cartão. Renova todo mês até você cancelar.</p>
            </>
          )
        )}
        <div className="pg-depois">
          <p><strong>Já pagou?</strong> {liberar ? 'Avise, e tudo volta agora por 2 dias, enquanto a gente confere.' : `Avise, e a gente confere e ${conta ? 'dá baixa' : 'libera o plano'}.`}</p>
          <a className="pg-avisar" href={avisar(conta ? mensagemPagueiMes(loja, reais(valor), conta.vence) : mensagemPaguei(loja, plano, reais(valor), forma, noAno))} target="_blank" rel="noopener noreferrer" onClick={liberar}>Já paguei</a>
        </div>
      </div>
    </Modal>
  );
}
