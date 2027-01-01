import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatBRL } from '../core/money';
import { Tiquete } from '../components/Tiquete';
import { avisoDaConta, COMPARAR, descontoAnual, diasDeTeste, EMAIL_ORBITEI, mensagemEscolha, NOME_PACOTE, PESSOAS, PLANOS, planosNaTela, podeConfiar, porDia, RECOMENDADO, type Pacote, type PacotePago, type PlanosNaTela } from '../core/plano';
import { linkZapTexto } from '../core/zapLink';
import { codigoBR } from '../core/carteira';
import { useNuvem } from '../nuvem/NuvemProvider';
import { PagarPlano, podePagar } from '../components/PagarPlano';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { usePlano } from '../ui/plano';
import { PageHeader } from '../ui/ui';
import bloco from '../assets/planos-bloco.webp';
import tinta from '../assets/planos-tinta.webp';
import '../components/planos.css';

// o R$ não se separa do número na quebra de linha
const reais = (c: number) => formatBRL(c).replace(/ /g, '\u00a0');

/** Preço de cartaz: o número grande, com R$ e centavos pequenos. */
function Preco({ valor }: { valor: number }) {
  const [int, cent] = (valor / 100).toFixed(2).split('.');
  return (
    <p className="pl-preco">
      <span className="sr-only">{reais(valor)} por mês</span>
      <span aria-hidden="true"><small>R$</small>{int}<sup>,{cent}</sup></span>
      <em aria-hidden="true">por mês</em>
    </p>
  );
}

