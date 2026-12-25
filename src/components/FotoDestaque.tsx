import { useEffect, useState } from 'react';
import { useNuvem } from '../nuvem/NuvemProvider';
import { produtoSolto } from '../ui/foto';
import { Button } from '../ui/ui';

/** Foto sem fundo, opcional, usada só na arte do destaque do catálogo. A lista continua com a foto normal. */
export function FotoDestaque({ nome, produto, mudar }: { nome?: string; produto: string; mudar: (nome: string | undefined) => void }) {
  const { servico, fase } = useNuvem();
  const ligado = fase === 'conectado' && !!servico;
  const [ver, setVer] = useState({ nome: '', dados: '' });
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  useEffect(() => {
    if (!nome || !ligado || ver.nome === nome) return;
    let vivo = true;
    servico!.lerFotoGrande(nome).then((dados) => vivo && setVer({ nome, dados }), () => undefined);
    return () => {
      vivo = false;
    };
  }, [nome, ligado, servico, ver.nome]);
  async function escolher(f: File) {
    setErro('');
    if (!ligado) return setErro('Entre na sua conta para guardar esta foto.');
    setGravando(true);
    try {
      const dados = await produtoSolto(f, 640);
      if (!dados) return setErro('Esta foto tem fundo. Aqui vai um PNG com o fundo já tirado; sem ele, o destaque usa a foto normal.');
      const novo = await servico!.salvarFotoGrande(dados);
      setVer({ nome: novo, dados });
      mudar(novo);
    } catch {
      setErro('Não consegui guardar esta foto. Confira a internet e tente de novo.');
    } finally {
      setGravando(false);
    }
  }
  return (
    <div className="pf-foto">
      {nome && ver.nome === nome && ver.dados ? <img className="pf-solta" src={ver.dados} alt={`${produto || 'Produto'} sem fundo`} /> : <span className="pf-foto-vazia" aria-hidden="true">sem fundo</span>}
      <div className="row-gap wrap">
        <label className="btn btn-secondary">
          {gravando ? 'Guardando…' : nome ? 'Trocar foto do destaque' : 'Pôr foto do destaque'}
          <input
            type="file"
            accept="image/png,image/webp"
            className="sr-only"
            disabled={gravando}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void escolher(f);
            }}
          />
        </label>
        {nome && (
          <Button variant="ghost" onClick={() => mudar(undefined)}>
            Tirar
          </Button>
        )}
      </div>
      {erro ? <span className="field-error">{erro}</span> : <small className="muted">Opcional. PNG sem fundo, só para o destaque do topo. Na lista fica a foto normal.</small>}
    </div>
  );
}
