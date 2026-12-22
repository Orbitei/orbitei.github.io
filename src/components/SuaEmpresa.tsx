import { useState } from 'react';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button, MoneyInput, NumberInput } from '../ui/ui';
import { formatBRL } from '../core/money';
import { LIMITE_MEI, LIMITE_MEI_2027, REGIMES, aplicarRegime, impostoAtual, limiteMei, regimeInfo, type RegimeLoja } from '../core/regime';

/** "Como sua empresa paga imposto?": a escolha põe o imposto certo nos custos (DAS fixo ou % das vendas). */
export function SuaEmpresa() {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const cfg = state.config;
  const regime = cfg.regime;
  const info = regimeInfo(regime);
  const atual = impostoAtual(cfg);
  const [valor, setValor] = useState<number | null>(null);
  const [fat, setFat] = useState<number | null>(null);
  const escolher = (r: RegimeLoja) => {
    setValor(null);
    act.config((s) => aplicarRegime(s, r));
    const i = regimeInfo(r);
    if (i?.sugestao) toast(i.sugestao.tipo === 'fixo' ? `DAS de ${formatBRL(i.sugestao.valor)} por mês posto nos custos fixos.` : `Imposto de ${String(i.sugestao.valor).replace('.', ',')}% posto nos custos variáveis. Confira com o contador.`);
  };
  const mei = regime === 'mei' ? limiteMei(cfg.vendas ?? []) : null;
  const ehFixo = info?.sugestao?.tipo === 'fixo';
  const pedeValor = regime && regime !== 'sem-cnpj' && regime !== 'nao-sei';

  return (
    <section className="card sua-empresa">
      <h2>Como sua empresa paga imposto?</h2>
      <p className="muted">Escolha e o imposto entra sozinho no preço: no MEI é um valor fixo por mês; nos outros, um % das vendas.</p>
      <div className="regimes" role="radiogroup" aria-label="Regime de imposto">
        {REGIMES.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={regime === r.id} className={`regime${regime === r.id ? ' on' : ''}`} onClick={() => escolher(r.id)}>
            <strong>{r.rotulo}</strong>
            <span>{r.texto}</span>
          </button>
        ))}
      </div>
      {info && <p className="regime-dica">{info.dica}</p>}
      {pedeValor && (
        <div className="regime-valor">
          <label>
            {ehFixo ? 'Valor do seu DAS por mês' : 'Seu imposto sobre as vendas'}
            {ehFixo ? (
              <MoneyInput ariaLabel="Valor do DAS por mês" value={valor ?? (atual?.tipo === 'fixo' ? atual.valor : null)} onChange={setValor} />
            ) : (
              <NumberInput ariaLabel="Imposto sobre as vendas" value={valor ?? (atual?.tipo === 'pct' ? atual.valor : 0)} suffix="%" max={40} onChange={setValor} className="w-sm" />
            )}
          </label>
          <Button variant="secondary" icon="check" disabled={valor == null} onClick={() => { act.config((s) => aplicarRegime(s, regime!, valor ?? undefined)); setValor(null); toast('Imposto atualizado nos custos.'); }}>
            Salvar valor
          </Button>
        </div>
      )}
      {cfg.custosFixos.some((c) => c.valor > 0) && cfg.rateio.metodo === 'faturamento' && !(cfg.rateio.faturamentoPrevisto > 0) && (
        <div className="regime-valor regime-fat">
          <label>
            Quanto a loja vende por mês, mais ou menos?
            <MoneyInput ariaLabel="Faturamento previsto por mês" value={fat} onChange={setFat} placeholder="Ex.: 15.000,00" />
          </label>
          <Button variant="secondary" icon="check" disabled={!(fat && fat > 0)} onClick={() => { act.config((s) => ({ ...s, rateio: { ...s.rateio, faturamentoPrevisto: fat! } })); toast('Faturamento previsto salvo: os preços sugeridos voltam a aparecer.'); }}>
            Salvar
          </Button>
          <p className="muted small">Precisa disso para dividir o {regime === 'mei' ? 'DAS' : 'custo fixo'} entre os produtos. Sem esse número o preço sugerido não aparece. Depois você ajusta em Rateio.</p>
        </div>
      )}
      {mei && (
        <div className={`mei-limite mei-${mei.estado}`}>
          <div className="mei-barra" role="meter" aria-valuemin={0} aria-valuemax={LIMITE_MEI} aria-valuenow={mei.total} aria-label="Faturamento do ano no limite do MEI">
            <span style={{ width: `${Math.min(100, mei.pct)}%` }} />
          </div>
          <p>
            <strong>{formatBRL(mei.total)}</strong> vendidos este ano pelo sistema, {String(mei.pct).replace('.', ',')}% do limite de {formatBRL(LIMITE_MEI)}.{' '}
            {mei.estado === 'passou'
              ? 'Passou do limite do MEI: fale com o contador agora para mudar de enquadramento.'
              : mei.estado === 'passa'
                ? `No ritmo de hoje, o ano fecha em cerca de ${formatBRL(mei.fimAno)}, acima do limite. Converse com o contador antes de passar.`
                : mei.estado === 'perto'
                  ? 'Está perto do limite: acompanhe.'
                  : `No ritmo de hoje, o ano fecha em cerca de ${formatBRL(mei.fimAno)}.`}{' '}
            <span className="muted">Em 2027 o limite sobe para {formatBRL(LIMITE_MEI_2027)}. Vendas feitas fora do sistema não entram nesta conta.</span>
          </p>
        </div>
      )}
    </section>
  );
}
