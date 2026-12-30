import { useEffect, useMemo, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { inicioJanela } from '../nuvem/modelo';
import { useApp } from '../state/store';
import type { Venda } from '../types';

type Leitor = { vendasDesde: (loja: string, dia: string) => Promise<Record<string, Record<string, Venda>>> };
const lidas = new Map<string, Promise<Venda[]>>();
/** Vendas de uma loja desde o começo de um ano (lidas uma vez por visita ao sistema). */
function vendasDesdeAno(servico: Leitor, loja: string, ano: number) {
  const k = `${loja}:${ano}`;
  let p = lidas.get(k);
  if (!p) {
    p = servico.vendasDesde(loja, `${ano}-01-01`).then((d) => Object.values(d).flatMap((x) => Object.values(x)));
    p.catch(() => lidas.delete(k));
    lidas.set(k, p);
  }
  return p;
}

/**
 * As lojas que dividem o CNPJ com a loja aberta e as vendas de cada uma no ano.
 * Só lojas do mesmo dono: o suporte enxerga todas, mas CNPJ não se mistura entre clientes.
 */
export function useLojasDoCnpj(ano: number, ligado = true) {
  const { state, act } = useApp();
  const { servico, loja, lojas, fase } = useNuvem();
  const marcadas = state.config.meiOutras;
  const irmas = useMemo(() => (loja ? lojas.filter((l) => l.id !== loja.id && l.dono === loja.dono) : []), [loja, lojas]);
  const juntas = useMemo(() => irmas.filter((l) => marcadas?.includes(l.id)), [irmas, marcadas]);
  // o painel guarda 12 meses: ano que começou antes disso vem inteiro da nuvem
  const buscaEsta = !!loja && fase === 'conectado' && `${ano}-01-01` < inicioJanela();
  const querem = ligado && loja ? [...(buscaEsta ? [loja.id] : []), ...juntas.map((l) => l.id)].join(',') : '';
  const chave = `${querem}|${ano}`;
  const [lido, setLido] = useState<{ de: string; vendas: Record<string, Venda[]>; falhou?: boolean }>({ de: '', vendas: {} });
  useEffect(() => {
    if (!querem || !servico) return;
    let vivo = true;
    const ids = querem.split(',');
    Promise.all(ids.map((id) => vendasDesdeAno(servico, id, ano)))
      .then((r) => vivo && setLido({ de: chave, vendas: Object.fromEntries(ids.map((id, i) => [id, r[i]])) }))
      .catch(() => vivo && setLido({ de: chave, vendas: {}, falhou: true }));
    return () => {
      vivo = false;
    };
  }, [querem, servico, ano, chave]);
  const lendo = !!querem && lido.de !== chave;
  const falhou = !!querem && !lendo && !!lido.falhou;
  const pronto = !!querem && !lendo && !falhou;
  const aqui = state.config.vendas ?? [];
  const daqui = () => {
    const antigas = pronto && loja ? lido.vendas[loja.id] : undefined;
    if (!antigas) return aqui;
    // a tela tem o que acabou de mudar; a nuvem completa o que ficou para trás
    const ids = new Set(aqui.map((v) => v.id));
    return [...aqui, ...antigas.filter((v) => !ids.has(v.id))];
  };
  return {
    irmas,
    marcada: (id: string) => !!marcadas?.includes(id),
    marcar: (id: string, sim: boolean) =>
      act.config((c) => {
        const n = (c.meiOutras ?? []).filter((x) => x !== id);
        if (sim) n.push(id);
        return { ...c, meiOutras: n.length ? n : undefined };
      }),
    lendo,
    falhou,
    /** a primeira é a loja aberta */
    lojas: [{ nome: loja?.nome ?? (state.loja.nomeFantasia || 'Esta loja'), vendas: daqui() }, ...(pronto ? juntas.map((l) => ({ nome: l.nome, vendas: lido.vendas[l.id] ?? [] })) : [])],
  };
}
