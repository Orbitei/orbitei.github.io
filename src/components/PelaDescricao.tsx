import { useState } from 'react';
import { useFeedback } from '../ui/feedback';
import { Button } from '../ui/ui';
import { itemPara, lerProduto, porNaReceita } from '../core/descricaoFicha';
import { novoInsumo, type FichasTecnicas, type Insumo, type ItemFicha } from '../core/ficha';
import type { Product } from '../types';

/**
 * A descrição do produto lida em pedaços: verde = já ligado ao ingrediente, amarelo = parecido (confirmar),
 * laranja = não existe (criar). Um toque põe tudo na receita.
 */
export function PelaDescricao({ produto, ft, salvar }: { produto: Product; ft: FichasTecnicas; salvar: (fn: (f: FichasTecnicas) => FichasTecnicas) => void }) {
  const { toast } = useFeedback();
  const leitura = lerProduto(produto, ft);
  // parecidos: o que a pessoa respondeu ('sim' = é este; 'nao' = criar novo)
  const [resp, setResp] = useState<Record<number, 'sim' | 'nao'>>({});
  if (!leitura.length) return null;
  const pendentes = leitura.filter((l) => !l.naReceita);
  if (!pendentes.length)
    return (
      <p className="pd-ok small">
        <mark className="mt mt-ok">Tudo da descrição está na receita</mark>
      </p>
    );

  function porTudo() {
    const novos = leitura.filter((l, i) => !l.naReceita && (l.casa.estado === 'novo' || resp[i] === 'nao')).length;
    salvar((f) => {
      let out = f;
      const itens: ItemFicha[] = [];
      leitura.forEach((l, i) => {
        if (l.naReceita) return;
        let ins: Insumo | undefined;
        if (l.casa.estado === 'ligado' || (l.casa.estado === 'parecido' && resp[i] === 'sim')) ins = (l.casa as { insumo: Insumo }).insumo;
        else if (l.casa.estado === 'novo' || resp[i] === 'nao') {
          ins = { ...novoInsumo(l.parte.nome), ...(l.parte.unidade === 'un' ? { unidade: 'un' as const, qtd: 1 } : {}) };
          out = { ...out, insumos: [...out.insumos, ins] };
        }
        if (ins) itens.push(itemPara(ins, l.parte, out));
      });
      return porNaReceita(out, produto.id, itens);
    });
    setResp({});
    toast(novos ? `Receita montada. ${novos} ingrediente(s) novo(s): preencha quanto pagou em “Ingredientes”.` : 'Receita montada pela descrição.');
  }
  const semResposta = leitura.some((l, i) => !l.naReceita && l.casa.estado === 'parecido' && !resp[i]);

  return (
    <div className="pd">
      <p className="small">
        <strong>Pela descrição:</strong> <span className="muted">“{produto.ingredientes}”</span>
      </p>
      <ul className="pd-lista">
        {leitura.map((l, i) => {
          if (l.naReceita) return <li key={i}><mark className="mt mt-ok">{l.parte.nome}</mark></li>;
          if (l.casa.estado === 'ligado') return <li key={i}><mark className="mt mt-ok" title={`Liga com ${l.casa.insumo.nome}`}>{l.parte.nome}</mark></li>;
          if (l.casa.estado === 'parecido') {
            const r = resp[i];
            return (
              <li key={i} className="pd-pergunta">
                <mark className={`mt ${r === 'sim' ? 'mt-ok' : r === 'nao' ? 'mt-corrigir' : 'mt-atencao'}`}>{l.parte.nome}</mark>
                {!r ? (
                  <span className="small">
                    é {l.casa.insumo.nome}?{' '}
                    <button type="button" className="link-btn" onClick={() => setResp((x) => ({ ...x, [i]: 'sim' }))}>Sim</button>{' '}
                    <button type="button" className="link-btn" onClick={() => setResp((x) => ({ ...x, [i]: 'nao' }))}>Não, criar novo</button>
                  </span>
                ) : (
                  <small className="muted">{r === 'sim' ? `= ${l.casa.insumo.nome}` : 'vai criar novo'}</small>
                )}
              </li>
            );
          }
          return (
            <li key={i}>
              <mark className="mt mt-corrigir" title="Não tem este ingrediente: vai ser criado">{l.parte.nome}</mark> <small className="muted">novo</small>
            </li>
          );
        })}
      </ul>
      <Button variant="secondary" icon="check" disabled={semResposta} onClick={porTudo}>
        {semResposta ? 'Responda os amarelos' : `Pôr ${pendentes.length} na receita`}
      </Button>
      <p className="muted small">Verde já liga com o ingrediente; amarelo é parecido (confirme); laranja não existe e vai ser criado. Embalagem não entra pela descrição: ponha na receita.</p>
    </div>
  );
}
