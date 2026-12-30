import { useEffect, useState } from 'react';
import { formatBRL } from '../core/money';
import { DIAS_TESTE, EMAIL_ORBITEI, ITENS_GRATIS, mensagemEscolha, NOME_PACOTE, PLANOS, planosNaTela, type Pacote, type PlanosNaTela } from '../core/plano';
import { linkZapTexto } from '../core/zapLink';
import { useNuvem } from '../nuvem/NuvemProvider';
import { useDocumentTitle } from '../ui/feedback';
import { usePlano } from '../ui/plano';
import { PageHeader } from '../ui/ui';
import '../components/planos.css';

// o R$ não se separa do número na quebra de linha
const reais = (c: number) => formatBRL(c).replace(/ /g, '\u00a0');

/** O que vem em cada plano, em qual a loja está, e o pedido de troca (a equipe Orbitei confirma). */
export default function Planos() {
  useDocumentTitle('Planos');
  const { loja, servico, papel } = useNuvem();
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
  const atual: Pacote | null = s.fase === 'assinante' || s.fase === 'gratis' ? s.pacote : null;
  const pedir = (x: Pacote) => {
    const t = mensagemEscolha(nome, x);
    return p?.zap ? linkZapTexto(p.zap.length <= 11 ? `55${p.zap}` : p.zap, t) : `mailto:${EMAIL_ORBITEI}?subject=${encodeURIComponent('Plano do Orbitei')}&body=${encodeURIComponent(t)}`;
  };
  const botao = (x: Pacote, texto: string) =>
    atual === x ? <p className="pl-atual">Seu plano de hoje</p> : papel === 'dono' ? <a className="pl-bt" href={pedir(x)} target="_blank" rel="noopener noreferrer">{texto}</a> : <p className="pl-atual">Só o dono da loja troca o plano</p>;
  return (
    <div className="page">
      <PageHeader titulo="Planos" subtitulo="O preço não sobe quando você vende mais, e não há taxa por pedido. No plano mensal você cancela quando quiser, sem multa." />
      {s.fase === 'livre' && <p className="pl-livre">Sua loja está com tudo liberado.</p>}
      {(s.fase === 'teste' || s.fase === 'escolher') && (
        <section className="pl-teste" aria-label="Seu teste">
          <strong>{s.fase === 'escolher' ? 'Seu teste acabou' : s.faltam === 1 ? 'Hoje é o último dia do seu teste' : `Faltam ${s.faltam} dias do seu teste`}</strong>
          <p>{s.fase === 'teste' ? 'Você está usando o Completo inteiro, sem pagar.' : `Tudo continua funcionando por mais ${s.resta} ${s.resta === 1 ? 'dia' : 'dias'}. Se não escolher, a loja segue no Grátis.`} Nada é cobrado sozinho.</p>
          <div className="pl-barra" aria-hidden="true"><i style={{ width: `${s.fase === 'teste' ? Math.round(((DIAS_TESTE - s.faltam) / DIAS_TESTE) * 100) : 100}%` }} /></div>
        </section>
      )}
      {p && (
        <div className="pl-tres">
          {PLANOS.map((x) => (
            <section key={x.id} className={`pl ${x.id === 'completo' ? 'co' : ''}`}>
              <h2>{NOME_PACOTE[x.id]}</h2>
              <p className="pl-preco">{reais(p[x.id])} <small>por mês</small></p>
              {x.id === 'completo' && p.primeiros && atual !== 'completo' && <p className="pl-primeiros">{p.vagas === 1 ? 'Para o próximo cliente' : `Para os próximos ${p.vagas} clientes`}: {reais(p.primeiros)} enquanto continuar assinando.</p>}
              <p>{x.frase}</p>
              {x.soma && <p className="pl-soma">{x.soma}</p>}
              <ul>{x.itens.map((i) => <li key={i}>{i}</li>)}</ul>
              {botao(x.id, `Quero o ${NOME_PACOTE[x.id]}`)}
            </section>
          ))}
        </div>
      )}
      <section className="pl-gratis" aria-label="Plano Grátis">
        <strong>{atual === 'gratis' ? 'Sua loja está no Grátis' : 'Ainda não quer pagar? Fique no Grátis'}</strong>
        <p>Cardápio com seu link, até {ITENS_GRATIS} itens com foto, e o pedido chega pronto no seu WhatsApp. O rodapé leva o link do Orbitei. Ajuda pela Central de Ajuda do sistema.</p>
        {atual && atual !== 'gratis' && papel === 'dono' && <a href={pedir('gratis')} target="_blank" rel="noopener noreferrer">Mudar para o Grátis</a>}
      </section>
      <p className="muted">Subir de plano vale na hora. Descer vale a partir do próximo vencimento. Nada é apagado. O que ficou de fora fica guardado e volta inteiro se você voltar.</p>
    </div>
  );
}