/** O que vem em cada plano, em qual a loja está, e o pedido de troca (a equipe Orbitei confirma). */
export default function Planos() {
  useDocumentTitle('Planos');
  const { loja, servico, papel, verPlano } = useNuvem();
  const { toast } = useFeedback();
  const [params, setParams] = useSearchParams();
  const { situacao: s } = usePlano();
  const [p, setP] = useState<PlanosNaTela | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!servico) setP(planosNaTela(null));
    else servico.lerPlanosNaTela().then((r) => vivo && setP(planosNaTela(r))).catch(() => vivo && setP(planosNaTela(null)));
    return () => {
      vivo = false;
    };
  }, [servico]);
  const nome = loja?.nome ?? 'minha loja';
  // conta em aberto: o plano continua sendo o dela, mesmo com a loja pausada
  const conta = s.fase === 'assinante' || s.fase === 'parado' ? s.conta : undefined;
  const aviso = avisoDaConta(s);
  const atual: Pacote | null = s.fase === 'assinante' ? s.pacote : conta ? loja?.pacote ?? null : null;
  const pagarMes = params.get('pagar') === 'mes' && papel === 'dono' && !!conta && !!p?.pix;
  const pagarConta = (abre: boolean) => setParams(abre ? { pagar: 'mes' } : {}, { replace: true });
  async function confiar() {
    if (!servico || !loja || !conta) return;
    try {
      await servico.confiar(loja.id, conta.vence);
      await verPlano();
      toast('Tudo voltou por 2 dias. Envie a mensagem para a gente conferir.');
    } catch {
      toast('Não deu para liberar agora. Confira a internet e tente de novo.', 'erro');
    }
  }
  const [pagando, setPagando] = useState<{ plano: PacotePago; vaga?: number } | null>(null);
  const mandar = (t: string) =>
    p?.zap ? linkZapTexto(p.zap.length <= 11 ? `55${p.zap}` : p.zap, t) : `mailto:${EMAIL_ORBITEI}?subject=${encodeURIComponent('Plano do Orbitei')}&body=${encodeURIComponent(t)}`;
  const botao = (x: PacotePago, texto: string, vaga?: number) =>
    atual === x ? <p className="pl-atual">Seu plano de hoje</p> : papel !== 'dono' ? <p className="pl-atual">Só o dono da loja troca o plano</p> : p && podePagar(p, x, vaga) ? <button type="button" className="pl-bt" onClick={() => setPagando({ plano: x, vaga })}>{texto}</button> : <a className="pl-bt" href={mandar(mensagemEscolha(nome, x))} target="_blank" rel="noopener noreferrer">{texto}</a>;
  return (
    <div className="page">
      <PageHeader titulo="Planos" subtitulo="O preço não sobe quando você vende mais, e não há taxa por pedido. Você cancela quando quiser, sem multa." />
      {s.fase === 'livre' && <p className="pl-livre">Sua loja está com tudo liberado.</p>}
      {conta && aviso && papel === 'dono' && (
        <section className="pl-teste" aria-label="Mensalidade">
          <strong>{aviso.titulo}</strong>
          <p>{aviso.texto}</p>
          <div className="pl-conta">
            {p?.pix ? (
              <button type="button" className="pg-bt" onClick={() => pagarConta(true)}>Pagar {reais(conta.valor)}</button>
            ) : (
              <a className="pg-bt" href={mandar(`Oi! Quero pagar a mensalidade do Orbitei da loja ${nome}: ${reais(conta.valor)}.`)} target="_blank" rel="noopener noreferrer">Pedir o Pix de {reais(conta.valor)}</a>
            )}
            <button type="button" className="link-btn" onClick={() => void verPlano().then(() => toast('Situação atualizada.'))}>Já paguei: ver se liberou</button>
          </div>
        </section>
      )}
      {p && conta && pagarMes && <PagarPlano p={p} plano={loja?.pacote ?? 'completo'} conta={conta} liberar={papel === 'dono' && podeConfiar(s, loja?.confianca) ? () => void confiar() : undefined} loja={nome} lojaId={loja?.id ?? ''} avisar={mandar} fechar={() => pagarConta(false)} />}
      {s.fase === 'parado' && !s.conta && (
        <section className="pl-teste" aria-label="Loja pausada">
          <strong>Sua loja está pausada</strong>
          <p>O link não recebe pedidos. Nada foi apagado: escolha um plano e tudo volta como estava.</p>
        </section>
      )}
      {(s.fase === 'teste' || s.fase === 'escolher') && (
        <section className="pl-teste" aria-label="Seu teste grátis">
          <strong>{s.fase === 'escolher' ? 'Seu teste grátis acabou' : s.faltam === 1 ? 'Hoje é o último dia do seu teste grátis' : `Faltam ${s.faltam} dias do seu teste grátis`}</strong>
          <p>{s.fase === 'teste' ? 'Você está usando o Completo inteiro, sem pagar.' : `Tudo continua funcionando por mais ${s.resta} ${s.resta === 1 ? 'dia' : 'dias'}. Se não escolher, a loja pausa de manhã, e nada é apagado.`} Nada é cobrado sozinho.</p>
          <div className="pl-barra" aria-hidden="true"><i style={{ width: `${s.fase === 'teste' ? Math.round(((diasDeTeste(loja) - s.faltam) / diasDeTeste(loja)) * 100) : 100}%` }} /></div>
        </section>
      )}
      {p && (
        <section className="pl-palco" aria-labelledby="pl-t" style={{ '--tinta': `url(${tinta})`, '--bloco': `url(${bloco})` } as React.CSSProperties}>
          <h2 id="pl-t">Escolha até onde <b>a sua loja vai</b></h2>
          <div className="pl-tres">
            {PLANOS.map((x, k) => {
              // vaga dos primeiros: o preço que a loja paga de verdade é o que aparece grande
              const vaga = x.id === 'completo' && atual !== 'completo' ? p.primeiros : undefined;
              const antes = PLANOS[k - 1];
              const dia = antes ? porDia(vaga ?? p[x.id], p[antes.id]) : porDia(p[x.id]);
              return (
                <section key={x.id} className={`pl p${k} ${x.id === RECOMENDADO ? 'meio' : ''}`} aria-label={`Plano ${NOME_PACOTE[x.id]}`}>
                  {x.id === RECOMENDADO && <p className="pl-selo">Recomendado</p>}
                  <h3><small>Plano</small> {NOME_PACOTE[x.id]}</h3>
                  <p className="pl-ganho">{x.ganho}</p>
                  <Preco valor={vaga ?? p[x.id]} />
                  <p className="pl-dia">
                    {!antes ? `Dá ${reais(dia)} por dia` : dia === 0 ? `O mesmo preço do ${NOME_PACOTE[antes.id]}` : `Só ${reais(dia)} por dia a mais que o ${NOME_PACOTE[antes.id]}`}
                  </p>
                  {vaga && <p className="pl-dia">{p.vagas === 1 ? 'Última vaga' : `${p.vagas} vagas`} com este preço. Normal: {reais(p.completo)}</p>}
                  <ul className="pl-lista">
                    {antes && <li className="tudo">Tudo do {NOME_PACOTE[antes.id]}</li>}
                    {x.destaque.map((i) => <li key={i}>{i}</li>)}
                  </ul>
                  {botao(x.id, `Quero o ${NOME_PACOTE[x.id]}`, vaga)}
                </section>
              );
            })}
          </div>
          <p className="pl-frase">Vender bem é bom. <b>Saber quanto sobra é melhor.</b></p>
        </section>
      )}
      {p && descontoAnual(p.anual) > 0 && (
        <section className="pl-anual" aria-label="Plano anual">
          <Tiquete faixa="No anual" pct={descontoAnual(p.anual)} texto={`${12 - p.anual!} meses grátis`} />
          <div>
            <h2>Pague {p.anual} meses e use 12</h2>
            <ul>
              {PLANOS.map((x) => (
                <li key={x.id}>
                  <span>{NOME_PACOTE[x.id]}</span> <b>{reais(p[x.id] * p.anual!)}</b> <small>economize {reais(p[x.id] * (12 - p.anual!))}</small>
                </li>
              ))}
            </ul>
            <p>Pago de uma vez, no Pix. Se cancelar depois dos 7 dias, o plano vai até o fim do ano pago.</p>
          </div>
        </section>
      )}
      {p && (
        <details className="pl-comparar">
          <summary>Comparar tudo</summary>
          <div className="pl-tabela">
            <table>
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Recurso</span></th>
                  {PLANOS.map((x) => <th key={x.id} scope="col">{NOME_PACOTE[x.id]}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Pessoas na equipe</th>
                  {PLANOS.map((x) => <td key={x.id}>{PESSOAS[x.id]}</td>)}
                </tr>
                {COMPARAR.map((l) => (
                  <tr key={l.nome}>
                    <th scope="row">{l.nome}</th>
                    {l.em.map((sim, k) => <td key={PLANOS[k].id}>{sim ? <i className="pl-sim" role="img" aria-label="Tem" /> : <span aria-label="Não tem">–</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {!!loja?.codigo && <p className="muted">Seu código de cliente no Orbitei: <strong>{codigoBR(loja.codigo)}</strong>. Informe ao falar com o suporte.</p>}
      <p className="muted">Subir de plano vale assim que o pagamento é conferido. Descer vale a partir do próximo vencimento. Nada é apagado. O que ficou de fora fica guardado e volta inteiro se você voltar.</p>
      {p && pagando && <PagarPlano p={p} plano={pagando.plano} vaga={pagando.vaga} loja={nome} lojaId={loja?.id ?? ''} avisar={mandar} fechar={() => setPagando(null)} />}
    </div>
  );
}
