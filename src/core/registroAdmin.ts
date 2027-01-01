/** O que foi feito na Administração: quem, quando e o quê. Serve para perceber cedo se alguém entrou na conta da equipe. */
import { formatBRL } from './money';

export interface Registro {
  q: string;
  /** e-mail de quem fez */
  p: string;
  /** o que fez */
  o: string;
  /** loja (id), quando é de uma loja */
  l?: string;
}
/** Um documento por mês: cabe folgado e não cresce para sempre. */
export const mesDoRegistro = (d = new Date()) => `registro-${d.toISOString().slice(0, 7)}`;
export function lerRegistros(...docs: unknown[]): Registro[] {
  return docs
    .flatMap((d) => (d && typeof d === 'object' && Array.isArray((d as { r?: unknown }).r) ? ((d as { r: unknown[] }).r) : []))
    .filter((x): x is Registro => !!x && typeof x === 'object' && typeof (x as Registro).q === 'string' && typeof (x as Registro).o === 'string')
    .sort((a, b) => b.q.localeCompare(a.q));
}

const PLANO: Record<string, string> = { teste: 'em teste', ativo: 'ativa', atrasado: 'atrasada', pausado: 'pausada' };
type Obj = Record<string, unknown>;
/** Cada ação que muda algo, em português. A chave Pix aparece só com o final: dá para notar uma troca sem expor a chave. */
export const DESCREVE: Record<string, (...a: never[]) => { o: string; l?: string }> = {
  mudarPlano: (l: string, p: string) => ({ o: `Loja ficou ${PLANO[p] ?? p}`, l }),
  mudarPacote: (l: string, p: string) => ({ o: `Mudou o plano para ${p}`, l }),
  salvarFicha: (l: string, f: Obj) => ({ o: `Salvou a ficha (${Array.isArray(f.pagamentos) ? f.pagamentos.length : 0} pagamentos)`, l }),
  salvarCatalogoComercial: (c: Obj) => {
    const pl = (Array.isArray(c.planos) ? (c.planos as { ativo?: boolean; preco: number }[]) : []).filter((x) => x.ativo !== false).map((x) => formatBRL(x.preco));
    const chave = String(((c.recebe as Obj | undefined)?.pix as Obj | undefined)?.chave ?? '').trim();
    return { o: `Salvou planos: ${pl.join(', ')}. Chave Pix ${chave ? `final ${chave.slice(-4)}` : 'vazia'}` };
  },
  mudarSegmento: (l: string, s: string) => ({ o: `Mudou o tipo de negócio para ${s || 'nenhum'}`, l }),
  ajustarFuncoes: (l: string) => ({ o: 'Mudou as funções da loja', l }),
  excluirLoja: (l: string) => ({ o: 'Excluiu a loja', l }),
  copiaDaLoja: (l: string) => ({ o: 'Baixou a cópia da loja', l }),
  recuperarSenha: (e: string) => ({ o: `Mandou link de senha nova para ${e}` }),
  salvarAviso: () => ({ o: 'Mudou o aviso às lojas' }),
  salvarMarcaOrbitei: () => ({ o: 'Mudou as cores do Orbitei' }),
};

/** O mesmo serviço, anotando o que deu certo. Anotar nunca atrapalha a ação: se falhar, segue. */
export function comRegistro<T extends object>(servico: T, anotar: (r: { o: string; l?: string }) => void): T {
  const copia = { ...servico } as Record<string, unknown>;
  for (const [nome, diz] of Object.entries(DESCREVE)) {
    const f = copia[nome];
    if (typeof f !== 'function') continue;
    copia[nome] = async (...a: unknown[]) => {
      const r = await (f as (...x: unknown[]) => unknown)(...a);
      try {
        anotar((diz as (...x: unknown[]) => { o: string; l?: string })(...a));
      } catch {
        /* só o registro falhou */
      }
      return r;
    };
  }
  return copia as T;
}
