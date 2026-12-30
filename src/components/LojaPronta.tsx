import { useEffect, useState } from 'react';
import { lojaPronta, mensagemPronta, type ItemPronta } from '../core/implantacao';
import type { Acesso } from '../core/lojas';
import { linkZapTexto } from '../core/zapLink';
import { Button } from '../ui/ui';
import { Icon } from '../ui/icons';

type Servico = { lerCardapioPublico: (loja: string) => Promise<string>; contatoDaLoja: (loja: string) => Promise<string> };

/** O que falta para a loja do cliente estar pronta para vender, com a mensagem pedindo o que falta. */
export default function LojaPronta({ loja, servico, ultimo, avisar }: { loja: Acesso; servico: Servico; ultimo?: string; avisar: (t: string, tom?: 'erro') => void }) {
  const [json, setJson] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let vivo = true;
    servico.lerCardapioPublico(loja.id).then((j) => vivo && setJson(j)).catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [loja.id, servico]);
  if (erro) return <p className="om-vazio">Não foi possível ler o cardápio desta loja agora.</p>;
  if (json == null) return <p className="om-vazio" role="status">Olhando o cardápio da loja…</p>;
  const itens: ItemPronta[] = lojaPronta(json, ultimo);
  const feitos = itens.filter((i) => i.feito).length;
  const texto = mensagemPronta(loja.nome, itens);
  async function mandar() {
    const janela = window.open('', '_blank');
    let w = '';
    try {
      w = (await servico.contatoDaLoja(loja.id)).replace(/\D/g, '');
    } catch {
      /* suporte desligado: cai no aviso de baixo */
    }
    if (!w) {
      janela?.close();
      return avisar(`Não achei o WhatsApp de ${loja.nome}. Copie a mensagem e mande para ${loja.dono}.`, 'erro');
    }
    const url = linkZapTexto(w.length <= 11 ? '55' + w : w, texto);
    if (janela) janela.location.href = url;
    else window.location.href = url;
  }
  return (
    <div className="om-pronta">
      <p className="om-pronta-t">
        <strong>{feitos} de {itens.length}</strong> {feitos === itens.length ? 'pronta para vender' : 'prontos'}
      </p>
      <ul>
        {itens.map((i) => (
          <li key={i.id} className={i.feito ? 'ok' : ''}>
            <span className="om-pronta-i" aria-hidden="true">{i.feito && <Icon name="check" />}</span>
            <span>
              <b>{i.titulo}</b>
              <span className="sr-only">{i.feito ? ': feito. ' : ': falta. '}</span>
              <small>{i.nota}</small>
            </span>
          </li>
        ))}
      </ul>
      <div className="om-pronta-bts">
        <Button icon="send" onClick={() => void mandar()}>{feitos === itens.length ? 'Avisar que está pronta' : 'Pedir o que falta no WhatsApp'}</Button>
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(texto).then(() => avisar('Mensagem copiada.')).catch(() => avisar('Não deu para copiar neste navegador.', 'erro'))}>Copiar mensagem</Button>
      </div>
    </div>
  );
}
