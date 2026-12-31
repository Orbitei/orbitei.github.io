import { useState } from 'react';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Field, Notice, PageHeader } from '../ui/ui';
import { EVENTOS, enviarEvento, segredoNovo, webhookOk, type Integracoes as Cfg } from '../core/eventos';
import { AtendenteCreditos } from '../components/AtendenteCreditos';
import { ehOminis } from '../core/lojas';
import { useNuvem } from '../nuvem/NuvemProvider';
import { LOJA_ID } from '../core/lojaAtual';

const VAZIO: Cfg = { ativo: false, webhook: '', segredo: '', eventos: ['pedido.novo'] };

/** Automação (beta): manda avisos de pedidos para Make, n8n, Zapier ou outro sistema. */
export default function Integracoes() {
  useDocumentTitle('Automação');
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const { email } = useNuvem();
  // o atendente ainda não atende de verdade: até lá, só a equipe Orbitei vê a área dele
  const previa = ehOminis(email ?? '') || import.meta.env.VITE_PREVIA_ATENDENTE === '1';
  const salvo = state.config.integracoes ?? VAZIO;
  const [c, setC] = useState<Cfg>(() => ({ ...salvo, segredo: salvo.segredo || segredoNovo() }));
  const [ver, setVer] = useState(false);
  const mudou = JSON.stringify(c) !== JSON.stringify(salvo);
  const urlRuim = !!c.webhook && !webhookOk(c.webhook);

  function salvar() {
    if (urlRuim) return;
    act.config((x) => ({ ...x, integracoes: { ...c, ativo: c.ativo && webhookOk(c.webhook) } }));
    toast('Automação salva.');
  }
  async function testar() {
    if (!webhookOk(c.webhook)) return;
    try {
      await enviarEvento(c, { id: `teste:${Date.now()}`, tipo: 'teste', quando: new Date().toISOString(), loja: LOJA_ID, dados: { mensagem: 'Teste do Orbitei: se você recebeu isto, a automação está ligada.' } });
      toast('Aviso de teste mandado. Confira no sistema que recebe.');
    } catch {
      toast('Não foi possível mandar. Confira o endereço e a internet.', 'erro');
    }
  }

  return (
    <div className="page narrow">
      <PageHeader titulo="Automação" subtitulo="Avise outro sistema quando chegar pedido: planilha, Make, n8n, Zapier ou uma mensagem automática no WhatsApp." />
      {previa && <AtendenteCreditos />}
      {previa && <h2 className="at-outros">Avisos para outros sistemas</h2>}
      <section className="card form-grid">
        <Notice tone="info">
          Beta: os avisos saem do aparelho que está com o painel aberto. Com o painel fechado, nada sai. Cada aviso tem um id para o outro sistema ignorar repetidos.
        </Notice>
        <label className="check">
          <input type="checkbox" checked={c.ativo} onChange={(e) => setC({ ...c, ativo: e.target.checked })} />
          <span>Ligar os avisos</span>
        </label>
        <Field label="Endereço que recebe (webhook)" hint="Copie do Make, n8n ou Zapier. Começa com https://" erro={urlRuim ? 'Use um endereço que comece com https://' : null}>
          {(id) => <input id={id} value={c.webhook} onChange={(e) => setC({ ...c, webhook: e.target.value.trim() })} placeholder="https://" inputMode="url" autoCapitalize="none" spellCheck={false} />}
        </Field>
        <fieldset className="omi-extras">
          <legend>Quando avisar</legend>
          {EVENTOS.map((ev) => (
            <label key={ev.id} className="check">
              <input type="checkbox" checked={c.eventos.includes(ev.id)} onChange={(e) => setC({ ...c, eventos: e.target.checked ? [...c.eventos, ev.id] : c.eventos.filter((x) => x !== ev.id) })} />
              <span>
                {ev.nome} <span className="muted small">{ev.texto}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label="Senha da assinatura" hint="O outro sistema confere o campo assinatura (HMAC-SHA256) com esta senha para saber que o aviso veio da sua loja.">
          {(id) => (
            <div className="linha-acoes">
              <input id={id} type={ver ? 'text' : 'password'} value={c.segredo} readOnly spellCheck={false} />
              <Button variant="ghost" onClick={() => setVer((v) => !v)}>
                {ver ? 'Esconder' : 'Mostrar'}
              </Button>
              <Button variant="ghost" onClick={() => setC({ ...c, segredo: segredoNovo() })}>
                Gerar outra
              </Button>
            </div>
          )}
        </Field>
        <div className="linha-acoes">
          <Button disabled={!mudou || urlRuim} onClick={salvar}>
            Salvar
          </Button>
          <Button variant="secondary" icon="send" disabled={!webhookOk(c.webhook)} onClick={() => void testar()}>
            Mandar um teste
          </Button>
        </div>
        <details className="muted small">
          <summary>O que chega no outro sistema</summary>
          <p>
            Um formulário com dois campos: <code>evento</code> (texto JSON com id, tipo, quando, loja e dados do pedido: cliente, itens, total, cupom e situação) e <code>assinatura</code>.
          </p>
        </details>
      </section>
    </div>
  );
}
