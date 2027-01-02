import { useState } from 'react';
import { Button, Chip, Field, MoneyInput, NumberInput } from '../ui/ui';
import { formatBRL } from '../core/money';
import { newId } from '../core/normalize';
import { zapCompleto, type CanalId } from '../core/canais';
import { DIAS_ESSENCIAL, DIAS_LEVE, DIAS_PAUSA, EMAIL_ORBITEI } from '../core/plano';
import { CARTOES, faltaNoPix, linkCartao, pixServe, type CartaoId, type PixOrbitei } from '../core/assinatura';
import { useFeedback } from '../ui/feedback';
import { CATALOGO_PADRAO,
  cobrancasUnicas,
  comPlanosNovos,
  desfazerUltimo,
  prontaParaPagar,
  receber,
  mensalidade,
  mesAPagar,
  pontualidade,
  precosDoCartao,
  situacao,
  textoCobranca,
  venceEm,
  valorCobranca,
  type CatalogoComercial,
  type FichaCliente,
  type PacoteExtra,
  type PlanoComercial,
  type Situacao,
} from '../core/comercial';

const CANAIS: { id: CanalId; nome: string; onde: string }[] = [
  { id: 'vendas', nome: 'WhatsApp de vendas', onde: 'Aparece no site, para quem ainda não é cliente.' },
  { id: 'suporte', nome: 'WhatsApp de suporte', onde: 'Aparece na Ajuda e em Planos, só para o lojista.' },
];

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const mesBR = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] ?? ''}/${mes.slice(0, 4)}`;
export const diaBR = (iso: string) => iso.split('-').reverse().join('/');

/** Selo da situação do pagamento. */
export function SeloPagamento({ s, auto, livre, pausada }: { s: Situacao; /** a loja avisa e bloqueia sozinha */ auto?: boolean; /** de antes dos planos: nada a cobrar nem a pausar */ livre?: boolean; /** parada pela equipe, sem dever nada */ pausada?: boolean }) {
  if (pausada) return <Chip tone="info">Pausada, sem cobrança</Chip>;
  if (livre && (s.tipo === 'teste' || s.tipo === 'decidir')) return <Chip tone="info">Liberada, sem cobrança</Chip>;
  if (s.tipo === 'teste') return <Chip tone="info">Teste: {s.faltam === 1 ? 'falta 1 dia' : `faltam ${s.faltam} dias`}</Chip>;
  if (s.tipo === 'decidir') return <Chip tone="warn">Teste acabou: falta decidir</Chip>;
  if (s.tipo === 'em-dia') return <Chip tone="ok">Em dia · próximo {diaBR(s.proximo).slice(0, 5)}</Chip>;
  if (s.tipo === 'vence-logo') return <Chip tone="warn">{s.faltam === 0 ? 'Vence hoje' : `Vence em ${s.faltam} dia${s.faltam > 1 ? 's' : ''}`}</Chip>;
  const chip = <Chip tone="bad">{`Atrasada ${s.dias} dia${s.dias === 1 ? '' : 's'}`}</Chip>;
  const acao = auto ? (s.dias >= DIAS_PAUSA ? 'Conferir a pausa' : s.dias >= DIAS_ESSENCIAL ? 'No essencial' : s.dias >= DIAS_LEVE ? 'Telas fechadas' : '') : s.acao === 'pausar' ? 'Hora de pausar' : s.acao === 'lembrar' ? 'Mandar lembrete' : '';
  return acao ? (
    <span className="om-pag-cel">
      {chip}
      <span className="om-pag-acao">{acao}</span>
    </span>
  ) : (
    chip
  );
}

const entreHoje = (de: string, hoje: string) => (Date.parse(hoje) - Date.parse(de)) / 864e5;
/** Ficha comercial de uma loja: plano, pacotes, vencimento, pagamentos e anotações. */
export function FichaEditor({ ficha, cat, hoje, salvar, salvando, fundadores = 0 }: { ficha: FichaCliente; cat: CatalogoComercial; hoje: string; salvar: (f: FichaCliente) => void; salvando: boolean; fundadores?: number }) {
  const [f, setF] = useState(ficha);
  const mudou = JSON.stringify(f) !== JSON.stringify(ficha);
  const set = (p: Partial<FichaCliente>) => setF((x) => ({ ...x, ...p }));
  const mes = mesAPagar(prontaParaPagar(f, hoje), hoje, cat);
  const ultimo = f.pagamentos.at(-1);
  const pago = !!ultimo && entreHoje(ultimo.pagoEm, hoje) <= 7;
  const valor = mensalidade(f, cat);
  const pont = pontualidade(f);
  const unicas = cobrancasUnicas(f, cat);
  const { toast } = useFeedback();
  const cobranca = valor > 0 ? textoCobranca(f, cat, venceEm(mes, f.vencimento)) : null;
  async function copiarCobranca() {
    try {
      await navigator.clipboard.writeText(cobranca ?? '');
      toast('Cobrança copiada. Cole na conversa com a loja.');
    } catch {
      toast('Não deu para copiar.', 'erro');
    }
  }
  return (
    <div className="omi-ficha">
      <div className="omi-ficha-grade">
        <Field label="Plano">
          {(id) => (
            <select id={id} value={f.planoId} onChange={(e) => set({ planoId: e.target.value })}>
              {cat.planos.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.ativo && p.id !== f.planoId}>
                  {p.nome} · {formatBRL(p.preco)}/mês{p.ativo ? '' : ' (fora de venda)'}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Vence todo dia" hint="De 1 a 28.">
          {(id) => <NumberInput id={id} value={f.vencimento} onChange={(v) => set({ vencimento: Math.min(28, Math.max(1, Math.round(v ?? 10))) })} />}
        </Field>
        <Field label="Começo da assinatura" hint="Antes disso a loja está em teste.">
          {(id) => <input id={id} type="date" value={f.inicio} onChange={(e) => e.target.value && set({ inicio: e.target.value })} />}
        </Field>
        <Field label="Valor combinado (opcional)" hint="Um valor fechado que vale no lugar de tudo (plano, pacotes, fundador e anual). Vazio = calcula sozinho.">
          {(id) => <MoneyInput id={id} value={f.valorEspecial ?? null} onChange={(v) => setF((x) => { const { valorEspecial: _v, ...r } = x; return v == null ? r : { ...r, valorEspecial: v }; })} />}
        </Field>
      </div>
      <div className="omi-extras">
        <label className="check">
          <input
            type="checkbox"
            checked={!!f.fundador}
            disabled={!f.fundador && !ficha.fundador && fundadores >= cat.fundador.vagas}
            onChange={(e) => setF((x) => { const { fundador: _f, ...r } = x; return e.target.checked ? { ...r, fundador: true } : r; })}
          />
          <span>
            Preço de fundador ({cat.fundador.valor ? `${formatBRL(cat.fundador.valor)} no Completo` : `${cat.fundador.desconto}% a menos`}) <span className="muted small">{fundadores + (f.fundador && !ficha.fundador ? 1 : 0)} de {cat.fundador.vagas} vagas usadas</span>
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={!!f.automatico} onChange={(e) => setF((x) => { const { automatico: _a, ...r } = x; return e.target.checked ? { ...r, automatico: true } : r; })} />
          <span>Avisar e bloquear sozinho <span className="muted small">Avisa 3 dias antes. Atraso: com {DIAS_LEVE} dias fecha relatórios, artes e ofertas; com {DIAS_ESSENCIAL} fica no essencial; com {DIAS_PAUSA} o link pausa.</span></span>
        </label>
        <Field label="Cobrança">
          {(id) => (
            <select id={id} value={f.ciclo ?? 'mensal'} onChange={(e) => setF((x) => { const { ciclo: _c, ...r } = x; return e.target.value === 'anual' ? { ...r, ciclo: 'anual' } : r; })}>
              <option value="mensal">Por mês</option>
              <option value="anual">Por ano (paga {cat.anualMeses}, leva 12)</option>
            </select>
          )}
        </Field>
      </div>
      <fieldset className="omi-extras">
        <legend>Pacotes</legend>
        {cat.extras.map((e) => (
          <label key={e.id} className="check">
            <input type="checkbox" checked={f.extras.includes(e.id)} disabled={!e.ativo && !f.extras.includes(e.id)} onChange={(ev) => set({ extras: ev.target.checked ? [...f.extras, e.id] : f.extras.filter((x) => x !== e.id) })} />
            <span>
              {e.nome} <span className="muted small">{e.preco ? formatBRL(e.preco) : 'a combinar'}{e.cobranca === 'mensal' ? '/mês' : ' uma vez'}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="omi-ficha-total">
        Mensalidade: <strong>{formatBRL(valor)}</strong>
        {f.ciclo === 'anual' && <span className="muted"> · cobrança anual de {formatBRL(valorCobranca(f, cat))}</span>}
        {unicas > 0 && <span className="muted"> · cobranças únicas: {formatBRL(unicas)}</span>}
        {pont.total > 0 && <span className="muted"> · pagou em dia {pont.emDia} de {pont.total}</span>}
      </p>
      <div className="omi-pagar">
        <SeloPagamento s={situacao(f, hoje, cat)} auto={f.automatico} />
        {ultimo && (
          <Button variant="ghost" icon="undo" onClick={() => setF((x) => desfazerUltimo(x))}>
            Desfazer o pagamento de {diaBR(ultimo.pagoEm).slice(0, 5)}
          </Button>
        )}
        {(!pago || situacao(f, hoje, cat).tipo === 'atrasado') && (
          <Button variant="secondary" icon="check" onClick={() => setF((x) => receber(x, cat, hoje))}>
            {f.ciclo === 'anual' ? `Registrar pagamento anual (12 meses a partir de ${mesBR(mes)})` : `Registrar pagamento de ${mesBR(mes)}`}
          </Button>
        )}
        {!pago && cobranca && <Button variant="ghost" icon="copy" onClick={() => void copiarCobranca()}>Copiar cobrança com Pix</Button>}
      </div>
      {f.pagamentos.length > 0 && (
        <ul className="omi-pagamentos small">
          {[...f.pagamentos].reverse().slice(0, 6).map((p) => (
            <li key={p.mes}>
              {mesBR(p.mes)}: {formatBRL(p.valor)} em {diaBR(p.pagoEm)}
            </li>
          ))}
        </ul>
      )}
      <Field label="Anotações (só a equipe Orbitei vê)">{(id) => <textarea id={id} rows={3} value={f.obs} onChange={(e) => set({ obs: e.target.value })} placeholder="Combinados, problemas e como foram resolvidos" />}</Field>
      <div className="omi-ficha-acoes">
        <Button disabled={!mudou || salvando} onClick={() => salvar(f)}>
          {salvando ? 'Salvando…' : 'Salvar ficha'}
        </Button>
        {mudou && (
          <Button variant="ghost" onClick={() => setF(ficha)}>
            Descartar mudanças
          </Button>
        )}
      </div>
    </div>
  );
}

const NOME_CARTAO: Record<CartaoId, string> = { entrada: 'Cardápio', plus: 'Gestão', completo: 'Completo', primeiros: 'Completo, preço dos primeiros' };
const TIPOS_PIX: [PixOrbitei['tipo'], string][] = [['cnpj', 'CNPJ'], ['aleatoria', 'Chave aleatória'], ['email', 'E-mail'], ['celular', 'Celular'], ['cpf', 'CPF']];

/** Para onde as lojas pagam. O que não está completo não aparece para elas. */
function ComoRecebe({ c, setC }: { c: CatalogoComercial; setC: React.Dispatch<React.SetStateAction<CatalogoComercial>> }) {
  const { pix, cartao } = c.recebe;
  const precos = precosDoCartao(c);
  const mudaPix = (p: Partial<PixOrbitei>) => setC((x) => ({ ...x, recebe: { ...x.recebe, pix: { ...x.recebe.pix, ...p } } }));
  const mudaLink = (id: CartaoId, link: string) =>
    setC((x) => {
      const { [id]: _v, ...resto } = x.recebe.cartao;
      return { ...x, recebe: { ...x.recebe, cartao: link.trim() ? { ...resto, [id]: { link, valor: precosDoCartao(x)[id] ?? 0 } } : resto } };
    });
  const falta = faltaNoPix(pix);
  return (
    <section className="card">
      <h2 className="h3">Como você recebe</h2>
      <p className="muted">A loja escolhe o plano e paga na hora, no Pix ou no cartão. Só aparece para ela o que estiver pronto aqui.</p>
      <div className="omi-ficha-grade">
        <Field label="Tipo da chave Pix">{(id) => <select id={id} value={pix.tipo} onChange={(e) => mudaPix({ tipo: e.target.value as PixOrbitei['tipo'] })}>{TIPOS_PIX.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>
        <Field label="Chave Pix da empresa">{(id) => <input id={id} value={pix.chave} maxLength={80} autoComplete="off" onChange={(e) => mudaPix({ chave: e.target.value })} />}</Field>
        <Field label="Nome de quem recebe" hint="Como está no banco. Até 25 letras.">{(id) => <input id={id} value={pix.nome} maxLength={25} onChange={(e) => mudaPix({ nome: e.target.value })} />}</Field>
        <Field label="Cidade">{(id) => <input id={id} value={pix.cidade} maxLength={15} onChange={(e) => mudaPix({ cidade: e.target.value })} />}</Field>
      </div>
      <p className={falta ? 'field-error' : 'muted small'} role="status">{falta || (pixServe(pix) ? 'Pix pronto. Depois de salvar, pague R$ 1 para testar a chave.' : 'Sem a chave, a loja continua pedindo o plano por mensagem.')}</p>
      <details className="omi-cartao">
      <summary>Cartão (para quando você contratar um meio de pagamento)</summary>
      <p className="muted">Crie no seu meio de pagamento um link de assinatura mensal com o valor exato e cole aqui.</p>
      <div className="omi-ficha-grade">
        {CARTOES.filter((id) => precos[id]).map((id) => {
          const l = cartao[id];
          const aviso = !l ? '' : !linkCartao(l.link) ? 'Cole o link inteiro, começando com https.' : l.valor !== precos[id] ? `O preço mudou. Crie um link de ${formatBRL(precos[id]!)} e troque aqui.` : 'Link pronto.';
          return <Field key={id} label={`${NOME_CARTAO[id]} · ${formatBRL(precos[id]!)} por mês`} erro={aviso && aviso !== 'Link pronto.' ? aviso : null} hint={aviso || undefined}>{(x) => <input id={x} type="url" inputMode="url" value={l?.link ?? ''} maxLength={300} placeholder="https://" autoComplete="off" onChange={(e) => mudaLink(id, e.target.value)} />}</Field>;
        })}
      </div>
      </details>
    </section>
  );
}

/** Planos e pacotes: nome, preço, o que vem em cada um. Tudo editável. */
export function PlanosEditor({ cat, salvar, salvando }: { cat: CatalogoComercial; salvar: (c: CatalogoComercial) => void; salvando: boolean }) {
  const [c, setC] = useState(cat);
  const mudou = JSON.stringify(c) !== JSON.stringify(cat);
  const plano = (id: string, p: Partial<PlanoComercial>) => setC((x) => ({ ...x, planos: x.planos.map((y) => (y.id === id ? { ...y, ...p } : y)) }));
  const extra = (id: string, p: Partial<PacoteExtra>) => setC((x) => ({ ...x, extras: x.extras.map((y) => (y.id === id ? { ...y, ...p } : y)) }));
  return (
    <div className="omi-planos">
      <section className="card">
        <h2 className="h3">Planos</h2>
        {(c.diasTeste !== CATALOGO_PADRAO.diasTeste || c.fundador.vagas !== CATALOGO_PADRAO.fundador.vagas || CATALOGO_PADRAO.planos.some((n) => n.ativo && !c.planos.some((p) => p.id === n.id && p.nome === n.nome && p.preco === n.preco))) && (
          <p>
            <Button variant="secondary" onClick={() => setC(comPlanosNovos)}>Usar Cardápio, Gestão e Completo</Button> <span className="muted small">Põe os preços novos (49,90, 79,90 e 119,90) e o teste de 15 dias, encerra o preço de fundador e tira os antigos de venda. As fichas de hoje continuam com o valor delas.</span>
          </p>
        )}
        <p className="muted small">O texto daqui é só seu. O que cada plano libera na loja e a lista da tela Planos ficam no sistema.</p>
        <p className="muted small">Mudar o preço aqui vale para as mensalidades das lojas nesse plano, menos as que têm valor combinado.</p>
        <div className="omi-planos-grade">
          {c.planos.map((p) => (
            <div key={p.id} className={`omi-plano-card ${p.ativo ? '' : 'off'}`}>
              <Field label="Nome">{(id) => <input id={id} value={p.nome} maxLength={40} onChange={(e) => plano(p.id, { nome: e.target.value })} />}</Field>
              <Field label="Preço por mês">{(id) => <MoneyInput id={id} value={p.preco} allowEmpty={false} onChange={(v) => plano(p.id, { preco: v ?? 0 })} />}</Field>
              <Field label="Frase curta">{(id) => <input id={id} value={p.descricao} maxLength={160} onChange={(e) => plano(p.id, { descricao: e.target.value })} />}</Field>
              <Field label="O que vem (um por linha)">
                {(id) => <textarea id={id} rows={5} value={p.itens.join('\n')} onChange={(e) => plano(p.id, { itens: e.target.value.split('\n') })} onBlur={() => plano(p.id, { itens: p.itens.map((x) => x.trim()).filter(Boolean) })} />}
              </Field>
              <label className="check">
                <input type="checkbox" checked={p.ativo} onChange={(e) => plano(p.id, { ativo: e.target.checked })} />
                <span>À venda</span>
              </label>
            </div>
          ))}
        </div>
        <Button variant="ghost" icon="plus" onClick={() => setC((x) => ({ ...x, planos: [...x.planos, { id: newId(), nome: 'Novo plano', preco: 0, descricao: '', itens: [], ativo: false }] }))}>
          Adicionar plano
        </Button>
      </section>

      <section className="card">
        <h2 className="h3">Pacotes</h2>
        <p className="muted small">Extras que você soma a qualquer plano. Mensal entra na mensalidade; único é cobrado uma vez.</p>
        <ul className="omi-pacotes">
          {c.extras.map((e) => (
            <li key={e.id} className={e.ativo ? '' : 'off'}>
              <Field label="Nome">{(id) => <input id={id} value={e.nome} maxLength={50} onChange={(ev) => extra(e.id, { nome: ev.target.value })} />}</Field>
              <Field label="Preço" hint="0 = a combinar">{(id) => <MoneyInput id={id} value={e.preco} allowEmpty={false} onChange={(v) => extra(e.id, { preco: v ?? 0 })} />}</Field>
              <Field label="Cobrança">
                {(id) => (
                  <select id={id} value={e.cobranca} onChange={(ev) => extra(e.id, { cobranca: ev.target.value as PacoteExtra['cobranca'] })}>
                    <option value="mensal">Todo mês</option>
                    <option value="unico">Uma vez</option>
                  </select>
                )}
              </Field>
              <Field label="Descrição">{(id) => <input id={id} value={e.descricao} maxLength={160} onChange={(ev) => extra(e.id, { descricao: ev.target.value })} />}</Field>
              <label className="check">
                <input type="checkbox" checked={e.ativo} onChange={(ev) => extra(e.id, { ativo: ev.target.checked })} />
                <span>À venda</span>
              </label>
            </li>
          ))}
        </ul>
        <Button variant="ghost" icon="plus" onClick={() => setC((x) => ({ ...x, extras: [...x.extras, { id: newId(), nome: 'Novo pacote', preco: 0, cobranca: 'mensal', descricao: '', ativo: false }] }))}>
          Adicionar pacote
        </Button>
      </section>

      <section className="card">
        <h2 className="h3">Canais de contato</h2>
        <p className="muted">Venda e suporte são separados. Com o WhatsApp desligado, a pessoa escreve para {EMAIL_ORBITEI}.</p>
        <div className="omi-canais">
          {CANAIS.map(({ id: k, nome, onde }) => {
            const canal = c.canais[k];
            const serve = !!zapCompleto(canal.zap);
            const muda = (p: Partial<typeof canal>) => setC((x) => ({ ...x, canais: { ...x.canais, [k]: { ...x.canais[k], ...p } } }));
            return (
              <div key={k}>
                <Field label={nome} hint={onde}>{(id) => <input id={id} type="tel" inputMode="tel" autoComplete="off" value={canal.zap} maxLength={20} placeholder="(00) 00000-0000" onChange={(e) => muda({ zap: e.target.value, ...(zapCompleto(e.target.value) ? {} : { ligado: false }) })} />}</Field>
                <label className="check">
                  <input type="checkbox" checked={canal.ligado} disabled={!serve} onChange={(e) => muda({ ligado: e.target.checked })} />
                  <span>{canal.ligado ? 'Ligado' : serve ? 'Desligado' : 'Ponha o número com DDD para ligar'}</span>
                </label>
                {canal.ligado && <a className="link-btn" href={`https://wa.me/${zapCompleto(canal.zap)}`} target="_blank" rel="noopener noreferrer">Testar o número</a>}
              </div>
            );
          })}
        </div>
      </section>

      <ComoRecebe c={c} setC={setC} />

      <section className="card">
        <h2 className="h3">Regras</h2>
        <div className="omi-ficha-grade">
          <Field label="Desconto de fundador (%)" hint="Para as primeiras lojas, enquanto continuarem assinando.">{(id) => <NumberInput id={id} value={c.fundador.desconto} onChange={(v) => setC((x) => ({ ...x, fundador: { ...x.fundador, desconto: Math.min(90, Math.max(0, Math.round(v ?? 0))) } }))} />}</Field>
          <Field label="Preço dos primeiros no Completo" hint="Com ele, o desconto em % não vale. Vazio = usa o %.">{(id) => <MoneyInput id={id} value={c.fundador.valor ?? null} onChange={(v) => setC((x) => { const { valor: _v, ...r } = x.fundador; return { ...x, fundador: v ? { ...r, valor: v } : r }; })} />}</Field>
          <Field label="Vagas de fundador">{(id) => <NumberInput id={id} value={c.fundador.vagas} onChange={(v) => setC((x) => ({ ...x, fundador: { ...x.fundador, vagas: Math.max(0, Math.round(v ?? 0)) } }))} />}</Field>
          <Field label="Plano anual: paga quantos meses" hint="E leva 12. Ex.: 10 = 2 meses grátis.">{(id) => <NumberInput id={id} value={c.anualMeses} onChange={(v) => setC((x) => ({ ...x, anualMeses: Math.min(12, Math.max(1, Math.round(v ?? 12))) }))} />}</Field>
          <Field label="Dias de teste grátis">{(id) => <NumberInput id={id} value={c.diasTeste} onChange={(v) => setC((x) => ({ ...x, diasTeste: Math.max(0, Math.round(v ?? 0)) }))} />}</Field>
          <Field label="Lembrete depois de (dias)">{(id) => <NumberInput id={id} value={c.lembreteDias} onChange={(v) => setC((x) => ({ ...x, lembreteDias: Math.max(0, Math.round(v ?? 0)) }))} />}</Field>
          <Field label="Pausar depois de (dias)" hint="Os Termos dizem 5 e 10 dias.">{(id) => <NumberInput id={id} value={c.pausaDias} onChange={(v) => setC((x) => ({ ...x, pausaDias: Math.max(0, Math.round(v ?? 0)) }))} />}</Field>
        </div>
      </section>

      <div className="omi-ficha-acoes omi-salvar-fixo">
        <Button disabled={!mudou || salvando} onClick={() => salvar(c)}>
          {salvando ? 'Salvando…' : 'Salvar planos e pacotes'}
        </Button>
        {mudou && (
          <Button variant="ghost" onClick={() => setC(cat)}>
            Descartar mudanças
          </Button>
        )}
      </div>
    </div>
  );
}
