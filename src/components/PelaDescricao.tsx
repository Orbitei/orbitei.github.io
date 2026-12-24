import { plural } from '../core/plural';
import { useState } from 'react';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';
import { ignorarNaReceita, itemDoAlvo, lerProduto, porNaReceita, type Alvo } from '../core/descricaoFicha';
import { novoInsumo, type FichasTecnicas, type ItemFicha } from '../core/ficha';
import type { Product } from '../types';

/** Resposta da pessoa para uma parte: '' = como o sistema sugeriu; 'sim' = confirma o parecido; 'novo' = criar ingrediente; 'ins:<id>' / 'prod:<id>' = é este; 'fora' = não entra. */
type Resp = string;

/**
 * Lê a descrição do item do cardápio e identifica cada coisa que vem nele: ingrediente da Ficha (pão, blend, cheddar)
 * ou outro produto da loja (no combo: o lanche, a batata, o refri). Verde = já sabe; amarelo = confirme; laranja = escolha
 * ou crie. Um toque põe tudo na receita.
 */
export function PelaDescricao({ produto, ft, salvar, produtos }: { produto: Product; ft: FichasTecnicas; salvar: (fn: (f: FichasTecnicas) => FichasTecnicas) => void; produtos: Product[] }) {
  const { toast } = useFeedback();
  const leitura = lerProduto(produto, ft, produtos);
  const [resp, setResp] = useState<Record<number, Resp>>({});
  if (!leitura.length) return null;
  const pendentes = leitura.map((l, i) => ({ l, i })).filter(({ l }) => !l.naReceita && !l.ignorado);
  if (!pendentes.length)
    return (
      <p className="pd-ok small">
        <mark className="mt mt-ok">Tudo o que a descrição diz já está na receita</mark>
      </p>
    );

  const outros = produtos.filter((p) => p.id !== produto.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const insumos = ft.insumos.filter((i) => !i.embalagem).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  /** O que vai entrar para cada parte, já com a resposta da pessoa. null = falta responder. */
  function destino(i: number): Alvo | 'novo' | 'fora' | null {
    const l = leitura[i];
    const r = resp[i] ?? '';
    if (r === 'fora') return 'fora';
    if (r === 'novo') return 'novo';
    if (r.startsWith('ins:')) {
      const x = ft.insumos.find((y) => y.id === r.slice(4));
      return x ? { tipo: 'insumo', insumo: x, nome: x.nome } : null;
    }
    if (r.startsWith('prod:')) {
      const x = produtos.find((y) => y.id === r.slice(5));
      return x ? { tipo: 'produto', produto: x, nome: x.nome } : null;
    }
    if (l.casa.estado === 'ligado' && !r) return l.casa.alvo;
    if (l.casa.estado === 'parecido' && r === 'sim') return l.casa.alvo;
    return null;
  }
  const faltam = pendentes.filter(({ i }) => destino(i) == null).length;
  const entram = pendentes.filter(({ i }) => { const d = destino(i); return d != null && d !== 'fora'; }).length;
  const foram = pendentes.filter(({ i }) => destino(i) === 'fora').length;

  function porTudo() {
    const novos = pendentes.filter(({ i }) => destino(i) === 'novo').length;
    const plano = pendentes.map(({ l, i }) => ({ l, d: destino(i) }));
    salvar((f) => {
      let out = f;
      const itens: ItemFicha[] = [];
      for (const { l, d } of plano) {
        if (!d || d === 'fora') continue;
        if (d === 'novo') {
          const ins = { ...novoInsumo(l.parte.nome), ...(l.parte.unidade === 'un' ? { unidade: 'un' as const, qtd: 1 } : {}) };
          out = { ...out, insumos: [...out.insumos, ins] };
          itens.push(itemDoAlvo({ tipo: 'insumo', insumo: ins, nome: ins.nome }, l.parte, out));
        } else itens.push(itemDoAlvo(d, l.parte, out));
      }
      out = ignorarNaReceita(out, produto.id, plano.filter((x) => x.d === 'fora').map((x) => x.l.parte.nome));
      return porNaReceita(out, produto.id, itens);
    });
    setResp({});
    toast(novos ? `Receita montada. ${novos} ${plural(novos, 'ingrediente novo', 'ingredientes novos')}: preencha quanto pagou em “Ingredientes”.` : 'Receita montada pela descrição.');
  }

  const escolha = (i: number) => (
    <select className="pd-sel" aria-label={`O que é ${leitura[i].parte.nome}`} value={resp[i] && resp[i] !== 'outro' ? resp[i] : ''} onChange={(e) => setResp((x) => ({ ...x, [i]: e.target.value || 'outro' }))}>
      <option value="">Escolha o que é…</option>
      <option value="novo">+ Criar ingrediente “{leitura[i].parte.nome}”</option>
      {outros.length > 0 && (
        <optgroup label="Produtos da loja (para combos)">
          {outros.map((p) => (
            <option key={p.id} value={`prod:${p.id}`}>
              {p.nome}
            </option>
          ))}
        </optgroup>
      )}
      {insumos.length > 0 && (
        <optgroup label="Ingredientes">
          {insumos.map((x) => (
            <option key={x.id} value={`ins:${x.id}`}>
              {x.nome}
            </option>
          ))}
        </optgroup>
      )}
      <option value="fora">Não entra na receita</option>
    </select>
  );

  return (
    <div className="pd">
      <p className="small">
        <strong>O que vem, pela descrição:</strong> <span className="muted">“{produto.ingredientes}”</span>
      </p>
      <ul className="pd-lista">
        {leitura.map((l, i) => {
          if (l.naReceita) return <li key={i}><mark className="mt mt-ok" title="Já está na receita">{l.parte.nome}</mark></li>;
          if (l.ignorado) return <li key={i}><span className="muted" title="Você marcou que não entra na receita"><s>{l.parte.nome}</s></span></li>;
          const r = resp[i];
          if (l.casa.estado === 'ligado' && !r)
            return (
              <li key={i} className="pd-pergunta">
                <mark className="mt mt-ok">{l.parte.nome}</mark>{' '}
                <small className="muted">
                  = {l.casa.alvo.nome}
                  {l.casa.alvo.tipo === 'produto' ? ' (produto)' : ''}{' '}
                  <button type="button" className="link-btn small" onClick={() => setResp((x) => ({ ...x, [i]: 'outro' }))}>trocar</button>
                </small>
              </li>
            );
          if (l.casa.estado === 'parecido' && (!r || r === 'sim'))
            return (
              <li key={i} className="pd-pergunta">
                <mark className={`mt ${r === 'sim' ? 'mt-ok' : 'mt-atencao'}`}>{l.parte.nome}</mark>
                {r === 'sim' ? (
                  <small className="muted">= {l.casa.alvo.nome}</small>
                ) : (
                  <span className="small">
                    é {l.casa.alvo.nome}{l.casa.alvo.tipo === 'produto' ? ' (produto)' : ''}?{' '}
                    <button type="button" className="link-btn" onClick={() => setResp((x) => ({ ...x, [i]: 'sim' }))}>Sim</button>{' '}
                    <button type="button" className="link-btn" onClick={() => setResp((x) => ({ ...x, [i]: 'outro' }))}>Não, é outro</button>
                  </span>
                )}
              </li>
            );
          const d = destino(i);
          return (
            <li key={i} className="pd-pergunta">
              <mark className={`mt ${d && d !== 'fora' ? 'mt-ok' : d === 'fora' ? '' : 'mt-corrigir'}`}>{l.parte.nome}</mark>
              {escolha(i)}
            </li>
          );
        })}
      </ul>
      <Button variant="secondary" icon="check" disabled={faltam > 0 || entram + foram === 0} onClick={porTudo}>
        {faltam > 0 ? `Falta dizer o que é ${faltam === 1 ? '1 item' : `${faltam} itens`}` : entram ? `Pôr ${entram} na receita` : 'Salvar'}
      </Button>
      <p className="muted small">Verde: o sistema já sabe o que é. Amarelo: confirme. Laranja: escolha na lista (um produto da loja, nos combos, ou um ingrediente) ou crie um ingrediente. Embalagem não entra pela descrição: ponha na receita.</p>
    </div>
  );
}
