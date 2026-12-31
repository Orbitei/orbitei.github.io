import { useState } from 'react';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button, Chip, Field } from '../ui/ui';
import { formatBRL } from '../core/money';
import { ajustarCreditos, creditosNoMes, descontoPct, duracaoDias, economia, MAX_CREDITOS, MIN_CREDITOS, PACOTES_CREDITO, pedidoDeCreditos, porCredito, precoCreditos } from '../core/creditos';
import { plural } from '../core/plural';
import { Tiquete } from './Tiquete';
import { useHoje } from '../ui/hoje';
import '@fontsource-variable/caveat';
import '@fontsource-variable/dancing-script';
import './atendente.css';

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const reais = (c: number) => formatBRL(c).replace(/ /g, '\u00a0');
const num = (n: number) => n.toLocaleString('pt-BR');

/**
 * Atendente no WhatsApp: liga e desliga, escolhe os dias e compra créditos.
 * Ainda é prévia (só a equipe Orbitei vê): os créditos daqui são de teste e nada é cobrado nem enviado.
 */
export function AtendenteCreditos() {
  const { state } = useApp();
  const { toast } = useFeedback();
  const hoje = useHoje();
  const [saldo, setSaldo] = useState(0);
  const [ligado, setLigado] = useState(false);
  const [dias, setDias] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [escolha, setEscolha] = useState<number | 'outro'>(100);
  const [texto, setTexto] = useState('');
  const [pedidos, setPedidos] = useState(500);
  const [pct, setPct] = useState(40);

  const digitado = Number(texto.replace(/\D/g, ''));
  const erro = escolha === 'outro' && texto && (digitado < MIN_CREDITOS || digitado > MAX_CREDITOS) ? `Escolha de ${MIN_CREDITOS} a ${num(MAX_CREDITOS)} créditos.` : null;
  const qtd = escolha === 'outro' ? digitado : escolha;
  const vale = qtd >= MIN_CREDITOS && qtd <= MAX_CREDITOS;
  const uso = creditosNoMes(pedidos, pct, dias.length);
  const dura = vale ? duracaoDias(qtd, uso) : null;

  function pedir() {
    if (!vale) return;
    // na versão de verdade a mensagem abaixo vai para o Orbitei e o crédito entra quando o Pix é conferido
    setSaldo((s) => s + qtd);
    toast(`Prévia: ${num(qtd)} créditos de teste. Mensagem: “${pedidoDeCreditos(state.loja.nomeFantasia, qtd, reais(precoCreditos(qtd)))}”`);
    setTexto('');
  }

  return (
    <section className="card at" aria-labelledby="at-t">
      <div className="card-head">
        <h2 id="at-t">Atendente no WhatsApp</h2>
        <Chip tone="info">Prévia: só o Orbitei vê</Chip>
      </div>
      <p className="muted">O cliente que não gosta de abrir o link escreve o pedido, e o atendente anota. Você só gasta crédito quando o pedido é fechado.</p>

      <div className={`at-liga ${ligado ? 'on' : ''}`}>
        <button type="button" role="switch" aria-checked={ligado} aria-label="Automação" className="at-chave" disabled={!saldo} onClick={() => setLigado((x) => !x)}>
          <i />
        </button>
        <div>
          <strong>{ligado ? 'Automação ligada' : 'Automação desligada'}</strong>
          <span>{saldo ? `Restam ${num(saldo)} ${plural(saldo, 'pedido', 'pedidos')}` : 'Peça créditos para ligar'}</span>
        </div>
      </div>
      <fieldset className="at-dias">
        <legend>Dias em que ela atende</legend>
        <div>
          {DIAS.map((d, i) => (
            <button key={d} type="button" aria-pressed={dias.includes(i)} onClick={() => setDias((x) => (x.includes(i) ? (x.length > 1 ? x.filter((k) => k !== i) : x) : [...x, i]))}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>

      <h3>Pedir créditos</h3>
      <div className="at-pacotes" role="radiogroup" aria-label="Quantidade de créditos">
        {PACOTES_CREDITO.map((p) => (
          <button key={p.qtd} type="button" role="radio" aria-checked={escolha === p.qtd} onClick={() => setEscolha(p.qtd)}>
            <span>{p.qtd} pedidos</span>
            <strong>{reais(p.preco)}</strong>
            <Tiquete pct={descontoPct(p.qtd)} texto={`economize ${reais(economia(p.qtd))}`} />
            <small>{reais(porCredito(p.qtd))} cada</small>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={escolha === 'outro'} onClick={() => setEscolha('outro')}>
          <span>Outro total</span>
          <strong>{escolha === 'outro' && vale ? reais(precoCreditos(qtd)) : 'Escolher'}</strong>
          <small>{escolha === 'outro' && vale ? `${reais(porCredito(qtd))} cada` : `a partir de ${MIN_CREDITOS}`}</small>
        </button>
      </div>
      {escolha === 'outro' && (
        <Field label="Quantos pedidos?" erro={erro}>
          {(id) => <input id={id} className="at-qtd" inputMode="numeric" value={texto} maxLength={6} placeholder="Ex.: 75" autoFocus onChange={(e) => setTexto(e.target.value.replace(/\D/g, ''))} />}
        </Field>
      )}
      <div className="at-pedir">
        <Button disabled={!vale} onClick={pedir}>
          {vale ? `Pedir ${num(qtd)} por ${reais(precoCreditos(qtd))}` : 'Escreva a quantidade'}
        </Button>
        <span className="muted small"><b>O crédito não vence:</b> use até acabar. Pago uma vez, no Pix. Economia em relação ao pacote de {PACOTES_CREDITO[0].qtd}.</span>
      </div>

      <h3>Quanto eu gastaria?</h3>
      <div className="at-sim">
        <div className="at-regua">
          <label htmlFor="at-ped">Pedidos da loja por mês <b>{num(pedidos)}</b></label>
          <input id="at-ped" type="range" min={50} max={5000} step={50} value={pedidos} onChange={(e) => setPedidos(Number(e.target.value))} />
          <label htmlFor="at-pct">De cada 100 clientes, quantos preferem escrever <b>{pct}</b></label>
          <input id="at-pct" type="range" min={5} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} />
        </div>
        <div className="at-res" aria-live="polite">
          <header>
            <span className="at-data" aria-hidden="true"><b>{hoje.slice(8, 10)}</b><b>{hoje.slice(5, 7)}</b></span>
            <h4>Meu gasto</h4>
          </header>
          <ul>
            <li><b>{num(uso)} {plural(uso, 'crédito', 'créditos')}</b> por mês</li>
            <li>{uso < MIN_CREDITOS ? 'Menor recarga' : 'Cerca de'} <b>{reais(precoCreditos(ajustarCreditos(uso)))}</b></li>
            <li>{dura == null ? 'Escolha um pacote' : <>{num(qtd)} créditos: <b>{dura} {plural(dura, 'dia', 'dias')}</b></>}</li>
            <li>Ligada <b>{dias.length === 7 ? 'todo dia' : `${dias.length} ${plural(dias.length, 'dia', 'dias')} na semana`}</b></li>
          </ul>
        </div>
      </div>

      <details className="at-regras">
        <summary>O que gasta crédito</summary>
        <ul>
          <li><b>Gasta 1:</b> pedido que o cliente confirmou na conversa.</li>
          <li><b>Não gasta:</b> dúvida respondida, pedido feito pelo link, cliente que desistiu e resposta de alguém da loja.</li>
          <li><b>Se sobrar:</b> fica guardado para os próximos dias. Com a automação desligada, nada é gasto.</li>
          <li><b>Se acabar:</b> o atendente manda só o link, e a loja continua vendendo.</li>
        </ul>
      </details>
    </section>
  );
}
