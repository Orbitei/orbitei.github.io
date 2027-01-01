import { useRef, useState } from 'react';
import { conferir, darBaixa, lerExtrato, type Conferencia, type LojaDoExtrato } from '../core/extrato';
import type { CatalogoComercial, FichaCliente } from '../core/comercial';
import { formatBRL } from '../core/money';
import { decodeText, parseDelimited } from '../import/text';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';
import { diaBR } from './OminisComercial';

const PULAR = '-';

async function linhasDoArquivo(a: File): Promise<unknown[][]> {
  const ext = a.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') throw new Error('Em PDF não dá para ler. No app do banco, gere o extrato de novo em CSV.');
  const buf = await a.arrayBuffer();
  if (ext === 'xlsx') {
    const { readWorkbook } = await import('../export/excel');
    return (await readWorkbook(buf)).sheets.flatMap((s) => s.rows as unknown[][]);
  }
  // o resumo do topo tem outras colunas: o separador é o da linha do cabeçalho de verdade
  const t = decodeText(buf);
  const i = t.search(/^.*(RELEASE_DATE|SOURCE_ID|Data)[^\n]*[;,\t]/im);
  return parseDelimited(i > 0 ? t.slice(i) : t).rows as unknown[][];
}

/** Pagamentos → solta o extrato do banco e o sistema acha quem pagou. */
export function ConferirExtrato({ lojas, cat, salvar, salvando }: { lojas: LojaDoExtrato[]; cat: CatalogoComercial; salvar: (f: FichaCliente[]) => Promise<number>; salvando: boolean }) {
  const { toast } = useFeedback();
  const campo = useRef<HTMLInputElement>(null);
  const [r, setR] = useState<Conferencia | null>(null);
  const [escolha, setEscolha] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  async function abrir(a?: File) {
    if (!a) return;
    setErro('');
    setR(null);
    try {
      const e = lerExtrato(await linhasDoArquivo(a));
      if (!e) throw new Error('Não achei as colunas de data e valor. Confira se é o extrato da conta, em CSV ou Excel.');
      const c = conferir(e, lojas, cat);
      setR(c);
      setEscolha(Object.fromEntries(c.achados.map((x) => [x.e.ref, x.certa ? x.loja : ''])));
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Não consegui ler este arquivo.');
    }
  }
  const marcadas = (r?.achados ?? []).filter((x) => escolha[x.e.ref] && escolha[x.e.ref] !== PULAR);
  async function confirmar() {
    const novas = new Map<string, FichaCliente>();
    for (const x of marcadas) {
      const id = escolha[x.e.ref];
      const f = novas.get(id) ?? lojas.find((l) => l.id === id)?.ficha;
      if (f) novas.set(id, darBaixa(f, x.e, cat));
    }
    const n = await salvar([...novas.values()]);
    if (!n) return;
    toast(n === novas.size ? `${marcadas.length === 1 ? '1 pagamento registrado' : `${marcadas.length} pagamentos registrados`}.` : `${n} de ${novas.size} lojas salvas.`);
    setR(null);
  }
  const certas = r?.achados.filter((x) => x.certa) ?? [];
  const duvidas = r?.achados.filter((x) => !x.certa) ?? [];
  const linha = (x: Conferencia['achados'][number]) => (
    <li key={x.e.ref}>
      <span className="om-acao-txt">
        <strong>{formatBRL(x.e.valor)} de {x.e.nome || 'nome não informado'}</strong>
        <small>{diaBR(x.e.dia)} · {x.motivo}</small>
      </span>
      <select aria-label={`Loja do pagamento de ${formatBRL(x.e.valor)} de ${x.e.nome || diaBR(x.e.dia)}`} value={escolha[x.e.ref] ?? ''} onChange={(e) => setEscolha((m) => ({ ...m, [x.e.ref]: e.target.value }))}>
        <option value="">De qual loja?</option>
        {lojas.map((l) => <option key={l.id} value={l.id}>{l.nome}{!x.certa && l.id === x.loja ? ' (parece esta)' : ''}</option>)}
        <option value={PULAR}>Não é mensalidade</option>
      </select>
    </li>
  );
  return (
    <section className="om-card om-extrato" aria-labelledby="extrato-t" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void abrir(e.dataTransfer.files[0]); }}>
      <div className="om-extrato-topo">
        <div>
          <h2 id="extrato-t">Quem pagou?</h2>
          <p className="om-card-nota">Solte aqui o extrato do banco (CSV ou Excel). O arquivo é lido só neste computador.</p>
        </div>
        <Button variant={r ? 'ghost' : 'primary'} icon="upload" onClick={() => campo.current?.click()}>{r ? 'Outro extrato' : 'Conferir extrato'}</Button>
        <input ref={campo} type="file" accept=".csv,.xlsx,.txt" hidden onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {erro && <p className="field-error" role="alert">{erro}</p>}
      {r && (
        <div role="status" className="om-extrato-r">
          {certas.length > 0 && <><h3>Achei ({certas.length})</h3><ul className="om-acao-lista">{certas.map(linha)}</ul></>}
          {duvidas.length > 0 && <><h3>Preciso de você ({duvidas.length})</h3><ul className="om-acao-lista">{duvidas.map(linha)}</ul></>}
          {!r.achados.length && <p>Nenhuma mensalidade nova neste extrato.</p>}
          {(r.jaTinha > 0 || r.outras > 0) && <p className="om-card-nota">{[r.jaTinha && `${r.jaTinha} já ${r.jaTinha === 1 ? 'tinha' : 'tinham'} baixa`, r.outras && `${r.outras} ${r.outras === 1 ? 'entrada não parece' : 'entradas não parecem'} mensalidade`].filter(Boolean).join(' · ')}</p>}
          {r.achados.length > 0 && <Button icon="check" disabled={!marcadas.length || salvando} onClick={() => void confirmar()}>{salvando ? 'Salvando…' : `Dar baixa em ${marcadas.length}`}</Button>}
        </div>
      )}
    </section>
  );
}
