import { useEffect, useState } from 'react';
import type { Acesso } from '../core/lojas';
import { lerRegistros, mesDoRegistro, type Registro } from '../core/registroAdmin';
import { Button } from '../ui/ui';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Acesso e senhas → o que foi feito na Administração neste mês e no passado. */
export function RegistroAdmin({ lojas, servico }: { lojas: Acesso[] | null; servico: { lerRegistroAdmin: (m: string[]) => Promise<unknown[]> } }) {
  const [r, setR] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState(false);
  const [quantos, setQuantos] = useState(15);
  useEffect(() => {
    const passado = new Date();
    passado.setUTCDate(0);
    servico.lerRegistroAdmin([mesDoRegistro(), mesDoRegistro(passado)]).then((d) => setR(lerRegistros(...d))).catch(() => setErro(true));
  }, [servico]);
  const nome = (id: string) => lojas?.find((l) => l.id === id)?.nome ?? id;
  return (
    <section className="om-card" aria-labelledby="reg-t">
      <h2 id="reg-t">O que foi feito aqui</h2>
      <p className="om-card-nota">Viu algo que você não fez? Troque a senha da conta da equipe na hora.</p>
      {erro ? <p role="alert">Não consegui ler o registro. Confira a internet.</p> : !r ? <p className="muted">Abrindo…</p> : !r.length ? <p className="om-vazio">Nada registrado ainda.</p> : (
        <ul className="om-acao-lista">
          {r.slice(0, quantos).map((x, i) => (
            <li key={`${x.q}-${i}`}>
              <span className="om-acao-txt">
                <strong>{x.o}{x.l ? ` · ${nome(x.l)}` : ''}</strong>
                <small>{quando(x.q)} · {x.p}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      {r && r.length > quantos && <Button variant="ghost" onClick={() => setQuantos((n) => n + 30)}>Ver mais</Button>}
    </section>
  );
}
