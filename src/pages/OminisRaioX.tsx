import { useEffect, useState } from 'react';
import { Button, Chip } from '../ui/ui';
import { diasAtras, raioX, saude, SAUDE, type RaioX as Dados } from '../core/raioX';
import { variacao } from '../core/comercial';
import type { Acesso } from '../core/lojas';
import { diaBR } from './OminisComercial';

type Servico = {
  vendasDesde: (loja: string, dia: string) => Promise<Record<string, Record<string, import('../types').Venda>>>;
  pedidosDesde: (loja: string, desde: string) => Promise<{ criado: string; total: number; situacao: string }[]>;
  visitasDesde: (loja: string, dia: string) => Promise<Record<string, number>>;
  recuperarSenha: (email: string) => Promise<void>;
};

export function SeloSaude({ ultimo, hoje }: { ultimo: string | undefined; hoje: string }) {
  if (ultimo === undefined) return <span className="om-sub">…</span>;
  const s = saude(ultimo, hoje);
  const quando = s.dias == null ? '' : s.dias === 0 ? ' · hoje' : s.dias === 1 ? ' · ontem' : ` · ${s.dias} dias`;
  return <Chip tone={SAUDE[s.tipo].tom}>{`${SAUDE[s.tipo].nome}${s.tipo === 'nova' ? '' : quando}`}</Chip>;
}

/** Como a loja está vendendo e usando o sistema (últimos 30 dias). Só contagens: nenhum valor em R$ nem dado de cliente. */
export function RaioXLoja({ loja, servico, hoje, ultimo, produtos, avisar }: { loja: Acesso; servico: Servico; hoje: string; ultimo?: string; produtos?: number; avisar: (t: string, tom?: 'erro') => void }) {
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    setD(null);
    setErro(false);
    const desde = diasAtras(hoje, 59);
    Promise.all([servico.vendasDesde(loja.id, desde), servico.pedidosDesde(loja.id, `${diasAtras(hoje, 29)}T00:00:00`), servico.visitasDesde(loja.id, diasAtras(hoje, 29))])
      .then(([v, p, vi]) => vivo && setD(raioX(v, p, vi, hoje, 30)))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [loja.id, servico, hoje]);

  async function senha() {
    try {
      await servico.recuperarSenha(loja.dono);
      avisar(`Link de senha mandado para ${loja.dono}.`);
    } catch {
      avisar('Não foi possível mandar o link agora. Tente de novo.', 'erro');
    }
  }

  if (erro) return <p className="om-vazio">Não foi possível ler os números desta loja agora.</p>;
  if (!d)
    return (
      <div className="om-esqueleto om-esqueleto-curto" aria-busy="true" aria-label="Lendo os números da loja">
        <span />
      </div>
    );
  const delta = variacao(d.vendas, d.vendasAntes);
  const max = Math.max(1, ...d.serie.map((s) => s.vendas));
  const i = sel ?? d.serie.length - 1;
  const s = d.serie[i];
  return (
    <div className="om-raiox">
      <p className="muted small">Só quantidades, para saber se a loja precisa de ajuda. O valor vendido fica com a loja.</p>
      <div className="om-raiox-kpis">
        <div className="om-mini destaque">
          <span>Vendas em 30 dias</span>
          <strong>{d.vendas}</strong>
          {delta != null && <b className={delta >= 0 ? 'sobe' : 'desce'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%</b>}
          <small>{delta == null ? 'sem comparação ainda' : 'contra os 30 dias antes'}</small>
        </div>
        <div className="om-mini">
          <span>Frequência</span>
          <strong>{d.diasComVenda} de 30 dias</strong>
          <small>{d.ultimaVenda ? `última venda ${diaBR(d.ultimaVenda.slice(0, 10))}` : 'nenhuma venda'}</small>
        </div>
        <div className="om-mini">
          <span>Pedidos pelo catálogo</span>
          <strong>{d.pedidos}</strong>
          <small>{d.pedidos ? 'nos últimos 30 dias' : 'nenhum ainda'}</small>
        </div>
        <div className="om-mini">
          <span>Visitas no catálogo</span>
          <strong>{d.visitas}</strong>
          <small>{d.conversao == null ? 'sem visitas ainda' : `${String(d.conversao).replace('.', ',')}% viraram pedido`}</small>
        </div>
      </div>

      <div className="om-dias">
        <div className="om-dias-barras" role="img" aria-label={`Vendas por dia nos últimos 30 dias. ${d.diasComVenda} dias com venda.`} onMouseLeave={() => setSel(null)}>
          {d.serie.map((x, k) => (
            <button
              key={x.dia}
              type="button"
              className={`om-dia ${x.vendas ? '' : 'zero'} ${k === i && sel != null ? 'on' : ''} ${k === d.serie.length - 1 ? 'hoje' : ''}`}
              onMouseEnter={() => setSel(k)}
              onFocus={() => setSel(k)}
              onClick={() => setSel(k)}
              aria-label={`${diaBR(x.dia)}: ${x.vendas} vendas`}
            >
              <span style={{ height: `${x.vendas ? Math.max(6, (x.vendas / max) * 100) : 3}%` }} />
            </button>
          ))}
        </div>
        <p className="om-graf-dica">
          <strong>{diaBR(s.dia)}</strong>
          <span>{s.vendas} venda{s.vendas === 1 ? '' : 's'}</span>
        </p>
      </div>

      <div className="om-raiox-rodape">
        <span>
          Último uso do sistema: <SeloSaude ultimo={ultimo} hoje={hoje} />
        </span>
        {produtos != null && <span>{produtos} {produtos === 1 ? 'produto cadastrado' : 'produtos cadastrados'}</span>}
        <Button variant="ghost" icon="send" onClick={() => void senha()}>
          Mandar link de senha para o dono
        </Button>
      </div>
    </div>
  );
}
