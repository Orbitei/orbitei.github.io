import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useNuvem, usePapel, useQuem } from '../nuvem/NuvemProvider';
import { useFeedback } from '../ui/feedback';
import { useHoje } from '../ui/hoje';
import { Button, Field, Modal, MoneyInput } from '../ui/ui';
import { Icon } from '../ui/icons';
import { caixaAberto } from '../core/caixa';
import { DESTINOS, lerCupom, noCaixa, PAGO_COM, paraVender, somaLinhas, type Destino, type Investimento, type LinhaCompra, type PagoCom, type ResumoInvestido } from '../core/investimento';
import { formatBRL } from '../core/money';
import { newId } from '../core/normalize';
import { plural } from '../core/plural';
import { pode } from '../core/permissoes';
import { diaLocal } from '../core/vendas';
import './compraDoDia.css';

const curta = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
type LinhaTela = Omit<LinhaCompra, 'valor'> & { key: string; valor: number | null };
const linhaVazia = (): LinhaTela => ({ key: newId(), nome: '', valor: null, destino: 'vender' });

/** Pôr (ou corrigir) uma compra: só o total ou item por item, com ou sem foto da nota. */
function CompraForm({ compra, dia: diaInicial, fechar }: { compra: Investimento | null; dia: string; fechar: () => void }) {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const quem = useQuem();
  const { servico, fase } = useNuvem();
  const hoje = useHoje();
  const comNuvem = fase === 'conectado' && !!servico;
  const [porItem, setPorItem] = useState(!!compra?.linhas);
  const [onde, setOnde] = useState(compra?.onde ?? '');
  const [dia, setDia] = useState(compra?.dia ?? diaInicial);
  const [total, setTotal] = useState<number | null>(compra?.total ?? null);
  const [loja, setLoja] = useState<number | null>(compra?.loja || null);
  const [pessoal, setPessoal] = useState<number | null>(compra?.pessoal || null);
  const [linhas, setLinhas] = useState<LinhaTela[]>(() => compra?.linhas?.map((l) => ({ ...l, key: newId() })) ?? [linhaVazia()]);
  const [foto, setFoto] = useState<string | null>(null);
  const [lendo, setLendo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const fotoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  /** itens lidos da foto, ainda não usados */
  const [lidos, setLidos] = useState<LinhaCompra[]>([]);
  const porItemRef = useRef(porItem);
  porItemRef.current = porItem;
  const linhasRef = useRef(linhas);
  linhasRef.current = linhas;
  const usarLidos = (l: LinhaCompra[]) => {
    setLinhas(l.map((x) => ({ ...x, key: newId() })));
    setPorItem(true);
    setLidos([]);
  };
  const totalRef = useRef(total);
  totalRef.current = total;

  // o caixa de hoje só paga compra de hoje
  const cx = caixaAberto(state.config.caixas ?? []);
  const caixaPaga = (!!cx && dia === hoje) || compra?.pago === 'caixa';
  const formas = PAGO_COM.filter((p) => p.id !== 'caixa' || caixaPaga);
  const [pago, setPago] = useState<PagoCom>(compra?.pago ?? 'pix');
  const pagoVale = formas.some((f) => f.id === pago) ? pago : 'dinheiro';

  const boas = linhas.filter((l) => l.valor).map((l) => ({ nome: l.nome.trim(), valor: l.valor!, destino: l.destino }));
  const s = porItem ? somaLinhas(boas) : { total: total ?? 0, loja: loja ?? 0, pessoal: pessoal ?? 0 };
  const vender = s.total - s.loja - s.pessoal;
  const mudar = (key: string, p: Partial<LinhaTela>) => setLinhas((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function receberFoto(f: File | undefined) {
    if (!f) return;
    try {
      const { fotoNota } = await import('../ui/foto');
      setFoto(await fotoNota(f));
    } catch (e) {
      return toast(e instanceof Error ? e.message : 'Não consegui abrir esta foto.', 'erro');
    }
    // tenta ler o cupom aqui no aparelho; o que não der, a pessoa escreve
    setLidos([]);
    setLendo('Lendo a foto. Pode ir preenchendo.');
    try {
      const { textoDaFoto } = await import('../ui/lerFoto');
      // sem internet a leitura não responde: desiste e a pessoa escreve
      const { total: v, itens } = lerCupom(await Promise.race([textoDaFoto(f, () => undefined), new Promise<string>((ok) => setTimeout(() => ok(''), 25_000))]));
      if (v && !totalRef.current) setTotal(v);
      const soma = itens.reduce((a, i) => a + i.valor, 0);
      const bate = !v || Math.abs(soma - v) <= 5;
      setLendo(
        itens.length
          ? `Li ${itens.length} ${plural(itens.length, 'item', 'itens')}, ${formatBRL(soma)}${bate ? '' : `, mas o cupom diz ${formatBRL(v!)}: algum item ficou de fora ou saiu errado`}. Confira antes de salvar.`
          : v
            ? `Li o total de ${formatBRL(v)}, mas não os itens. Confira o valor.`
            : 'Não consegui ler esta foto. Escreva abaixo: ela fica guardada do mesmo jeito.',
      );
      setLidos(itens);
      if (porItemRef.current && itens.length && !linhasRef.current.some((l) => l.valor || l.nome.trim())) usarLidos(itens);
    } catch {
      setLendo('');
    }
  }

  async function salvar() {
    if (!s.total || vender < 0 || salvando) return;
    const id = compra?.id ?? newId();
    setSalvando(true);
    let temFoto = !!compra?.foto;
    if (foto && servico) {
      try {
        // sem internet a gravação fica na fila: não segura a tela
        await Promise.race([servico.guardarNota(id, foto), new Promise((ok) => setTimeout(ok, 4000))]);
        temFoto = true;
      } catch {
        toast('A compra foi salva, mas a foto não. Tente pôr a foto de novo.', 'erro');
      }
    }
    const novo: Investimento = { id, dia, lancado: compra?.lancado ?? new Date().toISOString(), ...((compra?.por ?? quem) ? { por: compra?.por ?? quem } : {}), onde: onde.trim(), ...s, ...(porItem ? { linhas: boas } : {}), pago: pagoVale, ...(temFoto ? { foto: true as const } : {}) };
    act.config((c) => ({ ...c, investimentos: [novo, ...(c.investimentos ?? []).filter((x) => x.id !== id)].sort((a, b) => b.dia.localeCompare(a.dia) || b.lancado.localeCompare(a.lancado)), ...(c.caixas?.length ? { caixas: noCaixa(c.caixas, id, novo, quem) } : {}) }));
    toast(compra ? 'Compra corrigida.' : `${formatBRL(s.total - s.pessoal)} somados ao investimento de ${curta(dia)}.${pagoVale === 'caixa' ? ' A retirada entrou no caixa.' : ''}`);
    fechar();
  }

  return (
    <div className="cd-form">
      <div className="cd-modos" role="radiogroup" aria-label="Como pôr a compra">
        {[false, true].map((m) => (
          <button key={String(m)} type="button" role="radio" aria-checked={porItem === m} onClick={() => setPorItem(m)}>
            {m ? 'Item por item' : 'Só o total'}
          </button>
        ))}
      </div>
      {comNuvem && (
        <div className="cd-foto">
          {foto && <img src={foto} alt="Foto da nota" />}
          <div>
            <p className="cd-rotulo">Cupom ou nota fiscal (opcional){compra?.foto && !foto ? ': já tem foto' : ''}</p>
            <div className="cd-botoes">
              <Button variant="secondary" icon="camera" className="so-toque" onClick={() => cameraRef.current?.click()}>
                Tirar foto
              </Button>
              <Button variant="secondary" icon="upload" onClick={() => fotoRef.current?.click()}>
                {foto || compra?.foto ? 'Trocar a foto' : 'Enviar foto'}
              </Button>
            </div>
            {lendo && <p className="small" role="status">{lendo}</p>}
            {lidos.length > 0 && (
              <Button variant="ghost" icon="list" onClick={() => usarLidos(lidos)}>
                Usar os {lidos.length} itens lidos
              </Button>
            )}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden aria-label="Tirar foto da nota" onChange={(e) => { void receberFoto(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={fotoRef} type="file" accept="image/*" hidden aria-label="Foto da nota" onChange={(e) => { void receberFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}
      <div className="cd-duas">
        <Field label="Onde comprou (opcional)">{(id) => <input id={id} value={onde} maxLength={60} placeholder="Ex.: Atacadão" onChange={(e) => setOnde(e.target.value)} />}</Field>
        <Field label="Dia da compra">{(id) => <input id={id} type="date" value={dia} max={hoje} onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)} />}</Field>
      </div>

      {porItem ? (
        <div className="cd-itens">
          {linhas.map((l, i) => (
            <div key={l.key} className="cd-item">
              <input aria-label={`Item ${i + 1}`} value={l.nome} maxLength={80} placeholder={i ? 'Outro item' : 'Ex.: Carne moída 5 kg'} onChange={(e) => mudar(l.key, { nome: e.target.value })} />
              <MoneyInput ariaLabel={`Valor de ${l.nome || `item ${i + 1}`}`} value={l.valor} onChange={(v) => mudar(l.key, { valor: v })} />
              <select aria-label={`Para que foi ${l.nome || `item ${i + 1}`}`} value={l.destino} onChange={(e) => mudar(l.key, { destino: e.target.value as Destino })}>
                {DESTINOS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
              <button type="button" className="icon-btn" aria-label={`Tirar ${l.nome || `item ${i + 1}`}`} disabled={linhas.length === 1} onClick={() => setLinhas((x) => x.filter((y) => y.key !== l.key))}>
                <Icon name="x" />
              </button>
            </div>
          ))}
          <Button variant="ghost" icon="plus" onClick={() => setLinhas((l) => [...l, linhaVazia()])}>
            Pôr mais um item
          </Button>
        </div>
      ) : (
        <>
          <Field label="Total da compra">{(id) => <MoneyInput id={id} value={total} onChange={setTotal} />}</Field>
          <fieldset className="cd-partes">
            <legend>Desse total, quanto foi para</legend>
            {DESTINOS.map((d) => (
              <label key={d.id}>
                <span>
                  <b>{d.nome}</b>
                  <small>{d.dica}</small>
                </span>
                {d.id === 'vender' ? <strong>{formatBRL(Math.max(0, vender))}</strong> : <MoneyInput ariaLabel={`Quanto foi para ${d.nome}`} value={d.id === 'loja' ? loja : pessoal} onChange={d.id === 'loja' ? setLoja : setPessoal} />}
              </label>
            ))}
            {vender < 0 && <p className="field-error">As partes passam do total. Confira os valores.</p>}
          </fieldset>
        </>
      )}

      <div className="cd-pago" role="radiogroup" aria-label="Como pagou">
        <p>Como pagou?</p>
        {formas.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={pagoVale === p.id} onClick={() => setPago(p.id)}>
            {p.nome}
          </button>
        ))}
      </div>
      {porItem && s.total > 0 && (
        <p className="cd-soma">
          <strong>{formatBRL(s.total)}</strong> no total: {DESTINOS.map((d) => [d, d.id === 'vender' ? vender : s[d.id]] as const).filter(([, v]) => v > 0).map(([d, v]) => `${formatBRL(v)} para ${d.id === 'pessoal' ? 'uso pessoal' : d.nome.toLowerCase()}`).join(', ')}.
        </p>
      )}
      <div className="cd-fim">
        <Button icon="check" disabled={!s.total || vender < 0 || salvando} onClick={() => void salvar()}>
          {compra ? 'Salvar' : dia === hoje ? 'Somar ao dia' : `Somar ao dia ${curta(dia)}`}
        </Button>
      </div>
    </div>
  );
}

/** As compras de um período: pôr, ver a foto, corrigir e apagar. Só para dono e gerente. */
export function ComprasDoDia({ r, dia, titulo, extra, abrirJa, aoAbrir }: { r: ResumoInvestido; dia: string; titulo: string; extra?: ReactNode; abrirJa?: boolean; aoAbrir?: () => void }) {
  const { act } = useApp();
  const { toast, confirm } = useFeedback();
  const { servico } = useNuvem();
  const quem = useQuem();
  const papel = usePapel();
  const [form, setForm] = useState<{ compra: Investimento | null } | null>(null);
  const [nota, setNota] = useState<{ titulo: string; foto: string | null | undefined } | null>(null);
  useEffect(() => {
    if (!abrirJa) return;
    setForm({ compra: null });
    aoAbrir?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirJa]);
  if (!pode(papel, 'custos')) return null;

  async function verFoto(i: Investimento) {
    const t = `Nota${i.onde ? `: ${i.onde}` : ''}, ${curta(i.dia)}`;
    setNota({ titulo: t, foto: undefined });
    const foto = await servico?.verNota(i.id).catch(() => null);
    setNota((n) => (n ? { titulo: t, foto: foto ?? null } : n));
  }
  async function apagar(i: Investimento) {
    const ok = await confirm({ titulo: `Apagar a compra de ${formatBRL(i.total)}?`, mensagem: `Ela sai do investimento do dia${i.foto ? ' e a foto da nota é apagada' : ''}${i.pago === 'caixa' ? '. Se o caixa ainda estiver aberto, a retirada também sai dele' : ''}.`, confirmar: 'Apagar compra', perigo: true });
    if (!ok) return;
    act.config((c) => ({ ...c, investimentos: (c.investimentos ?? []).filter((x) => x.id !== i.id), ...(c.caixas?.length ? { caixas: noCaixa(c.caixas, i.id, null, quem) } : {}) }));
    if (i.foto) void servico?.apagarNota(i.id).catch(() => undefined);
    toast('Compra apagada.');
  }
  const vazio = !r.compras.length && !r.notas.length;
  return (
    <section className={`card cd-lista${vazio ? ' vazia' : ''}`}>
      <div className="cd-topo">
        <h3>{titulo}</h3>
        <div className="cd-lado">
          {extra}
          <Button variant="secondary" icon="plus" onClick={() => setForm({ compra: null })}>
            Pôr compra
          </Button>
        </div>
      </div>
      {!vazio && (
        <ul>
          {r.compras.map((i) => (
            <li key={i.id}>
              <div>
                <strong>{i.onde || 'Compra'}</strong>
                {i.dia !== dia && <small> {curta(i.dia)}</small>}
                <p>
                  {[i.linhas?.length ? i.linhas.map((l) => l.nome || 'item').join(', ') : '', paraVender(i) > 0 ? `${formatBRL(paraVender(i))} para vender` : '', i.loja > 0 ? `${formatBRL(i.loja)} para usar na loja` : '', i.pessoal > 0 ? `${formatBRL(i.pessoal)} pessoal, fora da conta` : ''].filter(Boolean).join('. ')}
                </p>
              </div>
              <b>{formatBRL(i.total - i.pessoal)}</b>
              <span className="cd-acoes">
                {i.foto && (
                  <button type="button" className="icon-btn" aria-label={`Ver a nota da compra de ${formatBRL(i.total)}`} title="Ver a nota" onClick={() => void verFoto(i)}>
                    <Icon name="camera" />
                  </button>
                )}
                <button type="button" className="icon-btn" aria-label={`Corrigir a compra de ${formatBRL(i.total)}`} title="Corrigir" onClick={() => setForm({ compra: i })}>
                  <Icon name="edit" />
                </button>
                <button type="button" className="icon-btn danger" aria-label={`Apagar a compra de ${formatBRL(i.total)}`} title="Apagar" onClick={() => void apagar(i)}>
                  <Icon name="trash" />
                </button>
              </span>
            </li>
          ))}
          {r.notas.map((n) => (
            <li key={n.id}>
              <div>
                <strong>{n.onde || 'Nota'}</strong>
                <p>Nota lançada no estoque, item por item</p>
              </div>
              <b>{formatBRL(n.total)}</b>
              <span className="cd-acoes">
                <Link to="/lotes">Ver</Link>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!form} title={form?.compra ? 'Corrigir a compra' : 'O que você comprou?'} onClose={() => setForm(null)}>
        {form && <CompraForm key={form.compra?.id ?? 'nova'} compra={form.compra} dia={dia || diaLocal(new Date())} fechar={() => setForm(null)} />}
      </Modal>
      <Modal open={!!nota} title={nota?.titulo ?? ''} onClose={() => setNota(null)} wide>
        {nota?.foto ? <img className="cd-nota" src={nota.foto} alt={nota.titulo} /> : <p>{nota?.foto === undefined ? 'Abrindo a foto…' : 'Não consegui abrir a foto. Confira a internet e tente de novo.'}</p>}
      </Modal>
    </section>
  );
}
