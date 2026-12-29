/** Cada documento da nuvem aceita até 1 MiB: a cópia maior que isto vai em pedaços. */
export const PEDACO = 900_000;
/** Teto de uma cópia (8 pedaços): dá para anos de vendas. */
export const MAX_COPIA = PEDACO * 8;

export function emPartes(texto: string, tamanho = PEDACO): string[] {
  const out: string[] = [];
  for (let i = 0; i < texto.length; i += tamanho) out.push(texto.slice(i, i + tamanho));
  return out.length ? out : [''];
}

/**
 * Quais cópias já podem sair: ficam as 7 mais novas e, antes delas, a mais nova de cada semana por 8 semanas.
 * Assim dá para voltar a ontem e também a um mês atrás (erro que só se percebe depois).
 */
export function copiasParaApagar(lista: { id: string; quando: string }[]): string[] {
  const ordem = [...lista].sort((a, b) => (a.quando < b.quando ? 1 : -1));
  const semanas = new Set<number>();
  return ordem
    .slice(7)
    .filter((c) => {
      const semana = Math.floor(Date.parse(c.quando) / (7 * 86400000));
      if (semanas.has(semana) || semanas.size >= 8) return true;
      semanas.add(semana);
      return false;
    })
    .map((c) => c.id);
}
