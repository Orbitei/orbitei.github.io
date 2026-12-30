import { useState } from 'react';
import { Link } from 'react-router-dom';
import { anoDaDeclaracao, nomeMes, resumoDoAno, textoDeclaracao, type DeclaracaoCfg } from '../core/declaracao';
import { formatBRL } from '../core/money';
import { regimeInfo } from '../core/regime';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { useLojasDoCnpj } from '../ui/lojasDoCnpj';
import { Button, Field, MoneyInput, Notice } from '../ui/ui';
import { OutrasDoCnpj } from './SuaEmpresa';
import './declaracao.css';

/** Relatórios: a receita bruta do ano, pronta para a declaração do MEI ou para o contador. */
export default function DeclaracaoAnual() {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const cfg = state.config;
  const atual = new Date().getFullYear();
  const [ano, setAno] = useState(anoDaDeclaracao);
  const cnpj = useLojasDoCnpj(ano);
  const d = cfg.declaracao ?? {};
  const mei = cfg.regime === 'mei';
  const r = resumoDoAno(cnpj.lojas, ano, d, cfg.meiAbertura);
  const nomes = cnpj.lojas.map((l) => l.nome);
  const empregado = d.empregado?.[ano];
  const mudar = (f: (x: DeclaracaoCfg) => DeclaracaoCfg) => act.config((c) => ({ ...c, declaracao: f(c.declaracao ?? {}) }));
  const valor = (campo: 'fora' | 'servicos', k: string, v: number | null) =>
    mudar((x) => {
      const m = { ...x[campo] };
      if (v && v > 0) m[k] = v;
      else delete m[k];
      return { ...x, [campo]: m };
    });
  const copiar = (t: string, oQue: string) => navigator.clipboard.writeText(t).then(() => toast(`${oQue} copiado.`)).catch(() => toast('Não deu para copiar neste navegador.', 'erro'));
  // o site da Receita pede o número sem R$
  const numero = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const aberto = ano === atual;
  const incompleto = cnpj.lendo || cnpj.falhou;
  return (
    <>
      <section className="card decl">
        <header className="decl-topo">
          <div>
            <h2>{mei ? 'Declaração anual do MEI' : 'Receita bruta do ano'}</h2>
            <p className="muted">
              {mei ? `Entrega da declaração de ${ano}: até 31/05/${ano + 1}, mesmo sem venda no ano.` : cfg.regime ? `Sua empresa está como ${regimeInfo(cfg.regime)?.rotulo}. Mande este resumo para o contador.` : 'Diga como sua empresa paga imposto para ver o limite e o prazo.'}{' '}
              {!cfg.regime && <Link to="/precificacao?aba=custos">Escolher</Link>}
            </p>
          </div>
          <Field label="Ano das vendas">
            {(id) => (
              <select id={id} value={ano} onChange={(e) => setAno(Number(e.target.value))}>
                {[atual, atual - 1, atual - 2].map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            )}
          </Field>
        </header>
        <p>Use estes valores como apoio na hora de preencher no site do governo. O Orbitei só soma as vendas lançadas aqui, então confira antes de enviar.</p>
        {cnpj.lendo && <Notice tone="info">Buscando as vendas de {ano}… Espere terminar para copiar os valores.</Notice>}
        {cnpj.falhou && <Notice tone="warn">Não consegui buscar todas as vendas de {ano}. Os valores estão incompletos: confira a internet e abra de novo.</Notice>}
        {aberto && !incompleto && <Notice tone="info">{ano} ainda não acabou: este é o valor até hoje.</Notice>}
        <dl className="decl-valores">
          {([['Comércio e indústria', r.comercio], ['Prestação de serviços', r.servicos]] as const).map(([t, v]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{formatBRL(v)}</dd>
              <Button variant="secondary" disabled={incompleto} aria-label={`Copiar ${t}`} onClick={() => void copiar(numero(v), t)}>Copiar</Button>
            </div>
          ))}
          <div className="total">
            <dt>Total do ano</dt>
            <dd>{formatBRL(r.total)}</dd>
            {mei && <p>{r.passou ? `Passou do limite de ${formatBRL(r.limite)}. Fale com o contador antes de declarar.` : `Limite do MEI: ${formatBRL(r.limite)}`}</p>}
          </div>
        </dl>
        {r.vazios.length > 0 && !incompleto && (
          <Notice tone="warn">
            Sem venda em {r.vazios.length > 3 ? `${r.vazios.length} meses de ${ano}` : r.vazios.map((m) => nomeMes(m).toLowerCase()).join(', ')}. Se vendeu fora do sistema, complete na tabela abaixo.
          </Notice>
        )}
        <div className="decl-perguntas">
          <Field label="Quanto do total foi serviço? (vazio = nada)">{(id) => <MoneyInput id={id} value={d.servicos?.[ano] ?? null} onChange={(v) => valor('servicos', String(ano), v)} />}</Field>
          <fieldset>
            <legend>Teve empregado registrado em {ano}?</legend>
            {[true, false].map((v) => (
              <label key={String(v)}>
                <input type="radio" name="decl-emp" checked={empregado === v} onChange={() => mudar((x) => ({ ...x, empregado: { ...x.empregado, [ano]: v } }))} /> {v ? 'Sim' : 'Não'}
              </label>
            ))}
          </fieldset>
        </div>
        <OutrasDoCnpj cnpj={cnpj} />
        <Button icon="copy" disabled={incompleto} onClick={() => void copiar(textoDeclaracao(r, nomes, empregado), 'Resumo')}>Copiar resumo do ano</Button>
      </section>
      <section className="card decl">
        <h2>Mês a mês</h2>
        <p className="muted">Tudo o que foi vendido e não cancelado, sem tirar custo nem taxa. Entra a taxa de entrega cobrada do cliente, e o fiado conta no dia da venda.</p>
        <div className="decl-rolar">
          <table>
            <thead>
              <tr>
                <th scope="col">Mês</th>
                {nomes.map((n, i) => <th scope="col" key={i}>{nomes.length > 1 ? n : 'No sistema'}</th>)}
                <th scope="col">Fora do sistema</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {r.meses.map((m) => (
                <tr key={m.mes}>
                  <th scope="row">{nomeMes(m.mes)}</th>
                  {m.porLoja.map((v, i) => <td key={i} data-r={nomes.length > 1 ? nomes[i] : 'No sistema'}>{formatBRL(v)}</td>)}
                  <td data-r="Fora do sistema"><MoneyInput ariaLabel={`Vendas fora do sistema em ${nomeMes(m.mes)}`} value={d.fora?.[m.mes] ?? null} onChange={(v) => valor('fora', m.mes, v)} /></td>
                  <td data-r="Total">
                    <strong>{formatBRL(m.total)}</strong>
                    {m.total > 0 && (
                      <button type="button" className="link-btn" disabled={incompleto} aria-label={`Copiar total de ${nomeMes(m.mes)}`} onClick={() => void copiar(numero(m.total), nomeMes(m.mes))}>
                        Copiar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Quem envia a declaração é você ou o contador, no site do governo.</p>
      </section>
    </>
  );
}
