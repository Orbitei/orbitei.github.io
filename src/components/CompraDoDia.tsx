import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { useNuvem, usePapel, useQuem } from '../nuvem/NuvemProvider';
import { useFeedback } from '../ui/feedback';
import { useHoje } from '../ui/hoje';
import { Button, Field, Modal, MoneyInput } from '../ui/ui';
import { Icon } from '../ui/icons';
import { caixaAberto } from '../core/caixa';
import { acerto, controle, DESTINOS, noCaixa, PAGO_COM, paraVender, somaLinhas, type Destino, type Investimento, type LinhaCompra, type LinhaLida, type PagoCom, type ResumoInvestido } from '../core/investimento';
import { formatBRL } from '../core/money';
import { reconhecer } from '../core/reconhecer';
import { newId } from '../core/normalize';
import { plural } from '../core/plural';
import { pode } from '../core/permissoes';
import { diaLocal } from '../core/vendas';
import './compraDoDia.css';

const curta = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
type LinhaTela = Omit<LinhaCompra, 'valor'> & { key: string; valor: number | null; duvida?: true };
const linhaVazia = (): LinhaTela => ({ key: newId(), nome: '', valor: null, destino: 'vender' });

/** Pôr (ou corrigir) uma compra: só o total ou item por item, com ou sem foto da nota. */
function CompraForm({ compra, dia: diaInicial, fechar }: { compra: Investimento | null; dia: string; fechar: () => void }) {
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const quem = useQuem();
  const { servico, fase } = useNuvem();
  const hoje = useHoje();
  const comNuvem = fase === 'conectado' && !!servico;
  const [onde, setOnde] = useState(compra?.onde ?? '');
  const [dia, setDia] = useState(compra?.dia ?? diaInicial);
  const [total, setTotal] = useState<number | null>(compra?.total ?? null);
  const [linhas, setLinhas] = useState<LinhaTela[]>(() => {
    if (compra?.linhas?.length) return compra.linhas.map((l) => ({ ...l, key: newId() }));
    // compra antiga, só com as partes: cada parte vira uma linha
    const partes = [
      { nome: 'Para usar na loja', valor: compra?.loja ?? 0, destino: 'loja' as const },
      { nome: 'Pessoal', valor: compra?.pessoal ?? 0, destino: 'pessoal' as const },
    ].filter((p) => p.valor);
    return partes.length ? partes.map((p) => ({ ...p, key: newId() })) : [linhaVazia()];
  });
  const [foto, setFoto] = useState<string | null>(null);
  const [lendo, setLendo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const fotoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  /** itens lidos da foto, ainda não usados */
  const [lidos, setLidos] = useState<LinhaLida[]>([]);
  /** só a última foto escolhida vale */
  const vez = useRef(0);
  const [falhou, setFalhou] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const linhasRef = useRef(linhas);
  linhasRef.current = linhas;
  const usarLidos = (l: LinhaLida[]) => {
    // o que a pessoa já escreveu fica; os lidos entram embaixo
    setLinhas((antes) => [...antes.filter((x) => x.valor || x.nome.trim()), ...l.map((x) => ({ ...x, valor: x.valor || null, key: newId() }))]);
    setLidos([]);
  };
  const totalRef = useRef(total);
  totalRef.current = total;
  // o leitor é pesado: sai da memória ao fechar
  useEffect(
    () => () => {
      vez.current = -1;
      void import('../ui/lerFoto').then((m) => m.fecharLeitor()).catch(() => undefined);
    },
    [],
  );

  // o caixa de hoje só paga compra de hoje
  const cx = caixaAberto(state.config.caixas ?? []);
  const caixaPaga = (!!cx && dia === hoje) || compra?.pago === 'caixa';
  const formas = PAGO_COM.filter((p) => p.id !== 'caixa' || caixaPaga);
  const [pago, setPago] = useState<PagoCom>(compra?.pago ?? 'pix');
  const pagoVale = formas.some((f) => f.id === pago) ? pago : 'dinheiro';

  // o que e onde já comprou: sugestões, para o nome sair sempre igual e o controle somar certo
  const { jaComprou, lugares } = useMemo(() => {
    const inv = state.config.investimentos ?? [];
    const j = new Map<string, Destino>();
    for (const l of inv.flatMap((i) => i.linhas ?? [])) if (l.nome && !j.has(l.nome)) j.set(l.nome, l.destino);
    for (const x of state.config.fichas?.insumos ?? []) if (!j.has(x.nome)) j.set(x.nome, 'vender');
    return { jaComprou: j, lugares: [...new Set(inv.map((i) => i.onde).filter(Boolean))] };
  }, [state.config.investimentos, state.config.fichas]);
  const boas = linhas.filter((l) => l.valor).map((l) => ({ nome: l.nome.trim(), valor: l.valor!, destino: l.destino, ...(l.lido ? { lido: l.lido } : {}) }));
  const somado = somaLinhas(boas);
  // o total manda; sem total escrito, vale a soma do que foi posto
  const s = { ...somado, total: total || somado.total };
  const vender = s.total - s.loja - s.pessoal;
  const passou = somado.total > s.total;
  const certo = total && boas.length ? acerto(linhas, total) : null;
  const mudar = (key: string, p: Partial<LinhaTela>) => setLinhas((l) => l.map((x) => (x.key === key ? { ...x, ...p, ...('valor' in p ? { duvida: undefined } : {}) } : x)));

  async function receberFoto(f: File | undefined) {
    if (!f) return;
    try {
      const { fotoNota } = await import('../ui/foto');
      setFoto(await fotoNota(f));
    } catch (e) {
      return toast(e instanceof Error ? e.message : 'Não consegui abrir esta foto.', 'erro');
    }
    vez.current++;
    setArquivo(f);
    setLidos([]);
    setFalhou(false);
    setLendo('');
  }

  /** Ajuda opcional: lê o cupom aqui no aparelho e põe os itens na lista. */
  async function lerItens(f: File) {
    const eu = ++vez.current;
    setLidos([]);
    setFalhou(false);
    setLendo('Preparando a leitura…');
    let parado: ReturnType<typeof setTimeout> | undefined;
    try {
      const { lerNota } = await import('../ui/lerFoto');
      const { total: v, itens: crus } = await new Promise<Awaited<ReturnType<typeof lerNota>>>((ok, erro) => {
        // só desiste se a leitura ficar parada (sem internet na primeira vez, por exemplo)
        const andou = (ms: number) => {
          clearTimeout(parado);
          parado = setTimeout(() => erro(new Error('parou')), ms);
        };
        andou(90_000);
        lerNota(f, (p) => {
          andou(45_000);
          if (vez.current === eu) setLendo(`Lendo os itens: ${Math.round(p * 100)}%`);
        }).then(ok, erro);
      });
      if (vez.current !== eu) return;
      // nomes que a loja já usa: produtos, ingredientes e compras passadas
      const itens = reconhecer(crus, state.config.investimentos, [...state.lista.produtos.map((p) => p.nome), ...(state.config.fichas?.insumos ?? []).map((x) => x.nome)]);
      if (v && !totalRef.current) setTotal(v);
      const soma = itens.reduce((a, i) => a + i.valor, 0);
      const alvo = totalRef.current || v || 0;
      const bate = !alvo || Math.abs(soma - alvo) <= 5;
      // quem já escreveu os itens decide; senão, entram direto
      const direto = !linhasRef.current.some((l) => l.valor || l.nome.trim());
      setLendo(
        itens.length
          ? `${direto ? 'Pus' : 'Li'} ${itens.length} ${plural(itens.length, 'item', 'itens')}, ${formatBRL(soma)}. ${bate ? 'Confira os nomes e os valores.' : 'Corrija os valores marcados.'}`
          : v
            ? `Li o total de ${formatBRL(v)}, mas não os itens. Tente uma foto mais de perto, com o cupom esticado.`
            : 'Não consegui ler esta foto. Tente mais de perto e com luz, ou escreva os itens: a foto fica guardada.',
      );
      if (itens.length && direto) usarLidos(itens);
      else setLidos(itens);
    } catch {
      if (vez.current !== eu) return;
      setFalhou(true);
      setLendo('A leitura não abriu. Confira a internet e tente de novo, ou escreva os itens: a foto fica guardada.');
    } finally {
      clearTimeout(parado);
    }
  }

  async function salvar() {
    if (!s.total || vender < 0 || passou || salvando) return;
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
    const novo: Investimento = { id, dia, lancado: compra?.lancado ?? new Date().toISOString(), ...((compra?.por ?? quem) ? { por: compra?.por ?? quem } : {}), onde: onde.trim(), ...s, ...(boas.length ? { linhas: boas } : {}), pago: pagoVale, ...(temFoto ? { foto: true as const } : {}) };
    act.config((c) => ({ ...c, investimentos: [novo, ...(c.investimentos ?? []).filter((x) => x.id !== id)].sort((a, b) => b.dia.localeCompare(a.dia) || b.lancado.localeCompare(a.lancado)), ...(c.caixas?.length ? { caixas: noCaixa(c.caixas, id, novo, quem) } : {}) }));
    toast(compra ? 'Compra corrigida.' : `${formatBRL(s.total - s.pessoal)} somados ao investimento de ${curta(dia)}.${pagoVale === 'caixa' ? ' A retirada entrou no caixa.' : ''}`);
    fechar();
  }

  return (
    <div className="cd-form">
      <div className="cd-valor">
        <Field label="Quanto gastou?">{(id) => <MoneyInput id={id} value={total} onChange={setTotal} />}</Field>
      </div>
      <div className="cd-duas">
        <Field label="Onde comprou">{(id) => <input id={id} value={onde} maxLength={60} list="cd-lugares" placeholder="Ex.: Atacadão" onChange={(e) => setOnde(e.target.value)} />}</Field>
        <Field label="Dia da compra">{(id) => <input id={id} type="date" value={dia} max={hoje} onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)} />}</Field>
      </div>
      <datalist id="cd-lugares">{lugares.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="cd-nomes">{[...jaComprou.keys()].map((x) => <option key={x} value={x} />)}</datalist>

      <div className="cd-itens" role="group" aria-label="O que comprou">
        <p className="cd-rotulo">O que comprou e o valor de cada um</p>
        {linhas.map((l, i) => (
          <div key={l.key} className={`cd-item${l.duvida ? ' duvida' : ''}`}>
            <input aria-label={`Item ${i + 1}`} value={l.nome} maxLength={80} placeholder={i ? 'Outro item' : 'Ex.: Carne moída'} list="cd-nomes" onChange={(e) => mudar(l.key, { nome: e.target.value, ...(jaComprou.has(e.target.value) ? { destino: jaComprou.get(e.target.value)! } : {}) })} />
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
            {l.duvida && certo?.falta !== 0 && (
              <small className="cd-duvida">
                Confira este valor no cupom.
                {certo?.linha === i && (
                  <button type="button" className="mini" onClick={() => mudar(l.key, { valor: certo.valor })}>
                    Pôr {formatBRL(certo.valor)}
                  </button>
                )}
              </small>
            )}
          </div>
        ))}
        <Button variant="ghost" icon="plus" onClick={() => setLinhas((l) => [...l, linhaVazia()])}>
          Pôr mais um item
        </Button>
        {certo && (
          <p className={`cd-certo${certo.falta < 0 ? ' erro' : certo.falta ? '' : ' ok'}`} role="status">
            {certo.falta > 0 ? `Faltam ${formatBRL(certo.falta)} para chegar no total. Se não quiser detalhar, pode salvar assim.` : certo.falta < 0 ? `Os itens passam ${formatBRL(-certo.falta)} do total. Corrija um valor ou o total.` : 'Os itens fecham com o total.'}
          </p>
        )}
      </div>

      {comNuvem && (
        <div className="cd-foto">
          {foto && <img src={foto} alt="Foto da nota" />}
          <div>
            <p className="cd-rotulo">Foto do cupom, para guardar (opcional){compra?.foto && !foto ? ': já tem foto' : ''}</p>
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
                {lidos.length === 1 ? 'Pôr na lista o item lido' : `Pôr na lista os ${lidos.length} itens lidos`}
              </Button>
            )}
            {arquivo && (falhou || !lendo) && (
              <Button variant="ghost" icon="list" onClick={() => void lerItens(arquivo)}>
                {falhou ? 'Ler de novo' : 'Tentar ler os itens da foto'}
              </Button>
            )}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden aria-label="Tirar foto da nota" onChange={(e) => { void receberFoto(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={fotoRef} type="file" accept="image/*" hidden aria-label="Foto da nota" onChange={(e) => { void receberFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}

      <div className="cd-pago" role="radiogroup" aria-label="Como pagou">
        <p>Como pagou?</p>
        {formas.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={pagoVale === p.id} onClick={() => setPago(p.id)}>
            {p.nome}
          </button>
        ))}
      </div>
      {!passou && (s.loja > 0 || s.pessoal > 0) && (
        <p className="cd-soma">
          <strong>{formatBRL(s.total)}</strong> no total: {DESTINOS.map((d) => [d, d.id === 'vender' ? vender : s[d.id]] as const).filter(([, v]) => v > 0).map(([d, v]) => `${formatBRL(v)} para ${d.id === 'pessoal' ? 'uso pessoal' : d.nome.toLowerCase()}`).join(', ')}.
        </p>
      )}
      <div className="cd-fim">
        <Button icon="check" disabled={!s.total || vender < 0 || passou || salvando} onClick={() => void salvar()}>
          {compra ? 'Salvar' : dia === hoje ? 'Somar ao dia' : `Somar ao dia ${curta(dia)}`}
        </Button>
      </div>
    </div>
  );
}

/** Quanto foi em cada coisa e em cada lugar. */
function Controle({ r }: { r: ResumoInvestido }) {
  const [porLugar, setPorLugar] = useState(false);
  const [tudo, setTudo] = useState(false);
  const c = controle(r.compras);
  const l = porLugar ? c.lugares : c.coisas;
  return (
    <div className="cd-controle">
      <div className="cd-topo">
        <h4>Para onde foi o dinheiro</h4>
        <div className="cd-ver" role="radiogroup" aria-label="Ver por">
          {[false, true].map((m) => (
            <button key={String(m)} type="button" role="radio" aria-checked={porLugar === m} onClick={() => { setPorLugar(m); setTudo(false); }}>
              {m ? 'Onde comprou' : 'O que comprou'}
            </button>
          ))}
        </div>
      </div>
      {l.length ? (
        <ol>
          {(tudo ? l : l.slice(0, 8)).map((x) => (
            <li key={x.nome}>
              <span>
                <b>{x.nome}</b>
                <small>{x.vezes === 1 ? `1 vez, em ${curta(x.ultimo.dia)}` : `${x.vezes} vezes. A última, ${formatBRL(x.ultimo.valor)} em ${curta(x.ultimo.dia)}`}</small>
              </span>
              <strong>{formatBRL(x.total)}</strong>
              <i style={{ width: `${Math.max(2, (x.total / l[0].total) * 100)}%` }} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{porLugar ? 'Escreva onde comprou para ver aqui.' : 'Escreva o que comprou em cada compra para ver aqui.'}</p>
      )}
      {l.length > 8 && (
        <Button variant="ghost" onClick={() => setTudo(!tudo)}>
          {tudo ? 'Ver menos' : `Ver os ${l.length}`}
        </Button>
      )}
      {!porLugar && c.semDetalhe > 0 && l.length > 0 && <p className="muted small">{formatBRL(c.semDetalhe)} sem dizer o que foi.</p>}
    </div>
  );
}

/** As compras de um período: pôr, ver a foto, corrigir e apagar. Só para dono e gerente. */
export function ComprasDoDia({ r, dia, titulo, extra, abrirJa, aoAbrir, comControle }: { comControle?: boolean; r: ResumoInvestido; dia: string; titulo: string; extra?: ReactNode; abrirJa?: boolean; aoAbrir?: () => void }) {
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
      {comControle && r.compras.length > 0 && <Controle r={r} />}
      <Modal open={!!form} title={form?.compra ? 'Corrigir a compra' : 'O que você comprou?'} onClose={() => setForm(null)}>
        {form && <CompraForm key={form.compra?.id ?? 'nova'} compra={form.compra} dia={dia || diaLocal(new Date())} fechar={() => setForm(null)} />}
      </Modal>
      <Modal open={!!nota} title={nota?.titulo ?? ''} onClose={() => setNota(null)} wide>
        {nota?.foto ? <img className="cd-nota" src={nota.foto} alt={nota.titulo} /> : <p>{nota?.foto === undefined ? 'Abrindo a foto…' : 'Não consegui abrir a foto. Confira a internet e tente de novo.'}</p>}
      </Modal>
    </section>
  );
}
